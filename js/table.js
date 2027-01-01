// Plateau : chaque carte visible est un élément unique, positionné en unités « u » (scène de 390 u de large).
// Selon sa zone, une carte montre un visage différent : bandeau (rivière), jeton (royaumes), médaillon, sleeve, main ou carte entière.
import { CARD, isElem, typeOf } from './cards.js';
import { score, sleevable, payment, owns } from './engine.js';
import { PAL, setAuras, setRate } from './fx.js';
import { CROP } from './crops.js';
import { costHtml, medal } from './ui.js';

export const SW = 390, RATIO = 1040 / 674, TOK = 1.1;
const TW = 187, EW = 81, HW = 76; // largeurs : bandeau, tuiles du marché, carte en main
export const img = (c, size = 'sm') => `assets/cards/${size}/${CARD[c].img}.webp`;
const CUTS = ['dieu', 'titan', 'heros', 'creature'];
/** Personnage détouré de la carte (ou son décor vide), s'il existe. */
export const hasCut = (c) => CUTS.includes(CARD[c].fam) && CARD[c].id !== 'heros-phoenix';
export const cut = (id, bg = '') => `assets/cut/${id}${bg}.webp`;
const BACK = { M: 'verso-mythologie', E: 'verso-elements', S: 'verso-sleeves' };
export const el = (cls, html = '', tag = 'div') => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };

export const stage = { u: 1, H: 700, x: 0, y: 0 };
export let Z = {}; // zones
let root, cards = new Map(), last = new Map(), prev = null, bits = {}, focus = null;
let pace = 1;
export const speed = { get k() { return pace; }, set k(v) { pace = v; setRate(Math.min(2.2, 1 / v)); } };
export const T = (ms) => ms * speed.k;
export const wait = (ms) => new Promise((r) => setTimeout(r, T(ms)));

export function mount(node) {
  root = node; cards = new Map(); last = new Map(); prev = null; focus = null;
  root.innerHTML = '';
  const under = document.querySelector('#under'); under.innerHTML = '';
  const s = (k, cls) => { bits[k] = el(cls); (k[1] === '-' ? under : root).append(bits[k]); };
  ['opp', 'myth', 'market', 'me'].forEach((k) => s(`z-${k}`, `zone z-${k}`));
  ['dM', 'dE', 'dS', 'xM'].forEach((k) => s(k, `pile p-${k}`));
  for (const k of ['dM', 'dE', 'dS']) bits[k].innerHTML = `<img src="assets/cards/sm/${BACK[k[1]]}.webp" alt=""><b></b>`;
  s('doom', 'doom'); bits.doom.innerHTML = '<div class="bar"><i></i></div><span class="mk lune"></span><span class="mk kere"></span>';
  s('veil', 'veil0');
}

