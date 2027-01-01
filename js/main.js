import { CARD, EL_NAME, MYTH, SLEEVES, LUNE, KERE, SLEEVE, isElem, isAlly, costText } from './cards.js';
import { newGame, clone, apply, legal, actor, withEvents, payment, choices, sleevable, setGuard, score, pips, guardable, LENGTHS } from './engine.js';
import * as fx from './fx.js';
import * as tb from './table.js';
import { inspect, closePreview, sheet, tile, pick, choose, banner, pop, toast, medal } from './ui.js';
import { opts, stats, saveOpts, saveStats, saveGame, clearGame, loadGame } from './store.js';
import { RULES } from './rules.js';
import { think } from './ai.js';

const { T, wait, el, img, screenOf, speed } = tb;
const $ = (q, r = document) => r.querySelector(q);
export const BOTS = [
  { name: 'Ulysse', lvl: 'Facile', rank: 'Mortel', img: 'heros-ulysse', txt: 'Il débute, se trompe souvent et ne vous gêne guère.' },
  { name: 'Héraclès', lvl: 'Moyen', rank: 'Héros', img: 'heros-heracles', txt: 'Il vise les bonnes cartes et sait quand vous attaquer.' },
  { name: 'Zeus', lvl: 'Difficile', rank: 'Olympien', img: 'dieu-zeus', txt: 'Il anticipe plusieurs tours et ne laisse rien passer.' },
];
let G = null, level = 1, busy = true, token = 0, logs = [], shown = [0, 0], worker = null, jobs = new Map(), jobId = 0;
const say = (t, p) => { logs.push({ t, p }); if (logs.length > 120) logs.shift(); };
const who = (p) => (p ? BOTS[level].name : 'Vous');
const buzz = (ms) => { if (opts.vibrate) navigator.vibrate?.(ms); };
function shake(n) {
  if (opts.low || n < 1) return;
  const k = []; for (let i = 0; i < 9; i++) { const f = n * (1 - i / 9); k.push({ transform: `translate(${(Math.random() - 0.5) * 2 * f}px,${(Math.random() - 0.5) * 2 * f}px) rotate(${(Math.random() - 0.5) * f * 0.06}deg)` }); }
  k.push({ transform: 'none' }); $('#stage').animate(k, { duration: 420 }); if (n > 6) buzz(Math.min(60, n * 4));
}

