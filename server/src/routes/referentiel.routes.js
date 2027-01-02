const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { text, integer, boolean, oneOf, time, id: parseId } = require('../utils/validate');
const { currentSchoolYear } = require('../utils/calendar');
const { withTransaction } = require('../utils/transaction');
const { allow } = require('../middleware/auth');
const { SLOT, loadReferentiel } = require('../services/referentiel');

const router = express.Router();
const managers = allow('administration');

const ROOM_TYPES = ['classe', 'laboratoire', 'informatique', 'gymnase'];

router.get('/referentiel', async (req, res) => {
    const ref = await loadReferentiel(pool);
    if (req.user.role === 'administration') return res.json(ref);

    // Les autres rôles ne reçoivent ni les emails ni les indisponibilités des collègues
    const mine = ref.enseignants.find((item) => item.utilisateur_id === req.user.id)?.id;
    res.json({
        ...ref,
        enseignants: ref.enseignants.map((item) => ({ ...item, email: '' })),
        indisponibilites: ref.indisponibilites.filter((item) => item.enseignant_id === mine)
    });
});

// Un volume de 0 retire la matière du programme du niveau
router.put('/programmes', managers, async (req, res) => {
    const niveauId = parseId(req.body.niveau_id, 'Niveau');
    const matiereId = parseId(req.body.matiere_id, 'Matière');
    const volume = integer(req.body.volume_horaire, 'Volume horaire', { max: 40 }) ?? 0;

    if (volume === 0) {
        await pool.query('DELETE FROM programme WHERE niveau_id = $1 AND matiere_id = $2', [niveauId, matiereId]);
    } else {
        await pool.query(
            `INSERT INTO programme (niveau_id, matiere_id, volume_horaire) VALUES ($1, $2, $3)
             ON CONFLICT (niveau_id, matiere_id) DO UPDATE SET volume_horaire = EXCLUDED.volume_horaire`,
            [niveauId, matiereId, volume]
        );
    }
    res.json({ ok: true });
});

async function readTeacher(client, body, id) {
    const userId = parseId(body.utilisateur_id, 'Utilisateur');
    const { rows: [user] } = await client.query(
        "SELECT nom, prenom, email, actif FROM utilisateur WHERE id = $1 AND role = 'enseignant'",
        [userId]
    );
    if (!user) throw new HttpError(400, 'Utilisateur : choisissez un compte enseignant');
    const { rows: linked } = await client.query(
        'SELECT 1 FROM enseignant WHERE utilisateur_id = $1 AND id IS DISTINCT FROM $2',
        [userId, id ?? null]
    );
    if (linked.length > 0) throw new HttpError(409, 'Ce compte a déjà une fiche enseignant');
    if (!Array.isArray(body.matiere_ids) || body.matiere_ids.length === 0) {
        throw new HttpError(400, 'Choisissez au moins une matière');
    }
    const subjectIds = body.matiere_ids.map((value) => parseId(value, 'Matière'));

    if (id) {
        const { rows } = await client.query(
            `SELECT 1 FROM seance s JOIN version_emploi v ON v.id = s.version_id AND v.statut <> 'archive'
             WHERE s.enseignant_id = $1 AND s.matiere_id <> ALL($2) LIMIT 1`,
            [id, subjectIds]
        );
        if (rows.length > 0) throw new HttpError(409, 'Une matière retirée est encore utilisée par des séances');
    }

    return {
        columns: {
            utilisateur_id: userId,
            nom: user.nom,
            prenom: user.prenom,
            email: user.email,
            actif: user.actif,
            volume_service_max: integer(body.volume_service_hebdo, 'Volume de service', { required: true, min: 1, max: 60 })
        },
        afterSave: async (teacherId) => {
            await client.query('DELETE FROM enseignant_matiere WHERE enseignant_id = $1', [teacherId]);
            await client.query(
                `INSERT INTO enseignant_matiere (enseignant_id, matiere_id)
                 SELECT DISTINCT $1::int, unnest($2::int[])`,
                [teacherId, subjectIds]
            );
        }
    };
}

