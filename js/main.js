import { CARD, EL_NAME, MYTH, SLEEVES, LUNE, KERE, SLEEVE, isAlly, costText } from './cards.js';
import { newGame, clone, apply, legal, actor, withEvents, payment, choices, sleevable, setGuard, score, pips, guardable, canBonus, poisonSet, LENGTHS } from './engine.js';
import * as fx from './fx.js';
import * as tb from './table.js';
import { inspect, closePreview, sheet, tile, pick, choose, banner, pop, toast, medal } from './ui.js';
import { opts, stats, saveOpts, saveStats, saveGame, clearGame, loadGame } from './store.js';
import { RULES, READ, SYMBOLS } from './rules.js';
import { think } from './ai.js';
import { scene, STEPS, moves } from './tuto.js';
import { guide, nbsp, clear as unguide } from './guide.js';

const { T, wait, el, img, cut, hasCut, screenOf, speed } = tb;
const $ = (q, r = document) => r.querySelector(q);
export const BOTS = [
  { name: 'Ulysse', lvl: 'Facile', rank: 'Mortel', img: 'heros-ulysse', txt: 'Il débute, se trompe souvent et ne vous gêne guère.' },
  { name: 'Héraclès', lvl: 'Moyen', rank: 'Héros', img: 'heros-heracles', txt: 'Il vise les bonnes cartes et sait quand vous attaquer.' },
  { name: 'Zeus', lvl: 'Difficile', rank: 'Olympien', img: 'dieu-zeus', txt: 'Il anticipe plusieurs tours et ne laisse rien passer.' },
];
let dropAt = null, tour = -1; // tour : étape du tutoriel, -1 hors tutoriel
let G = null, level = 1, busy = true, token = 0, logs = [], shown = [0, 0], worker = null, jobs = new Map(), jobId = 0;
const say = (t, p) => { logs.push({ t, p }); if (logs.length > 120) logs.shift(); };
const who = (p) => (p ? BOTS[level].name : 'Vous');
const buzz = (ms) => { if (opts.vibrate) navigator.vibrate?.(ms); };
/** Coup de caméra : la table recule, tremble et se recale. */
function shake(n) {
  if (opts.low || n < 1) return;
  const k = [{ transform: `scale(${1 + n * 0.0042})` }]; for (let i = 1; i < 10; i++) { const f = n * (1 - i / 10) ** 1.4; k.push({ transform: `translate(${(Math.random() - 0.5) * 2 * f}px,${(Math.random() - 0.5) * 2 * f}px) rotate(${(Math.random() - 0.5) * f * 0.07}deg) scale(${1 + f * 0.0042})` }); }
  k.push({ transform: 'none' }); for (const q of ['#stage', '#heroes']) $(q).animate(k, { duration: 260 + n * 16 }); if (n > 6) buzz(Math.min(60, n * 4));
}
/** Deux images en négatif au moment de l'impact. */
function inkFlash(ms = 85) { if (!opts.flash || opts.low) return; document.body.classList.add('inkflash'); setTimeout(() => document.body.classList.remove('inkflash'), ms); }
const skin = (n, pal) => { pal.forEach((c, i) => n.style.setProperty(`--p${i}`, c)); return n; };
const EP = ['terre', 'eau', 'air', 'feu', 'foudre', 'or'], elPal = (c) => fx.PAL[EP[CARD[c].el]] || fx.PAL.or;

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
function start(s, lvl, fresh = false, lesson = false) {
  unguide(); tour = lesson ? 0 : -1; G = s; level = lvl; token++; logs = []; shown = [s.p[0].coins, s.p[1].coins];
  document.body.classList.toggle('moon', s.moon);
  $('#focus')?.remove(); show('game'); hold();
  $('#opp-name').innerHTML = `${BOTS[level].name}<small>${BOTS[level].lvl}</small>`;
  $('#opp-face i').style.backgroundImage = `url(assets/cards/sm/${BOTS[level].img}.webp)`;
  tb.mount($('#table')); tb.resize();
  fx.setAmbient(s.moon ? AMB.moon : AMB.game);
  busy = true;
  const k = token;
  hud(G);
  (fresh ? versus() : Promise.resolve()).then(() => (k === token ? tb.render(G, { d: 520, stagger: 60 }) : 0)).then(async () => { if (k !== token) return; hud(G); await banner(lesson ? 'Tutoriel' : G.turn ? `${who(1)} commence` : 'À vous de jouer', G.turn ? 'foe' : '', 700); next(k); });
}
const AMB = {
  home: { rate: 16, pal: [fx.PAL.feu, fx.PAL.or, fx.PAL.zeus] }, game: { rate: 4, pal: [fx.PAL.or, fx.PAL.azur, fx.PAL.or] }, moon: { rate: 14, pal: [fx.PAL.titan, fx.PAL.feu, fx.PAL.sang] },
};
/** Entrée en scène de l'adversaire. */
async function versus() {
  const b = BOTS[level], pal = fx.PAL[['azur', 'or', 'zeus'][level]], W = innerWidth, H = innerHeight;
  const o = skin(el('versus', `<img src="${cut(b.img)}" alt=""><div class="cap poster"><i class="stroke"></i><h2 style="--len:${b.name.length}">${letters(b.name)}</h2><p>${b.rank}, niveau ${b.lvl.toLowerCase()}</p></div>`), pal);
  dim(true); await loaded(cut(b.img), 700); $('#heroes').append(o);
  const X = center().x, Y = H * (land() ? 0.5 : 0.4);
  fx.blot(X, Y, pal, land() ? H * 0.9 : Math.max(W * 0.72, H * 0.36), 1.9); fx.sunrays(X, Y, pal, H * 0.6, 1.9, 0.3, 0.8); setTimeout(() => { if (level === 2) fx.homeBolt(X + H * 0.05, H * 0.34); fx.shock(X, Y, pal, H * 0.3, 0.5); fx.shards(X, Y, pal, 18); shake(7); }, T(190));
  await Promise.race([wait(1650), new Promise((r) => { o.onclick = r; $('#dim').onclick = r; })]);
  o.classList.add('leave'); dim(false); setTimeout(() => o.remove(), 300); await wait(160);
}

/** Le joueur lit une carte ou un panneau : la partie l'attend. */
const reading = () => !!(tb.focused() || $('#overlay .inspect:not(.out), #overlay .sheetwrap:not(.out):not([hidden])'));
async function calm(k) { while (k === token && reading()) await new Promise((r) => setTimeout(r, 90)); }
/** Coup du joueur : ignoré si ce n'est plus à lui de décider. */
const act = (m) => {
  if (busy || !G || G.over || actor(G) !== 0) return;
  if (legal(G).some((l) => ['t', 'c', 'on', 'any', 'm'].every((q) => l[q] === m[q]))) step(m); // un choix périmé reste sans effet
};
async function step(m) {
  const k = token, evs = [], keep = G.pend?.k === 'discard'; // la main reste ouverte tant qu'il faut défausser
  if (!keep) unfocus();
  unguide(); busy = true; hint(''); tb.highlight(G, null); closePreview();
  withEvents((e, s) => { evs.push([e, clone(s)]); }, () => apply(G, m));
  if (tour < 0) { if (G.over) clearGame(); else saveGame(G, level); }
  for (const [e, s] of evs) { if (!keep) await calm(k); if (k !== token) return; s.opt = G.opt; await play(e, s); }
  if (k === token && keep && G.pend?.k !== 'discard') unfocus();
  if (k !== token) return;
  speed.k = opts.fast ? 0.55 : 1;
  if (!G.over) { await tb.render(G, { d: 160, stagger: 0 }); hud(G); }
  next(k);
}
async function next(k) {
  if (k !== token) return;
  if (G.over) { finale(); return; }
  if (tour >= 0) { lesson(k); return; }
  if (actor(G) === 1) {
    hint(`${who(1)} réfléchit…`, 'foe'); $('#stage').dataset.turn = '1';
    const t0 = performance.now(), m = await botMove(G);
    const rest = T(G.pend ? 250 : 520) - (performance.now() - t0);
    if (rest > 0) await new Promise((r) => setTimeout(r, rest));
    await calm(k);
    if (k === token) step(m);
    return;
  }
  $('#stage').dataset.turn = '0';
  prompt();
}

