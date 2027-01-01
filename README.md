# Gods & Sleeves

Jeu de cartes mythologique en PWA, jouable sur mobile en mode portrait contre un bot à trois niveaux.
Rassemblez les éléments, vénérez les Dieux de l'Olympe, glissez vos cartes dans des sleeves et finissez avec le plus de Drachmes avant l'arrivée de la Kère du Chaos.

Projet personnel. **Tous droits réservés** : toute reproduction, complète ou partielle, est interdite. Voir [LICENSE](LICENSE).

## Lancer le jeu

Node.js 20 ou plus récent suffit, il n'y a aucune dépendance à installer.

```sh
npm start        # http://localhost:8080
npm test         # tests du moteur de règles et du bot
npm run build    # régénère sw.js, à faire après chaque changement de fichier
```

Le jeu est un site statique à chemins relatifs : il fonctionne à la racine d'un domaine comme dans un sous-dossier. Une fois ouvert en HTTPS, il s'installe sur l'écran d'accueil et se joue hors ligne.

## Organisation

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
| `tools/build_cutouts.py` | Détoure les personnages des cartes (`assets/cut/`) |
| `tools/` | Conversion des images, serveur local, génération du service worker |

## Effets visuels

Silhouettes cernées d'encre, quatre tons par effet et dessins renouvelés douze fois par seconde, sur un plateau de pierre et de bronze. Sans WebGL2, le jeu garde les particules et la mise en scène. La définition des shaders baisse d'elle-même si l'appareil peine.

Dans les options : « Animations rapides », « Effets allégés » et « Images d'impact » (à couper en cas de sensibilité à la lumière ; désactivé d'office si l'appareil demande moins d'animations). Toucher l'écran pendant une mise en scène l'accélère.

## Choix d'interprétation des règles

Le livret laisse quelques points ouverts ou se contredit. Voici ce que fait le jeu :

- **Sleeve divine : 5 Drachmes.** La page 7 dit 3, la page 8 dit 5, et la carte montre une pièce de 5.
- **« Rejouez » sur le Lion de Némée, Andromède, Cassandre et la Biche de Cérynie.** Le pictogramme le montre, le texte non. Le livret dit que le texte fait foi, donc pas d'action en plus. Une option active la variante.
- **Domaines.** Le « 10 » est gagné en fin de partie, pas à la vénération, et seulement par le propriétaire de la carte s'il possède le plus de cet élément sur ses cartes en jeu et ses sleeves. Une égalité ne rapporte rien.
- **Céos et Mnémosyne** rapportent leurs 3 Drachmes et en retirent 3 à l'adversaire.
- **Alliés ajoutés, volés ou repris** : ni effet immédiat, ni Drachmes (sauf Outre-Tombe). Cela vaut aussi pour Apollon.
- **Dieu ressuscité** : son effet s'applique, sans redonner ses Drachmes.
- **Sleeve bonus** : se prend seule, comme une Foudre, puis s'échange contre n'importe quelle sleeve sans dépenser l'action.
- **Phénix et Chimère** reprennent la dernière carte de la défausse Mythologie.
- **Impasse** : si plus personne n'a de Drachme et que toute la rivière en réclame une, elle est renouvelée.
- **Durée** : « Complète » suit le livret. « Normale » et « Courte » retirent des cartes Mythologie au hasard.
