// Guide à l'écran : voile percé autour de la cible, bulle d'Hermès, et filtre qui ne laisse passer que le bon geste.
import { MYTH, CARD } from './cards.js';
import { img, el, node, isLand } from './table.js';
import { medal } from './ui.js';

const $ = (q, r = document) => r.querySelector(q);
/** Espaces insécables de la typographie française. */
export const nbsp = (t) => t.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
const rich = (t) => nbsp(t).replace(/\{(\d)\}/g, (_, e) => medal(+e));
let box = null, cur = null, raf = 0, key = '';

/** Ce qu'il faut toucher maintenant pour jouer l'un des coups attendus, selon ce qui est ouvert à l'écran. */
function aim() {
  const sheet = $('.sheetwrap:not(.out):not([hidden])'), card = $('.inspect:not(.out)');
  if (sheet && !sheet.classList.contains('pickwrap')) return null; // menu ou règles : le guide s'efface
  const peek = $('.peek:not([hidden])');
  if (!card && peek) return { on: [peek], text: 'Touchez <b>Revenir au choix</b> pour continuer.', over: true };
  if (card) { const go = $('.acts .btn.gold:not(:disabled)', card); return { on: [go || $('.acts .ghostbtn', card)], text: go ? cur.open : 'Voici la carte en grand. <b>Fermez-la</b> pour continuer.', over: true }; }
  if (sheet) {
    const want = cur.moves.map((m) => m.on ?? m.c), tile = [...sheet.querySelectorAll('.tile')].find((t) => want.includes(+t.dataset.c));
    return { on: [!tile || tile.classList.contains('sel') ? $('.acts .btn.gold', sheet) : tile], text: cur.choose, over: true };
  }
  if (!cur.moves) return { on: [], show: cur.at };
  return { on: [...new Set(cur.moves.map((m) => node(m.c)))].filter(Boolean), show: cur.at };
}
/** Traduit les repères d'une étape (zone, carte ou sélecteur) en éléments de la page. */
function resolve(at = []) {
  return at.flatMap((a) => (/^[#.]/.test(a) ? [...document.querySelectorAll(a)] : [...document.querySelectorAll(`#table .card[data-zone="${a}"]`)].concat([...document.querySelectorAll('#table .card')].filter((n) => CARD[+n.dataset.c].id === a && n.dataset.zone !== 'hO'))));
}
/** Rectangles à éclairer ; les cartes d'une même zone n'en forment qu'un. */
function rects(list) {
  const by = new Map();
  list.forEach((n, i) => {
    const r = n.getBoundingClientRect(); if (!r.width) return;
    const z = cur.at && n.dataset.zone && cur.at.includes(n.dataset.zone) ? n.dataset.zone : i, o = by.get(z);
    by.set(z, o ? { l: Math.min(o.l, r.left), t: Math.min(o.t, r.top), r: Math.max(o.r, r.right), b: Math.max(o.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom });
  });
  return [...by.values()].map((o) => ({ l: o.l - 7, t: o.t - 7, r: o.r + 7, b: o.b + 7 }));
}
function frame() {
  raf = requestAnimationFrame(frame);
  const a = aim(), off = !a || !!$('#stage.dropping');
  box.hidden = off; if (off) { key = ''; return; }
  const lit = rects(a.show ? resolve(a.show) : a.on), act = !!cur.moves, k = JSON.stringify([lit.map((r) => [r.l | 0, r.t | 0, r.r | 0, r.b | 0]), a.over, innerWidth, innerHeight]);
  say(a.text || cur.say);
  if (k === key) return; key = k;
  const W = innerWidth, H = innerHeight, rr = (r, f) => `<rect x="${r.l}" y="${r.t}" width="${r.r - r.l}" height="${r.b - r.t}" rx="10" ${f}/>`;
  // voile opaque sauf quand une carte ouverte fait déjà le noir
  $('svg', box).innerHTML = `<mask id="holes"><rect width="100%" height="100%" fill="#fff"/>${lit.map((r) => rr(r, '')).join('')}</mask>${a.over ? '' : '<rect class="veil" width="100%" height="100%" mask="url(#holes)"/>'}${lit.map((r) => rr(r, 'class="ro"') + rr(r, 'class="ri"')).join('')}`;
  const b = $('.bubble', box), h = b.offsetHeight, top = Math.min(H, ...lit.map((r) => r.t)), bot = Math.max(0, ...lit.map((r) => r.b));
  let y = (H - h) / 2;
  if (a.over) y = top > H * 0.45 ? 12 : H - h - 12;
  else if (lit.length) y = H - bot >= h + 46 ? bot + 34 : top >= h + 46 ? top - h - 34 : Math.max(12, Math.min(H - h - 12, (gap(lit, h, H) ?? H - h - 12)));
  let x = null;
  if (isLand()) { // en paysage, la bulle se glisse là où elle cache le moins ce qu'elle montre
    const w = b.offsetWidth, no = [...lit, ...[...document.querySelectorAll('.inspect:not(.out) :is(.info,.acts), .pickwrap:not(.out):not([hidden]) :is(.grid,.acts)')].map((n) => n.getBoundingClientRect()).map((q) => ({ l: q.left, t: q.top, r: q.right, b: q.bottom }))];
    let best = Infinity;
    const cx = lit.length ? lit.reduce((q, r) => q + (r.l + r.r) / 2, 0) / lit.length : W / 2, cy = lit.length ? lit.reduce((q, r) => q + (r.t + r.b) / 2, 0) / lit.length : H / 2;
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) {
      const px = 12 + (W - w - 24) * i / 12, py = 14 + (H - h - 26) * j / 12;
      const hide = no.reduce((q, r) => q + Math.max(0, Math.min(px + w, r.r) + 10 - Math.max(px, r.l)) * Math.max(0, Math.min(py + h, r.b) + 10 - Math.max(py, r.t)), 0);
      const k2 = hide * 50 + Math.hypot(px + w / 2 - cx, py + h / 2 - cy);
      if (k2 < best) { best = k2; x = px; y = py; }
    }
  }
  b.style.top = `${y}px`; b.style.left = x === null ? '' : `${x}px`; b.style.marginLeft = x === null ? '' : 0;
  const p = $('.point', box), r = lit[0], up = act && r && !a.over && r.t - 40 > 0;
  p.hidden = !act || lit.length !== 1 || (a.over && !a.on[0]?.classList.contains('btn'));
  if (r) { p.style.left = `${Math.max(20, Math.min(W - 20, (r.l + r.r) / 2))}px`; p.style.top = `${up ? r.t - 6 : r.b + 6}px`; p.classList.toggle('below', !up); }
}
/** Place libre entre deux zones éclairées. */
function gap(lit, h, H) {
  const s = lit.slice().sort((a, b) => a.t - b.t);
  for (let i = 0; i < s.length - 1; i++) if (s[i + 1].t - s[i].b >= h + 16) return (s[i].b + s[i + 1].t - h) / 2;
  return null;
}
let said = '';
function say(t) { if (t === said) return; said = t; $('.bubble p', box).innerHTML = rich(t); key = ''; }

/** Seuls la cible, la bulle et le menu répondent. */
function filter(e) {
  if (!cur || box.hidden) return;
  const t = e.target, a = aim();
  if (!a || t.closest?.('.bubble,#b-menu') || a.on.some((n) => n && n.contains(t))) return;
  e.stopPropagation(); e.preventDefault();
  if (e.type !== 'pointerdown') return;
  if (cur.no && a.show && resolve(a.show).some((n) => n.contains(t))) cur.say = cur.no;
  $('.bubble', box).animate([0, -7, 6, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 260 });
}
const EV = ['pointerdown', 'click'];

/** Affiche une étape. Sans coup attendu (moves), se résout quand le joueur touche « Suivant ». */
export function guide(step, n, total, moves = null) {
  clear();
  const hermes = MYTH.find((c) => CARD[c].id === 'dieu-hermes');
  box = el('', `<svg aria-hidden="true"></svg><i class="point"></i><div class="bubble"><span class="who"><i style="background-image:url(${img(hermes)})"></i></span><p aria-live="polite"></p><div class="foot"><span class="prog"><i style="width:${n / total * 100}%"></i></span>${moves ? '' : '<button class="btn gold">Suivant</button>'}</div></div>`);
  box.id = 'guide'; document.body.append(box);
  cur = { ...step, moves }; said = ''; key = '';
  for (const t of EV) addEventListener(t, filter, true);
  frame();
  return new Promise((r) => { const b = $('.btn', box); if (b) b.onclick = () => { clear(); r(); }; });
}
export function clear() {
  cancelAnimationFrame(raf); box?.remove(); box = null; cur = null;
  for (const t of EV) removeEventListener(t, filter, true);
}
