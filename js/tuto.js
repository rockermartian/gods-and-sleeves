// Tutoriel : une courte partie truquée (pioches connues d'avance) et son déroulé, sans dépendance au DOM.
import { CARD, MYTH, ELEMS, SLEEVES, TERRE, EAU, AIR, FEU, FOUDRE } from './cards.js';
import { newGame, legal } from './engine.js';

/** Nombre de cartes de la pioche Mythologie : sert à graduer la jauge de fin de partie. */
const DECK = ['domaine-feu', 'creature-lycaon', 'dieu-poseidon', 'evenement-lune', 'heros-sirene', 'dieu-athena', 'evenement-kere'];
export function scene() {
  const s = newGame(1, { len: 'courte', first: 0, tuto: DECK.length });
  const myth = (id) => MYTH.find((c) => CARD[c].id === id), slv = (id) => SLEEVES.find((c) => CARD[c].id === id);
  const left = ELEMS.slice(), el = (...l) => l.map((e) => left.splice(left.findIndex((c) => CARD[c].el === e), 1)[0]);
  s.p[0].hand = el(TERRE, TERRE, TERRE); s.p[1].hand = el(FOUDRE, FOUDRE, FEU);
  s.rM = ['dieu-ares', 'titan-japet', 'heros-griffon', 'creature-minotaure'].map(myth);
  s.dM = DECK.map(myth).reverse();
  s.rE = el(FEU, TERRE, FEU, TERRE);
  const next = el(EAU, AIR, FOUDRE, EAU, FEU, FEU, TERRE, EAU, AIR, TERRE, AIR);
  s.dE = [...left, ...next.reverse()];
  s.rS = ['sleeve-eau', 'sleeve-feu', 'sleeve-divine-ares', 'sleeve-terre'].map(slv);
  s.dS = SLEEVES.filter((c) => !s.rS.includes(c));
  s.rng = 6; // avec ce tirage, Arès vole la carte Feu d'Ulysse
  return s;
}

/**
 * Déroulé. say : texte d'Hermès ; at : zone éclairée ; do : geste attendu du joueur ; foe : coup d'Ulysse.
 * open : texte une fois la carte ouverte en grand ; choose : texte dans un sélecteur ; no : réponse à un mauvais geste.
 * Dans les textes, {0} à {4} sont les médaillons des éléments.
 */
