// Moteur d'effets visuels : particules additives, éclairs, ondes, signatures divines. Canvas 2D, sans dépendance.
export const COLORS = {
  terre: '#8fd14f', eau: '#45c8ff', air: '#cfe8ee', feu: '#ff7a2e', foudre: '#ffd84a', sleeve: '#ffe9a0',
  dieu: '#ffc24d', heros: '#7fd0ff', creature: '#b65cff', legende: '#9be564', titan: '#ff3b3b', domaine: '#ffb347', site: '#ffb347',
  divin: '#e0a070', poison: '#c77dff', event: '#d5dbe6',
};
let cv, cx, W = 0, H = 0, dpr = 1, parts = [], tasks = [], running = false, last = 0, ambient = null, low = false;
const TAU = Math.PI * 2;
const R = (a, b) => a + Math.random() * (b - a);
const sprites = new Map();

function glow(color) { // halo pré-rendu : bien moins cher qu'un shadowBlur
  let s = sprites.get(color);
  if (s) return s;
  s = document.createElement('canvas'); s.width = s.height = 64;
  const c = s.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(0.18, color); g.addColorStop(0.45, color + '66'); g.addColorStop(1, color + '00');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  sprites.set(color, s);
  return s;
}
const coin = new Image(); coin.src = 'assets/ui/coin-or.webp';

export function init(canvas) { cv = canvas; cx = cv.getContext('2d'); resize(); addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { last = 0; kick(); }); }
export function setLow(v) { low = v; }
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
}
export function setAmbient(kind) { ambient = kind; kick(); }
function kick() { if (!running && !document.hidden) { running = true; last = 0; requestAnimationFrame(frame); } }

function frame(t) {
  const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t;
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx.clearRect(0, 0, W, H);
  if (ambient && !low && parts.length < 60 && Math.random() < dt * ambient.rate) {
    parts.push({ x: R(0, W), y: ambient.up ? H + 10 : -10, vx: R(-12, 12), vy: ambient.up ? R(-46, -18) : R(18, 40), life: 0, max: R(4, 8), size: R(3, 8), color: ambient.colors[Math.floor(R(0, ambient.colors.length))], wob: R(0.5, 2), a: 0.5 });
  }
  cx.globalCompositeOperation = 'lighter';
  for (let i = tasks.length - 1; i >= 0; i--) { const k = tasks[i]; k.t += dt; if (k.t >= k.d) { tasks.splice(i, 1); k.end?.(); } else if (k.t >= 0) { cx.save(); k.draw(k.t / k.d, dt); cx.restore(); } }
  let n = 0;
  for (const p of parts) {
    p.life += dt;
    if (p.life >= p.max) continue;
    if (p.life < 0) { parts[n++] = p; continue; }
    const k = p.life / p.max;
    if (p.to) { // particule guidée vers une cible
      const e = k * k * (3 - 2 * k), m = Math.sin(k * Math.PI);
      p.x = p.x0 + (p.to.x - p.x0) * e + p.ox * m; p.y = p.y0 + (p.to.y - p.y0) * e + p.oy * m;
    } else {
      p.vy += (p.g || 0) * dt; if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; }
      p.x += (p.vx + (p.wob ? Math.sin(p.life * p.wob * 3 + p.size) * 22 : 0)) * dt; p.y += p.vy * dt;
    }
    const a = (p.a ?? 1) * (k < 0.12 ? k / 0.12 : p.to ? 1 : 1 - (k - 0.12) / 0.88);
    cx.globalAlpha = a;
    if (p.img) {
      cx.globalCompositeOperation = 'source-over';
      const w = p.size * Math.abs(Math.cos(p.life * p.spin)) + 2;
      cx.drawImage(p.img, p.x - w / 2, p.y - p.size / 2, w, p.size);
      cx.globalCompositeOperation = 'lighter';
    } else if (p.shape === 'petal') {
      cx.globalCompositeOperation = 'source-over'; cx.fillStyle = p.color;
      cx.beginPath(); cx.ellipse(p.x, p.y, p.size, p.size * 0.5 * Math.abs(Math.sin(p.life * 3 + p.size)) + 1, p.life * 2 + p.size, 0, TAU); cx.fill();
      cx.globalCompositeOperation = 'lighter';
    } else {
      const s = p.size * (p.grow ? 1 + k * p.grow : 1 - k * 0.5) * 2;
      cx.drawImage(glow(p.color), p.x - s, p.y - s, s * 2, s * 2);
    }
    parts[n++] = p;
  }
  parts.length = n;
  cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  if (document.hidden || (!parts.length && !tasks.length && !(ambient && !low))) { running = false; cx.clearRect(0, 0, W, H); return; }
  requestAnimationFrame(frame);
}
const N = (n) => Math.ceil(low ? n * 0.35 : n);
const task = (d, draw, delay = 0) => { tasks.push({ t: -delay, d, draw }); kick(); };

