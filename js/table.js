// Plateau : chaque carte visible est un élément unique, positionné en unités « u » (scène de 390 u de large).
import { CARD, isElem, typeOf } from './cards.js';
import { score, sleevable, payment } from './engine.js';
import { PAL, setAuras, setRate } from './fx.js';

export const SW = 390, BASE = 88, RATIO = 1040 / 674;
export const img = (c, size = 'sm') => `assets/cards/${size}/${CARD[c].img}.webp`;
const CUTS = ['dieu', 'titan', 'heros', 'creature'];
/** Personnage détouré de la carte (ou son décor vide), s'il existe. */
export const hasCut = (c) => CUTS.includes(CARD[c].fam) && CARD[c].id !== 'heros-phoenix';
export const cut = (id, bg = '') => `assets/cut/${id}${bg}.webp`;
const BACK = { M: 'verso-mythologie', E: 'verso-elements', S: 'verso-sleeves' };
export const el = (cls, html = '', tag = 'div') => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };

export const stage = { u: 1, H: 700, x: 0, y: 0 };
export let Z = {}; // zones
let root, cards = new Map(), last = new Map(), prev = null, bits = {};
let pace = 1;
export const speed = { get k() { return pace; }, set k(v) { pace = v; setRate(Math.min(2.2, 1 / v)); } };
export const T = (ms) => ms * speed.k;
export const wait = (ms) => new Promise((r) => setTimeout(r, T(ms)));

export function mount(node) {
  root = node; cards = new Map(); last = new Map(); prev = null;
  root.innerHTML = '';
  const under = document.querySelector('#under'); under.innerHTML = '';
  const s = (k, cls) => { bits[k] = el(cls); (k[1] === '-' ? under : root).append(bits[k]); };
  ['opp', 'myth', 'market', 'me'].forEach((k) => s(`z-${k}`, `zone z-${k}`));
  ['dM', 'dE', 'dS', 'xM', 'xE'].forEach((k) => s(k, `pile p-${k}`));
  bits.dM.innerHTML = `<img src="assets/cards/sm/${BACK.M}.webp" alt=""><b></b>`;
  bits.dE.innerHTML = `<img src="assets/cards/sm/${BACK.E}.webp" alt=""><b></b>`;
  bits.dS.innerHTML = `<img src="assets/cards/sm/${BACK.S}.webp" alt=""><b></b>`;
  s('doom', 'doom'); bits.doom.innerHTML = '<div class="bar"><i></i></div><span class="mk lune"></span><span class="mk kere"></span>';
}

