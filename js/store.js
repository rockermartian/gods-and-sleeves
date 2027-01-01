// Sauvegarde locale : options, statistiques et partie en cours.
const get = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible : on joue sans sauvegarde */ } };
// la v2 publiée dans /v2/ partage le domaine de la version principale : elle a ses propres clés, et reprend au départ les réglages de l'autre
const P = /\/v2\//.test(globalThis.location?.pathname || '') ? 'gs2.' : 'gs.';
if (P === 'gs2.') try { for (const k of ['opts', 'stats']) if (!localStorage.getItem(P + k) && localStorage.getItem(`gs.${k}`)) localStorage.setItem(P + k, localStorage.getItem(`gs.${k}`)); } catch { /* stockage indisponible */ }
export const opts = get(P + 'opts', { fast: false, low: false, flash: !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, vibrate: true, replay: false, level: 1, len: 'normale', seen: false, orient: 'auto' });
export const stats = get(P + 'stats', { w: [0, 0, 0], l: [0, 0, 0], best: 0 });
export const saveOpts = () => put(P + 'opts', opts);
export const saveStats = () => put(P + 'stats', stats);
export const saveGame = (s, level) => put(P + 'game', { s, level });
export const clearGame = () => { try { localStorage.removeItem(P + 'game'); } catch { /* idem */ } };
export const loadGame = () => { const g = get(P + 'game', {}); return g.s && g.s.v === 1 && !g.s.over ? g : null; };