// ---------- Primitives ----------
export function burst(x, y, color, n = 24, o = {}) {
  const sp = o.speed || 220;
  for (let i = 0; i < N(n); i++) { const a = R(0, TAU), v = R(0.2, 1) * sp; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.lift || 0), life: 0, max: R(0.35, o.life || 0.9), size: R(2, o.size || 6), color, g: o.g ?? 160, drag: 1.6 }); }
  kick();
}
export function ring(x, y, color, size = 130, d = 0.55, delay = 0) {
  task(d, (k) => { const e = 1 - (1 - k) ** 3; cx.globalAlpha = 1 - k; cx.strokeStyle = color; cx.lineWidth = 10 * (1 - k) + 1; cx.beginPath(); cx.arc(x, y, size * e, 0, TAU); cx.stroke(); cx.globalAlpha = (1 - k) * 0.25; cx.lineWidth = 34 * (1 - k); cx.stroke(); }, delay);
}
export function flash(color = '#ffffff', d = 0.3, a = 0.5) { task(d, (k) => { const g = cx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, H * 0.62); g.addColorStop(0, '#fff'); g.addColorStop(0.25, color); g.addColorStop(1, color + '00'); cx.globalAlpha = a * (1 - k) ** 2; cx.fillStyle = g; cx.fillRect(0, 0, W, H); }); }
export function bloom(x, y, color, size = 160, d = 0.5) { task(d, (k) => { const s = size * (0.6 + k * 0.8); cx.globalAlpha = 1 - k; cx.drawImage(glow(color), x - s, y - s, s * 2, s * 2); }); }

