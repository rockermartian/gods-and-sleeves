// Définition de toutes les cartes du jeu (transcrites depuis les visuels et le livret).
export const EL = ['terre', 'eau', 'air', 'feu', 'foudre'];
export const EL_NAME = ['Terre', 'Eau', 'Air', 'Feu', 'Foudre', 'Sleeve'];
export const TERRE = 0, EAU = 1, AIR = 2, FEU = 3, FOUDRE = 4, SLEEVE = 5;

export const FAMILY = {
  dieu: 'Dieu', heros: 'Héros', creature: 'Créature', legende: 'Légende', titan: 'Titan', domaine: 'Domaine',
  site: 'Cité', divin: 'Élément divin', poison: 'Poison', event: 'Événement', element: 'Élément', sleeve: 'Sleeve',
};

const M = []; // pioche Mythologie
// cost : [Terre, Eau, Air, Feu, Foudre]
const add = (id, name, fam, cost, val, fx, text, extra = {}) =>
  M.push({ id, name, fam, cost, val, fx, text, img: id, coin: 0, ...extra });

// ---- Dieux ----
add('dieu-zeus', 'Zeus', 'dieu', [1, 1, 1, 1, 1], 10, [['zeus']],
  'Votre adversaire défausse toute sa main et pioche trois cartes Élément.');
add('dieu-hades', 'Hadès', 'dieu', [1, 0, 0, 3, 0], 8, [['hades']],
  'Ressuscitez un Dieu, ou choisissez deux Alliés dans la pioche (sans gagner leurs Drachmes).');
add('dieu-poseidon', 'Poséidon', 'dieu', [0, 4, 0, 0, 0], 8, [['swap']],
  'Échangez votre main avec celle de votre adversaire.');
add('dieu-aphrodite', 'Aphrodite', 'dieu', [2, 0, 2, 0, 0], 6, [['rob', 2], ['lose', 2]],
  'Piochez 2 cartes dans la main de votre adversaire, il perd 2 Drachmes.');
add('dieu-apollon', 'Apollon', 'dieu', [0, 0, 1, 3, 0], 6, [['allyDeck', 2]], 'Piochez 2 cartes Alliés.');
add('dieu-ares', 'Arès', 'dieu', [2, 0, 0, 2, 0], 6, [['rob', 1], ['lose', 2], ['again']],
  'Piochez une carte dans la main de votre adversaire, il perd 2 Drachmes. Rejouez.');
add('dieu-artemis', 'Artémis', 'dieu', [3, 1, 0, 0, 0], 5, [['allyRiver'], ['again']],
  'Ajoutez 1 carte Allié visible (sans gagner ses Drachmes). Rejouez.');
add('dieu-athena', 'Athéna', 'dieu', [1, 1, 0, 2, 0], 6, [['rob', 2], ['again']],
  'Piochez deux cartes dans la main de votre adversaire. Rejouez.');
add('dieu-cronos', 'Cronos', 'dieu', [0, 0, 0, 0, 1], 3, [['skip']], 'Votre adversaire passe son tour.');
add('dieu-demeter', 'Déméter', 'dieu', [1, 1, 1, 1, 0], 6, [['elemDeck', 4]], 'Piochez 4 cartes Élément.');
add('dieu-dionysos', 'Dionysos', 'dieu', [1, 2, 1, 0, 0], 6, [['allyRiver'], ['allyRiver']],
  'Ajoutez 2 cartes Alliés visibles (sans gagner leurs Drachmes).');
add('dieu-hephaistos', 'Héphaïstos', 'dieu', [0, 1, 2, 1, 0], 6, [['allyRiver'], ['elemRiver'], ['again']],
  'Ajoutez une carte Allié visible (sans gagner ses Drachmes) et une carte Élément visible. Rejouez.');
add('dieu-hera', 'Héra', 'dieu', [0, 2, 2, 0, 0], 5, [['elemRiver'], ['elemRiver'], ['elemRiver']],
  'Ajoutez 3 cartes Élément découvertes à votre main.');
