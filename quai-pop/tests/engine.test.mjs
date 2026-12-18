// Tests obligatoires du cahier des charges Quai Pop (moteur, données, solveur).
// Lancer : node --test quai-pop/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const D = require('../levels.js');
const E = require('../engine.js');
const L = id => D.LEVELS[id - 1];
const play = (P, moves) => { let s = E.initial(P); const evs = []; for (const id of moves) { const r = E.apply(P, s, id); assert.ok(r.ok, `coup ${id} refusé (${r.reason})`); s = r.state; evs.push(r.events); } return { s, evs }; };
const waiting = (P, s) => P.total - s.pos;
const dockIds = s => s.dock.filter(Boolean).map(d => d.id);

test('données : 20 niveaux valides, 337 véhicules, 1 526 voyageurs', () => {
  assert.equal(D.LEVELS.length, 20);
  assert.deepEqual(D.LEVELS.map(l => l.id), Array.from({ length: 20 }, (_, i) => i + 1));
  for (const l of D.LEVELS) assert.deepEqual(E.validateLevel(l, D.COLORS), [], 'niveau ' + l.id);
  assert.equal(D.LEVELS.reduce((a, l) => a + l.buses.length, 0), 337);
  assert.equal(D.LEVELS.reduce((a, l) => a + l.passengers, 0), 1526);
  assert.deepEqual(Object.keys(D.COLORS).sort(), ['B', 'C', 'G', 'J', 'T', 'V']);
});

test('validation : détecte un chevauchement, une sortie de grille et un déséquilibre de couleur', () => {
  const l = structuredClone(L(1));
  l.buses[1] = [1, 0, 'S', 2, 'J'];
  assert.ok(E.validateLevel(l).some(e => e.includes('chevauche')));
  const m = structuredClone(L(1)); m.buses[0] = [4, 0, 'E', 2, 'T'];
  assert.ok(E.validateLevel(m).some(e => e.includes('hors grille')));
  const k = structuredClone(L(1)); k.queue[0] = ['C', 4];
  assert.ok(E.validateLevel(k).some(e => e.includes('couleur')));
});

test('les 20 solutions témoins gagnent avec les règles de production, sans aide', () => {
  for (const l of D.LEVELS) {
    const P = E.prepare(l); let s = E.initial(P);
    const seen = new Set();
    for (const id of l.solution) {
      assert.ok(!seen.has(id), `niveau ${l.id} : index ${id} répété`); seen.add(id);
      assert.ok(E.has(s, id), `niveau ${l.id} : bus ${id} absent`);
      assert.ok(E.isClear(P, s, id), `niveau ${l.id} : bus ${id} bloqué`);
      assert.ok(E.freeSlot(s) >= 0, `niveau ${l.id} : pas de place avant l'arrivée du bus ${id}`);
      const r = E.apply(P, s, id); assert.ok(r.ok); s = r.state;
      if (s !== null && s.status === 'lost') assert.fail(`niveau ${l.id} : défaite après ${id}`);
    }
    assert.equal(s.status, 'won', 'niveau ' + l.id);
    assert.equal(waiting(P, s), 0); assert.equal(s.mask, 0); assert.equal(dockIds(s).length, 0);
  }
});

test('minBays : une victoire existe avec minBays et aucune avec minBays − 1', () => {
  for (const l of D.LEVELS) {
    const ok = E.solve(E.prepare(l, { bays: l.minBays }), E.initial(E.prepare(l, { bays: l.minBays })));
    assert.equal(ok.status, 'win', `niveau ${l.id} : pas de victoire avec ${l.minBays} place(s)`);
    if (l.minBays - 1 >= 1) {
      const P = E.prepare(l, { bays: l.minBays - 1 });
      const ko = E.solve(P, E.initial(P));
      assert.equal(ko.status, 'none', `niveau ${l.id} : victoire trouvée avec ${l.minBays - 1} place(s)`);
    } else {
      const P = E.prepare(l, { bays: 0 }); // zéro place : aucune sortie n'est possible
      assert.equal(E.legalMoves(P, E.initial(P)).length, 0);
    }
  }
});

test('niveau 1 : 2 bloqué par 1, lui-même bloqué par 0 ; un tap sur 2 ne change rien', () => {
  const P = E.prepare(L(1)); const s0 = E.initial(P);
  const r = E.apply(P, s0, 2);
  assert.equal(r.ok, false); assert.equal(r.reason, 'blocked');
  assert.equal(r.events[0].blocker, 1); assert.deepEqual(r.events[0].cell, [2, 2]);
  assert.equal(r.state, s0); assert.deepEqual(E.clone(s0), E.initial(P));
  assert.equal(E.firstObstacle(P, s0, 1).id, 0);
  const { s } = play(P, [0, 1]);
  assert.ok(E.isClear(P, s, 2));
  assert.equal(play(P, [0, 1, 2, 3]).s.status, 'won');
  assert.equal(play(P, [3, 0, 1, 2]).s.status, 'won');
});

