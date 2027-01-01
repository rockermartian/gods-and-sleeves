// Bot : trois niveaux. Il ne lit jamais les cartes cachées (main adverse, pioches) : il joue sur des tirages plausibles.
import { CARD, LUNE, KERE, FOUDRE, SLEEVE, isElem, isAlly } from './cards.js';
import { apply, legal, actor, clone, pips, owns, poisonSet, shielded, sleevable, HAND_LIMIT } from './engine.js';

const HAND_VALUE = [1.15, 1.1, 1, 0.9, 0.65, 0.35, 0.15, 0];
const POISON = [0, 0.7, 1.9, 4.2, 9, 20];

function shuf(a, n = a.length, from = 0) {
  for (let i = from + n - 1; i > from; i--) { const j = from + Math.floor(Math.random() * (i - from + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; }
}
/** Remplace tout ce que le joueur p ne peut pas connaître par un tirage aléatoire cohérent. */
export function determinize(s0, p) {
  const s = clone(s0);
  s.rng = (Math.random() * 2 ** 31) | 0;
  const opp = s.p[1 - p], known = opp.hand.filter((c) => !isElem(c)), k = opp.hand.length - known.length;
  const pool = s.dE.concat(opp.hand.filter(isElem));
  shuf(pool);
  opp.hand = known.concat(pool.splice(0, k));
  s.dE = pool;
  shuf(s.dS);
  const l = s.dM.indexOf(LUNE);
  if (l < 0) shuf(s.dM); else { shuf(s.dM, l, 0); shuf(s.dM, s.dM.length - l - 1, l + 1); }
  return s;
}
const left = (s) => { const l = s.dM.indexOf(LUNE); return l < 0 ? s.dM.length / 2 : s.dM.length - l - 1 + l / 2; };

/** Intérêt d'une carte de la rivière Mythologie pour pl face à op. */
function worth(s, pl, op, d, r) {
  let v = d.val;
  for (const [o, n] of d.fx) {
    switch (o) {
      case 'zeus': v += Math.max(-1, op.hand.length - 3) * 1.1; break;
      case 'rob': v += Math.min(n, op.hand.length) * 2; break;
      case 'lose': v += Math.min(n, op.coins); break;
      case 'again': v += 2.4; break;
      case 'againIcon': v += s.opt.replay ? 2.4 : 0; break;
      case 'skip': v += 2.6; break;
      case 'elemDeck': v += n * 1.1; break;
      case 'elemType': v += n === FOUDRE ? 4 : 2.1; break;
      case 'elemRiver': v += 1.3; break;
      case 'allyDeck': v += n * 0.3; break;
      case 'freeSleeve': v += sleevable(pl).length ? 2.5 : 0; break;
      case 'swap': v += (op.hand.length - Math.max(0, pl.hand.length - 4)) * 1.1; break;
      case 'burn': v += op.hand.filter((c) => isElem(c) && CARD[c].el === n).length * 1.1; break;
      case 'kill': v += n === 'perso' ? (op.board.some((b) => b.s === null) ? 0.8 : 0) : 0.3; break;
      case 'recover': v += n ? 2 : 0; break;
      default: v += 0.2;
    }
  }
  if (d.fam === 'divin') v += 4 * r;
  if (d.fam === 'domaine') { const a = pips(pl)[d.el] + 2, b = pips(op)[d.el]; v += a > b ? 5 + 2 * Math.min(2, a - b) : 2; }
  if (d.fam === 'poison') { const set = poisonSet(pl); v += set.has(d.el) ? -0.5 : POISON[set.size + 1] - POISON[set.size]; }
  if (d.fam === 'dieu' && pl.board.some((b) => b.s !== null && CARD[b.s].god === d.id)) v += 5;
  return v;
}
function missing(pl, d) { // nombre d'éléments manquants pour payer la carte
  const n = [0, 0, 0, 0, 0];
  for (const c of pl.hand) if (isElem(c) && CARD[c].el < SLEEVE) n[CARD[c].el]++;
  const perm = [0, 0, 0, 0, 0];
  for (const b of pl.board) if (CARD[b.c].fam === 'divin') perm[CARD[b.c].el]++;
  let m = 0;
  if (d.any) { let best = 9; for (let e = 0; e < 4; e++) best = Math.min(best, Math.max(0, d.any - n[e] - perm[e])); return Math.max(0, best - n[FOUDRE]); }
  for (let e = 0; e < 4; e++) m += Math.max(0, d.cost[e] - n[e] - perm[e]);
  const z = Math.max(0, d.cost[FOUDRE] - perm[FOUDRE]);
  return Math.max(0, m + z - n[FOUDRE]) + Math.max(0, z - n[FOUDRE]) * 0.6;
}
function side(s, i, L) {
  const pl = s.p[i], op = s.p[1 - i], r = Math.min(1, L / 25), near = Math.min(1, L / 5);
  let v = pl.coins, els = 0, h = 0;
  for (const c of pl.hand) {
    if (!isElem(c)) continue;
    const e = CARD[c].el;
    if (e === FOUDRE) h += 1; else if (e === SLEEVE) h += 2.4;
    h += HAND_VALUE[Math.min(els, HAND_LIMIT)]; // accumuler rapporte de moins en moins
    els++;
  }
  v += h * near;
  const ps = poisonSet(pl).size;
  v += ps === 5 ? 20 : POISON[ps] * r;
  const a = pips(pl), b = pips(op);
  for (const x of pl.board) {
    const d = CARD[x.c];
    if (d.fam === 'divin') v += (d.el === FOUDRE ? 3.5 : 4.5) * r;
    else if (d.fam === 'domaine') { const k = a[d.el] - b[d.el]; v += 10 * (k > 0 ? Math.min(1, 0.55 + 0.12 * k + 0.45 * (1 - r)) : Math.max(0, 0.4 + 0.08 * k) * r); } else if (d.fam === 'dieu') v += 0.5; else v += 0.25;
    if (x.s !== null) {
      v += 0.6;
      const g = CARD[x.s].god;
      if (g) v += owns(pl, g) ? (d.id === g ? 5 : 4.3) : 1.3 * r;
    }
    if (d.guard) v += 0.2;
  }
  v += (a[0] + a[1] + a[2] + a[3] + a[4]) * 0.08 * r;
  let p1 = 0, p2 = 0; // les deux meilleurs projets de la rivière
  for (const c of s.rM) {
    if (c === null) continue;
    const d = CARD[c], m = missing(pl, d);
    if (m > 4) continue;
    const w = worth(s, pl, op, d, r) * Math.max(0, 1 - 0.27 * m);
    if (w > p1) { p2 = p1; p1 = w; } else if (w > p2) p2 = w;
  }
  v += (0.42 * p1 + 0.16 * p2) * near;
  if (pl.skip) v -= 2.8;
  return v;
}
export function evaluate(s, i) {
  if (s.over) { const [a, b] = s.over.scores; return (i ? b.total - a.total : a.total - b.total) + (s.over.winner === i ? 30 : s.over.winner === -1 ? 0 : -30); }
  const L = left(s);
  let v = side(s, i, L) - side(s, 1 - i, L);
  const tempo = (s.acts + (s.pend && s.pend.k !== 'discard' ? 0.6 : 0)) * 2.2;
  v += s.turn === i ? tempo : -tempo;
  return v;
}

/** Réduit les couples sleeve × cible aux cibles pertinentes pour limiter l'arbre. */
function prune(s, moves) {
  const sl = moves.filter((m) => m.t === 'sleeve' || m.t === 'bonus');
  if (sl.length < 9) return moves;
  const pl = s.p[actor(s)], rank = new Map();
  for (const b of pl.board) {
    const f = CARD[b.c].fam;
    rank.set(b.c, (f === 'dieu' ? 4 : isAlly(b.c) ? 2 : 1) + (shielded(pl, b, 'creature') ? -0.5 : 0));
  }
  const keep = new Map();
  for (const m of sl) {
    const k = m.t + m.c, v = rank.get(m.on) + (CARD[m.c].god === CARD[m.on].id ? 9 : 0), o = keep.get(k);
    if (!o || v > o.v) keep.set(k, { v, m });
  }
  const set = new Set([...keep.values()].map((x) => x.m));
  return moves.filter((m) => (m.t !== 'sleeve' && m.t !== 'bonus') || set.has(m));
}

function rank(s, noise, depth = 1) { // note chaque coup, en résolvant au mieux les décisions qui s'enchaînent
  const p = actor(s);
  return prune(s, legal(s)).map((m) => {
    const t = apply(clone(s), m);
    let v;
    if (depth > 0 && !t.over && t.pend && t.pend.p === p) {
      v = -Infinity;
      for (const m2 of prune(t, legal(t))) v = Math.max(v, evaluate(apply(clone(t), m2), p));
    } else v = evaluate(t, p);
    if (m.t === 'ven') v += 0.5 + Math.max(0, s.p[p].hand.length - 4) * 0.35; // évite de laisser la rivière s'enliser
    return { m, v: v + (noise ? (Math.random() - 0.5) * noise : 0) };
  }).sort((a, b) => b.v - a.v);
}

function easy(s, p) {
  const t = determinize(s, p);
  if (!t.pend && Math.random() < 0.22) { const l = legal(t).filter((m) => m.t !== 'sleeve'); return l[Math.floor(Math.random() * l.length)]; }
  return rank(t, 7, 0)[0].m;
}
const medium = (s, p) => rank(determinize(s, p), 1.2, 1)[0].m;

function hard(s, p, budget) {
  const moves = rank(determinize(s, p), 0, 1);
  if (moves.length === 1) return moves[0].m;
  const cand = moves.filter((x) => x.v > moves[0].v - 7).slice(0, 7).map((x) => ({ ...x, sum: 0, n: 0 }));
  if (cand.length === 1) return cand[0].m;
  const t0 = performance.now(), horizon = s.n + 5;
  for (let it = 0; it < 60; it++) {
    const base = determinize(s, p), seed = base.rng;
    for (const c of cand) {
      const t = clone(base);
      t.rng = seed;
      apply(t, c.m);
      let guard = 0;
      while (!t.over && t.n < horizon && guard++ < 40) apply(t, rank(t, 0.6, 0)[0].m);
      c.sum += Math.max(-45, Math.min(45, evaluate(t, p))); c.n++;
    }
    if (performance.now() - t0 > budget) break;
  }
  cand.forEach((c) => { c.f = c.sum / c.n + 0.15 * c.v; });
  return cand.sort((a, b) => b.f - a.f)[0].m;
}

/** level : 0 Mortel, 1 Héros, 2 Olympien. */
export function think(s, level, budget = 650) {
  const p = actor(s), l = legal(s);
  if (l.length === 1) return l[0];
  return level === 0 ? easy(s, p) : level === 1 ? medium(s, p) : hard(s, p, budget);
}
