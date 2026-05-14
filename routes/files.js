// routes/files.js (Backend)

const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs/promises'); // Módulo para operaciones de sistema de archivos
const path = require('path'); // Módulo path
const { v4: uuidv4 } = require('uuid'); // Para generar IDs únicos para archivos

// Modificación de Multer para almacenar en disco
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = req.app.get('uploadDir'); // Obtenemos el directorio de cargas
        fs.mkdir(uploadDir, { recursive: true }) // Asegura que el directorio exista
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
        fileSize: 50 * 1024 * 1024 // Límite de 50MB por archivo
    }
});

// Ahora el módulo exporta una función que recibe db, authenticateToken y uploadDir
module.exports = (sqliteDb, authenticateToken, uploadDir) => {

    // Ruta para subir un archivo
    router.post('/upload', authenticateToken, upload.single('file'), async (req, res) => {
        const userId = req.user.uid; // ID del usuario autenticado
        const { description } = req.body; // Descripción opcional enviada en el formulario
        const file = req.file;

        if (!file) {
            return res.status(400).json({ message: 'No se subió ningún archivo.' });
        }

        const fileId = uuidv4(); // Generar un ID único para el archivo
        const fechaSubida = Date.now();

        try {
            // Guardar metadatos del archivo en SQLite
            await new Promise((resolve, reject) => {
                sqliteDb.run(
                    `INSERT INTO Archivos (id, id_usuario_propietario, nombre_archivo, ruta_archivo, tipo_mime, tamano, descripcion, fecha_subida) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [fileId, userId, file.originalname, file.path, file.mimetype, file.size, description || null, fechaSubida],
                    function(err) {
                        if (err) {
                            console.error('Error SQLite al insertar archivo:', err.message);
                            reject(err);
                        } else {
                            resolve(this);
                        }
                    }
                );
            });

            // Devolver la URL completa del archivo para acceso directo desde el frontend
            // Asumiendo que el backend Express sirve la carpeta 'uploads'
            const fileUrl = `/uploads/${file.filename}`; // Ruta relativa al backend

            res.status(201).json({
                message: 'Archivo subido y metadatos guardados exitosamente.',
                file: {
                    id: fileId,
                    name: file.originalname,
                    description: description || null,
                    url: fileUrl,
                    type: file.mimetype,
                    size: file.size,
                    uploadedAt: fechaSubida
                }
            });

        } catch (error) {
            console.error('Error al procesar la subida del archivo:', error);
            // Si hay un error al guardar en la DB, intentar eliminar el archivo del disco
            if (file) {
                await fs.unlink(file.path).catch(unlinkErr => {
                    console.error('Error al eliminar archivo subido después de fallo en DB:', unlinkErr);
                });
            }
            res.status(500).json({ message: 'Error en el servidor al subir el archivo.', error: error.message });
        }
    });

    // Ruta para obtener todos los archivos de un usuario
    router.get('/', authenticateToken, async (req, res) => {
        const userId = req.user.uid;

        try {
            const files = await new Promise((resolve, reject) => {
                sqliteDb.all(`SELECT id, nombre_archivo, ruta_archivo, tipo_mime, tamano, descripcion, fecha_subida FROM Archivos WHERE id_usuario_propietario = ?`, [userId], (err, rows) => {
                    if (err) {
                        console.error('Error SQLite al obtener archivos:', err.message);
                        reject(err);
                    } else {
                        // Transformar ruta_archivo a URL accesible desde el frontend
                        const transformedRows = rows.map(row => ({
                            ...row,
                            url: `/uploads/${path.basename(row.ruta_archivo)}`
                        }));
                        resolve(transformedRows);
                    }
                });
            });
            res.status(200).json({ files });
        } catch (error) {
            console.error('Error al obtener archivos:', error);
            res.status(500).json({ message: 'Error en el servidor al obtener archivos.', error: error.message });
        }
    });

    // Ruta para obtener detalles de un archivo específico
    router.get('/:fileId', authenticateToken, async (req, res) => {
        const { fileId } = req.params;
        const userId = req.user.uid;

        try {
            const file = await new Promise((resolve, reject) => {
                sqliteDb.get(`SELECT id, nombre_archivo, ruta_archivo, tipo_mime, tamano, descripcion, fecha_subida FROM Archivos WHERE id = ? AND id_usuario_propietario = ?`, [fileId, userId], (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                });
            });

            if (!file) {
                return res.status(404).json({ message: 'Archivo no encontrado o no tienes permiso para acceder.' });
            }

            // Transformar ruta_archivo a URL accesible desde el frontend
            const fileWithUrl = {
                ...file,
                url: `/uploads/${path.basename(file.ruta_archivo)}`
            };

            res.status(200).json({ file: fileWithUrl });

        } catch (error) {
            console.error('Error al obtener detalles del archivo:', error);
            res.status(500).json({ message: 'Error en el servidor al obtener detalles del archivo.', error: error.message });
        }
    });

    // Ruta para eliminar un archivo
    router.delete('/:fileId', authenticateToken, async (req, res) => {
        const { fileId } = req.params;
        const userId = req.user.uid;

        try {
            // 1. Obtener la ruta del archivo del sistema de archivos antes de eliminar el registro de la DB
            const fileToDelete = await new Promise((resolve, reject) => {
                sqliteDb.get(`SELECT ruta_archivo FROM Archivos WHERE id = ? AND id_usuario_propietario = ?`, [fileId, userId], (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                });
            });

            if (!fileToDelete) {
                return res.status(404).json({ message: 'Archivo no encontrado o no tienes permiso para eliminarlo.' });
            }

            const filePath = fileToDelete.ruta_archivo;

            // 2. Eliminar el registro de la base de datos
            const result = await new Promise((resolve, reject) => {
                sqliteDb.run(`DELETE FROM Archivos WHERE id = ? AND id_usuario_propietario = ?`, [fileId, userId], function(err) {
                    if (err) {
                        console.error('Error SQLite al eliminar archivo:', err.message);
                        reject(err);
                    } else {
                        resolve(this);
                    }
                });
            });

            if (result.changes === 0) {
                return res.status(404).json({ message: 'Archivo no encontrado o no tienes permiso para eliminarlo.' });
            }

            // 3. Eliminar el archivo del sistema de archivos
            await fs.unlink(filePath).catch(err => {
                console.warn(`Advertencia: No se pudo eliminar el archivo físico ${filePath}:`, err);
                // No devolvemos error 500 si el archivo físico no se puede eliminar,
                // ya que ya se eliminó de la DB y la operación principal fue exitosa.
            });

            res.status(200).json({ message: 'Archivo eliminado exitosamente.' });

        } catch (error) {
            console.error('Error al eliminar archivo:', error);
            res.status(500).json({ message: 'Error en el servidor al eliminar archivo.', error: error.message });
        }
    });

    // Ruta para actualizar los metadatos de un archivo
    router.put('/:fileId', authenticateToken, async (req, res) => {
        const { fileId } = req.params;
        const { name, description } = req.body; // Campos que se pueden actualizar
        const userId = req.user.uid;

        if (!name) {
            return res.status(400).json({ message: 'El nombre del archivo es requerido.' });
        }

        try {
            const result = await new Promise((resolve, reject) => {
                sqliteDb.run(
                    `UPDATE Archivos SET nombre_archivo = ?, descripcion = ? WHERE id = ? AND id_usuario_propietario = ?`,
                    [name, description || '', fileId, userId],
                    function(err) {
                        if (err) {
                            console.error('ERROR SQLite al actualizar archivo:', err.message);
                            reject(err);
                        } else {
                            resolve(this);
                        }
                    }
                );
            });

            if (result.changes === 0) {
                return res.status(404).json({ message: 'Archivo no encontrado o no tienes permiso para actualizarlo.' });
            }

            res.status(200).json({ message: 'Metadatos del archivo actualizados exitosamente.' });

        } catch (error) {
            console.error('Error al actualizar metadatos del archivo:', error);
            res.status(500).json({ message: 'Error en el servidor al actualizar metadatos del archivo.', error: error.message });
        }
    });

    return router;
};
