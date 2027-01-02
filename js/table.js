// Plateau : chaque carte visible est un élément unique, positionné en unités « u » (scène de 390 u de large).
// Selon sa zone, une carte montre un visage différent : bandeau (rivière), jeton (royaumes), médaillon, sleeve, main ou carte entière.
import { CARD, SLEEVE, isElem, typeOf } from './cards.js';
import { score, sleevable, payment, owns, canBonus, STALE } from './engine.js';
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

export const stage = { u: 1, W: SW, H: 700, x: 0, y: 0, land: false };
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
  s('stale', 'stale');
}

/** Le format large : table paysage, sinon portrait. */
export const isLand = () => innerWidth > innerHeight * 1.18;
export function resize() {
  const cs = getComputedStyle(document.documentElement), env = (k) => parseFloat(cs.getPropertyValue(k)) || 0;
  const land = stage.land = isLand(), st = env('--sat'), sb = Math.max(0, env('--sab') - 12), sl = land ? env('--sal') : 0, sr = land ? env('--sar') : 0;
  const vw = innerWidth - sl - sr, vh = innerHeight - st - sb, one = land && vh < 500; // one : téléphone couché, rivières côte à côte
  const u = land ? (one ? Math.min(vh / 390, vw / 680) : Math.min(vh / 500, vw / 680)) : Math.min(vw / SW, vh / 700);
  stage.u = u; stage.W = land ? Math.min(vw / u, one ? 960 : 900) : SW; stage.H = Math.min(vh / u, land ? (one ? 460 : 560) : 880);
  stage.x = sl + (vw - stage.W * u) / 2; stage.y = st + (vh - stage.H * u) / 2;
  document.documentElement.style.setProperty('--u', `${u}px`);
  root.parentElement.style.cssText = `width:${stage.W * u}px;height:${stage.H * u}px;left:${stage.x}px;top:${stage.y}px`;
  document.querySelector('#auras').style.cssText = `left:${-stage.x}px;top:${-stage.y}px;width:${innerWidth}px;height:${innerHeight}px`;
  if (land) { if (one) couche(); else large(); } else debout();
  const box = (k, x, yy, w, h) => { bits[k].style.cssText = `left:calc(${x}*var(--u));top:calc(${yy}*var(--u));width:calc(${w}*var(--u));height:calc(${h}*var(--u))`; };
  { const [x, y, w, h] = Z.box['z-myth']; Z.box.stale = [x + w / 2 - 95, y + h - 9, 190, 17]; }
  for (const [k, b] of Object.entries(Z.box)) box(k, ...b);
  document.documentElement.style.setProperty('--bar-y', `${Z.bar.y * u}px`);
  document.documentElement.style.setProperty('--bar-w', `${(Z.bar.w || stage.W - 12) * u}px`);
  if (prev) { render(prev, { d: 0 }); auras(); } // les liserés suivent les cartes quand l'écran tourne
}
/** Portrait : l'espace en trop agrandit d'abord les cartes, puis les intervalles. */
function debout() {
  const S = stage.H - 700, more = (k) => S * k, oh = 50 + more(0.07), th = 121 + more(0.21), eh = 62 + more(0.07), sh = 54 + more(0.07), mh = 64 + more(0.1), peek = 64 + more(0.09);
  const g = (700 - 46 - 50 - 20 - 121 * 2 - 6 - 62 - 5 - 54 - 64 - 40 - 64 + more(1 - 0.07 - 0.42 - 0.14 - 0.1 - 0.09)) / 6;
  Z = { opp: { x0: 9, x1: 381 }, me: { x0: 9, x1: 381 }, tok: false };
  let y = 46 + g * 0.6;
  Object.assign(Z.opp, { y, h: oh }); y += oh + g;
  const ys = y; y += 20;
  const ym = y; y += th * 2 + 6 + g * 1.3;
  const ye = y; y += eh + 5;
  const yv = y; y += sh + g * 1.3;
  Object.assign(Z.me, { y, h: mh }); y += mh + g * 0.6;
  Z.bar = { y };
  Z.hand = { x0: 0, x1: SW, y: stage.H - peek, h: HW * RATIO };
  const rx = (i) => 48 + EW / 2 + i * (EW + 4.5);
  Z.cell = {
    rM: (i) => ({ x: 5 + TW / 2 + (i % 2) * (TW + 6), y: ym + th / 2 + (i >> 1) * (th + 6), w: TW, h: th, face: 'tile' }),
    rE: (i) => ({ x: rx(i), y: ye + eh / 2, w: EW, h: eh, face: 'elt' }),
    rS: (i) => ({ x: rx(i), y: yv + sh / 2, w: EW, h: sh, face: 'slt' }),
  };
  Z.mid = { M: { x: SW / 2, y: ym + th + 3 }, E: { x: SW / 2, y: ye + eh / 2 } };
  Z.pile = { M: [{ x: 20, y: ys + 8, w: 16, h: 24 }, { x: 350, y: ys + 8, w: 16, h: 24 }], E: [{ x: 24, y: ye + eh / 2, w: 33, h: 50 }, { x: SW + 40, y: ye + eh / 2, w: 33, h: 50 }], S: [{ x: 24, y: yv + sh / 2, w: 33, h: 50 }, { x: SW + 40, y: yv + sh / 2, w: 33, h: 50 }] };
  Z.opph = { x: 262, y: 22 };
  Z.box = {
    'z-opp': [4, Z.opp.y - 3, 382, oh + 6], 'z-myth': [2, ys - 4, 386, 20 + th * 2 + 14], 'z-market': [2, ye - 4, 386, eh + sh + 13], 'z-me': [4, Z.me.y - 3, 382, mh + 6],
    dM: [8, ys - 2, 48, 20], xM: [334, ys - 2, 48, 20], dE: [8, ye, 33, eh], dS: [8, yv, 33, sh], doom: [66, ys + 1, 254, 12],
  };
  document.documentElement.style.setProperty('--art', `${(th - 42).toFixed(1)}`);
}
/** Ce que les deux tables paysage ont en commun : royaumes, barre du bas et main en jetons. */
function rows(oh, mh, hd) {
  const W = stage.W, H = stage.H, yh = H - hd - 5, bw = Math.min(330, W * 0.42);
  Z = { opp: { x0: 212, x1: W - 166, y: 5, h: oh }, me: { x0: 12, x1: W - 12, y: yh - mh - 8, h: mh }, tok: true };
  Z.bar = { y: yh + hd / 2 - 20, w: bw };
  Z.hand = { x0: bw + 12, x1: W - 8, y: yh, h: hd };
  Z.opph = { x: W - 117, y: 24 };
  Z.box = { 'z-opp': [206, 1, W - 366, oh + 8], 'z-me': [4, Z.me.y - 4, W - 8, mh + 8] };
}
/** Téléphone couché : cartes entières à gauche, éléments et sleeves en colonne à droite. */
function couche() {
  const W = stage.W, H = stage.H, side = 214, hd = 44;
  // la largeur borne les cartes ; la hauteur restante va aux royaumes
  const room = H - 46 - 52 - hd - 36, th = Math.min(room, (W - side - 40) / 4 * RATIO), left = room - th, oh = 46 + Math.min(14, left * 0.3), mh = 52 + Math.min(22, left * 0.5);
  rows(oh, mh, hd);
  const y0 = oh + 14, y1 = Z.me.y - 9, w = th / RATIO, xs = W - side - 4, gap = Math.min(14, (xs - 10 - w * 4) / 5), x0 = (xs - w * 4 - gap * 3) / 2, yc = (y0 + y1) / 2;
  const d = 48, sy = y0 + 24 + d + 6, sh = Math.min(82, (y1 - sy - 5) / 2), sw = (side - 12 - 5) / 2;
  Z.cell = {
    rM: (i) => ({ x: x0 + w / 2 + i * (w + gap), y: yc, w, h: th, face: 'all' }),
    rE: (i) => ({ x: xs + 6 + d / 2 + i * ((side - 12 - d) / 3), y: y0 + 24 + d / 2, w: d, h: d, face: 'med' }),
    rS: (i) => ({ x: xs + 6 + sw / 2 + (i % 2) * (sw + 5), y: sy + sh / 2 + (i >> 1) * (sh + 5), w: sw, h: sh, face: 'slt' }),
  };
  Z.mid = { M: { x: xs / 2, y: yc }, E: { x: xs + side / 2, y: y0 + 24 + d / 2 } };
  const ys = y0 + 2, deck = (x, y) => ({ x, y, w: 16, h: 24 });
  Z.pile = { M: [deck(xs + 12, ys + 8), deck(xs + 178, ys + 8)], E: [deck(W + 30, y0 + 48), deck(W + 30, y0 + 48)], S: [deck(W + 30, sy + sh), deck(W + 30, sy + sh)] };
  Object.assign(Z.box, {
    'z-myth': [4, y0 - 4, xs - 6, y1 - y0 + 8], 'z-market': [xs, y0 - 4, side, y1 - y0 + 8],
    dM: [xs + 6, ys - 2, 48, 20], xM: [W - 54, ys - 2, 48, 20], dE: [W + 20, y0, 20, 30], dS: [W + 20, sy, 20, 30], doom: [xs + 62, ys + 1, side - 138, 12],
  });
}
/** Tablette et ordinateur : cartes entières sur toute la largeur, marché sur une ligne dessous. */
function large() {
  const W = stage.W, H = stage.H, hd = 50, d = 60, oh0 = 48, mh0 = 60;
  const room = H - oh0 - mh0 - hd - d - 78, th = Math.min(room, (W - 42) / 4 * RATIO), left = room - th, oh = oh0 + Math.min(14, left * 0.25), mh = mh0 + Math.min(24, left * 0.45);
  rows(oh, mh, hd);
  const ys = oh + 15, y0 = ys + 20, ye = Z.me.y - 12 - d, y1 = ye - 10, w = th / RATIO, gap = Math.min(16, (W - 20 - w * 4) / 3), x0 = (W - w * 4 - gap * 3) / 2, yc = (y0 + y1) / 2;
  const xe = 46, step = d + 7, xv = xe + step * 4 + 46, sw = (W - 12 - xv - 15) / 4;
  Z.cell = {
    rM: (i) => ({ x: x0 + w / 2 + i * (w + gap), y: yc, w, h: th, face: 'all' }),
    rE: (i) => ({ x: xe + d / 2 + i * step, y: ye + d / 2, w: d, h: d, face: 'med' }),
    rS: (i) => ({ x: xv + sw / 2 + i * (sw + 5), y: ye + d / 2, w: sw, h: d, face: 'slt' }),
  };
  Z.mid = { M: { x: W / 2, y: yc }, E: { x: xe + step * 2, y: ye + d / 2 } };
  const deck = (x, y, k = 1) => ({ x, y, w: 16 * k, h: 24 * k });
  Z.pile = { M: [deck(20, ys + 8), deck(W - 40, ys + 8)], E: [deck(25, ye + d / 2, 2), deck(-40, ye + d / 2, 2)], S: [deck(xv - 22, ye + d / 2, 2), deck(W + 40, ye + d / 2, 2)] };
  Object.assign(Z.box, {
    'z-myth': [4, ys - 4, W - 8, y1 - ys + 7], 'z-market': [4, ye - 5, W - 8, d + 10],
    dM: [10, ys - 2, 48, 20], xM: [W - 56, ys - 2, 48, 20], dE: [10, ye + 4, 30, d - 8], dS: [xv - 37, ye + 4, 30, d - 8], doom: [70, ys + 1, W - 142, 12],
  });
}
/** Zone touchée hors des cartes : 'h', 'bM', 'bO' ou rien. */
export function zoneAt(px, py) {
  const x = (px - stage.x) / stage.u, y = (py - stage.y) / stage.u, inb = (z, e) => y > z.y - e && y < z.y + z.h + e && x > z.x0 - 8 && x < z.x1 + 8;
  return inb(Z.opp, 4) ? 'bO' : inb(Z.me, 4) ? 'bM' : inb(Z.hand, 6) ? 'h' : null;
}
/** Coordonnées écran du centre d'une position de scène. */
export const toScreen = (p) => ({ x: stage.x + p.x * stage.u, y: stage.y + p.y * stage.u });
export const pos = (c) => last.get(c);
export const screenOf = (c) => { const p = last.get(c); return p ? toScreen(p) : { x: innerWidth / 2, y: innerHeight / 2 }; };
/** Largeur à l'écran de la carte c, à défaut celle d'un jeton. */
export const widthOf = (c) => (last.get(c)?.w || Z.me.h / TOK) * stage.u;
export const node = (c) => cards.get(c);
export const pileOf = (c, discard) => Z.pile[typeOf(c)][discard ? 1 : 0];
export const handPos = (p) => toScreen(p ? Z.opph : stage.land ? { x: (Z.hand.x0 + Z.hand.x1) / 2, y: Z.hand.y + Z.hand.h / 2 } : { x: SW / 2, y: Z.hand.y + 30 });
export const coinPos = (p) => { const r = document.querySelector(p ? '#opp-coins' : '#me-coins').getBoundingClientRect(); return { x: r.left + 12, y: r.top + r.height / 2 }; };

