// Envoie les champs exacts des formulaires de client/src/App.jsx (valeurs en texte, comme FormData)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApi } = require('./helpers');
const { today } = require('../src/utils/calendar');

let api;
before(async () => { api = await startTestApi(); });
after(async () => { await api?.stop(); });

// 8 décembre 2026 = mardi, 11 décembre 2026 = vendredi
const TUESDAY = '2026-12-08';
const NEXT_TUESDAY = '2026-12-15';
const FRIDAY = '2026-12-11';

async function created(path, body) {
    const response = await api.post(path, body);
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body;
}

async function refused(status, pattern, promise) {
    const response = await promise;
    assert.equal(response.status, status, JSON.stringify(response.body));
    assert.match(response.body.message, pattern);
    return response.body;
}

const course = (overrides = {}) => ({
    subject: 'Mathématiques', className: '6ème A', teacher: 'Nadia Benali',
    room: 'Salle 204', day: 'Mardi', time: '08:00', ...overrides
});

test('tableau de bord, statistiques et calendrier répondent sur une base vide', async () => {
    const dashboard = await api.get('/dashboard');
    assert.equal(dashboard.status, 200);
    assert.equal(dashboard.body.students, 0);
    assert.deepEqual(dashboard.body.upcoming, []);

    assert.equal((await api.get('/statistics')).status, 200);
    assert.deepEqual((await api.get('/timetable')).body, { version: null, sessions: [] });
    await refused(409, /Aucune modification/, api.post('/publications'));
    await refused(422, /volume horaire/, api.post('/timetable/generate', {}));
});

test('formulaire ressource : matière puis enseignant', async () => {
    const maths = await created('/resources', { type: 'Matière', name: 'Mathématiques', details: '' });
    assert.equal(maths.name, 'Mathématiques');
    assert.equal(maths.details, null);
    await created('/resources', { type: 'Matière', name: 'Français', details: '' });

    const nadia = await created('/resources', { type: 'Enseignant', name: 'Nadia Benali', details: '6ème A' });
    assert.equal(nadia.firstName, 'Nadia');
    assert.equal(nadia.lastName, 'Benali');
    assert.equal(nadia.initials, 'NB');
    assert.equal(nadia.details, '6ème A');
    await created('/resources', { type: 'Enseignant', name: 'Claire Dubois', details: '' });
    await created('/resources', { type: 'Enseignant', name: 'Thomas Leroy', details: '' });

    await refused(409, /existe déjà/, api.post('/resources', { type: 'Matière', name: 'Français' }));
    await refused(400, /prénom puis le nom/, api.post('/resources', { type: 'Enseignant', name: 'Nadia' }));
    await refused(400, /valeurs possibles/, api.post('/resources', { type: 'Autre', name: 'X' }));
});

test('formulaire classe', async () => {
    const created6A = await created('/classes', {
        name: '6ème A', level: 'Collège', students: '28', teacher: 'Nadia Benali'
    });
    assert.equal(created6A.students, 28);
    assert.equal(created6A.level, 'Collège');
    assert.equal(created6A.teacher, 'Nadia Benali');
    const created5A = await created('/classes', { name: '5ème A', level: 'Collège', students: '30' });
    assert.equal(created5A.teacher, null);

    // Modifier un autre champ garde l'enseignant principal ; un champ vidé le retire
    const path = `/classes/${created6A.id}`;
    assert.equal((await api.put(path, { students: '27' })).body.teacher, 'Nadia Benali');
    assert.equal((await api.put(path, { teacher: 'Claire Dubois' })).body.teacher, 'Claire Dubois');
    assert.equal((await api.put(path, { teacher: '' })).body.teacher, null);
    assert.equal((await api.put(path, { teacherId: created6A.teacherId, students: 28 })).body.teacher, 'Nadia Benali');
    await refused(404, /Enseignant principal introuvable/, api.put(path, { teacher: 'Personne Inconnue' }));

    await refused(409, /existe déjà/, api.post('/classes', { name: '6ème A', level: 'Collège', students: '20' }));
    await refused(400, /Effectif/, api.post('/classes', { name: '6ème Z', level: 'Collège', students: '-1' }));
    await refused(400, /obligatoire/, api.post('/classes', { name: '  ', level: 'Collège', students: '1' }));
});