// ---------- Bot dans un worker ----------
function initWorker() {
  try {
    worker = new Worker(new URL('./ai.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { jobs.get(e.data.id)?.(e.data.m); jobs.delete(e.data.id); };
    worker.onerror = () => { worker = null; for (const [, r] of jobs) r(null); jobs.clear(); };
  } catch { worker = null; }
}
async function botMove(s) {
  if (worker) { const m = await new Promise((r) => { const id = ++jobId; jobs.set(id, r); worker.postMessage({ id, s, level, budget: 650 }); }); if (m) return m; }
  return think(s, level, 300);
}

// ---------- Déroulement ----------
function start(s, lvl) {
  G = s; level = lvl; token++; logs = []; shown = [s.p[0].coins, s.p[1].coins];
  document.body.classList.toggle('moon', s.moon);
  show('game');
  $('#opp-face').style.backgroundImage = `url(assets/cards/sm/${BOTS[level].img}.webp)`;
  $('#opp-name').innerHTML = `${BOTS[level].name}<small>${BOTS[level].lvl}</small>`;
  tb.mount($('#table')); tb.resize();
  fx.setAmbient(s.moon ? AMB.moon : AMB.game);
  busy = true;
  const k = token;
  tb.render(G, { d: 520, stagger: 60 }).then(async () => { if (k !== token) return; hud(G); await banner(G.turn ? `${who(1)} commence` : 'À vous de jouer', G.turn ? 'foe' : '', 700); next(k); });
}
const AMB = {
  home: { rate: 14, up: true, colors: ['#ff9a3a', '#ffd06a', '#7fc8ff'] }, game: { rate: 3.5, up: true, colors: ['#ffb45a', '#ffd98a', '#6aa8ff'] },
  moon: { rate: 10, up: true, colors: ['#ff3b3b', '#ff7a3a', '#a01530'] },
};

async function step(m) {
  const k = token, evs = [];
  busy = true; hint(''); tb.highlight(G, null); closePreview();
  withEvents((e, s) => { evs.push([e, clone(s)]); }, () => apply(G, m));
  if (G.over) clearGame(); else saveGame(G, level);
  for (const [e, s] of evs) { if (k !== token) return; s.opt = G.opt; await play(e, s); }
  if (k !== token) return;
  speed.k = opts.fast ? 0.55 : 1;
  if (!G.over) { await tb.render(G, { d: 160, stagger: 0 }); hud(G); }
  next(k);
}
async function next(k) {
  if (k !== token) return;
  if (G.over) { finale(); return; }
  if (actor(G) === 1) {
    hint(`${who(1)} réfléchit…`, 'foe'); $('#stage').dataset.turn = '1';
    const t0 = performance.now(), m = await botMove(G);
    const rest = T(G.pend ? 250 : 520) - (performance.now() - t0);
    if (rest > 0) await new Promise((r) => setTimeout(r, rest));
    if (k === token) step(m);
    return;
  }
  $('#stage').dataset.turn = '0';
  prompt();
}

// ---------- Décisions du joueur ----------
const srcName = () => (G.pend?.c !== undefined ? CARD[G.pend.c].name : '');
async function prompt() {
  const d = G.pend, k = token;
  busy = false;
  if (!d) {
    const l = legal(G);
    if (l[0].t === 'pass') { step(l[0]); return; }
    tb.highlight(G, true);
    hint(G.acts > 1 ? 'Encore une action !' : 'Piochez, vénérez ou sleevez', 'go');
    if (!opts.seen) { opts.seen = true; saveOpts(); coach(); }
    return;
  }
  const set = new Set(choices(G));
  const P = (o) => pick(o).then((c) => { if (k === token) step(c === null ? { t: 'skip' } : { t: 'pick', c }); });
  const S = (c) => { const b = [...G.p[0].board, ...G.p[1].board].find((x) => x.c === c); return { c, sleeve: b?.s ?? null }; };
  switch (d.k) {
    case 'take2': tb.highlight(G, set); hint('Prenez un second élément', 'go'); break;
    case 'elemRiver': tb.highlight(G, set); hint(`${srcName()} : prenez un élément`, 'go'); break;
    case 'allyRiver': tb.highlight(G, set); hint(`${srcName()} : choisissez un Allié`, 'go'); break;
    case 'legendRiver': tb.highlight(G, set); hint(`${srcName()} : Légende à défausser`, 'go'); break;
    case 'discard': tb.highlight(G, set); hint(`Main pleine : défaussez ${G.p[0].hand.filter(isElem).length - 7}`, 'warn'); break;
    case 'hades': {
      const m = await choose({ title: 'Hadès', sub: 'Que réclamez-vous aux Enfers ?', options: [{ v: 'god', label: 'Ressusciter un Dieu', cls: 'gold' }, { v: 'ally', label: 'Choisir deux Alliés dans la pioche', cls: 'gold' }] });
      if (k === token) step({ t: 'mode', m }); break;
    }
    case 'kill': P({ title: srcName(), sub: d.what === 'perso' ? 'Choisissez le personnage adverse à défausser.' : `Choisissez ${d.what === 'heros' ? 'le Héros' : 'la Créature'} adverse à défausser.`, cards: [...set].map(S), ok: 'Défausser' }); break;
    case 'stealAlly': P({ title: srcName(), sub: 'Choisissez l’Allié à prendre à votre adversaire.', cards: [...set].map(S), ok: 'Prendre' }); break;
    case 'satyr': P({ title: srcName(), sub: 'Prenez un Allié à votre adversaire, ou donnez-lui un des vôtres.', skip: 'Ne rien faire', ok: 'Confirmer',
      cards: [...set].map((c) => ({ ...S(c), label: G.p[0].board.some((b) => b.c === c) ? 'Donner' : 'Prendre' })) }); break;
    case 'titan': P({ title: srcName(), sub: 'Votre sleeve divine peut défausser un Titan, où qu’il se trouve.', skip: 'Épargner les Titans', ok: 'Défausser',
      cards: [...set].map((c) => ({ ...S(c), label: G.rM.includes(c) ? 'Rivière' : G.p[0].board.some((b) => b.c === c) ? 'Le vôtre' : 'Adverse' })) }); break;
    case 'godDiscard': P({ title: srcName(), sub: 'Quel Dieu ramener de la défausse ? Son effet s’appliquera.', cards: [...set].map(S), ok: 'Ressusciter' }); break;
    case 'allyDiscard': P({ title: srcName(), sub: `Reprenez une Créature ou un Héros de la défausse${d.coins ? ' et gagnez ses Drachmes' : ''}.`, cards: [...set].map(S), ok: 'Reprendre' }); break;
    case 'allyDeck': P({ title: srcName(), sub: 'Choisissez un Allié dans la pioche.', cards: [...set].sort((a, b) => a - b).map(S), ok: 'Choisir' }); break;
    case 'freeSleeve': {
      const c = await pick({ title: 'Sleevez !', sub: 'Choisissez une sleeve gratuite dans la rivière.', cards: G.rS.filter((x) => x !== null).map(S), ok: 'Choisir', skip: 'Renoncer' });
      if (k !== token) return;
      if (c === null) { step({ t: 'skip' }); return; }
      const on = await target(c, false); if (k === token) step({ t: 'sleeve', c, on });
      break;
    }
    default:
  }
}
/** Choix de la carte à glisser dans la sleeve c. */
async function target(c, cancel = true) {
  const on = sleevable(G.p[0]);
  if (on.length === 1 && !cancel) return on[0];
  const god = CARD[c].god;
  return pick({ title: CARD[c].name, sub: 'Quelle carte glisser dans cette sleeve ?', cards: on.sort((a, b) => (CARD[b].id === god) - (CARD[a].id === god)).map((x) => ({ c: x, label: CARD[x].id === god ? '+5 en fin' : '' })), ok: 'Sleever', skip: cancel ? 'Annuler' : null });
}
async function buy(c) { // vénérer
  const d = CARD[c], k = token;
  let any;
  if (d.any) {
    const o = [0, 1, 2, 3, 4].filter((e) => payment(G.p[0], d, e));
    if (!o.length) return;
    any = o.length === 1 ? o[0] : await choose({ title: d.name, sub: 'Avec quel élément payer ?', options: o.map((e) => ({ v: e, label: `${medal(e)} 3 ${EL_NAME[e]}` })), cancel: 'Annuler' });
    if (any === null || k !== token) { tb.render(G, { d: 200 }); return; }
  } else if (!payment(G.p[0], d)) return;
  step(d.any ? { t: 'ven', c, any } : { t: 'ven', c });
}
async function buySleeve(c, card) {
  const k = token, on = await target(c);
  if (k !== token) return;
  if (on === null) { tb.render(G, { d: 200 }); return; }
  step(card === undefined ? { t: 'sleeve', c, on } : { t: 'bonus', c, on, card });
}
async function useBonus(card) {
  if (!sleevable(G.p[0]).length) { toast('Il vous faut un personnage non sleevé.'); return; }
  const k = token, c = await pick({ title: 'Sleeve bonus', sub: 'Échangez-la contre n’importe quelle sleeve, sans dépenser votre action.', cards: G.rS.filter((x) => x !== null).map((x) => ({ c: x })), ok: 'Choisir', skip: 'Annuler' });
  if (c !== null && k === token) buySleeve(c, card);
}
const haveEls = () => { const n = [0, 0, 0, 0, 0]; const me = G.p[0]; me.hand.forEach((c) => { if (isElem(c) && CARD[c].el < 5) n[CARD[c].el]++; }); me.board.forEach((b) => { if (CARD[b.c].fam === 'divin') n[CARD[b.c].el]++; }); return n; };

function tap(c) {
  const n = tb.node(c), z = n?.dataset.zone; if (!z) return;
  const d = CARD[c], mine = !busy && actor(G) === 0, pend = G.pend;
  const picked = mine && pend && n.classList.contains('pick');
  if (z === 'hO') { toast(`${who(1)} a ${G.p[1].hand.length} carte(s) en main.`); return; }
  if (z === 'bM' || z === 'bO') { realm(z === 'bO' ? 1 : 0); return; }
  if (picked && (z === 'rE' || z === 'h')) { step({ t: 'pick', c }); return; }
  if (picked) { inspect(c, { actions: [{ label: pend.k === 'legendRiver' ? 'Défausser' : 'Ajouter à mon jeu', cls: 'gold', fn: () => step({ t: 'pick', c }) }] }); return; }
  const act = mine && !pend;
  if (z === 'rE' && act) { step({ t: 'take', c }); return; }
  if (z === 'h') { if (isElem(c) && d.el === SLEEVE && act) inspect(c, { actions: [{ label: 'Utiliser', cls: 'gold', fn: () => useBonus(c) }] }); else inspect(c); return; }
  if (z === 'rM') {
    const can = d.any ? [0, 1, 2, 3, 4].some((e) => payment(G.p[0], d, e)) : !!payment(G.p[0], d);
    inspect(c, { have: haveEls(), note: act && !can ? (G.p[0].coins < d.coin ? 'Il vous manque des Drachmes.' : 'Il vous manque des éléments.') : warn(d, act), actions: act ? [{ label: 'Vénérer', cls: 'gold', off: !can, fn: () => buy(c) }] : [] });
    return;
  }
  if (z === 'rS') {
    const on = sleevable(G.p[0]).length, can = on && G.p[0].coins >= d.price;
    inspect(c, { note: act && !on ? 'Vénérez d’abord un personnage à sleever.' : act && !can ? 'Il vous manque des Drachmes.' : '', actions: act ? [{ label: 'Acquérir', cls: 'gold', off: !can, fn: () => buySleeve(c) }] : [] });
  }
}
function warn(d, act) { // prévient quand l'effet ne ferait rien
  if (!act) return '';
  const o = d.fx[0]?.[0], op = G.p[1];
  if (o === 'resurrect' && !G.xM.some((c) => CARD[c].fam === 'dieu')) return 'Aucun Dieu dans la défausse : l’effet serait perdu.';
  if (o === 'recover' && !choices(G, { p: 0, k: 'allyDiscard' }).length) return 'Aucune Créature ni Héros dans la défausse.';
  if (o === 'kill' && !choices(G, { p: 0, k: 'kill', what: d.fx[0][1], c: MYTH.find((c) => CARD[c] === d) }).length) return 'Aucune cible possible chez votre adversaire.';
  if (o === 'legendRiver' && !G.rM.some((c) => c !== null && CARD[c].fam === 'legende')) return 'Aucune Légende dans la rivière.';
  if (o === 'last' && !G.xM.length) return 'La défausse est vide.';
  if (o === 'stealAlly' && !op.board.some((b) => isAlly(b.c))) return 'Votre adversaire n’a aucun Allié.';
  return '';
}

// ---------- Gestes : toucher, maintenir, glisser ----------
function gestures() {
  const t = $('#table');
  let g = null;
  t.addEventListener('pointerdown', (e) => {
    if (busy && actor(G) === 1) speed.k = 0.3; // toucher l'écran accélère les animations
    const n = e.target.closest('.card'); if (!n || n.classList.contains('down')) { if (e.target.closest('.p-xM')) discard(); return; }
    g = { n, c: +n.dataset.c, x: e.clientX, y: e.clientY, z: n.dataset.zone, drag: false, id: e.pointerId, t: setTimeout(() => { if (g && !g.drag) { const c = g.c; g = null; inspect(c, { sleeve: [...G.p[0].board, ...G.p[1].board].find((b) => b.c === c)?.s ?? null }); } }, 420) };
  });
  t.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.drag && Math.hypot(dx, dy) > 10) {
      const ok = !busy && actor(G) === 0 && ((['rM', 'rS'].includes(g.z) && !G.pend) || (g.z === 'rE' && !G.pend) || (g.n.classList.contains('pick') && g.z[0] === 'r'));
      clearTimeout(g.t);
      if (!ok) { g = null; return; }
      g.drag = true; g.n.setPointerCapture?.(g.id); g.n.classList.add('drag'); $('#stage').classList.add('dropping'); g.n.style.transition = 'none'; g.n.style.zIndex = 200; g.lx = e.clientX;
    }
    if (g.drag) {
      const p = tb.pos(g.c), u = tb.stage.u, vx = Math.max(-18, Math.min(18, (e.clientX - g.lx) * 1.6)); g.lx = e.clientX;
      g.n.style.transform = `translate3d(${p.x * u + dx}px,${p.y * u + dy}px,0) rotate(${vx * 0.5}deg) scale(${Math.max(p.s, 0.8) * 1.12})`;
      $('#stage').classList.toggle('over', dropY(e));
    }
  });
  const dropY = (e) => (e.clientY - tb.stage.y) / tb.stage.u > tb.Z.me.y - 34;
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    clearTimeout(g.t); const q = g; g = null;
    if (!q.drag) { if (e.type === 'pointerup') tap(q.c); return; }
    q.n.classList.remove('drag'); $('#stage').classList.remove('dropping', 'over');
    const back = () => tb.render(G, { d: 240 }).then(() => refreshHi());
    if (e.type !== 'pointerup' || !dropY(e)) { back(); return; }
    const d = CARD[q.c];
    if (G.pend) { step({ t: 'pick', c: q.c }); return; }
    if (q.z === 'rE') step({ t: 'take', c: q.c });
    else if (q.z === 'rM') { if (q.n.classList.contains('can')) buy(q.c); else { back(); toast('Coût : ' + costText(d)); } } else if (q.n.classList.contains('can')) buySleeve(q.c); else { back(); toast(sleevable(G.p[0]).length ? `Coût : ${d.price} Drachmes` : 'Vénérez d’abord un personnage à sleever.'); }
  };
  t.addEventListener('touchend', (e) => e.preventDefault(), { passive: false }); // évite le clic fantôme sur le panneau qui vient de s'ouvrir
  t.addEventListener('pointerup', end); t.addEventListener('pointercancel', end);
}
const refreshHi = () => { if (!busy && actor(G) === 0) tb.highlight(G, G.pend ? new Set(choices(G)) : true); };