async function readSlot(client, body, id) {
    const slot = {
        jour_semaine: integer(body.jour, 'Jour', { required: true, min: 1, max: 7 }),
        heure_debut: time(body.heure_debut, 'Début'),
        heure_fin: time(body.heure_fin, 'Fin'),
        ordre: integer(body.ordre, 'Ordre', { required: true, min: 1, max: 50 }),
        type_creneau: boolean(body.est_pause, 'Pause') ? 'pause' : 'cours',
        periode: oneOf(body.demi_journee, 'Demi-journée', ['matin', 'apres_midi'])
    };
    if (slot.heure_fin <= slot.heure_debut) throw new HttpError(400, 'Fin : doit être après le début');

    if (id && slot.type_creneau === 'pause') {
        const { rows } = await client.query('SELECT 1 FROM seance WHERE creneau_id = $1 LIMIT 1', [id]);
        if (rows.length > 0) throw new HttpError(409, 'Des séances sont placées sur ce créneau : il ne peut pas devenir une pause');
    }
    return { columns: slot };
}

// read() traduit les champs du formulaire en colonnes de la table
const RESOURCES = {
    niveaux: {
        table: 'niveau',
        returning: 'id, nom, ordre',
        read: (client, body) => ({
            columns: {
                nom: text(body.nom, 'Nom', { required: true, max: 100 }),
                ordre: integer(body.ordre, 'Ordre', { max: 1000 }) ?? 0
            }
        })
    },
    classes: {
        table: 'classe',
        returning: 'id, niveau_id, nom, effectif',
        onCreate: () => ({ annee_scolaire: currentSchoolYear() }),
        read: (client, body) => ({
            columns: {
                nom: text(body.nom, 'Nom', { required: true, max: 100 }),
                niveau_id: parseId(body.niveau_id, 'Niveau'),
                effectif: integer(body.effectif, 'Effectif')
            }
        })
    },
    matieres: {
        table: 'matiere',
        returning: 'id, code, nom, exigeante, type_salle_requise AS type_salle_requis',
        read: (client, body) => ({
            columns: {
                code: text(body.code, 'Code', { required: true, max: 20 }),
                nom: text(body.nom, 'Nom', { required: true, max: 100 }),
                exigeante: boolean(body.exigeante, 'Matière exigeante'),
                type_salle_requise: oneOf(body.type_salle_requis, 'Type de salle', ROOM_TYPES)
            }
        })
    },
    salles: {
        table: 'salle',
        returning: 'id, nom, type_salle AS type, capacite',
        read: (client, body) => ({
            columns: {
                nom: text(body.nom, 'Nom', { required: true, max: 100 }),
                type_salle: oneOf(body.type, 'Type', ROOM_TYPES),
                capacite: integer(body.capacite, 'Capacité', { min: 1 })
            }
        })
    },
    creneaux: { table: 'creneau', returning: SLOT, read: readSlot },
    enseignants: {
        table: 'enseignant',
        returning: 'id, utilisateur_id, nom, prenom, email, volume_service_max AS volume_service_hebdo',
        read: readTeacher
    }
};

// Les noms de tables et de colonnes viennent de RESOURCES, jamais de la requête
for (const [path, { table, returning, read, onCreate }] of Object.entries(RESOURCES)) {
    router.post(`/${path}`, managers, async (req, res) => {
        res.status(201).json(await withTransaction(async (client) => {
            const { columns, afterSave } = await read(client, req.body);
            const values = { ...columns, ...onCreate?.() };
            const names = Object.keys(values);
            const { rows } = await client.query(
                `INSERT INTO ${table} (${names.join(', ')})
                 VALUES (${names.map((_, index) => `$${index + 1}`).join(', ')}) RETURNING ${returning}`,
                Object.values(values)
            );
            await afterSave?.(rows[0].id);
            return rows[0];
        }));
    });

    router.put(`/${path}/:id`, managers, async (req, res) => {
        const id = parseId(req.params.id);
        res.json(await withTransaction(async (client) => {
            const { columns, afterSave } = await read(client, req.body, id);
            const names = Object.keys(columns);
            const { rows } = await client.query(
                `UPDATE ${table} SET ${names.map((name, index) => `${name} = $${index + 1}`).join(', ')}
                 WHERE id = $${names.length + 1} RETURNING ${returning}`,
                [...Object.values(columns), id]
            );
            if (rows.length === 0) throw new HttpError(404, 'Élément introuvable');
            await afterSave?.(id);
            return rows[0];
        }));
    });

    router.delete(`/${path}/:id`, managers, async (req, res) => {
        const { rowCount } = await pool.query(`DELETE FROM ${table} WHERE id = $1`, [parseId(req.params.id)]);
        if (rowCount === 0) throw new HttpError(404, 'Élément introuvable');
        res.json({ ok: true });
    });
}

module.exports = router;