test('formulaire salle', async () => {
    const room = await created('/rooms', {
        name: 'Salle 204', type: 'Salle de classe', capacity: '32', equipment: 'Projecteur'
    });
    assert.equal(room.type, 'Salle de classe');
    assert.equal(room.status, 'Disponible');
    assert.equal(room.equipment, 'Projecteur');
    assert.equal((await api.put(`/rooms/${room.id}`, { capacity: '32' })).body.equipment, 'Projecteur');
    await created('/rooms', { name: 'Salle 205', type: 'Salle de classe', capacity: '32' });
    await created('/rooms', { name: 'Petite salle', type: 'Salle de classe', capacity: '10' });

    await refused(400, /Capacité/, api.post('/rooms', { name: 'X', type: 'Gymnase', capacity: '0' }));
});

test('formulaire contrainte', async () => {
    const preference = await created('/constraints', {
        name: 'Maths le matin', category: 'Préférence', weight: 'Score 20%', detail: 'Avant midi'
    });
    assert.equal(preference.weight, 'Score 20%');
    assert.equal(preference.category, 'Préférence');

    const mandatory = await created('/constraints', {
        name: 'Une salle', category: 'Obligatoire', weight: 'Bloquant', detail: 'Par cours'
    });
    assert.equal(mandatory.weight, 'Bloquant');

    await refused(400, /Poids/, api.post('/constraints', {
        name: 'X', category: 'Préférence', weight: 'Bloquant', detail: 'Y'
    }));

    const updated = await api.put(`/constraints/${preference.id}`, { active: false });
    assert.equal(updated.body.active, false);
    assert.equal(updated.body.weight, 'Score 20%');
});

test('formulaire cours : création et contraintes obligatoires', async () => {
    const session = await created('/timetable', course());
    assert.equal(session.day, 1);
    assert.equal(session.start, 8);
    assert.equal(session.duration, 1);
    assert.equal(session.className, '6ème A');

    await refused(409, /classe a déjà un cours/, api.post('/timetable',
        course({ teacher: 'Claire Dubois', room: 'Salle 205' })));
    await refused(409, /enseignant a déjà un cours/, api.post('/timetable',
        course({ className: '5ème A', room: 'Salle 205' })));
    await refused(409, /salle est déjà occupée/, api.post('/timetable',
        course({ className: '5ème A', teacher: 'Claire Dubois' })));
    await refused(409, /trop petite/, api.post('/timetable', course({ time: '09:00', room: 'Petite salle' })));
    await refused(422, /Heures possibles : 08:00, 09:00, 10:15/, api.post('/timetable', course({ time: '10:00' })));
    await refused(422, /Aucun créneau/, api.post('/timetable', course({ day: 'Samedi' })));
    await refused(404, /Enseignant introuvable/, api.post('/timetable', course({ teacher: 'Personne Inconnue' })));
});

test('service maximum et volume horaire de la classe', async () => {
    const [claire] = (await api.get('/teachers')).body.filter((teacher) => teacher.name === 'Claire Dubois');
    await api.put(`/teachers/${claire.id}`, { maxHours: 1 });
    const first = await created('/timetable', course({
        className: '5ème A', teacher: 'Claire Dubois', room: 'Salle 205', subject: 'Français', time: '13:00'
    }));
    await refused(409, /service maximum/, api.post('/timetable', course({
        className: '5ème A', teacher: 'Claire Dubois', room: 'Salle 205', subject: 'Français', time: '14:00'
    })));
    await api.remove(`/timetable/${first.id}`);
    const restored = await api.put(`/teachers/${claire.id}`, { maxHours: 20, subjects: ['Français'] });
    assert.deepEqual(restored.body.subjects, ['Français']);
    assert.equal(restored.body.name, 'Claire Dubois');

    await refused(409, /n’enseigne pas/, api.post('/timetable', course({
        className: '5ème A', teacher: 'Claire Dubois', room: 'Salle 205', time: '13:00'
    })));

    const [sixthGrade] = (await api.get('/classes')).body.filter((item) => item.name === '6ème A');
    const program = await api.put(`/classes/${sixthGrade.id}/subjects`, {
        subjects: [{ subject: 'Mathématiques', weeklyHours: '1' }]
    });
    assert.equal(program.status, 200);
    await refused(409, /a déjà ses 1 h/, api.post('/timetable', course({ time: '09:00' })));
});

test('glisser-déposer : seuls le jour et l’heure changent', async () => {
    const { sessions } = (await api.get('/timetable')).body;
    const moved = await api.put(`/timetable/${sessions[0].id}`, { day: 0, time: '10:15' });
    assert.equal(moved.status, 200, JSON.stringify(moved.body));
    assert.equal(moved.body.dayName, 'Lundi');
    assert.equal(moved.body.start, 10.25);
    assert.equal(moved.body.teacher, sessions[0].teacher);

    const back = await api.put(`/timetable/${sessions[0].id}`, { day: 'Mardi', time: '08:00', room: 'Salle 205' });
    assert.equal(back.body.room, 'Salle 205');
    assert.equal(back.body.day, 1);
});

