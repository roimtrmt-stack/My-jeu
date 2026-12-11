import * as THREE from 'three';
import { GAME } from '../config/game.config.js';
import { QUALITY, DEFAULT_QUALITY } from '../config/quality.config.js';
import { GameState, STATE } from './GameState.js';
import { InputManager } from './InputManager.js';
import { TouchControls } from './TouchControls.js';
import { TimeManager } from './TimeManager.js';
import { SaveManager, defaultSave } from './SaveManager.js';
import { DebugOverlay } from './DebugOverlay.js';
import { AssetManager } from '../assets/AssetManager.js';
import { Renderer } from '../rendering/Renderer.js';
import { CameraRig } from '../rendering/CameraRig.js';
import { LightingManager } from '../rendering/LightingManager.js';
import { StarSystem } from '../space/StarSystem.js';
import { generateGalaxy, generateGalaxyAround, expandGalaxy } from '../galaxy/GalaxyGenerator.js';
import { GalaxyMap } from '../galaxy/GalaxyMap.js';
import { WarpSystem } from '../galaxy/WarpSystem.js';
import { ShipController } from '../player/ShipController.js';
import { FootController } from '../player/FootController.js';
import { LandingSystem } from '../player/LandingSystem.js';
import { Scanner } from '../player/Scanner.js';
import { Inventory } from '../player/Inventory.js';
import { Crafting } from '../player/Crafting.js';
import { HUD } from '../ui/HUD.js';
import { MainMenu } from '../ui/MainMenu.js';
import { PauseMenu } from '../ui/PauseMenu.js';
import { InventoryUI } from '../ui/InventoryUI.js';
import { SurfaceCritters } from '../planets/SurfaceCritters.js';
import { GalaxyUI } from '../ui/GalaxyUI.js';
import { OptionsUI } from '../ui/OptionsUI.js';
import { LoadingScreen } from '../ui/LoadingScreen.js';
import { AudioManager } from '../audio/AudioManager.js';
import { clamp, damp, lerp } from './Noise.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = new GameState(STATE.MENU);
    this.time = new TimeManager();
    this.input = new InputManager(canvas);
    this.touch = new TouchControls(this.input);
    this.renderer = new Renderer(canvas);
    this.scene = new THREE.Scene();
    // Logarithmic depth in the renderer plus these planes: no Z-fighting between
    // a 400 000 u star field and a 0.1 u surface detail.
    this.camera = new THREE.PerspectiveCamera(82, window.innerWidth / window.innerHeight, 0.1, 400000);
    this.scene.add(this.camera);
    this.renderer.attach(this.scene, this.camera);
    this.lights = new LightingManager(this.scene);
    this.rig = new CameraRig(this.camera);
    this.assets = new AssetManager();
    this.saves = new SaveManager();
    this.debug = new DebugOverlay();
    this.hud = new HUD();
    this.loading = new LoadingScreen();
    this.audio = new AudioManager();

    this.options = { ...defaultSave().options };
    this.inventory = new Inventory(this.options.inventory);
    this.inventory = new Inventory();
    this.crafting = new Crafting(this.inventory);
    this.scanner = new Scanner();
    this.landing = new LandingSystem();

    this.ship = null;
    this.foot = new FootController();
    this.system = null;
    this.galaxy = null;
    this.galaxyMap = null;
    this.targetPlanet = null;
    this.stationNear = false;
    this.shield = 100;
    this.fuel = 100;
    this.playtime = 0;
    this.mode = 'space';
    this.uiOpen = false;
    this.paused = false;
    this.optionsReturn = 'menu';
    this.landedPlanet = null;
    this.harvestNodes = [];
    this.critters = null;
    this._warnedAnomaly = 0;
    this.discoveries = [];
    this.scanCooldown = 0;
    this.entryHeat = 0;
    this.autosaveTimer = 0;
    this._menuAngle = 0;
    this._time = 0;
    this._tmpV = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._glideCd = 0;
    this._acc = 0;
    this._last = performance.now();
    this._running = false;
    this._hitCooldown = 0;
    this._dead = false;
  }

  async boot() {
    this.loading.show();
    this.loading.progress(0.05, 'Audit des packs');
    await this.assets.loadAll((ratio) => {
      this.loading.progress(0.1 + ratio * 0.75, 'Chargement des ressources');
    });
    this.loading.progress(0.9, 'Construction de la galaxie');
    this._buildMenus();
    this._buildGalaxy(GAME.startSystemSeed, 133742);
    this._attachListeners();
    this.loading.progress(1, 'Prêt');
    this.loading.hide();
    this._showMenuScene();
    this._running = true;
    this._loop();
  }

  _buildMenus() {
    this.mainMenu = new MainMenu({
      onNew: () => this.newGame(),
      onContinue: () => this.continueGame(),
      onOptions: () => this.openOptions('menu')
    });
    this.pauseMenu = new PauseMenu({
      onResume: () => this.resume(),
      onSave: () => {
        this.save();
        this.hud.notify('Progression sauvegardée');
      },
      onOptions: () => this.openOptions('pause'),
      onQuit: () => this.quitToMenu()
    });
    this.invUI = new InventoryUI(this.inventory, this.crafting, {
      onChange: (recipe) => {
        this.hud.notify(`${recipe.label} fabriqué`, 'disc');
        this.audio.blip(760, 0.18, 'triangle', 0.14);
        this._refreshHud();
      }
    });
    this.optionsUI = new OptionsUI({
      getOptions: () => this.options,
      onChange: (patch) => this.applyOptions(patch),
      onClose: () => this.closeOptions()
    });
    this.galaxyUI = new GalaxyUI({
      onWarp: (system) => this.beginWarp(system),
      onClose: () => this._afterGalaxyClose(),
      getContext: () => ({ warpCells: this.inventory.items.warpCell })
    });
    document.getElementById('btn-inv-close').addEventListener('click', () => this.closeInventory());
    document.getElementById('btn-station-leave').addEventListener('click', () => this.leaveStation());
    document.getElementById('btn-respawn').addEventListener('click', () => this.respawn());
    document.getElementById('menu-version').textContent = `v1.0 · ${this.saves.available() ? 'sauvegarde locale' : 'mode invité'}`;
  }

  _attachListeners() {
    this.input.onPointerLockChange = (locked) => {
      if (!locked && this.state.is(STATE.SPACE, STATE.ATMOSPHERE, STATE.SURFACE)) {
        this.pause();
      }
    };
    this.canvas.addEventListener('click', () => {
      if (this.state.is(STATE.SPACE, STATE.ATMOSPHERE, STATE.SURFACE) && !this.uiOpen) {
        this.input.requestPointerLock();
        this.audio.start();
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (this.galaxyUI?.visible) this.closeGalaxy();
        else if (this.invUI?.visible) this.closeInventory();
        else if (this.optionsUI?.visible) this.optionsUI.hide();
        else if (this.state.is(STATE.DOCKED)) this.leaveStation();
      }
      if (this.optionsUI?.visible || this.galaxyUI?.visible || this.invUI?.visible) return;
      if (e.code === 'KeyM' && this.state.is(STATE.SPACE, STATE.ATMOSPHERE)) this.openGalaxy();
      else if (e.code === 'KeyI' && this.state.is(STATE.SURFACE, STATE.SPACE, STATE.ATMOSPHERE)) {
        this.uiOpen = true;
        this.input.releasePointerLock();
        this.invUI.show();
      } else if (e.code === 'KeyV') this.rig.cockpit = !this.rig.cockpit;
    });
    window.addEventListener('beforeunload', () => {
      if (this.state.is(STATE.SPACE, STATE.ATMOSPHERE, STATE.SURFACE)) this.save();
    });
  }

  // ---------- galaxy & systems ----------
  // The chart is grown, never fixed: the lattice around the current cell is always
  // rebuilt, so a long journey never reaches an edge.
  _buildGalaxy(currentSeed, galaxySeed, cell) {
    this.galaxySeed = galaxySeed;
    const cx = cell?.cx ?? 0;
    const cy = cell?.cy ?? 0;
    this.systems = generateGalaxyAround(galaxySeed, cx, cy, 48);
    this.galaxyMap = new GalaxyMap(this.systems, currentSeed);
    this.galaxyMap.refreshCosts(currentSeed);
  }

  _systemData(seed) {
    let data = this.systems.find((s) => s.seed === seed);
    if (!data) {
      const rng = generateGalaxy(seed ^ 0x5f, 1)[0];
      data = { ...rng, seed, index: this.systems.length, name: `KN-${(seed % 900) + 100}` };
      this.systems.push(data);
    }
    return data;
  }

  enterSystem(seed, { spawnNearPlanet = true } = {}) {
    const data = this._systemData(seed);
    data.visited = true;
    this.galaxyMap.currentSeed = seed;
    this.galaxyMap.bySeed.set(seed, data);
    // Always keep a fresh ring of destinations around the ship.
    const added = expandGalaxy(this.systems, this.galaxySeed, seed, 3);
    if (added.length) this.galaxyMap.register(added);
    this.galaxyMap.refreshCosts(seed);

    if (this.system) {
      this.scene.remove(this.system.group);
      this.system.dispose();
    }
    this.targetPlanet = null;
    this.landedPlanet = null;
    this.harvestNodes = [];
    this.stationNear = false;
    this.landing.reset();

    this.system = new StarSystem(data, this.assets, QUALITY[this.options.quality]);
    this.scene.add(this.system.group);
    this.system.update(0, this.camera.position, this.camera.position);

    this._applyBackground(data);

    if (!this.ship) {
      const model = this.assets.getShipModel('player');
      this.ship = new ShipController(model);
      this.scene.add(this.ship.container);
    }
    this.ship.setVisible(true);

    const planet = this.system.planets[0];
    const spawn = spawnNearPlanet ? this.system.spawnPoint : planet.approachPoint.clone().add(new THREE.Vector3(0, 30000, 0));
    // Matrix4.lookAt aligns -Z (the ship nose) with the planet, unlike Object3D.lookAt.
    const look = new THREE.Matrix4().lookAt(spawn, planet.position, new THREE.Vector3(0, 1, 0));
    const spawnQuat = new THREE.Quaternion().setFromRotationMatrix(look);
    this.landing.state = 'flying';
    this.ship.landingLock = false;
    this.ship.throttle = 0.3;
    this.ship.setPose(spawn, spawnQuat);
    this.rig.cockpit = false;
    this.rig.snapTo(this.ship.position, this.ship.quaternion);
    this.rig.setGroundProbe(null);
    this.foot.enabled = false;
    this.scene.fog = null;
    this.lights.applySpace(data.star.color, 2.6);
    this.lights.setShadowQuality(QUALITY[this.options.quality]);
    this.mode = 'space';
    this.shield = 100;
    this.entryHeat = 0;
    this.hud.setEntryHeat(0);
    this.hud.setFrost(0);
    this.hud.setDamage(0);
    this.hud.setPlace(data.name, `${data.planetCount} planètes · ${data.star.label} · système ${data.visited ? 'connu' : 'inconnu'}`);
    this.hud.setObjective('Approchez la planète lumineuse — F pour atterrir');
    this.hud.setInterference(0);
    this.hud.show(true);
    this.audio.start();
    this.audio.blip(520, 0.3, 'sine', 0.1);
    this._refreshHud();
    this.state.set(STATE.SPACE);
  }

  _applyBackground(data) {
    const keys = ['dark', 'band', 'galaxy', 'nebula', 'space'];
    const key = keys[data.index % keys.length];
    const tex = this.assets.skybox(key);
    if (tex) {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      this.scene.background = tex;
      this.scene.backgroundIntensity = 0.4;
    } else {
      this.scene.background = new THREE.Color(0x02030a);
    }
  }

  _showMenuScene() {
    this.state.set(STATE.MENU);
    const data = this._systemData(GAME.startSystemSeed);
    data.visited = false;
    this.enterSystem(GAME.startSystemSeed);
    this.ship.setVisible(true);
    this.hud.show(false);
    this.mainMenu.show(this.saves.hasSave());
    this.input.releasePointerLock();
    // Menu camera: slow orbit above the first planet.
    const p = this.system.planets[0];
    this._menuPos = p.position.clone().add(new THREE.Vector3(0, 2600, 0));
    this._menuLook = p.position.clone();
    this.rig.snapTo(this._menuPos, new THREE.Quaternion());
    this._menuAngle = 0;
    this.state.set(STATE.MENU);
  }

  // ---------- game flow ----------
  newGame() {
    this.saveData = defaultSave();
    this.inventory = new Inventory(this.saveData.inventory);
    this.crafting = new Crafting(this.inventory);
    this.invUI.inventory = this.inventory;
    this.invUI.crafting = this.crafting;
    this.options = { ...this.options, ...this.saveData.options };
    this.discoveries = [];
    this._buildGalaxy(this.saveData.systemSeed, this.saveData.galaxySeed);
    this.mainMenu.hide();
    this.applyQuality(this.options.quality);
    this.enterSystem(this.saveData.systemSeed);
    this._refreshHud();
    this.input.requestPointerLock();
    this.audio.start();
    this.hud.notify('Système de départ : ' + this._systemData(this.saveData.systemSeed).name, 'disc');
    this.save();
  }

  continueGame() {
    const data = this.saves.load();
    if (!data) {
      this.hud.notify('Aucune sauvegarde valide');
      return;
    }
    this.saveData = data;
    this.inventory = new Inventory(data.inventory);
    this.crafting = new Crafting(this.inventory);
    this.invUI.inventory = this.inventory;
    this.invUI.crafting = this.crafting;
    this.options = { ...this.options, ...data.options };
    this.discoveries = [...data.discoveries];
    this.shield = data.ship.integrity ?? 100;
    this._buildGalaxy(data.systemSeed, data.galaxySeed, data.systemCell);
    for (const seed of data.visitedSystems) this.galaxyMap.markVisited(seed);
    this.mainMenu.hide();
    this.applyQuality(this.options.quality);
    this.enterSystem(data.systemSeed);
    this._refreshHud();
    this.input.requestPointerLock();
    this.audio.start();
    this.hud.notify('Sauvegarde chargée');
  }

  save() {
    if (this.state.is(STATE.MENU, STATE.LOADING)) return;
    const data = {
      ...(this.saveData || defaultSave()),
      systemSeed: this.galaxyMap?.currentSeed ?? GAME.startSystemSeed,
      galaxySeed: this.galaxySeed,
      systemCell: this.galaxyMap?.current ? { cx: this.galaxyMap.current.cx ?? 0, cy: this.galaxyMap.current.cy ?? 0 } : { cx: 0, cy: 0 },
      planetIndex: this.landedPlanet?.params.index ?? 0,
      planetSeed: this.landedPlanet?.params.seed ?? 0,
      inventory: this.inventory.toJSON(),
      discoveries: this.discoveries,
      anomaliesScanned: [],
      visitedSystems: this.systems.filter((s) => s.visited).map((s) => s.seed),
      ship: { integrity: this.shield, fuel: this.fuel },
      options: { ...this.options },
      stats: { ...(this.saveData?.stats || {}), warps: this.saveData?.stats?.warps ?? 0 },
      playtime: this.playtime
    };
    this.saveData = data;
    this.saves.save(data);
  }

  quitToMenu() {
    this.pauseMenu.hide();
    this.invUI.hide();
    this.galaxyUI.hide();
    this.uiOpen = false;
    this.paused = false;
    this._showMenuScene();
  }

  pause() {
    if (!this.state.is(STATE.SPACE, STATE.ATMOSPHERE, STATE.SURFACE)) return;
    this.state.set(STATE.PAUSED);
    this.paused = true;
    this.uiOpen = true;
    this.input.releasePointerLock();
    this.pauseMenu.show();
    this.hud.show(false);
    this.audio.setMuted(false);
  }

  resume() {
    this.pauseMenu.hide();
    this.optionsUI.hide();
    this.uiOpen = false;
    this.paused = false;
    this.hud.show(true);
    this.state.set(this.mode === 'surface' ? STATE.SURFACE : this.mode === 'atmosphere' ? STATE.ATMOSPHERE : STATE.SPACE);
    this.input.requestPointerLock();
  }

  // ---------- options ----------
  openOptions(from = 'menu') {
    this.optionsReturn = from;
    if (from === 'menu') {
      this.mainMenu.hide();
    } else {
      this.pauseMenu.hide();
    }
    this.uiOpen = true;
    this.optionsUI.show();
  }

  closeOptions() {
    if (this.optionsReturn === 'menu') {
      this.mainMenu.show(this.saves.hasSave());
      this.uiOpen = false;
    } else {
      this.pauseMenu.show();
    }
    this.save();
  }

  applyOptions(patch) {
    this.options = { ...this.options, ...patch };
    if (patch.quality) this.applyQuality(patch.quality);
    if (patch.fov) {
      this.rig.fovBase = patch.fov;
      this.camera.fov = patch.fov;
      this.camera.updateProjectionMatrix();
    }
    if (patch.volume !== undefined) this.audio.setVolume(patch.volume);
    if (patch.debug !== undefined) this.debug.toggle(patch.debug);
    this.input.sensitivity = this.options.sensitivity;
    this.optionsUI.render();
  }

  applyQuality(key) {
    this.options.quality = key;
    this.renderer.setQuality(key);
    const q = QUALITY[key];
    this.lights.setShadowQuality(q);
    if (this.rig) this.rig.fovBase = this.options.fov;
    if (this.system) {
      // Rebuild surface systems with the new density on the next landing.
      this.hud.notify(`Qualité ${q.name}`, 'disc');
    }
  }

  // ---------- inventory ----------
  openInventory() {
    this.uiOpen = true;
    this.input.releasePointerLock();
    this.invUI.show();
  }

  closeInventory() {
    this.invUI.hide();
    this.uiOpen = false;
    if (this.state.is(STATE.SURFACE, STATE.SPACE, STATE.ATMOSPHERE)) this.input.requestPointerLock();
  }

  // ---------- galaxy ----------
  openGalaxy() {
    if (this.landing.state === 'landing' || this.landing.state === 'takeoff') return;
    this.uiOpen = true;
    this.input.releasePointerLock();
    this.state.set(STATE.GALAXY);
    this.galaxyUI._pendingState = this.mode;
    this.galaxyUI.open(this.systems, this.galaxyMap.currentSeed);
  }

  closeGalaxy() {
    this.galaxyUI.hide();
  }

  // Runs once, from GalaxyUI.hide(), so hide() and closing never call each other.
  _afterGalaxyClose() {
    this.uiOpen = false;
    if (this.state.is(STATE.GALAXY)) {
      this.state.set(this.mode === 'surface' ? STATE.SURFACE : this.mode === 'atmosphere' ? STATE.ATMOSPHERE : STATE.SPACE);
      this.input.requestPointerLock();
    }
  }

  beginWarp(target) {
    const problem = this.galaxyMap.warpProblem(target.seed, this.inventory.items.warpCell);
    if (problem) {
      this.hud.notify(problem, 'warn');
      return;
    }
    this.inventory.remove('warpCell', target.warpCost);
    this.galaxyUI.hide();
    this.uiOpen = false;
    this.state.set(STATE.WARP);
    this.audio.warpSound();
    this.saveData.stats = this.saveData.stats || { warps: 0 };
    this.saveData.stats.warps = (this.saveData.stats.warps || 0) + 1;
    this._flash('warp-flash', 700);
    this.warp?.dispose();
    this.warp = new WarpSystem(this.scene, this.camera);
    this.warp.start(target.seed, (seed) => {
      this.enterSystem(seed);
      this.hud.notify(`Saut réussi — ${this._systemData(seed).name}`, 'disc');
    });
    this._refreshHud();
  }

  // ---------- station ----------
  dock() {
    this.state.set(STATE.DOCKED);
    this.uiOpen = true;
    this.input.releasePointerLock();
    this.hud.show(false);
    document.getElementById('station').classList.remove('hidden');
    this._renderStation();
  }

  _renderStation() {
    const grid = document.getElementById('station-grid');
    const money = this.inventory.items.units;
    const rows = [
      { label: `Réparer l’intégrité (${GAME.costs.repair.ferrite} fer)`, action: () => {
        if (!this.inventory.pay(GAME.costs.repair)) return this.hud.notify('Fer insuffisant', 'warn');
        this.shield = 100;
        this._renderStation();
      } },
      { label: `Recharger la propulsion (${GAME.costs.refuel.carbon} carbone)`, action: () => {
        if (!this.inventory.pay(GAME.costs.refuel)) return this.hud.notify('Carbone insuffisant', 'warn');
        this.fuel = 100;
        this._renderStation();
      } },
      { label: 'Vendre 1 minerai rare (220 unités)', action: () => {
        const rare = this.discoveries.filter((d) => d.rare).length;
        if (!rare) return this.hud.notify('Aucun minerai rare', 'warn');
        this.inventory.add('units', 220);
        this._renderStation();
      } },
      { label: 'Acheter une cellule de distorsion (650 unités)', action: () => {
        if (money < 650) return this.hud.notify('Unités insuffisantes', 'warn');
        this.inventory.remove('units', 650);
        this.inventory.add('warpCell', 1);
        this._refreshHud();
        this._renderStation();
      } },
      { label: 'Contrat de relevé topographique (+400 unités)', action: () => {
        this.inventory.add('units', 400);
        this.hud.notify('Contrat accepté — 400 unités', 'disc');
        this._renderStation();
      } }
    ];
    grid.innerHTML = '';
    for (const row of rows) {
      const el = document.createElement('div');
      el.className = 'station-row';
      el.innerHTML = `<span>${row.label}</span>`;
      const btn = document.createElement('button');
      btn.textContent = 'Exécuter';
      btn.addEventListener('click', row.action);
      el.appendChild(btn);
      grid.appendChild(el);
    }
    const purse = document.createElement('div');
    purse.className = 'station-row';
    purse.innerHTML = `<span>Unités</span><b>${Math.round(this.inventory.items.units)}</b>`;
    grid.appendChild(purse);
    this._refreshHud();
  }

  leaveStation() {
    document.getElementById('station').classList.add('hidden');
    this.uiOpen = false;
    this.hud.show(true);
    // Push the ship gently away from the station.
    const away = this.ship.position.clone().sub(this.system.station.position).normalize();
    this.ship.position.addScaledVector(away, 380);
    this.ship.speed = 0;
    this.state.set(STATE.SPACE);
    this.input.requestPointerLock();
    this.save();
  }

  // ---------- landing / surface ----------
  // A dry, gentle patch near the ship. Over water or on a cliff the ship would
  // sit badly, so the landing walks out in rings until it finds solid ground.
  _findLandingSpot(planet) {
    const px = this.ship.position.x - planet.group.position.x;
    const pz = this.ship.position.z - planet.group.position.z;
    const water = planet.def.terrain.waterLevel;
    const good = (x, z) => planet.terrain.heightAt(x, z) > water + 3 && planet.terrain.slopeAt(x, z) < 0.28;
    if (good(px, pz)) return { x: px, z: pz };
    for (let r = 45; r <= 900; r += 45) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2 + r * 0.013;
        const x = px + Math.cos(ang) * r;
        const z = pz + Math.sin(ang) * r;
        if (good(x, z)) return { x, z };
      }
    }
    return null;
  }

  tryLanding() {
    const planet = this.targetPlanet;
    if (!planet) {
      this.hud.showInvalid('Aucune planète visée.');
      return;
    }
    const alt = planet.altitudeAboveGround(this.ship.position);
    // Water level lives in surface-local space, so compare with a local height.
    const spot = this._findLandingSpot(planet);
    const localX = spot ? spot.x : this.ship.position.x - planet.group.position.x;
    const localZ = spot ? spot.z : this.ship.position.z - planet.group.position.z;
    const groundY = planet.terrain.heightAt(localX, localZ);
    const slope = planet.terrain.slopeAt(localX, localZ);
    const check = this.landing.check({
      altitude: alt,
      speed: this.ship.speed,
      slope,
      waterLevel: planet.def.terrain.waterLevel,
      groundY,
      landing: { waterLevel: planet.def.terrain.waterLevel }
    });
    if (!check.ok) {
      this.hud.showInvalid(check.reason);
      return;
    }
    this.landedPlanet = planet;
    planet.terrain.warm(localX, localZ);
    this.landing.onLanded = () => this._enterSurface(planet);
    this.landing.startLanding(this.ship, planet, spot);
    this.state.set(STATE.LANDING);
    this.hud.setPrompt(null);
    this.hud.notify(alt > GAME.planet.landingNearAltitude ? 'Descente automatique — accrochez-vous' : 'Atterrissage en cours');
    this.audio.landSound();
    if (this.saveData) this.saveData.stats.landings = (this.saveData.stats.landings || 0) + 1;
  }

  _enterSurface(planet) {
    this.mode = 'surface';
    // Stop the system so the planet stays under the player.
    this.system.frozen = true;
    this.state.set(STATE.SURFACE);
    this.foot.enabled = true;
    const shipPos = this.ship.position;
    const spawn = this._findWalkable(planet, shipPos.x + 26, shipPos.z + 26);
    this.foot.setGround((x, z) => planet.groundHeightAt(x, z));
    this.foot.setSolids(() => planet.biome.colliders);
    this.foot.gravity = planet.params.gravity;
    const yaw = Math.atan2(-(shipPos.z - spawn.z), -(shipPos.x - spawn.x));
    this.foot.spawn(spawn, yaw + Math.PI);
    this.rig.setGroundProbe((x, z) => planet.groundHeightAt(x, z));
    this.rig.cockpit = false;
    this.lights.applyPlanet(planet.def);
    this.scene.fog = new THREE.FogExp2(planet.def.sky.fog, planet.surfaceFogDensity());
    this.scene.background = null;
    this.renderer.post?.setTint(planet.def.sky.horizon, 0.18);
    this.hud.setPlace(`${planet.params.name}`, `${planet.params.label} · ${planet.params.resource.label}`);
    this.hud.setObjective(planet.params.type === 'anomaly'
      ? 'Monde hostile · F scanner · clic gauche pour tirer · E pour embarquer'
      : 'Explorez · F scanner · E récolter · E près du vaisseau pour embarquer');
    this.hud.setPrompt('Sortie du vaisseau — explorez à pied', 'Souris');
    this._spawnHarvestNodes(planet);
    // The anomaly world is guarded: hostile walkers patrol around the ship.
    this.critters?.dispose();
    this.critters = null;
    if (planet.params.type === 'anomaly') {
      this.critters = new SurfaceCritters(planet, this.scene);
      this.critters.spawn(7, this.ship.position);
      this.hud.notify('Monde hostile — cr\u00e9atures au sol', 'warn');
    }
    this.playtime += 0;
    this.save();
  }

  _findWalkable(planet, x, z) {
    const water = planet.def.terrain.waterLevel;
    for (let r = 0; r < 60; r++) {
      for (let a = 0; a < 8; a++) {
        const px = x + Math.cos((a / 8) * Math.PI * 2) * r;
        const pz = z + Math.sin((a / 8) * Math.PI * 2) * r;
        const localH = planet.terrain.heightAt(px - planet.position.x, pz - planet.position.z);
        if (localH > water + 2 && planet.terrain.slopeAt(px - planet.position.x, pz - planet.position.z) < 0.42) {
          return new THREE.Vector3(px, planet.groundHeightAt(px, pz) + 1, pz);
        }
      }
    }
    return new THREE.Vector3(x, planet.groundHeightAt(x, z) + 1, z);
  }

  _spawnHarvestNodes(planet) {
    for (const n of this.harvestNodes) {
      n.parent?.remove(n);
      n.geometry.dispose();
      n.material.dispose();
    }
    this.harvestNodes = [];
    const color = new THREE.Color(planet.def.sky.sun);
    const rareColor = new THREE.Color(0xd9a24a);
    const rng = (i) => ((Math.sin(i * 127.1 + planet.params.seed) * 43758.5453) % 1 + 1) % 1;
    const kinds = [
      { id: 'carbon', label: 'Carbone', amount: 12 },
      { id: 'ferrite', label: 'Fer', amount: 10 },
      { id: 'sodium', label: 'Sodium', amount: 8 }
    ];
    for (let i = 0; i < 26; i++) {
      const a = rng(i) * Math.PI * 2;
      const r = 14 + rng(i + 40) * 140;
      const x = planet.position.x + Math.cos(a) * r;
      const z = planet.position.z + Math.sin(a) * r;
      const y = planet.groundHeightAt(x, z);
      // Water level is surface-local, so compare a local height (not world Y).
      if (planet.terrain.heightAt(x - planet.position.x, z - planet.position.z) < planet.def.terrain.waterLevel + 2) continue;
      const kind = kinds[i % kinds.length];
      const rare = i % 9 === 0;
      const geo = new THREE.IcosahedronGeometry(rare ? 2.4 : 1.7, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: rare ? rareColor : color,
        emissive: rare ? rareColor : color,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.4,
        flatShading: true
      });
      const node = new THREE.Mesh(geo, mat);
      node.position.set(x, y + 1.6, z);
      node.userData.harvest = {
        id: rare ? planet.params.resource.id : kind.id,
        label: rare ? planet.params.resource.label : kind.label,
        amount: rare ? 1 : kind.amount,
        rare
      };
      node.userData.scan = {
        Type: rare ? 'Ressource rare' : 'Minéral',
        Nom: rare ? planet.params.resource.label : kind.label,
        Système: planet.params.name
      };
      node.castShadow = false;
      this.scene.add(node);
      this.harvestNodes.push(node);
    }
  }

  reboard() {
    // The hostile world holds you until both the hull and the pilot are armed.
    if (this.landedPlanet?.params?.type === 'anomaly') {
      const rifle = this.inventory.items.survivalRifle || 0;
      const blaster = this.inventory.items.shipBlaster || 0;
      if (rifle < 1 || blaster < 1) {
        this.hud.showInvalid('Plan\u00e8te hostile : fabriquez le fusil de survie et le canon du vaisseau avant de partir.');
        return;
      }
    }
    if (this.landing.state === 'parked') {
      this.critters?.dispose();
      this.critters = null;
      this.state.set(STATE.LANDING);
      this.foot.enabled = false;
      this.landing.startTakeoff(this.ship);
      this.landing.onTakeoff = () => {
        this.mode = 'space';
        this.system.frozen = false;
        this.state.set(STATE.SPACE);
        this.scene.fog = null;
        this.rig.setGroundProbe(null);
        this.foot.setSolids(null);
        this.lights.applySpace(this.system.data.star.color, 2.6);
        this.scene.background = this.assets.skybox('space');
        this.ship.speed = 40;
        this.hud.setObjective('Choisissez une destination — M pour la carte galactique');
        this.hud.setPlace(this.system.data.name, `${this.system.data.planetCount} planètes`);
        this.hud.notify('Décollage réussi');
        this.input.requestPointerLock();
        this.save();
      };
    }
  }

  // ---------- scanning & harvest ----------
  scan() {
    if (!this.scanner.ready) return;
    if (this.foot.enabled) {
      const target = this.scanner.scan(this.harvestNodes, this.camera, 160);
      if (target) {
        this.hud.showScan(target.data);
        this.audio.scanSound();
        this._registerDiscovery(target.data.Nom, target.data.Type);
        return;
      }
      const foliage = this.scanner.scan(this.system ? this.system.group.children : [], this.camera, 260);
      if (foliage) {
        this.hud.showScan(foliage.data || { Objet: 'Forme de vie' });
        this.audio.scanSound();
        return;
      }
      // Scan the planet itself when nothing specific is under the reticle.
      const planet = this.landedPlanet;
      if (planet) {
        this.hud.showScan({
          Planète: planet.params.name,
          Type: planet.params.label,
          Gravité: `${planet.params.gravityMul.toFixed(2)} g`,
          Ressource: planet.params.resource.label
        });
        this.audio.scanSound();
        this._registerDiscovery(planet.params.name, 'Planète');
      }
      return;
    }
    // In flight: scan the targeted planet or the anomaly.
    if (this.targetPlanet) {
      const p = this.targetPlanet;
      this.hud.showScan({
        Planète: p.params.name,
        Type: p.params.label,
        Gravité: `${p.params.gravityMul.toFixed(2)} g`,
        Atmosphère: `${Math.round(p.atmosphereHeight)} u`,
        Ressource: p.params.resource.label
      });
      this.audio.scanSound();
      this._registerDiscovery(p.params.name, 'Planète');
      return;
    }
    if (this.system?.anomaly && this.system.anomaly.intensity(null, this.ship.position) > 0.1) {
      this.hud.showScan({
        Anomalie: this.system.anomaly.type.label,
        Signal: 'Non identifié',
        Avertissement: 'Ne pas approcher'
      });
      this.audio.scanSound();
      this._registerDiscovery(this.system.anomaly.type.label, 'Anomalie');
    }
  }

  _registerDiscovery(name, type) {
    if (this.discoveries.some((d) => d.name === name)) return;
    this.discoveries.push({ name, type, at: Date.now() });
    this.inventory.add('units', 65);
    this.hud.notify(`Découverte : ${name}`, 'disc');
    this._refreshHud();
  }

  harvest() {
    if (!this.foot.enabled) return;
    const node = this.scanner.pickHarvestable(this.harvestNodes, this.camera, 40);
    if (!node) return;
    const data = node.userData.harvest;
    this.inventory.add(data.id, data.amount);
    if (data.rare) this.inventory.add('units', 120);
    this.hud.notify(`+${data.amount} ${data.label}`);
    this.audio.harvestSound();
    node.parent?.remove(node);
    node.geometry.dispose();
    node.material.dispose();
    this.harvestNodes = this.harvestNodes.filter((n) => n !== node);
    this._refreshHud();
  }

  respawn() {
    document.getElementById('dead').classList.add('hidden');
    document.getElementById('death-fade').classList.remove('on');
    this._dead = false;
    this.shield = 100;
    this.hud.setDamage(0);
    this.hud.setFrost(0);
    this.hud.show(true);
    const planet = this.landedPlanet;
    if (this.mode === 'surface' && planet) {
      // Back on the ground next to the ship, never floating in space.
      const spawn = this._findWalkable(planet, this.ship.position.x + 8, this.ship.position.z + 8);
      this.foot.spawn(spawn, this.foot.yaw);
      this.foot.setGround((x, z) => planet.groundHeightAt(x, z));
      // Fresh pack of walkers, never on top of the pilot.
      if (this.critters) {
        this.critters.dispose();
        this.critters = new SurfaceCritters(planet, this.scene);
        this.critters.spawn(5, this.ship.position);
      }
      this.state.set(STATE.SURFACE);
    } else {
      if (this.mode === 'atmosphere' && this.targetPlanet) {
        // Restart the approach from a safe altitude: never respawn inside the
        // ground, where the ship would hit it again at once.
        const p = this.targetPlanet;
        const safe = p.groundHeightAt(this.ship.position.x, this.ship.position.z) + p.atmosphereHeight * 1.15;
        const pos = new THREE.Vector3(this.ship.position.x, safe, this.ship.position.z);
        this.ship.setPose(pos, this.ship.quaternion);
        this.ship.throttle = 0.2;
        this.rig.snapTo(pos, this.ship.quaternion);
      }
      this._hitCooldown = 0;
      this.state.set(this.mode === 'atmosphere' ? STATE.ATMOSPHERE : STATE.SPACE);
    }
    this.uiOpen = false;
    this.input.requestPointerLock();
  }

  _refreshHud() {
    this.hud.setInventory(this.inventory.list());
    this.hud.setStats({ integrity: this.shield });
  }

  // ---------- main loop ----------
  _loop = () => {
    if (!this._running) return;
    requestAnimationFrame(this._loop);
    const now = performance.now();
    const real = Math.min(0.1, (now - this._last) / 1000);
    this._last = now;
    this.time.update(real);
    const dt = this.time.delta;
    if (!this.paused) this._update(dt, real);
    this.renderer.render(dt);
    this.input.endFrame();
  };

  _update(dt, real) {
    this._time += dt;
    const input = this.input;
    const st = this.state.current;
    this.playtime += real;

    if (st === STATE.MENU) this._updateMenu(dt);
    else if (st === STATE.SPACE || st === STATE.ATMOSPHERE) this._updateFlight(dt);
    else if (st === STATE.LANDING) {
      this.landing.update(dt, this.ship);
      this._updateWorld(dt);
      this.rig.update(dt, this.ship.position, this.ship.quaternion, 0.1);
    } else if (st === STATE.SURFACE) this._updateSurface(dt);
    else if (st === STATE.GALAXY) this._updateWorld(dt);
    else if (st === STATE.WARP) this._updateWarp(dt);

    this.touch?.setActive(!this.uiOpen && this.state.is(STATE.SPACE, STATE.ATMOSPHERE, STATE.SURFACE));
    this.scanner.update(dt);
    this.audio.update({
      mode: this.mode,
      speed: this.ship?.speed ?? 0,
      throttle: this.ship?.throttle ?? 0,
      biome: this.landedPlanet?.params?.type ?? this.targetPlanet?.params?.type ?? null,
      weather: st === STATE.SURFACE ? 0.6 : 0,
      anomaly: this._anomalyIntensity ?? 0,
      shield: this.shield / 100
    });

    if (this.saveData) {
      this.autosaveTimer += real;
      if (this.autosaveTimer > 60 && this.state.is(STATE.SPACE, STATE.ATMOSPHERE, STATE.SURFACE)) {
        this.autosaveTimer = 0;
        this.save();
      }
    }

    this.debug.update({
      FPS: this.time.fps,
      État: st,
      Mode: this.mode,
      'Draw calls': this.renderer.info.calls,
      Triangles: this.renderer.info.triangles,
      Vitesse: Math.round(this.ship?.speed ?? 0),
      Altitude: Math.round(this._altitude ?? 0),
      Entités: this.harvestNodes.length + (this.system?.planets.length ?? 0)
    });
  }

  _updateMenu(dt) {
    if (!this.system) return;
    this._menuAngle += dt * 0.06;
    const p = this.system.planets[0];
    const d = p.radius * 4.2;
    const pos = p.position.clone().add(new THREE.Vector3(Math.cos(this._menuAngle) * d, p.radius * 0.6, Math.sin(this._menuAngle) * d));
    this.camera.position.lerp(pos, 0.05);
    this.camera.lookAt(p.position);
    this.system.update(dt, this.camera.position, this.camera.position);
    this.lights.applySpace(this.system.data.star.color, 2.2);
    this.lights.update(this.camera.position);
  }

  _updateFlight(dt) {
    const input = this.input;
    if (this.landing.state === 'landing' || this.landing.state === 'takeoff') {
      this.landing.update(dt, this.ship);
      this.rig.update(dt, this.ship.position, this.ship.quaternion, 0.1);
      this._updateWorld(dt);
      return;
    }

    const planet = this.system.nearestPlanet(this.ship.position);
    this.targetPlanet = planet;
    const alt = planet ? planet.altitudeAboveGround(this.ship.position) : Infinity;
    this._altitude = alt;
    const inAtmosphere = planet && alt < planet.atmosphereHeight;

    if (inAtmosphere) {
      this.mode = 'atmosphere';
      if (this.state.current !== STATE.ATMOSPHERE) this.state.set(STATE.ATMOSPHERE);
      // Glide in: never let a fast dive become a ground impact.
      if (this.landing.state !== 'landing') this._atmosphereAssist(dt, planet, alt);
    } else if (this.mode === 'atmosphere') {
      this.mode = 'space';
      this.state.set(STATE.SPACE);
    }

    // Anomaly reaction.
    const anomaly = this.system.anomaly;
    let repulsion = null;
    if (anomaly) {
      const d = this.ship.position.distanceTo(anomaly.position);
      this._anomalyIntensity = anomaly.intensity(d);
      if (d < 700) {
        repulsion = anomaly.repulsion(this.ship.position, this._tmpV);
      }
      if (this._anomalyIntensity > 0.02) {
        this.hud.setInterference(this._anomalyIntensity * 0.9);
      } else {
        this.hud.setInterference(0);
      }
    } else {
      this._anomalyIntensity = 0;
      this.hud.setInterference(0);
    }

    // Local up of the surface, used by auto-level and by the ground glide.
    const surfaceUp = planet
      ? this._tmpUp.copy(this.ship.position).sub(planet.position).normalize()
      : null;

    this.ship.update(dt, input, {
      altitude: alt,
      atmosphere: inAtmosphere,
      uiOpen: this.uiOpen,
      sensitivity: this.options.sensitivity,
      repulsion: repulsion,
      up: surfaceUp,
      onGlide: () => {
        if (this._glideCd > 0) return;
        this._glideCd = 2.5;
        this.hud.notify('Glissement au sol — remise en ligne', 'warn');
        this.rig.shake(0.2);
      }
    });
    this._glideCd = Math.max(0, (this._glideCd || 0) - dt);

    // Solid bodies first (star, planets, station, asteroids), then the terrain.
    this._resolveCollisions(dt);

    // Ground collision: never pass through the surface.
    if (planet) {
      const ground = planet.groundHeightAt(this.ship.position.x, this.ship.position.z);
      const minY = ground + (this.mode === 'atmosphere' ? 9 : 4);
      if (this.ship.position.y < minY) {
        this.ship.position.y = minY;
        this.ship.container.position.copy(this.ship.position);
        // One hit per second, not one per frame: the clamp runs every frame and
        // used to drain 12 integrity per frame, which killed the pilot at once.
        if (this.ship.speed > 220 && this._hitCooldown <= 0) {
          this.shield = Math.max(0, this.shield - 10);
          this._hitCooldown = 1.1;
          this.hud.showInvalid('Impact au sol — intégrité réduite');
        }
        this.ship.speed *= 0.55;
      }
    }

    // No entry cinematic: crossing the atmosphere changes nothing on screen.
    if (this.entryHeat !== 0) {
      this.entryHeat = 0;
      this.hud.setEntryHeat(0);
    }
    this.rig.update(dt, this.ship.position, this.ship.quaternion, clamp(this.ship.speed / 700, 0, 1));
    this.rig.setGroundProbe(planet && alt < planet.atmosphereHeight * 2 ? (x, z) => planet.groundHeightAt(x, z) : null);

    if (planet && inAtmosphere) {
      this.scene.fog = new THREE.FogExp2(planet.def.sky.fog, planet.fogDensityAt(this.ship.position));
      this.lights.applyPlanet(planet.def);
      this.lights.smoothToPlanet(dt);
      this.scene.background = planet.def.id === 'dead' || planet.def.id === 'volcanic' ? null : this.scene.background;
    } else {
      this.scene.fog = null;
      this.lights.applySpace(this.system.data.star.color, 2.6);
      this.renderer.post?.setTint(0xdfeaff, 0.1);
    }

    this._updateWorld(dt);

    // Prompts.
    let prompt = null;
    let promptKey = 'F';
    if (planet) {
      const nearGround = alt < GAME.planet.landingMaxAltitude + 10;
      if (nearGround) {
        const slope = planet.terrain.slopeAt(this.ship.position.x - planet.position.x, this.ship.position.z - planet.position.z);
        const check = this.landing.check({
          altitude: alt,
          speed: this.ship.speed,
          slope,
          waterLevel: planet.def.terrain.waterLevel,
          groundY: planet.terrain.heightAt(this.ship.position.x - planet.position.x, this.ship.position.z - planet.position.z),
          landing: { waterLevel: planet.def.terrain.waterLevel }
        });
        if (check.ok) {
          prompt = 'Atterrir';
          promptKey = 'F';
        } else if (alt < 60) {
          this.hud.showInvalid(check.reason);
        }
      }
    }
    if (this.system.station) {
      const sd = this.ship.position.distanceTo(this.system.station.position);
      this.stationNear = sd < 900;
      if (this.stationNear) {
        prompt = 'Amarrage station orbitale';
        promptKey = 'E';
      }
    }
    this.hud.setPrompt(prompt, promptKey);

    const targetDistance = planet ? this.ship.position.distanceTo(planet.position) - planet.radius : 0;
    this.hud.setTarget(planet?.params.name, targetDistance, !!planet && targetDistance < 30000);
    this.hud.setStats({
      speed: this.ship.speed,
      altitude: planet ? Math.max(0, alt) : 0,
      integrity: this.shield
    });
    // The dot in the reticle shows how far the virtual stick is pulled.
    this.hud.setStick(this.ship.stick.x, this.ship.stick.y);

    if (input.wasPressed('KeyF') && !this.uiOpen) {
      if (prompt === 'Atterrir') this.tryLanding();
      else this.scan();
    }
    if (input.wasPressed('KeyE') && !this.uiOpen) {
      if (this.stationNear) this.dock();
    }
    if (this._anomalyIntensity > 0.35) {
      this.hud.setObjective('Interférences massives — éloignez-vous');
    } else if (planet && alt < 3000) {
      // Tell the truth: F only lands inside the allowed band.
      if (planet.params.type === 'anomaly' && this._warnedAnomaly !== planet.params.seed) {
        this._warnedAnomaly = planet.params.seed;
        this.hud.notify('Monde hostile : fusil de survie et canon de vaisseau requis pour repartir', 'warn');
      }
      this.hud.setObjective(alt <= GAME.planet.landingMaxAltitude
        ? `Approche de ${planet.params.name} — F pour atterrir`
        : `Approche de ${planet.params.name} — descendez pour atterrir`);
    } else {
      this.hud.setObjective('Volez vers une planète — M pour la carte galactique');
    }
  }

  // Keeps the ship flying level in the air instead of drilling into the ground.
  _atmosphereAssist(dt, planet, alt) {
    const ship = this.ship;
    const up = this.ship.position.clone().sub(planet.position).normalize();
    const fwd = ship.forward.clone();
    const dive = -fwd.dot(up);
    const maxDive = alt < 160 ? 0.08 : alt < 700 ? 0.28 : 0.55;
    if (dive > maxDive) {
      const flat = fwd.clone().addScaledVector(up, -fwd.dot(up));
      if (flat.lengthSq() < 1e-4) flat.copy(ship.right);
      flat.normalize();
      const dir = flat.addScaledVector(up, -maxDive).normalize();
      const look = new THREE.Matrix4().lookAt(ship.position, ship.position.clone().add(dir), up);
      const target = new THREE.Quaternion().setFromRotationMatrix(look);
      ship.quaternion.slerp(target, 1 - Math.exp(-3.4 * dt));
    }
    if (ship.speed > 520) ship.speed = damp(ship.speed, 520, 1.3, dt);
    this.rig.shake(0.012 * clamp(ship.speed / 600, 0, 1));
  }

  _flash(id, ms) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('on');
    clearTimeout(el._flashTimer);
    el._flashTimer = setTimeout(() => el.classList.remove('on'), ms);
  }

  // Death: red fade, camera shake, then the overlay. Never an instant cut.
  _die(reason = 'Coque détruite') {
    if (this._dead) return;
    this._dead = true;
    this.audio.impactSound?.();
    this.rig.shake(1.2);
    this.hud.setDamage(0.85);
    this.hud.show(false);
    this._flash('death-fade', 2200);
    const title = document.getElementById('dead-reason');
    if (title) title.textContent = reason;
    this.state.set(STATE.PAUSED);
    this.uiOpen = true;
    this.input.releasePointerLock();
    setTimeout(() => {
      document.getElementById('dead').classList.remove('hidden');
      this.hud.setDamage(0);
    }, 900);
  }

  // Hard collisions in flight. Each body pushes the ship out along the contact
  // normal, kills the inward speed, shakes the camera and costs integrity.
  _resolveCollisions(dt) {
    this._hitCooldown = Math.max(0, this._hitCooldown - dt);
    const ship = this.ship;
    const pos = ship.position;
    const docked = this.landing.state === 'landing' || this.landing.state === 'parked';
    const tmp = new THREE.Vector3();

    const bounce = (center, minDist, damage, message) => {
      tmp.copy(pos).sub(center);
      const d = tmp.length() || 0.001;
      if (d >= minDist) return false;
      tmp.divideScalar(d);
      pos.addScaledVector(tmp, minDist - d);
      ship.container.position.copy(pos);
      const harsh = ship.speed > 140;
      ship.speed *= harsh ? 0.12 : 0.45;
      this.rig.shake(harsh ? 1 : 0.4);
      if (damage > 0 && this._hitCooldown <= 0) {
        this.shield = Math.max(0, this.shield - damage);
        this._hitCooldown = 1.1;
        this.hud.showInvalid(message);
        this.audio.impactSound?.();
      }
      return true;
    };

    // The star is the biggest body of the system, and the deadliest.
    const starR = this.system.star.radius + 260;
    if (pos.length() < starR) bounce(new THREE.Vector3(), starR, 45, 'Température critique — éloignez-vous de l’étoile');

    if (!docked) {
      for (const p of this.system.planets) {
        // Close to its ground, the terrain is the only wall: pushing the ship out
        // of the sphere here blocked the descent and dealt damage forever.
        if (p.altitudeAboveGround(pos) < p.atmosphereHeight * 1.5) continue;
        bounce(p.position, p.radius + 30, 0, '');
      }
    }
    if (this.system.station) bounce(this.system.station.position, 340, 22, 'Collision avec la station');
    if (this.system.anomaly) {
      const a = this.system.anomaly;
      bounce(
        a.position,
        a.radius * 0.85,
        a.hitDamage ?? 30,
        a.creature ? `La ${a.type.label.toLowerCase()} vous frappe — tenez la distance` : 'La masse vous rejette'
      );
    }

    if (this.system.asteroids) {
      for (const a of this.system.asteroids.colliders) {
        if (Math.abs(a.position.x - pos.x) > 1600) continue;
        if (Math.abs(a.position.z - pos.z) > 1600) continue;
        if (Math.abs(a.position.y - pos.y) > 1600) continue;
        bounce(a.position, a.radius + 18, 10, 'Astéroïde heurté — trajectoire déviée');
      }
    }

    if (this.shield <= 0) this._die('Coque détruite');
  }

  _updateSurface(dt) {
    const planet = this.landedPlanet;
    const input = this.input;
    this._updateWorld(dt);
    this.foot.update(dt, input, { uiOpen: this.uiOpen, sensitivity: this.options.sensitivity });
    this._altitude = 0;

    const eye = this.foot.eye();
    this.rig.updateFoot(dt, eye, this.foot.yaw, this.foot.pitch, (x, z) => planet.groundHeightAt(x, z));
    // Day / night: the sun moves across the local sky.
    const sun = planet.localSun || new THREE.Vector3(0.4, 0.8, 0.3);
    const day = planet.daylight ?? 1;
    this.lights.update(this.foot.position, sun);
    this.lights.smoothToPlanet(dt);
    this.lights.sun.intensity = planet.def.sky.sunIntensity * (0.06 + 0.94 * day);
    this.lights.ambient.intensity = planet.def.sky.ambientIntensity * (0.46 + 0.54 * (0.35 + 0.65 * day));
    const starColor = new THREE.Color(this.system?.data?.star?.color ?? 0xffffff);
    this.lights.sun.color.copy(starColor).lerp(new THREE.Color(0xff9a5a), (planet.sunsetK ?? 0) * 0.7);
    if (this.system?.starfield) this.system.starfield.setOpacity(clamp(1 - day, 0.02, 1));
    if (planet.skyDome) planet.skyDome.material.uniforms.uNight.value = 1 - day;
    if (this.scene.fog) {
      // Horizon colour, warmed at dusk, dark at night.
      const fogCol = new THREE.Color(planet.def.sky.horizon)
        .lerp(new THREE.Color(0xff7a3c), (planet.sunsetK ?? 0) * 0.6);
      this.scene.fog.color.copy(fogCol).multiplyScalar(Math.max(day, 0.12));
    }
    this.renderer.post?.setTint(planet.def.sky.horizon, 0.18 * (0.3 + 0.7 * day));

    // The star system is frozen while the pilot walks, so the landed world must
    // update itself: terrain LOD, water, plants, weather and sky. Without this
    // call the ground carried no trees at all.
    planet.update(dt, this.camera.position);

    // Hazard drain.
    const hazard = planet.def.hazard;
    if (hazard.drain > 0) {
      this.shield = Math.max(0, this.shield - hazard.drain * dt);
      this.hud.setDamage((1 - this.shield / 100) * 0.35 * (hazard.drain / 3));
      const frost = planet.def.id === 'cryo' ? (1 - this.shield / 100) * 0.8 : 0;
      this.hud.setFrost(frost);
      if (this.shield <= 0) {
        this._die('Environnement hostile');
        return;
      }
    } else {
      this.hud.setDamage(0);
      this.hud.setFrost(0);
    }

    // Hostile walkers: they bite, the rifle answers.
    if (this.critters) {
      const bite = this.critters.update(dt, this.foot.position);
      if (bite > 0) {
        this.shield = Math.max(0, this.shield - bite);
        this.rig.shake(0.3);
        this.hud.showInvalid('Cr\u00e9ature au contact \u2014 clic gauche pour tirer');
        this.hud.setStats({ integrity: this.shield });
        if (this.shield <= 0) {
          this._die('D\u00e9chiquet\u00e9 par une cr\u00e9ature');
          return;
        }
      }
      if (input.mouse.leftClick && (this.inventory.items.survivalRifle || 0) > 0) {
        if (this.critters.shoot(this.foot.position)) this.hud.notify('Cr\u00e9ature abattue', 'disc');
      }
    }

    // Compass back to the ship.
    const dx = this.ship.position.x - this.foot.position.x;
    const dz = this.ship.position.z - this.foot.position.z;
    const distance = Math.hypot(dx, dz);
    const worldAngle = Math.atan2(dx, dz);
    const rel = worldAngle - (this.foot.yaw + Math.PI);
    this.hud.setCompass(distance > 40, rel, distance);
    this.hud.setTarget(null, 0, false);

    // Prompts.
    let prompt = null;
    if (distance < GAME.planet.reboardDistance) {
      const unarmed = planet.params.type === 'anomaly'
        && ((this.inventory.items.survivalRifle || 0) < 1 || (this.inventory.items.shipBlaster || 0) < 1);
      prompt = unarmed ? 'Décollage verrouillé — fabriquez les deux armes' : 'Embarquer et décoller';
    } else if (this.scanner.pickHarvestable(this.harvestNodes, this.camera, 40)) {
      prompt = 'Récolter';
    }
    this.hud.setPrompt(prompt, 'E');

    this.hud.setStats({ speed: this.foot.speed, altitude: 0, integrity: this.shield });

    if (input.wasPressed('KeyE') && !this.uiOpen) {
      if (distance < GAME.planet.reboardDistance) this.reboard();
      else this.harvest();
    }
    if (input.wasPressed('KeyF') && !this.uiOpen) this.scan();
  }

  _updateWarp(dt) {
    this.warp?.update(dt);
    this._updateWorld(dt);
    if (!this.warp?.active && this.state.current === STATE.WARP) {
      this.state.set(STATE.SPACE);
      this.input.requestPointerLock();
    }
  }

  _updateWorld(dt) {
    if (!this.system) return;
    this.system.update(dt, this.camera.position, this.ship?.position);
    const planet = this.landedPlanet;
    if (planet && this.scene.fog && (this.mode === 'surface')) {
      this.scene.fog.density = planet.surfaceFogDensity();
    }
    // In space the light must come from the star, so every world shows a real
    // terminator. On the ground the sun simply stays above the player.
    if (this.mode === 'space' && this.system.planets.length) {
      const anchor = this.targetPlanet || this.system.planets[0];
      this.lights.update(this.camera.position, anchor.position.clone().negate().normalize());
    } else {
      this.lights.update(this.camera.position);
    }
    // Star field: it follows the camera (no parallax, it sits at infinity) and
    // fades with the atmosphere and the daylight.
    if (this.system.starfield) {
      this.system.starfield.points.position.copy(this.camera.position);
      if (this.system.planets.length) {
        const anchor = this.targetPlanet || this.system.planets[0];
        const aS = anchor.atmosphereFactor(this.camera.position);
        const dayK = anchor.daylight ?? 1;
        this.system.starfield.setOpacity(clamp(1 - aS * dayK, 0.03, 1));
      }
    }
  }
}