add('dieu-hermes', 'Hermès', 'dieu', [1, 0, 3, 0, 0], 5, [['stealAlly']], 'Prenez une carte Allié à votre adversaire.');
add('dieu-hestia', 'Hestia', 'dieu', [1, 1, 1, 1, 0], 5, [['allyDeck', 2], ['elemDeck', 2]],
  'Piochez 2 cartes Alliés (sans gagner leurs Drachmes) et 2 cartes Élément.');
add('dieu-rhea', 'Rhéa', 'dieu', [0, 0, 0, 0, 1], 3, [['again']], 'Rejouez !');

// ---- Créatures ----
const C = 'creature', H = 'heros', L = 'legende';
const burn = (el) => [['burn', el]];
add('creature-cerbere', 'Cerbère', C, [0, 0, 0, 1, 0], 2, burn(FEU),
  'Votre adversaire défausse toutes ses cartes Feu. Protège un Allié des attaques de Héros.', { guard: [H] });
add('creature-chimere', 'Chimère', C, [1, 0, 0, 0, 0], 2, [['last']], 'Reprenez la dernière carte envoyée dans la défausse.');
add('creature-cyclope', 'Cyclope', C, [0, 0, 0, 0, 1], 2, [],
  'Tant que vous possédez Cyclope, il protège un Allié des attaques de Héros et de Légendes.', { guard: [H, L] });
add('creature-dragon', 'Dragon', C, [0, 0, 1, 0, 0], 2, [['flushE'], ['again']],
  'Défaussez et remplacez la rivière Éléments. Rejouez.');
add('creature-hydre', 'Hydre', C, [0, 0, 1, 0, 0], 2, burn(EAU), 'Votre adversaire défausse toutes ses cartes Eau.');
add('creature-harpie', 'Harpie', C, [0, 0, 1, 0, 0], 2, burn(AIR), 'Votre adversaire défausse toutes ses cartes Air.');
add('creature-lion', 'Lion de Némée', C, [0, 1, 0, 0, 0], 2, [['flushM'], ['againIcon']],
  'Défaussez et remplacez la rivière Mythologie.');
add('creature-lycaon', 'Lycaon', C, [0, 0, 0, 1, 0], 2, [['kill', H]], 'Défaussez un Héros de votre adversaire.');
add('creature-meduse', 'Méduse', C, [0, 0, 0, 1, 0], 2, burn(FOUDRE), 'Votre adversaire défausse toutes ses cartes Foudre.');
add('creature-minotaure', 'Minotaure', C, [1, 0, 0, 0, 0], 2, burn(TERRE), 'Votre adversaire défausse toutes ses cartes Terre.');
add('creature-sanglier', 'Sanglier de Calydon', C, [0, 0, 0, 0, 1], 2, [['kill', H], ['again']],
  'Défaussez un Héros de votre adversaire. Rejouez.');
add('creature-typhon', 'Typhon', C, [1, 0, 0, 0, 0], 2, [['legendRiver']], 'Défaussez une Légende de la rivière Mythologie.');

// ---- Héros ----
add('heros-achille', 'Achille', H, [0, 1, 0, 0, 0], 2, [['legendRiver']], 'Défaussez une Légende de la rivière Mythologie.');
add('heros-andromede', 'Andromède', H, [0, 0, 0, 1, 0], 2, [['flushM'], ['againIcon']],
  'Défaussez et remplacez la rivière Mythologie.');
add('heros-biche', 'Biche de Cérynie', H, [0, 0, 0, 0, 1], 2, [['kill', C], ['againIcon']],
  'Défaussez une Créature de votre adversaire.');
add('heros-cassandre', 'Cassandre', H, [0, 0, 1, 0, 0], 2, [['flushE'], ['againIcon']],
  'Défaussez et remplacez la rivière Éléments.');
