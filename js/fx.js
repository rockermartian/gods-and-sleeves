// Chef d'orchestre des effets : particules dessinées (encre + aplats), éclairs, fumées, et shaders de gl.js.
// Principe : silhouettes nettes, peu de tons, mouvement fluide mais dessins renouvelés « sur deux » comme dans l'animation 2D.
import * as gl from './gl.js';

export const COLORS = {
  terre: '#8fd14f', eau: '#45c8ff', air: '#cfe8ee', feu: '#ff7a2e', foudre: '#ffd84a', sleeve: '#ffe9a0',
  dieu: '#ffc24d', heros: '#7fd0ff', creature: '#b65cff', legende: '#9be564', titan: '#ff3b3b', domaine: '#ffb347', site: '#ffb347',
  divin: '#e0a070', poison: '#c77dff', event: '#d5dbe6',
};
// encre, ombre, couleur, lumière
export const PAL = {
  or: ['#1a0c04', '#8a4a10', '#f2a93b', '#fff3c4'], terre: ['#0c1406', '#2f6b1f', '#8fd14f', '#f0ffc4'], eau: ['#04121f', '#0d5f8f', '#2fb4dc', '#dffaff'],
  air: ['#10202a', '#5f93a8', '#bfe4ee', '#ffffff'], feu: ['#1a0503', '#b3240e', '#ff7a1e', '#ffe98a'], foudre: ['#160f02', '#a8660a', '#ffcf3a', '#fffbe0'],
  zeus: ['#050a24', '#2346d8', '#62b4ff', '#f4fbff'], hades: ['#06060f', '#3b1f78', '#19c98a', '#dcffe6'], ares: ['#140203', '#8f0d14', '#ff2f2a', '#ffd9a8'],
  rose: ['#2a0718', '#c2356f', '#ff8fb8', '#fff0f4'], lune: ['#071423', '#2f6c96', '#a9e0f2', '#ffffff'], vin: ['#14041f', '#6a1f9a', '#d04cff', '#ffd8f6'],
  paon: ['#03151c', '#0f6f86', '#26d3b4', '#fff0a8'], titan: ['#0f0204', '#7d0f12', '#ff4226', '#ffd58a'], ombre: ['#0a0514', '#3a1f5e', '#a65cff', '#f0dcff'],
  verre: ['#06121c', '#2f6f86', '#8fe6ff', '#ffffff'], sable: ['#1c1003', '#8c6420', '#e6c06a', '#fff6d8'], nuit: ['#04050d', '#141a38', '#3a4a88', '#b9c8ff'], sang: ['#090103', '#4a0610', '#c4162a', '#ff9a8a'],
  azur: ['#060f22', '#1f4f9a', '#6fc4ff', '#fff6dc'], jade: ['#04140c', '#1f6b42', '#7fe08a', '#f4ffd0'],
};
const EL = ['terre', 'eau', 'air', 'feu', 'foudre'];
export const palOf = (d) => PAL[{ 'dieu-zeus': 'zeus', 'dieu-poseidon': 'eau', 'dieu-hades': 'hades', 'dieu-ares': 'ares', 'dieu-aphrodite': 'rose', 'dieu-artemis': 'lune', 'dieu-cronos': 'sable', 'dieu-demeter': 'terre', 'dieu-dionysos': 'vin',
  'dieu-hephaistos': 'feu', 'dieu-hera': 'paon', 'dieu-hermes': 'air', 'dieu-hestia': 'feu', 'dieu-rhea': 'jade', 'titan-ocean': 'eau', 'titan-tethys': 'eau', 'titan-hyperion': 'or', 'titan-theia': 'or', 'titan-themis': 'or', 'titan-phebe': 'lune', 'titan-crios': 'zeus',
  'heros-phoenix': 'feu', 'heros-sirene': 'eau', 'heros-pegase': 'air', 'creature-dragon': 'feu', 'creature-chimere': 'feu', 'creature-typhon': 'titan', 'creature-hydre': 'jade', 'creature-meduse': 'jade', 'creature-cerbere': 'hades' }[d.id]
  || (d.fam === 'sleeve' || d.fam === 'poison' || d.fam === 'domaine' || d.fam === 'site' || d.fam === 'divin' ? EL[d.el] : { dieu: 'or', heros: 'azur', creature: 'ombre', legende: 'jade', titan: 'titan' }[d.fam]) || 'or'] || PAL.or;

let front, back, board, fc, bc, oc, W = 0, H = 0, dpr = 1, low = false, flashes = true, running = false, last = 0, clock = 0, tick = -1, stop = 0, rate = 1, q = 1;
let parts = [], smoke = [], tasks = [], under = [], shaders = [], ambient = null, auras = [], auraDirty = false, slow = 0, seen = 0;
const TAU = Math.PI * 2, INK = '#0a0610';
const R = (a, b) => a + Math.random() * (b - a), pickOf = (a) => a[Math.floor(Math.random() * a.length)];
const coin = new Image(); coin.src = 'assets/ui/coin-or.webp';
const medals = [...EL, 'sleeve'].map((e) => { const i = new Image(); i.src = `assets/ui/el-${e}.webp`; return i; });

export function init(frontCv, backCv) {
  front = frontCv; back = backCv; fc = front.getContext('2d'); bc = back.getContext('2d');
  gl.init(); document.body.classList.toggle('nogl', !gl.ready()); resize(); addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { last = 0; kick(); });
}
export function setBoard(cv) { board = cv; oc = cv.getContext('2d'); resize(); }
export const setLow = (v) => { low = v; resize(); };
export const setFlashes = (v) => { flashes = v; };
export const setRate = (v) => { rate = v; };
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  front.width = W * dpr; front.height = H * dpr;
  const s = Math.min(1.5, dpr) * q * (low ? 0.6 : 1) * Math.min(1, 760 / Math.max(W, 1) + 0.25);
  if (gl.ready()) gl.resize(W, H, s);
  for (const c of [back, board]) if (c && gl.ready()) { c.width = gl.cv.width; c.height = gl.cv.height / 3; }
  auraDirty = true; tick = -1; kick();
}
export function setAmbient(kind) { ambient = kind; kick(); }
/** Fige brièvement les effets à l'impact. */
export function hitstop(ms) { if (!low) stop = Math.max(stop, ms / 1000); }
export function clearAll() { parts = []; smoke = []; tasks = []; under = []; shaders = []; auras = []; auraDirty = true; kick(); }
function kick() { if (!running && !document.hidden && front) { running = true; last = 0; requestAnimationFrame(frame); } }

