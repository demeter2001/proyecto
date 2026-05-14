// routes/auth.js (Backend)

const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid'); // Para generar IDs únicos

// Recibe la instancia de la base de datos SQLite, el middleware de autenticación
// y el mapa de sesiones activas.
module.exports = (sqliteDb, authenticateToken, activeSessions) => {

    // Ruta de registro de usuario
    router.post('/register', async (req, res) => {
        const { username, email, password } = req.body;

        if (!username || !email || !password) {
            return res.status(400).json({ message: 'Nombre de usuario, correo electrónico y contraseña son requeridos.' });
        }

        try {
            // Verificar si el correo o nombre de usuario ya existen
            const existingUser = await new Promise((resolve, reject) => {
                sqliteDb.get(`SELECT id FROM Usuarios WHERE email = ? OR nombre_usuario = ?`, [email, username], (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                });
            });

            if (existingUser) {
                if (existingUser.email === email) {
                    return res.status(409).json({ message: 'El correo electrónico ya está registrado.' });
                }
                if (existingUser.nombre_usuario === username) {
                    return res.status(409).json({ message: 'El nombre de usuario ya está en uso.' });
                }
            }

            const userId = uuidv4(); // Generar un ID único para el usuario
            const fechaRegistro = Date.now();
            const estado = 'activo';

            // ADVERTENCIA DE SEGURIDAD: Almacenar contraseñas en texto plano es INSEGURO para producción.
            // Para una aplicación real, usa un algoritmo de hashing como bcrypt.
            await new Promise((resolve, reject) => {
                sqliteDb.run(
                    `INSERT INTO Usuarios (id, nombre_usuario, email, password, fecha_registro, estado) VALUES (?, ?, ?, ?, ?, ?)`,
                    [userId, username, email, password, fechaRegistro, estado],
                    function(err) {
                        if (err) {
                            console.error('ERROR SQLite al insertar usuario en tabla Usuarios:', err.message);
                            reject(err);
                        } else {
                            resolve(this);
                        }
                    }
                );
            });

            // Generar un token de sesión para el nuevo usuario
            const sessionToken = uuidv4();
            activeSessions.set(sessionToken, userId); // Guardar en el mapa de sesiones

            res.status(201).json({ message: 'Usuario registrado exitosamente.', userId, sessionToken });

        } catch (error) {
            console.error('Error al registrar usuario:', error);
            res.status(500).json({ message: 'Error en el servidor al registrar usuario.', error: error.message });
        }
    });

    // Ruta de inicio de sesión de usuario
    router.post('/login', async (req, res) => {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: 'Correo electrónico y contraseña son requeridos.' });
        }

        try {
            const user = await new Promise((resolve, reject) => {
                sqliteDb.get(`SELECT id, nombre_usuario, email, password FROM Usuarios WHERE email = ?`, [email], (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                });
            });

            if (!user) {
                return res.status(401).json({ message: 'Credenciales inválidas.' });
            }

            // ADVERTENCIA DE SEGURIDAD: Comparación de contraseña en texto plano.
            // En producción, aquí compararías el hash de la contraseña.
            if (user.password !== password) {
                return res.status(401).json({ message: 'Credenciales inválidas.' });
            }

            // Generar un token de sesión
            const sessionToken = uuidv4();
            activeSessions.set(sessionToken, user.id); // Guardar en el mapa de sesiones

            res.status(200).json({
                message: 'Inicio de sesión exitoso.',
                user: {
                    uid: user.id,
                    username: user.nombre_usuario,
                    email: user.email
                },
                sessionToken
            });

        } catch (error) {
            console.error('Error al iniciar sesión:', error);
            res.status(500).json({ message: 'Error en el servidor al iniciar sesión.', error: error.message });
        }
    });

    // Ruta para obtener y actualizar el perfil del usuario
    router.get('/profile', authenticateToken, async (req, res) => {
        const userId = req.user.uid;

        try {
            const userProfile = await new Promise((resolve, reject) => {
                sqliteDb.get(`SELECT nombre_usuario, email FROM Usuarios WHERE id = ?`, [userId], (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                });
            });

            if (!userProfile) {
                return res.status(404).json({ message: 'Perfil de usuario no encontrado.' });
            }

            res.status(200).json({ profile: userProfile });

        } catch (error) {
            console.error('Error al obtener perfil de usuario:', error);
            res.status(500).json({ message: 'Error en el servidor al obtener perfil.', error: error.message });
        }
    });

    router.put('/profile', authenticateToken, async (req, res) => {
        const userId = req.user.uid;
        const { username, email } = req.body;

        if (!username || !email) {
            return res.status(400).json({ message: 'Nombre de usuario y correo electrónico son requeridos.' });
        }

        try {
            // Verificar si el nuevo correo o nombre de usuario ya existen por otro usuario
            const existingUser = await new Promise((resolve, reject) => {
                sqliteDb.get(`SELECT id FROM Usuarios WHERE (email = ? OR nombre_usuario = ?) AND id != ?`, [email, username, userId], (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                });
            });

            if (existingUser) {
                return res.status(409).json({ message: 'El correo electrónico o nombre de usuario ya está en uso por otra cuenta.' });
            }

            const result = await new Promise((resolve, reject) => {
                sqliteDb.run(
                    `UPDATE Usuarios SET nombre_usuario = ?, email = ? WHERE id = ?`,
                    [username, email, userId],
                    function(err) {
                        if (err) {
                            console.error('ERROR SQLite al actualizar perfil de usuario:', err.message);
                            reject(err);
                        } else {
                            resolve(this);
                        }
                    }
                );
            });

            if (result.changes === 0) {
                console.warn(`No se realizaron cambios en el perfil de SQLite para el usuario ${userId}.`);
                return res.status(200).json({ message: 'Perfil de usuario actualizado exitosamente, o no se detectaron cambios.' });
            }

            res.status(200).json({ message: 'Perfil de usuario actualizado exitosamente.' });

        } catch (error) {
            console.error('Error al actualizar perfil de usuario:', error);
            res.status(500).json({ message: 'Error en el servidor al actualizar perfil.', error: error.message });
        }
    });

    // Nueva ruta para cambiar la contraseña (requiere la contraseña actual)
    router.post('/change-password', authenticateToken, async (req, res) => {
        const userId = req.user.uid;
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            return res.status(400).json({ message: 'La contraseña actual y la nueva contraseña son requeridas.' });
        }

        if (currentPassword === newPassword) {
            return res.status(400).json({ message: 'La nueva contraseña no puede ser igual a la actual.' });
        }

        try {
            const user = await new Promise((resolve, reject) => {
                sqliteDb.get(`SELECT password FROM Usuarios WHERE id = ?`, [userId], (err, row) => {
                    if (err) reject(err);
                    else resolve(row);
                });
            });

            if (!user || user.password !== currentPassword) { // Comparación en texto plano
                return res.status(401).json({ message: 'Contraseña actual incorrecta.' });
            }

            const result = await new Promise((resolve, reject) => {
                sqliteDb.run(
                    `UPDATE Usuarios SET password = ? WHERE id = ?`,
                    [newPassword, userId],
                    function(err) {
                        if (err) {
                            console.error('ERROR SQLite al actualizar contraseña:', err.message);
                            reject(err);
                        } else {
                            resolve(this);
                        }
                    }
                );
            });

            if (result.changes === 0) {
                return res.status(500).json({ message: 'No se pudo actualizar la contraseña.' });
            }

            res.status(200).json({ message: 'Contraseña actualizada exitosamente.' });

        } catch (error) {
            console.error('Error al cambiar contraseña:', error);
            res.status(500).json({ message: 'Error en el servidor al cambiar contraseña.', error: error.message });
        }
    });


    // Ruta de cierre de sesión
    router.post('/logout', authenticateToken, (req, res) => {
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1];

        if (token) {
            activeSessions.delete(token); // Eliminar el token del mapa de sesiones activas
            res.status(200).json({ message: 'Sesión cerrada exitosamente.' });
        } else {
            res.status(400).json({ message: 'No se proporcionó token para cerrar sesión.' });
        }
    });

    return router;
};
