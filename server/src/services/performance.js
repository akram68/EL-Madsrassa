// Détection d'une régression du temps de génération d'une version à l'autre

const MIN_HISTORY = 2;
const MAX_RATIO = 2;
const MIN_EXTRA_MS = 100; // en dessous, l'écart vient du bruit de mesure

function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// Compare chaque génération à la médiane des précédentes, rapportée au nombre de séances :
// ajouter des classes allonge normalement le calcul. Renvoie Map<id, ratio> des versions lentes.
function findSlowdowns(versions) {
    const slow = new Map();
    const history = [];

    for (const version of [...versions].sort((a, b) => a.numero - b.numero)) {
        if (version.duree_generation_ms === null || !version.nb_seances) continue;

        const pace = version.duree_generation_ms / version.nb_seances;
        if (history.length >= MIN_HISTORY) {
            const usual = median(history);
            const extra = version.duree_generation_ms - usual * version.nb_seances;
            if (pace > usual * MAX_RATIO && extra > MIN_EXTRA_MS) {
                slow.set(version.id, Math.round((pace / usual) * 10) / 10);
                continue; // une version lente ne devient pas la nouvelle référence
            }
        }
        history.push(pace);
    }
    return slow;
}

module.exports = { median, findSlowdowns };
