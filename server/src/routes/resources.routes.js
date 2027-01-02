const express = require('express');
const { choice } = require('../utils/validate');
const { createSubject } = require('../services/subjects');
const { createTeacher } = require('../services/teachers');

const router = express.Router();

const TYPES = { subject: 'Matière', teacher: 'Enseignant' };

// Formulaire « Ajouter une ressource » : crée une matière ou un enseignant selon le type
router.post('/', async (req, res) => {
    const type = choice(req.body.type, 'Type', TYPES);
    const created = type === 'subject'
        ? await createSubject(req.body)
        : await createTeacher(req.body);

    res.status(201).json({ ...created, type: TYPES[type] });
});

module.exports = router;
