
const { Pool, types } = require('pg');

// Les colonnes TIMESTAMP du schéma n'ont pas de fuseau : on les écrit et on les relit en UTC,
// sinon les dates se décalent quand PostgreSQL et Node n'ont pas le même fuseau.
types.setTypeParser(types.builtins.TIMESTAMP, (value) => new Date(`${value.replace(' ', 'T')}Z`));

// Une DATE reste le texte AAAA-MM-JJ : la convertir en Date pourrait changer le jour
types.setTypeParser(types.builtins.DATE, (value) => value);

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'smarttimetable',
    user: process.env.DB_USER || 'smarttimetable',
    password: process.env.DB_PASSWORD,
    options: '-c timezone=UTC'
});

// Signaler les erreurs inattendues de connexion
pool.on('error', (error) => {
    console.error('Unexpected PostgreSQL error:', error.message);
});

module.exports = pool;
