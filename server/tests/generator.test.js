const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApi } = require('./helpers');

let api;
before(async () => {
    api = await startTestApi();
    const { seed } = require('../scripts/seed');
    assert.equal(await seed(), true);
    assert.equal(await seed(), false, 'un second remplissage ne doit rien modifier');
});
after(async () => { await api?.stop(); });

// Vérifie en SQL, indépendamment du générateur, qu'aucune contrainte obligatoire n'est violée
async function assertValid(versionId) {
    const { rows } = await api.pool.query(
        `SELECT s.id FROM seance s
         JOIN classe c ON c.id = s.classe_id
         JOIN matiere m ON m.id = s.matiere_id
         JOIN salle sa ON sa.id = s.salle_id
         JOIN creneau cr ON cr.id = s.creneau_id
         WHERE s.version_id = $1 AND (
             sa.capacite < c.effectif OR NOT sa.disponible OR cr.type_creneau <> 'cours'
             OR sa.type_salle <> m.type_salle_requise
             OR NOT EXISTS (SELECT 1 FROM enseignant_matiere em
                            WHERE em.enseignant_id = s.enseignant_id AND em.matiere_id = s.matiere_id)
             OR EXISTS (SELECT 1 FROM indisponibilite i
                        WHERE i.enseignant_id = s.enseignant_id AND i.creneau_id = s.creneau_id
                          AND i.date_absence IS NULL))`,
        [versionId]
    );
    assert.deepEqual(rows, []);

    const { rows: overloaded } = await api.pool.query(
        `SELECT e.nom FROM seance s JOIN enseignant e ON e.id = s.enseignant_id
         WHERE s.version_id = $1 GROUP BY e.id
         HAVING SUM(s.duree_minutes) > e.volume_service_max * 60`,
        [versionId]
    );
    assert.deepEqual(overloaded, []);

    const { rows: exceeded } = await api.pool.query(
        `SELECT cm.classe_id FROM classe_matiere cm
         JOIN seance s ON s.classe_id = cm.classe_id AND s.matiere_id = cm.matiere_id AND s.version_id = $1
         GROUP BY cm.classe_id, cm.matiere_id, cm.volume_horaire_hebdo
         HAVING SUM(s.duree_minutes) > cm.volume_horaire_hebdo * 60`,
        [versionId]
    );
    assert.deepEqual(exceeded, []);
}

test('génère tout le programme en gardant les cours placés à la main', async () => {
    await api.post('/absences', { teacher: 'Youssef Amrani', date: '2026-12-11', period: 'Matin', reason: 'Formation', weekly: true });
    const manual = await api.post('/timetable', {
        subject: 'Anglais', className: '3ème A', teacher: 'Claire Dubois',
        room: 'Salle 302', day: 'Lundi', time: '14:00'
    });
    assert.equal(manual.status, 201, JSON.stringify(manual.body));

    const { status, body } = await api.post('/timetable/generate', {});
    assert.equal(status, 200, JSON.stringify(body));
    assert.deepEqual(body.unplaced, []);
    assert.equal(body.added, 89); // 6 classes × 15 h, moins le cours manuel
    assert.equal(body.score, 100);
    await assertValid(body.version.id);

    const { sessions } = (await api.get('/timetable')).body;
    assert.equal(sessions.length, 90);
    assert.ok(sessions.some((session) => session.id === manual.body.id));

    const again = await api.post('/timetable/generate', {});
    assert.equal(again.body.added, 0);
});

test('explique les cours impossibles à placer', async () => {
    const { body: teachers } = await api.get('/teachers');
    const karim = teachers.find((teacher) => teacher.name === 'Karim Haddad');
    await api.put(`/teachers/${karim.id}`, { active: false });

    const { body } = await api.post('/timetable/generate', { reset: true });
    assert.equal(body.unplaced.length, 6);
    assert.ok(body.unplaced.every((item) => item.subject === 'Sciences' && /Aucun enseignant/.test(item.reason)));
    assert.equal(body.added, 78);
    await assertValid(body.version.id);
});

test('la publication est refusée tant qu’il reste des conflits', async () => {
    await api.post('/absences', { teacher: 'Nadia Benali', date: '2026-12-07', period: 'Toute la journée', weekly: true });
    await api.post('/absences', { teacher: 'Nadia Benali', date: '2026-12-08', period: 'Toute la journée', weekly: true });
    await api.post('/absences', { teacher: 'Nadia Benali', date: '2026-12-09', period: 'Toute la journée', weekly: true });

    const refused = await api.post('/publications');
    assert.equal(refused.status, 409);
    assert.ok(refused.body.conflicts.length > 0);

    await api.post('/timetable/generate', { reset: true });
    assert.equal((await api.post('/publications')).status, 201);
});
