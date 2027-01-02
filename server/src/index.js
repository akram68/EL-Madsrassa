require('dotenv').config({ quiet: true });

const app = require('./app');

const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', (error) => {
    if (error) {
        console.error(`Impossible de démarrer l'API sur le port ${PORT}:`, error.message);
        process.exit(1);
    }

    console.log(`SmartTimetable API running on port ${PORT}`);
});