export function resize() {
  const vw = innerWidth, cs = getComputedStyle(document.documentElement);
  const st = parseFloat(cs.getPropertyValue('--sat')) || 0, sb = parseFloat(cs.getPropertyValue('--sab')) || 0;
  const vh = innerHeight - st - Math.max(0, sb - 12);
  const u = Math.min(vw / SW, vh / 700);
  stage.u = u; stage.H = Math.min(vh / u, 860); stage.x = (vw - SW * u) / 2; stage.y = st + (vh - stage.H * u) / 2;
  document.documentElement.style.setProperty('--u', `${u}px`);
  root.parentElement.style.cssText = `width:${SW * u}px;height:${stage.H * u}px;left:${stage.x}px;top:${stage.y}px`;
  document.querySelector('#auras').style.cssText = `left:${-stage.x}px;top:${-stage.y}px;width:${innerWidth}px;height:${innerHeight}px`;
  // l'espace en trop agrandit d'abord les cartes, puis les intervalles
  const S = stage.H - 700, mk = Math.min(18, S * 0.14), me = Math.min(18, S * 0.15), op = Math.min(12, S * 0.09), lift = Math.min(12, S * 0.1);
  const g = (S - 2 * mk - me - op - lift) / 5;
  let y = 46 + g * 0.5;
  Z = { opp: { y, h: 74 + op } };
  y += 80 + op + g; Z.strip = { y };
  y += 22; Z.myth = { y, h: BASE * RATIO };
  y += 144 + g; Z.elem = { y, h: 77 + mk };
  y += 83 + mk; Z.slv = { y, h: 77 + mk };
  y += 86 + mk + g; Z.me = { y, h: 86 + me };
  y += 91 + me + g * 0.7; Z.bar = { y };
  Z.hand = { y: stage.H - 102 - 4 - lift, h: 102 };
  Z.ms = (77 + mk) / (BASE * RATIO); Z.mw = BASE * Z.ms; Z.mx = 29;
  const box = (k, x, yy, w, h) => { bits[k].style.cssText = `left:calc(${x}*var(--u));top:calc(${yy}*var(--u));width:calc(${w}*var(--u));height:calc(${h}*var(--u))`; };
  box('z-opp', 4, Z.opp.y - 3, 382, Z.opp.h + 6);
  box('z-myth', 4, Z.strip.y - 3, 382, 22 + Z.myth.h + 8);
  box('z-market', 4, Z.elem.y - 4, 382, Z.elem.h * 2 + 14);
  box('z-me', 4, Z.me.y - 3, 382, Z.me.h + 6);
  box('dM', 10, Z.strip.y - 1, 44, 20); box('xM', 340, Z.strip.y - 1, 44, 20);
  box('dE', 11, Z.elem.y, 36, Z.elem.h); box('xE', 343, Z.elem.y, 36, Z.elem.h); box('dS', 11, Z.slv.y, 36, Z.slv.h);
  box('doom', 64, Z.strip.y + 3, 262, 12);
  document.documentElement.style.setProperty('--bar-y', `${Z.bar.y * u}px`);
  if (prev) render(prev, { d: 0 });
}
/** Coordonnées écran du centre d'une position de scène. */
export const toScreen = (p) => ({ x: stage.x + p.x * stage.u, y: stage.y + p.y * stage.u });
export const pos = (c) => last.get(c);
export const screenOf = (c) => { const p = last.get(c); return p ? toScreen(p) : { x: innerWidth / 2, y: innerHeight / 2 }; };
export const node = (c) => cards.get(c);
export const pileOf = (c, discard) => {
  const t = typeOf(c);
  if (t === 'M') return discard ? { x: 358, y: Z.strip.y + 9, s: 0.14 } : { x: 20, y: Z.strip.y + 9, s: 0.14 };
  if (t === 'E') return { x: discard ? SW - Z.mx : Z.mx, y: Z.elem.y + Z.elem.h / 2, s: Z.ms };
  return { x: discard ? SW - Z.mx : Z.mx, y: Z.slv.y + Z.slv.h / 2, s: Z.ms };
};
export const handPos = (p) => toScreen(p ? { x: 258, y: 22 } : { x: SW / 2, y: Z.hand.y + 40 });
export const coinPos = (p) => { const r = document.querySelector(p ? '#opp-coins' : '#me-coins').getBoundingClientRect(); return { x: r.left + 12, y: r.top + r.height / 2 }; };

function make(c) {
  const d = CARD[c], t = typeOf(c), n = el(`card t${t} f-${d.fam}${d.god ? ' divine' : ''}`);
  n.dataset.c = c;
  n.innerHTML = `<div class="in"><div class="front"><img src="${img(c)}" alt="${d.name}" draggable="false"></div><div class="back"><img src="assets/cards/sm/${BACK[t]}.webp" alt="" draggable="false"></div></div>`;
  if (t === 'S') n.querySelector('.front').insertAdjacentHTML('beforeend', `<span class="price">${d.price}</span>`);
  return n;
}
const order = (c) => (isElem(c) ? CARD[c].el * 1000 + c : 9000 + CARD[c].el);

/** Calcule la place de chaque carte visible. */
function layout(s) {
  const m = new Map(), span = Z.mw + 7, rx = (i) => SW / 2 + (i - 1.5) * span;
  s.rM.forEach((c, i) => c !== null && m.set(c, { x: 10 + 44 + i * 94, y: Z.myth.y + Z.myth.h / 2, s: 1, z: 20 + i, zone: 'rM' }));
  s.rE.forEach((c, i) => c !== null && m.set(c, { x: rx(i), y: Z.elem.y + Z.elem.h / 2, s: Z.ms, z: 20 + i, zone: 'rE' }));
  s.rS.forEach((c, i) => c !== null && m.set(c, { x: rx(i), y: Z.slv.y + Z.slv.h / 2, s: Z.ms, z: 20 + i, zone: 'rS' }));
  [0, 1].forEach((p) => {
    const b = s.p[p].board, sc = (p ? Z.opp.h : Z.me.h) / (BASE * RATIO), w = BASE * sc, z = p ? Z.opp : Z.me, avail = 372 - w;
    const gap = b.length > 1 ? Math.min(w + 4, avail / (b.length - 1)) : 0, x0 = (SW - gap * (b.length - 1)) / 2;
    b.forEach((e, i) => m.set(e.c, { x: x0 + gap * i, y: z.y + z.h / 2, s: sc, z: 20 + i, zone: p ? 'bO' : 'bM', e, p }));
  });
  const hand = s.p[0].hand.slice().sort((a, b) => order(a) - order(b)), n = hand.length;
  const gap = n > 1 ? Math.min(46, 312 / (n - 1)) : 0, x0 = (SW - gap * (n - 1)) / 2;
  hand.forEach((c, i) => { const k = i - (n - 1) / 2; m.set(c, { x: x0 + gap * i, y: Z.hand.y + 54 + k * k * 0.9, r: k * Math.min(3.2, 20 / n), s: 0.75, z: 60 + i, zone: 'h' }); });
  const oh = s.p[1].hand, og = Math.min(10, 78 / Math.max(1, oh.length - 1));
  oh.forEach((c, i) => m.set(c, { x: 258 + (i - (oh.length - 1) / 2) * og, y: 22, r: (i - (oh.length - 1) / 2) * 3, s: 0.24, z: 30 + i, zone: 'hO', hide: true }));
  return m;
}
const tf = (p) => `translate3d(${p.x * stage.u}px,${p.y * stage.u}px,0) rotate(${p.r || 0}deg) scale(${p.s})`;