export function resize() {
  const vw = innerWidth, cs = getComputedStyle(document.documentElement);
  const st = parseFloat(cs.getPropertyValue('--sat')) || 0, sb = parseFloat(cs.getPropertyValue('--sab')) || 0;
  const vh = innerHeight - st - Math.max(0, sb - 12);
  const u = Math.min(vw / SW, vh / 700);
  stage.u = u; stage.H = Math.min(vh / u, 880); stage.x = (vw - SW * u) / 2; stage.y = st + (vh - stage.H * u) / 2;
  document.documentElement.style.setProperty('--u', `${u}px`);
  root.parentElement.style.cssText = `width:${SW * u}px;height:${stage.H * u}px;left:${stage.x}px;top:${stage.y}px`;
  document.querySelector('#auras').style.cssText = `left:${-stage.x}px;top:${-stage.y}px;width:${innerWidth}px;height:${innerHeight}px`;
  // l'espace en trop agrandit d'abord les cartes, puis les intervalles
  const S = stage.H - 700, more = (k) => S * k, oh = 50 + more(0.07), th = 121 + more(0.21), eh = 62 + more(0.07), sh = 54 + more(0.07), mh = 64 + more(0.1), peek = 64 + more(0.09);
  const g = (700 - 46 - 50 - 20 - 121 * 2 - 6 - 62 - 5 - 54 - 64 - 40 - 64 + more(1 - 0.07 - 0.42 - 0.14 - 0.1 - 0.09)) / 6;
  let y = 46 + g * 0.6;
  Z = { opp: { y, h: oh } }; y += oh + g;
  Z.strip = { y }; y += 20;
  Z.myth = { y, h: th, H: th * 2 + 6 }; y += th * 2 + 6 + g * 1.3;
  Z.elem = { y, h: eh }; y += eh + 5;
  Z.slv = { y, h: sh }; y += sh + g * 1.3;
  Z.me = { y, h: mh }; y += mh + g * 0.6;
  Z.bar = { y };
  Z.hand = { y: stage.H - peek, h: HW * RATIO, peek };
  const box = (k, x, yy, w, h) => { bits[k].style.cssText = `left:calc(${x}*var(--u));top:calc(${yy}*var(--u));width:calc(${w}*var(--u));height:calc(${h}*var(--u))`; };
  box('z-opp', 4, Z.opp.y - 3, 382, oh + 6);
  box('z-myth', 2, Z.strip.y - 4, 386, 20 + Z.myth.H + 8);
  box('z-market', 2, Z.elem.y - 4, 386, eh + sh + 13);
  box('z-me', 4, Z.me.y - 3, 382, mh + 6);
  box('dM', 8, Z.strip.y - 2, 48, 20); box('xM', 334, Z.strip.y - 2, 48, 20);
  box('dE', 8, Z.elem.y, 33, eh); box('dS', 8, Z.slv.y, 33, sh);
  box('doom', 66, Z.strip.y + 1, 254, 12);
  document.documentElement.style.setProperty('--bar-y', `${Z.bar.y * u}px`);
  document.documentElement.style.setProperty('--art', `${(th - 42).toFixed(1)}`);
  if (prev) render(prev, { d: 0 });
}
/** Coordonnées écran du centre d'une position de scène. */
export const toScreen = (p) => ({ x: stage.x + p.x * stage.u, y: stage.y + p.y * stage.u });
export const pos = (c) => last.get(c);
export const screenOf = (c) => { const p = last.get(c); return p ? toScreen(p) : { x: innerWidth / 2, y: innerHeight / 2 }; };
/** Largeur à l'écran de la carte c, à défaut celle d'un jeton. */
export const widthOf = (c) => (last.get(c)?.w || Z.me.h / TOK) * stage.u;
export const node = (c) => cards.get(c);
export const pileOf = (c, discard) => {
  const t = typeOf(c);
  if (t === 'M') return { x: discard ? 350 : 20, y: Z.strip.y + 8, w: 16, h: 24 };
  const z = t === 'E' ? Z.elem : Z.slv;
  return { x: discard ? SW + 40 : 24, y: z.y + z.h / 2, w: 33, h: 50 };
};
export const handPos = (p) => toScreen(p ? { x: 262, y: 22 } : { x: SW / 2, y: Z.hand.y + 30 });
export const coinPos = (p) => { const r = document.querySelector(p ? '#opp-coins' : '#me-coins').getBoundingClientRect(); return { x: r.left + 12, y: r.top + r.height / 2 }; };

/** Fond recadré sur une fenêtre de la carte (x, y, largeur w en pixels de carte), pour un élément de W unités de large. */
const win = (c, x, y, w, W) => { const k = W / w; return `background-image:url(${img(c, 'lg')}),url(${img(c)});background-size:calc(${(674 * k).toFixed(2)}*var(--u)) auto;background-position:calc(${(-x * k).toFixed(2)}*var(--u)) calc(${(-y * k).toFixed(2)}*var(--u))`; };
/** Même chose en pourcentages, pour un jeton dont seules les proportions sont fixes. */
const pct = (c, x, y, w, h) => `background-image:url(${img(c)});background-size:${(67400 / w).toFixed(1)}% auto;background-position:${(x / (674 - w) * 100).toFixed(1)}% ${(y / (1040 - h) * 100).toFixed(1)}%`;

