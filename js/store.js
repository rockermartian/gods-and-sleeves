// Sauvegarde locale : options, statistiques et partie en cours.
const get = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible : on joue sans sauvegarde */ } };
export const opts = get('gs.opts', { fast: false, low: false, flash: !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, vibrate: true, replay: false, level: 1, len: 'normale', seen: false });
export const stats = get('gs.stats', { w: [0, 0, 0], l: [0, 0, 0], best: 0 });
export const saveOpts = () => put('gs.opts', opts);
export const saveStats = () => put('gs.stats', stats);
export const saveGame = (s, level) => put('gs.game', { s, level });
export const clearGame = () => { try { localStorage.removeItem('gs.game'); } catch { /* idem */ } };
export const loadGame = () => { const g = get('gs.game', {}); return g.s && g.s.v === 1 && !g.s.over ? g : null; };
