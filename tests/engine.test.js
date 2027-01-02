import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD, MYTH, ELEMS, SLEEVES, LUNE, KERE, TERRE, EAU, AIR, FEU, FOUDRE, SLEEVE, isElem, costText } from '../js/cards.js';
import { newGame, legal, apply, actor, payment, score, choices, clone, setGuard, withEvents, coverage, migrate, canBonus } from '../js/engine.js';
import { scene, STEPS, moves } from '../js/tuto.js';
import { think, determinize } from '../js/ai.js';

const id = (x) => { const i = CARD.findIndex((d) => d && d.id === x); assert.ok(i >= 0, x); return i; };
const all = (s) => [s.dM, s.rM, s.xM, s.dE, s.rE, s.xE, s.dS, s.rS, s.xS, ...s.p.flatMap((p) => [p.hand, p.board.map((b) => b.c), p.board.map((b) => b.s)])].flat().filter((c) => c !== null);
function take(s, c) {
  for (const k of ['dM', 'xM', 'dE', 'xE', 'dS', 'xS']) s[k] = s[k].filter((x) => x !== c);
  for (const [r, d] of [['rM', 'dM'], ['rE', 'dE'], ['rS', 'dS']]) s[r] = s[r].map((x) => (x === c ? s[d].pop() : x));
  for (const p of s.p) { p.hand = p.hand.filter((x) => x !== c); p.board = p.board.filter((b) => b.c !== c); }
  return c;
}
/** Partie contrôlée : mains vides, 10 Drachmes chacun, au joueur 0 de jouer. */
function rig({ hand = [], foe = [], board = [], foeBoard = [], river = [], discard = [], sleeves = [], opt = {} } = {}) {
  const s = newGame(7, { first: 0, ...opt });
  s.p.forEach((p) => { s.dE.unshift(...p.hand); p.hand = []; p.coins = 10; });
  const el = (e) => take(s, s.dE.find((c) => CARD[c].el === e));
  const card = (x) => (typeof x === 'number' ? el(x) : take(s, id(x)));
  const ent = (x) => { const [c, sl] = Array.isArray(x) ? x : [x]; return { c: take(s, id(c)), s: sl ? take(s, id(sl)) : null, g: null, gm: false }; };
  s.p[0].hand = hand.map(card); s.p[1].hand = foe.map(card);
  s.p[0].board = board.map(ent); s.p[1].board = foeBoard.map(ent);
  s.xM = discard.map((x) => take(s, id(x)));
  river.forEach((x, i) => { const c = take(s, id(x)); s.dM.splice(s.dM.length - 1, 0, s.rM[i]); s.rM[i] = c; });
  sleeves.forEach((x, i) => { const c = take(s, id(x)); s.dS.unshift(s.rS[i]); s.rS[i] = c; });
  // protège le test d'un tirage de la Lune ou de la Kère : elles sont loin dans la pioche
  return s;
}
const ven = (s, x, extra = {}) => apply(s, { t: 'ven', c: id(x), ...extra });
const has = (p, x) => p.board.some((b) => b.c === id(x));
const els = (p) => p.hand.filter(isElem).map((c) => CARD[c].el).sort();

