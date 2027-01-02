// Mesure le temps de génération sur une école fictive, toujours la même, et le compare à une autre
// version du code pour détecter une régression de performance.
//
//   node scripts/bench-generation.js                      mesure la version actuelle
//   node scripts/bench-generation.js <dossier server>     compare avec cette version
const fs = require('node:fs');
const path = require('node:path');

const RUNS = 7;
const MAX_RATIO = 1.5;
const MIN_EXTRA_MS = 50; // en dessous, l'écart vient du bruit de mesure

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

// 20 classes, 30 enseignants et 25 salles : 440 heures à placer
function buildSchool() {
    const range = (count) => Array.from({ length: count }, (_, index) => index + 1);
    const volumes = [5, 5, 3, 3, 3, 3];
    return {
        creneaux: range(5).flatMap((jour) => range(8).map((ordre) => ({
            id: jour * 10 + ordre, jour, ordre, est_pause: ordre === 3, demi_journee: ordre <= 5 ? 'matin' : 'apres_midi'
        }))),
        classes: range(20).map((id) => ({ id, nom: `C${id}`, niveau_id: 1, effectif: 30 })),
        matieres: volumes.map((_, index) => ({
            id: index + 1, nom: `M${index + 1}`, exigeante: index < 2, type_salle_requis: index === 2 ? 'laboratoire' : 'classe'
        })),
        programmes: volumes.map((volume, index) => ({ niveau_id: 1, matiere_id: index + 1, volume_horaire: volume })),
        enseignants: range(30).map((id) => ({
            id, nom: `E${id}`, prenom: 'P', actif: true, volume_service_hebdo: 20, matiere_ids: [(id % 6) + 1, ((id + 2) % 6) + 1]
        })),
        salles: range(25).map((id) => ({
            id, nom: `S${id}`, type: id <= 4 ? 'laboratoire' : 'classe', capacite: 35, disponible: true
        })),
        indisponibilites: range(30).map((id) => ({ enseignant_id: id, creneau_id: ((id % 5) + 1) * 10 + 1 })),
        contraintes: [
            { code: 'HEURES_CONSECUTIVES', poids: 4, active: true },
            { code: 'MATIERES_EXIGEANTES_MATIN', poids: 2, active: true },
            { code: 'REPARTITION_EQUILIBREE', poids: 3, active: true },
            { code: 'SERVICE_ENSEIGNANT', poids: 6, active: true }
        ]
    };
}

function report(lines) {
    console.log(lines.join('\n'));
    // Affiché dans le résumé du job GitHub Actions
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
}

function main() {
    const load = (directory) => {
        const file = path.resolve(directory, 'src/services/generateur.js');
        return fs.existsSync(file) ? require(file).generate : null;
    };
    const school = buildSchool();
    const current = load(path.join(__dirname, '..'));
    const reference = process.argv[2] ? load(process.argv[2]) : null;
    const times = { current: [], reference: [] };
    let placed = 0;

    const measure = (generate, list) => {
        const start = performance.now();
        placed = generate(school).length;
        list.push(performance.now() - start);
    };

    // Échauffement, puis mesures alternées pour subir les mêmes conditions
    for (const generate of [current, reference]) if (generate) measure(generate, []);
    for (let run = 0; run < RUNS; run += 1) {
        if (reference) measure(reference, times.reference);
        measure(current, times.current);
    }

    const now = median(times.current);
    if (!reference) {
        report([`Temps de génération : ${now.toFixed(0)} ms (médiane de ${RUNS} essais, ${placed} séances)`,
            ...(process.argv[2] ? ['Pas de générateur dans la version de référence : aucune comparaison.'] : [])]);
        return;
    }

    const before = median(times.reference);
    const slower = now > before * MAX_RATIO && now - before > MIN_EXTRA_MS;
    report([
        '### Temps de génération', '',
        '| Référence | Cette version | Rapport | Résultat |',
        '|---|---|---|---|',
        `| ${before.toFixed(0)} ms | ${now.toFixed(0)} ms | × ${(now / before).toFixed(2)} | ${slower ? 'Régression' : 'OK'} |`,
        '', `Médiane de ${RUNS} essais, ${placed} séances placées. Seuil : × ${MAX_RATIO}.`
    ]);
    if (slower) process.exitCode = 1;
}

main();