// ---------- Bandeaux ----------
function hint(t, cls = '') { const h = $('#hint'); h.textContent = t; h.className = cls; }
function count(id, p, v) {
  const n = $(id), from = shown[p]; shown[p] = v;
  if (from === v) { n.textContent = v; return; }
  const t0 = performance.now(), d = T(420), f = (t) => { const k = Math.min(1, (t - t0) / d); n.textContent = Math.round(from + (v - from) * k); if (k < 1 && shown[p] === v) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
function hud(s) {
  count('#me-coins b', 0, s.p[0].coins); count('#opp-coins b', 1, s.p[1].coins);
  $('#opp-hand').textContent = s.p[1].hand.length;
  $('#acts').innerHTML = s.turn === 0 ? '<i></i>'.repeat(Math.max(0, Math.min(5, s.acts))) : '';
  $('#stage').dataset.turn = s.turn;
  $('#opp-skip').hidden = !s.p[1].skip; $('#me-skip').hidden = !s.p[0].skip;
}

// ---------- Mise en scène ----------
const center = () => ({ x: innerWidth / 2, y: innerHeight * 0.42 });
function loaded(src, ms = 260) { return Promise.race([new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = src; }), new Promise((r) => setTimeout(r, ms))]); }
function hero(c, sleeve = null) { // grande carte flottante, alignée au départ sur la carte du plateau
  const d = CARD[c], w = Math.min(innerWidth * 0.56, innerHeight * 0.34), h = el(`hero f-${d.fam} ${d.fam === 'sleeve' ? 'glass' : ''}`);
  h.style.cssText = `width:${w}px;height:${w * tb.RATIO}px`;
  h.innerHTML = `<img src="${img(c)}" alt=""><img src="${img(c, 'lg')}" alt="">${sleeve !== null ? `<img class="sv" src="${img(sleeve)}" alt="">` : ''}<div class="sheen"></div>`;
  $('#heroes').append(h);
  const at = (p, s, r = 0) => `translate(${p.x - w / 2}px,${p.y - w * tb.RATIO / 2}px) perspective(900px) rotateY(${r}deg) scale(${s})`;
  const small = (c2) => { const p = tb.pos(c2); return (tb.BASE * (p?.s || 0.6) * tb.stage.u) / w; };
  return { h, w, at, small, go: (a, b, ms, easing = 'cubic-bezier(.2,.85,.25,1)') => h.animate([{ transform: a }, { transform: b }], { duration: T(ms), easing, fill: 'forwards' }).finished };
}
const dim = (on) => $('#dim').classList.toggle('on', on);

