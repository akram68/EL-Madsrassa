const { HttpError } = require('../utils/http-error');

const ATTEMPTS = 30;

// Regroupe des lignes { key, value } en Map<key, Set<value>>
function groupSets(rows) {
    const groups = new Map();
    for (const { key, value } of rows) {
        if (!groups.has(key)) groups.set(key, new Set());
        groups.get(key).add(value);
    }
    return groups;
}

async function loadProblem(client, version) {
    const { rows: slots } = await client.query(
        `SELECT id, jour_semaine AS day,
                EXTRACT(EPOCH FROM heure_fin - heure_debut)::int / 60 AS minutes,
                ROW_NUMBER() OVER (PARTITION BY jour_semaine ORDER BY heure_debut)::int AS rank
         FROM creneau WHERE type_creneau = 'cours'
         ORDER BY jour_semaine, heure_debut`
    );
    const { rows: teachers } = await client.query(
        'SELECT id, volume_service_max * 60 AS "maxMinutes" FROM enseignant WHERE actif ORDER BY id'
    );
    const { rows: rooms } = await client.query(
        `SELECT id, type_salle AS type, capacite AS capacity
         FROM salle WHERE disponible ORDER BY capacite, id`
    );
    const { rows: taught } = await client.query(
        'SELECT matiere_id AS key, enseignant_id AS value FROM enseignant_matiere'
    );
    const { rows: absences } = await client.query(
        `SELECT enseignant_id AS key, creneau_id AS value FROM indisponibilite
         WHERE date_absence IS NULL
         UNION
         SELECT enseignant_id, creneau_id FROM disponibilite WHERE disponible = FALSE`
    );
    const { rows: existing } = await client.query(
        `SELECT classe_id AS "classId", matiere_id AS "subjectId", enseignant_id AS "teacherId",
                salle_id AS "roomId", creneau_id AS "slotId", duree_minutes AS minutes
         FROM seance WHERE version_id = $1`,
        [version.id]
    );
    const { rows: program } = await client.query(
        `SELECT cm.classe_id AS "classId", c.nom AS "className", COALESCE(c.effectif, 0) AS students,
                cm.matiere_id AS "subjectId", m.nom AS subject, m.type_salle_requise AS "roomType",
                (cm.volume_horaire_hebdo * 60)::int AS "requiredMinutes"
         FROM classe_matiere cm
         JOIN classe c ON c.id = cm.classe_id
         JOIN matiere m ON m.id = cm.matiere_id
         WHERE c.annee_scolaire = $1
         ORDER BY c.nom, m.nom`,
        [version.annee_scolaire]
    );

    if (slots.length === 0) throw new HttpError(422, 'Aucun créneau de cours n’est défini');
    if (program.length === 0) {
        throw new HttpError(422, 'Définissez d’abord le volume horaire des matières de chaque classe');
    }

    const slotById = new Map(slots.map((slot) => [slot.id, slot]));
    const taughtBy = groupSets(taught);

    for (const course of program) {
        course.key = `${course.classId}-${course.subjectId}`;
        course.teachers = teachers.filter((teacher) => taughtBy.get(course.subjectId)?.has(teacher.id));
        course.rooms = rooms.filter((room) => room.type === course.roomType && room.capacity >= course.students);
    }

    return { slots, slotById, program, existing, absences: groupSets(absences) };
}

// État d'une tentative : qui est occupé, et combien de minutes sont déjà planifiées
function createState({ existing, slotById }) {
    const state = {
        busy: new Set(),            // « c12@3 » : classe 12 occupée au créneau 3
        teacherMinutes: new Map(),
        courseMinutes: new Map(),
        courseTeacher: new Map(),
        courseRanks: new Map(),     // rangs déjà pris par une matière, par classe et par jour
        classDay: new Map(),
        added: []
    };
    for (const session of existing) occupy(state, session, slotById.get(session.slotId));
    return state;
}

const add = (map, key, value) => map.set(key, (map.get(key) ?? 0) + value);

function occupy(state, session, slot) {
    const key = `${session.classId}-${session.subjectId}`;
    state.busy.add(`c${session.classId}@${session.slotId}`);
    state.busy.add(`t${session.teacherId}@${session.slotId}`);
    state.busy.add(`r${session.roomId}@${session.slotId}`);
    add(state.teacherMinutes, session.teacherId, session.minutes);
    add(state.courseMinutes, key, session.minutes);
    if (!state.courseTeacher.has(key)) state.courseTeacher.set(key, session.teacherId);

    add(state.classDay, `${session.classId}@${slot.day}`, 1);
    const ranksKey = `${key}@${slot.day}`;
    state.courseRanks.set(ranksKey, [...(state.courseRanks.get(ranksKey) ?? []), slot.rank]);
}

