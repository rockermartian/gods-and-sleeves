// Sauvegarde locale : options, statistiques et partie en cours.
import { migrate } from './engine.js';
const get = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible : on joue sans sauvegarde */ } };
// reprise des sauvegardes de l'ancienne adresse de test /v2/ (clés gs2.*) : réglages, statistiques les plus fournies, et partie en cours s'il n'y en a pas déjà une ici
export function adopt(ls) {
  const read = (k) => { try { return JSON.parse(ls.getItem(k)); } catch { return null; } }, games = (t) => (t ? [...(t.w || []), ...(t.l || [])].reduce((a, b) => a + b, 0) : -1);
  const o = ls.getItem('gs2.opts'), t = ls.getItem('gs2.stats'), g = ls.getItem('gs2.game');
  if (o) ls.setItem('gs.opts', o);
  if (t && games(read('gs2.stats')) >= games(read('gs.stats'))) ls.setItem('gs.stats', t);
  if (g && !ls.getItem('gs.game')) ls.setItem('gs.game', g);
  for (const k of ['opts', 'stats', 'game']) ls.removeItem('gs2.' + k);
}
try { adopt(localStorage); } catch { /* stockage indisponible */ }
export const opts = get('gs.opts', { fast: false, low: false, flash: !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, vibrate: true, replay: false, level: 1, len: 'normale', seen: false, orient: 'auto' });
export const stats = get('gs.stats', { w: [0, 0, 0], l: [0, 0, 0], best: 0 });
export const saveOpts = () => put('gs.opts', opts);
export const saveStats = () => put('gs.stats', stats);
export const saveGame = (s, level) => put('gs.game', { s, level });
export const clearGame = () => { try { localStorage.removeItem('gs.game'); } catch { /* idem */ } };
export const loadGame = () => { const g = get('gs.game', {}); return g.s && (g.s.v === 1 || g.s.v === 2) && !g.s.over ? { ...g, s: migrate(g.s) } : null; };
