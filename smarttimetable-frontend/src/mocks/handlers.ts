/* eslint-disable @typescript-eslint/no-explicit-any */
import { delay, http, HttpResponse } from 'msw';
import { load, nextId, referentiel, save, type Compte, type Db } from './db';
import { avertissements, conflit, generer, indisponible, libelleCreneau, score, volumesManquants } from '@/lib/edt';
import { jourIso } from '@/lib/utils';
import type { RoleUtilisateur, Seance, Version } from '@/types';

class Refus { constructor(public status: number, public message: string) {} }
const refuser = (message: string, status = 409): never => { throw new Refus(status, message); };

interface Ctx { db: Db; body: any; p: Record<string, number>; me: Compte; query: URLSearchParams }
type Roles = RoleUtilisateur[] | 'public' | 'tous';

const publicUser = ({ mot_de_passe: _m, ...u }: Compte) => u;
const find = <T extends { id: number }>(rows: T[], id: number): T => rows.find((r) => r.id === id) ?? refuser('Introuvable', 404);

function route(method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, roles: Roles, fn: (c: Ctx) => unknown) {
  return http[method](`*/api${path}`, async ({ request, params }) => {
    await delay(150);
    try {
      const db = load();
      const uid = Number(request.headers.get('Authorization')?.replace('Bearer mock.', ''));
      const me = db.utilisateurs.find((u) => u.id === uid && u.actif);
      if (roles !== 'public') {
        if (!me) refuser('Session expirée', 401);
        if (roles !== 'tous' && !roles.includes(me!.role)) refuser('Accès interdit', 403);
      }
      const body = method === 'get' || method === 'delete' ? {} : await request.json().catch(() => ({}));
      const p = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, Number(v)]));
      const out = fn({ db, body, p, me: me!, query: new URL(request.url).searchParams });
      if (method !== 'get') save(db);
      return HttpResponse.json((out ?? { ok: true }) as any);
    } catch (e) {
      if (e instanceof Refus) return HttpResponse.json({ message: e.message }, { status: e.status });
      console.error(e);
      return HttpResponse.json({ message: 'Erreur du mock' }, { status: 500 });
    }
  });
}

const GESTION: RoleUtilisateur[] = ['administration', 'direction'];
const COMPTES: RoleUtilisateur[] = ['administrateur', ...GESTION];
/** L'administrateur gère l'administration et la direction, qui gèrent les autres comptes. */
const rolesGeres = (me: Compte): RoleUtilisateur[] => (me.role === 'administrateur' ? GESTION : ['enseignant', 'eleve', 'parent']);
const rattacher = (db: Db, parent_id: number, eleve_ids: number[]) => {
  if (!eleve_ids?.length) refuser('Enfants : choisissez au moins un élève', 400);
  db.parents = [...db.parents.filter((p) => p.parent_id !== parent_id), ...eleve_ids.map((eleve_id) => ({ parent_id, eleve_id }))];
};
const enfants = (db: Db, me: Compte) => db.parents.filter((p) => p.parent_id === me.id).map((p) => {
  const e = find(db.eleves, p.eleve_id);
  const u = find(db.utilisateurs, e.utilisateur_id);
  return { id: e.id, classe_id: e.classe_id, nom: u.nom, prenom: u.prenom, classe: find(db.classes, e.classe_id).nom };
});

const journal = (db: Db, me: Compte, action: string, cible: string) =>
  db.audit.unshift({ id: nextId(db.audit), date: new Date().toISOString(), utilisateur: `${me.prenom} ${me.nom}`, action, cible });
const notifier = (db: Db, utilisateur_id: number, message: string, remplacement_id: number | null = null) =>
  db.notifications.unshift({ id: nextId(db.notifications), utilisateur_id, message, lu: false, remplacement_id, created_at: new Date().toISOString() });