function frame(now) {
  // un dessin fautif ne doit jamais figer la partie : on vide la scène et on repart
  try { scene(now); } catch (e) { console.error(e); parts = []; smoke = []; tasks = []; under = []; shaders = []; running = false; kick(); }
}
function scene(now) {
  const raw = last ? (now - last) / 1000 : 0.016; last = now;
  // qualité adaptative : si l'appareil peine pendant les effets, la définition des shaders baisse
  if (shaders.length && raw < 0.5) { seen++; if (raw > 0.034) slow++; if (seen > 50) { if (slow / seen > 0.4 && q > 0.45) { q *= 0.75; resize(); } seen = slow = 0; } }
  let dt = Math.min(0.12, raw) * rate;
  if (stop > 0) { stop -= raw; dt *= 0.04; }
  clock += dt;
  const tk = Math.floor(clock * 24), fresh = tk !== tick; tick = tk;
  let hasFront = false;
  if (gl.ready()) {
    for (let i = shaders.length - 1; i >= 0; i--) { const s = shaders[i]; s.age += dt; if (s.age >= s.d) { shaders.splice(i, 1); s.end?.(); if (s.layer === 1) back._on = true; } }
    hasFront = shaders.some((s) => s.layer === 2 && s.age >= 0);
  }
  if (smoke.length) { moveSmoke(dt); if (smoke.some((p) => p.back)) back._on = true; }
  for (const k of under) k.age += dt;
  if (under.some((k) => k.age >= k.d)) { under = under.filter((k) => k.age < k.d); back._on = true; }
  if (fresh) {
    if (gl.ready()) {
      const items = (l) => shaders.filter((s) => s.layer === l && s.age >= 0).map((s) => { s.k = s.age / s.d; s.t = Math.floor(clock * 12) / 12; return s; });
      const b = items(1);
      if (b.length || under.length || back._on) {
        back._on = b.length + under.length > 0 || smoke.some((p) => p.back); bc.clearRect(0, 0, back.width, back.height);
        if (b.length) { gl.paint(1, b); bc.drawImage(gl.cv, ...gl.src(1), 0, 0, back.width, back.height); }
        const keep = fc; fc = bc; const z = back.width / W;
        for (const k of under) if (k.age >= 0) { bc.save(); bc.setTransform(z, 0, 0, z, 0, 0); k.draw(k.age / k.d, dt); bc.restore(); }
        bc.setTransform(z, 0, 0, z, 0, 0); drawSmoke(true); bc.setTransform(1, 0, 0, 1, 0, 0);
        fc = keep;
      }
      if (hasFront) gl.paint(2, items(2));
      if (oc && (auraDirty || (auras.length && !low && tk % 2 === 0))) {
        auraDirty = false; oc.clearRect(0, 0, board.width, board.height);
        if (auras.length) { for (const a of auras) a.t = Math.floor(clock * 12) / 12; gl.paint(0, auras); oc.drawImage(gl.cv, ...gl.src(0), 0, 0, board.width, board.height); }
      }
    }
  }
  if (!gl.ready()) back._on = false;
  fc.setTransform(1, 0, 0, 1, 0, 0); fc.clearRect(0, 0, front.width, front.height);
  if (hasFront) fc.drawImage(gl.cv, ...gl.src(2), 0, 0, front.width, front.height);
  fc.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (ambient && !low && parts.length < 90 && Math.random() < dt * ambient.rate) parts.push({ kind: 'mote', x: R(0, W), y: H + 8, vx: R(-10, 10), vy: R(-52, -20), life: 0, max: R(4, 8), size: R(1.2, 3.2), pal: pickOf(ambient.pal), wob: R(0.5, 2) });
  drawSmoke(false);
  for (let i = 0; i < tasks.length; i++) { const k = tasks[i]; k.age += dt; if (k.age >= 0 && k.age < k.d) { fc.save(); k.draw(k.age / k.d, dt); fc.restore(); } }
  tasks = tasks.filter((k) => { if (k.age >= k.d) { k.end?.(); return false; } return true; });
  drawParts(dt);
  const busy = parts.length || smoke.length || tasks.length || shaders.length || under.length || back._on || (ambient && !low) || (auras.length && !low) || auraDirty;
  if (document.hidden || !busy) { running = false; fc.setTransform(1, 0, 0, 1, 0, 0); fc.clearRect(0, 0, front.width, front.height); return; }
  requestAnimationFrame(frame);
}

