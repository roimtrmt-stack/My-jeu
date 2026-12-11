# Ressources manquantes

Chaque remplacement temporaire porte aussi un commentaire `TODO-ASSET` dans le code.

| Élément | Statut dans les packs | Remplacement temporaire | Fichier |
|---|---|---|---|
| Sons et musiques | Aucun fichier audio | Synthèse WebAudio (pads, moteur, vent, scan, warp, faille) | `src/audio/AudioManager.js` |
| Crises / cris de créatures | Aucun modèle de créature | Aucune créature vivante (oiseaux retirés) | — |
| Cristaux isolés | Pas de modèle de cristal | Éclats d'`IcosahedronGeometry` et arbres lumineux `Tree_Light_*` | `src/core/Game.js` (`_spawnHarvestNodes`), `BiomeSpawner.js` |
| Textures de terrain | Pas de texture de sol adaptée (le pack 4K n'est pas exporté) | Texture de grain générée sur canevas + couleurs par sommet | `src/planets/TerrainSystem.js` |
| Nuages | Aucune texture de nuage | Texture de nuages générée (bruit CPU) | `src/planets/CloudTexture.js` |
| Carte galactique | Aucun asset | Dessin Canvas 2D | `src/ui/GalaxyUI.js` |
| Ciel de sol | Pas de ciel par biome | Dôme shader (dégradé, soleil, brume) | `src/planets/Atmosphere.js` |
| Épaves pour l'échelle des anomalies | Packs sans épave spatiale | Aucune épave ; l'échelle vient des planètes et de la station | — |
| Shaders fournis | `Pack/shaders` est au format OptiFine (Minecraft) | Non chargeables dans Three.js : bloom, halo, dôme et étalonnage réécrits en GLSL Three.js | `src/rendering/PostProcessing.js`, `src/planets/Atmosphere.js` |
| Interface | Aucun asset d'interface | CSS et HTML natifs | `src/style.css`, `index.html` |
| Ambiance de station | Aucun son | Bourdon de synthèse réutilisé | `src/audio/AudioManager.js` |

## Notes

- Les textures du pack sont en 4K. Elles sont réduites à 1024 px pour tenir dans
  le budget mémoire du navigateur (voir `tools/copy-assets.mjs`).
- Les `TODO-ASSET` sont volontairement peu nombreux : les modèles de vaisseau,
  station, flore et rochers existent et sont utilisés.
