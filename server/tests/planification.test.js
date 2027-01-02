const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApi } = require('./helpers');

let api; let gestion; let nadia; let thomas; let eleve;
before(async () => {
    api = await startTestApi();
    await require('../scripts/seed').seed();
    [gestion, nadia, thomas, eleve] = await Promise.all(
        ['administration@demo.fr', 'enseignant@demo.fr', 'thomas.leroy@example.com', 'eleve@demo.fr']
            .map((email) => api.login(email, 'admin123'))
    );
});
after(async () => { await api?.stop(); });

async function ok(promise) {
    const response = await promise;
    assert.ok(response.status < 300, JSON.stringify(response.body));
    return response.body;
}
async function refused(status, pattern, promise) {
    const response = await promise;
    assert.equal(response.status, status, JSON.stringify(response.body));
    assert.match(response.body.message, pattern);
}
const referentiel = () => ok(gestion.get('/referentiel'));
const byName = (rows, nom) => rows.find((row) => row.nom === nom);

test('référentiels : création, modification, suppression avec les champs des formulaires', async () => {
    const niveau = await ok(gestion.post('/niveaux', { nom: 'Primaire', ordre: 3 }));
    const classe = await ok(gestion.post('/classes', { nom: 'CM2', niveau_id: niveau.id, effectif: null }));
    assert.deepEqual(await ok(gestion.put(`/classes/${classe.id}`, { nom: 'CM2 A', niveau_id: niveau.id, effectif: 25 })),
        { id: classe.id, niveau_id: niveau.id, nom: 'CM2 A', effectif: 25 });
    const matiere = await ok(gestion.post('/matieres', { code: 'EPS', nom: 'Sport', exigeante: false, type_salle_requis: 'gymnase' }));
    const salle = await ok(gestion.post('/salles', { nom: 'Stade', type: 'gymnase', capacite: null }));
    assert.equal(salle.capacite, null);

    await ok(gestion.put('/programmes', { niveau_id: niveau.id, matiere_id: matiere.id, volume_horaire: 2 }));
    await ok(gestion.put('/programmes', { niveau_id: niveau.id, matiere_id: matiere.id, volume_horaire: 3 }));
    const volume = async () => (await referentiel()).programmes.find((item) => item.matiere_id === matiere.id)?.volume_horaire;
    assert.equal(await volume(), 3);
    await ok(gestion.put('/programmes', { niveau_id: niveau.id, matiere_id: matiere.id, volume_horaire: 0 }));
    assert.equal(await volume(), undefined);

    await refused(409, /niveau existe déjà/, gestion.post('/niveaux', { nom: 'Primaire', ordre: 4 }));
    await refused(400, /Type/, gestion.post('/salles', { nom: 'X', type: 'piscine', capacite: 1 }));
    await refused(400, /minimum 1/, gestion.post('/salles', { nom: 'X', type: 'classe', capacite: 0 }));
    await refused(400, /n’existe pas/, gestion.post('/classes', { nom: 'X', niveau_id: 99999, effectif: 1 }));
    await refused(409, /encore utilisé/, gestion.remove(`/niveaux/${niveau.id}`));
    await refused(404, /introuvable/, gestion.put('/niveaux/99999', { nom: 'Y', ordre: 1 }));
    for (const path of [`/classes/${classe.id}`, `/niveaux/${niveau.id}`, `/matieres/${matiere.id}`, `/salles/${salle.id}`]) {
        await ok(gestion.remove(path));
    }
});

test('créneaux : samedi matin, ordre unique, fin après le début', async () => {
    const form = { jour: 6, heure_debut: '08:00', heure_fin: '09:00', ordre: 1, est_pause: false, demi_journee: 'matin' };
    const slot = await ok(gestion.post('/creneaux', form));
    assert.equal(slot.heure_debut, '08:00');
    await refused(409, /ordre est déjà pris/, gestion.post('/creneaux', { ...form, heure_debut: '09:00', heure_fin: '10:00' }));
    await refused(409, /commence déjà/, gestion.post('/creneaux', { ...form, ordre: 2, heure_fin: '10:00' }));
    await refused(400, /après le début/, gestion.post('/creneaux', { ...form, ordre: 2, heure_debut: '10:00' }));
    await ok(gestion.put(`/creneaux/${slot.id}`, { ...form, est_pause: true }));
    await ok(gestion.remove(`/creneaux/${slot.id}`));
});

