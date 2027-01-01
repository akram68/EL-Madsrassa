
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const healthRoutes = require('./routes/health.routes');
const dbHealthRoutes = require('./routes/db-health.routes');
const teachersRoutes = require('./routes/teachers.routes');
const app = express();

app.use(cors());
app.use(express.json());

// Backend health check
app.use('/api/health', healthRoutes);

// PostgreSQL health check
app.use('/api/db-health', dbHealthRoutes);


app.use('/api/teachers', teachersRoutes);
const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
    console.log(`SmartTimetable API running on port ${PORT}`);
});