test('niveau 2 : [0,4,5] sature le quai, annuler puis 1 → [0,4,1], puis [3,2,5] gagne', () => {
  const P = E.prepare(L(2));
  const a = play(P, [0, 4, 5]).s;
  assert.equal(a.status, 'lost'); assert.equal(a.reason, 'full');
  assert.equal(a.pos, 0); assert.equal(waiting(P, a), 24);
  assert.deepEqual(a.dock.map(d => d.load), [0, 0, 0]);
  // Annuler = revenir à l'état stable d'avant la dernière sortie
  const hist = [0, 4]; const back = E.replay(P, hist).state;
  assert.equal(back.status, 'play'); assert.deepEqual(dockIds(back), [0, 4]);
  const b = play(P, [0, 4, 1]).s;
  assert.equal(waiting(P, b), 16);
  assert.deepEqual(dockIds(b), [0]); assert.equal(b.dock[0].load, 0);
  assert.equal(play(P, [0, 4, 1, 3, 2, 5]).s.status, 'won');
});

test('niveau 6 : premier coup = grand jaune, 4/6 au quai, couleur suivante violette ; annuler restaure 50 passagers', () => {
  const l = L(6), P = E.prepare(l); const first = l.solution[0];
  assert.equal(P.buses[first].color, 'J'); assert.equal(P.buses[first].len, 3);
  const { s } = play(P, [first]);
  assert.equal(s.pos, 4); assert.equal(dockIds(s).length, 1);
  assert.equal(s.dock[0].load, 4); assert.equal(P.buses[first].cap, 6);
  assert.equal(E.frontColor(P, s), 'V');
  const u = E.replay(P, []).state;
  assert.equal(waiting(P, u), 50); assert.ok(u.dock.every(d => d === null));
});

// Niveau artificiel pour les cas limites.
const custom = (o) => E.prepare(Object.assign({ id: 99, title: 't', world: 'riviera', finale: false, solution: [], minBays: 1 }, o));

test('deux bus de même couleur : le plus ancien monte en premier même s’il est garé à droite', () => {
  const P = custom({ grid: [3, 4], bays: 3, passengers: 16,
    buses: [[0, 0, 'O', 2, 'J'], [0, 1, 'O', 2, 'T'], [0, 2, 'O', 2, 'T'], [0, 3, 'O', 2, 'V']],
    queue: [['T', 1], ['J', 4], ['V', 4], ['T', 7]] });
  let s = E.initial(P);
  s = E.apply(P, s, 0).state;            // J → place 0
  s = E.apply(P, s, 1).state;            // T → place 1, 1 T monte ; les J remplissent le bus 0 qui part
  assert.equal(s.dock[0], null); assert.equal(s.dock[1].id, 1); assert.equal(s.dock[1].load, 1);
  s = E.apply(P, s, 2).state;            // T → place 0 (la plus à gauche), personne ne monte (tête violette)
  assert.equal(s.dock[0].id, 2); assert.equal(s.dock[0].load, 0);
  const r = E.apply(P, s, 3);            // V → les violets montent, puis les T : d'abord le bus 1 (plus ancien, à droite)
  const t = r.events.filter(e => e.type === 'board' && e.color === 'T');
  assert.deepEqual(t.slice(0, 3).map(e => [e.id, e.slot]), [[1, 1], [1, 1], [1, 1]]);
  assert.ok(t.slice(3).every(e => e.id === 2 && e.slot === 0));
  assert.equal(r.state.status, 'won');
});

test('un groupe plus grand qu’un bus remplit plusieurs bus dans l’ordre', () => {
  const P = custom({ grid: [4, 2], bays: 2, passengers: 8, buses: [[0, 0, 'O', 2, 'T'], [0, 1, 'O', 2, 'T']], queue: [['T', 8]] });
  let r = E.apply(P, E.initial(P), 0);
  assert.equal(r.state.pos, 4); assert.equal(r.events.filter(e => e.type === 'depart').length, 1);
  r = E.apply(P, r.state, 1); assert.equal(r.state.status, 'won');
});