/** Affiche l'état s ; les cartes glissent depuis leur position précédente. */
export function render(s, { d = 380, stagger = 45 } = {}) {
  const m = layout(s), dur = T(d);
  let k = 0;
  for (const [c, p] of m) {
    let n = cards.get(c);
    const fresh = !n;
    if (fresh) {
      n = make(c); cards.set(c, n); root.append(n);
      const from = prev ? pileOf(c, prev.xM.includes(c) || prev.xE.includes(c)) : pileOf(c);
      n.style.transition = 'none'; n.style.transform = tf(from);
      n.classList.toggle('down', !(prev && prev.xM.includes(c)));
      void n.offsetWidth;
    }
    const old = last.get(c), moved = fresh || !old || old.zone !== p.zone;
    const dl = moved && d ? Math.min(k++, 8) * T(stagger) : 0;
    n.style.transition = d ? `transform ${dur}ms cubic-bezier(.22,.85,.25,1) ${dl}ms` : 'none';
    n.style.setProperty('--d', `${dur * 0.8}ms`); n.style.setProperty('--dl', `${dl}ms`);
    n.style.transform = tf(p); n.style.zIndex = p.z;
    if (moved && d) n.animate([{ zIndex: 90 }, { zIndex: 90 }], { duration: dur + dl });
    n.classList.toggle('down', !!p.hide);
    n.dataset.zone = p.zone;
    decorate(n, c, p, s);
  }
  for (const [c, n] of cards) {
    if (m.has(c)) continue;
    cards.delete(c);
    if (n.classList.contains('gone')) { n.remove(); continue; }
    const to = pileOf(c, true);
    n.style.transition = `transform ${dur}ms cubic-bezier(.4,0,.6,1),opacity ${dur * 0.3}ms linear ${dur * 0.75}ms`; n.style.transform = tf(to); n.style.opacity = 0; n.style.zIndex = 80;
    n.classList.remove('down', 'can', 'pick');
    setTimeout(() => n.remove(), dur + 60);
  }
  last = new Map([...last, ...m]); for (const c of last.keys()) if (!m.has(c)) last.get(c).zone = '';
  // pioches, défausses et compte à rebours de la fin des temps
  for (const [k, n] of [['dE', s.dE.length], ['dS', s.dS.length], ['xE', s.xE.length]]) bits[k].style.setProperty('--n', Math.min(5, Math.ceil(n / 12)));
  bits.dM.querySelector('b').textContent = s.dM.length; bits.dE.querySelector('b').textContent = s.dE.length; bits.dS.querySelector('b').textContent = s.dS.length;
  const top = (a) => (a.length ? `<img src="${img(a[a.length - 1])}" alt=""><b>${a.length}</b>` : '<em></em>');
  bits.xM.innerHTML = top(s.xM); bits.xE.innerHTML = top(s.xE);
  const total = s.dM0 || (s.dM0 = estimate(s)), done = 1 - s.dM.length / total;
  bits.doom.querySelector('i').style.width = `${Math.max(0, Math.min(1, done)) * 100}%`;
  bits.doom.classList.toggle('blood', s.moon);
  prev = s;
  return wait(d + Math.min(k, 8) * stagger);
}
const SIZES = { courte: 0.4, normale: 0.65, complete: 1 };
const estimate = (s) => s.opt.tuto || Math.round(95 * (SIZES[s.opt.len] ?? 1)) - 4 + 2;

