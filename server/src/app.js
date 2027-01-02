const express = require('express');
const cors = require('cors');

const { authenticate } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errors');

const app = express();

app.use(cors());
// L'import CSV d'élèves dépasse la limite par défaut de 100 ko
app.use(express.json({ limit: '1mb' }));

// Une requête sans corps JSON donne un objet vide plutôt que undefined
app.use((req, res, next) => {
    req.body ??= {};
    next();
});

// Routes publiques
app.use('/api/health', require('./routes/health.routes'));
app.use('/api/db-health', require('./routes/db-health.routes'));
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/public', require('./routes/public.routes'));

// Tout ce qui suit demande une session valide
app.use('/api', authenticate);

app.use('/api/me', require('./routes/me.routes'));
app.use('/api/utilisateurs', require('./routes/utilisateurs.routes'));
app.use('/api/audit', require('./routes/audit.routes'));
app.use('/api/notifications', require('./routes/notifications.routes'));
app.use('/api/eleves', require('./routes/eleves.routes'));
app.use('/api/versions', require('./routes/versions.routes'));
app.use('/api/seances', require('./routes/seances.routes'));
app.use('/api/remplacements', require('./routes/remplacements.routes'));
app.use('/api/contraintes', require('./routes/contraintes.routes'));
// /referentiel, /programmes, /niveaux, /classes, /matieres, /salles, /creneaux, /enseignants
app.use('/api', require('./routes/referentiel.routes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