test('publication : la version publiée n’est plus modifiée directement', async () => {
    const first = await created('/publications');
    assert.equal(first.state, 'Publiée');
    assert.equal(first.score, 100);
    for (const date of [first.createdAt, first.publishedAt]) {
        assert.ok(Math.abs(Date.now() - new Date(date)) < 120000, `date décalée : ${date}`);
    }
    await refused(409, /Aucune modification/, api.post('/publications'));

    // Déplacer un cours publié crée un brouillon et laisse la version publiée intacte
    const { sessions } = (await api.get('/timetable')).body;
    const moved = await api.put(`/timetable/${sessions[0].id}`, { day: 'Lundi', time: '08:00' });
    assert.equal(moved.status, 200, JSON.stringify(moved.body));
    assert.notEqual(moved.body.id, sessions[0].id);
    assert.equal((await api.get('/timetable?version=published')).body.sessions[0].day, 1);
    assert.equal((await api.get('/timetable?version=draft')).body.sessions[0].day, 0);

    await created('/publications');
    const history = (await api.get('/publications')).body;
    assert.deepEqual(history.map((version) => [version.name, version.state]),
        [['Version 2', 'Publiée'], ['Version 1', 'Archivée']]);
    await refused(409, /archivée/, api.put(`/timetable/${sessions[0].id}`, { time: '09:00' }));

    // Retour au mardi pour la suite
    await api.put(`/timetable/${moved.body.id}`, { day: 'Mardi', time: '08:00' });
    await created('/publications');
});

test('formulaire indisponibilité : absence à une date', async () => {
    const absence = await created('/absences', {
        teacher: 'Nadia Benali', date: TUESDAY, period: 'Toute la journée', reason: 'Formation'
    });
    assert.equal(absence.dayName, 'Mardi');
    assert.equal(absence.period, 'Toute la journée');
    assert.equal(absence.affectedSessions, 1);
    assert.equal(absence.date, TUESDAY);
    assert.equal(absence.weekly, false);

    // Redéclarer la même date met à jour le motif, une autre date s'ajoute
    await created('/absences', { teacher: 'Nadia Benali', date: TUESDAY, period: 'Toute la journée', reason: 'Stage' });
    await created('/absences', { teacher: 'Nadia Benali', date: NEXT_TUESDAY, period: 'Matin' });
    const absences = (await api.get('/absences')).body;
    assert.deepEqual(absences.map((item) => [item.date, item.period, item.reason]).sort(),
        [[TUESDAY, 'Toute la journée', 'Stage'], [NEXT_TUESDAY, 'Matin', null]]);

    // Une absence ponctuelle ne bloque ni la planification hebdomadaire ni la publication
    const session = await created('/timetable', course({ className: '5ème A', time: '13:00' }));
    await api.remove(`/timetable/${session.id}`);
    assert.deepEqual((await api.get('/statistics?version=published')).body.conflicts, []);

    await refused(422, /Aucun cours/, api.post('/absences', {
        teacher: 'Nadia Benali', date: FRIDAY, period: 'Après-midi'
    }));
    await refused(422, /samedi/, api.post('/absences', {
        teacher: 'Nadia Benali', date: '2026-12-12', period: 'Matin'
    }));
    await refused(400, /Date/, api.post('/absences', {
        teacher: 'Nadia Benali', date: '2026-02-31', period: 'Matin'
    }));

});

test('indisponibilité hebdomadaire : elle bloque la planification', async () => {
    const weekly = await created('/absences', {
        teacher: 'Nadia Benali', date: TUESDAY, period: 'Toute la journée', reason: 'Temps partiel', weekly: true
    });
    assert.equal(weekly.date, null);
    assert.equal(weekly.weekly, true);

    await refused(409, /indisponible \(Temps partiel\)/, api.post('/timetable',
        course({ className: '5ème A', time: '13:00' })));
    const { conflicts } = (await api.get('/statistics?version=published')).body;
    assert.deepEqual(conflicts.map((conflict) => conflict.reason), ['Enseignant indisponible']);

    const [nadia] = (await api.get('/teachers')).body.filter((teacher) => teacher.name === 'Nadia Benali');
    assert.equal(nadia.availability, 'Indisponible mardi');
    assert.equal((await api.remove(`/absences/${weekly.id}`)).status, 200);
    assert.equal((await api.get('/absences')).body.length, 2, 'les absences datées doivent rester');
});

