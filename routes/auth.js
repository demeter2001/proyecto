// routes/auth.js

const express = require('express');
const router = express.Router();

// Recibe la instancia de Firebase Auth y la instancia de la base de datos SQLite
module.exports = (auth, sqliteDb) => {

    // Ruta de registro de usuario
    router.post('/register', async (req, res) => {
        // Ahora esperamos uid, email y username del frontend
        const { uid, email, username } = req.body; // <--- ¡CORREGIDO! Ya no esperamos 'password' aquí

        // Validar que los datos necesarios estén presentes
        if (!uid || !email || !username) { // <--- ¡CORREGIDO! La validación ahora es para uid, email, username
            return res.status(400).json({ message: 'UID, correo electrónico y nombre de usuario son requeridos.' });
        }

        try {
            // NOTA: La creación del usuario en Firebase Auth se hace desde el frontend.
            // Esta ruta del backend solo se encarga de guardar la información adicional en SQLite.
            // Si el usuario ya existe en Firebase Auth, el frontend ya lo habrá manejado.

            // Guardar información adicional del usuario en tu tabla 'Usuarios' de SQLite
            const fechaRegistro = Date.now(); // Timestamp en milisegundos
            const estado = 'activo'; // Estado por defecto

            console.log('--- Intentando insertar usuario en SQLite ---');
            console.log(`Datos: ID=${uid}, Nombre=${username}, Email=${email}, Fecha=${fechaRegistro}, Estado=${estado}`);
            console.log('-------------------------------------------');

            try {
                await new Promise((resolve, reject) => {
                    sqliteDb.run(
                        `INSERT INTO Usuarios (id, nombre_usuario, email, fecha_registro, estado) VALUES (?, ?, ?, ?, ?)`,
                        [uid, username, email, fechaRegistro, estado], // Usamos el UID recibido del frontend
                        function(err) {
                            if (err) {
                                console.error('ERROR SQLite al insertar usuario en tabla Usuarios:', err.message); // Log más específico
                                reject(err); // Rechazar la promesa si hay un error en la DB
                            } else {
                                console.log(`Fila insertada en Usuarios. Cambios: ${this.changes}`); // Confirma si se insertó una fila
                                resolve(); // Resolver si la operación fue exitosa
                            }
                        }
                    );
                });

                console.log(`Usuario ${username} (${uid}) guardado exitosamente en SQLite.`);
                res.status(201).json({ message: 'Usuario registrado exitosamente.', uid: uid });

            } catch (dbError) {
                console.error('Error general al guardar perfil de usuario en SQLite después de Firebase Auth:', dbError);
                // Si falla la DB, informamos del error al cliente.
                return res.status(500).json({ message: 'Error en el servidor al guardar perfil de usuario en la base de datos.', error: dbError.message });
            }

        } catch (error) {
            // Este catch debería capturar errores si la lógica de Firebase Auth estuviera aquí,
            // pero como se maneja en el frontend, es menos probable que se active.
            console.error('Error inesperado en la ruta de registro del backend:', error);
            res.status(500).json({ message: 'Error interno del servidor.', error: error.message });
        }
    });

    // Ruta de inicio de sesión (simulada para obtener un ID token)
    router.post('/login', async (req, res) => {
        res.status(200).json({ message: 'El login debe ser manejado por el frontend (Firebase Client SDK) y luego el ID Token enviado para rutas protegidas.' });
    });

    return router;
};
