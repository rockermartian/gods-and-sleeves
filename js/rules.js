export const RULES = `
<h3>Le but du jeu</h3>
<p>Rassemblez les éléments, vénérez les Dieux de l’Olympe, recrutez héros et créatures, puis protégez vos cartes en les sleevant. Quand la Kère du Chaos apparaît, <b>le joueur qui possède le plus de Drachmes l’emporte</b>.</p>
<h3>Votre tour</h3>
<p>Vous faites une seule action, au choix :</p>
<ul><li><b>Piocher</b> 2 éléments de la rivière parmi Terre, Eau, Air et Feu, ou 1 seule Foudre, ou 1 seule Sleeve bonus.</li>
<li><b>Vénérer</b> une carte de la rivière Mythologie : payez son coût, gagnez aussitôt ses Drachmes, appliquez son effet.</li>
<li><b>Acquérir une sleeve</b> : 2 Drachmes pour une classique, 5 pour une divine, à glisser sur l’un de vos personnages.</li></ul>
<p>« Rejouez » donne une action supplémentaire. À la fin du tour, vous gardez 7 cartes Élément au maximum.</p>
<h3>Les gestes</h3>
<ul><li><b>Touchez</b> une carte de la rivière pour la lire et la jouer, ou <b>glissez-la</b> vers votre royaume.</li>
<li><b>Touchez votre main ou un royaume</b> pour amener ses cartes au centre, en grand. Celui de l’adversaire s’ouvre aussi.</li>
<li><b>Balayez</b> une carte ouverte pour passer à sa voisine, et <b>maintenez le doigt</b> sur un élément pour le voir en grand sans le prendre.</li>
<li>Sur chaque carte à vénérer, un élément <b>cerclé d’or</b> est déjà payé par votre main, un élément marqué <b>∞</b> est offert par un Élément divin, un élément <b>sombre</b> vous manque.</li></ul>
<h3>Les éléments</h3>
<ul><li>La <b>Foudre</b> est un joker : elle remplace n’importe quel élément.</li>
<li>Les <b>Éléments divins</b> comptent pour 1 élément à chaque paiement, tant que vous les gardez. Ils s’affichent avec un <b>∞</b> près de votre main, sans compter dans ses 7 cartes. La Foudre Divine n’est jamais un joker.</li>
<li>La <b>Sleeve bonus</b> se joue dès qu’on la pioche : glissez gratuitement n’importe quelle sleeve de la rivière sur l’un de vos personnages.</li></ul>
<h3>Les sleeves</h3>
<p>Une carte sleevée ne peut plus être ni volée ni détruite, jusqu’à la fin de la partie. La sleeve lui ajoute aussi 2 éléments. Une sleeve divine peut en plus défausser un Titan sans sleeve, où qu’il se trouve, et rapporte 5 Drachmes en fin de partie si vous possédez le Dieu associé.</p>
<h3>Qui protège qui ?</h3>
<table><tr><th>Carte</th><th>Protège contre</th></tr><tr><td>Sleeves</td><td>Tout</td></tr><tr><td>Héraclès, Pégase, Persée, Sirène</td><td>Créatures</td></tr><tr><td>Ulysse</td><td>Créatures et Légendes</td></tr><tr><td>Cerbère</td><td>Héros</td></tr><tr><td>Cyclope</td><td>Héros et Légendes</td></tr></table>
<p>Chaque protecteur veille sur un de vos Alliés, choisi automatiquement. Pour en changer, touchez votre royaume, puis le protecteur.</p>
<h3>La fin de la partie</h3>
<p>La <b>Lune de Sang</b> annonce le dernier quart de la pioche. La <b>Kère du Chaos</b> y est cachée : dès qu’elle est révélée, la partie s’arrête. On ajoute alors :</p>
<ul><li><b>Domaines</b> : 10 Drachmes si vous possédez le Domaine et plus de cet élément que votre adversaire, sur vos cartes en jeu et vos sleeves.</li>
<li><b>Sleeves divines</b> : 5 Drachmes si vous possédez le Dieu associé.</li><li><b>Poisons</b> : 20 Drachmes si vous avez les 5 fioles différentes devant vous.</li></ul>
<p>En cas d’égalité, le plus de Dieux l’emporte, puis le plus de cartes sleevées.</p>
<h3>Précisions de la version numérique</h3>
<ul><li>L’effet d’une carte se déclenche quand vous la vénérez. Un Allié ajouté, volé ou repris n’a pas d’effet immédiat, mais il protège.</li><li>Un Dieu ressuscité applique son effet, sans redonner ses Drachmes.</li><li>Les Poisons se posent devant vous, visibles de tous. Ils ne comptent pas dans votre main et rien ne peut vous les prendre.</li><li>Les protections n’arrêtent ni les Dieux, ni les Satyres et Nymphes, sauf celles qui citent les Légendes.</li><li>Si 10 tours passent sans qu’une carte quitte la rivière Mythologie, elle est entièrement renouvelée. Un compteur vous prévient.</li><li>Une Sleeve bonus piochée sans personnage à sleever est remplacée par une autre carte de la pioche.</li><li>Si plus personne n’a de Drachme et que toute la rivière Mythologie en réclame une, elle est renouvelée pour éviter une impasse.</li></ul>`;

