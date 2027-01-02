// Filme les fonctionnalités dans un vrai navigateur. Voir docs/videos/README.md.
// Écrit dans la base : à lancer uniquement sur une base de démonstration.
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const SITE = process.env.SITE ?? 'http://localhost:8080';
const SORTIE = process.env.SORTIE ?? dirname(fileURLToPath(import.meta.url));
const CAPTURES = process.env.CAPTURES; // dossier facultatif : une image par légende, pour vérifier
const TAILLE = { width: 1280, height: 720 };
const MOT_DE_PASSE = 'admin123';

// ---------------------------------------------------------------- API
async function api(methode, chemin, corps, jeton) {
  const reponse = await fetch(`${SITE}/api${chemin}`, {
    method: methode,
    headers: { 'Content-Type': 'application/json', ...(jeton && { Authorization: `Bearer ${jeton}` }) },
    body: corps && JSON.stringify(corps),
  });
  const donnees = await reponse.json();
  if (!reponse.ok) throw new Error(`${methode} ${chemin} : ${donnees.message}`);
  return donnees;
}
const connexion = (email) => api('POST', '/auth/login', { email, mot_de_passe: MOT_DE_PASSE });

// ---------------------------------------------------------------- Habillage : légende et curseur
function habillage() {
  const creer = () => {
    if (document.getElementById('legende')) return;
    const legende = document.createElement('div');
    legende.id = 'legende';
    legende.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;max-width:90%;padding:10px 20px;border-radius:10px;background:rgba(15,23,42,.92);color:#fff;font:600 17px system-ui;text-align:center;pointer-events:none;display:none';
    const curseur = document.createElement('div');
    curseur.style.cssText = 'position:fixed;left:-50px;top:-50px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(220,38,38,.45);border:2px solid #dc2626;z-index:99998;pointer-events:none;transition:transform .12s';
    document.documentElement.append(legende, curseur);
    addEventListener('mousemove', (e) => { curseur.style.left = `${e.clientX}px`; curseur.style.top = `${e.clientY}px`; }, true);
    addEventListener('mousedown', () => { curseur.style.transform = 'scale(.6)'; }, true);
    addEventListener('mouseup', () => { curseur.style.transform = ''; }, true);
    const texte = sessionStorage.getItem('legende');
    if (texte) window.legender(texte);
  };
  window.legender = (texte) => {
    sessionStorage.setItem('legende', texte);
    const legende = document.getElementById('legende');
    legende.textContent = texte;
    legende.style.display = texte ? 'block' : 'none';
  };
  if (document.documentElement) creer(); else addEventListener('DOMContentLoaded', creer);
  addEventListener('DOMContentLoaded', creer);
}

class Film {
  static async tourner(navigateur, nom, email, scenario) {
    const contexte = await navigateur.newContext({
      viewport: TAILLE, locale: 'fr-FR', timezoneId: 'Africa/Algiers', recordVideo: { dir: join(SORTIE, '.brut'), size: TAILLE },
    });
    await contexte.addInitScript(habillage);
    const film = new Film(contexte, await contexte.newPage(), nom);
    try {
      if (email) await film.seConnecter(email);
      await scenario(film, film.page);
      await film.page.waitForTimeout(1200);
    } finally {
      await contexte.close();
    }
    await film.page.video().saveAs(join(SORTIE, `${nom}.webm`));
    console.log(`${nom}.webm`);
  }

  constructor(contexte, page, nom) { Object.assign(this, { contexte, page, nom, numero: 0 }); page.setDefaultTimeout(8000); }

  async dire(texte, duree = 2200) {
    await this.page.evaluate((t) => window.legender(t), texte);
    await this.page.waitForTimeout(duree);
    if (CAPTURES) await this.page.screenshot({ path: join(CAPTURES, `${this.nom}-${String(++this.numero).padStart(2, '0')}.png`) });
  }

  /** Ouvre la session sans refilmer le formulaire de connexion. */
  async seConnecter(email) {
    const { token, user } = await connexion(email);
    await this.page.goto(`${SITE}/login`);
    await this.page.evaluate((etat) => localStorage.setItem('st-auth', JSON.stringify({ state: etat, version: 0 })), { token, user, role: user.role });
  }

  async aller(chemin) { await this.page.goto(SITE + chemin); await this.page.waitForLoadState('networkidle'); }