function make(c) {
  const d = CARD[c], t = typeOf(c), n = el(`card t${t} f-${d.fam}${d.god ? ' divine' : ''}`), k = CROP[d.img];
  n.dataset.c = c;
  let faces = '';
  if (t === 'M') {
    faces = `<div class="vue vT"><div class="art" style="${win(c, 110, k[0], 440, TW)}"></div><div class="band" style="${win(c, 85, k[3], 500, TW)}"></div><span class="nm" style="--len:${d.name.length}">${d.name}</span><span class="cost"></span><span class="val">${d.val || d.endVal || (d.id.startsWith('legende-') ? 'X' : 0)}</span></div>
      <div class="vue vK" style="${pct(c, k[1] - 150, k[2], 300, 330)}"></div>`;
    if (d.fam === 'poison') faces += `<div class="vue vH" style="${win(c, 120, 60, 440, HW)}"></div>`;
  } else if (t === 'E') faces = `<div class="vue vE" style="${win(c, 0, 0, 330, EW)};background-position:center"></div><div class="vue vH" style="${win(c, 127, 285, 420, HW)}"></div>`;
  else faces = `<div class="vue vS" style="${d.god ? win(c, 62, 728, 190, EW) : ''}"><span class="two">${medal(d.el)}${medal(d.el)}</span><span class="price">${d.price}</span></div>`;
  n.innerHTML = `<div class="in"><div class="front">${faces}<img class="all" src="${img(c)}" alt="${d.name}" draggable="false"></div><div class="back"><img src="assets/cards/sm/${BACK[t]}.webp" alt="" draggable="false"></div></div>`;
  return n;
}
const order = (c) => (isElem(c) ? CARD[c].el * 1000 + c : 9000 + CARD[c].el);

/** Range n cartes au centre, aussi grandes que possible ; un royaume nombreux montre des jetons plutôt que de petites cartes entières. */
function grid(n, foot, crop) {
  const top = 84, H = stage.H - top - foot;
  const fit = (q) => { let b = { w: 0 }; for (let k = 1; k <= 8; k++) { const r = Math.ceil(n / k), w = Math.min(158, (374 - (k - 1) * 8) / k, (H - (r - 1) * 8) / r / q); if (w > b.w) b = { w, k, r, h: w * q }; } return b; };
  let b = fit(RATIO), face = 'all';
  if (crop && b.w < 88) { b = fit(TOK); face = 'tok'; }
  const { w, k, r, h } = b, y0 = top + (H - r * h - (r - 1) * 8) / 2;
  return (i) => { const row = Math.floor(i / k), m = row === r - 1 ? n - row * k : k; return { x: SW / 2 + (i % k - (m - 1) / 2) * (w + 8), y: y0 + h / 2 + row * (h + 8), w, h, r: 0, face }; };
}
/** Calcule la place de chaque carte visible. */
function layout(s) {
  const m = new Map();
  s.rM.forEach((c, i) => c !== null && m.set(c, { x: 5 + TW / 2 + (i % 2) * (TW + 6), y: Z.myth.y + Z.myth.h / 2 + (i >> 1) * (Z.myth.h + 6), w: TW, h: Z.myth.h, z: 20 + i, zone: 'rM', face: 'tile' }));
  const rx = (i) => 48 + EW / 2 + i * (EW + 4.5);
  s.rE.forEach((c, i) => c !== null && m.set(c, { x: rx(i), y: Z.elem.y + Z.elem.h / 2, w: EW, h: Z.elem.h, z: 20 + i, zone: 'rE', face: 'elt' }));
  s.rS.forEach((c, i) => c !== null && m.set(c, { x: rx(i), y: Z.slv.y + Z.slv.h / 2, w: EW, h: Z.slv.h, z: 20 + i, zone: 'rS', face: 'slt' }));
  [0, 1].forEach((p) => {
    const b = s.p[p].board, z = p ? Z.opp : Z.me, w = z.h / TOK, gap = b.length > 1 ? Math.min(w + 5, (372 - w) / (b.length - 1)) : 0, x0 = (SW - gap * (b.length - 1)) / 2;
    b.forEach((e, i) => m.set(e.c, { x: x0 + gap * i, y: z.y + z.h / 2, w, h: z.h, z: 20 + i, zone: p ? 'bO' : 'bM', face: 'tok', e, p, vis: gap && gap < w && i < b.length - 1 ? gap : 0 }));
  });
  // la main dépasse du bord : les cartes identiques s'empilent, un chiffre les compte
  const hand = s.p[0].hand.slice().sort((a, b) => order(a) - order(b)), groups = [];
  hand.forEach((c) => { const g = groups[groups.length - 1]; if (g && CARD[g[0]].id === CARD[c].id) g.push(c); else groups.push([c]); });
  const ng = groups.length, extra = hand.length - ng, room = SW - 16 - HW;
  const fan = extra ? Math.min(13, room / (extra + (ng - 1) * 3)) : 0, step = ng > 1 ? Math.min(HW + 6, (room - extra * fan) / (ng - 1)) : 0;
  let x = (SW - step * (ng - 1) - extra * fan) / 2, i = 0;
  for (const g of groups) { g.forEach((c, k) => { m.set(c, { x: x + k * fan, y: Z.hand.y + Z.hand.h / 2 - (k === g.length - 1 ? 0 : -3), w: HW, h: Z.hand.h, z: 60 + i++, zone: 'h', face: 'hand', n: k === g.length - 1 && g.length > 1 ? g.length : 0 }); }); x += step + (g.length - 1) * fan; }
  const oh = s.p[1].hand, og = Math.min(10, 74 / Math.max(1, oh.length - 1));
  oh.forEach((c, k) => m.set(c, { x: 262 + (k - (oh.length - 1) / 2) * og, y: 22, r: (k - (oh.length - 1) / 2) * 3, w: 22, h: 34, z: 30 + k, zone: 'hO', hide: true, face: 'all' }));
  if (focus) {
    const l = focus === 'h' ? hand : s.p[focus === 'bO' ? 1 : 0].board.map((b) => b.c), at = grid(l.length, focus === 'h' ? 104 : 176, focus !== 'h');
    l.forEach((c, k) => { const p = m.get(c); Object.assign(p, at(k), { z: 400 + k, n: 0, vis: 0 }); });
  }
  return m;
}
const tf = (p) => `translate3d(${(p.x - p.w / 2) * stage.u}px,${(p.y - p.h / 2) * stage.u}px,0) rotate(${p.r || 0}deg)`;
const size = (n, p) => { n.style.width = `${p.w * stage.u}px`; n.style.height = `${p.h * stage.u}px`; };

