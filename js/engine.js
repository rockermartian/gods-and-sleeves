// Moteur de règles : état sérialisable, coups énumérables, aucune dépendance au DOM.
import { CARD, MYTH, ELEMS, SLEEVES, LUNE, KERE, FOUDRE, SLEEVE, isElem, isAlly, isPerso, typeOf } from './cards.js';

export const HAND_LIMIT = 7;
/** Tours sans qu'aucune carte ne quitte la rivière Mythologie avant qu'elle soit renouvelée. */
export const STALE = 10;
let sink = null;
/** Exécute fn en transmettant chaque événement du moteur à cb (utilisé par l'interface). */
export function withEvents(cb, fn) { const old = sink; sink = cb; try { return fn(); } finally { sink = old; } }
const emit = (s, t, d) => { if (sink) sink({ t, ...d }, s); };

// ---------- Hasard reproductible ----------
function rnd(s) {
  s.rng = (s.rng + 0x6D2B79F5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffle(s, a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; }
  return a;
}

// ---------- Mise en place ----------
/** opt.len : 'courte' | 'normale' | 'complete' ; opt.replay : le pictogramme Rejouez prime sur le texte. */
export const LENGTHS = { courte: 0.4, normale: 0.65, complete: 1 };
export function newGame(seed, opt = {}) {
  const s = {
    v: 2, rng: seed | 0, opt: { len: 'complete', replay: false, ...opt },
    dM: [], rM: [null, null, null, null], xM: [], dE: [], rE: [null, null, null, null], xE: [], dS: [], rS: [null, null, null, null], xS: [],
    moon: false, idle: 0, p: [0, 1].map(() => ({ coins: 3, hand: [], board: [], skip: false })),
    turn: 0, n: 1, acts: 1, q: [], pend: null, over: null,
  };
  let myth = shuffle(s, MYTH.filter((c) => c !== LUNE && c !== KERE));
  myth = myth.slice(0, Math.round(myth.length * (LENGTHS[s.opt.len] ?? 1)));
  const quarter = Math.floor(myth.length / 4);
  const last = shuffle(s, [...myth.splice(0, quarter), KERE]);
  s.dM = [...last, LUNE, ...myth]; // le dessus de la pioche est en fin de tableau
  s.dE = shuffle(s, ELEMS.slice());
  s.dS = shuffle(s, SLEEVES.slice());
  for (let i = 0; i < 3; i++) for (const p of s.p) p.hand.push(fromDeck(s, plain, s.dE)); // pas de Sleeve bonus au départ : rien à sleever
  refill(s);
  s.turn = opt.first ?? (rnd(s) < 0.5 ? 0 : 1);
  return s;
}

export function clone(s) {
  return {
    v: s.v, rng: s.rng, opt: s.opt, dM: s.dM.slice(), rM: s.rM.slice(), xM: s.xM.slice(), dE: s.dE.slice(), rE: s.rE.slice(), xE: s.xE.slice(),
    dS: s.dS.slice(), rS: s.rS.slice(), xS: s.xS.slice(), moon: s.moon, idle: s.idle,
    p: s.p.map((p) => ({ coins: p.coins, skip: p.skip, hand: p.hand.slice(), board: p.board.map((b) => ({ c: b.c, s: b.s, g: b.g, gm: b.gm })) })),
    turn: s.turn, n: s.n, acts: s.acts, q: s.q.slice(), pend: s.pend ? { ...s.pend } : null, over: s.over,
  };
}

/** Met au goût du jour une partie sauvegardée avant que les Poisons aillent sur la table et que les Sleeves bonus se jouent à la pioche. */
export function migrate(s) {
  if (s.v !== 1) return s;
  s.v = 2; s.idle = 0;
  for (const p of s.p) {
    for (const c of p.hand.filter((x) => !isElem(x))) p.board.push({ c, s: null, g: null, gm: false });
    p.hand = p.hand.filter(isElem).map((c) => { if (plain(c)) return c; s.xE.push(c); return fromDeck(s, plain, s.dE); }).filter((c) => c !== null);
  }
  if (s.pend && ((s.pend.k === 'discard' && s.p[s.pend.p].hand.length <= HAND_LIMIT) || !legal(s).length)) { s.pend = null; run(s); } // choix devenu sans objet
  return s;
}

// ---------- Pioches et rivières ----------
const plain = (c) => CARD[c].el !== SLEEVE;
function drawElem(s) {
  if (!s.dE.length) {
    if (!s.xE.length) return null;
    s.dE = shuffle(s, s.xE); s.xE = [];
    emit(s, 'reshuffle', {});
  }
  return s.dE.pop();
}
function refill(s) {
  for (let i = 0; i < 4; i++) if (s.rE[i] === null) s.rE[i] = drawElem(s);
  for (let i = 0; i < 4; i++) if (s.rS[i] === null && s.dS.length) s.rS[i] = s.dS.pop();
  for (let i = 0; i < 4 && !s.over; i++) {
    while (s.rM[i] === null && s.dM.length) {
      const c = s.dM.pop();
      if (c === LUNE) { s.moon = true; emit(s, 'moon', { c }); continue; }
      if (c === KERE) { finish(s); return; }
      s.rM[i] = c; s.idle = 0;
    }
  }
}
const fill = (s) => { refill(s); if (!s.over) emit(s, 'refill', {}); };
const leaveRiver = (r, c) => { const i = r.indexOf(c); if (i < 0) throw new Error(`carte ${c} absente de la rivière`); r[i] = null; };

// ---------- Fin de partie ----------
export function pips(pl) {
  const n = [0, 0, 0, 0, 0];
  for (const b of pl.board) {
    const d = CARD[b.c];
    if (d.cost) for (let e = 0; e < 5; e++) n[e] += d.cost[e];
    if (b.s !== null) n[CARD[b.s].el] += 2;
  }
  return n;
}
export const owns = (pl, id) => pl.board.some((b) => CARD[b.c].id === id);
export const poisonSet = (pl) => new Set(pl.board.filter((b) => CARD[b.c].fam === 'poison').map((b) => CARD[b.c].el));
export function score(s, i) {
  const me = s.p[i], a = pips(me), b = pips(s.p[1 - i]);
  const dom = [], sl = [];
  for (const e of me.board) {
    const d = CARD[e.c];
    if (d.fam === 'domaine') dom.push({ c: e.c, el: d.el, mine: a[d.el], theirs: b[d.el], pts: a[d.el] > b[d.el] ? 10 : 0 });
    if (e.s !== null && CARD[e.s].god) sl.push({ c: e.s, pts: owns(me, CARD[e.s].god) ? 5 : 0 });
  }
  const poison = poisonSet(me).size === 5 ? 20 : 0;
  const sum = (l) => l.reduce((t, x) => t + x.pts, 0);
  return { coins: me.coins, dom, sl, poison, domPts: sum(dom), slPts: sum(sl), total: me.coins + sum(dom) + sum(sl) + poison,
    gods: me.board.filter((x) => CARD[x.c].fam === 'dieu').length, sleeved: me.board.filter((x) => x.s !== null).length };
}
function finish(s) {
  const a = score(s, 0), b = score(s, 1);
  const d = a.total - b.total || a.gods - b.gods || a.sleeved - b.sleeved;
  s.over = { scores: [a, b], winner: d > 0 ? 0 : d < 0 ? 1 : -1 };
  s.q = []; s.pend = null;
  emit(s, 'kere', { c: KERE });
}

// ---------- Paiement ----------
/** Cartes à défausser pour vénérer la carte, ou null si c'est impossible. any : élément choisi pour Midas / Hémodicé. */
export function payment(pl, d, any = null) {
  if (pl.coins < (d.coin || 0)) return null;
  const need = d.any ? [0, 1, 2, 3, 4].map((e) => (e === any ? d.any : 0)) : d.cost;
  if (!need) return null;
  const perm = [0, 0, 0, 0, 0], by = [[], [], [], [], [], []];
  for (const b of pl.board) if (CARD[b.c].fam === 'divin') perm[CARD[b.c].el]++;
  for (const c of pl.hand) if (isElem(c)) by[CARD[c].el].push(c);
  const out = [];
  let joker = 0;
  for (let e = 0; e < 5; e++) {
    let k = Math.max(0, need[e] - perm[e]);
    if (e === FOUDRE) { joker += k; continue; }
    while (k > 0 && by[e].length) { out.push(by[e].pop()); k--; }
    joker += k;
  }
  if (by[FOUDRE].length < joker) return null;
  while (joker-- > 0) out.push(by[FOUDRE].pop());
  return out;
}

/** Éléments divins qui servent à payer la carte : un par élément, sans rien défausser. */
export const freebies = (pl, d, any = null) => pl.board.filter((b) => CARD[b.c].fam === 'divin' && (d.any ? CARD[b.c].el === any : d.cost[CARD[b.c].el] > 0)).map((b) => b.c);
/** Détail d'un coût pour l'affichage : chaque élément est offert par un Élément divin (perm), possédé (own), payé par une Foudre (jok) ou manquant (miss). */
export function coverage(pl, d) {
  const perm = [0, 0, 0, 0, 0], have = [0, 0, 0, 0, 0], out = [];
  for (const b of pl.board) if (CARD[b.c].fam === 'divin') perm[CARD[b.c].el]++;
  for (const c of pl.hand) if (isElem(c) && CARD[c].el <= FOUDRE) have[CARD[c].el]++;
  const take = (a, e) => (a[e] > 0 ? (a[e]--, true) : false);
  // la Foudre du coût passe avant ses usages de joker, et la Foudre Divine n'en est jamais un
  for (let e = FOUDRE; e >= 0; e--) for (let i = 0; i < d.cost[e]; i++) out.push([e, take(perm, e) ? 'perm' : take(have, e) ? 'own' : 'miss']);
  for (const o of out) if (o[1] === 'miss' && o[0] !== FOUDRE && take(have, FOUDRE)) o[1] = 'jok';
  return out.reverse();
}

// ---------- Protections ----------
/** La carte b du joueur pl est-elle à l'abri d'une attaque de la famille fam ? */
export function shielded(pl, b, fam) {
  if (b.s !== null) return true; // une carte sleevée ne peut plus être ni volée ni détruite
  return pl.board.some((x) => x.g === b.c && CARD[x.c].guard?.includes(fam));
}
export const guardable = (pl) => pl.board.filter((b) => isAlly(b.c));
function autoGuards(pl) {
  for (const b of pl.board) {
    if (!CARD[b.c].guard) continue;
    if (b.gm && pl.board.some((x) => x.c === b.g)) continue;
    b.gm = false; b.g = null;
  }
  for (const b of pl.board) {
    const g = CARD[b.c].guard;
    if (!g || b.g !== null) continue;
    let best = null, bv = -1;
    for (const x of pl.board) {
      if (!isAlly(x.c)) continue;
      const d = CARD[x.c];
      let v = 0;
      // les Créatures attaquent les Héros, les Héros attaquent les Créatures, les Légendes volent n'importe quel Allié
      if (g.includes('creature') && d.fam === 'heros' && !shielded(pl, x, 'creature')) v += 3;
      if (g.includes('heros') && d.fam === 'creature' && !shielded(pl, x, 'heros')) v += 3;
      if (g.includes('legende') && !shielded(pl, x, 'legende')) v += 1;
      if (d.guard) v += 0.5;
      if (v > bv) { bv = v; best = x.c; }
    }
    b.g = best;
  }
}

// ---------- Déplacements élémentaires ----------
function place(s, p, c, ev) {
  s.p[p].board.push({ c, s: null, g: null, gm: false }); autoGuards(s.p[p]);
  emit(s, 'place', { c, p, ...ev });
}
function trash(s, c) { const t = typeOf(c); (t === 'M' ? s.xM : t === 'E' ? s.xE : s.xS).push(c); }
function gain(s, p, n, c) { if (n > 0) { s.p[p].coins += n; emit(s, 'gain', { p, n, c }); } }
function lose(s, p, n, c) { const k = Math.min(n, s.p[p].coins); s.p[p].coins -= k; emit(s, 'lose', { p, n: k, c }); }
function kill(s, p, c, by) {
  const pl = s.p[p], i = pl.board.findIndex((b) => b.c === c), b = pl.board[i];
  pl.board.splice(i, 1);
  if (b.s !== null) trash(s, b.s);
  trash(s, c); autoGuards(pl);
  emit(s, 'kill', { p, c, by });
}
function steal(s, from, c, by) {
  const a = s.p[from], i = a.board.findIndex((b) => b.c === c), b = a.board[i];
  a.board.splice(i, 1); b.g = null; b.gm = false;
  s.p[1 - from].board.push(b);
  autoGuards(a); autoGuards(s.p[1 - from]);
  emit(s, 'steal', { from, c, by });
}
function giveElem(s, p, c, src) {
  if (plain(c)) { s.p[p].hand.push(c); emit(s, 'elem', { p, c, src }); return; }
  trash(s, c); emit(s, 'bonus', { p, c, src }); s.q.unshift({ o: 'bonus', p, c }); // une Sleeve bonus se joue aussitôt
}
/** Le joueur peut-il jouer une Sleeve bonus maintenant ? */
export const canBonus = (s, p) => s.rS.some((c) => c !== null) && sleevable(s.p[p]).length > 0;
function dropHand(s, p, cards, why) {
  if (!cards.length) { emit(s, 'nothing', { p, why: 'hand' }); return; }
  s.p[p].hand = s.p[p].hand.filter((c) => !cards.includes(c));
  cards.forEach((c) => trash(s, c));
  emit(s, 'drop', { p, cards, why });
}

// ---------- Effets ----------
const pend = (s, p, k, o) => { s.pend = { p, k, ...o }; };
const none = (s, op) => emit(s, 'nothing', { p: op.p, c: op.c });
/** Cartes sélectionnables pour la décision en attente. */
export function choices(s, d = s.pend) {
  const me = s.p[d.p], op = s.p[1 - d.p];
  switch (d.k) {
    case 'take2': return s.rE.filter((c) => c !== null && CARD[c].el < FOUDRE);
    case 'elemRiver': return s.rE.filter((c) => c !== null && (plain(c) || canBonus(s, d.p)));
    case 'allyRiver': return s.rM.filter((c) => c !== null && isAlly(c));
    case 'legendRiver': return s.rM.filter((c) => c !== null && CARD[c].fam === 'legende');
    case 'allyDeck': return s.dM.filter((c) => c !== LUNE && c !== KERE && isAlly(c));
    case 'godDiscard': return s.xM.filter((c) => CARD[c].fam === 'dieu');
    case 'allyDiscard': return s.xM.filter((c) => CARD[c].fam === 'creature' || CARD[c].fam === 'heros');
    case 'kill': return op.board.filter((b) => (d.what === 'perso' ? isPerso(b.c) && !shielded(op, b, 'titan')
      : CARD[b.c].fam === d.what && !shielded(op, b, CARD[d.c].fam))).map((b) => b.c);
    case 'stealAlly': return op.board.filter((b) => isAlly(b.c) && b.s === null).map((b) => b.c);
    case 'satyr': return [...op.board.filter((b) => isAlly(b.c) && !shielded(op, b, 'legende')), ...me.board.filter((b) => isAlly(b.c) && b.s === null)].map((b) => b.c);
    case 'titan': return [...op.board, ...me.board].filter((b) => b.s === null).map((b) => b.c).concat(s.rM.filter((c) => c !== null)).filter((c) => CARD[c].fam === 'titan');
    case 'discard': return me.hand.slice();
    default: return [];
  }
}
const OPTIONAL = { satyr: true, titan: true, freeSleeve: true };
function ask(s, op, k, extra) {
  const d = { p: op.p, k, c: op.c, ...extra };
  if (!choices(s, d).length) {
    const blocked = s.p[1 - op.p].board.some((b) => (k === 'kill' ? (extra.what === 'perso' ? isPerso(b.c) : CARD[b.c].fam === extra.what) : (k === 'stealAlly' || k === 'satyr') && isAlly(b.c)));
    if (blocked) emit(s, 'blocked', { p: 1 - op.p, c: op.c }); else none(s, op);
    return;
  }
  s.pend = d;
}
export const sleevable = (pl) => pl.board.filter((b) => b.s === null && isPerso(b.c)).map((b) => b.c);

function flush(s, which) {
  const r = which === 'M' ? s.rM : s.rE;
  const out = r.filter((c) => c !== null);
  out.forEach((c) => trash(s, c));
  for (let i = 0; i < 4; i++) r[i] = null;
  emit(s, 'flush', { which, cards: out });
  fill(s);
}
function fromDeck(s, pred, pool) { // première carte de la pioche qui convient, sans révéler les autres
  for (let i = pool.length - 1; i >= 0; i--) if (pred(pool[i])) return pool.splice(i, 1)[0];
  return null;
}

const OPS = {
  again(s, op) { s.acts++; emit(s, 'again', { p: op.p, c: op.c }); },
  againIcon(s, op) { if (s.opt.replay) OPS.again(s, op); },
  skip(s, op) { s.p[1 - op.p].skip = true; emit(s, 'skip', { p: 1 - op.p, c: op.c }); },
  lose(s, op) { lose(s, 1 - op.p, op.n, op.c); },
  rob(s, op) {
    const from = s.p[1 - op.p].hand, got = [];
    for (let i = 0; i < op.n && from.length; i++) got.push(from.splice(Math.floor(rnd(s) * from.length), 1)[0]);
    if (!got.length) return none(s, op);
    s.p[op.p].hand.push(...got);
    emit(s, 'rob', { p: op.p, cards: got, c: op.c });
  },
  zeus(s, op) {
    const o = 1 - op.p;
    dropHand(s, o, s.p[o].hand.slice(), op.c);
    for (let i = 0; i < 3; i++) { const c = drawElem(s); if (c !== null) giveElem(s, o, c, 'deck'); }
  },
  swap(s, op) { const t = s.p[0].hand; s.p[0].hand = s.p[1].hand; s.p[1].hand = t; emit(s, 'swap', { p: op.p, c: op.c }); },
  burn(s, op) { const o = 1 - op.p; dropHand(s, o, s.p[o].hand.filter((c) => isElem(c) && CARD[c].el === op.n), op.c); },
  elemDeck(s, op) { for (let i = 0; i < op.n; i++) { const c = drawElem(s); if (c !== null) giveElem(s, op.p, c, 'deck'); } },
  elemType(s, op) {
    for (let i = 0; i < 2; i++) {
      const want = (c) => CARD[c].el === op.n;
      let c = fromDeck(s, want, s.dE);
      if (c === null) c = fromDeck(s, want, s.xE);
      if (c === null) return none(s, op);
      giveElem(s, op.p, c, 'deck');
    }
  },
  allyDeck(s, op) {
    for (let i = 0; i < op.n; i++) {
      const c = fromDeck(s, (x) => x !== LUNE && x !== KERE && isAlly(x), s.dM);
      if (c === null) return none(s, op);
      place(s, op.p, c, { src: 'deckM' });
    }
  },
  allyRiver(s, op) { ask(s, op, 'allyRiver'); },
  elemRiver(s, op) { ask(s, op, 'elemRiver'); },
  legendRiver(s, op) { ask(s, op, 'legendRiver'); },
  stealAlly(s, op) { ask(s, op, 'stealAlly'); },
  satyr(s, op) { ask(s, op, 'satyr'); },
  kill(s, op) { ask(s, op, 'kill', { what: op.n }); },
  resurrect(s, op) { ask(s, op, 'godDiscard'); },
  recover(s, op) { ask(s, op, 'allyDiscard', { coins: op.n }); },
  pickDeck(s, op) { ask(s, op, 'allyDeck'); },
  hades(s, op) {
    const g = choices(s, { p: op.p, k: 'godDiscard' }).length, a = choices(s, { p: op.p, k: 'allyDeck' }).length;
    if (g && a) pend(s, op.p, 'hades', { c: op.c });
    else if (g) s.q.unshift({ ...op, o: 'resurrect' });
    else if (a) s.q.unshift({ ...op, o: 'pickDeck' }, { ...op, o: 'pickDeck' });
    else none(s, op);
  },
  last(s, op) {
    if (!s.xM.length) return none(s, op);
    place(s, op.p, s.xM.pop(), { src: 'xM' });
  },
  bonus(s, op) { // sans personnage à sleever, une autre carte de la pioche la remplace
    if (canBonus(s, op.p)) { pend(s, op.p, 'freeSleeve', { c: op.c, must: true }); return; }
    const c = fromDeck(s, plain, s.dE) ?? fromDeck(s, plain, s.xE);
    if (c !== null) giveElem(s, op.p, c, 'deck');
  },
  freeSleeve(s, op) { if (s.rS.some((c) => c !== null) && sleevable(s.p[op.p]).length) pend(s, op.p, 'freeSleeve', { c: op.c }); else none(s, op); },
  titan(s, op) { if (choices(s, { p: op.p, k: 'titan' }).length) pend(s, op.p, 'titan', { c: op.c }); },
  flushE(s) { flush(s, 'E'); },
  flushM(s) { flush(s, 'M'); },
  take2(s, op) { if (choices(s, { p: op.p, k: 'take2' }).length) pend(s, op.p, 'take2', {}); },
};
const queueFx = (s, p, c) => { s.q.unshift(...CARD[c].fx.map(([o, n]) => ({ o, n, p, c }))); };

function run(s) { // déroule la file d'effets jusqu'à la prochaine décision
  for (;;) {
    if (s.over || s.pend) return;
    if (s.q.length) { const op = s.q.shift(); OPS[op.o](s, op); continue; }
    if (s.acts > 0) return; // action libre du joueur courant
    const pl = s.p[s.turn];
    if (pl.hand.length > HAND_LIMIT) { pend(s, s.turn, 'discard', {}); return; }
    s.turn = 1 - s.turn; s.n++; s.acts = 1;
    if (s.p[s.turn].skip) {
      s.p[s.turn].skip = false; emit(s, 'skipped', { p: s.turn });
      s.turn = 1 - s.turn; s.n++;
    }
    if (s.idle++ >= STALE) { emit(s, 'stuck', { why: 'stale' }); flush(s, 'M'); if (s.over) return; s.idle = 1; }
    emit(s, 'turn', { p: s.turn });
    // impasse : plus personne n'a de Drachme et toute la rivière en réclame une, on la renouvelle
    if (s.p.every((q) => q.coins === 0) && s.rM.every((c) => c === null || CARD[c].coin)) { emit(s, 'stuck', {}); flush(s, 'M'); }
  }
}

// ---------- Coups ----------
export const actor = (s) => (s.pend ? s.pend.p : s.turn);

function sleeveMoves(s, p, free) {
  const out = [], on = sleevable(s.p[p]);
  if (!on.length) return out;
  for (const c of s.rS) if (c !== null && (free || s.p[p].coins >= CARD[c].price)) for (const t of on) out.push({ t: 'sleeve', c, on: t });
  return out;
}
/** Tous les coups légaux du joueur qui doit décider. */
export function legal(s) {
  if (s.over) return [];
  if (s.pend) {
    const { k, p } = s.pend;
    if (k === 'hades') return [{ t: 'mode', m: 'god' }, { t: 'mode', m: 'ally' }];
    if (k === 'freeSleeve') return s.pend.must ? sleeveMoves(s, p, true) : [...sleeveMoves(s, p, true), { t: 'skip' }];
    const l = choices(s).map((c) => ({ t: 'pick', c }));
    if (OPTIONAL[k]) l.push({ t: 'skip' });
    return l;
  }
  const p = s.turn, pl = s.p[p], out = [];
  for (const c of s.rE) if (c !== null && (plain(c) || canBonus(s, p))) out.push({ t: 'take', c });
  for (const c of s.rM) {
    if (c === null) continue;
    const d = CARD[c];
    if (d.any) { for (let e = 0; e < 5; e++) if (payment(pl, d, e)) out.push({ t: 'ven', c, any: e }); } else if (payment(pl, d)) out.push({ t: 'ven', c });
  }
  out.push(...sleeveMoves(s, p, false));
  return out.length ? out : [{ t: 'pass' }];
}
/** Réaffectation gratuite d'un protecteur pendant son tour. */
export function setGuard(s, p, guard, target) {
  const b = s.p[p].board.find((x) => x.c === guard);
  if (!b || !CARD[guard].guard || !s.p[p].board.some((x) => x.c === target && isAlly(x.c))) return false;
  b.g = target; b.gm = true; autoGuards(s.p[p]);
  return true;
}

function putSleeve(s, p, c, on, how) {
  leaveRiver(s.rS, c);
  const b = s.p[p].board.find((x) => x.c === on);
  b.s = c; autoGuards(s.p[p]);
  emit(s, 'sleeve', { p, c, on, how });
  fill(s);
  if (CARD[c].god) s.q.unshift({ o: 'titan', p, c });
}

export function apply(s, m) {
  const d = s.pend, p = actor(s), pl = s.p[p];
  s.pend = null;
  if (!d) {
    switch (m.t) {
      case 'take': {
        s.acts--; leaveRiver(s.rE, m.c); giveElem(s, p, m.c, 'river'); fill(s);
        if (CARD[m.c].el < FOUDRE) s.q.unshift({ o: 'take2', p });
        break;
      }
      case 'ven': {
        const def = CARD[m.c], paid = payment(pl, def, m.any ?? null);
        if (!paid) throw new Error('coût impayable');
        s.acts--; leaveRiver(s.rM, m.c);
        pl.hand = pl.hand.filter((c) => !paid.includes(c));
        paid.forEach((c) => trash(s, c));
        pl.coins -= def.coin || 0;
        const ev = def.fam === 'event', free = freebies(pl, def, m.any ?? null);
        if (ev) trash(s, m.c);
        else { pl.board.push({ c: m.c, s: null, g: null, gm: false }); autoGuards(pl); }
        emit(s, 'ven', { p, c: m.c, paid, free });
        gain(s, p, def.val, m.c);
        queueFx(s, p, m.c);
        fill(s);
        break;
      }
      case 'sleeve': s.acts--; pl.coins -= CARD[m.c].price; putSleeve(s, p, m.c, m.on, 'coins'); break;
      case 'pass': s.acts--; break;
      default: throw new Error(`coup inconnu ${m.t}`);
    }
  } else if (m.t === 'skip') {
    emit(s, 'pass', { p, k: d.k });
  } else {
    const c = m.c;
    switch (d.k) {
      case 'take2': case 'elemRiver': leaveRiver(s.rE, c); giveElem(s, p, c, 'river'); fill(s); break;
      case 'allyRiver': leaveRiver(s.rM, c); place(s, p, c, { src: 'river' }); fill(s); break;
      case 'legendRiver': leaveRiver(s.rM, c); trash(s, c); emit(s, 'kill', { p: -1, c, by: d.c }); fill(s); break;
      case 'allyDeck': s.dM.splice(s.dM.indexOf(c), 1); place(s, p, c, { src: 'deckM' }); break;
      case 'godDiscard': // un Dieu ressuscité revient en jeu : son effet s'applique, pas ses Drachmes
        s.xM.splice(s.xM.indexOf(c), 1); place(s, p, c, { src: 'xM', god: true }); queueFx(s, p, c); break;
      case 'allyDiscard': s.xM.splice(s.xM.indexOf(c), 1); place(s, p, c, { src: 'xM' }); if (d.coins) gain(s, p, CARD[c].val, c); break;
      case 'kill': kill(s, 1 - p, c, d.c); break;
      case 'stealAlly': steal(s, 1 - p, c, d.c); break;
      case 'satyr': steal(s, pl.board.some((b) => b.c === c) ? p : 1 - p, c, d.c); break;
      case 'titan':
        if (s.rM.includes(c)) { leaveRiver(s.rM, c); trash(s, c); emit(s, 'kill', { p: -1, c, by: d.c }); fill(s); } else kill(s, pl.board.some((b) => b.c === c) ? p : 1 - p, c, d.c);
        break;
      case 'discard': dropHand(s, p, [c], 'limit'); break;
      case 'hades':
        if (m.m === 'god') s.q.unshift({ o: 'resurrect', p, c: d.c }); else s.q.unshift({ o: 'pickDeck', p, c: d.c }, { o: 'pickDeck', p, c: d.c });
        break;
      case 'freeSleeve': putSleeve(s, p, c, m.on, 'free'); break;
      default: throw new Error(`décision inconnue ${d.k}`);
    }
  }
  run(s);
  return s;
}
