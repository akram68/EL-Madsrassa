const express = require('express');
const pool = require('../config/db');
const { deleteById } = require('../utils/references');
const { listTeachers, getTeacher, createTeacher, updateTeacher } = require('../services/teachers');

const router = express.Router();

// GET : récupérer tous les enseignants
router.get('/', async (req, res) => {
    res.json(await listTeachers());
});

router.get('/:id', async (req, res) => {
    res.json(await getTeacher(req.params.id));
});

// POST : ajouter un enseignant
router.post('/', async (req, res) => {
    res.status(201).json(await createTeacher(req.body));
});

// PUT : modifier un enseignant (les champs absents gardent leur valeur actuelle)
router.put('/:id', async (req, res) => {
    res.json(await updateTeacher(req.params.id, req.body));
});

// DELETE : supprimer un enseignant
router.delete('/:id', async (req, res) => {
    await deleteById(pool, 'teacher', req.params.id);
    res.json({ message: 'Enseignant supprimé' });
});

module.exports = router;