/** Fond recadré sur une fenêtre de la carte (x, y, largeur w en pixels de carte), pour un élément de W unités de large. */
const win = (c, x, y, w, W) => { const k = W / w; return `background-image:url(${img(c, 'lg')}),url(${img(c)});background-size:calc(${(674 * k).toFixed(2)}*var(--u)) auto;background-position:calc(${(-x * k).toFixed(2)}*var(--u)) calc(${(-y * k).toFixed(2)}*var(--u))`; };
/** Même chose en pourcentages, pour un jeton dont seules les proportions sont fixes. */
const pct = (c, x, y, w, h, lg = false) => `background-image:${lg ? `url(${img(c, 'lg')}),` : ''}url(${img(c)});background-size:${(67400 / w).toFixed(1)}% auto;background-position:${(x / (674 - w) * 100).toFixed(1)}% ${(y / (1040 - h) * 100).toFixed(1)}%`;

function make(c) {
  const d = CARD[c], t = typeOf(c), n = el(`card t${t} f-${d.fam}${d.god ? ' divine' : ''}`), k = CROP[d.img];
  n.dataset.c = c;
  let faces = '';
  if (t === 'M') {
    faces = `<div class="vue vT"><div class="art" style="${win(c, 110, k[0], 440, TW)}"></div><div class="band" style="${win(c, 85, k[3], 500, TW)}"></div><span class="nm" style="--len:${d.name.length}">${d.name}</span><span class="cost"></span><span class="val">${d.val || d.endVal || (d.id.startsWith('legende-') ? 'X' : 0)}</span></div>
      <div class="vue vK" style="${pct(c, k[1] - 150, k[2], 300, 330)}"></div>`;
  } else if (t === 'E') faces = `<div class="vue vE" style="${win(c, 0, 0, 330, EW)};background-position:center"></div><div class="vue vH" style="${win(c, 127, 285, 420, HW)}"></div>`;
  else faces = `<div class="vue vS" style="${d.god ? pct(c, 62, 728, 190, 130, true) : ''}"><span class="two">${medal(d.el)}${medal(d.el)}</span><span class="price">${d.price}</span></div>`;
  if (t === 'E') faces += `<div class="vue vM">${medal(d.el)}</div>`;
  if (d.fam === 'poison') faces += `<div class="vue vM" style="${pct(c, 207, 240, 260, 260)}"></div>`;
  n.innerHTML = `<div class="in"><div class="front">${faces}${t === 'M' ? '<div class="vC"><span class="cost"></span></div>' : ''}<img class="all" src="${img(c)}" alt="${d.name}" draggable="false"></div><div class="back"><img src="assets/cards/sm/${BACK[t]}.webp" alt="" draggable="false"></div></div>`;
  return n;
}
const order = (c) => CARD[c].el * 1000 + c;

