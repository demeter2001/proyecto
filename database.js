// database.js

const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs'); // Módulo para operaciones de sistema de archivos

// Ruta relativa al archivo de la base de datos SQLite
// Se creará en una carpeta 'data' en el mismo directorio que este archivo.
const DB_PATH = path.join(__dirname, 'data', 'uni-sync.db');

let db;

// Función para inicializar la base de datos y crear tablas si no existen
function initializeDatabase() {
    return new Promise((resolve, reject) => {
        // Asegurarse de que el directorio 'data' exista
        const dataDir = path.dirname(DB_PATH);
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }

        db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, (err) => {
            if (err) {
                console.error('Error al abrir/crear la base de datos SQLite:', err.message);
                reject(err);
            } else {
                console.log('Conectado a la base de datos SQLite:', DB_PATH);
                // Crear tablas si no existen, con tu esquema
                db.serialize(() => {
                    // Tabla Usuarios
                    // ADVERTENCIA DE SEGURIDAD: Almacenar contraseñas en texto plano es INSEGURO para producción.
                    // Para una aplicación real, usa un algoritmo de hashing como bcrypt.
                    db.run(`CREATE TABLE IF NOT EXISTS Usuarios (
                        id TEXT PRIMARY KEY,
                        nombre_usuario TEXT NOT NULL UNIQUE,
                        email TEXT NOT NULL UNIQUE,
                        password TEXT NOT NULL, -- Nuevo campo para la contraseña
                        fecha_registro INTEGER NOT NULL,
                        estado TEXT
                    )`, (err) => {
                        if (err) {
                            console.error('Error al crear tabla Usuarios:', err.message);
                            reject(err);
                        } else {
                            console.log('Tabla Usuarios verificada/creada.');
                        }
                    });

                    // Tabla Archivos
                    db.run(`CREATE TABLE IF NOT EXISTS Archivos (
                        id TEXT PRIMARY KEY,
                        id_usuario_propietario TEXT NOT NULL,
                        nombre_archivo TEXT NOT NULL,
                        ruta_archivo TEXT NOT NULL, -- Ruta completa en el servidor
                        tipo_mime TEXT,
                        tamano INTEGER,
                        descripcion TEXT,
                        fecha_subida INTEGER NOT NULL,
                        FOREIGN KEY (id_usuario_propietario) REFERENCES Usuarios(id) ON DELETE CASCADE
                    )`, (err) => {
                        if (err) {
                            console.error('Error al crear tabla Archivos:', err.message);
                            reject(err);
                        } else {
                            console.log('Tabla Archivos verificada/creada.');
                        }
                    });

                    // Tabla Compartidos (se mantiene por si se usa en el futuro para compartir,
                    // aunque la lógica de compartir no está implementada en este alcance)
                    db.run(`CREATE TABLE IF NOT EXISTS Compartidos (
                        id_archivo TEXT NOT NULL,
                        id_usuario_compartido_con TEXT NOT NULL,
                        fecha_compartido INTEGER NOT NULL,
                        PRIMARY KEY (id_archivo, id_usuario_compartido_con),
                        FOREIGN KEY (id_archivo) REFERENCES Archivos(id) ON DELETE CASCADE,
                        FOREIGN KEY (id_usuario_compartido_con) REFERENCES Usuarios(id) ON DELETE CASCADE
                    )`, (err) => {
                        if (err) {
                            console.error('Error al crear tabla Compartidos:', err.message);
                            reject(err);
                        } else {
                            console.log('Tabla Compartidos verificada/creada.');
                        }
                    });

                    // Tabla Events
                    db.run(`CREATE TABLE IF NOT EXISTS events (
                        id TEXT PRIMARY KEY,
                        userId TEXT NOT NULL,
                        title TEXT NOT NULL,
                        date TEXT NOT NULL, -- Almacenar como 'YYYY-MM-DD'
                        description TEXT,
                        createdAt INTEGER,
                        updatedAt INTEGER,
                        FOREIGN KEY (userId) REFERENCES Usuarios(id) ON DELETE CASCADE
                    )`, (err) => {
                        if (err) {
                            console.error('Error al crear tabla events:', err.message);
                            reject(err);
                        } else {
                            console.log('Tabla events verificada/creada.');
                            resolve(db); // Resuelve la promesa con la instancia de la DB
                        }
                    });
                });
            }
        });
    });
}

// Exportar la función de inicialización y la instancia de la base de datos
module.exports = {
    initializeDatabase,
    getDb: () => db
};
