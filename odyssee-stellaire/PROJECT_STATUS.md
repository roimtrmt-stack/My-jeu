# État du projet

Dernière mise à jour : 9 décembre 2026 (2e passe : collisions, échelle, rendu).

## Ce qui a changé à la 2e passe

### Collisions

| Corps | Comportement |
|---|---|
| Sol | Le terrain arrête le vaisseau à +3,2 u au-dessus de la hauteur réelle ; impact au-delà de 90 u/s = dégâts + secousse. |
| Planète | Sphère d'arrêt à `rayon + 30` : impossible de traverser une planète même sans la viser. |
| Étoile | Sphère d'arrêt à `rayon + 260`, dégâts 45, message « Température critique ». |
| Station | Sphère d'arrêt à 340 u. |
| Anomalie | Sphère d'arrêt à 85 % de son rayon. |
| Astéroïdes | 130 rochers (modèles du pack) avec rayon de collision exact ; arrêt à `rayon + 18`, dégâts 10. |
| Arbres et rochers au sol | 170 à 210 colliders cylindriques par zone ; le marcheur est repoussé (rayon du tronc + 2,4). |

Toutes les collisions tuent la vitesse entrante, secouent la caméra et coûtent de
l'intégrité (avec un temps de récupération de 1,1 s). Un son d'impact synthétisé
accompagne chaque choc.

### Échelle du système

- Étoile : rayon **8 000 u** (record du système ; les planètes font 1 500 à 2 100 u).
- Planètes : **26 000 u** de l'étoile, puis **+16 000 u** par planète. Plus aucun
  chevauchement d'orbites.
- Anneaux d'astéroïdes de 19 500 à 95 000 u.
- Anomalies repoussées entre 150 000 et 210 000 u, caméra à 1 200 000 u.

### Rendu

- Sol : coordonnées UV ajoutées aux chunks, texture de grain + relief (`bumpMap`).
  Avant, la texture n'avait aucun UV : le sol restait plat.
- Étoile : texture de granulation générée, liseré chaud, couronne, rotation lente.
- Ciel de sol : planète compagne géante et lune peintes dans le dôme (comme les
  images de référence), masquées sous l'horizon.
- Floraison : jusqu'à 230 arbres et 320 plantes par zone, 3 espèces visibles.
- Étalonnage : passe de grade (saturation, contraste, vignette, grain, teinte par
  biome) après le bloom.
- Nuit des planètes : la lumière ambiante remonte à 0,9 pour éviter les sphères
  totalement noires.

### Corrections

- La planète orbitait pendant que le joueur marchait : le système est gelé dès
  l'atterrissage, réactivé au décollage.
- `respawn()` renvoyait le joueur à la position du vaisseau même en orbite : il
  réapparaît maintenant au sol, à côté du vaisseau.

## Vérifié dans le navigateur (Chromium local)

| Test | Mesure | Résultat |
|---|---|---|
| Impact planète | vaisseau lancé à 700 u/s vers le centre | arrêt à 31 u de la surface, vitesse 19 u/s |
| Impact étoile | vaisseau à 4 600 u du centre | arrêt exact à 8 260 u (`rayon + 260`) |
| Impact astéroïde | vaisseau à 800 u/s | arrêt à `rayon + 18`, intégrité 100 → 90 |
| Collision arbre | joueur placé au centre d'un tronc | repoussé à 5 u (rayon 3 + 2,4) |
| Échelle | planètes 25 527 / 41 845 / 57 227 / 73 900 u ; étoile 8 000 u | conforme |
| Champs d'astéroïdes | 130 rochers instanciés | construits, visibles |
| Atterrissage + marche | 49 chunks, 211 colliders, système gelé | OK |
| Console | chargement, vol, atterrissage, collisions | aucune erreur |
| Tests | `npm test` | 15 / 15 |
| Build | `npm run build` | OK, 900 Ko (240 Ko gzip) |

## Non vérifié

- Son : synthèse écrite, jamais écoutée.
- Manette, presets de qualité comparés, FPS mesuré.
- Biomes désert, cryo, toxique, volcanique, océanique, cristallin : même code,
  seule la planète luxuriante et une planète morte ont été regardées à l'écran.
- Les 5 familles d'anomalies : construites, non capturées.
- Les shaders fournis dans `Pack/shaders` sont au format OptiFine (Minecraft,
  GLSL 1.20 avec uniforms de Minecraft) : ils ne se chargent pas dans Three.js.
  Les effets équivalents (bloom, halo, dôme, étalonnage) sont écrits en GLSL
  Three.js dans `src/rendering/PostProcessing.js` et `src/planets/Atmosphere.js`.

## Risques restants

- Le vaisseau du pack est plat par style ; de profil au sol il reste peu lisible.
- Les planètes lointaines (70 000 u) demandent du temps de vol : le turbo et le
  dash sont là pour ça.
- La génération des textures de planète coûte environ 60 ms par planète au
  démarrage.