function creerCompte(db: Db, body: any, role: RoleUtilisateur): Compte {
  const email = String(body.email).trim().toLowerCase();
  if (db.utilisateurs.some((u) => u.email === email)) refuser('Cet email est déjà utilisé');
  const u: Compte = { id: nextId(db.utilisateurs), email, nom: body.nom, prenom: body.prenom, role, actif: true, mot_de_passe: body.mot_de_passe, created_at: new Date().toISOString() };
  db.utilisateurs.push(u);
  return u;
}

function compteGerable(db: Db, me: Compte, id: number) {
  const u = find(db.utilisateurs, id);
  if (!rolesGeres(me).includes(u.role))
    refuser('Ce compte ne relève pas de votre rôle', 403);
  return u;
}

type Table = 'niveaux' | 'classes' | 'matieres' | 'salles' | 'creneaux' | 'enseignants';
function unicite(db: Db, table: Table, row: any) {
  const autres = (db[table] as any[]).filter((r) => r.id !== row.id);
  const doublon = (...k: string[]) => autres.some((r) => k.every((c) => String(r[c]).toLowerCase() === String(row[c]).toLowerCase()));
  if ((table === 'niveaux' || table === 'salles') && doublon('nom')) refuser('Ce nom existe déjà');
  if (table === 'classes' && doublon('niveau_id', 'nom')) refuser('Cette classe existe déjà dans ce niveau');
  if (table === 'matieres' && (doublon('code') || doublon('nom'))) refuser('Code ou nom déjà utilisé');
  if (table === 'creneaux' && (doublon('jour', 'ordre') || doublon('jour', 'heure_debut'))) refuser('Ordre ou heure de début déjà pris ce jour-là');
  if (table === 'enseignants' && doublon('utilisateur_id')) refuser('Cet utilisateur est déjà enseignant');
}
/** Reproduit les ON DELETE RESTRICT du schéma. */
function suppressible(db: Db, table: Table, id: number) {
  const used = {
    niveaux: () => db.classes.some((c) => c.niveau_id === id),
    classes: () => db.eleves.some((e) => e.classe_id === id),
    matieres: () => db.seances.some((s) => s.matiere_id === id),
    salles: () => db.seances.some((s) => s.salle_id === id),
    creneaux: () => db.seances.some((s) => s.creneau_id === id),
    enseignants: () => db.seances.some((s) => s.enseignant_id === id) || db.remplacements.some((r) => r.enseignant_absent_id === id || r.enseignant_remplacant_id === id),
  }[table]();
  if (used) refuser('Suppression impossible : cet élément est encore utilisé');
}

const crud = (table: Table) => [
  route('post', `/${table}`, GESTION, ({ db, body }) => {
    const row = { ...body, id: nextId(db[table]) };
    unicite(db, table, row);
    (db[table] as any[]).push(row);
    return row;
  }),
  route('put', `/${table}/:id`, GESTION, ({ db, body, p }) => {
    const row = find<any>(db[table] as any[], p.id);
    const next = { ...row, ...body, id: p.id };
    unicite(db, table, next);
    if (table === 'enseignants' && db.seances.some((s) => s.enseignant_id === p.id && !next.matiere_ids.includes(s.matiere_id)))
      refuser('Une matière retirée est encore utilisée par des séances');
    return Object.assign(row, next);
  }),
  route('delete', `/${table}/:id`, GESTION, ({ db, p }) => {
    suppressible(db, table, p.id);
    (db as any)[table] = (db[table] as any[]).filter((r) => r.id !== p.id);
    if (table === 'niveaux') db.programmes = db.programmes.filter((x) => x.niveau_id !== p.id);
    if (table === 'matieres') {
      db.programmes = db.programmes.filter((x) => x.matiere_id !== p.id);
      db.enseignants.forEach((e) => (e.matiere_ids = e.matiere_ids.filter((m) => m !== p.id)));
    }
    if (table === 'classes') db.seances = db.seances.filter((s) => s.classe_id !== p.id);
    if (table === 'creneaux') db.indisponibilites = db.indisponibilites.filter((i) => i.creneau_id !== p.id);
    if (table === 'enseignants') db.indisponibilites = db.indisponibilites.filter((i) => i.enseignant_id !== p.id);
  }),
];