/** Amène une zone au centre, en cartes entières ('h', 'bM', 'bO'), ou la replie (null). */
export function setFocus(z) {
  if (focus === z) return Promise.resolve();
  focus = z; root.parentElement.classList.toggle('focused', !!z);
  return prev ? render(prev, { d: 300, stagger: 0 }) : Promise.resolve();
}
export const focused = () => focus;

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
      n.style.transition = 'none'; n.style.transform = tf(from); size(n, from);
      n.classList.toggle('down', !(prev && prev.xM.includes(c)));
      void n.offsetWidth;
    }
    const old = last.get(c), moved = fresh || !old || old.zone !== p.zone;
    const dl = moved && d ? Math.min(k++, 8) * T(stagger) : 0, ease = `${dur}ms cubic-bezier(.22,.85,.25,1) ${dl}ms`;
    n.style.transition = d ? `transform ${ease},width ${ease},height ${ease}` : 'none';
    n.style.setProperty('--d', `${dur * 0.8}ms`); n.style.setProperty('--dl', `${dl}ms`);
    n.style.transform = tf(p); size(n, p); n.style.zIndex = p.z; n.style.opacity = '';
    if (moved && d) n.animate([{ zIndex: 90 }, { zIndex: 90 }], { duration: dur + dl });
    n.classList.toggle('down', !!p.hide);
    n.dataset.zone = p.zone; n.dataset.face = p.face;
    decorate(n, c, p, s);
  }
  for (const [c, n] of cards) {
    if (m.has(c)) continue;
    cards.delete(c);
    if (n.classList.contains('gone')) { n.remove(); continue; }
    const to = pileOf(c, true), ease = `${dur}ms cubic-bezier(.4,0,.6,1)`;
    n.style.transition = `transform ${ease},width ${ease},height ${ease},opacity ${dur * 0.3}ms linear ${dur * 0.75}ms`; n.style.transform = tf(to); size(n, to); n.style.opacity = 0; n.style.zIndex = 80;
    n.classList.remove('down', 'can', 'pick');
    setTimeout(() => n.remove(), dur + 60);
  }
  last = new Map([...last, ...m]); for (const c of last.keys()) if (!m.has(c)) last.get(c).zone = '';
  // pioches, défausse et compte à rebours de la fin des temps
  for (const [b, n] of [['dE', s.dE.length], ['dS', s.dS.length]]) bits[b].style.setProperty('--n', Math.min(5, Math.ceil(n / 12)));
  for (const b of ['dM', 'dE', 'dS']) bits[b].querySelector('b').textContent = s[b].length;
  bits.xM.innerHTML = s.xM.length ? `<img src="${img(s.xM[s.xM.length - 1])}" alt=""><b>${s.xM.length}</b>` : '<em></em>';
  const total = s.dM0 || (s.dM0 = estimate(s)), done = 1 - s.dM.length / total;
  bits.doom.querySelector('i').style.width = `${Math.max(0, Math.min(1, done)) * 100}%`;
  bits.doom.classList.toggle('blood', s.moon);
  prev = s;
  return wait(d + Math.min(k, 8) * stagger);
}
const SIZES = { courte: 0.4, normale: 0.65, complete: 1 };
const estimate = (s) => s.opt.tuto || Math.round(95 * (SIZES[s.opt.len] ?? 1)) - 4 + 2;