  async viser(cible) {
    await cible.scrollIntoViewIfNeeded();
    const b = await cible.boundingBox();
    const point = [b.x + b.width / 2, b.y + b.height / 2];
    await this.page.mouse.move(...point, { steps: 18 });
    return point;
  }

  async cliquer(cible, pause = 700) {
    await this.viser(cible);
    await this.page.waitForTimeout(150);
    await cible.click();
    await this.page.waitForTimeout(pause);
  }

  async ecrire(etiquette, texte) {
    const champ = this.page.getByLabel(etiquette, { exact: true });
    await this.cliquer(champ, 100);
    await champ.fill('');
    await champ.pressSequentially(texte, { delay: 35 });
  }

  async choisir(etiquette, option) {
    await this.cliquer(this.page.getByRole('combobox', { name: etiquette, exact: true }), 400);
    await this.cliquer(this.page.getByRole('option', { name: option }).first(), 500);
  }

  async glisser(source, destination) {
    await this.viser(source);
    await this.page.mouse.down();
    const b = await destination.boundingBox();
    await this.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 35 });
    await this.page.waitForTimeout(250);
    await this.page.mouse.up();
    await this.page.waitForTimeout(700);
  }

  bouton(nom) { return this.page.getByRole('button', { name: nom, exact: true }).first(); }

  /** Case de la grille : jour (ligne) et heure de début (colonne). */
  async case(jour, heure) {
    const heures = await this.page.locator('table thead th').allInnerTexts();
    return this.page.locator('tbody tr', { has: this.page.locator('th', { hasText: jour }) })
      .locator('td').nth(heures.findIndex((h) => h.startsWith(heure)) - 1);
  }
}

// ---------------------------------------------------------------- Scénarios
const JOURS = { 1: 'Lundi', 2: 'Mardi', 3: 'Mercredi', 4: 'Jeudi', 5: 'Vendredi', 6: 'Samedi', 7: 'Dimanche' };
const trouver = (liste, champs) => liste.find((x) => Object.entries(champs).every(([k, v]) => x[k] === v));

