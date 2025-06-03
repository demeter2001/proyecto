// server.js

// Importar módulos necesarios
require('dotenv').config(); // Carga variables de entorno desde .env
const express = require('express');
const cors = require('cors'); // Middleware para habilitar Cross-Origin Resource Sharing (CORS)
const admin = require('firebase-admin'); // SDK para interactuar con Firebase desde un entorno de servidor
const path = require('path'); // Módulo path para manejar rutas de archivos
const { initializeDatabase, getDb } = require('./database'); // Importar funciones de SQLite

// Inicializar la aplicación Express
const app = express();
const PORT = process.env.PORT || 3000; // Puerto del servidor

// --- Configuración de Firebase Admin SDK ---
// Asegúrate de que 'firebase-admin.json' esté en la raíz de tu proyecto
const serviceAccount = require('./firebase-admin.json');

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

// Obtener referencia a Firebase Authentication
const auth = admin.auth();

// --- Middlewares ---
app.use(cors()); // Habilitar CORS para permitir solicitudes desde el frontend
app.use(express.json()); // Habilitar el parsing de JSON en las solicitudes

// Servir archivos estáticos desde la carpeta 'uploads'
// Esto hace que los archivos subidos localmente sean accesibles vía URL
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Directorio para guardar los archivos subidos
const UPLOADS_DIR = path.join(__dirname, 'uploads');

// Variable para la instancia de la base de datos SQLite
let sqliteDb;

// Función asíncrona para iniciar el servidor y la base de datos
async function startServer() {
    try {
        // 1. Inicializar la base de datos SQLite
        sqliteDb = await initializeDatabase();

        // 2. Importar y pasar las instancias necesarias a cada módulo de rutas
        // Ahora pasamos 'auth' y 'sqliteDb' a authRoutes
        const authRoutes = require('./routes/auth')(auth, sqliteDb);
        // Ahora pasamos 'sqliteDb', el middleware de autenticación y el directorio de uploads a fileRoutes
        const fileRoutes = require('./routes/files')(sqliteDb, authenticateToken, UPLOADS_DIR);
        // Ahora pasamos 'sqliteDb' y el middleware de autenticación a eventRoutes
        const eventRoutes = require('./routes/events')(sqliteDb, authenticateToken);

        // 3. Asignar las rutas a sus prefijos de API
        app.use('/api/auth', authRoutes);
        app.use('/api/files', fileRoutes);
        app.use('/api/events', eventRoutes);

        // Ruta de prueba para verificar que el backend está funcionando
        app.get('/', (req, res) => {
            res.status(200).json({ message: 'UniSync Backend está funcionando con almacenamiento local y SQLite!' });
        });

        // Manejador de errores global para capturar cualquier error no manejado en las rutas
        app.use((err, req, res, next) => {
            console.error(err.stack); // Imprimir el stack trace del error en la consola del servidor
            res.status(500).send('Algo salió mal en el servidor!'); // Enviar una respuesta de error genérica al cliente
        });

        // 4. Iniciar el servidor Express
        app.listen(PORT, () => {
            console.log(`Servidor backend de UniSync corriendo en http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error('Error FATAL al iniciar el servidor o la base de datos:', error);
        process.exit(1); // Salir de la aplicación si no se puede iniciar la base de datos
    }
}

// Middleware para verificar el token de autenticación de Firebase
async function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token == null) {
        return res.status(401).json({ message: 'Token de autenticación requerido.' });
    }

    try {
        const decodedToken = await auth.verifyIdToken(token);
        req.user = decodedToken; // Almacenar la información del usuario decodificada en req.user
        next(); // Continuar con la siguiente función de middleware/ruta
    } catch (error) {
        console.error('Error al verificar el token:', error);
        return res.status(403).json({ message: 'Token de autenticación inválido o expirado.' });
    }
}

// Iniciar el servidor
startServer();
