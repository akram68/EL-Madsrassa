const express = require('express');
const pool = require('../config/db');
const { text, number, choice } = require('../utils/validate');
const { findById, deleteById } = require('../utils/references');
const { ROOM_TYPES } = require('../utils/room-types');

const router = express.Router();

const STATUSES = { true: 'Disponible', false: 'Maintenance' };

const toApi = (room) => ({
    id: room.id,
    name: room.nom,
    type: ROOM_TYPES[room.type_salle],
    capacity: room.capacite,
    equipment: room.equipements,
    status: STATUSES[room.disponible]
});

function readRoom(body) {
    return [
        text(body.name, 'Nom', { required: true, max: 100 }),
        choice(body.type, 'Type', ROOM_TYPES),
        number(body.capacity, 'Capacité', { required: true, min: 1 }),
        choice(body.status ?? 'Disponible', 'Statut', STATUSES) === 'true',
        text(body.equipment, 'Équipements')
    ];
}

router.get('/', async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM salle ORDER BY nom');
    res.json(rows.map(toApi));
});

router.get('/:id', async (req, res) => {
    res.json(toApi(await findById(pool, 'room', req.params.id)));
});

router.post('/', async (req, res) => {
    const { rows } = await pool.query(
        `INSERT INTO salle (nom, type_salle, capacite, disponible, equipements)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        readRoom(req.body)
    );
    res.status(201).json(toApi(rows[0]));
});

// Les champs absents gardent leur valeur actuelle
router.put('/:id', async (req, res) => {
    const current = toApi(await findById(pool, 'room', req.params.id));
    const { rows } = await pool.query(
        `UPDATE salle
         SET nom = $1, type_salle = $2, capacite = $3, disponible = $4, equipements = $5
         WHERE id = $6 RETURNING *`,
        [...readRoom({ ...current, ...req.body }), current.id]
    );
    res.json(toApi(rows[0]));
});

router.delete('/:id', async (req, res) => {
    await deleteById(pool, 'room', req.params.id);
    res.json({ message: 'Salle supprimée' });
});

module.exports = router;