// ---------- Particules dessinées ----------
const poly = (...p) => { fc.beginPath(); for (let i = 0; i < p.length; i += 2) i ? fc.lineTo(p[i], p[i + 1]) : fc.moveTo(p[0], p[1]); fc.closePath(); };
const inked = (fill, w = 2.2) => { fc.lineWidth = w; fc.strokeStyle = INK; fc.lineJoin = 'round'; fc.stroke(); fc.fillStyle = fill; fc.fill(); };
function ribbon(pts, w, pal, a = 1) { // ruban effilé : encre, couleur, cœur clair
  const n = pts.length; if (n < 3) return;
  fc.globalAlpha = a;
  for (const [col, extra, from] of [[pal[0], 2.4, 0], [pal[2], 0, 0], [pal[3], -w * 0.34, Math.floor(n * 0.45)]]) {
    const L = [], Rr = [];
    for (let i = from; i < n; i++) {
      const [x, y] = pts[i], [x0, y0] = pts[Math.max(0, i - 1)], [x1, y1] = pts[Math.min(n - 1, i + 1)], dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
      const ww = Math.max(0, (w * Math.sin(Math.min(1, (i - from + 0.3) / (n - from) * 1.15) * Math.PI * 0.62) + extra)) / 2;
      L.push([x - dy / l * ww, y + dx / l * ww]); Rr.unshift([x + dy / l * ww, y - dx / l * ww]);
    }
    fc.fillStyle = col; fc.beginPath(); [...L, ...Rr].forEach(([x, y], i) => (i ? fc.lineTo(x, y) : fc.moveTo(x, y))); fc.fill();
    const [hx, hy] = pts[n - 1], hr = Math.max(0, w * 0.92 + extra) / 2; fc.beginPath(); fc.arc(hx, hy, hr, 0, TAU); fc.fill();
  }
  fc.globalAlpha = 1;
}
const DRAW = {
  mote(p, a) { const f = a * (0.55 + 0.45 * Math.sin(p.life * 5 + p.size * 9)), s = p.size; fc.globalAlpha = f; fc.fillStyle = p.pal[2]; poly(p.x, p.y - s * 1.5, p.x + s * 0.7, p.y, p.x, p.y + s * 1.2, p.x - s * 0.7, p.y); fc.fill(); fc.fillStyle = p.pal[3]; fc.beginPath(); fc.arc(p.x, p.y, s * 0.3, 0, TAU); fc.fill(); },
  spark(p, a) { const l = Math.hypot(p.vx, p.vy) || 1, n = Math.min(p.size * 9, l * 0.055 + 3), ux = p.vx / l, uy = p.vy / l, s = p.size * a; if (s < 0.3) return;
    poly(p.x + ux * s * 1.6, p.y + uy * s * 1.6, p.x - uy * s, p.y + ux * s, p.x - ux * n, p.y - uy * n, p.x + uy * s, p.y - ux * s); fc.fillStyle = p.pal[2]; fc.fill();
    poly(p.x + ux * s, p.y + uy * s, p.x - uy * s * 0.45, p.y + ux * s * 0.45, p.x - ux * n * 0.5, p.y - uy * n * 0.5, p.x + uy * s * 0.45, p.y - ux * s * 0.45); fc.fillStyle = p.pal[3]; fc.fill(); },
  shard(p, a) { const s = p.size * Math.min(1, a * 1.8); fc.translate(p.x, p.y); fc.rotate(p.rot + p.life * p.spin); fc.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(p.life * p.spin * 0.8))); poly(0, -s * 1.3, s * 0.8, s * 0.2, -s * 0.1, s, -s * 0.7, s * 0.1); inked(p.pal[2]); poly(0, -s * 1.3, s * 0.8, s * 0.2, 0, 0); fc.fillStyle = p.pal[3]; fc.fill(); },
  petal(p, a) { const s = p.size * Math.min(1, a * 3); fc.translate(p.x, p.y); fc.rotate(p.rot + Math.sin(p.life * 2.4 + p.rot) * 1.1); fc.scale(1, 0.3 + 0.7 * Math.abs(Math.sin(p.life * 2.7 + p.rot))); fc.beginPath(); fc.moveTo(-s, 0); fc.bezierCurveTo(-s * 0.4, -s, s * 0.7, -s * 0.8, s, 0); fc.bezierCurveTo(s * 0.7, s * 0.8, -s * 0.4, s, -s, 0); inked(p.pal[2], 2); fc.beginPath(); fc.moveTo(-s * 0.7, 0); fc.quadraticCurveTo(s * 0.2, -s * 0.7, s * 0.9, 0); fc.fillStyle = p.pal[3]; fc.fill(); },
  leaf(p, a) { const s = p.size * Math.min(1, a * 3); fc.translate(p.x, p.y); fc.rotate(p.rot + Math.sin(p.life * 2 + p.rot) * 1.3); fc.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(p.life * 2.2 + p.rot))); fc.beginPath(); fc.moveTo(-s * 1.3, 0); fc.quadraticCurveTo(0, -s, s * 1.3, 0); fc.quadraticCurveTo(0, s, -s * 1.3, 0); inked(p.pal[2], 2); fc.beginPath(); fc.moveTo(-s * 1.3, 0); fc.quadraticCurveTo(0, s, s * 1.3, 0); fc.fillStyle = p.pal[1]; fc.fill(); },
  feather(p, a) { const s = p.size * Math.min(1, a * 3); fc.translate(p.x, p.y); fc.rotate(p.rot + Math.sin(p.life * 1.8 + p.rot) * 0.9); fc.beginPath(); fc.moveTo(-s * 1.8, 0); fc.bezierCurveTo(-s * 0.8, -s * 0.8, s * 1.1, -s * 0.8, s * 1.9, -s * 0.1); fc.bezierCurveTo(s * 1.2, s * 0.4, s * 0.2, s * 0.25, 0, s * 0.45); fc.bezierCurveTo(-s * 0.5, s * 0.3, -s, s * 0.3, -s * 1.8, 0); inked(p.pal[3], 2); fc.beginPath(); fc.moveTo(-s * 2.2, s * 0.1); fc.quadraticCurveTo(0, -s * 0.1, s * 1.4, -s * 0.1); fc.lineWidth = 1.4; fc.strokeStyle = p.pal[1]; fc.stroke(); },
  drop(p, a) { const l = Math.hypot(p.vx, p.vy) || 1, s = p.size * Math.min(1, a * 2.5); fc.translate(p.x, p.y); fc.rotate(Math.atan2(p.vy, p.vx)); const n = s * (1 + Math.min(2, l / 240)); fc.beginPath(); fc.moveTo(-n * 1.6, 0); fc.quadraticCurveTo(0, -s, s, 0); fc.quadraticCurveTo(0, s, -n * 1.6, 0); inked(p.pal[2], 1.8); fc.beginPath(); fc.arc(s * 0.1, -s * 0.2, s * 0.32, 0, TAU); fc.fillStyle = p.pal[3]; fc.fill(); },
  blob(p, a) { const s = p.size * Math.min(1, a * 1.6); fc.beginPath(); fc.ellipse(p.x, p.y, s, s * 0.9, 0, 0, TAU); inked(p.pal[2], 2); fc.beginPath(); fc.arc(p.x - s * 0.32, p.y - s * 0.34, s * 0.3, 0, TAU); fc.fillStyle = p.pal[3]; fc.fill(); },
  img(p) { const w = p.spin ? p.size * Math.abs(Math.cos(p.life * p.spin)) + 2 : p.size; fc.drawImage(p.img, p.x - w / 2, p.y - p.size / 2, w, p.size); },
};
function drawParts(dt) {
  let n = 0;
  for (const p of parts) {
    p.life += dt;
    if (p.life >= p.max) { p.end?.(p); continue; }
    parts[n++] = p;
    if (p.life < 0) continue;
    const k = p.life / p.max;
    if (p.to) { // guidée vers une cible, avec élan
      const e = k < 0.3 ? -0.10 * Math.sin(k / 0.3 * Math.PI) * (p.wind ?? 1) : ((k - 0.3) / 0.7) ** 2.2, m = Math.sin(Math.min(1, k * 1.1) * Math.PI);
      p.x = p.x0 + (p.to.x - p.x0) * e + p.ox * m; p.y = p.y0 + (p.to.y - p.y0) * e + p.oy * m;
    } else {
      p.vy += (p.g || 0) * dt; if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; }
      if (p.turn) { const c = Math.cos(p.turn * dt), s = Math.sin(p.turn * dt); [p.vx, p.vy] = [p.vx * c - p.vy * s, p.vx * s + p.vy * c]; }
      p.x += (p.vx + (p.sway ? Math.sin(p.life * p.sf + p.size) * p.sway : 0) + (p.wob ? Math.sin(p.life * p.wob * 3 + p.size) * 24 : 0)) * dt; p.y += p.vy * dt;
    }
    if (p.tail) { p.tr.push([p.x, p.y]); if (p.tr.length > p.tail) p.tr.shift(); ribbon(p.tr, p.size * (p.tw ?? 0.7), p.pal, p.to ? 1 : 1 - k * k); }
    const a = p.to ? 1 : k < 0.1 && p.kind === 'mote' ? k / 0.1 : 1 - k;
    fc.save(); fc.globalAlpha = 1; (DRAW[p.kind] || DRAW.spark)(p, a); fc.restore();
  }
  parts.length = n;
}
// fumée de dessin animé : toutes les encres, puis les ombres, puis les lumières ; elle se défait en rétrécissant, sans fondu
function moveSmoke(dt) {
  smoke = smoke.filter((p) => (p.life += dt) < p.max);
  for (const p of smoke) { if (p.life < 0) continue; const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy = p.vy * f - p.lift * dt; p.x += p.vx * dt; p.y += p.vy * dt; const k = p.life / p.max; p.r = p.size * (k < 0.2 ? 0.35 + k * 3.25 : 1 - ((k - 0.2) / 0.8) ** 1.7); }
}
function drawSmoke(behindCard) {
  const groups = new Map();
  for (const p of smoke) { if (p.life < 0 || !!p.back !== behindCard) continue; if (!groups.has(p.pal)) groups.set(p.pal, []); groups.get(p.pal).push(p); }
  for (const [pal, a] of groups) for (const [col, add, ox, oy, m] of [[pal[0], 2.6, 0, 0, 1], [pal[1], 0, 0, 0, 1], [pal[2], 0, -0.16, -0.2, 0.74], [pal[3], 0, -0.3, -0.38, 0.3]]) {
    fc.fillStyle = col; fc.beginPath();
    for (const p of a) { const r = p.r * m + add; if (!(r >= 1) || (col === pal[3] && !p.hot)) continue; const x = p.x + p.r * ox, y = p.y + p.r * oy; fc.moveTo(x + r, y); fc.arc(x, y, r, 0, TAU); }
    fc.fill();
  }
}
const N = (n) => Math.ceil(low ? n * 0.35 : n);
const task = (d, draw, delay = 0) => { tasks.push({ age: -delay, d, draw }); kick(); };
const behind = (d, draw, delay = 0) => { under.push({ age: -delay, d, draw }); kick(); };
const shade = (kind, layer, d, rc, c, q4, col, delay = 0, extra = {}) => { if (gl.ready()) { shaders.push({ kind, layer, d, age: -delay, k: 0, t: 0, sd: R(0, 50), rc, c, q: q4, col, ...extra }); kick(); } };
const full = () => [0, 0, W, H];
const box = (x, y, r) => [x - r, y - r, r * 2, r * 2];

