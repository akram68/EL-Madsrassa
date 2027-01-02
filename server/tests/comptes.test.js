const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { startTestApi } = require('./helpers');

let api; let admin; let gestion; let direction; let prof; let eleve; let parent;
before(async () => {
    api = await startTestApi();
    const { seed, DEMO_PASSWORD } = require('../scripts/seed');
    assert.deepEqual(await seed(), { data: true, accounts: 11 });
    assert.deepEqual(await seed(), { data: false, accounts: 0 }, 'un second remplissage ne doit rien modifier');
    [admin, gestion, direction, prof, eleve, parent] = await Promise.all(
        ['admin', 'administration', 'direction', 'enseignant', 'eleve', 'parent'].map((name) => api.login(`${name}@demo.fr`, DEMO_PASSWORD))
    );
});
after(async () => { await api?.stop(); });

async function refused(status, pattern, promise) {
    const response = await promise;
    assert.equal(response.status, status, JSON.stringify(response.body));
    assert.match(response.body.message, pattern);
}

test('connexion : identifiants, jeton falsifié, expiré ou absent', async () => {
    assert.equal(admin.user.role, 'administrateur');
    assert.equal(admin.user.mot_de_passe_hash, undefined, 'le hash ne doit jamais sortir de l’API');

    await refused(401, /incorrect/, api.anonymous.post('/auth/login', { email: 'admin@demo.fr', mot_de_passe: 'faux' }));
    await refused(401, /incorrect/, api.anonymous.post('/auth/login', { email: 'inconnu@demo.fr', mot_de_passe: 'admin123' }));
    await refused(401, /incorrect/, api.anonymous.post('/auth/login', {}));
    await refused(401, /Session/, api.anonymous.get('/referentiel'));
    await refused(401, /Session/, api.as('mock.1').get('/referentiel'));

    const subject = String(admin.user.id);
    await refused(401, /Session/, api.as(jwt.sign({}, 'autre secret', { subject })).get('/audit'));
    await refused(401, /Session/, api.as(jwt.sign({}, process.env.JWT_SECRET, { subject, expiresIn: -1 })).get('/audit'));
    await refused(401, /Session/, api.as(jwt.sign({}, null, { subject, algorithm: 'none' })).get('/audit'));
});

test('chaque rôle est limité à ses routes', async () => {
    const forbidden = [
        [prof, 'get', '/utilisateurs'], [eleve, 'get', '/utilisateurs'],
        [gestion, 'get', '/audit'], [prof, 'get', '/audit'],
        [admin, 'get', '/versions'], [prof, 'get', '/versions'], [eleve, 'get', '/versions/1/seances'],
        [prof, 'post', '/niveaux'], [eleve, 'put', '/programmes'], [admin, 'remove', '/salles/1'],
        [prof, 'get', '/eleves'], [eleve, 'post', '/eleves/import'],
        [prof, 'put', '/seances/1'], [eleve, 'get', '/remplacements'], [admin, 'get', '/remplacements'],
        [prof, 'get', '/remplacements/1/candidats'],
        [gestion, 'get', '/me/emploi-du-temps'], [eleve, 'put', '/me/indisponibilites'],
        [parent, 'get', '/versions'], [parent, 'get', '/remplacements'], [parent, 'put', '/seances/1'],
        [eleve, 'get', '/me/enfants'], [prof, 'put', '/contraintes/1'], [admin, 'put', '/contraintes/1'],
        [direction, 'get', '/audit']
    ];
    for (const [client, method, path] of forbidden) {
        const { status } = await client[method](path, {});
        assert.equal(status, 403, `${client.user.role} ${method} ${path}`);
    }
});

test('référentiel : emails et indisponibilités des collègues masqués hors administration', async () => {
    const full = (await gestion.get('/referentiel')).body;
    assert.equal(full.enseignants.length, 6);
    assert.ok(full.enseignants.every((item) => item.email && item.utilisateur_id));
    assert.deepEqual(full.creneaux[0], {
        id: full.creneaux[0].id, jour: 1, heure_debut: '08:00', heure_fin: '09:00',
        ordre: 1, est_pause: false, demi_journee: 'matin'
    });

    const karim = await api.login('karim.haddad@example.com', 'admin123');
    await karim.put('/me/indisponibilites', { items: [{ creneau_id: full.creneaux[0].id, motif: 'Médical' }] });
    for (const client of [prof, eleve]) {
        const ref = (await client.get('/referentiel')).body;
        assert.ok(ref.enseignants.every((item) => item.email === ''));
        assert.deepEqual(ref.indisponibilites, []);
    }
    assert.equal((await karim.get('/referentiel')).body.indisponibilites[0].motif, 'Médical');
    assert.equal((await gestion.get('/referentiel')).body.indisponibilites.length, 1);

    // Un nouvel enregistrement remplace toute la liste
    await karim.put('/me/indisponibilites', { items: [] });
    assert.equal((await gestion.get('/referentiel')).body.indisponibilites.length, 0);
});

