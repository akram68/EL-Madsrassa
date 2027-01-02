require('dotenv').config({ quiet: true });
process.env.JWT_SECRET ??= 'secret-de-test';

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
    const { applyMigrations } = require('../scripts/init-db');
    await applyMigrations(pool);

    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    async function call(method, path, body, token) {
        const response = await fetch(baseUrl + path, {
            method,
            headers: {
                'Content-Type': 'application/json',
                ...(token && { Authorization: `Bearer ${token}` })
            },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        return { status: response.status, body: await response.json() };
    }

    // Client connecté avec un jeton, ou anonyme sans jeton
    const as = (token) => ({
        get: (path) => call('GET', path, undefined, token),
        post: (path, body) => call('POST', path, body, token),
        put: (path, body) => call('PUT', path, body, token),
        patch: (path, body) => call('PATCH', path, body, token),
        remove: (path) => call('DELETE', path, undefined, token)
    });

    return {
        pool,
        as,
        anonymous: as(),
        async login(email, password) {
            const { status, body } = await call('POST', '/auth/login', { email, mot_de_passe: password });
            if (status !== 200) throw new Error(`Connexion de ${email} : ${status} ${body.message}`);
            return { ...as(body.token), token: body.token, user: body.user };
        },
        async stop() {
            await new Promise((resolve) => server.close(resolve));
            await pool.end();
            await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
            await admin.end();
        }
    };
}

module.exports = { startTestApi, withEmptyDatabase };
