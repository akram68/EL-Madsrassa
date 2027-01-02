const { HttpError } = require('./http-error');
const { isEmpty } = require('./validate');

// creneau.jour_semaine : 1 = lundi … 7 = dimanche
const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

const dayName = (weekday) => DAYS[weekday - 1];

// L'année scolaire change en août : janvier 2027 appartient à 2026/2027
function currentSchoolYear(date = new Date()) {
    if (process.env.ANNEE_SCOLAIRE) return process.env.ANNEE_SCOLAIRE;
    const start = date.getMonth() >= 7 ? date.getFullYear() : date.getFullYear() - 1;
    return `${start}/${start + 1}`;
}

// Accepte « Lundi » (formulaire) ou l'index 0-6 (champ `day` du calendrier)
function weekdayFromDay(value) {
    if (isEmpty(value)) throw new HttpError(400, 'Jour : champ obligatoire');

    const clean = String(value).trim().toLowerCase();
    const index = /^[0-6]$/.test(clean)
        ? Number(clean)
        : DAYS.findIndex((day) => day.toLowerCase() === clean);

    if (index === -1) throw new HttpError(400, 'Jour : valeur invalide');
    return index + 1;
}

// « 2026-12-08 » -> { date: '2026-12-08', weekday: 2 }
function readDate(value) {
    if (isEmpty(value)) throw new HttpError(400, 'Date : champ obligatoire');

    const clean = String(value).trim();
    const date = new Date(`${clean}T00:00:00Z`);

    // La comparaison rejette aussi les dates inexistantes comme le 31 février
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean) || Number.isNaN(date.getTime())
        || date.toISOString().slice(0, 10) !== clean) {
        throw new HttpError(400, 'Date : format AAAA-MM-JJ attendu');
    }
    return { date: clean, weekday: date.getUTCDay() || 7 };
}

// Jour courant dans le fuseau du serveur
function today(now = new Date()) {
    const pad = (value) => String(value).padStart(2, '0');
    return {
        date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
        weekday: now.getDay() || 7
    };
}

// « 10:15:00 » -> 10.25, format utilisé par la grille du calendrier
function timeToHours(time) {
    const [hours, minutes] = time.split(':').map(Number);
    return hours + minutes / 60;
}

module.exports = { dayName, currentSchoolYear, weekdayFromDay, readDate, today, timeToHours };