function decorate(n, c, p, s) {
  const d = CARD[c], board = p.zone === 'bM' || p.zone === 'bO';
  const slv = board && p.e.s !== null ? p.e.s : null;
  if ((n._s ?? null) !== slv) {
    n._s = slv; n.querySelector('.slv')?.remove();
    if (slv !== null) n.querySelector('.front').insertAdjacentHTML('beforeend', `<div class="slv"><img src="${img(slv)}" alt=""></div>`);
  }
  let tag = '';
  if (board) {
    if (d.fam === 'domaine') {
      const x = score(s, p.p).dom.find((q) => q.c === c);
      tag = `<span class="tag ${x.pts ? 'ok' : ''}">${x.mine}-${x.theirs}</span>`;
    }
    if (s.p[p.p].board.some((b) => b.g === c)) tag += '<span class="shield"></span>';
  }
  if (n._t !== tag) { n._t = tag; n.querySelectorAll('.tag,.shield').forEach((x) => x.remove()); if (tag) n.insertAdjacentHTML('beforeend', tag); }
}

/** Met en évidence ce que le joueur peut faire. */
export function highlight(s, active) {
  const me = s.p[0], pend = s.pend;
  for (const [c, n] of cards) {
    const z = n.dataset.zone, d = CARD[c];
    let can = false, pick = false;
    if (active && !pend) {
      if (z === 'rM') can = d.any ? [0, 1, 2, 3, 4].some((e) => payment(me, d, e)) : !!payment(me, d);
      if (z === 'rE') can = true;
      if (z === 'rS') can = me.coins >= d.price && sleevable(me).length > 0;
      if (z === 'h') can = d.el === 5 && sleevable(me).length > 0;
    } else if (active && active.has?.(c)) pick = true;
    n.classList.toggle('can', can); n.classList.toggle('pick', pick);
    n.classList.toggle('dimmed', !!(active && active.has && !pick && (z === 'rM' || z === 'rE' || z === 'rS')));
  }
  auras();
}
/** Flammèches autour des cartes jouables (toutes, sauf celle que l'on tient). */
export function auras(except = null) {
  const list = [], u = stage.u;
  for (const [c, n] of cards) {
    const can = n.classList.contains('can'), pick = n.classList.contains('pick'), p = last.get(c);
    if (c === except || !p || !(can || pick)) continue;
    const q = toScreen(p), k = BASE * p.s * u, E = p.zone === 'rE';
    list.push({ x: q.x, y: q.y, w: k, h: k * RATIO, r: (p.r || 0) * Math.PI / 180, z: (pick ? 9 : E ? 4.5 : p.zone === 'rS' ? 7 : 10) * u, pal: pick ? PAL.verre : E ? PAL.air : p.zone === 'rS' ? PAL.zeus : PAL.or });
  }
  setAuras(list);
}
/** Fait voler la carte en éclats. */
export function shatter(c) {
  const n = cards.get(c); if (!n) return;
  const r = n.getBoundingClientRect(), box = el('shards');
  box.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  const X = [0, 33, 68, 100], Y = [0, 22, 50, 76, 100], J = (v) => (v <= 0 || v >= 100 ? v : v + (Math.random() - 0.5) * 16);
  const P = Y.map((y) => X.map((x) => [J(x), J(y)]));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const a = P[i][j], b = P[i][j + 1], e = P[i + 1][j + 1], f = P[i + 1][j];
    for (const tri of [[a, b, e], [a, e, f]]) {
      const q = el(); q.style.cssText = `background-image:url(${img(c)});clip-path:polygon(${tri.map(([x, y]) => `${x}% ${y}%`).join(',')})`;
      const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3 - 50, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3 - 50;
      q.animate([{ transform: 'none', opacity: 1, filter: 'brightness(2.4)' }, { transform: `translate(${cx * 1.5}px,${cy * 1.1 + 60}px) rotate(${(Math.random() - 0.5) * 240}deg) scale(.5)`, opacity: 0, filter: 'brightness(.5)' }], { duration: T(700), easing: 'cubic-bezier(.2,.7,.5,1)', fill: 'forwards' });
      box.append(q);
    }
  }
  document.body.append(box); setTimeout(() => box.remove(), T(720));
  n.classList.add('gone'); n.style.opacity = 0;
}
export const ghost = (c, on) => cards.get(c)?.classList.toggle('ghost', on);