test('fiche enseignant : liée à un compte enseignant', async () => {
    const user = await ok(gestion.post('/utilisateurs', {
        nom: 'Ziani', prenom: 'Farid', email: 'farid@demo.fr', mot_de_passe: 'motdepasse', role: 'enseignant'
    }));
    const matiere = byName((await referentiel()).matieres, 'Anglais');
    const form = { utilisateur_id: user.id, volume_service_hebdo: 10, matiere_ids: [matiere.id] };
    const farid = await api.login('farid@demo.fr', 'motdepasse');
    await refused(404, /fiche enseignant/, farid.put('/me/indisponibilites', { items: [] }));

    const teacher = await ok(gestion.post('/enseignants', form));
    assert.equal(teacher.nom, 'Ziani');
    await refused(409, /déjà une fiche/, gestion.post('/enseignants', form));
    await refused(400, /compte enseignant/, gestion.post('/enseignants', { ...form, utilisateur_id: eleve.user.id }));
    await refused(400, /au moins une matière/, gestion.put(`/enseignants/${teacher.id}`, { ...form, matiere_ids: [] }));
    await ok(gestion.remove(`/enseignants/${teacher.id}`));
});

test('brouillon manuel : placement, conflits et déplacement', async () => {
    const ref = await referentiel();
    const version = await ok(gestion.post('/versions', { mode_creation: 'manuel', libelle: '' }));
    assert.equal(version.libelle, 'Version 1');
    assert.equal(version.statut, 'brouillon');

    const slots = ref.creneaux.filter((item) => item.jour === 1 && !item.est_pause);
    const maths = byName(ref.matieres, 'Mathématiques');
    const seance = {
        version_id: version.id, classe_id: byName(ref.classes, '6ème A').id, matiere_id: maths.id,
        enseignant_id: byName(ref.enseignants, 'Benali').id, salle_id: byName(ref.salles, 'Salle 204').id, creneau_id: slots[0].id
    };
    const path = `/versions/${version.id}/seances`;
    const placed = await ok(gestion.post(path, seance));
    const other = {
        ...seance, classe_id: byName(ref.classes, '5ème A').id,
        enseignant_id: byName(ref.enseignants, 'Leroy').id, salle_id: byName(ref.salles, 'Salle 205').id
    };

    await refused(409, /classe a déjà/, gestion.post(path, { ...other, classe_id: seance.classe_id }));
    await refused(409, /Nadia Benali enseigne déjà/, gestion.post(path, { ...other, enseignant_id: seance.enseignant_id }));
    await refused(409, /salle est déjà occupée/, gestion.post(path, { ...other, salle_id: seance.salle_id }));
    await refused(409, /non habilité/, gestion.post(path, { ...other, enseignant_id: byName(ref.enseignants, 'Haddad').id }));
    await refused(409, /Type de salle/, gestion.post(path, { ...other, salle_id: byName(ref.salles, 'Gymnase').id }));
    await refused(409, /pause/, gestion.post(path, { ...other, creneau_id: ref.creneaux.find((item) => item.est_pause).id }));

    for (const slot of slots.slice(1, 4)) await ok(gestion.post(path, { ...seance, creneau_id: slot.id }));
    await refused(409, /Volume horaire déjà atteint/, gestion.post(path, { ...seance, creneau_id: slots[4].id }));

    const moved = await ok(gestion.put(`/seances/${placed.id}`, { creneau_id: slots[4].id }));
    assert.equal(moved.creneau_id, slots[4].id);
    assert.equal(moved.salle_id, seance.salle_id);
    await refused(409, /classe a déjà/, gestion.put(`/seances/${placed.id}`, { creneau_id: slots[1].id }));
    await refused(409, /Publication refusée : \d+ h/, gestion.post(`/versions/${version.id}/publier`));

    await ok(gestion.remove(`/seances/${placed.id}`));
    await ok(gestion.remove(`/versions/${version.id}`));
    await refused(404, /introuvable/, gestion.get(path));
});