const recalculer = (db: Db, versionId: number) => {
  find(db.versions, versionId).score_qualite = score(db.seances.filter((s) => s.version_id === versionId), referentiel(db));
};
const brouillon = (db: Db, id: number) => {
  const v = find(db.versions, id);
  if (v.statut !== 'brouillon') refuser('Seul un brouillon est modifiable');
  return v;
};
const nouvelleVersion = (db: Db, me: Compte, extra: Partial<Version>): Version => {
  const v: Version = {
    id: nextId(db.versions), numero: db.versions.reduce((m, x) => Math.max(m, x.numero), 0) + 1, libelle: null,
    statut: 'brouillon', mode_creation: 'manuel', score_qualite: 0, duree_generation_ms: null, nb_seances: null, ralentissement: null, cree_par: me.id,
    created_at: new Date().toISOString(), published_at: null, ...extra,
  };
  db.versions.push(v);
  return v;
};

const monEnseignant = (db: Db, me: Compte) => db.enseignants.find((e) => e.utilisateur_id === me.id) ?? refuser('Aucune fiche enseignant liée à ce compte', 404);
const publiee = (db: Db) => db.versions.find((v) => v.statut === 'publiee') ?? null;

/** Habilité, disponible, libre sur le créneau (cours et remplacements du même jour). */
function candidats(db: Db, remplacementId: number) {
  const r = find(db.remplacements, remplacementId);
  const s = find(db.seances, r.seance_id);
  const ref = referentiel(db);
  return ref.enseignants
    .filter((e) => e.id !== r.enseignant_absent_id && e.matiere_ids.includes(s.matiere_id)
      && db.utilisateurs.find((u) => u.id === e.utilisateur_id)?.actif
      && !indisponible(ref, e.id, s.creneau_id)
      && !db.seances.some((x) => x.version_id === s.version_id && x.creneau_id === s.creneau_id && x.enseignant_id === e.id)
      && !db.remplacements.some((x) => x.id !== r.id && x.date_absence === r.date_absence && x.enseignant_remplacant_id === e.id
        && ['propose', 'accepte'].includes(x.statut) && db.seances.find((z) => z.id === x.seance_id)?.creneau_id === s.creneau_id)
      && !db.remplacements.some((x) => x.date_absence === r.date_absence && x.enseignant_absent_id === e.id && x.statut !== 'annule'))
    .map((e) => ({ ...e, charge: db.seances.filter((x) => x.version_id === s.version_id && x.enseignant_id === e.id).length }));
}

