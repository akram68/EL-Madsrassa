const { test } = require('node:test');
const assert = require('node:assert/strict');
const { findSlowdowns } = require('../src/services/performance');

const version = (numero, duree_generation_ms, nb_seances = 100) => ({ id: numero * 10, numero, duree_generation_ms, nb_seances });

test('une génération nettement plus lente que d’habitude est signalée', () => {
    const slow = findSlowdowns([version(1, 200), version(2, 220), version(3, 190), version(4, 800)]);
    assert.deepEqual([...slow], [[40, 4]]);
});

test('pas d’alerte : trop peu d’historique, petit écart, ou plus de cours à placer', () => {
    assert.equal(findSlowdowns([version(1, 200), version(2, 900)]).size, 0);
    assert.equal(findSlowdowns([version(1, 10), version(2, 10), version(3, 50)]).size, 0, 'bruit de mesure');
    assert.equal(findSlowdowns([version(1, 200), version(2, 200), version(3, 800, 400)]).size, 0);
});

test('une version lente ne devient pas la référence, et les versions manuelles sont ignorées', () => {
    const slow = findSlowdowns([version(1, 200), version(2, null), version(3, 200), version(4, 900), version(5, 900)]);
    assert.deepEqual([...slow.keys()], [40, 50]);
});