async function showVen(e, s) {
  const { c, p, paid } = e, d = CARD[c], from = screenOf(c), mid = center();
  const src = paid.map((x) => [x, p ? tb.handPos(1) : screenOf(x)]);
  const k0 = (tb.BASE * tb.stage.u), H = hero(c);
  say(`${who(p)} ${p ? 'vénère' : 'vénérez'} ${d.name}`, p);
  dim(true); loaded(img(c, 'lg'));
  tb.ghost(c, true); const nd = tb.node(c); if (nd) nd.style.opacity = 0;
  const stay = tb.render(s, { d: 380 }); tb.ghost(c, true); const n2 = tb.node(c); if (n2) { n2.style.opacity = ''; n2.classList.add('ghost'); }
  await H.go(H.at(from, k0 / H.w), H.at(mid, 1, 0), 420);
  for (const [x, q] of src) fx.stream(q, mid, fx.COLORS[['terre', 'eau', 'air', 'feu', 'foudre', 'sleeve'][CARD[x].el]], 9, 0.42);
  if (paid.length) await wait(360);
  const big = d.fam === 'dieu' || d.fam === 'titan';
  H.h.classList.add('hit'); shake(fx.signature(d, mid.x, mid.y));
  const cap = el(`caption f-${d.fam}`, `<h2>${d.name}</h2>${p || big ? `<p>${d.text}</p>` : ''}`); cap.style.top = `${mid.y + H.w * tb.RATIO / 2 + 10}px`; $('#heroes').append(cap);
  await stay; hud(s);
  await wait(p ? 1250 : big ? 950 : 520);
  cap.classList.add('out'); setTimeout(() => cap.remove(), 200);
  const dst = tb.node(c) ? screenOf(c) : d.fam === 'event' ? tb.toScreen(tb.pileOf(c, true)) : tb.handPos(p);
  dim(false);
  await H.go(H.at(mid, 1), H.at(dst, tb.node(c) ? H.small(c) : 0.1), 330, 'cubic-bezier(.5,0,.7,1)');
  tb.ghost(c, false); H.h.remove();
  fx.ring(dst.x, dst.y, fx.COLORS[d.fam], 60, 0.35);
}
async function showSleeve(e, s) {
  const { c, on, p } = e, d = CARD[c], mid = center(), A = hero(on), B = hero(c);
  say(`${who(p)} ${p ? 'sleeve' : 'sleevez'} ${CARD[on].name} avec ${d.name}`, p);
  const fa = screenOf(on), fb = screenOf(c), up = { x: mid.x, y: mid.y - A.w * 1.75 };
  dim(true); tb.node(on)?.classList.add('ghost'); const n = tb.node(c); if (n) n.style.opacity = 0;
  tb.render(s, { d: 300 }); tb.node(on)?.classList.add('ghost'); n?.classList.add('gone');
  B.h.style.zIndex = 2;
  await Promise.all([A.go(A.at(fa, A.small(on)), A.at(mid, 1), 400), B.go(B.at(fb, (tb.BASE * tb.Z.ms * tb.stage.u) / B.w), B.at(up, 1.02), 440)]);
  await wait(120);
  B.h.classList.remove('glass');
  await B.go(B.at(up, 1.02), B.at(mid, 1), 420, 'cubic-bezier(.6,0,.3,1)');
  const col = fx.COLORS[['terre', 'eau', 'air', 'feu', 'foudre'][d.el]];
  A.h.classList.add('hit'); B.h.classList.add('hit'); fx.bloom(mid.x, mid.y, col, 230); fx.ring(mid.x, mid.y, col, 210); fx.ring(mid.x, mid.y, '#ffffff', 150, 0.5, 0.08); fx.burst(mid.x, mid.y, col, 44, { speed: 360 }); fx.flash('#ffffff', 0.22, 0.35); shake(6);
  const cap = el('caption', `<h2>${d.god ? d.name : 'Sleevée !'}</h2><p>${CARD[on].name} gagne 2 ${EL_NAME[d.el]} et la protection des Dieux.</p>`); cap.style.top = `${mid.y + A.w * tb.RATIO / 2 + 10}px`; $('#heroes').append(cap);
  hud(s);
  await wait(p ? 1000 : 750);
  cap.remove(); dim(false);
  const to = screenOf(on), k = A.small(on);
  await Promise.all([A.go(A.at(mid, 1), A.at(to, k), 320, 'cubic-bezier(.5,0,.7,1)'), B.go(B.at(mid, 1), B.at(to, k), 320, 'cubic-bezier(.5,0,.7,1)')]);
  tb.ghost(on, false); A.h.remove(); B.h.remove();
}
async function cine(c, title, text, ms) {
  const o = el('cine', `<div class="disc" style="background-image:url(${img(c, 'lg')})"></div><h1>${title}</h1><p>${text}</p>`);
  $('#overlay').append(o); await wait(ms); o.classList.add('out'); setTimeout(() => o.remove(), 500);
}

