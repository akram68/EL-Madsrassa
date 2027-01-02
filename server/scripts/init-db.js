// Applique les migrations de database/migrations, dans l'ordre, à la base de server/.env.
// Convient à une base neuve comme à une base existante : chaque migration peut être relancée
// et conserve les données. database/schema.sql décrit le résultat final.
require('dotenv').config({ quiet: true });

const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/db');

const MIGRATIONS = path.join(__dirname, '../../database/migrations');

async function initDatabase() {
    const files = fs.readdirSync(MIGRATIONS).filter((file) => file.endsWith('.sql')).sort();
    for (const file of files) {
        await pool.query(fs.readFileSync(path.join(MIGRATIONS, file), 'utf8'));
    }
    return files;
}

if (require.main === module) {
    initDatabase()
        .then((files) => console.log(`Base à jour : ${files.join(', ')}`))
        .catch((error) => {
            console.error('Échec de l’initialisation :', error.message || error.code);
            process.exitCode = 1;
        })
        .finally(() => pool.end());
}

module.exports = { initDatabase };
