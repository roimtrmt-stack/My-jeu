# Odyssée Stellaire

Jeu d'exploration spatiale procédurale en 3D, dans le navigateur.
Three.js + Vite, sans CDN, assets locaux.

## Lancer

```bash
npm install
npm run assets   # copie les packs du dossier ../Pack vers public/packs
npm run dev      # http://127.0.0.1:5173
```

```bash
npm run build    # build de production dans dist/
npm test         # tests des générateurs, de la sauvegarde et de l'inventaire
```

## Commandes

| Touche | Action |
|---|---|
| Souris | Orientation du vaisseau / de la caméra |
| W / S | Accélération / freinage |
| A / D | Roulis et virage assisté |
| Espace / Ctrl | Montée / descente |
| Maj | Turbo |
| X | Dash d'approche |
| F | Scan ou atterrissage |
| E | Interaction, amarrage, récolte, rembarquement |
| V | Vue cockpit |
| M | Carte galactique |
| I | Inventaire et fabrication |
| Échap | Pause |

## Boucle de jeu

Vol spatial → approche → entrée atmosphérique → atterrissage → exploration à pied
→ scan et récolte → rembarquement → décollage → carte galactique → saut
interstellaire.

## Structure

Voir `PROJECT_AUDIT.md` pour l'architecture, `PACK_INVENTORY.md` pour l'audit des
ressources, `MISSING_ASSETS.md` pour les remplacements temporaires et
`PROJECT_STATUS.md` pour l'état vérifié de chaque fonctionnalité.

## Crédits

- Vaisseaux et flore : Quaternius (CC0).
- Station : NASA (domaine public).
- Ciels : Space Skybox Pack.
- Textures de sol, nuages et ciels planétaires : générées par le jeu.