/** Range n cartes au centre, aussi grandes que possible ; un royaume nombreux montre des jetons plutôt que de petites cartes entières. */
function grid(n, foot, crop, round) {
  const land = stage.land, top = land ? 58 : 84, H = stage.H - top - (land ? 62 : foot), mw = stage.W - 16;
  const fit = (q) => { let b = { w: 0 }; for (let k = 1; k <= (land ? 14 : 8); k++) { const r = Math.ceil(n / k), w = Math.min(land ? 190 : 158, (mw - (k - 1) * 8) / k, (H - (r - 1) * 8) / r / q); if (w > b.w) b = { w, k, r, h: w * q }; } return b; };
  let b = fit(round ? 1 : RATIO), face = 'all';
  if (round && b.w > 104) { b.w = b.h = 104; }
  if (crop && b.w < 88) { b = fit(TOK); face = 'tok'; }
  const { w, k, r, h } = b, y0 = top + (H - r * h - (r - 1) * 8) / 2;
  return (i) => { const row = Math.floor(i / k), m = row === r - 1 ? n - row * k : k; return { x: stage.W / 2 + (i % k - (m - 1) / 2) * (w + 8), y: y0 + h / 2 + row * (h + 8), w, h, r: 0, face }; };
}
/** Calcule la place de chaque carte visible. */
function layout(s) {
  const m = new Map();
  for (const k of ['rM', 'rE', 'rS']) s[k].forEach((c, i) => c !== null && m.set(c, { ...Z.cell[k](i), z: 20 + i, zone: k }));
  [0, 1].forEach((p) => {
    const all = s.p[p].board, z = p ? Z.opp : Z.me, b = all.filter((e) => CARD[e.c].fam !== 'poison'), fl = all.filter((e) => CARD[e.c].fam === 'poison').sort((q, r) => CARD[q.c].el - CARD[r.c].el);
    // les fioles de poison se rangent à droite, en deux rangs de médaillons
    const fd = (z.h - 4) / 2, cols = Math.ceil(fl.length / 2), fx = Math.min(fd + 4, 110 / Math.max(1, cols)), x1 = z.x1 - (cols ? cols * fx + 6 : 0);
    fl.forEach((e, i) => m.set(e.c, { x: z.x1 - fd / 2 - (cols - 1 - (i >> 1)) * fx, y: z.y + fd / 2 + (i % 2) * (fd + 4), w: fd, h: fd, z: 40 + i, zone: p ? 'bO' : 'bM', face: 'med', e, p, vis: 0 }));
    const w = z.h / TOK, room = x1 - z.x0, gap = b.length > 1 ? Math.min(w + 5, (room - w) / (b.length - 1)) : 0, x0 = (z.x0 + x1 - gap * (b.length - 1)) / 2;
    b.forEach((e, i) => m.set(e.c, { x: x0 + gap * i, y: z.y + z.h / 2, w, h: z.h, z: 20 + i, zone: p ? 'bO' : 'bM', face: 'tok', e, p, vis: gap && gap < w && i < b.length - 1 ? gap : 0 }));
  });
  // la main dépasse du bord : les cartes identiques s'empilent, un chiffre les compte
  const hand = s.p[0].hand.slice().sort((a, b) => order(a) - order(b)), groups = [];
  hand.forEach((c) => { const g = groups[groups.length - 1]; if (g && CARD[g[0]].id === CARD[c].id) g.push(c); else groups.push([c]); });
  if (Z.tok) { // en paysage, un jeton par élément, avec son nombre
    const d = Z.hand.h, room = Z.hand.x1 - Z.hand.x0, step = groups.length > 1 ? Math.min(d + 10, (room - d) / (groups.length - 1)) : 0, x0 = Z.hand.x1 - d / 2 - step * (groups.length - 1);
    groups.forEach((g, j) => g.forEach((c, k) => { const top = k === g.length - 1; m.set(c, { x: x0 + step * j - (top ? 0 : 2.5), y: Z.hand.y + d / 2 - (top ? 0 : 2.5), w: d, h: d, z: 60 + j * 10 + Math.min(k, 9), zone: 'h', face: 'med', n: top && g.length > 1 ? g.length : 0 }); }));
  } else {
    const ng = groups.length, extra = hand.length - ng, room = SW - 16 - HW;
    const fan = extra ? Math.min(13, room / (extra + (ng - 1) * 3)) : 0, step = ng > 1 ? Math.min(HW + 6, (room - extra * fan) / (ng - 1)) : 0;
    let x = (SW - step * (ng - 1) - extra * fan) / 2, i = 0;
    for (const g of groups) { g.forEach((c, k) => { m.set(c, { x: x + k * fan, y: Z.hand.y + Z.hand.h / 2 - (k === g.length - 1 ? 0 : -3), w: HW, h: Z.hand.h, z: 60 + i++, zone: 'h', face: 'hand', n: k === g.length - 1 && g.length > 1 ? g.length : 0 }); }); x += step + (g.length - 1) * fan; }
  }
  const oh = s.p[1].hand, og = Math.min(10, (stage.land ? 46 : 74) / Math.max(1, oh.length - 1));
  oh.forEach((c, k) => m.set(c, { x: Z.opph.x + (k - (oh.length - 1) / 2) * og, y: Z.opph.y, r: (k - (oh.length - 1) / 2) * 3, w: 22, h: 34, z: 30 + k, zone: 'hO', hide: true, face: 'all' }));
  if (focus) {
    const l = focus === 'h' ? hand : s.p[focus === 'bO' ? 1 : 0].board.map((b) => b.c), at = grid(l.length, focus === 'h' ? 104 : 176, focus !== 'h', stage.land && focus === 'h');
    l.forEach((c, k) => { const p = m.get(c); Object.assign(p, at(k), { z: 400 + k, n: 0, vis: 0 }); if (stage.land && isElem(c)) { p.face = 'med'; p.w = p.h = Math.min(p.w, 104); } });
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
    if (p.face === 'all' && !p.hide && !n._hd && p.w * stage.u * devicePixelRatio > 300) { n._hd = true; const h = new Image(), a = n.querySelector('.all'); h.onload = () => { a.src = h.src; }; h.src = img(c, 'lg'); }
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
  const rest = STALE - (s.idle ?? 0), soon = rest <= 5 && !s.over && !s.opt.tuto;
  bits.stale.classList.toggle('on', soon);
  if (soon) bits.stale.innerHTML = rest > 0 ? `Rivière renouvelée dans <b>${rest}</b> tour${rest > 1 ? 's' : ''}` : 'Rivière renouvelée à la fin du tour';
  prev = s;
  return wait(d + Math.min(k, 8) * stagger);
}
const SIZES = { courte: 0.4, normale: 0.65, complete: 1 };
const estimate = (s) => s.opt.tuto || Math.round(95 * (SIZES[s.opt.len] ?? 1)) - 4 + 2;

function decorate(n, c, p, s) {
  const d = CARD[c], board = (p.zone === 'bM' || p.zone === 'bO') && d.fam !== 'poison', front = n.querySelector('.front');
  const slv = board && p.e.s !== null ? p.e.s : null;
  if ((n._s ?? null) !== slv) {
    n._s = slv; n.querySelector('.slv')?.remove();
    if (slv !== null) front.insertAdjacentHTML('beforeend', `<div class="slv"><img src="${img(slv)}" alt="">${medal(CARD[slv].el)}</div>`);
  }
  if (p.zone === 'rM') { // le coût dit ce que l'on a déjà
    const h = costHtml(d, s.p[0]), q = n.querySelectorAll('.cost');
    if (n._k !== h) { n._k = h; q.forEach((x) => { x.innerHTML = h; x.classList.toggle('wide', !!d.any); }); }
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
      if (z === 'rE') can = d.el !== SLEEVE || canBonus(s, 0);
      if (z === 'rS') can = me.coins >= d.price && sleevable(me).length > 0;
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
    list.push({ x: q.x, y: q.y, w: p.w * u, h: p.h * u, r: p.face === 'med' ? 9 : 0, z: (pick ? 9 : E ? (p.face === 'med' ? 6 : 4.5) : p.zone === 'rS' ? 6 : 10) * u, pal: pick ? PAL.verre : E ? PAL.air : p.zone === 'rS' ? PAL.zeus : PAL.or });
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