add('heros-centaure', 'Centaure', H, [0, 1, 0, 0, 0], 2, [['elemType', TERRE], ['skip']],
  'Piochez deux cartes Terre. Votre adversaire passe son tour.');
add('heros-griffon', 'Griffon', H, [0, 0, 1, 0, 0], 2, [['kill', C]], 'Défaussez une Créature de votre adversaire.');
add('heros-heracles', 'Héraclès', H, [0, 0, 1, 0, 0], 2, [['elemType', FEU]],
  'Piochez deux cartes Feu. Protège un Allié des attaques de Créature.', { guard: [C] });
add('heros-persee', 'Persée', H, [0, 0, 0, 1, 0], 2, [['elemType', FOUDRE]],
  'Piochez deux cartes Foudre. Protège un Allié des attaques de Créature.', { guard: [C] });
add('heros-pegase', 'Pégase', H, [0, 0, 0, 1, 0], 2, [['elemType', AIR]],
  'Piochez deux cartes Air. Protège un Allié des attaques de Créature.', { guard: [C] });
add('heros-phoenix', 'Phénix', H, [0, 0, 0, 1, 0], 2, [['last']], 'Reprenez la dernière carte envoyée dans la défausse.');
add('heros-sirene', 'Sirène', H, [1, 0, 0, 0, 0], 2, [['elemType', EAU]],
  'Piochez deux cartes Eau. Protège un Allié des attaques de Créature.', { guard: [C] });
add('heros-ulysse', 'Ulysse', H, [0, 0, 0, 0, 1], 2, [],
  'Tant que vous possédez Ulysse, il protège un Allié des attaques de Créatures et de Légendes.', { guard: [C, L] });

// ---- Légendes ----
const one = (el, n = 1) => [0, 0, 0, 0, 0].map((_, i) => (i === el ? n : 0));
const plusZ = (el, z) => { const c = one(el); c[FOUDRE] += z; return c; };
[EAU, TERRE, FEU].forEach((el, i) => add(`legende-damnation-${i + 1}`, 'Damnation', L, one(el), 0, [['recover', 0], ['lose', 1]],
  'Reprenez une carte Créature ou Héros de la défausse. Votre adversaire perd 1 Drachme.', { coin: 1 }));
[AIR, AIR, TERRE].forEach((el, i) => add(`legende-outre-tombe-${i + 1}`, 'Outre-Tombe', L, one(el), 0, [['recover', 1]],
  'Reprenez une carte Créature ou Héros de la défausse et gagnez ses Drachmes.', { coin: 1 }));
const swapTxt = 'Donnez ou prenez une carte Allié à votre adversaire.';
[AIR, EAU, TERRE].forEach((el, i) => add(`legende-nymphe-${i + 1}`, 'Nymphe', L, plusZ(el, 1), 3, [['satyr']], swapTxt, { ally: true }));
[EAU, TERRE, FEU].forEach((el, i) => add(`legende-satyre-${i + 1}`, 'Satyre', L, plusZ(el, 1), 3, [['satyr']], swapTxt, { ally: true }));

// ---- Titans ----
[['crios', 'Crios', AIR], ['hyperion', 'Hypérion', FEU], ['japet', 'Japet', TERRE], ['ocean', 'Océan', EAU], ['phebe', 'Phébé', AIR],
  ['theia', 'Théia', FEU], ['themis', 'Thémis', TERRE], ['tethys', 'Téthys', EAU]].forEach(([id, n, el]) =>
  add(`titan-${id}`, n, 'titan', plusZ(el, 2), 5, [['kill', 'perso']], 'Défaussez un Personnage adverse non sleevé.'));

// ---- Domaines, Cités, Éléments divins, Poisons ----
['Forêt Luxuriante', 'Tsunami', 'Ouragan', 'Incendie', 'Orage'].forEach((n, el) => add(`domaine-${EL[el]}`, n, 'domaine', one(el, 2), 0, [],
  `En fin de partie, si vous êtes le joueur possédant le plus d’Élément ${EL_NAME[el]}, gagnez 10 Drachmes.`, { el, endVal: 10 }));