// ---------- Primitives ----------
export function burst(x, y, col, n = 24, o = {}) {
  const sp = o.speed || 240, pal = Array.isArray(col) ? col : [INK, col, col, '#ffffff'];
  for (let i = 0; i < N(n); i++) { const a = o.dir !== undefined ? o.dir + R(-1, 1) * (o.cone ?? 0.5) : R(0, TAU), v = R(0.25, 1) * sp; parts.push({ kind: o.kind || 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.lift || 0), life: -(o.delay || 0), max: R(0.35, o.life || 0.85), size: R(o.min || 2, o.size || 5), pal, g: o.g ?? 260, drag: o.drag ?? 2.2, rot: R(0, TAU), spin: R(-12, 12) }); }
  kick();
}
export function puff(x, y, pal, n = 14, o = {}) {
  for (let i = 0; i < N(n); i++) { const a = o.dir !== undefined ? o.dir + R(-1, 1) * (o.cone ?? 0.6) : R(0, TAU), v = R(0.3, 1) * (o.speed || 190); smoke.push({ x: x + R(-1, 1) * (o.w || 8), y: y + R(-1, 1) * (o.h || 6), vx: Math.cos(a) * v, vy: Math.sin(a) * v * (o.flat ?? 1), drag: 3.4, lift: o.lift ?? 36, life: -R(0, o.spread || 0.05), max: R(0.5, 1) * (o.life || 0.95), size: R(0.45, 1) * (o.size || 26), pal, hot: o.hot, back: o.back }); }
  kick();
}
export function ring(x, y, color, size = 130, d = 0.55, delay = 0) { shade('shock', 2, d, box(x, y, size * 1.15), [x, y], [size * 1.15, 1, 7], Array.isArray(color) ? color : [INK, color, color, '#ffffff'], delay); }
export const shock = (x, y, pal, size = 220, d = 0.55, delay = 0, rough = 9, layer = 2) => shade('shock', layer, d, box(x, y, size * 1.2), [x, y], [size * 1.2, 1.5, rough], pal, delay);
export const blot = (x, y, pal, size = 230, d = 1.6) => shade('blot', 1, d, full(), [x, y], [size, 1.3, 1 - 0.34 / d], pal);
export const crack = (x, y, pal, size = 420, d = 1.4, delay = 0, layer = 1) => shade('crack', layer, d, box(x, y, size), [x, y], [size, 6], pal, delay);
export const sunrays = (x, y, pal, size = 520, d = 1.5, spin = 0.25, a = 1, layer = 1) => shade('rays', layer, d, box(x, y, size * 1.3), [x, y], [size, spin, a], pal);
export const flame = (pal, h = 0.62, d = 1.4, layer = 2, size = 120) => shade('flame', layer, d, [0, H * (1 - h), W, H * h], [W / 2, H], [size, 0], pal);
export const fireAt = (x, y, w, h, pal, d = 1, layer = 2) => shade('flame', layer, d, [x - w / 2, y - h, w, h], [x, y], [130, 1], pal);
export const mist = (pal, h = 0.6, d = 1.9, layer = 2) => shade('mist', layer, d, [0, H * (1 - h), W, H * h], [W / 2, H], [150], pal);
export const wave = (pal, top = 0.12, d = 1.5, delay = 0) => shade('wave', 2, d, full(), [W / 2, H / 2], [78, top], pal, delay);
export const vortex = (x, y, pal, size = 260, d = 1.5, arms = 3.2, f = 2.4, layer = 1) => shade('vortex', layer, d, box(x, y, size * 1.2), [x, y], [size, arms, f], pal);
export const shield = (x, y, pal, size = 190, d = 1.1, cell = 30, layer = 2) => shade('shield', layer, d, box(x, y, size), [x, y], [size, cell], pal);
export function slash(x, y, pal, len = 200, ang = -0.8, delay = 0, w = 0.1, d = 0.5) { shade('slash', 2, d, box(x, y, len * 0.62), [x, y], [len / 2, ang, w], Array.isArray(pal) ? pal : [INK, pal, pal, '#fff6e8'], delay); }
/** Image d'impact : deux dessins très contrastés. Désactivable (photosensibilité). */
export function impact(x, y, pal, hole = 0.34, d = 0.17) { if (!flashes || low) return; shade('speed', 2, d, full(), [x, y], [Math.max(W, H) * 0.62, hole, 0], [INK, pal[2]], 0); }
export function flash(color = '#ffffff', d = 0.28, a = 0.5) { if (!flashes) a *= 0.25; task(d, (k) => { const g = fc.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, H * 0.62); g.addColorStop(0, '#fff'); g.addColorStop(0.3, color); g.addColorStop(1, color + '00'); fc.globalAlpha = a * (1 - k) ** 2; fc.fillStyle = g; fc.fillRect(0, 0, W, H); }); }

