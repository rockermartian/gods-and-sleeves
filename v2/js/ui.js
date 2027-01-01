// Panneaux, aperçu de carte en relief, sélecteurs.
import { CARD, EL, EL_NAME, FAMILY } from './cards.js';
import { coverage } from './engine.js';
import { img, el, T, cut, hasCut } from './table.js';

const $ = (q, r = document) => r.querySelector(q);
export const medal = (e) => `<img class="md" src="assets/ui/el-${e === 5 ? 'sleeve' : EL[e]}.webp" alt="${EL_NAME[e]}">`;
export const coinI = (n, k = 'or') => `<span class="ci"><img src="assets/ui/coin-${k}.webp" alt="">${n}</span>`;

/** Coût en médaillons. Avec pl, chaque médaillon dit s'il est possédé, payé par une Foudre ou manquant. */
export function costHtml(d, pl) {
  if (d.fam === 'sleeve') return coinI(d.price, d.price === 5 ? 'argent' : 'bronze');
  if (d.any) return `<span class="any">3 ×</span>${[0, 1, 2, 3].map(medal).join('<i>/</i>')}`;
  if (!d.cost) return '';
  const l = pl ? coverage(pl, d) : d.cost.flatMap((n, e) => Array(n).fill([e, 'own']));
  return l.map(([e, k]) => `<span class="pip ${k}">${medal(e)}</span>`).join('') + (d.coin ? `<span class="${pl && pl.coins < d.coin ? 'coinmiss' : ''}">${coinI(d.coin)}</span>` : '');
}

// ---------- Aperçu en relief ----------
let closeInspect = null;
function tilt(box, card) {
  const set = (x, y) => { card.style.setProperty('--rx', `${(0.5 - y) * 22}deg`); card.style.setProperty('--ry', `${(x - 0.5) * 26}deg`); card.style.setProperty('--mx', `${x * 100}%`); card.style.setProperty('--my', `${y * 100}%`); };
  set(0.5, 0.5);
  box.addEventListener('pointermove', (e) => { const r = card.getBoundingClientRect(); card.classList.add('live'); set(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))); });
  const rest = () => { card.classList.remove('live'); set(0.5, 0.5); };
  box.addEventListener('pointerup', rest); box.addEventListener('pointercancel', rest); box.addEventListener('pointerleave', rest);
  const gyro = (e) => { if (e.gamma === null || card.classList.contains('live')) return; set(Math.max(0, Math.min(1, 0.5 + e.gamma / 60)), Math.max(0, Math.min(1, 0.5 + (e.beta - 45) / 60))); };
  addEventListener('deviceorientation', gyro);
  return () => removeEventListener('deviceorientation', gyro);
}
/** Affiche une carte en grand. actions : [{label, cls, fn}] */
export function inspect(c, { sleeve = null, have = null, note = '', actions = [], nav = null, onclose } = {}) {
  closeInspect?.();
  const d = CARD[c], o = el(`inspect f-${d.fam}`);
  const foil = d.fam === 'dieu' || d.fam === 'titan' || sleeve !== null || d.god;
  o.innerHTML = `<div class="big3d"><div class="big f-${d.fam} ${d.fam === 'sleeve' ? 'glass' : ''}"><img src="${img(c)}" alt=""><img class="hd" src="${img(c, 'lg')}" alt="${d.name}">
    ${hasCut(c) ? `<img class="pbg" src="${cut(d.id, '-bg')}" alt=""><img class="pcut" src="${cut(d.id)}" alt="">` : ''}${sleeve !== null ? `<img class="hd slvimg" src="${img(sleeve, 'lg')}" alt="">` : ''}${foil ? '<div class="foil"></div>' : ''}<div class="glare"></div></div></div>
    <div class="info"><div class="ih"><h3>${d.name}</h3><span class="fam f-${d.fam}">${FAMILY[d.fam]}</span></div>
    <div class="ic">${costHtml(d, have)}${d.val ? `<span class="gain">Rapporte ${coinI(d.val)}</span>` : d.endVal ? `<span class="gain">Fin de partie ${coinI(d.endVal)}</span>` : ''}</div>
    <p>${d.text}</p>${sleeve !== null ? `<p class="sl"><b>${CARD[sleeve].name}.</b> ${CARD[sleeve].text}</p>` : ''}${note ? `<p class="note">${note}</p>` : ''}</div><div class="acts"></div>`;
  const un = tilt(o, $('.big', o));
  const close = () => { if (closeInspect !== close) return; closeInspect = null; un(); onclose?.(); o.classList.add('out'); setTimeout(() => o.remove(), 180); };
  closeInspect = close;
  if (nav) { // balayer, ou toucher une flèche, pour passer à la carte voisine
    for (const k of [-1, 1]) { const b = el(`nav ${k < 0 ? 'prev' : 'next'}`, '', 'button'); b.setAttribute('aria-label', k < 0 ? 'Carte précédente' : 'Carte suivante'); b.onclick = (e) => { e.stopPropagation(); nav(k); }; o.append(b); }
    let x0 = null, y0 = 0;
    o.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
    o.addEventListener('pointerup', (e) => { if (x0 === null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null; if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) nav(dx < 0 ? 1 : -1); });
  }
  const acts = $('.acts', o);
  for (const a of actions) { const b = el(`btn ${a.cls || ''}`, a.label, 'button'); b.disabled = !!a.off; b.onclick = (e) => { e.stopPropagation(); close(); a.fn?.(); }; acts.append(b); }
  const x = el('btn ghostbtn', 'Fermer', 'button'); x.onclick = (e) => { e.stopPropagation(); close(); }; acts.append(x);
  o.addEventListener('click', (e) => { if (e.target === o) close(); });
  $('#overlay').append(o);
  return close;
}
export const closePreview = () => closeInspect?.();