function boltPath(x1, y1, x2, y2, rough) {
  let pts = [[x1, y1], [x2, y2]];
  for (let it = 0, r = rough; it < 6; it++, r *= 0.55) {
    const q = [pts[0]];
    for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i]; q.push([(a + c) / 2 + R(-r, r), (b + d) / 2 + R(-r, r) * 0.6], pts[i]); }
    pts = q;
  }
  return pts;
}
const stroke = (pts) => { cx.beginPath(); pts.forEach(([x, y], i) => (i ? cx.lineTo(x, y) : cx.moveTo(x, y))); cx.stroke(); };
export function bolt(x1, y1, x2, y2, color = '#8fd8ff', d = 0.38, delay = 0) {
  const rough = Math.hypot(x2 - x1, y2 - y1) * 0.14;
  let main = boltPath(x1, y1, x2, y2, rough), side = [], re = 0;
  const mk = () => { side = [0, 1].map(() => { const p = main[Math.floor(R(8, main.length - 8))]; return boltPath(p[0], p[1], p[0] + R(-70, 70), p[1] + R(20, 90), 14); }); };
  mk();
  task(d, (k) => {
    if (k > 0.35 && re === 0) { re = 1; main = boltPath(x1, y1, x2, y2, rough); mk(); }
    cx.lineJoin = 'round'; cx.globalAlpha = (1 - k) * (Math.random() < 0.15 ? 0.3 : 1);
    cx.strokeStyle = color; cx.lineWidth = 9; cx.globalAlpha *= 0.35; stroke(main); cx.globalAlpha /= 0.35;
    cx.lineWidth = 3.5; stroke(main); side.forEach(stroke);
    cx.strokeStyle = '#fff'; cx.lineWidth = 1.6; stroke(main);
  }, delay);
}
export function stream(from, to, color, n = 14, d = 0.55, img) {
  for (let i = 0; i < N(n); i++) parts.push({ x0: from.x, y0: from.y, x: from.x, y: from.y, to, ox: R(-70, 70), oy: R(-60, 20), life: -i * 0.028, max: d * R(0.8, 1.1), size: img ? 24 : R(3, 7), color, img, spin: R(5, 9) });
  kick();
}
export const coins = (from, to, n) => stream(from, to, COLORS.foudre, Math.min(12, n) / (low ? 0.35 : 1), 0.6, coin);
export function spill(x, y, n) { for (let i = 0; i < n; i++) parts.push({ x, y, vx: R(-120, 120), vy: R(-220, -60), g: 700, life: 0, max: 0.9, size: 22, img: coin, spin: R(6, 12) }); kick(); }
export function slash(x, y, color, len = 190, ang = -0.8, delay = 0) {
  task(0.32, (k) => {
    const e = 1 - (1 - k) ** 4, h = len / 2;
    cx.translate(x, y); cx.rotate(ang); cx.globalAlpha = 1 - k * k;
    const g = cx.createLinearGradient(-h, 0, h, 0); g.addColorStop(0, color + '00'); g.addColorStop(0.5, '#fff'); g.addColorStop(1, color);
    cx.fillStyle = g; cx.beginPath(); cx.moveTo(-h, 0); cx.quadraticCurveTo(0, -9 * (1 - k), -h + len * e, 0); cx.quadraticCurveTo(0, 9 * (1 - k), -h, 0); cx.fill();
   
  }, delay);
}
export function rays(x, y, color, d = 1.2, size = 320, n = 14) {
  const ph = R(0, TAU);
  task(d, (k) => {
    cx.translate(x, y); cx.rotate(ph + k * 0.5);
    const g = cx.createRadialGradient(0, 0, 10, 0, 0, size); g.addColorStop(0, color + 'aa'); g.addColorStop(1, color + '00');
    cx.fillStyle = g; cx.globalAlpha = Math.sin(k * Math.PI) * 0.6;
    for (let i = 0; i < n; i++) { cx.rotate(TAU / n); cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(size, -size * 0.07); cx.lineTo(size, size * 0.07); cx.fill(); }
  });
}
function swirl(x, y, cols, n, rad = 150, shape) {
  for (let i = 0; i < N(n); i++) { const a = R(0, TAU), r = R(rad * 0.5, rad); parts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.sin(a) * 190 - Math.cos(a) * 60, vy: Math.cos(a) * 190 - Math.sin(a) * 60, life: -R(0, 0.3), max: R(0.6, 1.3), size: shape ? R(5, 10) : R(3, 8), color: cols[i % cols.length], drag: 1.1, shape }); }
  kick();
}
function fall(cols, n, shape) { for (let i = 0; i < N(n); i++) parts.push({ x: R(-20, W), y: R(-H * 0.3, H * 0.3), vx: R(10, 70), vy: R(90, 240), life: -R(0, 0.4), max: R(1, 2), size: R(5, 10), color: cols[i % cols.length], wob: R(0.5, 1.5), shape }); kick(); }
function rise(cols, n, sp = 260) { for (let i = 0; i < N(n); i++) parts.push({ x: R(0, W), y: H + R(0, 60), vx: R(-20, 20), vy: -R(0.5, 1) * sp, life: -R(0, 0.5), max: R(0.9, 1.8), size: R(5, 14), color: cols[i % cols.length], wob: R(0.5, 1.6), grow: 0.5, a: 0.8 }); kick(); }
function streaks(cols, n) { for (let i = 0; i < N(n); i++) { const y = R(0, H), l = R(90, 260), c = cols[i % cols.length], dl = R(0, 0.45); task(R(0.25, 0.5), (k) => { const x = -l + (W + 2 * l) * k; const g = cx.createLinearGradient(x - l, 0, x, 0); g.addColorStop(0, c + '00'); g.addColorStop(1, c); cx.globalAlpha = 0.7; cx.fillStyle = g; cx.fillRect(x - l, y, l, 2); }, dl); } }
function wave(cols) {
  cols.forEach((c, i) => task(1.1, (k) => {
    const y = H + 60 - (H + 260) * Math.sin(Math.min(1, k * 1.15) * Math.PI / 2) * (0.75 + i * 0.1) + Math.max(0, k - 0.6) * H * 1.6;
    const g = cx.createLinearGradient(0, y, 0, y + 340); g.addColorStop(0, c); g.addColorStop(1, c + '00');
    cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 0.55 * (1 - k * 0.5); cx.fillStyle = g; cx.beginPath(); cx.moveTo(0, H);
    for (let x = 0; x <= W; x += 14) cx.lineTo(x, y + Math.sin(x * 0.022 + k * 9 + i * 2) * 20 + Math.sin(x * 0.05 - k * 6) * 8);
    cx.lineTo(W, H); cx.fill();
    if (!low && Math.random() < 0.8) parts.push({ x: R(0, W), y: y + R(-10, 20), vx: R(-40, 40), vy: R(-160, -30), g: 380, life: 0, max: R(0.4, 0.9), size: R(2, 5), color: '#dff6ff' });
  }, i * 0.08));
}
function clock(x, y) {
  task(1.2, (k) => {
    cx.translate(x, y); cx.strokeStyle = '#ffd98a'; cx.globalAlpha = Math.sin(k * Math.PI); cx.lineWidth = 2.5; const r = 150;
    cx.beginPath(); cx.arc(0, 0, r, 0, TAU); cx.stroke(); cx.beginPath(); cx.arc(0, 0, r * 0.86, 0, TAU); cx.stroke();
    for (let i = 0; i < 12; i++) { cx.save(); cx.rotate(i * TAU / 12); cx.beginPath(); cx.moveTo(0, -r * 0.86); cx.lineTo(0, -r); cx.stroke(); cx.restore(); }
    for (const [l, sp] of [[0.8, -9], [0.5, -2]]) { cx.save(); cx.rotate(sp * (k ** 0.5) * 2); cx.lineWidth = 5; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(0, -r * l); cx.stroke(); cx.restore(); }
  });
}
function cracks(x, y, color) { for (let i = 0; i < 7; i++) { const a = i * TAU / 7 + R(-0.2, 0.2), l = R(180, 360); bolt(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, color, 0.6, i * 0.02); } }