async function play(e, s) {
  const p = e.p, name = e.c !== undefined ? CARD[e.c].name : '';
  switch (e.t) {
    case 'turn': hud(s); await tb.render(s, { d: 160, stagger: 0 }); await banner(p ? `Tour de ${who(1)}` : 'À vous', p ? 'foe' : '', 420); break;
    case 'elem': {
      tb.render(s, { d: 330, stagger: 0 }); hud(s);
      if (e.src === 'river') say(`${who(p)} ${p ? 'prend' : 'prenez'} ${CARD[e.c].name}`, p);
      await wait(e.src === 'deck' ? 170 : 300);
      if (!p) { const q = screenOf(e.c); fx.burst(q.x, q.y, fx.COLORS[['terre', 'eau', 'air', 'feu', 'foudre', 'sleeve'][CARD[e.c].el]], 10, { speed: 130, size: 4 }); }
      break;
    }
    case 'refill': tb.render(s, { d: 280 }); await wait(190); break;
    case 'ven': await showVen(e, s); break;
    case 'gain': {
      const to = tb.coinPos(p), a = tb.node(e.c) ? screenOf(e.c) : center();
      fx.coins(a, to, e.n); pop(`+${e.n}`, { x: a.x, y: a.y - 30 }, 'plus'); await wait(520); hud(s); fx.ring(to.x, to.y, '#ffd84a', 40, 0.35); await wait(160); say(`${who(p)} ${p ? 'gagne' : 'gagnez'} ${e.n} Drachme${e.n > 1 ? 's' : ''}`, p); break;
    }
    case 'lose': {
      const q = tb.coinPos(p); if (e.n) { fx.spill(q.x, q.y, e.n); pop(`-${e.n}`, { x: q.x + 40, y: q.y + (p ? 34 : -34) }, 'minus'); shake(5); } hud(s); say(`${who(p)} ${p ? 'perd' : 'perdez'} ${e.n} Drachme${e.n > 1 ? 's' : ''}`, p); await wait(620); break;
    }
    case 'place': {
      say(`${who(p)} ${p ? 'ajoute' : 'ajoutez'} ${name}`, p);
      tb.render(s, { d: 520 }); await wait(520); const q = tb.node(e.c) ? screenOf(e.c) : tb.handPos(p);
      fx.ring(q.x, q.y, fx.COLORS[CARD[e.c].fam], 90); fx.burst(q.x, q.y, fx.COLORS[CARD[e.c].fam], 24); pop(name, { x: q.x, y: q.y - 50 }, 'name');
      if (e.god) { shake(fx.signature(CARD[e.c], innerWidth / 2, innerHeight / 2)); } await wait(420); break;
    }
    case 'kill': {
      const q = screenOf(e.c), by = CARD[e.by], a = tb.node(e.by) ? screenOf(e.by) : center();
      say(`${by.name} défausse ${name}`, 1 - Math.max(0, p));
      tb.node(e.c)?.classList.add('marked'); await wait(300);
      fx.strike(a, q, by.fam); buzz(40); await wait(130); tb.shatter(e.c); shake(10); pop(name, { x: q.x, y: q.y - 46 }, 'minus'); await wait(420); await tb.render(s, { d: 260 }); hud(s); break;
    }
    case 'steal': {
      const q = screenOf(e.c); say(`${who(1 - e.from)} ${e.from ? 'prenez' : 'prend'} ${name}`, 1 - e.from);
      tb.node(e.c)?.classList.add('marked'); fx.stream(tb.node(e.by) ? screenOf(e.by) : center(), q, fx.COLORS[CARD[e.by].fam], 20, 0.45); await wait(460);
      tb.node(e.c)?.classList.remove('marked'); tb.render(s, { d: 620 }); await wait(620); const z = screenOf(e.c); fx.ring(z.x, z.y, fx.COLORS.legende, 90); pop(name, { x: z.x, y: z.y - 50 }, 'name'); await wait(300); break;
    }
    case 'rob': {
      const a = tb.handPos(1 - p), b = tb.handPos(p); say(`${who(p)} ${p ? 'vole' : 'volez'} ${e.cards.length} carte${e.cards.length > 1 ? 's' : ''}`, p);
      fx.stream(b, a, '#ff5a5a', 14, 0.35); await wait(330); tb.render(s, { d: 620 }); hud(s); pop(`${e.cards.length} carte${e.cards.length > 1 ? 's' : ''} volée${e.cards.length > 1 ? 's' : ''}`, center(), 'name'); await wait(720); break;
    }
    case 'drop': {
      if (e.why === 'limit') { tb.render(s, { d: 260 }); hud(s); await wait(200); break; }
      const q = tb.handPos(p), z = CARD[e.why].id === 'dieu-zeus'; say(`${who(p)} ${p ? 'défausse' : 'défaussez'} ${e.cards.length} carte${e.cards.length > 1 ? 's' : ''}`, p);
      if (z) { for (let i = 0; i < 5; i++) fx.bolt(q.x + (i - 2) * 60, p ? innerHeight * 0.5 : -20, q.x + (i - 2) * 26, q.y, '#9fd8ff', 0.4, i * 0.05); fx.flash('#cfeaff', 0.3, 0.4); } else fx.burst(q.x, q.y, fx.COLORS[['terre', 'eau', 'air', 'feu', 'foudre', 'sleeve'][CARD[e.cards[0]].el]] || '#fff', 50, { speed: 320 });
      shake(8); await wait(200); tb.render(s, { d: 420 }); hud(s); pop(`-${e.cards.length} carte${e.cards.length > 1 ? 's' : ''}`, { x: q.x, y: q.y + (p ? 40 : -60) }, 'minus'); await wait(520); break;
    }
    case 'swap': say('Les mains sont échangées', p); tb.render(s, { d: 800 }); hud(s); pop('Échange des mains', center(), 'name'); await wait(950); break;
    case 'again': pop('Rejouez !', { x: innerWidth / 2, y: innerHeight * (p ? 0.28 : 0.66) }, 'again'); hud(s); await wait(520); break;
    case 'skip': { const q = p ? { x: innerWidth / 2, y: innerHeight * 0.2 } : { x: innerWidth / 2, y: innerHeight * 0.74 }; pop('<img src="assets/cards/sm/sablier.webp" alt=""><span>Passe son prochain tour</span>', q, 'glasspop', 1200); hud(s); say(`${who(p)} ${p ? 'passera' : 'passerez'} un tour`, p); await wait(900); break; }
    case 'skipped': say(`${who(p)} ${p ? 'passe' : 'passez'} ce tour`, p); await banner(`<img src="assets/cards/sm/sablier.webp" alt="">${who(p)} ${p ? 'passe' : 'passez'} ce tour`, 'foe', 900); hud(s); break;
    case 'flush': {
      const q = e.which === 'M' ? { x: innerWidth / 2, y: tb.toScreen({ x: 0, y: tb.Z.myth.y + 60 }).y } : { x: innerWidth / 2, y: tb.toScreen({ x: 0, y: tb.Z.elem.y + tb.Z.elem.h / 2 }).y };
      say(`La rivière ${e.which === 'M' ? 'Mythologie' : 'Éléments'} est remplacée`, -1); fx.ring(q.x, q.y, '#ffb45a', 260, 0.7); fx.burst(q.x, q.y, '#ffb45a', 40, { speed: 420 }); shake(6); tb.render(s, { d: 420 }); await wait(460); break;
    }
    case 'stuck': toast('Plus personne ne peut payer : la rivière est renouvelée.'); await wait(700); break;
    case 'sleeve': await showSleeve(e, s); break;
    case 'blocked': { const q = { x: innerWidth / 2, y: innerHeight * (p ? 0.2 : 0.66) }; fx.ring(q.x, q.y, '#7fd0ff', 120); pop('<i class="ishield"></i>Protégé !', q, 'name'); say(`${who(p)} ${p ? 'est' : 'êtes'} protégé${p ? '' : 's'}`, p); await wait(700); break; }
    case 'nothing': pop('Sans effet', { x: innerWidth / 2, y: innerHeight * 0.5 }, 'mute', 700); await wait(420); break;
    case 'moon': document.body.classList.add('moon'); fx.setAmbient(AMB.moon); fx.flash('#ff1a2a', 0.9, 0.6); say('La Lune de Sang se lève', -1); buzz([40, 60, 90]); await cine(LUNE, 'Lune de Sang', 'Le Monde sombre dans les ténèbres. La Fin des Temps approche…', 2400); break;
    case 'kere': document.body.classList.add('moon'); fx.doom(); shake(20); buzz([90, 50, 160]); say('La Kère du Chaos met fin à la partie', -1); await cine(KERE, 'Kère du Chaos', 'C’est la Fin des Temps !', 2600); break;
    default:
  }
}