// ---------- Panneaux ----------
export function sheet(title, body, { cls = '', onclose, closable = true } = {}) {
  const w = el(`sheetwrap ${cls}`), s = el('sheet');
  s.innerHTML = `<header><h2>${title}</h2>${closable ? '<button class="x" aria-label="Fermer"></button>' : ''}</header><div class="body"></div>`;
  if (typeof body === 'string') $('.body', s).innerHTML = body; else $('.body', s).append(body);
  w.append(s); $('#overlay').append(w);
  const close = () => { w.classList.add('out'); setTimeout(() => w.remove(), 200); onclose?.(); };
  if (closable) { $('.x', s).onclick = close; w.addEventListener('click', (e) => { if (e.target === w) close(); }); }
  return { close, root: w, body: $('.body', s) };
}

export const tile = (c, { sleeve = null, label = '', cls = '' } = {}) =>
  `<button class="tile ${cls} ${CARD[c].fam === 'sleeve' ? 'glass' : ''}" data-c="${c}"><span class="ti"><img src="${img(c)}" alt="${CARD[c].name}" loading="lazy">${sleeve !== null ? `<img class="sl" src="${img(sleeve)}" alt="">` : ''}</span>${label ? `<small>${label}</small>` : ''}</button>`;

/** Sélecteur modal : renvoie la carte choisie, ou null si le joueur renonce. */
export function pick({ title, sub, cards, ok, skip, confirm = true }) {
  return new Promise((res) => {
    const box = el('picker');
    box.innerHTML = `<p class="sub">${sub}</p><div class="grid ${cards.length < 7 ? 'few' : ''}">${cards.map((x) => tile(x.c, x)).join('')}</div><div class="acts"></div>`;
    const sh = sheet(title, box, { closable: false, cls: 'pickwrap' });
    const acts = $('.acts', box);
    let cur = null;
    const end = (v) => { bar.remove(); sh.close(); res(v); };
    const go = el('btn gold', ok, 'button'); go.disabled = true; go.onclick = () => end(cur);
    const see = el('btn ghostbtn', 'Voir le plateau', 'button');
    const bar = el('peek btn gold', 'Revenir au choix', 'button'); bar.hidden = true; $('#overlay').append(bar);
    see.onclick = () => { sh.root.hidden = true; bar.hidden = false; };
    bar.onclick = () => { sh.root.hidden = false; bar.hidden = true; };
    if (confirm) acts.append(go);
    if (skip) { const k = el('btn', skip, 'button'); if (skip === 'Annuler') k.dataset.cancel = 1; k.onclick = () => end(null); acts.append(k); }
    acts.append(see);
    box.querySelectorAll('.tile').forEach((t) => {
      let timer;
      t.onclick = () => {
        const c = +t.dataset.c;
        if (!confirm) { end(c); return; }
        if (cur === c) { inspect(c, { sleeve: cards.find((x) => x.c === c).sleeve ?? null }); return; }
        cur = c; go.disabled = false; box.querySelectorAll('.tile').forEach((q) => q.classList.toggle('sel', q === t));
      };
      t.onpointerdown = () => { timer = setTimeout(() => inspect(+t.dataset.c, { sleeve: cards.find((x) => x.c === +t.dataset.c).sleeve ?? null }), 480); };
      t.onpointerup = t.onpointerleave = t.onpointercancel = () => clearTimeout(timer);
    });
  });
}
/** Choix entre boutons. */
export function choose({ title, sub, options, cancel }) {
  return new Promise((res) => {
    const box = el('choose', `<p class="sub">${sub || ''}</p>`);
    const sh = sheet(title, box, { closable: false, cls: 'pickwrap' });
    options.forEach((o) => { const b = el(`btn wide ${o.cls || ''}`, o.label, 'button'); b.onclick = () => { sh.close(); res(o.v); }; box.append(b); });
    if (cancel) { const b = el('btn ghostbtn', cancel, 'button'); b.dataset.cancel = 1; b.onclick = () => { sh.close(); res(null); }; box.append(b); }
  });
}

// ---------- Bannières ----------
export async function banner(html, cls = '', ms = 800) {
  const b = el(`banner ${cls}`, `<i class="stroke"></i><div>${html}</div>`); $('#overlay').append(b);
  await new Promise((r) => setTimeout(r, T(ms))); b.classList.add('out'); setTimeout(() => b.remove(), 260);
}
export function pop(html, at, cls = '', ms = 950) {
  const p = el(`pop ${cls}`, html);
  p.style.left = `${Math.max(64, Math.min(innerWidth - 64, at.x))}px`; p.style.top = `${at.y}px`;
  $('#overlay').append(p); setTimeout(() => p.remove(), Math.max(450, T(ms)));
}
export function toast(t) { document.querySelectorAll('.toast').forEach((x) => x.remove()); const n = el('toast', t); $('#overlay').append(n); setTimeout(() => n.remove(), 2400); }