// ---------- Tutoriel ----------
/** Joue l'étape suivante : explication, geste attendu du joueur, ou coup d'Ulysse. */
async function lesson(k) {
  const n = tour++, st = STEPS[n], talk = STEPS.filter((x) => !x.foe), at = talk.indexOf(st) + 1;
  if (st.foe) {
    hint(`${who(1)} réfléchit…`, 'foe'); $('#stage').dataset.turn = '1'; await wait(G.pend ? 250 : 650);
    if (k === token) step(moves(G, st.foe)[0]);
    return;
  }
  $('#stage').dataset.turn = '0'; hint('');
  if (!st.do) { await guide(st, at, talk.length); if (k === token) lesson(k); return; }
  prompt(); hint(''); guide(st, at, talk.length, moves(G, st.do));
}
const learn = () => { opts.seen = true; saveOpts(); start(scene(), 0, false, true); };

// ---------- Décisions du joueur ----------
const srcName = () => (G.pend?.c !== undefined ? CARD[G.pend.c].name : '');
async function prompt() {
  const d = G.pend, k = token;
  busy = false;
  if (!d) {
    const l = legal(G);
    if (l[0].t === 'pass') { toast('Aucune action possible : vous passez.'); act(l[0]); return; }
    tb.highlight(G, true); renew();
    hint(G.acts > 1 ? 'Encore une action !' : 'Piochez, vénérez ou sleevez', 'go');
    return;
  }
  const set = new Set(choices(G));
  const P = (o) => pick(o).then((c) => { if (k === token) act(c === null ? { t: 'skip' } : { t: 'pick', c }); });
  const S = (c) => { const b = [...G.p[0].board, ...G.p[1].board].find((x) => x.c === c); return { c, sleeve: b?.s ?? null }; };
  switch (d.k) {
    case 'take2': tb.highlight(G, set); hint('Prenez un second élément', 'go'); break;
    case 'elemRiver': tb.highlight(G, set); hint(`${srcName()} : prenez un élément`, 'go'); break;
    case 'allyRiver': tb.highlight(G, set); hint(`${srcName()} : choisissez un Allié`, 'go'); break;
    case 'legendRiver': tb.highlight(G, set); hint(`${srcName()} : Légende à défausser`, 'go'); break;
    case 'discard': tb.highlight(G, set); zone('h'); hint(`Main pleine : défaussez ${G.p[0].hand.length - 7}`, 'warn'); break;
    case 'hades': {
      const m = await choose({ title: 'Hadès', sub: 'Que réclamez-vous aux Enfers ?', options: [{ v: 'god', label: 'Ressusciter un Dieu', cls: 'gold' }, { v: 'ally', label: 'Choisir deux Alliés dans la pioche', cls: 'gold' }] });
      if (k === token) act({ t: 'mode', m }); break;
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
      const c = await pick({ title: 'Sleevez !', sub: d.must ? 'Votre Sleeve bonus se joue tout de suite : choisissez une sleeve gratuite.' : 'Choisissez une sleeve gratuite dans la rivière.', cards: G.rS.filter((x) => x !== null).map(S), ok: 'Choisir', skip: d.must ? null : 'Renoncer' });
      if (k !== token) return;
      if (c === null) { act({ t: 'skip' }); return; }
      const on = await target(c, false); if (k === token) act({ t: 'sleeve', c, on });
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
  act(d.any ? { t: 'ven', c, any } : { t: 'ven', c });
}
async function buySleeve(c) {
  const k = token, on = await target(c);
  if (k !== token) return;
  if (on === null) { tb.render(G, { d: 200 }); return; }
  act({ t: 'sleeve', c, on });
}
const NOBONUS = 'Une Sleeve bonus se joue aussitôt : il vous faut un personnage sans sleeve.';
/** Cartes voisines de c, dans l'ordre où on les voit : on passe de l'une à l'autre en balayant. */
function siblings(c) {
  const f = tb.focused(), z = tb.node(c)?.dataset.zone;
  if (z === 'rM' || z === 'rS' || z === 'rE') return G[z].filter((x) => x !== null);
  if (f || z === 'h' || z === 'bM' || z === 'bO') return [...document.querySelectorAll(`#table .card[data-zone="${z}"]`)].sort((a, b) => a.style.zIndex - b.style.zIndex).map((n) => +n.dataset.c);
  return [c];
}
let open = null; // carte du plateau affichée en grand
const renew = () => { if (open !== null && $('#overlay .inspect:not(.out)')) show1(open); };
/** Ouvre une carte du plateau en grand, avec ce que l'on peut en faire maintenant. */
function show1(c) {
  const n = tb.node(c), z = n?.dataset.zone; if (!z || z === 'hO') return;
  const d = CARD[c], mine = !busy && actor(G) === 0 && !G.over, pend = G.pend, me = G.p[0], ready = mine && !pend, list = siblings(c);
  const o = { have: z === 'rM' ? me : null, actions: [], onclose: () => { open = null; } };
  const b = [...me.board, ...G.p[1].board].find((x) => x.c === c); o.sleeve = b?.s ?? null;
  if (b && b.g !== null && b.g !== undefined) o.note = `Protège ${CARD[b.g].name}.`;
  if (mine && pend && z[0] !== 'b' && n.classList.contains('pick')) o.actions.push({ label: pend.k === 'legendRiver' || pend.k === 'discard' ? 'Défausser' : z === 'rE' ? 'Prendre' : 'Ajouter à mon jeu', cls: 'gold', fn: () => act({ t: 'pick', c }) });
  else if (z === 'rE' && ready) {
    const can = d.el !== SLEEVE || canBonus(G, 0);
    if (!can) o.note = NOBONUS;
    o.actions.push({ label: 'Prendre', cls: 'gold', off: !can, fn: () => act({ t: 'take', c }) });
  }
  else if (z === 'rM') {
    const can = d.any ? [0, 1, 2, 3, 4].some((e) => payment(me, d, e)) : !!payment(me, d);
    o.note = ready && !can ? (me.coins < (d.coin || 0) ? 'Il vous manque des Drachmes.' : 'Il vous manque des éléments.') : warn(d, ready);
    if (ready) o.actions.push({ label: 'Vénérer', cls: 'gold', off: !can, fn: () => buy(c) });
  } else if (z === 'rS') {
    const on = sleevable(me).length, can = on && me.coins >= d.price;
    o.note = ready && !on ? 'Vénérez d’abord un personnage à sleever.' : ready && !can ? 'Il vous manque des Drachmes.' : '';
    if (ready) o.actions.push({ label: 'Acquérir', cls: 'gold', off: !can, fn: () => buySleeve(c) });
  } else if (z === 'bM' && ready && d.guard && guardable(me).length > 1) o.actions.push({ label: 'Changer la protection', fn: async () => {
    const k = token, on = await pick({ title: d.name, sub: 'Quel Allié protéger ?', cards: guardable(me).map((x) => ({ c: x.c, sleeve: x.s })), ok: 'Protéger', skip: 'Annuler' });
    if (k === token && on !== null && setGuard(G, 0, c, on)) { if (tour < 0) saveGame(G, level); tb.render(G, { d: 0 }); refreshHi(); }
  } });
  if (list.length > 1 && !$('#guide')) o.nav = (k) => show1(list[(list.indexOf(c) + k + list.length) % list.length]);
  inspect(c, o); open = c;
}
function tap(c) {
  const n = tb.node(c), z = n?.dataset.zone; if (!z) return;
  if (z === 'hO') { toast(`${who(1)} a ${G.p[1].hand.length} carte${G.p[1].hand.length > 1 ? 's' : ''} en main.`); return; }
  const mine = !busy && actor(G) === 0, picked = mine && G.pend && n.classList.contains('pick');
  if (!tb.focused() && (z === 'h' || z === 'bM' || z === 'bO')) { zone(z); return; }
  if (picked && (z === 'rE' || z === 'h')) { act({ t: 'pick', c }); return; }
  if (z === 'rE' && mine && !G.pend) { if (CARD[c].el === SLEEVE && !canBonus(G, 0)) toast(NOBONUS); else act({ t: 'take', c }); return; }
  show1(c);
}

// ---------- Zone ramenée au centre : main ou royaume ----------
function unfocus() { $('#focus')?.remove(); tb.setFocus(null); }
/** Agrandit la main ('h'), votre royaume ('bM') ou celui de l'adversaire ('bO'). */
function zone(z) {
  if (!G) return;
  const p = z === 'bO' ? 1 : 0, hand = z === 'h', n = hand ? G.p[0].hand.length : G.p[p].board.length, over = !!G.over;
  const drop = G.pend?.k === 'discard' && !busy && actor(G) === 0;
  const tabs = [['h', 'Main', G.p[0].hand.length], ['bM', 'Royaume', G.p[0].board.length], ['bO', who(1), G.p[1].board.length]];
  let foot;
  if (hand) foot = `<p class="sub">${drop ? `<b>Main pleine.</b> Touchez ${G.p[0].hand.length - 7 > 1 ? `les ${G.p[0].hand.length - 7} cartes` : 'la carte'} à défausser.` : n ? 'Touchez une carte pour la lire.' : 'Votre main est vide.'}</p>${divins(G.p[0]).length ? `<p class="sub perms">${divins(G.p[0]).map(perm).join('')} en plus à chaque paiement</p>` : ''}`;
  else {
    const a = pips(G.p[p]), b = pips(G.p[1 - p]), sc = score(G, p), parts = [[sc.coins, 'Drachmes'], [sc.domPts, 'Domaines'], [sc.slPts, 'sleeves'], [sc.poison, 'Poisons']].filter((x, i) => x[0] || !i).map((x) => x.join(' ')).join(' + ');
    foot = `<div class="maj">${[0, 1, 2, 3, 4].map((e) => `<span class="${a[e] > b[e] ? 'lead' : ''}">${medal(e)}<b>${a[e]}</b><small>contre ${b[e]}</small></span>`).join('')}</div>
      <p class="sub">${over ? 'Total final' : 'Score si tout s’arrêtait là'} : <b>${sc.total}</b>${parts ? ` <small>(${parts})</small>` : ''}${poisonSet(G.p[p]).size ? ` <small>· ${poisonSet(G.p[p]).size} Poison${poisonSet(G.p[p]).size > 1 ? 's' : ''} sur 5</small>` : ''}</p>`;
  }
  $('#focus')?.remove();
  const f = el('', `<div class="tabs">${tabs.map(([k, t, c]) => `<button data-z="${k}" class="${k === z ? 'on' : ''}">${t} <i>${c}</i></button>`).join('')}</div>${n || hand ? '' : `<p class="none">${p ? `${who(1)} n’a encore aucune carte en jeu.` : 'Vous n’avez encore aucune carte en jeu.'}</p>`}<div class="foot">${foot}<button class="btn">${over ? 'Retour au score' : 'Fermer'}</button></div>`);
  f.id = 'focus'; $('#stage').append(f); hold();
  f.querySelectorAll('.tabs button').forEach((b) => { b.onclick = () => { if (b.dataset.z !== z) zone(b.dataset.z); }; });
  $('.foot .btn', f).onclick = shut;
  if (over) $('.finale')?.classList.add('aside');
  tb.setFocus(z).then(refreshHi);
}
/** Referme la zone agrandie. */
function shut() { unfocus(); $('.finale')?.classList.remove('aside'); refreshHi(); }

// ---------- Bouton retour du téléphone ----------
/** Garde une entrée d'historique d'avance tant qu'il y a quelque chose à refermer. */
const hold = () => { if (!history.state?.gs) try { history.pushState({ gs: 1 }, ''); } catch { /* page locale */ } };
function back() {
  const top = [...document.querySelectorAll('#overlay .inspect:not(.out), #overlay .sheetwrap:not(.out):not([hidden])')].pop();
  if (top?.classList.contains('inspect')) closePreview();
  else if (top) (top.querySelector('.x') || top.querySelector('[data-cancel]'))?.click();
  else if ($('#focus')) shut();
  else if ($('.finale')) $('#f-home').click();
  else if (G) menu();
}
function warn(d, act) { // prévient quand l'effet ne ferait rien
  if (!act) return '';
  const o = d.fx[0]?.[0], op = G.p[1];
  if (o === 'resurrect' && !G.xM.some((c) => CARD[c].fam === 'dieu')) return 'Aucun Dieu dans la défausse : l’effet serait perdu.';
  if (o === 'recover' && !choices(G, { p: 0, k: 'allyDiscard' }).length) return 'Aucune Créature ni Héros dans la défausse.';
  if (o === 'kill' && !choices(G, { p: 0, k: 'kill', what: d.fx[0][1], c: MYTH.find((c) => CARD[c] === d) }).length) return 'Aucune cible possible chez votre adversaire.';
  if (o === 'legendRiver' && !G.rM.some((c) => c !== null && CARD[c].fam === 'legende')) return 'Aucune Légende dans la rivière.';
  if (o === 'last' && !G.xM.length) return 'La défausse est vide.';
  if (o === 'stealAlly' && !op.board.some((b) => isAlly(b.c) && b.s === null)) return 'Votre adversaire n’a aucun Allié sans sleeve.';
  return '';
}

// ---------- Gestes : toucher, maintenir, glisser ----------
function gestures() {
  const t = $('#table');
  let g = null;
  t.addEventListener('pointerdown', (e) => {
    if (!G || (g && e.pointerId !== g.id)) return; // un second doigt ne dérange pas le premier
    if (busy && G && !G.over) speed.k = Math.min(speed.k, 0.32); // toucher l'écran accélère la mise en scène
    const n = e.target.closest('.card'); if (!n || n.classList.contains('down')) { if (tb.focused()) { shut(); return; }
      const z = tb.zoneAt(e.clientX, e.clientY);
      if (e.target.closest('.p-xM')) discard(); else if (z) zone(z); else fx.tapAt(e.clientX, e.clientY);
      return;
    }
    g = { n, c: +n.dataset.c, x: e.clientX, y: e.clientY, z: n.dataset.zone, drag: false, id: e.pointerId, t: setTimeout(() => { if (g && !g.drag) { const c = g.c; g = null; show1(c); } }, 420) };
  });
  t.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.drag && Math.hypot(dx, dy) > 10) {
      const ok = !busy && !tb.focused() && actor(G) === 0 && ((['rM', 'rS'].includes(g.z) && !G.pend) || (g.z === 'rE' && !G.pend) || (g.n.classList.contains('pick') && g.z[0] === 'r'));
      clearTimeout(g.t);
      if (!ok) { g = null; return; }
      g.drag = true; g.n.setPointerCapture?.(g.id); g.n.classList.add('drag'); $('#stage').classList.add('dropping'); g.n.style.transition = 'none'; g.n.style.zIndex = 200; g.lx = e.clientX; g.tx = e.clientX; g.ty = e.clientY; tb.auras(g.c);
    }
    if (g.drag) {
      const p = tb.pos(g.c), u = tb.stage.u, vx = Math.max(-18, Math.min(18, (e.clientX - g.lx) * 1.6)); g.lx = e.clientX;
      g.n.style.transform = `translate3d(${(p.x - p.w / 2) * u + dx}px,${(p.y - p.h / 2) * u + dy}px,0) rotate(${vx * 0.5}deg) scale(${g.z === 'rM' ? (tb.stage.land ? 0.62 : 0.8) : 1.15})`;
      if (Math.hypot(e.clientX - g.tx, e.clientY - g.ty) > 26) { g.tx = e.clientX; g.ty = e.clientY; fx.burst(e.clientX, e.clientY, fx.palOf(CARD[g.c]), 3, { speed: 90, size: 3.4, life: 0.5, g: 120 }); }
      $('#stage').classList.toggle('over', dropY(e));
    }
  });
  const dropY = (e, q = g) => (e.clientY - tb.stage.y) / tb.stage.u > tb.Z.me.y - 14 && e.clientY - q.y > 30;
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    clearTimeout(g.t); const q = g; g = null;
    if (!q.drag) { if (e.type === 'pointerup') tap(q.c); return; }
    q.n.classList.remove('drag'); $('#stage').classList.remove('dropping', 'over');
    const back = () => tb.render(G, { d: 240 }).then(() => refreshHi());
    if (e.type !== 'pointerup' || !dropY(e, q)) { back(); return; }
    const d = CARD[q.c];
    dropAt = { c: q.c, x: e.clientX, y: e.clientY };
    if (G.pend) { act({ t: 'pick', c: q.c }); return; }
    if (q.z === 'rE') act({ t: 'take', c: q.c });
    else if (q.z === 'rM') { if (q.n.classList.contains('can')) buy(q.c); else { back(); toast('Coût : ' + costText(d)); } } else if (q.n.classList.contains('can')) buySleeve(q.c); else { back(); toast(sleevable(G.p[0]).length ? `Coût : ${d.price} Drachmes` : 'Vénérez d’abord un personnage à sleever.'); }
  };
  t.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // évite le clic fantôme sur le panneau qui vient de s'ouvrir
  t.addEventListener('pointerup', end); t.addEventListener('pointercancel', end);
}
const refreshHi = () => { if (!busy && actor(G) === 0) tb.highlight(G, G.pend ? new Set(choices(G)) : true); };