['Éternia', 'Atlantide', 'Éolia', 'Magma', 'Électra'].forEach((n, el) => add(`site-${EL[el]}`, n, 'site', one(el, 2), 3, [['freeSleeve']],
  'Sleevez ! Prenez une sleeve de la rivière et glissez-la gratuitement sur l’une de vos cartes.', { el }));
['Terre Divine', 'Eau Divine', 'Air Divin', 'Feu Divin', 'Foudre Divine'].forEach((n, el) => add(`element-divin-${EL[el]}`, n, 'divin', one(el, 3), 0, [],
  `Garantit l’Élément ${EL_NAME[el]} de façon permanente : chaque coût en demande un de moins.` + (el === FOUDRE ? ' Jamais utilisable comme joker.' : ''),
  { el, coin: 1 }));
['Poison de Terre', 'Poison d’Eau', 'Poison d’Air', 'Poison de Feu', 'Poison de Foudre'].forEach((n, el) => {
  for (let k = 0; k < 2; k++) add(`poison-${EL[el]}`, n, 'poison', [0, 0, 0, 0, 0], 0, [],
    'Si vous possédez les 5 fioles de poison différentes devant vous en fin de partie, recevez 20 Drachmes.', { el, coin: 1 });
});

// ---- Événements ----
const loseTxt = 'Votre adversaire perd 3 Drachmes. Cette carte est défaussée.';
add('evenement-ceos-1', 'Céos', 'event', [1, 0, 1, 1, 1], 3, [['lose', 3]], loseTxt);
add('evenement-ceos-2', 'Céos', 'event', [0, 1, 1, 1, 1], 3, [['lose', 3]], loseTxt);
add('evenement-mnemosyne-1', 'Mnémosyne', 'event', [1, 1, 1, 0, 1], 3, [['lose', 3]], loseTxt);
add('evenement-mnemosyne-2', 'Mnémosyne', 'event', [1, 1, 0, 1, 1], 3, [['lose', 3]], loseTxt);
add('evenement-midas', 'Midas', 'event', [0, 0, 0, 0, 0], 5, [], 'Gagnez 5 Drachmes. Cette carte est défaussée.', { any: 3 });
add('evenement-hemodike', 'Hémodicé', 'event', [0, 0, 0, 0, 0], 5, [], 'Gagnez 5 Drachmes. Cette carte est défaussée.', { any: 3 });
[EAU, FEU, TERRE, AIR].forEach((el, i) => add(`resurrection-${i + 1}`, 'Résurrection', 'event', plusZ(el, 2), 0, [['resurrect']],
  'Retirez un Dieu de la défausse et placez-le dans votre jeu (sans gagner ses Drachmes). Cette carte est défaussée.'));
add('evenement-lune', 'Lune de Sang', 'event', null, 0, [], 'Le Monde sombre dans les ténèbres ! La Fin des Temps approche… Bientôt il sera trop tard !');
add('evenement-kere', 'Kère du Chaos', 'event', null, 0, [], 'C’est la Fin des Temps ! La partie se termine immédiatement !');

// ---- Pioche Éléments : 36 de chaque, 20 Foudre, 4 Sleeve bonus ----
// les 4 dernières Foudres sont en fin de liste : les parties sauvegardées avec 16 Foudres gardent les bons numéros de cartes
const E = [];
[[TERRE, 36], [EAU, 36], [AIR, 36], [FEU, 36], [FOUDRE, 16], [SLEEVE, 4], [FOUDRE, 4]].forEach(([el, n]) => {
  const key = el === SLEEVE ? 'sleeve' : EL[el];
  for (let k = 0; k < n; k++) E.push({ id: `element-${key}`, name: el === SLEEVE ? 'Sleeve bonus' : EL_NAME[el], fam: 'element', el, img: `element-${key}`,
    text: el === SLEEVE ? 'Super bonus : dès que vous la piochez, glissez gratuitement n’importe quelle sleeve de la rivière sur l’un de vos personnages.'
      : el === FOUDRE ? 'Joker : remplace n’importe quel autre élément.' : 'Sert à vénérer les cartes de la rivière Mythologie.' });
});