test('composition : 97 Mythologie, 168 Éléments dont 20 Foudres, 30 Sleeves', () => {
  assert.deepEqual([MYTH.length, ELEMS.length, SLEEVES.length], [97, 168, 30]);
  assert.deepEqual([TERRE, EAU, AIR, FEU, FOUDRE, SLEEVE].map((e) => ELEMS.filter((c) => CARD[c].el === e).length), [36, 36, 36, 36, 20, 4]);
  assert.equal(costText(CARD[id('dieu-zeus')]), '1 Terre + 1 Eau + 1 Air + 1 Feu + 1 Foudre');
});
test('mise en place : Lune au-dessus du dernier quart, Kère dedans', () => {
  for (let i = 0; i < 40; i++) {
    const s = newGame(i, { len: ['courte', 'normale', 'complete'][i % 3] });
    const l = s.dM.indexOf(LUNE), k = s.dM.indexOf(KERE);
    assert.ok(k >= 0 && k < l);
    assert.ok(s.p.every((p) => p.hand.length === 3 && p.coins === 3));
    assert.ok([s.rM, s.rE, s.rS].every((r) => r.length === 4 && !r.includes(null)));
  }
  const s = newGame(1, { len: 'complete' });
  assert.equal(s.dM.indexOf(LUNE), 24); // 95 cartes / 4 = 23, plus la Kère
});
test('piocher : deux éléments, ou une seule Foudre', () => {
  const s = rig();
  const f = take(s, s.dE.find((c) => CARD[c].el === FOUDRE)), t = take(s, s.dE.find((c) => CARD[c].el === TERRE));
  s.dE.unshift(s.rE[0], s.rE[1]); s.rE[0] = f; s.rE[1] = t;
  const a = apply(clone(s), { t: 'take', c: f });
  assert.equal(a.turn, 1);
  const b = apply(clone(s), { t: 'take', c: t });
  assert.equal(b.pend.k, 'take2');
  assert.ok(!choices(b).includes(f));
  apply(b, legal(b)[0]);
  assert.equal(b.turn, 1); assert.equal(b.p[0].hand.length, 2);
});
test('paiement : la Foudre est un joker, la Foudre Divine non', () => {
  const s = rig({ hand: [FOUDRE], board: ['element-divin-foudre'] }), p = s.p[0];
  assert.equal(payment(p, CARD[id('heros-achille')]).length, 1);
  assert.equal(payment(p, CARD[id('titan-crios')]), null);
  assert.deepEqual(payment(p, CARD[id('dieu-rhea')]), []);
  p.hand = [];
  assert.equal(payment(p, CARD[id('heros-achille')]), null);
});
test('un Élément divin réduit chaque coût', () => {
  const s = rig({ hand: [EAU, EAU, EAU], board: ['element-divin-eau'], river: ['dieu-poseidon'] });
  ven(s, 'dieu-poseidon');
  assert.ok(has(s.p[0], 'dieu-poseidon')); assert.equal(s.p[0].coins, 18);
});
test('Midas : trois éléments identiques, +5 et défausse', () => {
  const s = rig({ hand: [AIR, AIR, FOUDRE], river: ['evenement-midas'] });
  assert.deepEqual(legal(s).filter((m) => m.t === 'ven' && m.c === id('evenement-midas')).map((m) => m.any), [AIR]);
  ven(s, 'evenement-midas', { any: AIR });
  assert.equal(s.p[0].coins, 15); assert.equal(s.xM.at(-1), id('evenement-midas'));
});
test('Zeus : +10, l’adversaire défausse tout et repioche 3', () => {
  const s = rig({ hand: [0, 1, 2, 3, 4], foe: [0, 0, 0, 1, 1], foeBoard: ['poison-feu'], river: ['dieu-zeus'] });
  ven(s, 'dieu-zeus');
  assert.equal(s.p[0].coins, 20); assert.equal(s.p[1].hand.length, 3);
  assert.ok(has(s.p[1], 'poison-feu')); // posé sur la table, hors d'atteinte
});
test('Arès : vole une carte, retire 2 Drachmes et rejoue', () => {
  const s = rig({ hand: [0, 0, 3, 3], foe: [1, 1], river: ['dieu-ares'] });
  ven(s, 'dieu-ares');
  assert.equal(s.p[0].hand.length, 1); assert.equal(s.p[1].coins, 8); assert.equal(s.turn, 0); assert.equal(s.acts, 1);
});
test('les Drachmes ne descendent pas sous zéro', () => {
  const s = rig({ hand: [0, 3, 2, 4], river: ['evenement-ceos-1'] }); s.p[1].coins = 1;
  ven(s, 'evenement-ceos-1');
  assert.equal(s.p[1].coins, 0); assert.equal(s.p[0].coins, 13);
});
test('Poséidon échange les mains, Cronos fait passer un tour', () => {
  const s = rig({ hand: [1, 1, 1, 1, 0], foe: [3, 3, 2], river: ['dieu-poseidon', 'dieu-cronos'] });
  ven(s, 'dieu-poseidon');
  assert.deepEqual(els(s.p[0]), [2, 3, 3]); assert.deepEqual(els(s.p[1]), [0]);
  const t = rig({ hand: [4], river: ['dieu-cronos'] });
  ven(t, 'dieu-cronos');
  assert.equal(t.turn, 0); assert.equal(t.p[1].skip, false);
});
test('Titan : ne vise que les personnages non sleevés', () => {
  const s = rig({ hand: [4, 4, 0], river: ['titan-themis'], foeBoard: [['dieu-hermes', 'sleeve-terre'], 'dieu-hera', 'site-eau', 'titan-crios'] });
  ven(s, 'titan-themis');
  assert.deepEqual(legal(s), [{ t: 'pick', c: id('dieu-hera') }]);
  const coins = s.p[1].coins;
  apply(s, legal(s)[0]);
  assert.ok(!has(s.p[1], 'dieu-hera')); assert.equal(s.p[1].coins, coins);
});
test('protections : Héraclès couvre un Héros contre les Créatures', () => {
  const s = rig({ hand: [3], river: ['creature-lycaon'], foeBoard: ['heros-heracles'] });
  s.p[1].board[0].g = id('heros-heracles');
  const ev = []; withEvents((e) => ev.push(e.t), () => ven(s, 'creature-lycaon'));
  assert.ok(ev.includes('blocked')); assert.ok(has(s.p[1], 'heros-heracles'));
});
test('protections : Ulysse et les sleeves arrêtent les Nymphes', () => {
  const s = rig({ hand: [2, 4], river: ['legende-nymphe-1'], foeBoard: ['heros-ulysse', ['creature-hydre', 'sleeve-feu']] });
  assert.ok(setGuard(s, 1, id('heros-ulysse'), id('heros-ulysse')));
  ven(s, 'legende-nymphe-1');
  assert.deepEqual(choices(s), [id('legende-nymphe-1')]); // ne reste que la donner elle-même, ou renoncer
});
test('une carte sleevée n’est jamais une cible, ni pour son propriétaire', () => {
  for (const [k, extra] of [['kill', { what: 'perso' }], ['kill', { what: 'creature' }], ['stealAlly', {}], ['satyr', {}], ['titan', {}]]) {
    const s = rig({ board: [['heros-achille', 'sleeve-air'], ['titan-crios', 'sleeve-eau']], foeBoard: [['creature-hydre', 'sleeve-feu'], ['dieu-hera', 'sleeve-divine-hera'], ['titan-themis', 'sleeve-terre']] });
    assert.deepEqual(choices(s, { p: 0, k, c: id('titan-japet'), ...extra }), [], k);
  }
});
test('Griffon ne peut pas défausser une Créature sleevée', () => {
  const s = rig({ hand: [2], river: ['heros-griffon'], foeBoard: [['creature-hydre', 'sleeve-feu']] });
  ven(s, 'heros-griffon'); assert.ok(has(s.p[1], 'creature-hydre')); assert.equal(s.turn, 1);
});
test('Cerbère et consorts vident un élément de la main adverse', () => {
  const s = rig({ hand: [3], foe: [3, 3, 0, 4], river: ['creature-cerbere'] });
  ven(s, 'creature-cerbere'); assert.deepEqual(els(s.p[1]), [0, 4]);
});
test('Résurrection : le Dieu revient avec son effet, sans ses Drachmes', () => {
  const s = rig({ hand: [1, 4, 4], river: ['resurrection-1'], discard: ['dieu-demeter'] });
  ven(s, 'resurrection-1');
  apply(s, { t: 'pick', c: id('dieu-demeter') });
  assert.ok(has(s.p[0], 'dieu-demeter')); assert.equal(s.p[0].coins, 10); assert.equal(s.p[0].hand.length, 4);
  assert.ok(s.xM.includes(id('resurrection-1')));
});
test('Outre-Tombe rend les Drachmes, Damnation en retire une', () => {
  const s = rig({ hand: [2], river: ['legende-outre-tombe-1'], discard: ['heros-achille', 'dieu-zeus'] });
  ven(s, 'legende-outre-tombe-1');
  assert.deepEqual(choices(s), [id('heros-achille')]);
  apply(s, legal(s)[0]); assert.equal(s.p[0].coins, 11);
  const t = rig({ hand: [0], river: ['legende-damnation-2'], discard: ['heros-achille'] });
  ven(t, 'legende-damnation-2'); apply(t, legal(t)[0]);
  assert.equal(t.p[0].coins, 9); assert.equal(t.p[1].coins, 9);
});
test('Phénix reprend la dernière carte défaussée', () => {
  const s = rig({ hand: [3], river: ['heros-phoenix'], discard: ['dieu-zeus', 'titan-crios'] });
  ven(s, 'heros-phoenix'); assert.ok(has(s.p[0], 'titan-crios'));
});
test('Dionysos ajoute deux Alliés visibles sans Drachmes', () => {
  const s = rig({ hand: [0, 1, 1, 2], river: ['dieu-dionysos', 'heros-achille', 'creature-hydre'] });
  ven(s, 'dieu-dionysos'); apply(s, { t: 'pick', c: id('heros-achille') }); apply(s, { t: 'pick', c: id('creature-hydre') });
  assert.equal(s.p[0].coins, 16); assert.ok(has(s.p[0], 'heros-achille') && has(s.p[0], 'creature-hydre'));
});
test('Hadès laisse choisir deux Alliés dans la pioche', () => {
  const s = rig({ hand: [3, 3, 3, 0], river: ['dieu-hades'] });
  ven(s, 'dieu-hades'); assert.equal(s.pend.k, 'allyDeck'); apply(s, legal(s)[0]); apply(s, legal(s)[0]);
  assert.equal(s.p[0].board.length, 3); assert.equal(s.p[0].coins, 18);
});
test('sleeve divine : 5 Drachmes, chasse un Titan, une seule par carte', () => {
  const s = rig({ board: ['dieu-zeus'], foeBoard: ['titan-crios'], sleeves: ['sleeve-divine-zeus', 'sleeve-eau'] });
  apply(s, { t: 'sleeve', c: id('sleeve-divine-zeus'), on: id('dieu-zeus') });
  assert.equal(s.p[0].coins, 5); assert.equal(s.pend.k, 'titan');
  apply(s, { t: 'pick', c: id('titan-crios') });
  assert.equal(s.p[1].board.length, 0); assert.equal(s.turn, 1);
  assert.equal(score(s, 0).slPts, 5);
  s.turn = 0; assert.ok(!legal(s).some((m) => m.t === 'sleeve'));
});
const bonusInRiver = (o) => { const s = rig(o), b = take(s, s.dE.find((c) => CARD[c].el === SLEEVE) ?? s.rE.find((c) => CARD[c].el === SLEEVE)); s.dE.unshift(s.rE[0]); s.rE[0] = b; return [s, b]; };
test('Sleeve bonus : jouée dès qu’on la prend, gratuite et sans pouvoir y renoncer', () => {
  const [s, b] = bonusInRiver({ board: ['dieu-hera'], sleeves: ['sleeve-eau'] });
  apply(s, { t: 'take', c: b });
  assert.equal(s.pend.k, 'freeSleeve'); assert.ok(s.xE.includes(b)); assert.ok(!legal(s).some((m) => m.t === 'skip'));
  apply(s, legal(s).find((m) => m.c === id('sleeve-eau')));
  assert.equal(s.p[0].board[0].s, id('sleeve-eau')); assert.equal(s.p[0].coins, 10); assert.equal(s.p[0].hand.length, 0); assert.equal(s.turn, 1);
});
test('Sleeve bonus : sans personnage à sleever, ni prise ni gardée', () => {
  const [s, b] = bonusInRiver({ hand: [0, 1, 2, 3, 4], river: ['dieu-zeus'] });
  assert.equal(canBonus(s, 0), false); assert.ok(!legal(s).some((m) => m.c === b));
  s.rE[0] = s.dE.shift(); s.dE.push(b); // première carte que l'adversaire repioche avec Zeus
  ven(s, 'dieu-zeus');
  assert.equal(s.p[1].hand.length, 3); assert.ok(s.p[1].hand.every((c) => CARD[c].el !== SLEEVE)); assert.ok(s.xE.includes(b));
});
test('Sleeve bonus piochée pendant le tour adverse : son propriétaire choisit, puis le tour continue', () => {
  const [s, b] = bonusInRiver({ hand: [0, 1, 2, 3, 4], foeBoard: ['dieu-hera'], river: ['dieu-zeus'] });
  s.rE[0] = s.dE.shift(); s.dE.push(b); ven(s, 'dieu-zeus');
  assert.equal(actor(s), 1); assert.equal(s.pend.k, 'freeSleeve');
  apply(s, legal(s)[0]); assert.notEqual(s.p[1].board[0].s, null); assert.equal(s.p[1].hand.length, 2); assert.equal(s.turn, 1);
});
test('jamais de Sleeve bonus en main, ni au départ ni ensuite', () => {
  for (let g = 0; g < 60; g++) {
    const s = newGame(g, { len: 'courte' });
    for (let k = 0; k < 400 && !s.over; k++) { assert.ok(s.p.every((p) => p.hand.every((c) => isElem(c) && CARD[c].el !== SLEEVE))); const l = legal(s); apply(s, l[(k * 7919 + g) % l.length]); }
  }
});
test('Éléments divins : chacun paie un élément à chaque achat et reste en jeu', () => {
  const s = rig({ hand: [0, 0, 1, 1], board: ['element-divin-terre', 'element-divin-eau'] }), p = s.p[0], d = { cost: [2, 1, 0, 0, 0, 0] };
  for (let i = 0; i < 3; i++) assert.equal(payment(p, d).length, 1); // 1 Terre sur 2, l'Eau est offerte
  assert.deepEqual(coverage(p, d), [[0, 'own'], [0, 'perm'], [1, 'perm']]);
  assert.equal(p.board.length, 2); assert.equal(p.hand.length, 4);
});
const idle = (s) => { s.rE.forEach((c, i) => { if (CARD[c].el === SLEEVE) { const k = s.dE.findIndex((x) => CARD[x].el < FOUDRE); [s.rE[i], s.dE[k]] = [s.dE[k], c]; } }); const t = s.n; while (s.n === t && !s.over) apply(s, legal(s).find((m) => m.t === 'take' || m.t === 'pick')); };
test('rivière Mythologie : renouvelée après 10 tours sans y toucher', () => {
  const s = rig(), before = s.rM.slice(), ev = [];
  apply(s, { t: 'take', c: s.rE.find((c) => CARD[c].el !== SLEEVE) }); while (s.pend) apply(s, legal(s)[0]);
  s.idle = 1; // comme si la rivière venait de changer au tour précédent
  for (let i = 0; i < 9; i++) idle(s);
  assert.deepEqual(s.rM, before);
  withEvents((e) => ev.push(e.why || e.t), () => idle(s));
  assert.ok(ev.includes('stale')); assert.ok(before.every((c) => !s.rM.includes(c) && s.xM.includes(c))); assert.equal(s.idle, 1);
});
test('une partie sauvegardée avec les anciennes règles reste jouable', () => {
  const s = rig({ hand: [0, 1, 'poison-feu', SLEEVE], foe: ['poison-eau', 2], board: ['dieu-hera'] }), n = all(s).length;
  s.v = 1; delete s.idle;
  const m = migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(m.v, 2); assert.equal(all(m).length, n); assert.equal(new Set(all(m)).size, n);
  assert.ok(has(m.p[0], 'poison-feu') && has(m.p[1], 'poison-eau')); assert.equal(m.p[0].hand.length, 3); assert.ok(m.p[0].hand.every((c) => CARD[c].el !== SLEEVE));
  assert.ok(legal(m).length);
});
test('limite de main : 7 cartes Élément, les Poisons ne comptent pas', () => {
  const s = rig({ hand: [0, 0, 1, 1, 2, 2, 3], board: ['poison-eau'] });
  s.rE.forEach((c, i) => { if (CARD[c].el >= FOUDRE) { const k = s.dE.findIndex((x) => CARD[x].el < FOUDRE); [s.rE[i], s.dE[k]] = [s.dE[k], c]; } });
  apply(s, { t: 'take', c: s.rE[0] }); apply(s, legal(s)[0]);
  assert.equal(s.pend.k, 'discard');
  while (s.pend) apply(s, legal(s)[0]);
  assert.equal(s.p[0].hand.length, 7); assert.equal(s.turn, 1);
});
test('décompte : domaines, sleeves comprises, et poisons', () => {
  const s = rig({ board: ['domaine-air', ['heros-achille', 'sleeve-air']], foeBoard: ['dieu-hermes'] });
  const fioles = ['terre', 'eau', 'air', 'feu', 'foudre'].map((e) => take(s, id(`poison-${e}`)));
  s.p[0].board.push(...fioles.map((c) => ({ c, s: null, g: null, gm: false })));
  const r = score(s, 0);
  assert.equal(r.domPts, 10); assert.equal(r.poison, 20); assert.equal(r.total, 40);
  s.p[0].board[1].s = null; assert.equal(score(s, 0).domPts, 0);
});
test('variante Rejouez', () => {
  const run = (replay) => { const s = rig({ hand: [2], river: ['heros-cassandre'], opt: { replay } }); ven(s, 'heros-cassandre'); return s.turn; };
  assert.equal(run(false), 1); assert.equal(run(true), 0);
});
test('la Kère met fin à la partie aussitôt révélée', () => {
  const s = rig({ hand: [4], river: ['dieu-rhea'] });
  s.dM = [KERE]; ven(s, 'dieu-rhea');
  assert.ok(s.over); assert.equal(s.p[0].coins, 13); assert.deepEqual(legal(s), []);
});
test('impasse : la rivière se renouvelle si personne ne peut payer', () => {
  const s = rig({ river: ['poison-eau', 'poison-feu', 'legende-damnation-1', 'element-divin-air'] });
  s.p.forEach((p) => { p.coins = 0; });
  apply(s, { t: 'take', c: s.rE[0] }); while (s.pend) apply(s, legal(s)[0]);
  assert.ok(s.rM.some((c) => !CARD[c].coin) || s.xM.length >= 4);
});
test('300 parties aléatoires : aucune carte perdue ou dupliquée, aucune impasse', () => {
  for (let g = 0; g < 300; g++) {
    const s = newGame(g, { len: 'courte', replay: g % 2 === 0 }), n = all(s).length;
    let x = g + 1, k = 0;
    while (!s.over) {
      const l = legal(s); assert.ok(l.length, JSON.stringify(s.pend));
      x = (x * 48271) % 2147483647; apply(s, l[x % l.length]);
      if (k++ % 25 === 0 && !s.over) { const a = all(s); assert.equal(new Set(a).size, a.length); assert.equal(a.length + (s.moon ? 1 : 0), n); }
      assert.ok(k < 6000); assert.ok(s.p.every((p) => p.coins >= 0));
    }
  }
});
test('le bot joue des coups légaux et ne dépend pas des cartes cachées', () => {
  for (const lvl of [0, 1, 2]) {
    const s = newGame(11 + lvl, { len: 'courte' });
    for (let k = 0; k < (lvl === 2 ? 12 : 400) && !s.over; k++) { const m = think(s, lvl, 15); assert.ok(legal(s).some((x) => JSON.stringify(x) === JSON.stringify(m))); apply(s, m); }
  }
  const s = newGame(3), d = determinize(s, 0);
  assert.deepEqual(d.p[0].hand, s.p[0].hand); assert.deepEqual(d.rM, s.rM); assert.equal(d.p[1].hand.length, s.p[1].hand.length);
  assert.equal(all(d).length, all(s).length); assert.equal(actor(d), actor(s));
});