export const STEPS = [
  { say: 'Bienvenue ! Je suis <b>Hermès</b>. Jouons ensemble une courte partie contre Ulysse.' },
  { say: 'Le but est simple : avoir <b>plus de Drachmes</b> que votre adversaire quand la partie s’arrête. Voici les vôtres, et les siennes tout en haut.', at: ['#me-coins', '#opp-coins'] },
  { say: 'Voici la <b>rivière Mythologie</b>. Vénérer une de ces cartes rapporte des Drachmes et déclenche son effet.', at: ['rM'] },
  { say: 'Visons <b>Arès</b>. Il coûte {0}{0}{3}{3}. Vous avez assez de Terre en main, il vous manque <b>deux Feu</b>.', at: ['dieu-ares', 'h'] },
  { say: 'À chaque tour, vous faites <b>une seule action</b>. Cette fois, piochez : touchez un <b>Feu</b>.', do: { t: 'take', el: FEU } },
  { say: 'Une pioche donne <b>deux éléments</b>. Prenez l’autre Feu.', do: { t: 'pick', el: FEU } },
  { foe: { t: 'take', el: TERRE } }, { foe: { t: 'pick', el: TERRE } },
  { say: 'Vous avez de quoi payer : Arès s’entoure d’or. <b>Touchez-le</b>, ou glissez-le vers vous.', open: 'Son coût, ses Drachmes et son effet sont ici. Touchez <b>Vénérer</b>.', do: { t: 'ven', c: 'dieu-ares' } },
  { say: 'Arès vous rapporte <b>6 Drachmes</b>, vole une carte à Ulysse et lui en coûte 2. Et surtout, il dit <b>« Rejouez »</b> : vous avez une action de plus.', at: ['dieu-ares', '#me-coins'] },
  { say: 'Protégez Arès avec une <b>sleeve</b>. Touchez celle-ci : elle coûte 2 Drachmes.', open: 'Touchez <b>Acquérir</b>.', choose: 'Glissez-y <b>Arès</b>, puis confirmez.', do: { t: 'sleeve', c: 'sleeve-feu', on: 'dieu-ares' } },
  { foe: { t: 'ven', c: 'titan-japet' } },
  { say: 'Le Titan Japet voulait défausser Arès, mais sa sleeve l’a <b>protégé</b>. Une carte sleevée ne peut plus être ni volée ni détruite.', at: ['dieu-ares'] },
  { say: 'Votre main et les deux royaumes sont réduits pour laisser la place aux rivières. <b>Touchez-les</b> pendant une partie : leurs cartes viennent au centre, en grand.', at: ['bM', 'h', 'bO'] },
  { say: 'Prenez la <b>Foudre</b> {4}. C’est un joker qui remplace n’importe quel élément. En échange, on n’en pioche qu’une.', do: { t: 'take', el: FOUDRE } },
  { foe: { t: 'ven', c: 'creature-minotaure' } },
  { say: 'Le Minotaure d’Ulysse a détruit votre carte Terre. Répliquons !', at: ['creature-minotaure'] },
  { say: '<b>Griffon</b> défausse une Créature adverse. Il coûte {2} : votre Foudre en tiendra lieu.', open: 'La Foudre remplace l’Air. Touchez <b>Vénérer</b>.', do: { t: 'ven', c: 'heros-griffon' } },
  { choose: 'Choisissez le <b>Minotaure</b>, puis confirmez.', say: 'Choisissez le <b>Minotaure</b>.', do: { t: 'pick', c: 'creature-minotaure' } },
  { foe: { t: 'take', el: FEU } }, { foe: { t: 'pick', el: EAU } },
  { say: 'La <b>Lune de Sang</b> s’est levée : la fin approche. Dès que la <b>Kère du Chaos</b> sortira de la pioche, la partie s’arrêtera net.', at: ['.doom'] },
  { say: 'Préparons le décompte. Le Domaine <b>Incendie</b> vaudra <b>10 Drachmes</b> à la fin, si vous avez plus de Feu en jeu qu’Ulysse. Il coûte {3}{3}.', at: ['domaine-feu'] },
  { say: 'À vous de trouver : que faut-il piocher pour Incendie ?', no: 'Incendie coûte {3}{3}, et vous n’avez qu’un Feu. Prenez-en un autre.', at: ['rE', 'h'], do: { t: 'take', el: FEU } },
  { say: 'Bien vu ! Prenez un second élément, celui que vous voulez.', at: ['rE'], do: { t: 'pick' } },
  { foe: { t: 'ven', c: 'creature-lycaon' } }, { foe: { t: 'pick', c: 'heros-griffon' } },
  { say: 'Lycaon a défaussé Griffon, qui n’avait <b>pas de sleeve</b>. Vous gardez quand même les Drachmes qu’il vous a rapportées.', at: ['bM'] },
  { say: 'Il ne reste presque plus de cartes. Vénérez <b>Incendie</b> avant la fin !', open: 'Touchez <b>Vénérer</b>.', do: { t: 'ven', c: 'domaine-feu' } },
];

/** Le coup m correspond-il au geste g ? */
export const match = (g, m) => m.t === g.t && (g.el === undefined || CARD[m.c].el === g.el) && (g.c === undefined || CARD[m.c].id === g.c) && (g.on === undefined || CARD[m.on].id === g.on);
/** Coups légaux qui réalisent le geste g. */
export const moves = (s, g) => legal(s).filter((m) => match(g, m));