function path(x1, y1, x2, y2, rough, it = 5) {
  let pts = [[x1, y1], [x2, y2]];
  for (let r = rough; it-- > 0; r *= 0.52) { const qn = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i]; qn.push([(a + c) / 2 + R(-r, r), (b + d) / 2 + R(-r, r) * 0.7], pts[i]); } pts = qn; }
  return pts;
}
function zap(pts, w, pal, taper) { // éclair en trois passes, anguleux et effilé
  for (const [col, e] of [[pal[0], 5], [pal[2], 0], [pal[3], -w * 0.5]]) {
    const L = [], Rr = [], n = pts.length;
    for (let i = 0; i < n; i++) { const [x, y] = pts[i], [x0, y0] = pts[Math.max(0, i - 1)], [x1, y1] = pts[Math.min(n - 1, i + 1)], l = Math.hypot(x1 - x0, y1 - y0) || 1; const ww = Math.max(0.2, (w * (taper ? 1 - i / n : 0.72 + 0.5 * ((i * 7) % 5) / 5) + e) / 2); L.push([x - (y1 - y0) / l * ww, y + (x1 - x0) / l * ww]); Rr.unshift([x + (y1 - y0) / l * ww, y - (x1 - x0) / l * ww]); }
    fc.fillStyle = col; fc.beginPath(); [...L, ...Rr].forEach(([x, y], i) => (i ? fc.lineTo(x, y) : fc.moveTo(x, y))); fc.fill();
  }
}
export function bolt(x1, y1, x2, y2, pal = PAL.zeus, d = 0.4, delay = 0, w = 9) {
  const len = Math.hypot(x2 - x1, y2 - y1); let main, side, st = -1;
  const mk = () => { main = path(x1, y1, x2, y2, len * 0.13); side = [0, 1, 2].map(() => { const i = Math.floor(R(0.15, 0.85) * main.length), p = main[i], a = Math.atan2(y2 - y1, x2 - x1) + R(0.4, 1) * (Math.random() < 0.5 ? -1 : 1), l = R(0.15, 0.34) * len; return path(p[0], p[1], p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l, l * 0.16, 4); }); };
  task(d, (k) => {
    const s = Math.floor(k * d * 12); if (s !== st) { st = s; if (!main || s < 2 || s % 2 === 0) mk(); }
    if (s % 3 === 2 && k < 0.8) return; // une image sur trois reste vide : l'éclair claque
    const ww = w * (1 - k * 0.65); side.forEach((p) => zap(p, ww * 0.5, pal, true)); zap(main, ww, pal, false);
  }, delay);
}
export function stream(from, to, pal, n = 10, d = 0.6) {
  for (let i = 0; i < N(n); i++) parts.push({ kind: 'spark', x0: from.x, y0: from.y, x: from.x, y: from.y, vx: 0, vy: -1, to, ox: R(-90, 90), oy: R(-70, 30), life: -i * 0.03, max: d * R(0.85, 1.1), size: R(4, 8), pal, tail: 12, tr: [] });
  kick();
}
/** Médaillons d'éléments qui filent vers la carte en laissant un ruban de couleur. */
export function pay(list, to, d = 0.62) {
  list.forEach(({ from, el }, i) => { const pal = PAL[EL[el]] || PAL.or; parts.push({ kind: 'img', img: medals[el] || medals[5], x0: from.x, y0: from.y, x: from.x, y: from.y, to, ox: R(50, 130) * (i % 2 ? 1 : -1), oy: R(-40, 20), life: -i * 0.07, max: d, size: 46, pal, tail: 15, tw: 0.62, tr: [], end: () => { shock(to.x, to.y, pal, 78, 0.3); burst(to.x, to.y, pal, 9, { speed: 330, size: 4 }); } }); });
  kick();
  return d + list.length * 0.07;
}
export function coins(from, to, n) {
  n = Math.min(12, n);
  for (let i = 0; i < n; i++) parts.push({ kind: 'img', img: coin, x0: from.x, y0: from.y, x: from.x, y: from.y, to, ox: R(-80, 80), oy: R(-110, -20), life: -i * 0.045, max: R(0.62, 0.74), size: 28, spin: R(6, 10), pal: PAL.or, tail: 7, tw: 0.35, tr: [], end: () => burst(to.x, to.y, PAL.or, 4, { speed: 150, size: 3, life: 0.4 }) });
  kick();
}
export function spill(x, y, n) { for (let i = 0; i < n; i++) parts.push({ kind: 'img', x, y, vx: R(-150, 150), vy: R(-300, -90), g: 900, life: 0, max: 0.95, size: 26, img: coin, spin: R(6, 12), pal: PAL.or }); kick(); }
/** Poussière soulevée quand une carte frappe la table. */
export function slam(x, y, w, h, pal, hard = 1) {
  const dust = [INK, '#2a2740', '#6d6a8c', '#b9b6d0'];
  puff(x - w / 2, y + h / 2, dust, 6 * hard, { dir: Math.PI, cone: 0.5, speed: 210 * hard, size: 13 + 5 * hard, flat: 0.5, lift: 20, h: h * 0.3, life: 0.7 }); puff(x + w / 2, y + h / 2, dust, 6 * hard, { dir: 0, cone: 0.5, speed: 210 * hard, size: 13 + 5 * hard, flat: 0.5, lift: 20, h: h * 0.3, life: 0.7 });
  shock(x, y, pal, Math.max(w, h) * (0.9 + 0.3 * hard), 0.38, 0, 6); burst(x, y, pal, 10 * hard, { speed: 340, size: 4, life: 0.5 });
}
export function tapAt(x, y) { shock(x, y, PAL.or, 26, 0.28, 0, 4); burst(x, y, PAL.or, 5, { speed: 110, size: 2.4, life: 0.4, g: 0 }); }
/** Consume une image (carte défaussée) à l'emplacement r. */
export function burn(r, img, pal = PAL.feu, d = 0.95) { const w = r.width / 0.68, h = r.height / 0.68; shade('burn', 2, d, [r.left - w * 0.16, r.top - h * 0.16, w, h], [r.left, r.top], [1], pal, 0, { img }); return gl.ready() && !low; }
/** Liserés vivants autour des cartes jouables. list : [{x, y, w, h, r, pal, z}] */
export function setAuras(list) { auras = list.map((a) => { const m = a.z * 3 + 8, hw = Math.hypot(a.w, a.h) / 2 + m, r = a.r ? [a.x - hw, a.y - hw, hw * 2, hw * 2] : [a.x - a.w / 2 - m, a.y - a.h / 2 - m, a.w + 2 * m, a.h + 2 * m]; return { kind: 'aura', k: 0, t: 0, sd: (a.x * 0.37 + a.y * 0.11) % 40, rc: r, c: [a.x, a.y], q: [a.w / 2, a.h / 2, a.z, a.r || 0], col: a.pal }; }); auraDirty = true; kick(); }

