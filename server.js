// server.js

// Importar módulos necesarios
require('dotenv').config(); // Carga variables de entorno desde .env (opcional para local)
const express = require('express');
const cors = require('cors'); // Middleware para habilitar Cross-Origin Resource Sharing (CORS)
const path = require('path'); // Módulo path para manejar rutas de archivos
const { initializeDatabase, getDb } = require('./database'); // Importar funciones de SQLite
const { v4: uuidv4 } = require('uuid'); // Para generar IDs únicos para tokens de sesión

// Inicializar la aplicación Express
const app = express();
const PORT = process.env.PORT || 3000; // Puerto del servidor

// Almacén simple para tokens de sesión (en producción usar una base de datos o Redis)
// { token: userId }
const activeSessions = new Map();

// --- Middlewares ---
// Habilitar CORS para permitir solicitudes desde el frontend (puede no ser necesario si se sirve todo desde el mismo origen)
app.use(cors());
// Habilitar el parsing de JSON en las solicitudes
app.use(express.json());

// Servir archivos estáticos del frontend desde la carpeta 'public'
// ¡IMPORTANTE! Asegúrate de que todos tus archivos HTML, CSS, JS del frontend
// (index.htm, login.html, auth.js, etc.) estén dentro de una carpeta llamada 'public'
// en la raíz de tu proyecto backend.
app.use(express.static(path.join(__dirname, 'public')));

// Directorio para guardar los archivos subidos (relativo al server.js)
const UPLOADS_DIR = path.join(__dirname, 'uploads');
app.set('uploadDir', UPLOADS_DIR); // Guardar en app para acceder en Multer

// Middleware de autenticación personalizado (sin Firebase Admin)
// Este middleware verifica si el usuario está autenticado localmente
const authenticateToken = (req, res, next) => {
    // Obtener el token del encabezado de autorización
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Formato: Bearer TOKEN

    if (token == null) {
        return res.status(401).json({ message: 'Acceso denegado. No se proporcionó token de autenticación.' });
    }

    // Buscar el userId asociado al token en las sesiones activas
    const userId = activeSessions.get(token);

    if (!userId) {
        return res.status(403).json({ message: 'Token de autenticación inválido o expirado.' });
    }

    // Adjuntar el userId al objeto de solicitud para que las rutas lo puedan usar
    req.user = { uid: userId };
    next(); // Continuar con la siguiente función de middleware/ruta
};

// Iniciar la base de datos y el servidor
initializeDatabase().then(sqliteDb => {
        // 1. Inicializar las rutas de la API, pasando la instancia de la base de datos y el middleware
        // Importar las rutas y pasar las dependencias necesarias
        const authRoutes = require('./routes/auth')(getDb(), authenticateToken, activeSessions); // Pasa activeSessions
        const fileRoutes = require('./routes/files')(getDb(), authenticateToken, UPLOADS_DIR);
        const eventRoutes = require('./routes/events')(getDb(), authenticateToken);

        // 2. Asignar las rutas a sus prefijos de API
        app.use('/api/auth', authRoutes);
        app.use('/api/files', fileRoutes);
        app.use('/api/events', eventRoutes);

        // Ruta de prueba para verificar que el backend está funcionando
        app.get('/api', (req, res) => {
            res.status(200).json({ message: 'UniSync Backend está funcionando con almacenamiento local y SQLite!' });
        });

        // Manejador de errores global para capturar cualquier error no manejado en las rutas
        app.use((err, req, res, next) => {
            console.error(err.stack); // Imprimir el stack trace del error en la consola del servidor
            res.status(500).send('Algo salió mal en el servidor!'); // Enviar una respuesta de error genérica al cliente
        });

        // 3. Iniciar el servidor Express
        app.listen(PORT, () => {
            console.log(`Servidor backend de UniSync corriendo en http://localhost:${PORT}`);
            console.log(`Frontend disponible en http://localhost:${PORT}/index.htm`);
        });

    }).catch(error => {
        console.error('Error FATAL al iniciar el servidor o la base de datos:', error);
        process.exit(1); // Salir de la aplicación si la DB no se inicializa
});