// ---------- Signatures ----------
/** Effet joué à l'impact quand une carte entre en jeu. Renvoie l'intensité de la secousse. */
export function signature(d, x, y) {
  const c = COLORS[d.fam];
  bloom(x, y, c, 220); ring(x, y, c, 190);
  switch (d.id) {
    case 'dieu-zeus': for (let i = 0; i < 9; i++) bolt(R(0, W), -20, R(W * 0.1, W * 0.9), R(H * 0.3, H), '#7fc8ff', 0.5, i * 0.09); bolt(x, -20, x, y, '#bfe6ff', 0.6); flash('#cfeaff', 0.5, 0.7); return 14;
    case 'dieu-poseidon': wave(['#0d5f8f', '#1593b8', '#49d3e0']); return 9;
    case 'dieu-hades': rise(['#2effa0', '#7a4dff', '#19c58a'], 70, 320); rays(x, y, '#3affa0'); return 8;
    case 'dieu-ares': [-0.9, -0.6, 0.7].forEach((a, i) => slash(x + R(-20, 20), y + R(-40, 40), '#ff2a2a', 420, a, i * 0.1)); burst(x, y, '#ff5a2a', 50, { speed: 420 }); return 11;
    case 'dieu-aphrodite': fall(['#ffb3cf', '#ff85b3', '#ffe0ec'], 70, 'petal'); rays(x, y, '#ff9cc4'); return 2;
    case 'dieu-apollon': rays(x, y, '#ffcf4a', 1.4, 420, 18); flash('#ffdf8a', 0.5, 0.45); burst(x, y, '#ffd45a', 40, { speed: 380 }); return 5;
    case 'dieu-artemis': for (let i = 0; i < 5; i++) slash(W / 2, y - 120 + i * 60, '#bfe9ff', W * 1.3, -0.25, i * 0.07); rise(['#bfe9ff', '#7fe0c0'], 24); return 5;
    case 'dieu-athena': [120, 180, 240].forEach((r, i) => ring(x, y, '#ffdf9a', r, 0.7, i * 0.12)); rays(x, y, '#ffe7b0'); return 6;
    case 'dieu-cronos': clock(x, y); fall(['#e8c06a', '#ffe0a0'], 50); return 5;
    case 'dieu-demeter': swirl(x, y, ['#ffd45a', '#a8d84a', '#e89a3a'], 60, 190, 'petal'); return 3;
    case 'dieu-dionysos': swirl(x, y, ['#a04dff', '#d85cff', '#6ad84a'], 70, 190); return 4;
    case 'dieu-hephaistos': burst(x, y + 60, '#ff9a2e', 90, { speed: 520, g: 700, lift: 160 }); flash('#ff8a2a', 0.35, 0.45); return 13;
    case 'dieu-hera': rays(x, y, '#35e0c0', 1.3, 380, 22); swirl(x, y, ['#35e0c0', '#ffd45a', '#3a7bff'], 40); return 4;
    case 'dieu-hermes': streaks(['#ffffff', '#bfe0ff', '#ffe0a0'], 46); return 4;
    case 'dieu-hestia': rise(['#ff9a3a', '#ffd06a', '#ff6a2a'], 60, 300); return 4;
    case 'dieu-rhea': [110, 170, 230].forEach((r, i) => ring(x, y, i % 2 ? '#9be564' : '#ffd45a', r, 0.9, i * 0.1)); swirl(x, y, ['#9be564', '#ffd45a'], 34); return 5;
    default:
  }
  if (d.fam === 'titan') { cracks(x, y, '#ff3b2a'); flash('#ff2a1a', 0.45, 0.4); rise(['#ff4a2a', '#ff9a3a'], 40, 260); return 15; }
  if (d.fam === 'creature') { [-30, 0, 30].forEach((o, i) => slash(x + o, y, '#b65cff', 240, 1.1, i * 0.05)); burst(x, y, '#c77dff', 34, { speed: 300 }); return 7; }
  if (d.fam === 'heros') { rays(x, y, '#7fd0ff', 0.9, 260, 12); burst(x, y, '#ffe0a0', 30, { speed: 300 }); return 4; }
  if (d.fam === 'legende') { rise(['#9be564', '#45e0a0'], 30, 300); swirl(x, y, ['#9be564', '#d8ff9a'], 26); return 3; }
  if (d.el !== undefined) {
    const k = ['terre', 'eau', 'air', 'feu', 'foudre'][d.el], col = COLORS[k];
    if (d.fam === 'poison') rise([col, '#c77dff'], 24, 200);
    else if (k === 'eau') wave(['#0d5f8f', '#49d3e0']); else if (k === 'air') streaks(['#ffffff', '#cfe8ee'], 30); else if (k === 'feu') rise(['#ff7a2e', '#ffd06a'], 44, 320);
    else if (k === 'foudre') for (let i = 0; i < 5; i++) bolt(R(0, W), -20, x + R(-80, 80), y + R(-80, 80), '#ffe27a', 0.5, i * 0.07); else swirl(x, y, [col, '#4f8f2f'], 40, 180, 'petal');
    burst(x, y, col, 30, { speed: 300 });
    return 5;
  }
  rays(x, y, '#ffe9b0', 1, 300); burst(x, y, '#fff2c8', 34, { speed: 320 });
  return 4;
}
export function strike(from, to, fam) {
  if (fam === 'titan') { bolt(from.x, from.y, to.x, to.y, '#ff4a2a', 0.45); burst(to.x, to.y, '#ff5a2a', 40, { speed: 340 }); } else if (fam === 'sleeve') { bolt(to.x, -20, to.x, to.y, '#ffe27a', 0.5); burst(to.x, to.y, '#ffe27a', 40, { speed: 340 }); } else {
    const c = COLORS[fam] || '#fff'; [-14, 0, 14].forEach((o, i) => slash(to.x + o, to.y, c, 130, 0.9, i * 0.05)); burst(to.x, to.y, c, 26);
  }
  ring(to.x, to.y, '#fff', 80, 0.4);
}
export function victory() { const id = setInterval(() => { burst(R(W * 0.15, W * 0.85), R(H * 0.1, H * 0.45), ['#ffd45a', '#7fd0ff', '#ff9cc4', '#9be564'][Math.floor(R(0, 4))], 36, { speed: 300, life: 1.4 }); }, 420); setTimeout(() => clearInterval(id), 4200); rays(W / 2, H * 0.3, '#ffcf4a', 4, 520, 20); }
export function doom() { cracks(W / 2, H / 2, '#ff2a3a'); flash('#ff1a2a', 1.2, 0.8); rise(['#ff2a3a', '#ff7a2e'], 80, 360); }
