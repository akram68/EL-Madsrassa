const express = require('express');
const cors = require('cors');

const { notFound, errorHandler } = require('./middleware/errors');

const app = express();

app.use(cors());
app.use(express.json());

// Une requête sans corps JSON donne un objet vide plutôt que undefined
app.use((req, res, next) => {
    req.body ??= {};
    next();
});

// Santé du service et de PostgreSQL
app.use('/api/health', require('./routes/health.routes'));
app.use('/api/db-health', require('./routes/db-health.routes'));

// Référentiels
app.use('/api/levels', require('./routes/levels.routes'));
app.use('/api/classes', require('./routes/classes.routes'));
app.use('/api/subjects', require('./routes/subjects.routes'));
app.use('/api/teachers', require('./routes/teachers.routes'));
app.use('/api/resources', require('./routes/resources.routes'));
app.use('/api/rooms', require('./routes/rooms.routes'));
app.use('/api/slots', require('./routes/slots.routes'));
app.use('/api/constraints', require('./routes/constraints.routes'));

// Planification
app.use('/api/timetable', require('./routes/timetable.routes'));
app.use('/api/absences', require('./routes/absences.routes'));
app.use('/api/replacements', require('./routes/replacements.routes'));
app.use('/api/publications', require('./routes/publications.routes'));

// Indicateurs
app.use('/api/dashboard', require('./routes/dashboard.routes'));
app.use('/api/statistics', require('./routes/statistics.routes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