const films = {
  '01-connexion-et-roles': [null, async (f, page) => {
    await f.aller('/login');
    await f.dire('Connexion : chaque acteur a son espace et ses droits');
    await f.ecrire('Email', 'administration@demo.fr');
    await f.ecrire('Mot de passe', 'mauvais-mdp');
    await f.cliquer(f.bouton('Se connecter'), 900);
    await f.dire('Un mot de passe incorrect est refusé');
    await f.ecrire('Mot de passe', MOT_DE_PASSE);
    await f.cliquer(f.bouton('Se connecter'), 1800);
    await f.dire('Administration et direction : tableau de bord et gestion complète', 2600);
    await f.seConnecter('enseignant@demo.fr');
    await f.aller('/enseignant/emploi-du-temps');
    await f.dire('Enseignant : il consulte son emploi du temps', 2400);
    await f.aller('/enseignant/indisponibilites');
    const libre = page.getByRole('button', { name: 'Mardi 14:00–15:00' });
    await f.cliquer(libre);
    await f.cliquer(f.bouton('Enregistrer'), 900);
    await f.dire('Il déclare ses indisponibilités : aucun cours n’y sera placé', 2600);
    await f.cliquer(libre);
    await f.cliquer(f.bouton('Enregistrer'), 600);
    for (const [email, chemin, texte] of [
      ['parent@demo.fr', '/parent/emploi-du-temps', 'Parent : consultation de l’emploi du temps de ses enfants'],
      ['admin@demo.fr', '/admin/audit', 'Administrateur : comptes de gestion et journal d’audit'],
    ]) {
      await f.seConnecter(email);
      await f.aller(chemin);
      await f.dire(texte, 2600);
    }
  }],

  '02-referentiels': ['administration@demo.fr', async (f, page) => {
    await f.aller('/administration/niveaux');
    await f.dire('Référentiels : niveaux, classes, matières, enseignants, salles et journée type');
    await f.cliquer(page.getByRole('tab', { name: 'Classes' }), 900);
    await f.cliquer(f.bouton('Ajouter une classe'));
    await f.dire('Ajout d’une classe');
    await f.ecrire('Nom', '5ème B');
    await f.choisir('Niveau', 'Collège');
    await f.ecrire('Effectif', '28');
    await f.cliquer(f.bouton('Enregistrer'), 1200);
    await f.dire('La classe est enregistrée en base');
    await f.cliquer(page.getByRole('row', { name: /5ème B/ }).getByRole('button', { name: 'Supprimer' }));
    await f.cliquer(f.bouton('Confirmer'), 1000);
    await f.cliquer(page.getByRole('tab', { name: 'Matières' }), 900);
    await f.dire('Matières : type de salle requis, et matières exigeantes à placer le matin');
    await f.cliquer(page.getByRole('tab', { name: 'Programmes' }), 900);
    await f.dire('Programmes : volume horaire hebdomadaire de chaque matière, par niveau', 2600);
    await f.cliquer(page.getByRole('tab', { name: 'Enseignants' }), 900);
    await f.dire('Enseignants : matières enseignées et volume de service');
    await f.cliquer(page.getByRole('tab', { name: 'Salles' }), 900);
    await f.dire('Salles : classe, laboratoire, salle informatique, gymnase');
    await f.cliquer(page.getByRole('tab', { name: 'Créneaux' }), 900);
    await f.dire('Journée type : heures de cours, pauses et demi-journées', 2600);
  }],

  '03-contraintes-et-generation': ['administration@demo.fr', async (f, page) => {
    await f.aller('/administration/contraintes');
    await f.dire('Contraintes de préférence : leur poids se règle ici', 2600);
    await f.choisir('Poids : Matières exigeantes le matin', '5');
    await f.dire('Le poids agit sur la génération et sur le score de qualité');
    await f.choisir('Poids : Matières exigeantes le matin', '2');
    await page.mouse.wheel(0, 600);
    await f.dire('Contraintes obligatoires : toujours appliquées', 2600);
    await f.aller('/administration/versions');
    await f.cliquer(f.bouton('Générer automatiquement'));
    await f.ecrire('Libellé', 'Rentrée');
    await f.dire('Génération automatique par heuristique', 1400);
    await f.cliquer(f.bouton('Créer'), 1800);
    await f.dire('90 heures placées : temps de génération et score de qualité', 2800);
    await f.cliquer(f.bouton('Fermer'), 900);
    await page.mouse.wheel(0, 800);
    await f.dire('Le temps de génération est suivi à chaque version, pour repérer une régression', 3000);
  }],

  '04-edition-manuelle': ['administration@demo.fr', async (f, page) => {
    const { token } = await connexion('administration@demo.fr');
    const lire = (chemin) => api('GET', chemin, null, token);
    const ref = await lire('/referentiel');
    const version = (await lire('/versions')).findLast((v) => v.statut === 'brouillon');
    const classe = ref.classes[0];
    const toutes = await lire(`/versions/${version.id}/seances`);
    const creneau = (id) => trouver(ref.creneaux, { id });
    const occupe = (champ, valeur, creneauId) => toutes.some((s) => s[champ] === valeur && s.creneau_id === creneauId);
    const libres = ref.creneaux.filter((c) => !c.est_pause && !occupe('classe_id', classe.id, c.id));

    // Un déplacement accepté, et un déplacement refusé parce que l'enseignant est pris ailleurs
    const cours = toutes.filter((s) => s.classe_id === classe.id);
    const possibles = cours.flatMap((s) => libres.map((c) => ({ s, c })));
    const accepte = possibles.find(({ s, c }) => !occupe('enseignant_id', s.enseignant_id, c.id) && !occupe('salle_id', s.salle_id, c.id));
    const refuse = possibles.find(({ s, c }) => s.id !== accepte.s.id && c.id !== accepte.c.id && occupe('enseignant_id', s.enseignant_id, c.id));
    const place = async (c) => f.case(JOURS[c.jour], c.heure_debut);
    const carte = async (s) => (await place(creneau(s.creneau_id))).locator('[aria-roledescription="draggable"]');

    await f.aller(`/administration/emploi-du-temps/${version.id}`);
    await f.dire(`Éditeur : emploi du temps de la classe ${classe.nom}`);
    await f.dire('Glisser-déposer un cours vers un créneau libre', 900);
    await f.glisser(await carte(accepte.s), await place(accepte.c));
    await f.dire('Déplacement accepté et enregistré');
    await f.dire('Même geste, mais l’enseignant a déjà un cours ailleurs', 900);
    await f.glisser(await carte(refuse.s), await place(refuse.c));
    await f.dire('Refusé : un enseignant, une salle, une classe à la fois', 2800);
    await page.waitForTimeout(1500);

    await f.cliquer(await carte({ creneau_id: accepte.c.id }));
    await f.dire('Un clic permet de changer l’enseignant ou la salle, ou de retirer le cours');
    await f.cliquer(f.bouton('Retirer de la grille'));
    await f.cliquer(f.bouton('Confirmer'), 1200);
    const matiere = trouver(ref.matieres, { id: accepte.s.matiere_id }).nom;
    await page.getByText('Séances à placer').scrollIntoViewIfNeeded();
    await f.dire(`Le volume horaire de ${matiere} n’est plus complet : 1 h reste à placer`, 2800);
    const source = page.locator('li', { hasText: matiere }).locator('[aria-roledescription="draggable"]');
    await f.glisser(source, await place(accepte.c));
    await f.dire('L’heure est replacée : enseignant et salle libres sont choisis automatiquement', 2600);
  }],

  '05-publication-et-versions': ['administration@demo.fr', async (f, page) => {
    await f.aller('/administration/versions');
    await f.dire('Versions : brouillon, publiée, archivée');
    const ligne = page.getByRole('row', { name: /Brouillon/ }).first();
    await f.cliquer(ligne.getByRole('button', { name: 'Publier' }));
    await f.cliquer(f.bouton('Confirmer'), 1300);
    await f.dire('Version publiée : élèves, parents et enseignants sont notifiés', 2600);
    await f.cliquer(page.getByRole('row', { name: /Publiée/ }).getByRole('button', { name: 'Dupliquer' }), 1200);
    await f.dire('Pour la modifier, on la duplique : l’historique est conservé');

    const { token } = await connexion('administration@demo.fr');
    const versions = await api('GET', '/versions', null, token);
    const [publiee, copie] = [trouver(versions, { statut: 'publiee' }), versions.findLast((v) => v.statut === 'brouillon')];
    const [seance] = await api('GET', `/versions/${copie.id}/seances`, null, token);
    await api('DELETE', `/seances/${seance.id}`, null, token);
    await f.aller(`/administration/versions/comparer/${publiee.id}/${copie.id}`);
    const ref = await api('GET', '/referentiel', null, token);
    await f.choisir('Classe', `Classe ${trouver(ref.classes, { id: seance.classe_id }).nom}`);
    await f.dire('Comparaison de deux versions : les différences sont entourées', 2800);
    await f.aller('/administration/versions');
    await f.cliquer(page.getByRole('row', { name: /Brouillon/ }).first().getByRole('button', { name: 'Publier' }));
    await f.cliquer(f.bouton('Confirmer'), 1000);
    await f.dire('Publication refusée : il manque une heure au programme', 2800);
    await f.cliquer(page.getByRole('row', { name: /Brouillon/ }).first().getByRole('button', { name: 'Supprimer' }));
    await f.cliquer(f.bouton('Confirmer'), 1000);
  }],

  '06-remplacements': ['enseignant@demo.fr', async (f, page) => {
    // Un cours de Nadia où Thomas, lui aussi professeur de maths, est libre
    const gestion = await connexion('administration@demo.fr');
    const ref = await api('GET', '/referentiel', null, gestion.token);
    const publiee = trouver(await api('GET', '/versions', null, gestion.token), { statut: 'publiee' });
    const seances = await api('GET', `/versions/${publiee.id}/seances`, null, gestion.token);
    const eleve = await connexion('eleve@demo.fr');
    const [{ classe_id: classeEleve }] = (await api('GET', '/me/emploi-du-temps', null, eleve.token)).seances;
    const id = (nom) => trouver(ref.enseignants, { nom }).id;
    const pris = new Set(seances.filter((s) => s.enseignant_id === id('Leroy')).map((s) => s.creneau_id));
    const candidates = seances.filter((s) => s.enseignant_id === id('Benali') && !pris.has(s.creneau_id));
    const seance = candidates.find((s) => s.classe_id === classeEleve) ?? candidates[0];
    const c = trouver(ref.creneaux, { id: seance.creneau_id });
    const date = new Date(Date.now() + 7 * 86400000);
    while ((date.getUTCDay() || 7) !== c.jour) date.setUTCDate(date.getUTCDate() + 1);

    await f.aller('/enseignant/absences');
    await f.dire('Nadia, enseignante, déclare une absence');
    await f.choisir('Séance', new RegExp(`${JOURS[c.jour]} ${c.heure_debut}`));
    await page.getByLabel('Date', { exact: true }).fill(date.toISOString().slice(0, 10));
    await f.ecrire('Motif (facultatif)', 'Formation');
    await f.cliquer(f.bouton('Déclarer l’absence'), 1300);
    await f.dire('Absence déclarée, en attente d’un remplaçant');

    await f.seConnecter('administration@demo.fr');
    await f.aller('/administration/remplacements');
    await f.dire('L’administration est prévenue et cherche un remplaçant');
    await f.cliquer(f.bouton('Proposer un remplaçant'), 1100);
    await f.dire('Seuls les enseignants habilités et libres à cette heure sont proposés', 2800);
    await f.cliquer(f.bouton('Proposer'), 1300);

    await f.seConnecter('thomas.leroy@example.com');
    await f.aller('/enseignant/remplacements');
    await f.dire('Thomas reçoit la proposition');
    await f.cliquer(f.bouton('Accepter'), 1300);
    await f.dire('Il accepte le remplacement');

    await f.seConnecter(seance.classe_id === classeEleve ? 'eleve@demo.fr' : 'administration@demo.fr');
    await f.aller('/');
    await page.waitForTimeout(800);
    await f.cliquer(page.getByRole('button', { name: /^Notifications/ }), 900);
    await f.dire(seance.classe_id === classeEleve
      ? 'Les élèves de la classe et leurs parents sont notifiés' : 'L’administration est prévenue de l’acceptation', 3000);
  }],

  '07-consultation-et-exports': ['parent@demo.fr', async (f, page) => {
    await f.aller('/parent/emploi-du-temps');
    await f.dire('Un parent consulte l’emploi du temps publié de son enfant', 2600);
    await f.cliquer(f.bouton('Semaine suivante'), 700);
    await f.cliquer(f.bouton('Imprimer ou exporter'), 800);
    await f.dire('Impression et exports PDF, Excel et agenda (ICS)', 2400);
    const telechargement = page.waitForEvent('download');
    await f.cliquer(page.getByRole('menuitem', { name: 'PDF' }), 300);
    await f.dire(`Fichier téléchargé : ${(await telechargement).suggestedFilename()}`);

    await f.seConnecter('direction@demo.fr');
    const { token } = await connexion('direction@demo.fr');
    const publiee = trouver(await api('GET', '/versions', null, token), { statut: 'publiee' });
    await f.aller(`/administration/emploi-du-temps/${publiee.id}`);
    await f.dire('La direction imprime ou exporte par classe ou par enseignant');
    await f.cliquer(f.bouton('Imprimer ou exporter'), 800);
    await f.choisir('Classe ou enseignant', /Enseignant Nadia Benali/);
    const excel = page.waitForEvent('download');
    await f.cliquer(f.bouton('Excel'), 300);
    await f.dire(`Fichier téléchargé : ${(await excel).suggestedFilename()}`, 2600);
  }],

  '08-statistiques': ['direction@demo.fr', async (f, page) => {
    await f.aller('/administration/statistiques');
    await page.waitForTimeout(1500);
    await f.dire('Statistiques : charge des enseignants et répartition des matières', 3000);
    await page.getByRole('heading', { name: /Occupation des salles/ }).scrollIntoViewIfNeeded();
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, 350);
    await f.dire('Occupation des salles, créneau par créneau', 3000);
    await page.mouse.wheel(0, 900);
    await f.dire('Heures creuses, par classe…', 2400);
    await f.choisir('Par', 'Par enseignant');
    await f.dire('… et par enseignant', 2600);
  }],
};

// ---------------------------------------------------------------- Lancement
const demandes = process.argv.slice(2);
// 01 montre l'emploi du temps publié par 05 : elle est filmée en dernier
const ordre = Object.entries(films).sort(([a], [b]) => a.startsWith('01') - b.startsWith('01'));
if (CAPTURES) mkdirSync(CAPTURES, { recursive: true });
const navigateur = await chromium.launch({ channel: process.env.NAVIGATEUR ?? 'chrome' });
try {
  for (const [nom, [email, scenario]] of ordre) {
    if (demandes.length && !demandes.some((d) => nom.startsWith(d))) continue;
    await Film.tourner(navigateur, nom, email, scenario);
  }
} finally {
  await navigateur.close();
  rmSync(join(SORTIE, '.brut'), { recursive: true, force: true });
}