test('tutoriel : chaque étape est jouable et la partie se termine par une victoire', () => {
  const s = scene(); let ares = 0;
  for (const st of STEPS) {
    const g = st.do || st.foe; if (!g) continue;
    assert.equal(s.over, null); assert.equal(actor(s), st.foe ? 1 : 0);
    const l = moves(s, g); assert.ok(l.length, JSON.stringify(g));
    withEvents((e) => { if (e.t === 'rob') { ares++; assert.equal(CARD[e.cards[0]].el, FEU); } }, () => apply(s, l[l.length - 1]));
  }
  assert.equal(ares, 1); assert.equal(s.over.winner, 0);
  assert.equal(s.over.scores[0].total, 19); assert.equal(s.over.scores[1].total, 10);
});

test('les médaillons affichés disent vrai : aucun manquant si et seulement si la carte est payable', () => {
  for (let g = 0; g < 40; g++) {
    const s = newGame(g * 31 + 5, { len: 'courte' });
    for (let n = 0; n < 400 && !s.over; n++) {
      const l = legal(s);
      if (!s.pend) for (const c of s.rM) {
        const d = CARD[c]; if (c === null || d.any || !d.cost) continue;
        const pl = s.p[actor(s)], v = coverage(pl, d);
        assert.equal(v.length, d.cost.reduce((a, b) => a + b, 0), d.name);
        assert.equal(!v.some((x) => x[1] === 'miss') && pl.coins >= (d.coin || 0), !!payment(pl, d), d.name);
      }
      apply(s, l[(g * 17 + n * 7) % l.length]);
    }
  }
});
test('la Foudre Divine ne sert jamais de joker dans l’affichage du coût', () => {
  const s = newGame(1, {}), pl = s.p[0];
  pl.hand = []; pl.board = [{ c: id('element-divin-foudre'), s: null, g: null }];
  assert.ok(coverage(pl, CARD[id('heros-griffon')]).every((x) => x[1] === 'miss'));
  pl.hand = [ELEMS.find((c) => CARD[c].el === FOUDRE)];
  assert.equal(coverage(pl, CARD[id('heros-griffon')])[0][1], 'jok');
});

test('sauvegardes de l’ancienne adresse /v2/ : reprises une fois, sans écraser la partie en cours', async () => {
  const { adopt } = await import('../js/store.js');
  const box = (o) => { const m = new Map(Object.entries(o)); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
  const st = (n) => JSON.stringify({ w: [n, 0, 0], l: [0, 0, 0], best: 0 });
  const a = box({ 'gs2.opts': 'o2', 'gs.opts': 'o1', 'gs2.stats': st(3), 'gs.stats': st(2), 'gs2.game': 'g2' }); adopt(a);
  assert.deepEqual(Object.fromEntries(a.m), { 'gs.opts': 'o2', 'gs.stats': st(3), 'gs.game': 'g2' });
  const b = box({ 'gs.opts': 'o1', 'gs2.stats': st(1), 'gs.stats': st(5), 'gs2.game': 'g2', 'gs.game': 'g1' }); adopt(b);
  assert.deepEqual(Object.fromEntries(b.m), { 'gs.opts': 'o1', 'gs.stats': st(5), 'gs.game': 'g1' });
});
