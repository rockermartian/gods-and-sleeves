# Gods & Sleeves

**[▶ Jouer maintenant](https://rockermartian.github.io/gods-and-sleeves/)** · gratuit, sans compte, sur téléphone ou ordinateur

Un jeu de cartes mythologique à jouer contre un bot. Rassemblez les éléments, vénérez les Dieux de l'Olympe, glissez vos cartes dans des sleeves et finissez avec le plus de Drachmes avant l'arrivée de la Kère du Chaos.

![Écran titre, plateau de jeu, arrivée de Poséidon et d'Arès](docs/apercu.webp)

## Le jeu

- Un bot à trois niveaux : Mortel, Héros, Olympien.
- Trois durées de partie : courte, normale, complète.
- En portrait ou en paysage : la table se réorganise quand on tourne l'écran.
- Dieux, Titans, héros et créatures, chacun avec sa mise en scène.
- Un tutoriel : une courte partie guidée pas à pas, accessible depuis l'accueil.
- Une collection pour regarder toutes les cartes en grand, et des règles qui expliquent chaque symbole imprimé sur les cartes.
- Une partie interrompue se reprend là où elle s'était arrêtée.

À chaque tour, une seule action :

1. **Piocher** deux éléments dans la rivière, ou une seule Foudre, ou une seule sleeve bonus.
2. **Vénérer** un personnage en payant son coût en éléments : il rapporte des Drachmes et déclenche son effet.
3. **Sleever** un de vos personnages contre des Drachmes, pour le protéger et gagner un bonus.

## Installer le jeu sur son téléphone

Ouvrez le [lien du jeu](https://rockermartian.github.io/gods-and-sleeves/), puis :

- **iPhone (Safari)** : bouton Partager, puis « Sur l'écran d'accueil ».
- **Android (Chrome)** : menu ⋮, puis « Installer l'application » ou « Ajouter à l'écran d'accueil ».

Une fois les images chargées, le jeu fonctionne sans connexion. Les parties sont enregistrées sur l'appareil, rien n'est envoyé ailleurs.

## Développement

Node.js 20 ou plus récent suffit, il n'y a aucune dépendance à installer.

```sh
npm start        # http://localhost:8080
npm test         # tests du moteur de règles et du bot
npm run build    # régénère sw.js, à faire après chaque changement de fichier
```

Le jeu est un site statique à chemins relatifs, publié par GitHub Pages depuis la branche `main`. Le dossier `v2/` renvoie simplement l'ancienne adresse de test vers le jeu.

### Organisation

| Fichier | Rôle |
| --- | --- |
| `js/cards.js` | Toutes les cartes : coûts, Drachmes, effets, textes |
| `js/engine.js` | Règles du jeu, sans lien avec l'affichage |
| `js/ai.js`, `js/ai.worker.js` | Bot, calculé à part pour ne pas figer l'écran |
| `js/table.js` | Plateau et déplacements des cartes |
| `js/fx.js` | Effets : particules dessinées, éclairs, fumées, signature de chaque carte |
| `js/gl.js` | Shaders WebGL2 (flammes, vagues, encre, impacts, liserés des cartes jouables) |
| `js/main.js`, `js/ui.js` | Déroulement de la partie, gestes, panneaux |
| `tools/build_board.py` | Fabrique la pierre, les cadres de bronze, les plaques et les coups de pinceau |
| `js/tuto.js`, `js/guide.js` | Scénario du tutoriel, et guide à l'écran |
| `js/rules.js` | Règles, lecture d'une carte, symboles |
| `tools/build_symbols.py` | Découpe les symboles imprimés sur les cartes (`assets/sym/`) |
| `tools/build_cutouts.py` | Détoure les personnages des cartes (`assets/cut/`) |
| `tools/` | Conversion des images, serveur local, génération du service worker |

### Effets visuels

Silhouettes cernées d'encre, quatre tons par effet et dessins renouvelés douze fois par seconde, sur un plateau de pierre et de bronze. Sans WebGL2, le jeu garde les particules et la mise en scène. La définition des shaders baisse d'elle-même si l'appareil peine.

Dans les options : « Animations rapides », « Effets allégés » et « Images d'impact » (à couper en cas de sensibilité à la lumière ; désactivé d'office si l'appareil demande moins d'animations). Toucher l'écran pendant une mise en scène l'accélère.

## Choix d'interprétation des règles

Le livret laisse quelques points ouverts ou se contredit. Voici ce que fait le jeu :

- **20 Foudres au lieu de 16** dans la pioche Éléments, pour limiter les tours où toute la rivière Mythologie réclame une Foudre introuvable.
- **Sleeve divine : 5 Drachmes.** La page 7 dit 3, la page 8 dit 5, et la carte montre une pièce de 5.
- **« Rejouez » sur le Lion de Némée, Andromède, Cassandre et la Biche de Cérynie.** Le pictogramme le montre, le texte non. Le livret dit que le texte fait foi, donc pas d'action en plus. Une option active la variante.
- **Domaines.** Le « 10 » est gagné en fin de partie, pas à la vénération, et seulement par le propriétaire de la carte s'il possède le plus de cet élément sur ses cartes en jeu et ses sleeves. Une égalité ne rapporte rien.
- **Céos et Mnémosyne** rapportent leurs 3 Drachmes et en retirent 3 à l'adversaire.
- **Alliés ajoutés, volés ou repris** : ni effet immédiat, ni Drachmes (sauf Outre-Tombe). Cela vaut aussi pour Apollon.
- **Dieu ressuscité** : son effet s'applique, sans redonner ses Drachmes.
- **Sleeve bonus** : se prend seule, comme une Foudre, et se joue dès qu'on la pioche, contre n'importe quelle sleeve de la rivière. Sans personnage à sleever, une autre carte de la pioche la remplace.
- **Cartes sleevées** : ni volées ni détruites jusqu'à la fin de la partie, même par un Dieu, une Légende ou une sleeve divine.
- **Poisons** : posés devant leur propriétaire, visibles de tous, et non en main.
- **Rivière Mythologie** : renouvelée si aucune carte n'en sort pendant 10 tours.
- **Phénix et Chimère** reprennent la dernière carte de la défausse Mythologie.
- **Impasse** : si plus personne n'a de Drachme et que toute la rivière en réclame une, elle est renouvelée.
- **Durée** : « Complète » suit le livret. « Normale » et « Courte » retirent des cartes Mythologie au hasard.

## Licence

**Tous droits réservés.** Le code est visible, mais ce n'est pas un projet libre : toute reproduction, complète ou partielle, du code, des règles, des textes ou des illustrations est interdite sans accord écrit. Voir [LICENSE](LICENSE). Les polices gardent leur propre licence, voir [THIRD_PARTY.md](THIRD_PARTY.md).
