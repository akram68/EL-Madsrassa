// Vérifie que database/schema.sql et les migrations aboutissent à la même base
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withEmptyDatabase } = require('./helpers');
const { applyMigrations } = require('../scripts/init-db');
const pool = require('../src/config/db');

const DATABASE = path.join(__dirname, '../../database');
const MIGRATIONS = path.join(DATABASE, 'migrations');
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');

async function describe(client) {
    const { rows: columns } = await client.query(
        `SELECT table_name, column_name, data_type, character_maximum_length, is_nullable, column_default
         FROM information_schema.columns WHERE table_schema = 'public' AND table_name <> 'migration'
         ORDER BY table_name, column_name`
    );
    const { rows: constraints } = await client.query(
        `SELECT conrelid::regclass::text AS table_name, conname, pg_get_constraintdef(oid) AS definition
         FROM pg_constraint
         WHERE connamespace = 'public'::regnamespace AND conrelid::regclass::text <> 'migration'
         ORDER BY table_name, conname`
    );
    const { rows: indexes } = await client.query(
        "SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename <> 'migration' ORDER BY indexname"
    );
    const { rows: rules } = await client.query(
        'SELECT code, nom, description, type_contrainte, poids, active FROM contrainte ORDER BY code'
    );
    const { rows: slots } = await client.query(
        `SELECT jour_semaine, heure_debut, heure_fin, type_creneau, periode, ordre
         FROM creneau ORDER BY jour_semaine, ordre`
    );
    return { columns, constraints, indexes, rules, slots };
}

test('une base existante migrée est identique à schema.sql et garde ses données', async () => {
    const files = fs.readdirSync(MIGRATIONS).filter((file) => file.endsWith('.sql')).sort();

    const [expected, migrated] = await Promise.all([
        withEmptyDatabase('schema', async (client) => {
            await client.query(read(DATABASE, 'schema.sql'));
            return describe(client);
        }),
        withEmptyDatabase('migration', async (client) => {
            // Base créée avant le suivi des migrations : 001 et 002 appliquées, mais pas enregistrées
            await client.query(read(MIGRATIONS, files[0]));
            await client.query(read(MIGRATIONS, files[1]));
            await client.query(`
                INSERT INTO niveau (nom) VALUES ('Collège');
                INSERT INTO classe (nom, niveau_id, annee_scolaire) VALUES ('6ème A', 1, '2026/2027');
                INSERT INTO matiere (nom) VALUES ('Français');
                INSERT INTO classe_matiere VALUES (1, 1, 3.5);
                INSERT INTO contrainte (nom, description, type_contrainte, poids)
                    VALUES ('Répartition équilibrée', 'Sur les cinq jours ouvrés', 'preference', 7);
                INSERT INTO enseignant (prenom, nom) VALUES ('Nadia', 'Benali'), ('Claire', 'Dubois');
                INSERT INTO salle (nom, type_salle, capacite) VALUES ('Salle 1', 'classe', 30);
                INSERT INTO indisponibilite (enseignant_id, creneau_id, motif) VALUES (1, 1, 'Formation');
                INSERT INTO version_emploi (nom, annee_scolaire) VALUES ('Version 1', '2026/2027');
                INSERT INTO seance (version_id, classe_id, matiere_id, enseignant_id, salle_id, creneau_id)
                    VALUES (1, 1, 1, 1, 1, 1);
                INSERT INTO remplacement (seance_id, enseignant_absent_id, enseignant_remplacant_id)
                    VALUES (1, 1, 2);`);

            assert.deepEqual(await applyMigrations(client), files);
            assert.deepEqual(await applyMigrations(client), [], 'une migration ne doit être appliquée qu’une fois');

            const { rows } = await client.query(
                `SELECT (SELECT COUNT(*) FROM classe)::int AS classes,
                        (SELECT COUNT(*) FROM enseignant)::int AS teachers,
                        (SELECT COUNT(*) FROM creneau)::int AS slots,
                        (SELECT motif || '/' || COALESCE(date_absence::text, 'hebdo') FROM indisponibilite) AS absence,
                        (SELECT statut FROM remplacement) AS replacement,
                        (SELECT volume_horaire FROM programme) AS volume,
                        (SELECT string_agg(ordre::text, '' ORDER BY heure_debut) FROM creneau
                         WHERE jour_semaine = 1) AS slot_order,
                        (SELECT COUNT(*) FROM enseignant_matiere)::int AS qualifications,
                        (SELECT poids FROM contrainte WHERE code = 'REPARTITION_EQUILIBREE') AS weight`
            );
            assert.deepEqual(rows[0], {
                classes: 1, teachers: 2, slots: 33, absence: 'Formation/hebdo',
                replacement: 'propose', volume: 4, slot_order: '1234567',
                qualifications: 1, weight: 7
            });

            // La base refuse elle-même un enseignant non habilité
            await assert.rejects(
                client.query(`INSERT INTO seance (version_id, classe_id, matiere_id, enseignant_id, salle_id, creneau_id)
                              VALUES (1, 1, 1, 2, 1, 2)`),
                { constraint: 'seance_habilitation_fkey' }
            );

            // Remis aux valeurs d'une base neuve pour comparer le reste
            await client.query(`UPDATE contrainte SET poids = 3, description = 'Les heures d''une classe sont étalées sur la semaine'
                                WHERE code = 'REPARTITION_EQUILIBREE'`);
            return describe(client);
        })
    ]);

    assert.deepEqual(migrated, expected);
    await pool.end();
});
