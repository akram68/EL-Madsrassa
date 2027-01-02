// Règles d'emploi du temps, équivalentes à smarttimetable-frontend/src/lib/edt.ts.
// Le contrôle du navigateur n'est qu'un confort : c'est ici qu'elles sont garanties.

const byId = (rows, id) => rows.find((row) => row.id === id);
const teacherName = (teacher) => `${teacher.prenom} ${teacher.nom}`;

function requiredVolume(ref, classeId, matiereId) {
    const niveauId = byId(ref.classes, classeId)?.niveau_id;
    return ref.programmes
        .find((item) => item.niveau_id === niveauId && item.matiere_id === matiereId)?.volume_horaire ?? 0;
}

// Renvoie le motif du refus, ou null si la séance peut être placée dans la version
function findConflict(seance, seances, ref) {
    const creneau = byId(ref.creneaux, seance.creneau_id);
    const classe = byId(ref.classes, seance.classe_id);
    const matiere = byId(ref.matieres, seance.matiere_id);
    const enseignant = byId(ref.enseignants, seance.enseignant_id);
    const salle = byId(ref.salles, seance.salle_id);

    if (!creneau || !classe || !matiere || !enseignant || !salle) return 'Un élément choisi n’existe plus';
    if (creneau.est_pause) return 'Aucune séance sur un créneau de pause';
    if (!enseignant.actif) return `${teacherName(enseignant)} n’est plus en activité`;
    if (!salle.disponible) return `${salle.nom} n’est pas disponible`;

    const others = seances.filter((item) => item.id !== seance.id);
    const simultaneous = others.filter((item) => item.creneau_id === creneau.id);
    if (simultaneous.some((item) => item.classe_id === classe.id)) return 'Cette classe a déjà un cours sur ce créneau';
    if (simultaneous.some((item) => item.enseignant_id === enseignant.id)) return `${teacherName(enseignant)} enseigne déjà sur ce créneau`;
    if (simultaneous.some((item) => item.salle_id === salle.id)) return 'La salle est déjà occupée sur ce créneau';

    if (!enseignant.matiere_ids.includes(matiere.id)) return 'Enseignant non habilité pour cette matière';
    if (salle.type !== matiere.type_salle_requis) return 'Type de salle incompatible avec la matière';
    if (salle.capacite && classe.effectif && salle.capacite < classe.effectif) return 'Salle trop petite pour la classe';

    const placed = others.filter((item) => item.classe_id === classe.id && item.matiere_id === matiere.id).length;
    if (placed >= requiredVolume(ref, classe.id, matiere.id)) return 'Volume horaire déjà atteint pour cette matière';
    return null;
}

// Nombre d'écarts par type. « indisponibilite » empêche la publication, les autres non.
function countWarnings(seances, ref) {
    const counts = { indisponibilite: 0, apres_midi: 0, service: 0, consecutif: 0 };
    const slots = new Map(ref.creneaux.map((slot) => [slot.id, slot]));
    const demanding = new Set(ref.matieres.filter((item) => item.exigeante).map((item) => item.id));
    const unavailable = new Set(ref.indisponibilites.map((item) => `${item.enseignant_id}@${item.creneau_id}`));

    // Rang d'un créneau parmi les cours du jour : une pause ne coupe pas une série
    const ranks = new Map();
    const perDay = new Map();
    for (const slot of [...ref.creneaux].sort((a, b) => a.ordre - b.ordre)) {
        if (slot.est_pause) continue;
        ranks.set(slot.id, perDay.get(slot.jour) ?? 0);
        perDay.set(slot.jour, (perDay.get(slot.jour) ?? 0) + 1);
    }

    const load = new Map();
    const series = new Map();
    for (const seance of seances) {
        const slot = slots.get(seance.creneau_id);
        if (unavailable.has(`${seance.enseignant_id}@${slot.id}`)) counts.indisponibilite += 1;
        if (demanding.has(seance.matiere_id) && slot.demi_journee === 'apres_midi') counts.apres_midi += 1;
        load.set(seance.enseignant_id, (load.get(seance.enseignant_id) ?? 0) + 1);

        const key = `${seance.classe_id}|${seance.matiere_id}|${slot.jour}`;
        series.set(key, [...(series.get(key) ?? []), ranks.get(slot.id)]);
    }

    counts.service = ref.enseignants
        .filter((item) => (load.get(item.id) ?? 0) > item.volume_service_hebdo).length;
    for (const list of series.values()) {
        list.sort((a, b) => a - b);
        if (list.some((rank, index) => list[index + 2] === rank + 2)) counts.consecutif += 1;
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

const PENALTIES = { indisponibilite: 5, apres_midi: 1, service: 3, consecutif: 2 };

// Score de 0 à 100 : part du programme placée, moins les pénalités de préférence
function computeScore(seances, ref) {
    const required = ref.classes.reduce((total, classe) => total + ref.programmes
        .filter((item) => item.niveau_id === classe.niveau_id)
        .reduce((sum, item) => sum + item.volume_horaire, 0), 0);
    if (required === 0) return 0;

    const counts = countWarnings(seances, ref);
    const penalty = Object.entries(counts).reduce((total, [type, count]) => total + PENALTIES[type] * count, 0);
    const score = (seances.length / required) * 100 - (penalty / required) * 30;
    return Math.max(0, Math.round(score * 100) / 100);
}

module.exports = { findConflict, countWarnings, missingVolumes, computeScore };