// ---- Pioche Sleeves : 4 × 4 classiques, 14 divines ----
const S = [];
[TERRE, EAU, AIR, FEU].forEach((el) => {
  for (let k = 0; k < 4; k++) S.push({ id: `sleeve-${EL[el]}`, name: `Sleeve ${EL_NAME[el]}`, fam: 'sleeve', el, price: 2, img: `sleeve-${EL[el]}`,
    text: `Ajoute 2 ${EL_NAME[el]}. La carte ne peut plus être ni volée ni détruite.` });
});
[['artemis', 'Arc d’Ortygie', TERRE, 'Artémis'], ['hermes', 'Caducée de Cyllène', AIR, 'Hermès'], ['apollon', 'Carquois de Délos', AIR, 'Apollon'],
  ['hades', 'Casque de l’Érèbe', TERRE, 'Hadès'], ['ares', 'Lame d’Ouranos', FEU, 'Arès'], ['aphrodite', 'Conque de Cythère', EAU, 'Aphrodite'],
  ['hera', 'Diadème de Samos', AIR, 'Héra'], ['zeus', 'Foudre de l’Olympe', FOUDRE, 'Zeus'], ['athena', 'Bouclier Égide', EAU, 'Athéna'],
  ['demeter', 'Corne d’Amalthée', TERRE, 'Déméter'], ['hestia', 'Flamme du Prytanée', FEU, 'Hestia'], ['hephaistos', 'Marteau de Lemnos', FEU, 'Héphaïstos'],
  ['poseidon', 'Trident de Sounion', EAU, 'Poséidon'], ['dionysos', 'Thyrse du Cithéron', TERRE, 'Dionysos']].forEach(([god, name, el, gn]) =>
  S.push({ id: `sleeve-divine-${god}`, name, fam: 'sleeve', el, price: 5, god: `dieu-${god}`, img: `sleeve-divine-${god}`,
    text: `Ajoute 2 ${EL_NAME[el]} et rend la carte intouchable. Défaussez un Titan sans sleeve, où qu’il se trouve. En fin de partie, +5 Drachmes si vous possédez ${gn}.` }));

/** Index global : uid -> définition. Mythologie 0+, Éléments 200+, Sleeves 400+. */
export const CARD = [];
M.forEach((d, i) => { CARD[i] = d; });
E.forEach((d, i) => { CARD[200 + i] = d; });
S.forEach((d, i) => { CARD[400 + i] = d; });
export const MYTH = M.map((_, i) => i);
export const ELEMS = E.map((_, i) => 200 + i);
export const SLEEVES = S.map((_, i) => 400 + i);
export const LUNE = M.findIndex((d) => d.id === 'evenement-lune');
export const KERE = M.findIndex((d) => d.id === 'evenement-kere');

export const isElem = (c) => c >= 200 && c < 400;
export const isAlly = (c) => { const d = CARD[c]; return d.fam === H || d.fam === C || !!d.ally; };
export const isPerso = (c) => { const f = CARD[c].fam; return f === 'dieu' || f === H || f === C || f === L; };
export const typeOf = (c) => (c < 200 ? 'M' : c < 400 ? 'E' : 'S');

export function costText(d) {
  if (d.fam === 'sleeve') return `${d.price} Drachmes`;
  if (d.any) return '3 éléments identiques';
  if (!d.cost) return '';
  const parts = d.cost.map((n, i) => (n ? `${n} ${EL_NAME[i]}` : '')).filter(Boolean);
  if (d.coin) parts.push(`${d.coin} Drachme`);
  return parts.join(' + ');
}