// ---------- Fin de partie ----------
function finale() {
  const k = token, { scores: [a, b], winner } = G.over, win = winner === 0;
  if (winner >= 0) { (win ? stats.w : stats.l)[level]++; if (win) stats.best = Math.max(stats.best, a.total); saveStats(); }
  const row = (t, x, y) => `<tr><th>${t}</th><td>${x}</td><td>${y}</td></tr>`;
  const d = el(`finale ${win ? 'win' : winner < 0 ? 'draw' : 'loss'}`, `<div class="fin"><h1>${win ? 'Victoire' : winner < 0 ? 'Égalité' : 'Défaite'}</h1><p>${win ? 'Vous êtes le favori des dieux.' : winner < 0 ? 'Les dieux n’ont pas tranché.' : `${who(1)} a gagné la faveur des dieux.`}</p>
    <table><tr><td></td><th>Vous</th><th>${who(1)}</th></tr>${row('Drachmes', a.coins, b.coins)}${row('Domaines', `+${a.domPts}`, `+${b.domPts}`)}${row('Sleeves divines', `+${a.slPts}`, `+${b.slPts}`)}${row('Poisons', `+${a.poison}`, `+${b.poison}`)}
    <tr class="tot"><th>Total</th><td>${a.total}</td><td>${b.total}</td></tr></table><div class="acts"><button class="btn gold" id="f-again">Rejouer</button><button class="btn" id="f-board">Voir les royaumes</button><button class="btn ghostbtn" id="f-home">Accueil</button></div></div>`);
  $('#overlay').append(d);
  d.querySelectorAll('tr').forEach((r, i) => { r.style.animationDelay = `${0.3 + i * 0.22}s`; });
  if (win) setTimeout(() => k === token && fx.victory(), 1300);
  $('#f-again').onclick = () => { d.remove(); start(newGame(seed(), { len: opts.len, replay: opts.replay }), level); };
  $('#f-home').onclick = () => { d.remove(); home(); };
  $('#f-board').onclick = () => realm(0);
}
const seed = () => (Math.random() * 2 ** 31) | 0;

