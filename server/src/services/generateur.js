const { missingVolumes, computeScore, weightOf } = require('./regles');

const ATTEMPTS = 30;

// Prépare une seule fois ce qui ne change pas d'une tentative à l'autre
function buildProblem(ref) {
    const slots = ref.creneaux.filter((slot) => !slot.est_pause);
    const unavailable = new Set(ref.indisponibilites.map((item) => `${item.enseignant_id}@${item.creneau_id}`));
    const rooms = ref.salles
        .filter((room) => room.disponible)
        .sort((a, b) => (a.capacite ?? Infinity) - (b.capacite ?? Infinity));

    const courses = missingVolumes([], ref).map(({ classe_id: classeId, matiere_id: matiereId, reste }) => {
        const classe = ref.classes.find((item) => item.id === classeId);
        const matiere = ref.matieres.find((item) => item.id === matiereId);
        return {
            classeId,
            matiereId,
            hours: reste,
            demanding: matiere.exigeante,
            teachers: ref.enseignants.filter((item) => item.actif && item.matiere_ids.includes(matiereId)),
            rooms: rooms.filter((room) => room.type === matiere.type_salle_requis
                && (!room.capacite || !classe.effectif || room.capacite >= classe.effectif))
        };
    });
    // Plus une préférence pèse lourd, plus elle écarte un placement ; 0 si elle est désactivée
    const weights = {
        consecutive: weightOf(ref, 'HEURES_CONSECUTIVES') * 7.5,
        morning: weightOf(ref, 'MATIERES_EXIGEANTES_MATIN') * 6,
        balance: weightOf(ref, 'REPARTITION_EQUILIBREE') * 0.7
    };
    return { slots, unavailable, courses, weights };
}

const count = (map, key) => map.get(key) ?? 0;
const increment = (map, key, by = 1) => map.set(key, count(map, key) + by);

// Préférences pédagogiques : plus le score est haut, meilleur est le placement
function scorePlacement(state, weights, course, slot, teacher, usualTeacher) {
    const sameDay = count(state.courseDay, `${course.classeId}|${course.matiereId}|${slot.jour}`);
    let score = Math.random();

    score -= sameDay * 6;                                                     // étaler la matière sur la semaine
    if (sameDay >= 2) score -= weights.consecutive;                           // pas plus de deux heures de suite
    score -= count(state.classDay, `${course.classeId}|${slot.jour}`) * weights.balance; // équilibrer les journées
    score -= slot.ordre * 0.5;                                                // commencer tôt, limiter les trous
    if (course.demanding && slot.demi_journee === 'apres_midi') score -= weights.morning;

    if (usualTeacher) {
        if (usualTeacher !== teacher.id) score -= 20;                         // garder le même enseignant
    } else {
        // Le premier cours engage l'enseignant pour toutes les heures de la matière dans la classe
        const reserved = count(state.reserved, teacher.id);
        if (reserved + course.hours > teacher.volume_service_hebdo) score -= 15;
        score -= reserved;                                                    // répartir la charge
    }
    return score;
}

function findPlacement(state, { slots, unavailable, weights }, course) {
    const usualTeacher = state.courseTeacher.get(course);
    let best = null;

    for (const slot of slots) {
        if (state.busy.has(`c${course.classeId}@${slot.id}`)) continue;

        // Les salles sont triées par capacité : la première libre est la mieux ajustée
        const room = course.rooms.find((item) => !state.busy.has(`r${item.id}@${slot.id}`));
        if (!room) continue;

        for (const teacher of course.teachers) {
            if (state.busy.has(`t${teacher.id}@${slot.id}`)
                || unavailable.has(`${teacher.id}@${slot.id}`)
                || count(state.load, teacher.id) >= teacher.volume_service_hebdo) continue;

            const score = scorePlacement(state, weights, course, slot, teacher, usualTeacher);
            if (!best || score > best.score) best = { score, slot, teacher, room };
        }
    }
    return best;
}

function attempt(problem) {
    const state = {
        busy: new Set(), // « c12@3 » : classe 12 occupée au créneau 3 (t : enseignant, r : salle)
        load: new Map(),
        reserved: new Map(), // heures des matières confiées à chaque enseignant
        courseDay: new Map(),
        classDay: new Map(),
        courseTeacher: new Map()
    };
    const seances = [];
    let splits = 0; // heures assurées par un autre enseignant que celui de la matière

    // Les cours les plus difficiles à placer passent en premier
    let pending = problem.courses
        .map((course) => ({
            course,
            left: course.hours,
            difficulty: course.teachers.length * 2 + course.rooms.length + Math.random() * 3
        }))
        .sort((a, b) => a.difficulty - b.difficulty);

    // Une heure par matière à chaque tour, pour ne pas épuiser les bons créneaux d'un coup
    while (pending.length > 0) {
        pending = pending.filter((item) => {
            const { course } = item;
            const placement = findPlacement(state, problem, course);
            if (!placement) return false;

            const { slot, teacher, room } = placement;
            for (const key of [`c${course.classeId}`, `t${teacher.id}`, `r${room.id}`]) {
                state.busy.add(`${key}@${slot.id}`);
            }
            increment(state.load, teacher.id);
            increment(state.courseDay, `${course.classeId}|${course.matiereId}|${slot.jour}`);
            increment(state.classDay, `${course.classeId}|${slot.jour}`);
            if (!state.courseTeacher.has(course)) {
                state.courseTeacher.set(course, teacher.id);
                increment(state.reserved, teacher.id, course.hours);
            } else if (state.courseTeacher.get(course) !== teacher.id) {
                splits += 1;
            }

            seances.push({
                classe_id: course.classeId,
                matiere_id: course.matiereId,
                enseignant_id: teacher.id,
                salle_id: room.id,
                creneau_id: slot.id
            });
            item.left -= 1;
            return item.left > 0;
        });
    }
    return { seances, splits };
}

// Garde la meilleure tentative : d'abord le plus d'heures placées, puis le meilleur score,
// diminué des heures où une classe change d'enseignant dans la même matière
function generate(ref) {
    const problem = buildProblem(ref);
    let best = { seances: [], score: -Infinity };

    for (let i = 0; i < ATTEMPTS; i += 1) {
        const { seances, splits } = attempt(problem);
        const score = computeScore(seances, ref) - splits;
        if (seances.length > best.seances.length
            || (seances.length === best.seances.length && score > best.score)) {
            best = { seances, score };
        }
    }
    return best.seances;
}

module.exports = { generate };
