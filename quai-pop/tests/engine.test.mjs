// Tests du moteur Quai Pop, règle « boucle » (v2) : node --test quai-pop/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const D = require('../levels.js');
const E = require('../engine.js');
const L = id => D.LEVELS[id - 1];
const play = (P, moves) => { let s = E.initial(P); for (const id of moves) { const r = E.apply(P, s, id); assert.ok(r.ok, `coup ${id} refusé (${r.reason})`); s = r.state; } return s; };
const inLoop = s => s.slots.filter(Boolean).length;
const custom = o => E.prepare(Object.assign({ id: 99, title: 't', world: 'riviera', finale: false, solution: [], minBays: 1 }, o), { scale: 1 });

test('données : 20 niveaux valides, 337 véhicules, 1 526 voyageurs de base (× 6 en jeu)', () => {
  assert.equal(D.LEVELS.length, 20);
  for (const l of D.LEVELS) assert.deepEqual(E.validateLevel(l, D.COLORS), [], 'niveau ' + l.id);
  assert.equal(D.LEVELS.reduce((a, l) => a + l.buses.length, 0), 337);
  assert.equal(D.LEVELS.reduce((a, l) => a + l.passengers, 0), 1526);
  for (const l of D.LEVELS) { const P = E.prepare(l); assert.equal(P.total, l.passengers * E.SCALE);
    assert.equal(P.buses.reduce((a, b) => a + b.cap, 0), P.total); assert.ok(l.loop >= 48 && l.loop < P.total, 'boucle du niveau ' + l.id); }
});

test('validation : détecte un chevauchement, une sortie de grille et un déséquilibre de couleur', () => {
  const l = structuredClone(L(1)); l.buses[1] = [1, 0, 'S', 2, 'J']; assert.ok(E.validateLevel(l).some(e => e.includes('chevauche')));
  const m = structuredClone(L(1)); m.buses[0] = [4, 0, 'E', 2, 'T']; assert.ok(E.validateLevel(m).some(e => e.includes('hors grille')));
  const k = structuredClone(L(1)); k.queue[0] = ['C', 4]; assert.ok(E.validateLevel(k).some(e => e.includes('couleur')));
});

test('les 20 solutions témoins gagnent avec les règles de production ; rien ne se perd en route', () => {
  for (const l of D.LEVELS) { const P = E.prepare(l); let s = E.initial(P);
    assert.equal(new Set(l.solutionLoop).size, l.buses.length);
    for (const id of l.solutionLoop) { assert.ok(E.isClear(P, s, id) && E.freeSlot(s) >= 0, `niveau ${l.id} : bus ${id}`); s = E.apply(P, s, id).state;
      assert.equal(s.boarded + inLoop(s) + (P.total - s.pos), P.total, 'conservation des voyageurs');
      assert.ok(s.pos === P.total || inLoop(s) === P.loop, 'la boucle se remplit tant que les bras ne sont pas vides');
      assert.notEqual(s.status, 'lost'); }
    assert.equal(s.status, 'won', 'niveau ' + l.id); assert.equal(s.boarded, P.total); assert.equal(s.mask, 0); assert.ok(s.dock.every(d => !d)); }
});

test('chaque niveau est gagnable depuis le début et depuis le milieu de sa solution (solveur)', () => {
  for (const l of D.LEVELS) { const P = E.prepare(l);
    for (const k of [0, l.solutionLoop.length >> 1]) assert.equal(E.solve(P, E.replay(P, l.solutionLoop.slice(0, k)).state, { budget: 300000 }).status, 'win', `niveau ${l.id}, préfixe ${k}`); }
});

test('niveau 1 : le bus turquoise prend ses 24 voyageurs dans la boucle, repart, et la boucle se remplit', () => {
  const P = E.prepare(L(1)), s0 = E.initial(P);
  assert.deepEqual(E.loopCounts(s0), { T: 24, J: 24 });
  const r = E.apply(P, s0, 0), ev = r.events.map(e => e.type);
  assert.deepEqual(ev, ['exit', 'take', 'depart', 'refill', 'stable']);
  assert.equal(r.events[1].idx.length, 24); assert.equal(r.events[3].items.length, 24);
  assert.equal(r.state.boarded, 24); assert.ok(r.state.dock.every(d => !d)); assert.deepEqual(E.loopCounts(r.state), { J: 24, C: 24 });
});

test('niveau 1 : 2 bloqué par 1, lui-même bloqué par 0 ; un tap bloqué ou répété ne change rien', () => {
  const P = E.prepare(L(1)), s0 = E.initial(P), r = E.apply(P, s0, 2);
  assert.equal(r.ok, false); assert.equal(r.reason, 'blocked'); assert.equal(r.events[0].blocker, 1); assert.equal(r.state, s0);
  assert.equal(E.firstObstacle(P, s0, 1).id, 0);
  const once = E.apply(P, s0, 0), twice = E.apply(P, once.state, 0);
  assert.equal(twice.ok, false); assert.equal(twice.reason, 'absent'); assert.equal(twice.state, once.state);
  assert.equal(play(P, [0, 1, 2, 3]).status, 'won'); assert.equal(play(P, [3, 0, 1, 2]).status, 'won');
});

