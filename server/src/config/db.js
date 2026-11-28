
const { Pool } = require('pg');

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'smarttimetable',
    user: process.env.DB_USER || 'smarttimetable',
    password: process.env.DB_PASSWORD
});

// Signaler les erreurs inattendues de connexion
pool.on('error', (error) => {
    console.error('Unexpected PostgreSQL error:', error.message);
});

module.exports = pool;
