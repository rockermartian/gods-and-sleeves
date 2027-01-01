import { think } from './ai.js';
onmessage = (e) => { const { id, s, level, budget } = e.data; postMessage({ id, m: think(s, level, budget) }); };