// ---------- Lecture des cartes et symboles ----------
const sym = (k, alt = '') => `<img class="sy" src="assets/sym/${k}.webp" alt="${alt}">`;
const ico = (k, alt = '') => `<img class="sy" src="assets/ui/${k}.webp" alt="${alt}">`;
const rows = (l) => `<dl class="syms">${l.map(([i, t, d]) => `<dt>${i}</dt><dd><b>${t}</b>${d ? ` ${d}` : ''}</dd>`).join('')}</dl>`;

/** Les huit repères du livret, posés sur la carte de Zeus (positions en % de la carte). */
const MARKS = [
  [9.6, 32, 'Le coût.', 'Un médaillon par élément à défausser. Une pièce s’y ajoute quand la carte coûte aussi une Drachme.'],
  [75, 6.6, 'La valeur en Drachmes.', 'Vous les gagnez aussitôt en vénérant la carte. Sur un Domaine, c’est le gain de fin de partie. Un X dépend de la carte reprise.'],
  [89.4, 20.5, 'Le ruban de famille.', 'Dieu, Héros, Créature… Le détail est dans l’onglet Symboles.'],
  [30, 65.5, 'Le nom.', ''],
  [12, 74.5, 'Les pictogrammes.', 'Qui est visé, puis ce qui se passe.'],
  [90, 86.5, 'Le texte de l’effet.', 'En cas de doute, c’est lui qui fait foi.'],
  [6, 94.3, 'Le coût en toutes lettres.', ''],
  [80.5, 94.3, 'La pastille de couleur.', 'Un rappel de la famille, visible d’un coup d’œil.'],
];
export const READ = `
<p>Toutes les cartes suivent le même modèle. Voici Zeus, le roi des Dieux.</p>
<div class="anat"><img src="assets/cards/lg/dieu-zeus.webp" alt="Carte de Zeus">${MARKS.map(([x, y], i) => `<b style="left:${x}%;top:${y}%">${i + 1}</b>`).join('')}</div>
<ol class="marks">${MARKS.map(([, , t, d]) => `<li><b>${t}</b> ${d}</li>`).join('')}</ol>
<h3>Exemple : l’effet de Zeus</h3>
<p class="line">${sym('tous', 'Trois pions rouges')}${sym('main-perdue', 'Une main barrée')}</p>
<p>Les pions rouges désignent l’adversaire, la main barrée veut dire qu’il la défausse. Le texte précise qu’il pioche ensuite trois cartes Élément.</p>
<h3>Lire une sleeve</h3>
<p>Ses deux médaillons s’ajoutent aux éléments de la carte qu’elle recouvre. Son prix, 2 ou 5 Drachmes, est affiché au milieu quand elle est dans la rivière.</p>`;