test('absence du jour : visible chez les enseignants et sur le tableau de bord', async () => {
    const { date, weekday } = today();
    // Un créneau ce jour-là, pour que le test fonctionne aussi le week-end
    const { rows: [slot] } = await api.pool.query(
        "INSERT INTO creneau (jour_semaine, heure_debut, heure_fin, periode) VALUES ($1, '20:00', '21:00', 'apres_midi') RETURNING id",
        [weekday]
    );

    const { body: before } = await api.get('/dashboard');
    const absence = await created('/absences', {
        teacher: 'Thomas Leroy', date, period: 'Toute la journée'
    });
    const { body: during } = await api.get('/dashboard');
    assert.equal(during.availableTeachers, before.availableTeachers - 1);
    const thomas = (await api.get('/teachers')).body.find((teacher) => teacher.name === 'Thomas Leroy');
    assert.equal(thomas.availability, 'Absent aujourd’hui');
    await api.remove(`/absences/${absence.id}`);
    await api.pool.query('DELETE FROM creneau WHERE id = $1', [slot.id]);
});

test('formulaire remplacement, puis bouton Valider', async () => {
    const form = { absent: 'Nadia Benali', replacement: 'Thomas Leroy', date: TUESDAY, className: '6ème A' };

    const query = new URLSearchParams({ absent: form.absent, date: form.date, className: form.className });
    const candidates = (await api.get(`/replacements/candidates?${query}`)).body;
    assert.deepEqual(candidates.map((teacher) => teacher.name).sort(), ['Claire Dubois', 'Thomas Leroy']);

    const { replacements } = await created('/replacements', form);
    assert.equal(replacements.length, 1);
    assert.equal(replacements[0].status, 'Proposé');
    assert.equal(replacements[0].subject, 'Mathématiques');
    assert.equal(replacements[0].date, TUESDAY);

    // La semaine suivante est un autre remplacement, même avec le même remplaçant
    const nextWeek = await created('/replacements', { ...form, date: NEXT_TUESDAY });
    assert.equal(nextWeek.replacements[0].date, NEXT_TUESDAY);
    assert.deepEqual((await api.get('/replacements')).body.map((item) => item.date), [NEXT_TUESDAY, TUESDAY]);

    // Un remplaçant absent ce jour-là est refusé, mais reste possible une autre semaine
    await created('/absences', { teacher: 'Claire Dubois', date: '2026-12-22', period: 'Matin', reason: 'Congé' });
    await refused(409, /indisponible \(Congé\)/, api.post('/replacements',
        { ...form, replacement: 'Claire Dubois', date: '2026-12-22' }));

    await refused(409, /déjà prévu/, api.post('/replacements', { ...form, replacement: 'Claire Dubois' }));
    await refused(400, /différent/, api.post('/replacements', { ...form, replacement: 'Nadia Benali' }));
    await refused(422, /n’a pas cours/, api.post('/replacements', { ...form, date: FRIDAY }));

    const path = `/replacements/${replacements[0].id}`;
    assert.equal((await api.patch(path, { status: 'Validé' })).body.status, 'Validé');
    await refused(409, /ne peut pas devenir/, api.patch(path, { status: 'Proposé' }));
    assert.equal((await api.patch(path, { status: 'Terminé' })).body.status, 'Terminé');
});

test('suppression d’une indisponibilité : tous ses créneaux sont libérés', async () => {
    const absences = (await api.get('/absences')).body;
    const absence = absences.find((item) => item.date === TUESDAY);
    assert.equal((await api.remove(`/absences/${absence.id}`)).status, 200);
    assert.deepEqual((await api.get('/absences')).body.map((item) => item.date).sort(),
        absences.map((item) => item.date).filter((date) => date !== TUESDAY).sort());
    await refused(404, /introuvable/, api.remove(`/absences/${absence.id}`));
});

test('suppressions protégées et requêtes invalides', async () => {
    const [nadia] = (await api.get('/teachers')).body.filter((teacher) => teacher.name === 'Nadia Benali');
    await refused(409, /utilisé ailleurs/, api.remove(`/teachers/${nadia.id}`));
    await refused(404, /Enseignant introuvable/, api.get('/teachers/999999'));
    await refused(400, /Identifiant/, api.get('/teachers/abc'));
    await refused(400, /Email/, api.put(`/teachers/${nadia.id}`, { email: 'pas-un-email' }));
    await refused(404, /Route/, api.get('/inconnue'));
});

test('deux ajouts simultanés sur le même créneau : un seul réussit', async () => {
    const same = course({ className: '5ème A', day: 'Jeudi', time: '09:00' });
    const statuses = (await Promise.all([api.post('/timetable', same), api.post('/timetable', same)]))
        .map((response) => response.status).sort();
    assert.deepEqual(statuses, [201, 409]);
});
