// Règles d'emploi du temps, équivalentes à smarttimetable-frontend/src/lib/edt.ts.
// Le contrôle du navigateur n'est qu'un confort : c'est ici qu'elles sont garanties.
// Chaque code correspond à une ligne de la table contrainte.

const byId = (rows, id) => rows.find((row) => row.id === id);
const teacherName = (teacher) => `${teacher.prenom} ${teacher.nom}`;

// ---------------------------------------------------------------------
// Contraintes obligatoires : chacune renvoie un message de refus, ou null
// ---------------------------------------------------------------------
const MANDATORY_RULES = {
    CLASSE_UNIQUE: ({ classe, simultaneous }) => (
        simultaneous.some((item) => item.classe_id === classe.id)
            ? 'Cette classe a déjà un cours sur ce créneau' : null
    ),
    ENSEIGNANT_UNIQUE: ({ enseignant, simultaneous }) => (
        simultaneous.some((item) => item.enseignant_id === enseignant.id)
            ? `${teacherName(enseignant)} enseigne déjà sur ce créneau` : null
    ),
    SALLE_UNIQUE: ({ salle, simultaneous }) => (
        simultaneous.some((item) => item.salle_id === salle.id)
            ? 'La salle est déjà occupée sur ce créneau' : null
    ),
    DISPONIBILITE: ({ enseignant, creneau, ref }) => {
        if (!enseignant.actif) return `${teacherName(enseignant)} n’est plus en activité`;
        return isUnavailable(ref, enseignant.id, creneau.id)
            ? `${teacherName(enseignant)} est indisponible sur ce créneau` : null;
    },
    HABILITATION: ({ enseignant, matiere }) => (
        enseignant.matiere_ids.includes(matiere.id)
            ? null : 'Enseignant non habilité pour cette matière'
    ),
    SALLE_ADAPTEE: ({ salle, matiere, classe }) => {
        if (!salle.disponible) return `${salle.nom} n’est pas disponible`;
        if (salle.type !== matiere.type_salle_requis) return 'Type de salle incompatible avec la matière';
        return salle.capacite && classe.effectif && salle.capacite < classe.effectif
            ? 'Salle trop petite pour la classe' : null;
    },
    VOLUME_HORAIRE: ({ classe, matiere, others, ref }) => {
        const placed = others
            .filter((item) => item.classe_id === classe.id && item.matiere_id === matiere.id).length;
        return placed >= requiredVolume(ref, classe.id, matiere.id)
            ? 'Volume horaire déjà atteint pour cette matière' : null;
    }
};

const isUnavailable = (ref, enseignantId, creneauId) => ref.indisponibilites
    .some((item) => item.enseignant_id === enseignantId && item.creneau_id === creneauId);

function requiredVolume(ref, classeId, matiereId) {
    const niveauId = byId(ref.classes, classeId)?.niveau_id;
    return ref.programmes
        .find((item) => item.niveau_id === niveauId && item.matiere_id === matiereId)?.volume_horaire ?? 0;
}

// Première contrainte obligatoire non respectée : { code, message }, ou null si la séance est possible
function findConflict(seance, seances, ref) {
    const creneau = byId(ref.creneaux, seance.creneau_id);
    const classe = byId(ref.classes, seance.classe_id);
    const matiere = byId(ref.matieres, seance.matiere_id);
    const enseignant = byId(ref.enseignants, seance.enseignant_id);
    const salle = byId(ref.salles, seance.salle_id);

    if (!creneau || !classe || !matiere || !enseignant || !salle) {
        return { code: 'REFERENCE', message: 'Un élément choisi n’existe plus' };
    }
    if (creneau.est_pause) return { code: 'PAUSE', message: 'Aucune séance sur un créneau de pause' };

    const others = seances.filter((item) => item.id !== seance.id);
    const context = {
        ref, creneau, classe, matiere, enseignant, salle, others,
        simultaneous: others.filter((item) => item.creneau_id === creneau.id)
    };
    for (const [code, rule] of Object.entries(MANDATORY_RULES)) {
        const message = rule(context);
        if (message) return { code, message };
    }
    return null;
}

// ---------------------------------------------------------------------
// Préférences et score
// ---------------------------------------------------------------------
// Poids utilisés si la table contrainte n'est pas fournie (jeux de test)
const DEFAULT_WEIGHTS = {
    HEURES_CONSECUTIVES: 4, MATIERES_EXIGEANTES_MATIN: 2, REPARTITION_EQUILIBREE: 3, SERVICE_ENSEIGNANT: 6
};
const MANDATORY_WEIGHT = 10;

// Écart toléré entre le jour le plus chargé et le plus léger d'une classe
const MAX_DAY_GAP = 2;