// ---------- Motifs ----------
const flow = (kind, pal, n, o = {}) => { for (let i = 0; i < N(n); i++) parts.push({ kind, x: R(-20, W + 10), y: R(-H * 0.35, H * 0.25), vx: R(10, 80), vy: R(110, 260), life: -R(0, 0.5), max: R(1.1, 2.1), size: R(o.min || 6, o.size || 12), pal: Array.isArray(pal[0]) ? pickOf(pal) : pal, wob: R(0.5, 1.5), rot: R(0, TAU), spin: R(-5, 5) }); kick(); };
const rise = (kind, pal, n, sp = 320, o = {}) => { for (let i = 0; i < N(n); i++) parts.push({ kind, x: R(0, W), y: H + R(0, 60), vx: R(-30, 30), vy: -R(0.5, 1) * sp, life: -R(0, 0.5), max: R(0.9, 1.9), size: R(o.min || 2, o.size || 5), pal: Array.isArray(pal[0]) ? pickOf(pal) : pal, wob: R(0.5, 1.6), rot: R(0, TAU), spin: R(-6, 6), ...(o.tail ? { tail: o.tail, tr: [], tw: o.tw } : {}) }); kick(); };
const swirl = (x, y, kind, pal, n, rad = 150, o = {}) => { for (let i = 0; i < N(n); i++) { const a = R(0, TAU), r = R(rad * 0.3, rad); parts.push({ kind, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.sin(a) * 300 + Math.cos(a) * 90, vy: Math.cos(a) * 300 + Math.sin(a) * 90, turn: 2.2, life: -R(0, 0.35), max: R(0.8, 1.6), size: R(o.min || 6, o.size || 12), pal: Array.isArray(pal[0]) ? pickOf(pal) : pal, drag: 0.7, rot: R(0, TAU), spin: R(-6, 6), ...(o.tail ? { tail: o.tail, tr: [], tw: o.tw } : {}) }); } kick(); };
export function gusts(pal, n, y0 = H * 0.05, y1 = H * 0.95) { // rubans de vent
  for (let i = 0; i < N(n); i++) { const y = R(y0, y1), s = R(900, 1700), dir = -0.12; parts.push({ kind: 'none', x: -40, y, vx: s, vy: s * dir, turn: R(-0.7, 0.7), life: -R(0, 0.5), max: R(0.45, 0.8), size: R(5, 15), pal, wob: R(1, 3), tail: 16, tw: 1, tr: [] }); } kick();
}
DRAW.none = () => {};
DRAW.soul = (p) => { const s = p.size * 0.5; fc.fillStyle = p.pal[0]; fc.beginPath(); fc.ellipse(p.x - s * 0.36, p.y - s * 0.05, s * 0.2, s * 0.3, 0.2, 0, TAU); fc.ellipse(p.x + s * 0.36, p.y - s * 0.05, s * 0.2, s * 0.3, -0.2, 0, TAU); fc.ellipse(p.x, p.y + s * 0.5, s * 0.16, s * 0.26, 0, 0, TAU); fc.fill(); };
const souls = (pal, n) => { for (let i = 0; i < N(n); i++) { const s = R(14, 30); parts.push({ kind: 'soul', x: R(0, W), y: H + 30, vx: 0, vy: -R(260, 470), life: -R(0, 0.7), max: R(1.1, 1.8), size: s, pal, sway: R(110, 210), sf: R(4, 7), tail: Math.round(s * 0.8), tw: 1, tr: [] }); } kick(); };
function arrows(x, y, pal, n = 7) {
  for (let i = 0; i < n; i++) { const a = -0.42 + R(-0.05, 0.05), oy = (i - (n - 1) / 2) * 62 + R(-14, 14);
    task(0.5, (k) => { const e = k * 1.5 - 0.25, px = x + Math.cos(a) * (e - 0.5) * W * 1.7, py = y + oy + Math.sin(a) * (e - 0.5) * W * 1.7; const l = 170; ribbon([...Array(9)].map((_, j) => [px - Math.cos(a) * l * (1 - j / 8), py - Math.sin(a) * l * (1 - j / 8)]), 7, pal); fc.translate(px, py); fc.rotate(a); poly(24, 0, -8, -10, -2, 0, -8, 10); inked(pal[3], 3); }, 0.05 + i * 0.055); }
}
function crescent(x, y, pal, r = 130, d = 1.3) {
  behind(d, (k) => {
    const e = k < 0.25 ? 1 - (1 - k / 0.25) ** 3 : 1, o = k > 0.78 ? (k - 0.78) / 0.22 : 0, rr = r * e * (1 - o), th = 0.75, cx = rr * 0.42; if (rr < 6) return;
    const ex = rr * Math.cos(th), ey = rr * Math.sin(th), r2 = Math.hypot(ex - cx, ey), ph = Math.atan2(ey, ex - cx);
    const moon = () => { fc.beginPath(); fc.arc(0, 0, rr, th, TAU - th); fc.arc(cx, 0, r2, -ph, ph, true); fc.closePath(); };
    fc.translate(x, y); fc.rotate(-0.5 + k * 0.25); moon(); inked(pal[2], 9); fc.clip(); fc.beginPath(); fc.arc(-rr * 0.2, -rr * 0.12, rr * 1.02, 0, TAU); fc.fillStyle = pal[3]; fc.fill();
  });
}
function dial(x, y, pal, r = 165, d = 1.5) { // horloge de Cronos, dessinée à l'encre
  const stroke = (w, c) => { fc.lineWidth = w; fc.strokeStyle = c; fc.stroke(); };
  behind(d, (k) => {
    const e = Math.min(1, k / 0.16), o = Math.max(0, (k - 0.8) * 5), s = (1 - (1 - e) ** 3) * (1 - o * o); if (s <= 0.02) return; fc.translate(x, y); fc.scale(s, s); fc.lineCap = 'round'; fc.lineJoin = 'round';
    for (const [w, c] of [[13, pal[0]], [6, pal[2]], [2, pal[3]]]) { fc.beginPath(); fc.arc(0, 0, r, 0, TAU); stroke(w, c); fc.beginPath(); fc.arc(0, 0, r * 0.74, 0, TAU); stroke(w * 0.7, c); for (let i = 0; i < 12; i++) { const a = i * TAU / 12, b = i % 3 ? 0.82 : 0.76; fc.beginPath(); fc.moveTo(Math.cos(a) * r * b, Math.sin(a) * r * b); fc.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96); stroke(w * (i % 3 ? 0.5 : 0.9), c); } }
    const tt = Math.floor(k * 18) / 18; // l'aiguille avance par saccades, puis recule d'un coup
    for (const [l, sp, w] of [[0.66, 9 * (1 - tt) ** 2, 1], [0.42, 2.4 * (1 - tt) ** 2, 1.5]]) { fc.save(); fc.rotate(sp); poly(0, 9 * w, 7 * w, 0, 0, -r * l, -7 * w, 0); inked(pal[3], 7); fc.restore(); }
    fc.beginPath(); fc.arc(0, 0, 10, 0, TAU); inked(pal[2], 6);
  });
}
function plumes(x, y, pal, d = 1.6) { // la roue du paon
  const n = 15;
  behind(d, (k) => {
    const e = Math.min(1, k / 0.3), o = Math.max(0, (k - 0.8) / 0.2), op = (1 - (1 - e) ** 3) * (1 - o * o); if (op < 0.06) return; fc.translate(x, y + 120);
    for (let j = 0; j < n; j++) {
      const i = j % 2 ? (n - 1) / 2 + (j + 1) / 2 : (n - 1) / 2 - j / 2, l = (395 - Math.abs(i - (n - 1) / 2) * 13) * op; fc.save(); fc.rotate((i / (n - 1) - 0.5) * 3.5 * op + Math.sin(k * 9 + i) * 0.015);
      fc.beginPath(); fc.moveTo(0, 0); fc.bezierCurveTo(-10, -l * 0.4, -40, -l * 0.72, 0, -l); fc.bezierCurveTo(40, -l * 0.72, 10, -l * 0.4, 0, 0); inked(pal[1], 5);
      fc.beginPath(); for (let h = 0.3; h < 0.95; h += 0.055) { const w = 24 * Math.sin(h * 2.6); fc.moveTo(0, -l * h); fc.lineTo(-w, -l * (h + 0.05)); fc.moveTo(0, -l * h); fc.lineTo(w, -l * (h + 0.05)); } fc.lineWidth = 2.2; fc.strokeStyle = pal[2]; fc.stroke();
      for (const [r, col] of [[27, pal[2]], [20, '#f2a93b'], [13, '#1b3fa8'], [6, pal[3]]]) { fc.beginPath(); fc.ellipse(0, -l * 0.84, r * 0.78 * op, r * op, 0, 0, TAU); if (r === 27) inked(col, 4); else { fc.fillStyle = col; fc.fill(); } }
      fc.restore();
    }
  });
}
function vines(x, y, pal, n = 7, len = 260, d = 1.7) { // tiges qui poussent autour de la carte
  for (let i = 0; i < n; i++) { const a0 = i * TAU / n + R(-0.2, 0.2), cur = R(0.5, 1) * (i % 2 ? 1 : -1), pts = [], lv = []; let a = a0, px = x + Math.cos(a) * 40, py = y + Math.sin(a) * 60;
    for (let j = 0; j < 26; j++) { pts.push([px, py]); if (j > 4 && j % 4 === 0) lv.push([px, py, a + (j % 8 ? 0.9 : -0.9), j]); a += cur * 0.085; px += Math.cos(a) * len / 26; py += Math.sin(a) * len / 26; }
    behind(d, (k) => { const g = k < 0.45 ? k / 0.45 : k > 0.78 ? 1 - (k - 0.78) / 0.22 : 1, m = Math.floor(26 * g); const s = pts.slice(0, Math.max(3, m)).reverse(); ribbon(s, 11, [pal[0], pal[1], pal[1], pal[2]]); for (const [lx, ly, la, j] of lv) { const r = Math.min(1, Math.max(0, (m - j) / 5)) * 17; if (r < 2) continue; fc.save(); fc.translate(lx, ly); fc.rotate(la); fc.beginPath(); fc.moveTo(0, 0); fc.quadraticCurveTo(r, -r * 0.8, r * 2, 0); fc.quadraticCurveTo(r, r * 0.8, 0, 0); inked(pal[2], 3); fc.beginPath(); fc.moveTo(0, 0); fc.quadraticCurveTo(r, -r * 0.8, r * 2, 0); fc.fillStyle = pal[3]; fc.fill(); fc.restore(); } }, i * 0.03); }
}
function bolts(x, y, pal, n = 7) { for (let i = 0; i < N(n); i++) bolt(R(-20, W + 20), -30, i % 3 ? R(0, W) : x + R(-60, 60), i % 3 ? R(H * 0.35, H) : y + R(-90, 90), pal, R(0.35, 0.6), i * 0.085, R(6, 13)); }
const claws = (x, y, pal, len = 300) => [-44, 0, 44].forEach((o, i) => slash(x + o, y + Math.abs(o) * 0.3, pal, len, 1.12, i * 0.045, 0.085, 0.55));
const wet = (x, y, pal, n = 40) => { burst(x, y, pal, n, { kind: 'drop', speed: 520, size: 9, min: 4, g: 900, lift: 160, life: 1.2, drag: 1 }); };
const splat = (x, y, pal, n = 26, sp = 560) => burst(x, y, pal, n, { kind: 'blob', speed: sp, size: 11, min: 3, g: 700, lift: 120, life: 0.9, drag: 2 });
export const shards = (x, y, pal, n = 22, sp = 560) => burst(x, y, pal, n, { kind: 'shard', speed: sp, size: 12, min: 5, g: 620, lift: 110, life: 1.1, drag: 1.5 });
function element(k, x, y, big = 1) {
  const pal = PAL[k];
  if (k === 'eau') { wave(pal, 0.34, 1.3); wet(x, y, pal, 26); } else if (k === 'feu') { flame(pal, 0.5 * big, 1.25); rise('spark', pal, 30, 460); } else if (k === 'air') { gusts(pal, 20); swirl(x, y, 'feather', pal, 10, 150); } else if (k === 'foudre') { bolts(x, y, PAL.foudre, 5); burst(x, y, pal, 26, { speed: 480 }); } else { vines(x, y, pal, 6, 210, 1.5); swirl(x, y, 'leaf', [pal, PAL.jade], 22, 150); }
}