// Préférences pédagogiques : plus le score est haut, meilleur est le placement
function scorePlacement(state, course, slot, teacher) {
    const ranks = state.courseRanks.get(`${course.key}@${slot.day}`) ?? [];
    let score = Math.random();

    score -= ranks.length * 6;                                                 // étaler la matière sur la semaine
    if (ranks.length >= 2) score -= 30;                                        // éviter plus de deux heures par jour
    score -= (state.classDay.get(`${course.classId}@${slot.day}`) ?? 0) * 2;   // équilibrer les journées
    score -= slot.rank * 0.5;                                                  // commencer tôt, limiter les trous

    const usual = state.courseTeacher.get(course.key);
    if (usual !== undefined && usual !== teacher.id) score -= 20;              // garder le même enseignant
    score -= (state.teacherMinutes.get(teacher.id) ?? 0) / 600;                // répartir la charge
    return score;
}

function findPlacement(state, problem, course, remaining) {
    let best = null;

    for (const slot of problem.slots) {
        if (slot.minutes > remaining || state.busy.has(`c${course.classId}@${slot.id}`)) continue;

        // Les salles sont triées par capacité : la première libre est la mieux ajustée
        const room = course.rooms.find((candidate) => !state.busy.has(`r${candidate.id}@${slot.id}`));
        if (!room) continue;

        for (const teacher of course.teachers) {
            if (state.busy.has(`t${teacher.id}@${slot.id}`)) continue;
            if (problem.absences.get(teacher.id)?.has(slot.id)) continue;
            if ((state.teacherMinutes.get(teacher.id) ?? 0) + slot.minutes > teacher.maxMinutes) continue;

            const score = scorePlacement(state, course, slot, teacher);
            if (!best || score > best.score) best = { score, slot, teacher, room };
        }
    }
    return best;
}

const remainingMinutes = (state, course) => course.requiredMinutes - (state.courseMinutes.get(course.key) ?? 0);

function attempt(problem) {
    const state = createState(problem);
    let score = 0;

    // Les cours les plus difficiles à placer passent en premier
    const courses = problem.program
        .map((course) => ({
            course,
            difficulty: course.teachers.length * 2 + course.rooms.length + Math.random() * 3
        }))
        .sort((a, b) => a.difficulty - b.difficulty)
        .map(({ course }) => course);

    // Un cours par matière à chaque tour, pour ne pas épuiser les bons créneaux d'un coup
    let pending = courses;
    while (pending.length > 0) {
        pending = pending.filter((course) => {
            const placement = findPlacement(state, problem, course, remainingMinutes(state, course));
            if (!placement) return false;

            const session = {
                classId: course.classId,
                subjectId: course.subjectId,
                teacherId: placement.teacher.id,
                roomId: placement.room.id,
                slotId: placement.slot.id,
                minutes: placement.slot.minutes
            };
            occupy(state, session, placement.slot);
            state.added.push(session);
            score += placement.score;
            return true;
        });
    }

    const missing = problem.program.reduce(
        (total, course) => total + Math.max(0, remainingMinutes(state, course)), 0
    );
    return { state, score, missing };
}

function explainMissing(course, remaining, shortestSlot) {
    if (course.teachers.length === 0) return `Aucun enseignant actif pour ${course.subject}`;
    if (course.rooms.length === 0) return `Aucune salle adaptée à ${course.students} élèves`;
    if (remaining < shortestSlot) return 'Volume restant plus court qu’un créneau';
    return 'Aucun créneau libre commun à la classe, un enseignant et une salle';
}

// Complète le brouillon jusqu'au volume horaire de chaque classe, sans toucher aux cours déjà placés
async function generateTimetable(client, version) {
    const problem = await loadProblem(client, version);
    let best = null;

    for (let i = 0; i < ATTEMPTS; i += 1) {
        const candidate = attempt(problem);
        if (!best || candidate.missing < best.missing
            || (candidate.missing === best.missing && candidate.score > best.score)) {
            best = candidate;
        }
    }

    const { added } = best.state;
    if (added.length > 0) {
        const column = (name) => added.map((session) => session[name]);
        await client.query(
            `INSERT INTO seance (version_id, classe_id, matiere_id, enseignant_id,
                                 salle_id, creneau_id, duree_minutes)
             SELECT $1, * FROM unnest($2::int[], $3::int[], $4::int[], $5::int[], $6::int[], $7::int[])`,
            [version.id, column('classId'), column('subjectId'), column('teacherId'),
                column('roomId'), column('slotId'), column('minutes')]
        );
    }

    const shortestSlot = Math.min(...problem.slots.map((slot) => slot.minutes));
    const unplaced = problem.program
        .map((course) => ({ course, remaining: remainingMinutes(best.state, course) }))
        .filter(({ remaining }) => remaining > 0)
        .map(({ course, remaining }) => ({
            className: course.className,
            subject: course.subject,
            hours: remaining / 60,
            reason: explainMissing(course, remaining, shortestSlot)
        }));

    return { added: added.length, unplaced };
}

module.exports = { generateTimetable };