test('contraintes : réglage des préférences et effet sur le score', async () => {
    const { contraintes } = await referentiel();
    assert.equal(contraintes.length, 11);
    const rule = (code) => contraintes.find((item) => item.code === code);
    const morning = rule('MATIERES_EXIGEANTES_MATIN');

    await refused(409, /toujours active/, gestion.put(`/contraintes/${rule('CLASSE_UNIQUE').id}`, { poids: 1, active: false }));
    await refused(400, /entre 1 et 10/, gestion.put(`/contraintes/${morning.id}`, { poids: 11, active: true }));

    // Un cours de maths l'après-midi
    const ref = await referentiel();
    const version = await ok(gestion.post('/versions', { mode_creation: 'manuel', libelle: 'Score' }));
    await ok(gestion.post(`/versions/${version.id}/seances`, {
        classe_id: ref.classes[0].id, matiere_id: byName(ref.matieres, 'Mathématiques').id,
        enseignant_id: byName(ref.enseignants, 'Benali').id, salle_id: byName(ref.salles, 'Salle 204').id,
        creneau_id: ref.creneaux.find((item) => item.demi_journee === 'apres_midi').id
    }));
    const score = async () => (await ok(gestion.get('/versions'))).find((item) => item.id === version.id).score_qualite;
    const initial = await score();
    await ok(gestion.put(`/contraintes/${morning.id}`, { poids: 2, active: false }));
    assert.ok(await score() > initial);
    await ok(gestion.put(`/contraintes/${morning.id}`, { poids: morning.poids, active: true }));
    assert.equal(await score(), initial);
    await ok(gestion.remove(`/versions/${version.id}`));
});

test('disponibilité : placement refusé sur un créneau déclaré indisponible', async () => {
    const ref = await referentiel();
    const [first, second] = ref.creneaux;
    await ok(nadia.put('/me/indisponibilites', { items: [{ creneau_id: first.id, motif: 'Réunion' }] }));
    const version = await ok(gestion.post('/versions', { mode_creation: 'manuel', libelle: '' }));
    const body = {
        classe_id: ref.classes[0].id, matiere_id: byName(ref.matieres, 'Mathématiques').id,
        enseignant_id: byName(ref.enseignants, 'Benali').id, salle_id: byName(ref.salles, 'Salle 204').id
    };
    const path = `/versions/${version.id}/seances`;
    await refused(409, /Nadia Benali est indisponible/, gestion.post(path, { ...body, creneau_id: first.id }));
    await ok(gestion.post(path, { ...body, creneau_id: second.id }));
    await ok(gestion.remove(`/versions/${version.id}`));
    await ok(nadia.put('/me/indisponibilites', { items: [] }));
});

test('deux placements simultanés sur le même créneau : un seul réussit', async () => {
    const ref = await referentiel();
    const version = await ok(gestion.post('/versions', { mode_creation: 'manuel', libelle: 'Concurrence' }));
    const body = {
        classe_id: ref.classes[0].id, matiere_id: byName(ref.matieres, 'Mathématiques').id,
        enseignant_id: byName(ref.enseignants, 'Benali').id, salle_id: byName(ref.salles, 'Salle 204').id,
        creneau_id: ref.creneaux[0].id
    };
    const results = await Promise.all([1, 2].map(() => gestion.post(`/versions/${version.id}/seances`, body)));
    assert.deepEqual(results.map((item) => item.status).sort(), [201, 409]);
    await ok(gestion.remove(`/versions/${version.id}`));
});

