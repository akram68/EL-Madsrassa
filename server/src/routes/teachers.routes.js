
const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// GET : récupérer tous les enseignants
router.get('/', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM teachers ORDER BY id'
        );
        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ message: 'Erreur serveur' });
    }
});

// POST : ajouter un enseignant
router.post('/', async (req, res) => {
    try {
        const { first_name, last_name, email, weekly_service_hours } = req.body;

        if (!first_name || !last_name) {
            return res.status(400).json({
                message: 'Prénom et nom obligatoires'
            });
        }

        const result = await pool.query(
            `INSERT INTO teachers
             (first_name, last_name, email, weekly_service_hours)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [first_name, last_name, email || null, weekly_service_hours || 0]
        );

        res.status(201).json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ message: 'Erreur serveur' });
    }
});

// PUT : modifier un enseignant
router.put('/:id', async (req, res) => {
    try {
        const { first_name, last_name, email, weekly_service_hours } = req.body;

        const result = await pool.query(
            `UPDATE teachers
             SET first_name = $1,
                 last_name = $2,
                 email = $3,
                 weekly_service_hours = $4
             WHERE id = $5
             RETURNING *`,
            [first_name, last_name, email || null, weekly_service_hours || 0, req.params.id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: 'Enseignant introuvable' });
        }

        res.json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ message: 'Erreur serveur' });
    }
});

// DELETE : supprimer un enseignant
router.delete('/:id', async (req, res) => {
    try {
        const result = await pool.query(
            'DELETE FROM teachers WHERE id = $1 RETURNING *',
            [req.params.id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ message: 'Enseignant introuvable' });
        }

        res.json({ message: 'Enseignant supprimé' });
    } catch (error) {
        res.status(500).json({ message: 'Erreur serveur' });
    }
});

module.exports = router;
