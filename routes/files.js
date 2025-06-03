// routes/files.js

const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs/promises');
const path = require('path');
const { v4: uuidv4 } = require('uuid'); // Para generar IDs únicos para archivos

// Modificación de Multer para almacenar en disco
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = req.app.get('uploadDir');
        fs.mkdir(uploadDir, { recursive: true })
            .then(() => cb(null, uploadDir))
            .catch(err => cb(err));
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const fileExtension = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + fileExtension);
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 50 * 1024 * 1024
    }
});

// Recibe la instancia de la base de datos SQLite, el middleware de auth y el directorio de uploads
module.exports = (sqliteDb, authenticateToken, uploadDir) => {
    router.use((req, res, next) => {
        req.app.set('uploadDir', uploadDir);
        next();
    });

    // Ruta para subir archivos
    router.post('/upload', authenticateToken, upload.single('file'), async (req, res) => {
        if (!req.file) {
            return res.status(400).json({ message: 'No se proporcionó ningún archivo.' });
        }

        const userId = req.user.uid;
        const file = req.file;
        const fileId = uuidv4(); // Generar un ID único para el archivo en la DB
        const storageName = file.filename; // Nombre con el que Multer lo guardó en disco

        try {
            const fileUrl = `${req.protocol}://${req.get('host')}/uploads/${storageName}`;
            const fechaSubida = Date.now(); // Timestamp en milisegundos

            // Guardar metadatos del archivo en tu tabla 'Archivos' de SQLite
            await new Promise((resolve, reject) => {
                sqliteDb.run(
                    `INSERT INTO Archivos (id, nombre_archivo, ruta_almacenamiento, tipo_mime, tamaño, id_usuario_propietario, fecha_subida, descripcion, url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [fileId, file.originalname, storageName, file.mimetype, file.size, userId, fechaSubida, '', fileUrl], // Descripción vacía por defecto
                    function(err) {
                        if (err) {
                            reject(err);
                        } else {
                            resolve();
                        }
                    }
                );
            });

            res.status(201).json({
                message: 'Archivo subido exitosamente.',
                file: {
                    id: fileId,
                    name: file.originalname,
                    size: file.size,
                    url: fileUrl,
                    uploadedAt: fechaSubida // Devolver el timestamp para el frontend
                }
            });

        } catch (error) {
            console.error('Error al subir archivo y guardar metadatos en SQLite (tabla Archivos):', error);
            // Si falla la DB, intentar eliminar el archivo del disco para evitar huérfanos
            const filePath = path.join(uploadDir, storageName);
            await fs.unlink(filePath).catch(unlinkErr => console.error('Error al limpiar archivo en disco tras fallo de DB:', unlinkErr));
            res.status(500).json({ message: 'Error en el servidor al subir archivo.', error: error.message });
        }
    });

    // Ruta para listar archivos del usuario
    router.get('/', authenticateToken, async (req, res) => {
        const userId = req.user.uid;

        try {
            const files = await new Promise((resolve, reject) => {
                sqliteDb.all(`SELECT id, nombre_archivo AS name, tamaño AS size, url, fecha_subida AS uploadedAt FROM Archivos WHERE id_usuario_propietario = ?`, [userId], (err, rows) => {
                    if (err) {
                        reject(err);
                    } else {
                        resolve(rows);
                    }
                });
            });
            res.status(200).json({ files });
        } catch (error) {
            console.error('Error al listar archivos desde SQLite (tabla Archivos):', error);
            res.status(500).json({ message: 'Error en el servidor al listar archivos.', error: error.message });
        }
    });

    // Ruta para eliminar un archivo
    router.delete('/:fileId', authenticateToken, async (req, res) => {
        const { fileId } = req.params;
        const userId = req.user.uid;
        const uploadDir = req.app.get('uploadDir');

        try {
            // Obtener metadatos del archivo de tu tabla 'Archivos' de SQLite
            const fileData = await new Promise((resolve, reject) => {
                sqliteDb.get(`SELECT ruta_almacenamiento AS storageName FROM Archivos WHERE id = ? AND id_usuario_propietario = ?`, [fileId, userId], (err, row) => {
                    if (err) {
                        reject(err);
                    } else if (!row) {
                        resolve(null); // Archivo no encontrado o no pertenece al usuario
                    } else {
                        resolve(row);
                    }
                });
            });

            if (!fileData) {
                return res.status(404).json({ message: 'Archivo no encontrado o no tienes permiso para eliminarlo.' });
            }

            // Eliminar el archivo del disco
            const filePath = path.join(uploadDir, fileData.storageName);
            await fs.unlink(filePath).catch(err => {
                if (err.code === 'ENOENT') {
                    console.warn(`Archivo en disco no encontrado para eliminar: ${filePath}`);
                } else {
                    throw err; // Re-lanzar otros errores de eliminación de archivo
                }
            });

            // Eliminar los metadatos del archivo de tu tabla 'Archivos' de SQLite
            await new Promise((resolve, reject) => {
                sqliteDb.run(`DELETE FROM Archivos WHERE id = ?`, [fileId], function(err) {
                    if (err) {
                        reject(err);
                    } else if (this.changes === 0) {
                        reject(new Error('No se pudo eliminar el archivo de la base de datos.'));
                    } else {
                        resolve();
                    }
                });
            });

            res.status(200).json({ message: 'Archivo eliminado exitosamente.' });

        } catch (error) {
            console.error('Error al eliminar archivo:', error);
            res.status(500).json({ message: 'Error en el servidor al eliminar archivo.', error: error.message });
        }
    });

    // Ruta para descargar un archivo (simplemente retorna la URL local)
    router.get('/:fileId/download', authenticateToken, async (req, res) => {
        const { fileId } = req.params;
        const userId = req.user.uid;

        try {
            const fileData = await new Promise((resolve, reject) => {
                sqliteDb.get(`SELECT url FROM Archivos WHERE id = ? AND id_usuario_propietario = ?`, [fileId, userId], (err, row) => {
                    if (err) {
                        reject(err);
                    } else {
                        resolve(row);
                    }
                });
            });

            if (!fileData) {
                return res.status(404).json({ message: 'Archivo no encontrado o no tienes permiso para descargarlo.' });
            }

            res.status(200).json({ downloadUrl: fileData.url });

        } catch (error) {
            console.error('Error al generar URL de descarga desde SQLite (tabla Archivos):', error);
            res.status(500).json({ message: 'Error en el servidor al generar URL de descarga.', error: error.message });
        }
    });

    return router;
};