let published;
test('génération automatique : programme complet, aucune contrainte violée', async () => {
    const ref = await referentiel();
    const slot = ref.creneaux[0];
    await ok(nadia.put('/me/indisponibilites', { items: [{ creneau_id: slot.id, motif: 'Réunion' }] }));

    const version = await ok(gestion.post('/versions', { mode_creation: 'automatique', libelle: 'Rentrée' }));
    assert.equal(version.mode_creation, 'automatique');
    assert.equal(version.nb_seances, 90);
    assert.ok(version.duree_generation_ms >= 0, 'le temps de génération est mesuré');
    assert.equal(version.ralentissement, null);
    assert.ok(version.score_qualite > 90, `score ${version.score_qualite}`);

    // Contrôle en SQL, indépendant des règles écrites en JavaScript
    const { rows: [check] } = await api.pool.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE sa.type_salle <> m.type_salle_requise OR sa.capacite < c.effectif
                    OR cr.type_creneau <> 'cours'
                    OR NOT EXISTS (SELECT 1 FROM enseignant_matiere em
                                   WHERE em.enseignant_id = s.enseignant_id AND em.matiere_id = s.matiere_id)
                    OR EXISTS (SELECT 1 FROM indisponibilite i
                               WHERE i.enseignant_id = s.enseignant_id AND i.creneau_id = s.creneau_id))::int AS invalid,
                (SELECT COUNT(*) FROM (SELECT 1 FROM seance x JOIN enseignant e ON e.id = x.enseignant_id
                    WHERE x.version_id = $1 GROUP BY e.id HAVING COUNT(*) > e.volume_service_max) o)::int AS overloaded
         FROM seance s JOIN classe c ON c.id = s.classe_id JOIN matiere m ON m.id = s.matiere_id
         JOIN salle sa ON sa.id = s.salle_id JOIN creneau cr ON cr.id = s.creneau_id
         WHERE s.version_id = $1`,
        [version.id]
    );
    assert.deepEqual(check, { total: 90, invalid: 0, overloaded: 0 });

    const { rows: shared } = await api.pool.query(
        `SELECT classe_id, matiere_id FROM seance WHERE version_id = $1
         GROUP BY classe_id, matiere_id HAVING COUNT(DISTINCT enseignant_id) > 1`,
        [version.id]
    );
    assert.deepEqual(shared, [], 'une classe garde le même enseignant dans une matière');

    await ok(gestion.post(`/versions/${version.id}/publier`));
    published = version;
});

test('version publiée : en lecture seule, visible par l’enseignant et la classe concernés', async () => {
    const seances = await ok(gestion.get(`/versions/${published.id}/seances`));
    await refused(409, /Seul un brouillon/, gestion.remove(`/seances/${seances[0].id}`));
    await refused(409, /Seul un brouillon/, gestion.remove(`/versions/${published.id}`));

    const teacherId = byName((await referentiel()).enseignants, 'Benali').id;
    const mine = await ok(nadia.get('/me/emploi-du-temps'));
    assert.equal(mine.version.statut, 'publiee');
    assert.ok(mine.seances.length > 0 && mine.seances.every((item) => item.enseignant_id === teacherId));
    const classes = await ok(eleve.get('/me/emploi-du-temps'));
    assert.equal(classes.seances.length, 15);
    assert.equal(new Set(classes.seances.map((item) => item.classe_id)).size, 1);
    assert.match((await ok(eleve.get('/notifications')))[0].message, /publié/);
});

test('une matière utilisée par des séances ne peut pas être retirée à l’enseignant', async () => {
    const ref = await referentiel();
    const teacher = byName(ref.enseignants, 'Leroy');
    const arts = byName(ref.matieres, 'Arts plastiques').id;
    const form = { utilisateur_id: teacher.utilisateur_id, volume_service_hebdo: 20 };
    await refused(409, /encore utilisée/, gestion.put(`/enseignants/${teacher.id}`, { ...form, matiere_ids: [arts] }));
    await ok(gestion.put(`/enseignants/${teacher.id}`, { ...form, matiere_ids: teacher.matiere_ids }));
});

test('ralentissement de la génération : signalé et journalisé', async () => {
    await api.pool.query(
        "UPDATE version_emploi SET duree_generation_ms = 200 WHERE mode_creation = 'automatique'"
    );
    const extra = [];
    for (let i = 0; i < 2; i += 1) extra.push(await ok(gestion.post('/versions', { mode_creation: 'automatique', libelle: '' })));
    await api.pool.query('UPDATE version_emploi SET duree_generation_ms = 200 WHERE id = $1', [extra[0].id]);
    await api.pool.query('UPDATE version_emploi SET duree_generation_ms = 900 WHERE id = $1', [extra[1].id]);
    const versions = await ok(gestion.get('/versions'));
    assert.equal(versions.find((item) => item.id === extra[1].id).ralentissement, 4.5);
    for (const version of extra) await ok(gestion.remove(`/versions/${version.id}`));
});

test('dupliquer puis publier archive l’ancienne version', async () => {
    const copy = await ok(gestion.post(`/versions/${published.id}/dupliquer`));
    assert.equal((await ok(gestion.get(`/versions/${copy.id}/seances`))).length, 90);
    await ok(gestion.post(`/versions/${copy.id}/publier`));

    const states = (await ok(gestion.get('/versions'))).map((item) => [item.id, item.statut]);
    assert.deepEqual(states, [[published.id, 'archivee'], [copy.id, 'publiee']]);
    published = copy;
});

test('remplacement : déclaration, proposition, refus, nouvelle proposition, acceptation', async () => {
    const ref = await referentiel();
    const maths = byName(ref.matieres, 'Mathématiques').id;
    const all = await ok(gestion.get(`/versions/${published.id}/seances`));
    const teacher = (nom) => byName(ref.enseignants, nom).id;
    const busy = new Set(all.filter((item) => item.enseignant_id === teacher('Leroy')).map((item) => item.creneau_id));
    const mine = (await ok(nadia.get('/me/emploi-du-temps'))).seances;
    const seance = mine.find((item) => item.matiere_id === maths && !busy.has(item.creneau_id));
    assert.ok(seance, 'il faut un cours de Nadia où Thomas est libre');

    // 4 janvier 2027 = lundi
    const day = ref.creneaux.find((item) => item.id === seance.creneau_id).jour;
    const date = `2027-01-0${3 + day}`;
    const form = { seance_id: seance.id, date_absence: date, motif: 'Formation' };

    await refused(400, /ne correspond pas au jour/, nadia.post('/remplacements', { ...form, date_absence: '2027-01-09' }));
    await refused(403, /pas la vôtre/, thomas.post('/remplacements', form));
    const absence = await ok(nadia.post('/remplacements', form));
    assert.equal(absence.statut, 'en_attente');
    assert.equal(absence.date_absence, date);
    assert.equal(absence.seance.id, seance.id);
    await refused(409, /déjà déclarée/, nadia.post('/remplacements', form));
    assert.match((await ok(gestion.get('/notifications')))[0].message, /Absence déclarée/);

    const path = `/remplacements/${absence.id}`;
    const candidates = await ok(gestion.get(`${path}/candidats`));
    assert.deepEqual(candidates.map((item) => item.nom), ['Leroy']);
    assert.equal(typeof candidates[0].charge, 'number');

    await refused(403, /non autorisée/, nadia.patch(path, { action: 'proposer', enseignant_id: teacher('Leroy') }));
    await refused(409, /pas disponible/, gestion.patch(path, { action: 'proposer', enseignant_id: teacher('Haddad') }));
    await refused(400, /inconnue/, gestion.patch(path, { action: 'constructor' }));
    await ok(gestion.patch(path, { action: 'proposer', enseignant_id: teacher('Leroy') }));
    await refused(403, /adressée/, nadia.patch(path, { action: 'accepter' }));

    await ok(thomas.patch(path, { action: 'refuser' }));
    await ok(gestion.patch(path, { action: 'proposer', enseignant_id: teacher('Leroy') }));
    assert.equal((await ok(thomas.patch(path, { action: 'accepter' }))).statut, 'accepte');
    await refused(409, /changé de statut/, thomas.patch(path, { action: 'refuser' }));

    const history = await ok(gestion.get(`${path}/notifications`));
    assert.ok(history.some((item) => item.destinataire === 'Thomas Leroy'));
    assert.equal((await ok(thomas.get('/remplacements'))).length, 1);
    await ok(gestion.patch(path, { action: 'annuler' }));
    assert.equal((await ok(nadia.post('/remplacements', form))).statut, 'en_attente', 'on peut redéclarer après une annulation');
});

test('notifications lues', async () => {
    assert.ok((await ok(gestion.get('/notifications'))).some((item) => !item.lu));
    await ok(gestion.post('/notifications/lues'));
    assert.ok((await ok(gestion.get('/notifications'))).every((item) => item.lu));
});

test('une indisponibilité déclarée après coup bloque la publication', async () => {
    const copy = await ok(gestion.post(`/versions/${published.id}/dupliquer`));
    const [seance] = (await ok(nadia.get('/me/emploi-du-temps'))).seances;
    await ok(nadia.put('/me/indisponibilites', { items: [{ creneau_id: seance.creneau_id, motif: null }] }));
    await refused(409, /1 indisponibilité/, gestion.post(`/versions/${copy.id}/publier`));
});