export const handlers = [
  route('post', '/auth/login', 'public', ({ db, body }) => {
    const u = db.utilisateurs.find((x) => x.email === String(body.email).trim().toLowerCase() && x.mot_de_passe === body.mot_de_passe);
    if (!u || !u.actif) refuser('Email ou mot de passe incorrect', 401);
    journal(db, u!, 'Connexion', u!.email);
    return { token: `mock.${u!.id}`, user: publicUser(u!) };
  }),
  route('get', '/public/classes', 'public', ({ db }) => db.classes.map(({ id, nom }) => ({ id, nom }))),
  route('post', '/auth/register', 'public', ({ db, body }) => {
    find(db.classes, body.classe_id);
    const u = creerCompte(db, body, 'eleve'); // le rôle envoyé par le client est ignoré
    db.eleves.push({ id: nextId(db.eleves), utilisateur_id: u.id, classe_id: body.classe_id });
  }),
  route('post', '/auth/forgot-password', 'public', () => ({ ok: true })),
  route('put', '/me', 'tous', ({ db, body, me }) => {
    const email = String(body.email).trim().toLowerCase();
    if (db.utilisateurs.some((u) => u.email === email && u.id !== me.id)) refuser('Cet email est déjà utilisé');
    Object.assign(me, { nom: body.nom, prenom: body.prenom, email });
    return publicUser(me);
  }),
  route('put', '/me/password', 'tous', ({ body, me }) => {
    if (body.ancien !== me.mot_de_passe) refuser('Ancien mot de passe incorrect', 400);
    me.mot_de_passe = body.nouveau;
  }),

  // Comptes
  route('get', '/utilisateurs', COMPTES, ({ db, me }) =>
    db.utilisateurs.filter((u) => rolesGeres(me).includes(u.role))
      .map((u) => ({ ...publicUser(u), eleve_ids: db.parents.filter((p) => p.parent_id === u.id).map((p) => p.eleve_id) }))),
  route('post', '/utilisateurs', COMPTES, ({ db, body, me }) => {
    const role: RoleUtilisateur = rolesGeres(me).includes(body.role) ? body.role : refuser('Rôle : valeur invalide', 400);
    if (role === 'parent' && !body.eleve_ids?.length) refuser('Enfants : choisissez au moins un élève', 400);
    if (role === 'eleve') find(db.classes, body.classe_id);
    const u = creerCompte(db, body, role);
    if (role === 'eleve') db.eleves.push({ id: nextId(db.eleves), utilisateur_id: u.id, classe_id: body.classe_id });
    if (role === 'parent') rattacher(db, u.id, body.eleve_ids);
    journal(db, me, 'Création du compte', u.email);
    return publicUser(u);
  }),
  route('put', '/utilisateurs/:id', COMPTES, ({ db, body, p, me }) => {
    const u = compteGerable(db, me, p.id);
    const email = String(body.email).trim().toLowerCase();
    if (db.utilisateurs.some((x) => x.email === email && x.id !== u.id)) refuser('Cet email est déjà utilisé');
    if (u.role === 'parent' && body.eleve_ids) rattacher(db, u.id, body.eleve_ids);
    Object.assign(u, { nom: body.nom, prenom: body.prenom, email });
    journal(db, me, 'Modification du compte', u.email);
    return publicUser(u);
  }),
  route('patch', '/utilisateurs/:id/actif', COMPTES, ({ db, body, p, me }) => {
    const u = compteGerable(db, me, p.id);
    u.actif = !!body.actif;
    journal(db, me, u.actif ? 'Activation' : 'Désactivation', u.email);
  }),
  route('post', '/utilisateurs/:id/reset-password', COMPTES, ({ db, p, me }) => {
    const u = compteGerable(db, me, p.id);
    const mot_de_passe = `Tmp-${crypto.randomUUID().slice(0, 8)}`;
    u.mot_de_passe = mot_de_passe;
    journal(db, me, 'Réinitialisation du mot de passe', u.email);
    return { mot_de_passe };
  }),
  route('get', '/audit', ['administrateur'], ({ db }) => db.audit),

  // Référentiels
  route('get', '/referentiel', 'tous', ({ db, me }) => {
    const r = referentiel(db);
    if (GESTION.includes(me.role)) return r;
    // Les autres rôles ne reçoivent ni les emails ni les motifs des collègues.
    const mien = db.enseignants.find((e) => e.utilisateur_id === me.id)?.id;
    return { ...r, enseignants: r.enseignants.map((e) => ({ ...e, email: '' })), indisponibilites: r.indisponibilites.filter((i) => i.enseignant_id === mien) };
  }),
  ...(['niveaux', 'classes', 'matieres', 'salles', 'creneaux', 'enseignants'] as Table[]).flatMap(crud),
  route('put', '/programmes', GESTION, ({ db, body }) => {
    db.programmes = db.programmes.filter((x) => !(x.niveau_id === body.niveau_id && x.matiere_id === body.matiere_id));
    if (body.volume_horaire > 0) db.programmes.push(body);
  }),
  route('get', '/eleves', GESTION, ({ db }) => db.eleves.map((e) => {
    const u = db.utilisateurs.find((x) => x.id === e.utilisateur_id)!;
    return { ...e, nom: u.nom, prenom: u.prenom, email: u.email };
  })),
  route('patch', '/eleves/:id', GESTION, ({ db, body, p }) => { find(db.classes, body.classe_id); find(db.eleves, p.id).classe_id = body.classe_id; }),
  route('post', '/eleves/import', GESTION, ({ db, body, me }) => {
    let crees = 0;
    const erreurs: string[] = [];
    (body.lignes as any[]).forEach((l, i) => {
      const classe = db.classes.find((c) => c.nom.toLowerCase() === String(l.classe).toLowerCase());
      if (!l.nom || !l.prenom || !/^\S+@\S+\.\S+$/.test(l.email ?? '') || !classe) return erreurs.push(`Ligne ${i + 2} : données invalides ou classe inconnue`);
      if (db.utilisateurs.some((u) => u.email === l.email.toLowerCase())) return erreurs.push(`Ligne ${i + 2} : email déjà utilisé`);
      const u = creerCompte(db, { ...l, mot_de_passe: `Tmp-${crypto.randomUUID().slice(0, 8)}` }, 'eleve');
      db.eleves.push({ id: nextId(db.eleves), utilisateur_id: u.id, classe_id: classe.id });
      crees++;
    });
    journal(db, me, 'Import CSV', `${crees} élève(s)`);
    return { crees, erreurs };
  }),

  route('put', '/contraintes/:id', GESTION, ({ db, body, p }) => {
    const c = find(db.contraintes, p.id);
    if (c.type === 'obligatoire') refuser('Une contrainte obligatoire est toujours active');
    Object.assign(c, { poids: body.poids, active: body.active });
    db.versions.forEach((v) => recalculer(db, v.id));
    return c;
  }),

  // Versions et séances
  route('get', '/versions', GESTION, ({ db }) => db.versions.map((v) => ({ ...v, nb_seances: db.seances.filter((s) => s.version_id === v.id).length }))),
  route('get', '/versions/:id/seances', GESTION, ({ db, p }) => db.seances.filter((s) => s.version_id === p.id)),
  route('post', '/versions', GESTION, ({ db, body, me }) => {
    const v = nouvelleVersion(db, me, { libelle: body.libelle || null, mode_creation: body.mode_creation });
    if (v.mode_creation === 'automatique') {
      const ref = referentiel(db);
      const t0 = performance.now();
      const res = generer(v.id, ref);
      v.duree_generation_ms = Math.round(performance.now() - t0);
      let id = nextId(db.seances);
      db.seances.push(...res.map((s) => ({ ...s, id: id++ })));
      recalculer(db, v.id);
    }
    return v;
  }),
  route('post', '/versions/:id/dupliquer', GESTION, ({ db, p, me }) => {
    const src = find(db.versions, p.id);
    const v = nouvelleVersion(db, me, { libelle: `Copie de v${src.numero}`, score_qualite: src.score_qualite });
    let id = nextId(db.seances);
    db.seances.push(...db.seances.filter((s) => s.version_id === src.id).map((s) => ({ ...s, id: id++, version_id: v.id })));
    return v;
  }),
  route('post', '/versions/:id/publier', GESTION, ({ db, p, me }) => {
    const v = brouillon(db, p.id);
    const ref = referentiel(db);
    const seances = db.seances.filter((s) => s.version_id === v.id);
    const bloquants = avertissements(seances, ref).filter((a) => a.bloquant).length;
    const manque = volumesManquants(seances, ref).reduce((t, m) => t + m.reste, 0);
    if (bloquants || manque) refuser(`Publication refusée : ${manque} h non placée(s), ${bloquants} indisponibilité(s) violée(s)`);
    db.versions.forEach((x) => { if (x.statut === 'publiee') x.statut = 'archivee'; }); // uq_version_publiee
    v.statut = 'publiee';
    v.published_at = new Date().toISOString();
    journal(db, me, 'Publication', `Version ${v.numero}`);
    db.utilisateurs.filter((u) => ['eleve', 'parent', 'enseignant'].includes(u.role)).forEach((u) => notifier(db, u.id, `Nouvel emploi du temps publié (v${v.numero})`));
  }),
  route('post', '/versions/:id/archiver', GESTION, ({ db, p }) => { find(db.versions, p.id).statut = 'archivee'; }),
  route('delete', '/versions/:id', GESTION, ({ db, p }) => {
    brouillon(db, p.id);
    db.versions = db.versions.filter((v) => v.id !== p.id);
    db.seances = db.seances.filter((s) => s.version_id !== p.id);
  }),
  route('post', '/versions/:id/seances', GESTION, ({ db, body, p }) => {
    brouillon(db, p.id);
    const s: Seance = { ...body, id: nextId(db.seances), version_id: p.id };
    const err = conflit(s, db.seances, referentiel(db));
    if (err) refuser(err);
    db.seances.push(s);
    recalculer(db, p.id);
    return s;
  }),
  route('put', '/seances/:id', GESTION, ({ db, body, p }) => {
    const s = find(db.seances, p.id);
    brouillon(db, s.version_id);
    const next = { ...s, ...body, id: s.id, version_id: s.version_id };
    const err = conflit(next, db.seances, referentiel(db));
    if (err) refuser(err);
    Object.assign(s, next);
    recalculer(db, s.version_id);
    return s;
  }),
  route('delete', '/seances/:id', GESTION, ({ db, p }) => {
    const s = find(db.seances, p.id);
    brouillon(db, s.version_id);
    db.seances = db.seances.filter((x) => x.id !== p.id);
    recalculer(db, s.version_id);
  }),

  // Vues personnelles
  route('get', '/me/enfants', ['parent'], ({ db, me }) => enfants(db, me)),
  route('get', '/me/emploi-du-temps', ['enseignant', 'eleve', 'parent'], ({ db, me, query }) => {
    const suivis = enfants(db, me);
    const enfant = query.get('eleve_id') ? suivis.find((e) => e.id === Number(query.get('eleve_id'))) : suivis[0];
    if (me.role === 'parent' && suivis.length && !enfant) refuser('Cet élève n’est pas rattaché à votre compte', 403);
    const version = publiee(db);
    const filtre = me.role === 'enseignant'
      ? { k: 'enseignant_id' as const, v: monEnseignant(db, me).id }
      : { k: 'classe_id' as const, v: enfant?.classe_id ?? db.eleves.find((e) => e.utilisateur_id === me.id)?.classe_id };
    return { version, seances: db.seances.filter((s) => s.version_id === version?.id && s[filtre.k] === filtre.v) };
  }),
  route('put', '/me/indisponibilites', ['enseignant'], ({ db, body, me }) => {
    const e = monEnseignant(db, me);
    db.indisponibilites = db.indisponibilites.filter((i) => i.enseignant_id !== e.id);
    let id = nextId(db.indisponibilites);
    (body.items as { creneau_id: number; motif: string | null }[]).forEach((i) => db.indisponibilites.push({ ...i, id: id++, enseignant_id: e.id }));
  }),

  // Remplacements
  route('get', '/remplacements', [...GESTION, 'enseignant'], ({ db, me }) => {
    const mien = db.enseignants.find((e) => e.utilisateur_id === me.id)?.id;
    return db.remplacements
      .filter((r) => GESTION.includes(me.role) || r.enseignant_absent_id === mien || r.enseignant_remplacant_id === mien)
      .map((r) => ({ ...r, seance: db.seances.find((s) => s.id === r.seance_id)! }));
  }),
  route('post', '/remplacements', [...GESTION, 'enseignant'], ({ db, body, me }) => {
    const s = find(db.seances, body.seance_id);
    if (s.version_id !== publiee(db)?.id) refuser('La séance doit appartenir à la version publiée');
    if (me.role === 'enseignant' && s.enseignant_id !== monEnseignant(db, me).id) refuser('Cette séance n’est pas la vôtre', 403);
    const c = find(db.creneaux, s.creneau_id);
    if (jourIso(body.date_absence) !== c.jour) refuser(`La date ne correspond pas au jour du cours (${libelleCreneau(c)})`, 400);
    if (db.remplacements.some((r) => r.seance_id === s.id && r.date_absence === body.date_absence)) refuser('Absence déjà déclarée pour cette séance');
    const r = { id: nextId(db.remplacements), seance_id: s.id, date_absence: body.date_absence, motif: body.motif || null, enseignant_absent_id: s.enseignant_id, enseignant_remplacant_id: null, statut: 'en_attente' as const, created_at: new Date().toISOString() };
    db.remplacements.push(r);
    db.utilisateurs.filter((u) => GESTION.includes(u.role)).forEach((u) => notifier(db, u.id, `Absence déclarée le ${r.date_absence}`, r.id));
    return r;
  }),
  route('get', '/remplacements/:id/candidats', GESTION, ({ db, p }) => candidats(db, p.id)),
  route('patch', '/remplacements/:id', [...GESTION, 'enseignant'], ({ db, body, p, me }) => {
    const r = find(db.remplacements, p.id);
    const s = find(db.seances, r.seance_id);
    const userDe = (id: number) => find(db.enseignants, id).utilisateur_id;
    const prevenir = (msg: string) => db.utilisateurs.filter((u) => GESTION.includes(u.role)).forEach((u) => notifier(db, u.id, msg, r.id));
    if (body.action === 'proposer' && GESTION.includes(me.role)) {
      if (!['en_attente', 'refuse', 'propose'].includes(r.statut)) refuser('Statut incompatible');
      if (!candidats(db, r.id).some((c) => c.id === body.enseignant_id)) refuser('Ce remplaçant n’est pas disponible');
      r.enseignant_remplacant_id = body.enseignant_id;
      r.statut = 'propose';
      notifier(db, userDe(body.enseignant_id), `Remplacement proposé le ${r.date_absence}`, r.id);
    } else if (body.action === 'annuler' && GESTION.includes(me.role)) {
      r.statut = 'annule';
      if (r.enseignant_remplacant_id) notifier(db, userDe(r.enseignant_remplacant_id), `Remplacement du ${r.date_absence} annulé`, r.id);
    } else if ((body.action === 'accepter' || body.action === 'refuser') && me.role === 'enseignant') {
      if (r.statut !== 'propose' || r.enseignant_remplacant_id !== monEnseignant(db, me).id) refuser('Cette proposition n’est plus ouverte', 403);
      r.statut = body.action === 'accepter' ? 'accepte' : 'refuse';
      prevenir(`${me.prenom} ${me.nom} a ${body.action === 'accepter' ? 'accepté' : 'refusé'} le remplacement du ${r.date_absence}`);
      if (r.statut === 'accepte') // notification de la classe concernée
        db.eleves.filter((e) => e.classe_id === s.classe_id)
          .flatMap((e) => [e.utilisateur_id, ...db.parents.filter((p) => p.eleve_id === e.id).map((p) => p.parent_id)])
          .forEach((id) => notifier(db, id, `Cours du ${r.date_absence} assuré par ${me.prenom} ${me.nom}`, r.id));
    } else refuser('Action non autorisée', 403);
  }),

  route('get', '/notifications', 'tous', ({ db, me }) => db.notifications.filter((n) => n.utilisateur_id === me.id)),
  route('post', '/notifications/lues', 'tous', ({ db, me }) => { db.notifications.forEach((n) => { if (n.utilisateur_id === me.id) n.lu = true; }); }),
  route('get', '/remplacements/:id/notifications', GESTION, ({ db, p }) =>
    db.notifications.filter((n) => n.remplacement_id === p.id).map((n) => {
      const u = db.utilisateurs.find((x) => x.id === n.utilisateur_id)!;
      return { ...n, destinataire: `${u.prenom} ${u.nom}` };
    })),
];