// Poids d'une préférence, 0 si elle est désactivée
function weightOf(ref, code) {
    const rule = ref.contraintes?.find((item) => item.code === code);
    if (!rule) return DEFAULT_WEIGHTS[code];
    return rule.active ? rule.poids : 0;
}

// Nombre d'écarts par règle. DISPONIBILITE empêche la publication, les autres coûtent des points.
function countWarnings(seances, ref) {
    const counts = {
        DISPONIBILITE: 0,
        HEURES_CONSECUTIVES: 0,
        MATIERES_EXIGEANTES_MATIN: 0,
        REPARTITION_EQUILIBREE: 0,
        SERVICE_ENSEIGNANT: 0
    };
    const slots = new Map(ref.creneaux.map((slot) => [slot.id, slot]));
    const demanding = new Set(ref.matieres.filter((item) => item.exigeante).map((item) => item.id));
    const unavailable = new Set(ref.indisponibilites.map((item) => `${item.enseignant_id}@${item.creneau_id}`));

    // Rang d'un créneau parmi les cours du jour : une pause ne coupe pas une série
    const ranks = new Map();
    const slotsPerDay = new Map();
    for (const slot of [...ref.creneaux].sort((a, b) => a.ordre - b.ordre)) {
        if (slot.est_pause) continue;
        ranks.set(slot.id, slotsPerDay.get(slot.jour) ?? 0);
        slotsPerDay.set(slot.jour, (slotsPerDay.get(slot.jour) ?? 0) + 1);
    }

    const load = new Map();
    const series = new Map();
    const classDays = new Map();
    for (const seance of seances) {
        const slot = slots.get(seance.creneau_id);
        if (unavailable.has(`${seance.enseignant_id}@${slot.id}`)) counts.DISPONIBILITE += 1;
        if (demanding.has(seance.matiere_id) && slot.demi_journee === 'apres_midi') {
            counts.MATIERES_EXIGEANTES_MATIN += 1;
        }
        load.set(seance.enseignant_id, (load.get(seance.enseignant_id) ?? 0) + 1);

        const key = `${seance.classe_id}|${seance.matiere_id}|${slot.jour}`;
        series.set(key, [...(series.get(key) ?? []), ranks.get(slot.id)]);

        if (!classDays.has(seance.classe_id)) {
            classDays.set(seance.classe_id, new Map([...slotsPerDay.keys()].map((day) => [day, 0])));
        }
        const days = classDays.get(seance.classe_id);
        days.set(slot.jour, days.get(slot.jour) + 1);
    }

    counts.SERVICE_ENSEIGNANT = ref.enseignants
        .filter((item) => (load.get(item.id) ?? 0) > item.volume_service_hebdo).length;
    for (const list of series.values()) {
        list.sort((a, b) => a - b);
        if (list.some((rank, index) => list[index + 2] === rank + 2)) counts.HEURES_CONSECUTIVES += 1;
    }
    for (const days of classDays.values()) {
        const hours = [...days.values()];
        if (Math.max(...hours) - Math.min(...hours) > MAX_DAY_GAP) counts.REPARTITION_EQUILIBREE += 1;
    }

    for (const code of Object.keys(DEFAULT_WEIGHTS)) {
        if (weightOf(ref, code) === 0) counts[code] = 0;
    }
    return counts;
}

// Heures du programme qui restent à placer, par classe et par matière
function missingVolumes(seances, ref) {
    const placed = new Map();
    for (const seance of seances) {
        const key = `${seance.classe_id}|${seance.matiere_id}`;
        placed.set(key, (placed.get(key) ?? 0) + 1);
    }

    return ref.classes.flatMap((classe) => ref.programmes
        .filter((item) => item.niveau_id === classe.niveau_id)
        .map((item) => ({
            classe_id: classe.id,
            matiere_id: item.matiere_id,
            reste: item.volume_horaire - (placed.get(`${classe.id}|${item.matiere_id}`) ?? 0)
        }))
        .filter((item) => item.reste > 0));
}

// Score de 0 à 100 : part du programme placée, moins les écarts pondérés par leur contrainte
function computeScore(seances, ref) {
    const required = ref.classes.reduce((total, classe) => total + ref.programmes
        .filter((item) => item.niveau_id === classe.niveau_id)
        .reduce((sum, item) => sum + item.volume_horaire, 0), 0);
    if (required === 0) return 0;

    const penalty = Object.entries(countWarnings(seances, ref)).reduce((total, [code, count]) => (
        total + count * (code in DEFAULT_WEIGHTS ? weightOf(ref, code) : MANDATORY_WEIGHT)
    ), 0);
    const score = (seances.length / required) * 100 - (penalty / required) * 15;
    return Math.max(0, Math.round(score * 100) / 100);
}

module.exports = { MANDATORY_RULES, weightOf, findConflict, countWarnings, missingVolumes, computeScore };