function decorate(n, c, p, s) {
  const d = CARD[c], board = p.zone === 'bM' || p.zone === 'bO', front = n.querySelector('.front');
  const slv = board && p.e.s !== null ? p.e.s : null;
  if ((n._s ?? null) !== slv) {
    n._s = slv; n.querySelector('.slv')?.remove();
    if (slv !== null) front.insertAdjacentHTML('beforeend', `<div class="slv"><img src="${img(slv)}" alt="">${medal(CARD[slv].el)}</div>`);
  }
  if (p.zone === 'rM') { // le coût dit ce que l'on a déjà
    const h = costHtml(d, s.p[0]), q = n.querySelector('.cost');
    if (n._k !== h) { n._k = h; q.innerHTML = h; q.classList.toggle('wide', !!d.any); }
  }
  if (p.zone === 'rS' && d.god) n.classList.toggle('mine', owns(s.p[0], d.god));
  let tag = '';
  if (board) {
    n.style.setProperty('--vis', p.vis ? `calc(${p.vis}*var(--u))` : '100%');
    if (d.fam === 'domaine') {
      const x = score(s, p.p).dom.find((q) => q.c === c);
      tag = `<span class="tag ${x.pts ? 'ok' : ''}">${x.mine}-${x.theirs}</span>`;
    }
    if (s.p[p.p].board.some((b) => b.g === c)) tag += '<span class="shield"></span>';
  }
  if (p.n) tag += `<span class="many">${p.n}</span>`;
  if (n._t !== tag) { n._t = tag; n.querySelectorAll('.tag,.shield,.many').forEach((x) => x.remove()); if (tag) n.insertAdjacentHTML('beforeend', tag); }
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
      if (z === 'h') can = isElem(c) && d.el === 5 && sleevable(me).length > 0;
    } else if (active && active.has?.(c)) pick = true;
    n.classList.toggle('can', can); n.classList.toggle('pick', pick);
    n.classList.toggle('dimmed', !!(active && active.has && !pick && (z === 'rM' || z === 'rE' || z === 'rS')));
  }
  auras();
}
/** Flammèches autour des cartes jouables (toutes, sauf celle que l'on tient). */
export function auras(except = null) {
  const list = [], u = stage.u;
  if (!focus) for (const [c, n] of cards) {
    const can = n.classList.contains('can'), pick = n.classList.contains('pick'), p = last.get(c);
    if (c === except || !p || !(can || pick)) continue;
    const q = toScreen(p), E = p.zone === 'rE';
    list.push({ x: q.x, y: q.y, w: p.w * u, h: p.h * u, r: (p.r || 0) * Math.PI / 180, z: (pick ? 9 : E ? 4.5 : p.zone === 'rS' ? 6 : 10) * u, pal: pick ? PAL.verre : E ? PAL.air : p.zone === 'rS' ? PAL.zeus : PAL.or });
  }
  setAuras(list);
}
/** Cadre d'une carte entière centrée sur sa place actuelle, pour la détruire en beauté. */
export function fullRect(c) {
  const r = cards.get(c).getBoundingClientRect(), w = Math.max(r.width * 1.25, 74 * stage.u), h = w * RATIO;
  return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h, x: r.left + (r.width - w) / 2, y: r.top + (r.height - h) / 2 };
}
/** Fait voler la carte en éclats. */
export function shatter(c) {
  const n = cards.get(c); if (!n) return;
  const r = fullRect(c), box = el('shards');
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