// ---------- Panneaux ----------
function realm(p) {
  const pl = G.p[p], n = pips(pl), o = pips(G.p[1 - p]), sc = score(G, p), box = el('realm');
  const fams = ['dieu', 'titan', 'heros', 'creature', 'legende', 'domaine', 'site', 'divin', 'event'];
  const cards = pl.board.slice().sort((x, y) => fams.indexOf(CARD[x.c].fam) - fams.indexOf(CARD[y.c].fam));
  box.innerHTML = `<div class="tabs"><button class="${p ? '' : 'on'}" data-p="0">Vous</button><button class="${p ? 'on' : ''}" data-p="1">${who(1)}</button></div>
    <div class="maj">${[0, 1, 2, 3, 4].map((e) => `<span class="${n[e] > o[e] ? 'lead' : ''}">${medal(e)}<b>${n[e]}</b><small>contre ${o[e]}</small></span>`).join('')}</div>
    <p class="sub">Si la partie s’arrêtait maintenant : <b>${sc.total} Drachmes</b>${sc.domPts ? `, dont ${sc.domPts} de Domaines` : ''}${sc.slPts ? `, ${sc.slPts} de sleeves divines` : ''}${p === 0 && sc.poison ? ', 20 de Poisons' : ''}.</p>
    ${cards.length ? `<div class="grid">${cards.map((b) => tile(b.c, { sleeve: b.s, label: b.g !== null && b.g !== undefined ? `Protège ${CARD[b.g].name}` : '' })).join('')}</div>` : '<p class="sub">Aucune carte vénérée pour l’instant.</p>'}`;
  const sh = sheet(p ? `Royaume de ${who(1)}` : 'Votre royaume', box);
  box.querySelectorAll('.tabs button').forEach((b) => { b.onclick = () => { sh.close(); realm(+b.dataset.p); }; });
  box.querySelectorAll('.tile').forEach((t) => { t.onclick = () => {
    const c = +t.dataset.c, b = pl.board.find((x) => x.c === c), mine = p === 0 && !busy && actor(G) === 0 && !G.pend && !G.over;
    inspect(c, { sleeve: b.s, actions: CARD[c].guard && mine && guardable(pl).length > 1 ? [{ label: 'Changer la protection', fn: async () => {
      const on = await pick({ title: CARD[c].name, sub: 'Quel Allié protéger ?', cards: guardable(pl).map((x) => ({ c: x.c, sleeve: x.s })), ok: 'Protéger', skip: 'Annuler' });
      if (on !== null && setGuard(G, 0, c, on)) { saveGame(G, level); tb.render(G, { d: 0 }); refreshHi(); sh.close(); realm(0); }
    } }] : [] });
  }; });
}
function discard() {
  const b = el('', G.xM.length ? `<div class="grid">${G.xM.slice().reverse().map((c) => tile(c)).join('')}</div>` : '<p class="sub">La défausse Mythologie est vide.</p>');
  sheet('Défausse Mythologie', b); b.querySelectorAll('.tile').forEach((t) => { t.onclick = () => inspect(+t.dataset.c); });
}
function menu() {
  const b = el('choose'), sh = sheet('Pause', b), add = (l, f, c = '') => { const x = el(`btn wide ${c}`, l, 'button'); x.onclick = () => { sh.close(); f(); }; b.append(x); };
  add('Reprendre', () => {}, 'gold'); add('Historique', history); add('Règles', rules); add('Options', options); add('Quitter vers l’accueil', home, 'ghostbtn');
}
function history() { sheet('Historique', `<ol class="log">${logs.slice().reverse().map((l) => `<li class="p${l.p}">${l.t}</li>`).join('') || '<li>Rien pour l’instant.</li>'}</ol>`); }
function rules() { sheet('Règles du jeu', `<div class="rules">${RULES}</div>`, { cls: 'parch' }); }
function options() {
  const O = [['fast', 'Animations rapides', 'Réduit la durée des mises en scène.'], ['low', 'Effets allégés', 'Moins de particules, sans secousses : utile sur un téléphone ancien.'], ['vibrate', 'Vibrations', 'Sur les appareils compatibles.'],
    ['replay', 'Variante « Rejouez »', 'Lion de Némée, Andromède, Cassandre et Biche de Cérynie donnent une action, comme leur pictogramme. Par défaut, le texte de la carte fait foi. S’applique à la prochaine partie.']];
  const b = el('optlist', O.map(([k, t, s]) => `<label><span><b>${t}</b><small>${s}</small></span><input type="checkbox" role="switch" data-k="${k}" ${opts[k] ? 'checked' : ''}></label>`).join(''));
  b.onchange = (e) => { opts[e.target.dataset.k] = e.target.checked; saveOpts(); applyOpts(); };
  sheet('Options', b);
}
function applyOpts() { speed.k = opts.fast ? 0.55 : 1; fx.setLow(opts.low); document.body.classList.toggle('low', opts.low); }
function collection() {
  const groups = [['dieu', 'Dieux'], ['heros', 'Héros'], ['creature', 'Créatures'], ['legende', 'Légendes'], ['titan', 'Titans'], ['domaine', 'Domaines'], ['site', 'Cités'], ['divin', 'Éléments divins'], ['poison', 'Poisons'], ['event', 'Événements'], ['sleeve', 'Sleeves']];
  const seen = new Set(), uniq = [...MYTH, ...SLEEVES].filter((c) => !seen.has(CARD[c].id) && seen.add(CARD[c].id));
  const b = el('coll', `<div class="chips">${groups.map(([f, n], i) => `<button data-f="${f}" class="${i ? '' : 'on'}">${n}</button>`).join('')}</div><div class="grid"></div>`);
  const show2 = (f) => { b.querySelectorAll('.chips button').forEach((x) => x.classList.toggle('on', x.dataset.f === f)); $('.grid', b).innerHTML = uniq.filter((c) => CARD[c].fam === f).map((c) => tile(c, { label: CARD[c].name })).join(''); b.querySelectorAll('.tile').forEach((t) => { t.onclick = () => inspect(+t.dataset.c); }); };
  b.querySelectorAll('.chips button').forEach((x) => { x.onclick = () => show2(x.dataset.f); });
  show2('dieu'); sheet('Collection', b, { cls: 'tall' });
}
function coach() {
  sheet('Votre premier tour', `<div class="rules dark"><p>Vous faites <b>une seule action</b> par tour :</p><ul><li><b>Piocher</b> : touchez un élément de la rivière, puis un second. Une Foudre ou une Sleeve bonus compte pour toute l’action.</li><li><b>Vénérer</b> : touchez une carte entourée d’or, ou glissez-la vers votre jeu.</li><li><b>Sleever</b> : payez une sleeve en Drachmes pour protéger un de vos personnages.</li></ul><p>Maintenez le doigt sur une carte pour la lire en grand. Le joueur qui a le plus de Drachmes quand la Kère du Chaos apparaît gagne.</p></div>`);
}
function setup() {
  const b = el('setup');
  const draw = () => {
    b.innerHTML = `<h4>Adversaire</h4><div class="bots">${BOTS.map((x, i) => `<button data-l="${i}" class="${opts.level === i ? 'on' : ''}"><span class="pf" style="background-image:url(assets/cards/sm/${x.img}.webp)"></span><b>${x.lvl}</b><small>${x.rank}</small></button>`).join('')}</div><p class="sub">${BOTS[opts.level].txt}</p>
    <h4>Durée</h4><div class="seg">${Object.keys(LENGTHS).map((k) => `<button data-len="${k}" class="${opts.len === k ? 'on' : ''}">${{ courte: 'Courte', normale: 'Normale', complete: 'Complète' }[k]}</button>`).join('')}</div><p class="sub">${{ courte: 'Environ 40 % de la pioche Mythologie.', normale: 'Environ deux tiers de la pioche Mythologie.', complete: 'Toutes les cartes, comme dans le livret.' }[opts.len]}</p><button class="btn gold wide" id="go">Commencer</button>`;
    b.querySelectorAll('[data-l]').forEach((x) => { x.onclick = () => { opts.level = +x.dataset.l; saveOpts(); draw(); }; });
    b.querySelectorAll('[data-len]').forEach((x) => { x.onclick = () => { opts.len = x.dataset.len; saveOpts(); draw(); }; });
    $('#go', b).onclick = () => { sh.close(); start(newGame(seed(), { len: opts.len, replay: opts.replay }), opts.level); };
  };
  const sh = sheet('Nouvelle partie', b); draw();
}
function show(k) { document.body.dataset.screen = k; }
function home() {
  token++; G = null; closePreview(); $('#overlay').innerHTML = ''; $('#heroes').innerHTML = ''; dim(false);
  document.body.classList.remove('moon'); show('home'); fx.setAmbient(AMB.home);
  const g = loadGame(); $('#b-cont').hidden = !g;
  const w = stats.w.reduce((a, b) => a + b, 0), l = stats.l.reduce((a, b) => a + b, 0);
  $('#record').textContent = w + l ? `${w} victoire${w > 1 ? 's' : ''}, ${l} défaite${l > 1 ? 's' : ''}${stats.best ? `, record ${stats.best} Drachmes` : ''}` : '';
}

// ---------- Démarrage ----------
function boot() {
  fx.init($('#fx')); applyOpts(); initWorker(); gestures();
  $('#b-new').onclick = setup; $('#b-coll').onclick = collection; $('#b-rules').onclick = rules; $('#b-opts').onclick = options;
  $('#b-cont').onclick = () => { const g = loadGame(); if (g) start(g.s, g.level); };
  $('#b-menu').onclick = menu; $('#b-realm').onclick = () => realm(0); $('#opp-face').onclick = () => realm(1);
  addEventListener('resize', () => { if (G) tb.resize(); });
  home();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => setTimeout(() => r.active?.postMessage('warm'), 2500)).catch(() => {});
}
// accès réservé aux tests automatiques
window.__gs = { get G() { return G; }, get busy() { return busy; }, start, newGame, step, speed, opts, legal, think, load: (s) => { G = s; } };
boot();
