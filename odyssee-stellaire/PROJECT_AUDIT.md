# Audit du projet — Phase 0

## Décision technique

| Point | Décision |
|---|---|
| Moteur | Three.js `0.169.0`, installé en local par npm. Aucun CDN. |
| Outil de build | Vite 5, modules ES natifs. |
| Langage | JavaScript, un module par responsabilité. |
| Rendu | WebGL2, `logarithmicDepthBuffer`, tone mapping ACES, bloom optionnel. |
| Échelle monde | Planète : 1 500 à 2 100 unités de rayon. Vaisseau : 15 u. Station : 420 u. Anomalie : 2,7 à 4 diamètres de planète. |
| Packs | Copiés sous `public/packs` par `npm run assets`, aucune URL externe. |
| Sauvegarde | `localStorage`, version 3, sauvegarde de secours, migration. |
| Audio | Synthèse WebAudio, aucun fichier externe. |

## Ancien prototype

Aucun ancien prototype n'a été repris. Le dossier fourni ne contenait que
`Pack.zip` et le dossier `Pack` (une bibliothèque d'assets). Le projet
`odyssee-stellaire` est neuf.

## Diagramme des responsabilités

```
Game  ──► GameState, TimeManager, InputManager, SaveManager
  ├─► StarSystem (star, planètes, station, anomalie, champ d'étoiles)
  │     ├─► Planet (vue orbitale + sol)
  │     │     ├─► PlanetMaterial / PlanetTexture (texture CPU)
  │     │     ├─► Atmosphere (halo, dôme, nuages, anneaux)
  │     │     ├─► TerrainSystem (chunks + hauteur unique)
  │     │     ├─► BiomeSpawner (InstancedMesh)
  │     │     ├─► WaterSystem, CloudSystem, WeatherSystem
  │     ├─► SpaceStation
  │     └─► AnomalySystem (5 familles)
  ├─► ShipController / FootController / LandingSystem / Scanner
  ├─► Inventory / Crafting
  ├─► HUD / menus / GalaxyUI / OptionsUI
  └─► AudioManager
```

## Contrat de hauteur

`createHeightField` est l'unique source d'altitude. Le maillage, la collision, le
placement des objets, le vaisseau et le joueur appellent la même fonction.

```
altitude = position.y - groundHeightAt(x, z)
groundHeightAt = centrePlanète.y - rayon + heightAt(localX, localZ)
```

`heightAt` inclut la courbure `-(x² + z²) / (2 R)`, donc la surface locale suit
la sphère orbitale.

## Risques identifiés

| Risque | Traitement |
|---|---|
| Coût des textures de planète | Générées en 640 × 320, mises en cache par graine ; environ 60 ms par planète |
| Transition orbite → sol | La sphère est masquée sous 380 u d'altitude, le terrain prend le relais avec le même brouillard ; l'effet d'entrée thermique masque le changement |
| Perte du verrouillage souris | La perte du pointeur ouvre la pause (aucune commande perdue) |
| Mémoire entre systèmes | `StarSystem.dispose()` libère planètes, station, anomalie, champs d'étoiles ; `Planet.dispose()` libère terrain, flore, eau, météo |
| Modèle de vaisseau plat | Le pack Quaternius est stylisé ; échelle portée à 15 u pour rester lisible |