// ---------- Bandeaux ----------
function hint(t, cls = '') { const h = $('#hint'); h.textContent = t; h.className = cls; }
function count(id, p, v) {
  const n = $(id), from = shown[p]; shown[p] = v;
  if (from === v) { n.textContent = v; return; }
  const t0 = performance.now(), d = T(420), f = (t) => { const k = Math.min(1, (t - t0) / d); n.textContent = Math.round(from + (v - from) * k); if (k < 1 && shown[p] === v) requestAnimationFrame(f); };
  n.parentElement.animate([{ transform: 'scale(1.28)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,1.6,.4,1)' });
  requestAnimationFrame(f);
}
/** Éléments garantis par les Éléments divins du joueur, et leur pastille ∞. */
const divins = (pl) => pl.board.filter((b) => CARD[b.c].fam === 'divin').map((b) => CARD[b.c].el).sort();
const perm = (e) => `<span class="perm" data-el="${e}" title="${EL_NAME[e]} permanent">${medal(e)}<b>∞</b></span>`;
/** Montre quels Éléments divins viennent de payer une partie du coût. */
function free(e) {
  if (!e.free?.length) return;
  const names = e.free.map((c) => CARD[c].name).join(' et ');
  say(`${names} ${e.free.length > 1 ? 'offrent' : 'offre'} ${e.free.length} élément${e.free.length > 1 ? 's' : ''}`, e.p);
  if (!e.p) for (const c of e.free) { const n = $(`#perm [data-el="${CARD[c].el}"]`); if (!n) continue; n.classList.remove('used'); void n.offsetWidth; n.classList.add('used'); const r = n.getBoundingClientRect(); fx.shock(r.x + r.width / 2, r.y + r.height / 2, elPal(c), 50, 0.4); }
}
function hud(s) {
  count('#me-coins b', 0, s.p[0].coins); count('#opp-coins b', 1, s.p[1].coins);
  $('#opp-hand').textContent = s.p[1].hand.length;
  const pm = divins(s.p[0]); if ($('#perm').dataset.k !== pm.join()) { $('#perm').dataset.k = pm.join(); $('#perm').innerHTML = pm.map(perm).join(''); }
  $('#token').classList.toggle('foe', s.turn === 1); $('#token b').textContent = s.turn === 0 && s.acts > 1 ? s.acts : '';
  $('#stage').dataset.turn = s.turn;
  $('#opp-skip').hidden = !s.p[1].skip; $('#me-skip').hidden = !s.p[0].skip;
}

// ---------- Mise en scène ----------
const land = () => tb.isLand(), wide = () => Math.min(innerWidth, innerHeight * 2.3); // en paysage, la scène se joue à gauche et le texte à droite
const center = () => (land() ? { x: innerWidth / 2 - wide() * 0.2, y: innerHeight * 0.5 } : { x: innerWidth / 2, y: innerHeight * 0.42 });
function loaded(src, ms = 260) { return Promise.race([new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = src; }), new Promise((r) => setTimeout(r, ms))]); }
function hero(c, sleeve = null) { // grande carte flottante, alignée au départ sur la carte du plateau
  const d = CARD[c], w = land() ? innerHeight * 0.52 : Math.min(innerWidth * 0.58, innerHeight * 0.34), h = skin(el(`hero f-${d.fam} ${d.fam === 'sleeve' ? 'glass' : ''}`), fx.palOf(d));
  h.style.cssText += `;width:${w}px;height:${w * tb.RATIO}px`;
  h.innerHTML = `<div class="hc"><img src="${img(c)}" alt=""><img src="${img(c, 'lg')}" alt="">${hasCut(c) ? `<img class="pbg" src="${cut(d.id, '-bg')}" alt=""><img class="pcut" src="${cut(d.id)}" alt="">` : ''}${sleeve !== null ? `<img class="sv" src="${img(sleeve)}" alt="">` : ''}<div class="sheen"></div></div>`;
  $('#heroes').append(h);
  const at = (p, s, r = 0, z = 0) => `translate(${p.x - w / 2}px,${p.y - w * tb.RATIO / 2}px) perspective(900px) rotateY(${r}deg) rotateZ(${z}deg) scale(${s})`;
  const small = (c2) => { const p = tb.pos(c2); return (p?.w ? Math.min(p.w, p.h / tb.RATIO * 1.25) : 52) * tb.stage.u / w; };
  const run = (k, ms, easing) => h.animate(k.map((t) => (typeof t === 'string' ? { transform: t } : t)), { duration: T(ms), easing, fill: 'forwards' }).finished;
  return { h, w, at, small, run, go: (a, b, ms, easing = 'cubic-bezier(.2,.85,.25,1)') => run([a, b], ms, easing) };
}
const dim = (on) => $('#dim').classList.toggle('on', on);
const letters = (t) => `<span class="sr">${t}</span>${[...t].map((x, i) => `<b aria-hidden="true" style="--i:${i}">${x === ' ' ? '&nbsp;' : x}</b>`).join('')}`;
/** Nom de la carte peint au pinceau, avec son effet. */
function caption(d, y, pal, text, cls = '', name = d?.name) {
  const n = skin(el(`cap ${cls}`, `<i class="stroke"></i><h2 style="--len:${name.length}">${letters(name)}</h2>${text ? `<p>${text}</p>` : ''}`), pal);
  n.style.top = `${y}px`; $('#overlay').append(n);
  return () => { n.classList.add('out'); setTimeout(() => n.remove(), 200); };
}
/** Le personnage quitte sa carte et prend tout l'écran. */
function giant(c, H, mid) {
  const i = el('giant', '', 'img'); i.src = cut(CARD[c].id); if (!i.complete || !i.naturalWidth) return null;
  const W = land() ? mid.x * 2 : innerWidth, gw = land() ? innerHeight * 0.96 : Math.min(W * 1.12, innerHeight * 0.6), floor = innerHeight * (land() ? 1.01 : 0.645), r = 630 / 674 * H.w / gw, gh = gw * 640 / 630; i.style.width = `${gw}px`;
  const at = (x, y, s) => `translate(${x - gw / 2}px,${y - gh / 2}px) scale(${s})`, a = at(mid.x, mid.y - H.w * tb.RATIO / 2 + 328 / 1040 * H.w * tb.RATIO, r), b = at(W / 2, floor - gh / 2, 1), b2 = at(W / 2, floor - gh / 2 - 6, 1.035);
  $('#heroes').append(i);
  H.h.classList.add('empty');
  i.animate([{ transform: a }, { transform: at(W / 2, floor - gh / 2, 1.1), offset: 0.55, easing: 'ease-out' }, { transform: b }], { duration: T(340), easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
  const float = setTimeout(() => i.animate([{ transform: b }, { transform: b2 }], { duration: T(2200), easing: 'ease-out', fill: 'forwards' }), T(345));
  return async () => { clearTimeout(float); await i.animate([{ transform: b2 }, { transform: a }], { duration: T(230), easing: 'cubic-bezier(.6,0,.8,.4)', fill: 'forwards' }).finished; H.h.classList.remove('empty'); i.remove(); };
}
/** La carte prend de la hauteur, puis frappe la table. */
async function slam(H, c, mid, pal, hard = 1) {
  const to = screenOf(c), k = H.small(c);
  await H.run([H.at(mid, 1), H.at({ x: to.x, y: to.y - 20 }, k * 1.7, 0, to.x > mid.x ? 5 : -5)], 290, 'cubic-bezier(.45,.05,.5,1)');
  await H.run([H.at({ x: to.x, y: to.y - 20 }, k * 1.7, 0, to.x > mid.x ? 5 : -5), H.at(to, k)], 105, 'cubic-bezier(.7,0,1,.7)');
  tb.ghost(c, false); H.h.remove(); thud(c, pal, hard);
}
function thud(c, pal, hard = 1) {
  const q = screenOf(c), n = tb.node(c), p = tb.pos(c), u = tb.stage.u; if (!n || !p) return;
  fx.slam(q.x, q.y, p.w * u, p.h * u, pal, hard); shake(3 + hard * 4);
  for (const m of document.querySelectorAll(`#table .card[data-zone="${n.dataset.zone}"]`)) { if (m === n) continue; const a = screenOf(+m.dataset.c), dx = Math.sign(a.x - q.x), f = Math.max(0, 1 - Math.abs(a.x - q.x) / 260); $('.in', m).animate([{ transform: 'none' }, { transform: `translate(${dx * 9 * f}px,${-16 * f}px) rotate(${dx * 4 * f}deg)` }, { transform: 'none' }], { duration: 300, easing: 'ease-out' }); }
  $('.in', n).animate([{ transform: 'scale(1.06,.9)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,1.8,.4,1)' });
}

async function showVen(e, s) {
  const { c, p, paid } = e, d = CARD[c], pal = fx.palOf(d), mid = center(), from = dropAt?.c === c ? dropAt : screenOf(c);
  const big = (d.fam === 'dieu' || d.fam === 'titan') && hasCut(c); dropAt = null;
  const src = paid.map((x) => ({ from: p ? tb.handPos(1) : screenOf(x), el: CARD[x].el }));
  const H = hero(c), k0 = H.small(c);
  say(`${who(p)} ${p ? 'vénère' : 'vénérez'} ${d.name}`, p);
  dim(true); const pre = Promise.all([loaded(img(c, 'lg'), 500), hasCut(c) ? loaded(cut(d.id), 700) : 0]);
  tb.ghost(c, true); const nd = tb.node(c); if (nd) nd.style.opacity = 0;
  const stay = tb.render(s, { d: 380 }); tb.ghost(c, true); const n2 = tb.node(c); if (n2) { n2.style.opacity = ''; n2.classList.add('ghost'); }
  await H.run([H.at(from, k0), H.at({ x: (from.x + mid.x) / 2, y: Math.min(from.y, mid.y) - 20 }, 0.9, from.x > mid.x ? -26 : 26), H.at(mid, 1)], 400, 'cubic-bezier(.3,.7,.3,1)');
  if (src.length) { const t = fx.pay(src, mid, 0.56); H.h.classList.add('charge'); await wait(t * 1000 * 0.96); H.h.classList.remove('charge'); }
  await pre;
  const hold = p ? (big ? 1700 : 1250) : big ? 1350 : 640, text = p || big ? d.text : '';
  H.h.classList.add('hit'); if (big) inkFlash();
  fx.blot(mid.x, big && !land() ? innerHeight * 0.38 : mid.y, pal, big ? (land() ? innerHeight * 0.95 : Math.max(innerWidth * 0.78, innerHeight * 0.38)) : H.w * 1.25, (hold + 300) / 1000);
  shake(fx.signature(d, mid.x, mid.y)); fx.hitstop(big ? 90 : 45);
  const back = big ? giant(c, H, mid) : null; if (!back) H.h.classList.add('leap');
  const clear = caption(d, big ? innerHeight * 0.6 : mid.y + H.w * tb.RATIO / 2 - 8, pal, text, big ? 'poster' : '');
  await stay; hud(s);
  await wait(hold);
  clear(); dim(false); if (back) await back(); H.h.classList.remove('leap');
  if (tb.node(c)) { await slam(H, c, mid, pal, big ? 1.7 : 1); return; }
  const dst = d.fam === 'event' ? tb.toScreen(tb.pileOf(c, true)) : tb.handPos(p);
  await H.go(H.at(mid, 1), H.at(dst, 0.1, 0, 20), 330, 'cubic-bezier(.5,0,.7,1)');
  tb.ghost(c, false); H.h.remove(); fx.shock(dst.x, dst.y, pal, 60, 0.35);
}
async function showSleeve(e, s) {
  const { c, on, p } = e, d = CARD[c], mid = center(), A = hero(on), B = hero(c), pal = fx.PAL[EP[d.el]];
  say(`${who(p)} ${p ? 'sleeve' : 'sleevez'} ${CARD[on].name} avec ${d.name}`, p); dropAt = null;
  const fa = screenOf(on), fb = screenOf(c), kb = B.small(c), up = land() ? { x: mid.x + A.w * 1.2, y: mid.y } : { x: mid.x, y: mid.y - A.w * 1.75 };
  dim(true); tb.node(on)?.classList.add('ghost'); const n = tb.node(c); if (n) n.style.opacity = 0;
  tb.render(s, { d: 300 }); tb.node(on)?.classList.add('ghost'); n?.classList.add('gone');
  B.h.style.zIndex = 2;
  await Promise.all([A.go(A.at(fa, A.small(on)), A.at(mid, 1), 400), B.run([B.at(fb, kb), B.at(up, 1.02, 180), B.at(up, 1.02, 360)], 560, 'cubic-bezier(.3,.7,.3,1)')]);
  B.h.classList.remove('glass');
  await B.go(B.at(up, 1.02, 360), B.at(mid, 1, 360), 300, 'cubic-bezier(.7,0,.9,.6)');
  A.h.classList.add('hit'); B.h.classList.add('hit'); fx.hitstop(70); fx.blot(mid.x, mid.y, pal, A.w * 1.25, 1.5); fx.sealed(mid.x, mid.y, pal, A.w * 1.05); shake(9);
  const clear = caption(d, mid.y + A.w * tb.RATIO / 2 - 8, pal, `${CARD[on].name} gagne 2 ${EL_NAME[d.el]} et la protection des Dieux.`, '', d.god ? d.name : 'Sleevée !');
  hud(s);
  await wait(p ? 1100 : 900);
  clear(); dim(false); B.h.remove(); A.h.querySelector('.hc').insertAdjacentHTML('beforeend', `<img class="sv" src="${img(c)}" alt="">`);
  await slam(A, on, mid, pal, 1.1);
}
/** Grandes bascules de la partie : lune de sang, fin des temps. */
async function cine(kind, title, text, ms) {
  const o = skin(el(`cine ${kind}`, `<img class="disc" src="assets/ui/moon.webp" alt="">${kind === 'kere' ? `<img class="giant" src="${cut('evenement-kere')}" alt="">` : ''}`), fx.PAL.sang);
  dim(true); $('#heroes').append(o); const clear = caption(null, innerHeight * (kind === 'kere' ? 0.62 : 0.65), fx.PAL.sang, text, 'poster', title); await wait(ms); clear(); o.classList.add('leave'); dim(false); setTimeout(() => o.remove(), 500);
}

async function play(e, s) {
  const p = e.p, name = e.c !== undefined ? CARD[e.c].name : '';
  switch (e.t) {
    case 'turn': hud(s); await tb.render(s, { d: 160, stagger: 0 }); await banner(p ? `Tour de ${who(1)}` : 'À vous', p ? 'foe' : '', 420); break;
    case 'elem': {
      tb.render(s, { d: 330, stagger: 0 }); hud(s);
      if (e.src === 'river') say(`${who(p)} ${p ? 'prend' : 'prenez'} ${CARD[e.c].name}`, p);
      await wait(e.src === 'deck' ? 170 : 300);
      if (!p) { const q = screenOf(e.c); fx.shock(q.x, q.y, elPal(e.c), 46, 0.3, 0, 5); fx.burst(q.x, q.y, elPal(e.c), 9, { speed: 240, size: 4 }); }
      break;
    }
    case 'bonus': {
      say(`${who(p)} ${p ? 'pioche' : 'piochez'} une Sleeve bonus`, p); tb.render(s, { d: 330, stagger: 0 }); hud(s);
      const q = p ? { x: innerWidth / 2, y: innerHeight * 0.24 } : center(); fx.shock(q.x, q.y, fx.PAL.zeus, 120, 0.5); pop('Sleeve bonus !', q, 'name'); await wait(620); break;
    }
    case 'refill': tb.render(s, { d: 280 }); await wait(190); break;
    case 'ven': free(e); await showVen(e, s); break;
    case 'gain': {
      const to = tb.coinPos(p), a = tb.node(e.c) ? screenOf(e.c) : center();
      fx.coins(a, to, e.n); pop(`+${e.n}`, { x: a.x, y: a.y - 30 }, 'plus'); await wait(520); hud(s); fx.shock(to.x, to.y, fx.PAL.or, 40, 0.35); await wait(160); say(`${who(p)} ${p ? 'gagne' : 'gagnez'} ${e.n} Drachme${e.n > 1 ? 's' : ''}`, p); break;
    }
    case 'lose': {
      const q = tb.coinPos(p); if (e.n) { fx.spill(q.x, q.y, e.n); pop(`-${e.n}`, { x: q.x + 40, y: q.y + (p ? 34 : -34) }, 'minus'); shake(5); } hud(s); say(`${who(p)} ${p ? 'perd' : 'perdez'} ${e.n} Drachme${e.n > 1 ? 's' : ''}`, p); await wait(620); break;
    }
    case 'place': {
      say(`${who(p)} ${p ? 'ajoute' : 'ajoutez'} ${name}`, p);
      tb.render(s, { d: 520 }); await wait(520); const q = tb.node(e.c) ? screenOf(e.c) : tb.handPos(p);
      const pal = fx.palOf(CARD[e.c]); if (tb.node(e.c)) thud(e.c, pal, 1.1); else fx.shock(q.x, q.y, pal, 90); pop(name, { x: q.x, y: q.y - 50 }, 'name');
      if (e.god) { const m = center(), g = CARD[e.c]; shake(fx.signature(g, m.x, m.y)); const clear = caption(g, innerHeight * 0.6, pal, g.text, 'poster'); await wait(1000); clear(); } await wait(380); break;
    }
    case 'kill': {
      const q = screenOf(e.c), by = CARD[e.by], a = tb.node(e.by) ? screenOf(e.by) : center();
      say(`${by.name} défausse ${name}`, 1 - Math.max(0, p));
      tb.node(e.c)?.classList.add('marked'); await wait(300);
      fx.strike(a, q, by); inkFlash(70); fx.hitstop(80); buzz(40); await wait(130); const nk = tb.node(e.c); if (nk && !['titan', 'sleeve'].includes(by.fam) && fx.burn(tb.fullRect(e.c), $('.all', nk), fx.palOf(by))) { nk.classList.add('gone'); nk.style.opacity = 0; } else tb.shatter(e.c); shake(12); pop(name, { x: q.x, y: q.y - 46 }, 'minus'); await wait(420); await tb.render(s, { d: 260 }); hud(s); break;
    }
    case 'steal': {
      const q = screenOf(e.c); say(`${who(1 - e.from)} ${e.from ? 'prenez' : 'prend'} ${name}`, 1 - e.from);
      tb.node(e.c)?.classList.add('marked'); fx.stream(tb.node(e.by) ? screenOf(e.by) : center(), q, fx.palOf(CARD[e.by]), 14, 0.5); await wait(500);
      tb.node(e.c)?.classList.remove('marked'); tb.render(s, { d: 620 }); await wait(620); const z = screenOf(e.c); thud(e.c, fx.PAL.jade, 1); pop(name, { x: z.x, y: z.y - 50 }, 'name'); await wait(300); break;
    }
    case 'rob': {
      const a = tb.handPos(1 - p), b = tb.handPos(p); say(`${who(p)} ${p ? 'vole' : 'volez'} ${e.cards.length} carte${e.cards.length > 1 ? 's' : ''}`, p);
      fx.stream(b, a, fx.PAL.ares, 10, 0.4); await wait(330); tb.render(s, { d: 620 }); hud(s); pop(`${e.cards.length} carte${e.cards.length > 1 ? 's' : ''} volée${e.cards.length > 1 ? 's' : ''}`, center(), 'name'); await wait(720); break;
    }
    case 'drop': {
      if (e.why === 'limit') { tb.render(s, { d: 260 }); hud(s); await wait(200); break; }
      const q = tb.handPos(p), z = CARD[e.why].id === 'dieu-zeus'; say(`${who(p)} ${p ? 'défausse' : 'défaussez'} ${e.cards.length} carte${e.cards.length > 1 ? 's' : ''}`, p);
      if (z) { for (let i = 0; i < 5; i++) fx.bolt(q.x + (i - 2) * 60, p ? innerHeight * 0.5 : -20, q.x + (i - 2) * 26, q.y, fx.PAL.zeus, 0.45, i * 0.06, 11); fx.shock(q.x, q.y, fx.PAL.zeus, 170); } else { fx.shock(q.x, q.y, elPal(e.cards[0]), 130); fx.shards(q.x, q.y, elPal(e.cards[0]), 20, 480); }
      shake(8); await wait(200); tb.render(s, { d: 420 }); hud(s); pop(`-${e.cards.length} carte${e.cards.length > 1 ? 's' : ''}`, { x: q.x, y: q.y + (p ? 40 : -60) }, 'minus'); await wait(520); break;
    }
    case 'swap': say('Les mains sont échangées', p); tb.render(s, { d: 800 }); hud(s); pop('Échange des mains', center(), 'name'); await wait(950); break;
    case 'again': pop('Rejouez !', { x: innerWidth / 2, y: innerHeight * (p ? 0.28 : 0.66) }, 'again'); hud(s); await wait(520); break;
    case 'skip': { const q = p ? { x: innerWidth / 2, y: innerHeight * 0.2 } : { x: innerWidth / 2, y: innerHeight * 0.74 }; pop('<img src="assets/cards/sm/sablier.webp" alt=""><span>Passe son prochain tour</span>', q, 'glasspop', 1200); hud(s); say(`${who(p)} ${p ? 'passera' : 'passerez'} un tour`, p); await wait(900); break; }
    case 'skipped': say(`${who(p)} ${p ? 'passe' : 'passez'} ce tour`, p); await banner(`<img src="assets/cards/sm/sablier.webp" alt="">${who(p)} ${p ? 'passe' : 'passez'} ce tour`, 'foe', 900); hud(s); break;
    case 'flush': {
      const q = e.which === 'M' ? tb.toScreen(tb.Z.mid.M) : tb.toScreen(tb.Z.mid.E);
      say(`La rivière ${e.which === 'M' ? 'Mythologie' : 'Éléments'} est remplacée`, -1); fx.shock(q.x, q.y, fx.PAL.or, 260, 0.6); fx.gusts(fx.PAL.sable, 14, q.y - 70, q.y + 70); shake(6); tb.render(s, { d: 420 }); await wait(460); break;
    }
    case 'stuck': toast(e.why === 'stale' ? '10 tours sans y toucher : la rivière Mythologie est renouvelée.' : 'Plus personne ne peut payer : la rivière est renouvelée.'); await wait(700); break;
    case 'sleeve': await showSleeve(e, s); break;
    case 'blocked': { const q = { x: innerWidth / 2, y: innerHeight * (p ? 0.2 : 0.66) }; fx.shield(q.x, q.y, fx.PAL.azur, 130, 1, 24); fx.shock(q.x, q.y, fx.PAL.azur, 130, 0.5); pop('<i class="ishield"></i>Protégé !', q, 'name'); say(`${who(p)} ${p ? 'est' : 'êtes'} protégé${p ? '' : 's'}`, p); await wait(700); break; }
    case 'nothing': pop('Sans effet', { x: innerWidth / 2, y: innerHeight * 0.5 }, 'mute', 700); await wait(420); break;
    case 'moon': { say('La Lune de Sang se lève', -1); buzz([40, 60, 90]); fx.flash('#ff1a2a', 0.9, 0.5); const m = center(); fx.sunrays(m.x, m.y, fx.PAL.titan, innerHeight * 0.6, 3, 0.2, 0.9); fx.flame(fx.PAL.titan, 0.26, 2.6); document.body.classList.add('moon'); fx.setAmbient(AMB.moon); await cine('lune', 'Lune de Sang', 'Le Monde sombre dans les ténèbres. La Fin des Temps approche…', 2400); break; }
    case 'kere': { document.body.classList.add('moon'); say('La Kère du Chaos met fin à la partie', -1); loaded(cut('evenement-kere')); inkFlash(110); fx.doom(); shake(20); buzz([90, 50, 160]); const m = center(); fx.blot(m.x, m.y, fx.PAL.sang, innerHeight * 0.42, 2.9); await cine('kere', 'Kère du Chaos', 'C’est la Fin des Temps !', 2600); break; }
    default:
  }
}

// ---------- Fin de partie ----------
function finale() {
  const k = token, { scores: [a, b], winner } = G.over, win = winner === 0;
  const taught = tour >= 0;
  if (winner >= 0 && !taught) { (win ? stats.w : stats.l)[level]++; if (win) stats.best = Math.max(stats.best, a.total); saveStats(); }
  const row = (t, x, y) => `<tr><th>${t}</th><td>${x}</td><td>${y}</td></tr>`;
  const rank = { dieu: 3, titan: 2, creature: 1, heros: 1.5 }, best = G.p[0].board.filter((x) => hasCut(x.c)).sort((x, y) => (rank[CARD[y.c].fam] + (y.s !== null ? 2 : 0)) - (rank[CARD[x.c].fam] + (x.s !== null ? 2 : 0)))[0];
  const star = win && best ? CARD[best.c] : null, face = star ? star.id : win ? 'dieu-zeus' : BOTS[level].img;
  const title = win ? 'Victoire' : winner < 0 ? 'Égalité' : 'Défaite';
  const d = skin(el(`finale ${win ? 'win' : winner < 0 ? 'draw' : 'loss'}`, `<img class="face" src="${cut(face)}" alt=""><div class="fin"><div class="cap"><i class="stroke"></i><h2>${letters(title)}</h2></div><p>${taught ? 'Vous savez jouer ! Incendie vous a donné 10 Drachmes au décompte. Poisons et sleeves divines peuvent aussi faire basculer la fin : tout est dans les Règles.' : win ? (star ? `${star.name} vous accorde sa faveur.` : 'Vous êtes le favori des dieux.') : winner < 0 ? 'Les dieux n’ont pas tranché.' : `${who(1)} a gagné la faveur des dieux.`}</p>
    <table><tr><td></td><th>Vous</th><th>${who(1)}</th></tr>${row('Drachmes', a.coins, b.coins)}${row('Domaines', `+${a.domPts}`, `+${b.domPts}`)}${row('Sleeves divines', `+${a.slPts}`, `+${b.slPts}`)}${row('Poisons', `+${a.poison}`, `+${b.poison}`)}
    <tr class="tot"><th>Total</th><td>${a.total}</td><td>${b.total}</td></tr></table><div class="acts"><button class="btn gold" id="f-again">${taught ? 'Jouer une vraie partie' : 'Rejouer'}</button><button class="btn" id="f-board">${taught ? 'Lire les règles' : 'Voir les royaumes'}</button><button class="btn ghostbtn" id="f-home">Accueil</button></div></div>`), win ? (star ? fx.palOf(star) : fx.PAL.or) : fx.PAL.sang);
  document.body.classList.add('ending'); $('#heroes').append(d);
  const roll = (n, v, t0) => setTimeout(() => { const s0 = performance.now(), f = (t) => { const q = Math.min(1, (t - s0) / 900); n.textContent = Math.round(v * (1 - (1 - q) ** 3)); if (q < 1) requestAnimationFrame(f); else if (k === token) { const r = n.getBoundingClientRect(); fx.shock(r.x + r.width / 2, r.y + r.height / 2, fx.PAL.or, 60, 0.4); } }; requestAnimationFrame(f); }, t0);
  const tot = d.querySelectorAll('.tot td'); [a.total, b.total].forEach((v, i) => { tot[i].textContent = '0'; roll(tot[i], v, 1250 + i * 250); });
  d.querySelectorAll('tr').forEach((r, i) => { r.style.animationDelay = `${0.35 + i * 0.16}s`; });
  if (win) fx.victory(star ? fx.palOf(star) : fx.PAL.or); else if (winner === 1) fx.defeat();
  const gone = () => { document.body.classList.remove('ending'); fx.clearAll(); d.remove(); };
  $('#f-again').onclick = () => { gone(); if (taught) { home(); setup(); return; } start(newGame(seed(), { len: opts.len, replay: opts.replay }), level, true); };
  $('#f-home').onclick = () => { gone(); home(); };
  $('#f-board').onclick = () => (taught ? rules() : zone('bM'));
}
const seed = () => (Math.random() * 2 ** 31) | 0;

// ---------- Panneaux ----------
/** Toucher une vignette l'ouvre en grand ; on balaie pour voir les suivantes. */
function browse(b) {
  const l = [...b.querySelectorAll('.tile')].map((t) => +t.dataset.c), go = (i) => inspect(l[i], l.length > 1 ? { nav: (k) => go((i + k + l.length) % l.length) } : {});
  b.querySelectorAll('.tile').forEach((t, i) => { t.onclick = () => go(i); });
}
function discard() {
  const b = el('', G.xM.length ? `<div class="grid">${G.xM.slice().reverse().map((c) => tile(c)).join('')}</div>` : '<p class="sub">La défausse Mythologie est vide.</p>');
  sheet('Défausse Mythologie', b); browse(b);
}
function menu() {
  const b = el('choose'), sh = sheet('Pause', b), add = (l, f, c = '') => { const x = el(`btn wide ${c}`, l, 'button'); x.onclick = () => { sh.close(); f(); }; b.append(x); };
  add('Reprendre', () => {}, 'gold'); add('Historique', journal); add('Règles', rules); add('Options', options); add(tour < 0 ? 'Tutoriel' : 'Recommencer le tutoriel', learn);
  add(tour < 0 ? 'Quitter vers l’accueil' : 'Quitter le tutoriel', home, 'ghostbtn');
}
function journal() { sheet('Historique', `<ol class="log">${logs.slice().reverse().map((l) => `<li class="p${l.p}">${l.t}</li>`).join('') || '<li>Rien pour l’instant.</li>'}</ol>`); }
function rules() {
  const tabs = [['Règles', RULES], ['Lire une carte', READ], ['Symboles', SYMBOLS]];
  const b = el('', `<div class="tabs">${tabs.map(([n], i) => `<button data-i="${i}">${n}</button>`).join('')}</div><div class="rules"></div>`), sh = sheet('Règles du jeu', b, { cls: 'parch tall' });
  const open = (i) => { $('.rules', b).innerHTML = nbsp(tabs[i][1]); b.querySelectorAll('.tabs button').forEach((x, j) => x.classList.toggle('on', i === j)); sh.body.scrollTop = 0; };
  b.querySelectorAll('.tabs button').forEach((x) => { x.onclick = () => open(+x.dataset.i); }); open(0);
}
function options() {
  const O = [['fast', 'Animations rapides', 'Réduit la durée des mises en scène.'], ['low', 'Effets allégés', 'Moins de particules, sans secousses : utile sur un téléphone ancien.'], ['flash', 'Images d’impact', 'Éclairs et flashs très brefs aux moments forts. À couper en cas de sensibilité à la lumière.'], ['vibrate', 'Vibrations', 'Sur les appareils compatibles.'],
    ['replay', 'Variante « Rejouez »', 'Lion de Némée, Andromède, Cassandre et Biche de Cérynie donnent une action, comme leur pictogramme. Par défaut, le texte de la carte fait foi. S’applique à la prochaine partie.']];
  const b = el('optlist', O.map(([k, t, s]) => `<label><span><b>${t}</b><small>${s}</small></span><input type="checkbox" role="switch" data-k="${k}" ${opts[k] ? 'checked' : ''}></label>`).join(''));
  b.onchange = (e) => { opts[e.target.dataset.k] = e.target.checked; saveOpts(); applyOpts(); };
  const P = [['auto', 'Auto'], ['portrait', 'Portrait'], ['landscape', 'Paysage']], f = el('orient', `<b>Format de l’écran</b><small>« Auto » suit la position du téléphone. Sur iPhone, seul « Auto » fonctionne.</small><div class="seg">${P.map(([k, t]) => `<button data-o="${k}" class="${opts.orient === k ? 'on' : ''}">${t}</button>`).join('')}</div>`);
  f.querySelectorAll('button').forEach((x) => { x.onclick = () => { opts.orient = x.dataset.o; saveOpts(); f.querySelectorAll('button').forEach((y) => y.classList.toggle('on', y === x)); turn(opts.orient, true); }; });
  b.prepend(f); sheet('Options', b);
}
/** Fige l'écran en portrait ou en paysage ; hors application installée, le navigateur exige le plein écran. */
async function turn(o, asked) {
  const so = screen.orientation, lock = async () => { await so.lock(o); };
  try {
    if (o === 'auto') { so?.unlock?.(); if (asked && document.fullscreenElement) await document.exitFullscreen(); return; }
    try { await lock(); } catch (e) { if (!asked) return; await document.documentElement.requestFullscreen(); await lock(); }
  } catch { if (asked) toast(`Tournez votre appareil pour jouer en ${o === 'portrait' ? 'portrait' : 'paysage'}.`); }
}
function applyOpts() { speed.k = opts.fast ? 0.55 : 1; fx.setLow(opts.low); fx.setFlashes(opts.flash); document.body.classList.toggle('low', opts.low); }
function collection() {
  const groups = [['dieu', 'Dieux'], ['heros', 'Héros'], ['creature', 'Créatures'], ['legende', 'Légendes'], ['titan', 'Titans'], ['domaine', 'Domaines'], ['site', 'Cités'], ['divin', 'Éléments divins'], ['poison', 'Poisons'], ['event', 'Événements'], ['sleeve', 'Sleeves']];
  const seen = new Set(), uniq = [...MYTH, ...SLEEVES].filter((c) => !seen.has(CARD[c].id) && seen.add(CARD[c].id));
  const b = el('coll', `<div class="chips">${groups.map(([f, n], i) => `<button data-f="${f}" class="${i ? '' : 'on'}">${n}</button>`).join('')}</div><div class="grid"></div>`);
  const show2 = (f) => { b.querySelectorAll('.chips button').forEach((x) => x.classList.toggle('on', x.dataset.f === f)); $('.grid', b).innerHTML = uniq.filter((c) => CARD[c].fam === f).map((c) => tile(c, { label: CARD[c].name })).join(''); browse(b); };
  b.querySelectorAll('.chips button').forEach((x) => { x.onclick = () => show2(x.dataset.f); });
  show2('dieu'); sheet('Collection', b, { cls: 'tall' });
}
/** Première partie : propose d'apprendre en jouant. */
async function first() {
  if (opts.seen) { setup(); return; }
  const v = await choose({ title: 'Première partie ?', sub: 'Hermès peut vous apprendre le jeu en une courte partie guidée.', options: [{ v: 1, label: 'Apprendre en jouant', cls: 'gold' }, { v: 0, label: 'Je connais les règles' }], cancel: 'Annuler' });
  if (v === null) return;
  if (v) learn(); else { opts.seen = true; saveOpts(); setup(); }
}
function setup() {
  const b = el('setup');
  const draw = () => {
    b.innerHTML = `<h4>Adversaire</h4><div class="bots">${BOTS.map((x, i) => `<button data-l="${i}" class="${opts.level === i ? 'on' : ''}"><span class="pf"><i style="background-image:url(assets/cards/sm/${x.img}.webp)"></i></span><b>${x.lvl}</b><small>${x.rank}</small></button>`).join('')}</div><p class="sub">${BOTS[opts.level].txt}</p>
    <h4>Durée</h4><div class="seg">${Object.keys(LENGTHS).map((k) => `<button data-len="${k}" class="${opts.len === k ? 'on' : ''}">${{ courte: 'Courte', normale: 'Normale', complete: 'Complète' }[k]}</button>`).join('')}</div><p class="sub">${{ courte: 'Environ 40 % de la pioche Mythologie.', normale: 'Environ deux tiers de la pioche Mythologie.', complete: 'Toutes les cartes, comme dans le livret.' }[opts.len]}</p>${loadGame() ? '<p class="sub warn">Votre partie en cours sera remplacée.</p>' : ''}<button class="btn gold wide" id="go">Commencer</button>`;
    b.querySelectorAll('[data-l]').forEach((x) => { x.onclick = () => { opts.level = +x.dataset.l; saveOpts(); draw(); }; });
    b.querySelectorAll('[data-len]').forEach((x) => { x.onclick = () => { opts.len = x.dataset.len; saveOpts(); draw(); }; });
    $('#go', b).onclick = () => { sh.close(); start(newGame(seed(), { len: opts.len, replay: opts.replay }), opts.level, true); };
  };
  const sh = sheet('Nouvelle partie', b); draw();
}
function show(k) { document.body.dataset.screen = k; }
function home() {
  unguide(); tour = -1; token++; G = null; $('#focus')?.remove(); closePreview(); $('#overlay').innerHTML = ''; $('#heroes').innerHTML = ''; dim(false); document.body.classList.remove('ending', 'inkflash'); fx.clearAll();
  document.body.classList.remove('moon'); show('home'); fx.setAmbient(AMB.home);
  const g = loadGame(); $('#b-cont').hidden = !g;
  const w = stats.w.reduce((a, b) => a + b, 0), l = stats.l.reduce((a, b) => a + b, 0);
  $('#record').textContent = w + l ? `${w} victoire${w > 1 ? 's' : ''}, ${l} défaite${l > 1 ? 's' : ''}${stats.best ? `, record ${stats.best} Drachmes` : ''}` : '';
}

/** La lance de Zeus crépite sur l'écran titre. */
function storm() {
  setTimeout(storm, 1400 + Math.random() * 2600);
  const i = $('.cover img'), r = i.getBoundingClientRect(); if (document.body.dataset.screen !== 'home' || document.hidden || opts.low || !r.width || $('#overlay').children.length) return;
  const k = Math.max(r.width / 1080, r.height / 1380), t = Math.random(), x = r.x + (r.width - 1080 * k) / 2 + (330 + 700 * t) * k, y = r.y + r.height - 1380 * k + (690 - 290 * t) * k;
  fx.homeBolt(x, y); if (opts.flash && Math.random() < 0.4) i.parentElement.animate([{ filter: 'brightness(1.5) saturate(1.2)' }, { filter: 'none' }], { duration: 420, easing: 'ease-out' });
}

// ---------- Démarrage ----------
function boot() {
  fx.init($('#fx'), $('#fxb')); fx.setBoard($('#auras')); applyOpts(); storm(); initWorker(); gestures();
  $('#b-new').onclick = first; $('#b-tuto').onclick = learn; $('#b-coll').onclick = collection; $('#b-rules').onclick = rules; $('#b-opts').onclick = options;
  $('#b-cont').onclick = () => { const g = loadGame(); if (g) start(g.s, g.level); };
  $('#b-menu').onclick = menu; $('#opp-face').onclick = () => zone('bO');
  new MutationObserver(() => { if ($('#overlay .inspect, #overlay .sheetwrap')) hold(); }).observe($('#overlay'), { childList: true });
  addEventListener('popstate', () => { back(); if (G || $('#overlay .inspect:not(.out), #overlay .sheetwrap:not(.out)')) hold(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') back(); });
  const fit = () => { document.body.classList.toggle('land', land()); document.body.classList.toggle('low-h', innerHeight < 500); if (G) tb.resize(); };
  addEventListener('resize', fit); fit(); turn(opts.orient, false);
  home();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => setTimeout(() => r.active?.postMessage('warm'), 2500)).catch(() => {});
}
// accès réservé aux tests automatiques
window.__gs = { get G() { return G; }, get busy() { return busy; }, start, newGame, step, speed, opts, legal, think, load: (s) => { G = s; } };
boot();
