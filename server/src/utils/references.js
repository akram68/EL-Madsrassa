const { HttpError } = require('./http-error');
const { isEmpty, id: parseId } = require('./validate');
const { currentSchoolYear } = require('./calendar');

const REFERENCES = {
    teacher: { label: 'Enseignant', table: 'enseignant', name: "prenom || ' ' || nom" },
    subject: { label: 'Matière', table: 'matiere', name: 'nom' },
    class: { label: 'Classe', table: 'classe', name: 'nom' },
    room: { label: 'Salle', table: 'salle', name: 'nom' }
};

// Retrouve la ligne choisie dans une liste déroulante, par identifiant ou par nom affiché
async function findReference(db, kind, { id, name, label = REFERENCES[kind].label }) {
    const { table, name: nameExpression } = REFERENCES[kind];
    let rows;

    if (!isEmpty(id)) {
        ({ rows } = await db.query(`SELECT * FROM ${table} WHERE id = $1`, [parseId(id, label)]));
    } else if (!isEmpty(name)) {
        const params = [String(name).trim()];
        // Un même nom de classe revient chaque année
        const yearFilter = kind === 'class' ? 'AND annee_scolaire = $2' : '';
        if (kind === 'class') params.push(currentSchoolYear());

        ({ rows } = await db.query(
            `SELECT * FROM ${table} WHERE lower(${nameExpression}) = lower($1) ${yearFilter}`,
            params
        ));
    } else {
        throw new HttpError(400, `${label} : champ obligatoire`);
    }

    if (rows.length === 0) throw new HttpError(404, `${label} introuvable : ${id || name}`);
    if (rows.length > 1) {
        throw new HttpError(409, `${label} : plusieurs résultats pour « ${name} », utilisez l'identifiant`);
    }
    return rows[0];
}

// Ligne demandée dans l'URL (/:id)
async function findById(db, kind, id) {
    const { rows } = await db.query(
        `SELECT * FROM ${REFERENCES[kind].table} WHERE id = $1`,
        [parseId(id)]
    );
    if (rows.length === 0) throw new HttpError(404, `${REFERENCES[kind].label} introuvable`);
    return rows[0];
}

async function deleteById(db, kind, id) {
    const { rowCount } = await db.query(
        `DELETE FROM ${REFERENCES[kind].table} WHERE id = $1`,
        [parseId(id)]
    );
    if (rowCount === 0) throw new HttpError(404, `${REFERENCES[kind].label} introuvable`);
}

// Applique une modification partielle. Une référence existe en deux champs (nom et identifiant) :
// si un seul est envoyé, l'ancienne valeur de l'autre ne doit pas l'emporter.
function mergeFields(current, body, references) {
    const merged = { ...current, ...body };
    for (const [name, id] of references) {
        if (body[name] !== undefined && body[id] === undefined) delete merged[id];
        if (body[id] !== undefined && body[name] === undefined) delete merged[name];
    }
    return merged;
}

module.exports = { findReference, findById, deleteById, mergeFields };