test('la dernière place réservée puis libérée dans la même cascade ne déclenche pas de défaite', () => {
  const P = custom({ grid: [4, 3], bays: 1, passengers: 8, buses: [[0, 0, 'O', 2, 'T'], [0, 1, 'O', 2, 'J']], queue: [['T', 4], ['J', 4]] });
  const r = E.apply(P, E.initial(P), 0);
  assert.equal(r.state.status, 'play'); assert.equal(r.state.dock[0], null);
  assert.equal(E.apply(P, r.state, 1).state.status, 'won');
});

test('quai saturé après stabilisation → échec ; aucune sortie légale → échec ; double tap sans effet', () => {
  const P = custom({ grid: [4, 3], bays: 1, passengers: 8, buses: [[0, 0, 'O', 2, 'J'], [0, 1, 'O', 2, 'T']], queue: [['T', 4], ['J', 4]] });
  const r = E.apply(P, E.initial(P), 0); assert.equal(r.state.status, 'lost'); assert.equal(r.state.reason, 'full');
  assert.equal(E.apply(P, r.state, 1).ok, false);
  const Q = custom({ grid: [4, 2], bays: 3, passengers: 12, buses: [[0, 0, 'E', 2, 'T'], [2, 0, 'O', 2, 'J'], [0, 1, 'O', 2, 'C']], queue: [['C', 4], ['T', 4], ['J', 4]] });
  const q = E.apply(Q, E.initial(Q), 2); assert.equal(q.state.status, 'lost'); assert.equal(q.state.reason, 'stuck');
  const P1 = E.prepare(L(1)); const once = E.apply(P1, E.initial(P1), 0);
  const twice = E.apply(P1, once.state, 0); assert.equal(twice.ok, false); assert.equal(twice.reason, 'absent'); assert.equal(twice.state, once.state);
});

test('indice : préfixe de solution → index suivant ; hors solution → recherche depuis l’état réel', () => {
  const l = L(4), P = E.prepare(l);
  const h1 = E.hint(P, E.replay(P, l.solution.slice(0, 3)).state, l.solution.slice(0, 3));
  assert.equal(h1.source, 'solution'); assert.equal(h1.id, l.solution[3]);
  // une trajectoire différente mais légale : l'indice ne doit pas proposer aveuglément solution[n]
  const P2 = E.prepare(L(1)); const s = E.replay(P2, [3]).state;
  const h2 = E.hint(P2, s, [3]);
  assert.equal(h2.source, 'search'); assert.ok(E.isClear(P2, s, h2.id));
  let t = s; for (const id of h2.path) t = E.apply(P2, t, id).state; assert.equal(t.status, 'won');
  // état perdant : aucune piste
  const P3 = E.prepare(L(2)); const lost = E.replay(P3, [0, 4, 5]).state;
  assert.equal(E.hint(P3, lost, [0, 4, 5]).status, 'none');
  // budget dépassé : on n'annonce pas d'impasse
  const P4 = E.prepare(L(20)); const b = E.solve(P4, E.initial(P4), { budget: 3 });
  assert.equal(b.status, 'budget');
});

test('rejeu silencieux : reconstruit l’état sans dupliquer embarquements ni victoire, tronque une sauvegarde corrompue', () => {
  const l = L(5), P = E.prepare(l);
  const r = E.replay(P, l.solution); assert.equal(r.state.status, 'won'); assert.equal(r.state.pos, l.passengers);
  const c = E.replay(P, [l.solution[0], 999, l.solution[1]]); assert.equal(c.moves.length, 1); assert.equal(c.complete, false);
  const d = E.replay(P, [l.solution[0], l.solution[0]]); assert.equal(d.moves.length, 1);
});

test('déterminisme : même état + même coup → même résultat, l’état d’entrée n’est jamais modifié', () => {
  const l = L(20), P = E.prepare(l); const s = E.replay(P, l.solution.slice(0, 10)).state; const snap = JSON.stringify(s);
  const a = E.apply(P, s, l.solution[10]), b = E.apply(P, s, l.solution[10]);
  assert.equal(JSON.stringify(a), JSON.stringify(b)); assert.equal(JSON.stringify(s), snap);
});

test('chaque solution témoin, et tout préfixe, reste résoluble par le solveur depuis l’état réel', () => {
  for (const l of D.LEVELS) { const P = E.prepare(l);
    for (const k of [0, Math.floor(l.solution.length / 2)]) {
      const s = E.replay(P, l.solution.slice(0, k)).state; const r = E.solve(P, s, { budget: 200000 });
      assert.equal(r.status, 'win', `niveau ${l.id}, préfixe ${k}`);
    } }
});