test('une couleur absente de la boucle : le bus attend à quai, vide, sans prendre personne dans les bras', () => {
  const P = custom({ grid: [4, 3], bays: 2, passengers: 12, loop: 4, buses: [[0, 0, 'O', 2, 'T'], [0, 1, 'O', 2, 'J'], [0, 2, 'O', 2, 'C']], queue: [['T', 4], ['J', 4], ['C', 4]] });
  const r = E.apply(P, E.initial(P), 2);                 // corail : pas encore dans la boucle
  assert.equal(r.state.dock[0].load, 0); assert.equal(r.state.boarded, 0); assert.equal(r.state.status, 'play');
  const t = E.apply(P, r.state, 0);                      // turquoise part, jaune entre, corail toujours pas
  assert.equal(t.state.boarded, 4); assert.deepEqual(E.loopCounts(t.state), { J: 4 }); assert.equal(t.state.dock[0].id, 2);
  assert.equal(E.apply(P, t.state, 1).state.status, 'won'); // jaune part, corail entre et monte
});

test('n’importe qui de la bonne couleur monte, même derrière les autres ; le plus ancien bus est servi d’abord', () => {
  const P = custom({ grid: [4, 3], bays: 3, passengers: 12, loop: 8, buses: [[0, 0, 'O', 2, 'J'], [0, 1, 'O', 2, 'J'], [0, 2, 'O', 2, 'T']], queue: [['T', 2], ['J', 6], ['T', 2], ['J', 2]] });
  let r = E.apply(P, E.initial(P), 0);                   // 6 J dans la boucle : 4 montent, le bus part
  assert.equal(r.state.boarded, 4); assert.equal(r.events.filter(e => e.type === 'depart').length, 1);
  r = E.apply(P, r.state, 1);                            // les J restants et ceux arrivés des bras
  assert.equal(r.state.status, 'play'); assert.ok(r.state.dock.every(d => !d));
  assert.equal(E.apply(P, r.state, 2).state.status, 'won');
  // deux bus de même couleur à quai avant que leur couleur n'entre dans la boucle : le plus ancien est servi d'abord
  const Q = custom({ grid: [4, 3], bays: 3, passengers: 12, loop: 4, buses: [[0, 0, 'O', 2, 'T'], [0, 1, 'O', 2, 'T'], [0, 2, 'O', 2, 'J']], queue: [['J', 4], ['T', 8]] });
  let q = E.apply(Q, E.initial(Q), 1); q = E.apply(Q, q.state, 0); q = E.apply(Q, q.state, 2);
  assert.equal(q.state.status, 'won'); assert.deepEqual(q.events.filter(e => e.type === 'depart').map(e => e.id), [2, 1, 0]);
});

test('quai saturé après stabilisation → échec ; la dernière place libérée dans la cascade ne fait pas perdre', () => {
  const P = custom({ grid: [4, 3], bays: 1, passengers: 8, loop: 4, buses: [[0, 0, 'O', 2, 'J'], [0, 1, 'O', 2, 'T']], queue: [['T', 4], ['J', 4]] });
  const bad = E.apply(P, E.initial(P), 0); assert.equal(bad.state.status, 'lost'); assert.equal(bad.state.reason, 'full'); assert.equal(E.apply(P, bad.state, 1).ok, false);
  const ok = E.apply(P, E.initial(P), 1); assert.equal(ok.state.status, 'play'); assert.equal(E.apply(P, ok.state, 0).state.status, 'won');
  // sur un vrai niveau : il existe des suites perdantes (le niveau 5 n'est pas gagné d'avance)
  const P5 = E.prepare(L(5)); let seed = 3, lost = 0; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let t = 0; t < 60; t++) { let s = E.initial(P5); while (s.status === 'play') { const m = E.legalMoves(P5, s); s = E.apply(P5, s, m[Math.floor(rnd() * m.length)], false).state; } if (s.status === 'lost') lost++; }
  assert.ok(lost > 5 && lost < 60, 'niveau 5 : ' + lost + ' défaites sur 60 parties au hasard');
});

test('indice : préfixe de solution → coup suivant ; hors solution → recherche ; état perdu → aucune piste ; budget dépassé → pas d’impasse annoncée', () => {
  const l = L(4), P = E.prepare(l), pre = l.solutionLoop.slice(0, 3);
  const h1 = E.hint(P, E.replay(P, pre).state, pre); assert.equal(h1.source, 'solution'); assert.equal(h1.id, l.solutionLoop[3]);
  const P1 = E.prepare(L(1)), s = E.replay(P1, [3]).state, h2 = E.hint(P1, s, [3]);
  assert.equal(h2.source, 'search'); let t = s; for (const id of h2.path) t = E.apply(P1, t, id).state; assert.equal(t.status, 'won');
  const P20 = E.prepare(L(20)); assert.equal(E.solve(P20, E.initial(P20), { budget: 2 }).status, 'budget');
});

test('rejeu silencieux et déterminisme : même état + même coup → même résultat ; sauvegarde corrompue tronquée', () => {
  const l = L(20), P = E.prepare(l), s = E.replay(P, l.solutionLoop.slice(0, 10)).state, snap = JSON.stringify(s);
  assert.equal(JSON.stringify(E.apply(P, s, l.solutionLoop[10])), JSON.stringify(E.apply(P, s, l.solutionLoop[10]))); assert.equal(JSON.stringify(s), snap);
  const c = E.replay(P, [l.solutionLoop[0], 999, l.solutionLoop[1]]); assert.equal(c.moves.length, 1); assert.equal(c.complete, false);
  assert.equal(E.replay(P, l.solutionLoop).state.status, 'won');
});
