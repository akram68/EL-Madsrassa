// Vérifie que database/schema.sql et les migrations aboutissent à la même base
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withEmptyDatabase } = require('./helpers');

const DATABASE = path.join(__dirname, '../../database');
const MIGRATIONS = path.join(DATABASE, 'migrations');
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');

async function describe(client) {
    const { rows: columns } = await client.query(
        `SELECT table_name, column_name, data_type, character_maximum_length, is_nullable, column_default
         FROM information_schema.columns WHERE table_schema = 'public'
         ORDER BY table_name, column_name`
    );
    const { rows: constraints } = await client.query(
        `SELECT conrelid::regclass::text AS table_name, conname, pg_get_constraintdef(oid) AS definition
         FROM pg_constraint WHERE connamespace = 'public'::regnamespace
         ORDER BY table_name, conname`
    );
    const { rows: indexes } = await client.query(
        "SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY indexname"
    );
    return { columns, constraints, indexes };
}

test('une base existante migrée est identique à schema.sql et garde ses données', async () => {
    const [initial, ...next] = fs.readdirSync(MIGRATIONS).filter((file) => file.endsWith('.sql')).sort();

    const [expected, migrated] = await Promise.all([
        withEmptyDatabase('schema', async (client) => {
            await client.query(read(DATABASE, 'schema.sql'));
            return describe(client);
        }),
        withEmptyDatabase('migration', async (client) => {
            await client.query(read(MIGRATIONS, initial));
            await client.query(`
                INSERT INTO niveau (nom) VALUES ('Collège');
                INSERT INTO classe (nom, niveau_id, annee_scolaire) VALUES ('6ème A', 1, '2026/2027');
                INSERT INTO matiere (nom) VALUES ('Français');
                INSERT INTO enseignant (prenom, nom) VALUES ('Nadia', 'Benali'), ('Claire', 'Dubois');
                INSERT INTO salle (nom, type_salle, capacite) VALUES ('Salle 1', 'classe', 30);
                INSERT INTO indisponibilite (enseignant_id, creneau_id, motif) VALUES (1, 1, 'Formation');
                INSERT INTO version_emploi (nom, annee_scolaire) VALUES ('Version 1', '2026/2027');
                INSERT INTO seance (version_id, classe_id, matiere_id, enseignant_id, salle_id, creneau_id)
                    VALUES (1, 1, 1, 1, 1, 1);
                INSERT INTO remplacement (seance_id, enseignant_absent_id, enseignant_remplacant_id)
                    VALUES (1, 1, 2);`);

            // Deux passages : relancer les migrations ne doit rien changer
            for (const file of [...next, initial, ...next]) await client.query(read(MIGRATIONS, file));

            const { rows } = await client.query(
                `SELECT (SELECT COUNT(*) FROM classe)::int AS classes,
                        (SELECT COUNT(*) FROM enseignant)::int AS teachers,
                        (SELECT COUNT(*) FROM creneau)::int AS slots,
                        (SELECT motif || '/' || COALESCE(date_absence::text, 'hebdo') FROM indisponibilite) AS absence,
                        (SELECT COUNT(*) FROM remplacement)::int AS replacements`
            );
            assert.deepEqual(rows[0], {
                classes: 1, teachers: 2, slots: 33, absence: 'Formation/hebdo', replacements: 1
            });
            return describe(client);
        })
    ]);

    assert.deepEqual(migrated, expected);
});
