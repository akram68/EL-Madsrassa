// Applique les migrations de database/migrations à la base de server/.env, dans l'ordre et une
// seule fois chacune (la table « migration » garde la liste). Les données sont conservées.
// database/schema.sql décrit le résultat final.
require('dotenv').config({ quiet: true });

const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/config/db');

const MIGRATIONS = path.join(__dirname, '../../database/migrations');

// Renvoie les fichiers appliqués lors de cet appel
async function applyMigrations(db) {
    await db.query(
        `CREATE TABLE IF NOT EXISTS migration (
            fichier VARCHAR(255) PRIMARY KEY,
            date_application TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
    );
    const { rows } = await db.query('SELECT fichier FROM migration');
    const done = new Set(rows.map((row) => row.fichier));
    const pending = fs.readdirSync(MIGRATIONS)
        .filter((file) => file.endsWith('.sql') && !done.has(file))
        .sort();

    for (const file of pending) {
        await db.query(fs.readFileSync(path.join(MIGRATIONS, file), 'utf8'));
        await db.query('INSERT INTO migration (fichier) VALUES ($1)', [file]);
    }
    return pending;
}

if (require.main === module) {
    applyMigrations(pool)
        .then((files) => console.log(files.length > 0
            ? `Base mise à jour : ${files.join(', ')}`
            : 'La base est déjà à jour.'))
        .catch((error) => {
            console.error('Échec de la mise à jour :', error.message || error.code);
            process.exitCode = 1;
        })
        .finally(() => pool.end());
}

module.exports = { applyMigrations };