// ---------- Signatures ----------
/** Effet joué quand une carte entre en scène. Renvoie l'intensité de la secousse. */
export function signature(d, x, y) {
  const pal = palOf(d), E = d.el !== undefined ? EL[d.el] : null;
  switch (d.id) {
    case 'dieu-zeus': impact(x, y, pal); bolts(x, y, pal, 11); bolt(x + 30, -30, x, y, pal, 0.75, 0, 24); shock(x, y, pal, 300, 0.6); crack(x, y, pal, 440, 1.3); flash('#9fd0ff', 0.4, 0.55); burst(x, y, pal, 40, { speed: 700 }); return 16;
    case 'dieu-poseidon': wave(pal, 0.04, 1.7); wave([pal[0], '#0a3f66', '#1689b4', '#9ff0ff'], 0.3, 1.5, 0.12); wet(x, y, pal, 50); rise('blob', pal, 18, 420, { size: 11, min: 4 }); return 11;
    case 'dieu-hades': mist(pal, 0.55, 2); flame(['#06060f', '#0f5a44', '#2bffa5', '#eafff0'], 0.42, 1.7); souls(['#04140c', '#1f8a5c', '#6dffbc', '#f0fff6'], 11); shock(x, y, pal, 260); return 10;
    case 'dieu-ares': impact(x, y, pal); [-0.95, 0.85, -0.35].forEach((a, i) => slash(x + R(-14, 14), y + (i - 1) * 46, pal, 520, a, 0.04 + i * 0.12, 0.13, 0.7)); splat(x, y, pal, 34, 680); shock(x, y, pal, 280, 0.5, 0.1); return 14;
    case 'dieu-aphrodite': vortex(x, y, pal, 300, 1.7, 2.6, 2); flow('petal', [pal, ['#2a0718', '#e0709a', '#ffc2d6', '#ffffff']], 46); swirl(x, y, 'petal', pal, 26, 190); return 2;
    case 'dieu-apollon': impact(x, y, pal, 0.3); sunrays(x, y, pal, 620, 1.9, 0.5); shock(x, y, pal, 320, 0.7); flash('#ffdf8a', 0.45, 0.4); shards(x, y, pal, 20); rise('spark', pal, 30, 520); return 8;
    case 'dieu-artemis': crescent(x, y, pal, 200, 1.5); arrows(x, y, pal, 8); rise('mote', pal, 26, 300, { size: 4 }); flow('leaf', PAL.jade, 12); return 6;
    case 'dieu-athena': impact(x, y, pal, 0.36); shield(x, y, pal, 300, 1.6, 44, 2); shock(x, y, pal, 300, 0.6); shock(x, y, pal, 210, 0.6, 0.16); swirl(x, y, 'feather', PAL.sable, 12, 170); return 8;
    case 'dieu-cronos': vortex(x, y, pal, 320, 1.8, 4, 2.6); dial(x, y, pal, 175, 1.6); flow('mote', pal, 50, { min: 2, size: 4 }); return 6;
    case 'dieu-demeter': vines(x, y, pal, 9, 300, 1.9); swirl(x, y, 'leaf', [pal, PAL.sable, PAL.or], 46, 220, { size: 14 }); sunrays(x, y, PAL.or, 420, 1.6, 0.2, 0.8); return 5;
    case 'dieu-dionysos': vortex(x, y, pal, 330, 1.8, 3.6, 2.2); splat(x, y, pal, 40, 560); rise('blob', [pal, PAL.terre], 26, 380, { size: 13, min: 5 }); swirl(x, y, 'leaf', PAL.terre, 12, 190); return 6;
    case 'dieu-hephaistos': impact(x, y, pal); crack(x, y, pal, 520, 1.7); shock(x, y + 40, pal, 320, 0.55); burst(x, y + 60, pal, 90, { speed: 900, g: 1100, lift: 260, life: 1.2, size: 6 }); puff(x, y + 90, [INK, '#2c1a1c', '#5f4038', '#ff9a3a'], 22, { back: true, speed: 380, size: 40, hot: true }); return 18;
    case 'dieu-hera': plumes(x, y, pal, 1.8); sunrays(x, y, pal, 460, 1.7, 0.2, 0.8); swirl(x, y, 'mote', PAL.or, 30, 220, { min: 2, size: 4 }); return 5;
    case 'dieu-hermes': gusts(pal, 42); gusts(PAL.or, 10); swirl(x, y, 'feather', pal, 22, 190, { size: 16 }); return 6;
    case 'dieu-hestia': fireAt(x, H, W * 1.1, H * 0.9, pal, 1.9, 1); flame(pal, 0.36, 1.6); rise('spark', pal, 40, 480); return 5;
    case 'dieu-rhea': crack(x, y, pal, 480, 1.7); vines(x, y, pal, 8, 280, 1.9); [190, 320].forEach((r, i) => shock(x, y, i % 2 ? PAL.or : pal, r, 0.6, i * 0.2, 5)); swirl(x, y, 'leaf', [pal, PAL.or], 22, 200); return 9;
    case 'heros-phoenix': fireAt(x, H, W * 1.1, H * 0.9, pal, 1.5, 1); flame(pal, 0.34, 1.2); swirl(x, y, 'feather', [INK, pal[2], '#ffb02e', '#ffdf6a'], 22, 180); return 7;
    case 'heros-pegase': case 'heros-griffon': gusts(PAL.air, 14); swirl(x, y, 'feather', d.id === 'heros-griffon' ? PAL.sable : PAL.air, 24, 180, { size: 16 }); shock(x, y, pal, 220); return 5;
    case 'heros-sirene': wave(pal, 0.36, 1.35); rise('blob', pal, 26, 380, { size: 12, min: 4 }); return 4;
    case 'heros-biche': swirl(x, y, 'leaf', [PAL.or, PAL.jade], 30, 190); sunrays(x, y, PAL.or, 380, 1.2); return 3;
    case 'heros-centaure': arrows(x, y, PAL.or, 5); shock(x, y, pal, 200); return 5;
    case 'creature-meduse': crack(x, y, ['#0a0c0a', '#3c463c', '#9fb89a', '#eaffdc'], 420, 1.4, 0, 2); mist(pal, 0.45, 1.4); return 9;
    case 'creature-dragon': case 'creature-chimere': flame(pal, 0.62, 1.4); claws(x, y, pal, 300); puff(x, y, [INK, '#2c1a1c', '#5f4038', '#ff9a3a'], 18, { back: true, speed: 360, size: 34 }); return 11;
    case 'creature-cerbere': claws(x, y, pal, 340); mist(pal, 0.5, 1.5); return 10;
    case 'evenement-midas': sunrays(x, y, PAL.or, 460, 1.5, 0.3); for (let i = 0; i < N(26); i++) parts.push({ kind: 'img', img: coin, x: R(0, W), y: R(-260, -20), vx: R(-20, 20), vy: R(100, 260), g: 760, life: -R(0, 0.5), max: 1.6, size: R(20, 34), spin: R(5, 11), pal: PAL.or }); kick(); return 4;
    default:
  }
  if (d.fam === 'dieu') { sunrays(x, y, pal, 500, 1.6); shock(x, y, pal, 280); shards(x, y, pal, 18); return 8; }
  if (d.fam === 'titan') {
    impact(x, y, pal, 0.3, 0.25); crack(x, y, pal, 560, 1.9); shock(x, y, pal, 340, 0.65); shock(x, y, pal, 230, 0.6, 0.14); puff(x, y + 130, [INK, '#1e1420', '#4a3440', '#8a6a68'], 26, { back: true, speed: 460, size: 46, flat: 0.5, w: 120 }); shards(x, y, [INK, '#3a2c34', '#6f5a60', '#c9b4a8'], 26, 760);
    if (pal === PAL.eau) wave(pal, 0.28, 1.5, 0.1); else if (pal === PAL.or) sunrays(x, y, pal, 560, 1.7, 0.3); else if (pal === PAL.lune) crescent(x, y, pal, 200, 1.5); else if (pal === PAL.zeus) bolts(x, y, pal, 5); else flame(pal, 0.4, 1.5);
    return 18;
  }
  if (d.fam === 'creature') { claws(x, y, pal, 320); puff(x, y, [INK, pal[0], pal[1], pal[2]], 20, { back: true, speed: 340, size: 32 }); burst(x, y, pal, 22, { speed: 460 }); return 9; }
  if (d.fam === 'heros') { sunrays(x, y, pal, 400, 1.2, 0.3, 0.9); shock(x, y, PAL.or, 230, 0.5); shards(x, y, PAL.or, 14, 460); return 6; }
  if (d.fam === 'legende') { const dark = d.id.includes('damnation') || d.id.includes('outre'); mist(dark ? PAL.hades : pal, 0.5, 1.5); if (dark) souls(PAL.hades, 7); else swirl(x, y, 'leaf', pal, 24, 170); return 4; }
  if (d.fam === 'poison') { splat(x, y, pal, 26, 420); rise('blob', pal, 22, 300, { size: 13, min: 4 }); puff(x, y, [INK, '#3a1f4e', '#8a4dbb', '#e0b0ff'], 16, { back: true, speed: 260, size: 30 }); return 4; }
  if (E) { shock(x, y, pal, 250); element(E, x, y, d.fam === 'divin' ? 1.2 : 1); return 7; }
  sunrays(x, y, PAL.or, 420, 1.3, 0.25); shock(x, y, PAL.or, 220, 0.5); burst(x, y, PAL.or, 24, { speed: 420 });
  return 5;
}
/** Une sleeve se referme sur un personnage. */
export function sealed(x, y, pal, w) { shield(x, y, [INK, pal[1], pal[2], '#ffffff'], w * 1.2, 1.2, 26); shock(x, y, pal, w * 1.25, 0.5); shock(x, y, PAL.verre, w * 0.9, 0.5, 0.08); shards(x, y, PAL.verre, 18, 520); flash('#ffffff', 0.2, 0.3); }
export function strike(from, to, d) {
  const pal = palOf(d);
  if (d.fam === 'titan') { bolt(from.x, from.y, to.x, to.y, pal, 0.45, 0, 15); crack(to.x, to.y, pal, 170, 0.8, 0, 2); } else if (d.fam === 'sleeve') { bolt(to.x + 20, -30, to.x, to.y, PAL.zeus, 0.55, 0, 18); bolt(to.x - 60, -30, to.x, to.y, PAL.zeus, 0.4, 0.06, 9); } else [-18, 0, 18].forEach((o, i) => slash(to.x + o, to.y, pal, 190, 1.05, i * 0.045, 0.1, 0.45));
  impact(to.x, to.y, pal, 0.2, 0.13); shock(to.x, to.y, pal, 150, 0.45); burst(to.x, to.y, pal, 26, { speed: 520 });
}
let party = 0;
export function victory(pal = PAL.or) {
  const id = ++party; let n = 0; sunrays(W / 2, H * 0.27, PAL.or, Math.max(W, 420) * 1.1, 9, 0.16, 0.9); shock(W / 2, H * 0.27, PAL.or, 340, 0.8);
  const go = () => { if (id !== party || n++ > 9) return; const x = R(W * 0.1, W * 0.9), y = R(H * 0.06, H * 0.4); shock(x, y, pickOf([PAL.or, pal, PAL.azur]), 90, 0.45); shards(x, y, pickOf([PAL.or, pal, PAL.rose, PAL.azur]), 12, 420); setTimeout(go, 430); }; go(); flow('petal', [PAL.or, pal], 30);
}
export function defeat() { party++; mist(PAL.sang, 0.55, 5, 1); flow('mote', PAL.titan, 30, { min: 2, size: 4 }); }
export function doom() { impact(W / 2, H / 2, PAL.titan, 0.2, 0.3); crack(W / 2, H * 0.36, PAL.titan, Math.max(W, H) * 0.75, 3); flame(PAL.titan, 0.3, 2.6); souls(PAL.sang, 8); flash('#ff1a2a', 0.9, 0.6); rise('spark', PAL.titan, 60, 560); }
/** Foudre de l'écran titre. */
export function homeBolt(x, y) { const a = R(-0.5, 0.5); bolt(x, y, x + R(0.2, 0.55) * W * (Math.random() < 0.5 ? -1 : 1), y + R(-0.3, 0.12) * H, PAL.zeus, 0.34, 0, 6); bolt(x, y, x + Math.sin(a) * 120, y + R(60, 150), PAL.zeus, 0.25, 0.05, 4); burst(x, y, PAL.zeus, 7, { speed: 260, size: 3.4 }); }
export const now = () => clock;