test('inscription : toujours élève, même si un autre rôle est envoyé', async () => {
    const [classe] = (await api.anonymous.get('/public/classes')).body;
    const form = { nom: 'Toumi', prenom: 'Walid', email: 'Walid@Demo.fr', mot_de_passe: 'motdepasse', classe_id: classe.id };

    assert.equal((await api.anonymous.post('/auth/register', { ...form, role: 'administrateur' })).status, 201);
    const walid = await api.login('walid@demo.fr', 'motdepasse');
    assert.equal(walid.user.role, 'eleve');

    await refused(409, /email est déjà utilisé/, api.anonymous.post('/auth/register', form));
    await refused(400, /8 caractères/, api.anonymous.post('/auth/register', { ...form, email: 'a@b.fr', mot_de_passe: 'court' }));
    await refused(400, /n’existe pas/, api.anonymous.post('/auth/register', { ...form, email: 'a@b.fr', classe_id: 99999 }));
    await refused(501, /pas disponible/, api.anonymous.post('/auth/forgot-password', { email: 'admin@demo.fr' }));
});

test('direction : mêmes droits que l’administration', async () => {
    for (const path of ['/versions', '/utilisateurs', '/eleves', '/remplacements']) {
        assert.equal((await direction.get(path)).status, 200, path);
    }
    const level = await direction.post('/niveaux', { nom: 'Essai direction', ordre: 9 });
    assert.equal(level.status, 201);
    assert.equal((await direction.remove(`/niveaux/${level.body.id}`)).status, 200);
    assert.ok((await direction.get('/referentiel')).body.enseignants.every((item) => item.email));
});

test('parent : ne consulte que ses enfants', async () => {
    const [child] = (await parent.get('/me/enfants')).body;
    assert.equal(child.prenom, 'Amine');
    assert.equal((await parent.get(`/me/emploi-du-temps?eleve_id=${child.id}`)).status, 200);

    const ref = (await gestion.get('/referentiel')).body;
    const other = ref.classes.find((item) => item.id !== child.classe_id);
    const sister = await gestion.post('/utilisateurs', {
        nom: 'Saadi', prenom: 'Lina', email: 'lina.saadi@demo.fr', mot_de_passe: 'motdepasse', role: 'eleve', classe_id: other.id
    });
    const sisterId = (await gestion.get('/eleves')).body.find((item) => item.utilisateur_id === sister.body.id).id;

    // Il faut une version publiée pour que la classe soit recherchée
    const version = (await gestion.post('/versions', { mode_creation: 'automatique', libelle: '' })).body;
    assert.equal((await gestion.post(`/versions/${version.id}/publier`)).status, 200);
    await refused(403, /pas rattaché/, parent.get(`/me/emploi-du-temps?eleve_id=${sisterId}`));
    const classesSeen = async (path) => new Set((await parent.get(path)).body.seances.map((item) => item.classe_id));
    assert.deepEqual(await classesSeen('/me/emploi-du-temps'), new Set([child.classe_id]));
    assert.match((await parent.get('/notifications')).body[0].message, /publié/);

    // L'administration rattache le deuxième enfant
    const account = (await gestion.get('/utilisateurs')).body.find((item) => item.email === 'parent@demo.fr');
    assert.deepEqual(account.eleve_ids, [child.id]);
    const identity = { nom: account.nom, prenom: account.prenom, email: account.email };
    await refused(400, /au moins un élève/, gestion.put(`/utilisateurs/${account.id}`, { ...identity, eleve_ids: [] }));
    assert.equal((await gestion.put(`/utilisateurs/${account.id}`, { ...identity, eleve_ids: [child.id, sisterId] })).status, 200);
    assert.deepEqual(await classesSeen(`/me/emploi-du-temps?eleve_id=${sisterId}`), new Set([other.id]));
    await refused(400, /au moins un élève/, gestion.post('/utilisateurs', { ...identity, email: 'p2@demo.fr', mot_de_passe: 'motdepasse', role: 'parent' }));
});

