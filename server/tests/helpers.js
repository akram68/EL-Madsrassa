require('dotenv').config({ quiet: true });

const { Client } = require('pg');

const connection = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'smarttimetable',
    password: process.env.DB_PASSWORD
};

const connectAdmin = async () => {
    const admin = new Client({ ...connection, database: process.env.DB_ADMIN_NAME || 'postgres' });
    await admin.connect();
    return admin;
};

// Exécute `work` dans une base vide, supprimée ensuite
async function withEmptyDatabase(name, work) {
    const database = `smarttimetable_test_${name}_${process.pid}_${Date.now()}`;
    const admin = await connectAdmin();
    try {
        await admin.query(`CREATE DATABASE ${database}`);
        const client = new Client({ ...connection, database });
        await client.connect();
        try {
            return await work(client);
        } finally {
            await client.end();
        }
    } finally {
        await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
        await admin.end();
    }
}

// Chaque fichier de test crée sa propre base puis la supprime : les données de
// développement ne sont jamais lues ni modifiées.
async function startTestApi() {
    const database = `smarttimetable_test_${process.pid}_${Date.now()}`;
    const admin = await connectAdmin();
    await admin.query(`CREATE DATABASE ${database}`);

    // config/db.js lit DB_NAME au chargement
    process.env.DB_NAME = database;
    const pool = require('../src/config/db');
    const app = require('../src/app');
    const { initDatabase } = require('../scripts/init-db');
    await initDatabase();

    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    async function call(method, path, body) {
        const response = await fetch(baseUrl + path, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        return { status: response.status, body: await response.json() };
    }

    return {
        pool,
        get: (path) => call('GET', path),
        post: (path, body) => call('POST', path, body),
        put: (path, body) => call('PUT', path, body),
        patch: (path, body) => call('PATCH', path, body),
        remove: (path) => call('DELETE', path),
        async stop() {
            await new Promise((resolve) => server.close(resolve));
            await pool.end();
            await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
            await admin.end();
        }
    };
}

module.exports = { startTestApi, withEmptyDatabase };
