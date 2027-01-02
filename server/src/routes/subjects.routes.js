const express = require('express');
const pool = require('../config/db');
const { deleteById } = require('../utils/references');
const { listSubjects, getSubject, createSubject, updateSubject } = require('../services/subjects');

const router = express.Router();

router.get('/', async (req, res) => {
    res.json(await listSubjects());
});

router.get('/:id', async (req, res) => {
    res.json(await getSubject(req.params.id));
});

router.post('/', async (req, res) => {
    res.status(201).json(await createSubject(req.body));
});

// Les champs absents gardent leur valeur actuelle
router.put('/:id', async (req, res) => {
    res.json(await updateSubject(req.params.id, req.body));
});

router.delete('/:id', async (req, res) => {
    await deleteById(pool, 'subject', req.params.id);
    res.json({ message: 'Matière supprimée' });
});

module.exports = router;
