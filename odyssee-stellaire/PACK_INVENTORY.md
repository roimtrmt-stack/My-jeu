# Inventaire des packs — Odyssée Stellaire

Audit des ressources fournies dans `../Pack`. Les fichiers listés ici sont copiés
dans `public/packs` par `npm run assets` (`tools/copy-assets.mjs`), avec
redimensionnement des textures à 1024 px maximum.

## 1. Vaisseaux

| Chemin | Catégorie | Format | Taille | Usage | Échelle | Orientation | Pivot | Triangles | Matériaux | Animations | Licence | Décision | Motif |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `packs/ships/Spaceship_RaeTheRedPanda.gltf` | Vaisseau joueur | glTF 2.0 (texture intégrée) | 143 Ko | Vaisseau du joueur | 15 u de long | avant `-z` | base (min Y) | ~1 600 | Atlas (baseColor) | aucune | Quaternius, CC0 (voir `Pack/LICENSE`) | **Utilisé** | Modèle complet, léger |
| `packs/ships/Spaceship_BarbaraTheBee.gltf` | Vaisseau | glTF 2.0 | 348 Ko | Réserve / variante | 15 u | `-z` | base | ~2 000 | Atlas | aucune | CC0 | Copié, non utilisé | Variante de rechange |
| `packs/ships/Spaceship_FinnTheFrog.gltf` | Vaisseau | glTF 2.0 | 245 Ko | Réserve / variante | 15 u | `-z` | base | ~1 800 | Atlas | aucune | CC0 | Copié, non utilisé | Variante de rechange |
| `packs/ships/Rover_Round.gltf` | Véhicule | glTF 2.0 | 412 Ko | Réserve (rover) | — | — | — | ~1 500 | Atlas | aucune | CC0 | Copié, non utilisé | Hors périmètre actuel |

Le fichier `Pack/2128c705b444d96a08dacc5da8dc8b31.glb` (98 Mo) n'est pas copié :
trop lourd pour un chargement web et non nécessaire.

## 2. Station et anomalie

| Chemin | Catégorie | Format | Taille | Usage | Échelle | Triangles | Licence | Décision |
|---|---|---|---|---|---|---|---|---|
| `packs/station/InternationalSpaceStation.obj` | Structure | OBJ + MTL + PNG | 560 Ko | Station orbitale | 420 u de long | ~6 000 | NASA (domaine public) | **Utilisé** |
| `packs/station/InternationalSpaceStation_BaseColor.png` | Texture | PNG 2048 | 1,4 Mo | Albédo station | — | — | Domaine public | **Utilisé** |
| `packs/anomaly/BlackHole.obj` | Anomalie | OBJ + MTL | 283 Ko | Coque de la Déchirure | 5 200 u | ~4 000 | À vérifier | **Utilisé** (retexturé en noir) |
| `packs/anomaly/BlackHole_BaseColor.png` | Texture | PNG 1024 | 1,7 Mo | — | — | — | À vérifier | Chargé, remplacé par une matière noire |

## 3. Flore, rochers (Pack/glTF + Pack/Environment/GLTF)

Tous les modèles sont en glTF 2.0, orientation Y verticale, pivot à la base,
matériaux PBR avec textures externes. Triangles indiqués à titre indicatif.

| Famille | Fichiers | Usage | Échelle monde | Triangles |
|---|---|---|---|---|
| Arbres tempérés | `CommonTree_1..3`, `TwistedTree_1..2`, `MapleTree_1..2`, `BirchTree_1..2`, `Pine_1..2` | Biome luxuriant, océanique | 1,5 à 6 × échelle instance (12 à 40 u) | 4 000 à 8 000 |
| Arbres morts | `DeadTree_1`, `DeadTree_3` | Désert, monde mort | 10 à 30 u | 3 000 |
| Buissons et plantes | `Bush_Common`, `Bush_Common_Flowers`, `Bush_Large`, `Bush_Small_Flowers`, `Fern_1`, `Plant_1`, `Plant_1_Big` | Sous-bois | 2 à 12 u | 500 à 2 500 |
| Fleurs et graminées | `Flower_1_Clump`, `Flower_4_Clump`, `Grass_Common_Tall`, `Grass_Wispy_Tall`, `Grass_Large`, `Mushroom_Common` | Détail au sol | 1 à 8 u | 300 à 1 200 |
| Rochers | `Rock_Medium_1..3`, `Pebble_Round_1..2`, `Rock_Large_1..3` | Collision visuelle, récolte | 2 à 20 u | 340 |
| Arbres extraterrestres | `Tree_Light_1..2`, `Tree_Blob_1..2`, `Tree_Spiral_1`, `Tree_Swirl_1`, `Tree_Spikes_1..2`, `Tree_Floating_1`, `Tree_Lava_1..2` | Biomes cristallin, toxique, cryo, volcanique | 6 à 30 u | 2 000 à 3 000 |
| Plantes extraterrestres | `Plant_2`, `Plant_3` | Biomes cryo, toxique | 2 à 10 u | 1 000 |

Matériaux : `Bark_*` (albédo + normal), `Leaves_*` (alpha mask), `Grass`,
`Rocks_Diffuse`. Les textures sont partagées : les instances n'ajoutent pas de
draw call par objet.

## 4. Ciels

| Chemin | Format | Résolution | Usage | Décision |
|---|---|---|---|---|
| `packs/skyboxes/skybox-space-dark.png` | PNG équirectangulaire | 2048 × 1024 | Fond du système de départ | **Utilisé** |
| `packs/skyboxes/skybox-space-band.png` | PNG équirect | 2048 × 1024 | Fond des systèmes suivants | **Utilisé** |
| `packs/skyboxes/skybox-space-galaxy.png` | PNG équirect | 2048 × 1024 | Rotation des fonds | **Utilisé** |
| `packs/skyboxes/skybox-space-nebula.png` | PNG équirect | 2048 × 1024 | Rotation des fonds | **Utilisé** |
| `packs/skyboxes/skybox-space.png` | PNG équirect | 2048 × 1024 | Rotation des fonds | **Utilisé** |
| `skybox-alien/day/morning/night` | PNG | — | Non requis (les ciels de sol sont des shaders) | Non utilisé |

## 5. Ressources absentes ou non utilisées

- **Audio** : aucun fichier son ou musique dans `Pack`. Tous les sons sont
  synthétisés (`src/audio/AudioManager.js`).
- **Créatures** : aucun modèle. Les oiseaux ne sont pas implémentés.
- **Cristaux isolés** : aucun modèle. Les formations utilisent `Tree_Light_*`.
- **HDRI / cubemaps** : `Custom Black Hole Cubemaps` et `Black_Hole_Ver.4.mcpack`
  sont des packs Minecraft, non exploitables en glTF. Non utilisés.
- **Shaders Minecraft** (`Pack/shaders`) : format OptiFine, incompatible avec
  Three.js. Examinés, non utilisés.
- **Terrain 4K** (`rocky_terrain_02_4k`, `.blend`) : source Blender non exportée
  de façon utilisable, et 4K trop lourd. Non utilisé.
- **Modular SciFi MegaKit** : très gros et redondant avec l'ISS pour la station.
  Non copié.