const fam = (r, p, t, d) => [`${r ? sym(`ruban-${r}`) : ''}${sym(`pastille-${p}`)}`, t, d];
export const SYMBOLS = `
<h3>Qui est visé ?</h3>
${rows([
    [sym('moi'), 'Pion vert :', 'vous.'],
    [sym('lui'), 'Pion rouge :', 'un adversaire.'],
    [sym('tous'), 'Trois pions rouges :', 'tous les adversaires. Ici, vous n’en avez qu’un.'],
  ])}
<h3>Quelles cartes ?</h3>
<p>Une carte <b>noire</b> est un Élément, une carte <b>grise</b> vient de la Mythologie. La maison verte dit combien vous en gagnez.</p>
${rows([
    [sym('pioche-element'), 'Piochez des Éléments', 'sur le dessus de la pioche.'],
    [sym('pioche-allie'), 'Piochez des Alliés', 'dans la pioche Mythologie.'],
    [sym('visible-element'), 'Prenez un Élément visible', 'dans la rivière.'],
    [sym('visible-allie'), 'Ajoutez un Allié visible,', 'pris dans la rivière, sans gagner ses Drachmes. Sur Hermès, il est pris à l’adversaire.'],
    [sym('vol'), 'Prenez des cartes', 'au hasard dans la main de l’adversaire.'],
    [sym('echange-mains'), 'Échangez vos mains.'],
    [sym('main-perdue'), 'Main défaussée', 'en entier.'],
    [sym('brule'), 'Élément détruit :', 'l’adversaire défausse toutes ses cartes de cet élément.'],
    [sym('echange-allie'), 'Donnez ou prenez', 'un Allié à votre adversaire.'],
    [sym('reprendre'), 'Reprenez une carte', 'dans la défausse (le crâne).'],
    [sym('ressusciter'), 'Ressuscitez un Dieu', 'de la défausse. La carte jaune est un Dieu.'],
    [`${sym('riviere-element')}${sym('riviere-mythologie')}`, 'Rivière remplacée :', 'celle des Éléments si les cartes sont noires, de la Mythologie si elles sont grises.'],
  ])}
<h3>Quelles actions ?</h3>
${rows([
    [sym('rejouez'), 'Rejouez :', 'vous avez une action de plus. Sur le Lion de Némée, Andromède, Cassandre et la Biche, le texte n’en parle pas : elle n’est donnée que si vous activez la variante dans les options.'],
    [sym('sablier'), 'Sablier :', 'l’adversaire passe son prochain tour.'],
    [sym('perd'), 'Pièce rouge :', 'l’adversaire perd ce nombre de Drachmes.'],
    [sym('sleevez'), 'Sleevez !', 'Prenez une sleeve gratuite. C’est aussi le symbole de la carte Sleeve bonus.'],
  ])}
<h3>Les losanges : attaquer et protéger</h3>
<p>La couleur du losange est celle de la famille : <b>jaune</b> Dieu, <b>bleu</b> Héros, <b>violet</b> Créature, <b>vert</b> Légende.</p>
${rows([
    [`${sym('defausse-heros')}${sym('defausse-creature')}`, 'Une croix :', 'défaussez un Héros ou une Créature adverse.'],
    [sym('defausse-legende'), 'Croix entre deux cartes grises :', 'défaussez une Légende de la rivière.'],
    [sym('defausse-tous'), 'Quatre croix :', 'un Titan défausse n’importe quel personnage adverse sans sleeve.'],
    [`${sym('garde-creature')}${sym('garde-heros')}`, 'Un bouclier :', 'la carte protège un de vos Alliés contre cette famille.'],
    [sym('garde-double'), 'Un bouclier, deux losanges :', 'elle le protège contre les deux.'],
  ])}
<h3>Les Drachmes et la fin de partie</h3>
${rows([
    [`${sym('valeur')}${sym('valeur-x')}`, 'Le rond en haut à droite :', 'les Drachmes gagnées en vénérant la carte. Le X dépend de la carte reprise.'],
    [`${ico('coin-bronze')}${ico('coin-argent')}${ico('coin-or')}`, 'Les pièces :', 'bronze 1, argent 5, or 10 Drachmes.'],
    [sym('domaine'), 'Élément avec une croix :', '10 Drachmes à la fin si vous possédez le plus de cet élément.'],
    [sym('poison'), 'Les fioles :', 'réunissez les cinq devant vous pour gagner 20 Drachmes à la fin.'],
    [sym('sleeve-divine'), 'Dieu et sleeve :', '5 Drachmes à la fin si vous possédez le Dieu associé à cette sleeve divine.'],
  ])}
<h3>Les éléments et les coûts</h3>
${rows([
    [`${ico('el-terre')}${ico('el-eau')}`, 'Terre et Eau.'],
    [`${ico('el-air')}${ico('el-feu')}`, 'Air et Feu.'],
    [ico('el-foudre'), 'Foudre :', 'un joker, elle remplace n’importe quel élément.'],
    [sym('identique'), 'Trois points d’interrogation :', 'payez avec trois éléments identiques, au choix.'],
    [`<span class="eq">=1</span>${ico('el-feu')}<span class="eq">∞</span>`, 'Élément divin :', 'il vaut un élément à chaque paiement, tant que vous gardez la carte.'],
  ])}
<h3>Les familles : ruban et pastille</h3>
${rows([
    fam('dieu', 'or', 'Dieu'), fam('heros', 'violet', 'Héros,', 'un Allié.'), fam('creature', 'violet', 'Créature,', 'un Allié.'),
    fam('legende', 'vert', 'Légende.', 'Les Satyres et les Nymphes sont aussi des Alliés.'), fam('titan', 'rouge', 'Titan'),
    fam('lieu', 'violet', 'Domaine ou Cité'), fam('divin', 'violet', 'Élément divin'), fam('event', 'gris', 'Événement,', 'défaussé aussitôt joué.'), fam('', 'violet', 'Poison,', 'sans ruban. Il se pose devant vous.'),
  ])}
<h3>Sur le plateau</h3>
${rows([
    ['<span class="bshield"></span>', 'Bouclier sur une carte :', 'un de vos protecteurs veille sur elle.'],
    ['<span class="btag">4-1</span>', 'Chiffres sur un Domaine :', 'vos éléments, puis ceux de l’adversaire. En vert, le Domaine rapporte.'],
    [`${ico('moon')}${ico('kere')}`, 'La jauge du haut', 'mène à la Lune de Sang, puis à la Kère du Chaos, qui met fin à la partie.'],
  ])}`;
