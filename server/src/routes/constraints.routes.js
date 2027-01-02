const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { text, boolean, choice, id: parseId } = require('../utils/validate');

const router = express.Router();

const CATEGORIES = { obligatoire: 'Obligatoire', preference: 'Préférence' };

// contrainte.poids va de 1 à 10 : « Score 25% » est stocké 5, une règle bloquante 10
const POINTS_PER_WEIGHT = 5;
const BLOCKING_WEIGHT = 10;

const toApi = (row) => ({
    id: row.id,
    name: row.nom,
    category: CATEGORIES[row.type_contrainte],
    detail: row.description,
    weight: row.type_contrainte === 'obligatoire'
        ? 'Bloquant'
        : `Score ${row.poids * POINTS_PER_WEIGHT}%`,
    active: row.active
});

function readWeight(value, category) {
    if (category === 'obligatoire') return BLOCKING_WEIGHT;

    const label = text(value, 'Poids', { required: true });
    const points = Number(label.match(/^Score (\d+) ?%$/i)?.[1]);
    const weight = points / POINTS_PER_WEIGHT;

    if (!Number.isInteger(weight) || weight < 1 || weight > 10) {
        throw new HttpError(400, 'Poids : une préférence attend un score de 5% à 50%, par pas de 5 (ex. Score 25%)');
    }
    return weight;
}

function readConstraint(body) {
    const category = choice(body.category, 'Type', CATEGORIES);
    return [
        text(body.name, 'Nom de la règle', { required: true, max: 150 }),
        text(body.detail, 'Description', { required: true }),
        category,
        readWeight(body.weight, category),
        boolean(body.active ?? true, 'Active')
    ];
}

async function getConstraint(id) {
    const { rows } = await pool.query('SELECT * FROM contrainte WHERE id = $1', [parseId(id)]);
    if (rows.length === 0) throw new HttpError(404, 'Contrainte introuvable');
    return toApi(rows[0]);
}

router.get('/', async (req, res) => {
    const { rows } = await pool.query(
        'SELECT * FROM contrainte ORDER BY type_contrainte, poids DESC, id'
    );
    res.json(rows.map(toApi));
});

router.post('/', async (req, res) => {
    const { rows } = await pool.query(
        `INSERT INTO contrainte (nom, description, type_contrainte, poids, active)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        readConstraint(req.body)
    );
    res.status(201).json(toApi(rows[0]));
});

// Les champs absents gardent leur valeur actuelle
router.put('/:id', async (req, res) => {
    const current = await getConstraint(req.params.id);
    const { rows } = await pool.query(
        `UPDATE contrainte
         SET nom = $1, description = $2, type_contrainte = $3, poids = $4, active = $5
         WHERE id = $6 RETURNING *`,
        [...readConstraint({ ...current, ...req.body }), current.id]
    );
    res.json(toApi(rows[0]));
});

router.delete('/:id', async (req, res) => {
    const { rowCount } = await pool.query(
        'DELETE FROM contrainte WHERE id = $1',
        [parseId(req.params.id)]
    );
    if (rowCount === 0) throw new HttpError(404, 'Contrainte introuvable');
    res.json({ message: 'Contrainte supprimée' });
});

module.exports = router;