test('comptes : l’administrateur gère l’administration et la direction, qui gèrent les autres', async () => {
    const form = { nom: 'Kaci', prenom: 'Sonia', email: 'sonia@demo.fr', mot_de_passe: 'motdepasse' };
    await refused(400, /Rôle/, admin.post('/utilisateurs', { ...form, role: 'administrateur' }));
    const created = await admin.post('/utilisateurs', { ...form, role: 'administration' });
    assert.equal(created.status, 201);
    assert.equal(created.body.role, 'administration');
    assert.ok((await admin.get('/utilisateurs')).body.every((item) => ['administration', 'direction'].includes(item.role)));
    assert.ok((await gestion.get('/utilisateurs')).body.every((item) => ['enseignant', 'eleve', 'parent'].includes(item.role)));

    await refused(400, /Rôle/, gestion.post('/utilisateurs', { ...form, email: 'x@demo.fr', role: 'administrateur' }));
    await refused(403, /ne relève pas/, gestion.post(`/utilisateurs/${admin.user.id}/reset-password`));
    await refused(403, /ne relève pas/, admin.patch(`/utilisateurs/${prof.user.id}/actif`, { actif: false }));
    await refused(403, /ne relève pas/, gestion.put(`/utilisateurs/${gestion.user.id}`, form));
});

test('désactivation et réinitialisation prennent effet immédiatement', async () => {
    const sophie = await api.login('sophie.martin@example.com', 'admin123');
    const path = `/utilisateurs/${sophie.user.id}`;

    await gestion.patch(`${path}/actif`, { actif: false });
    await refused(401, /Session/, sophie.get('/referentiel'));
    await refused(401, /incorrect/, api.anonymous.post('/auth/login', { email: sophie.user.email, mot_de_passe: 'admin123' }));
    const teacher = async () => (await gestion.get('/referentiel')).body.enseignants.find((item) => item.utilisateur_id === sophie.user.id);
    assert.equal((await teacher()).actif, false);

    await gestion.patch(`${path}/actif`, { actif: true });
    const { mot_de_passe: temporary } = (await gestion.post(`${path}/reset-password`)).body;
    await refused(401, /incorrect/, api.anonymous.post('/auth/login', { email: sophie.user.email, mot_de_passe: 'admin123' }));
    await api.login(sophie.user.email, temporary);

    // Le nom de la fiche enseignant suit celui du compte
    await gestion.put(path, { nom: 'Martin-Roy', prenom: 'Sophie', email: sophie.user.email });
    assert.equal((await teacher()).nom, 'Martin-Roy');
});

test('profil : un élève ne change que son email', async () => {
    const updated = (await eleve.put('/me', { nom: 'Pirate', prenom: 'X', email: 'amine@demo.fr', role: 'administrateur' })).body;
    assert.deepEqual([updated.nom, updated.prenom, updated.email, updated.role], ['Saadi', 'Amine', 'amine@demo.fr', 'eleve']);

    await refused(400, /actuel incorrect/, eleve.put('/me/password', { ancien: 'faux', nouveau: 'nouveau-mdp' }));
    assert.equal((await eleve.put('/me/password', { ancien: 'admin123', nouveau: 'nouveau-mdp' })).status, 200);
    await api.login('amine@demo.fr', 'nouveau-mdp');
});

test('import CSV : lignes valides créées, autres signalées, sans mot de passe utilisable', async () => {
    const { status, body } = await gestion.post('/eleves/import', { lignes: [
        { nom: 'Rahmani', prenom: 'Ines', email: 'ines@demo.fr', classe: '6ÈME a' },
        { nom: 'Rahmani', prenom: 'Ines', email: 'INES@demo.fr', classe: '6ème A' },
        { nom: 'Slimani', prenom: 'Meriem', email: 'meriem@demo.fr', classe: 'Inconnue' },
        { nom: '', prenom: 'X', email: 'x@demo.fr', classe: '6ème A' }
    ] });
    assert.equal(status, 201);
    assert.equal(body.crees, 1);
    assert.deepEqual(body.erreurs.map((item) => item.slice(0, 7)), ['Ligne 3', 'Ligne 4', 'Ligne 5']);
    await refused(401, /incorrect/, api.anonymous.post('/auth/login', { email: 'ines@demo.fr', mot_de_passe: '!' }));

    const ines = (await gestion.get('/eleves')).body.find((item) => item.email === 'ines@demo.fr');
    const other = (await gestion.get('/referentiel')).body.classes.find((item) => item.id !== ines.classe_id);
    assert.equal((await gestion.patch(`/eleves/${ines.id}`, { classe_id: other.id })).status, 200);
});

test('journal d’audit : connexions et actions, de la plus récente à la plus ancienne', async () => {
    const entries = (await admin.get('/audit')).body;
    const actions = new Set(entries.map((item) => item.action));
    for (const action of ['Connexion', 'Création du compte', 'Désactivation', 'Réinitialisation du mot de passe', 'Import CSV']) {
        assert.ok(actions.has(action), action);
    }
    assert.ok(entries[0].id > entries.at(-1).id);
    assert.ok(Math.abs(Date.now() - new Date(entries[0].date)) < 120000, 'date décalée');
});
