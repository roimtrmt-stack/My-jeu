// Copies the curated asset set from the provided Pack folder into public/packs.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SRC = path.resolve('../Pack');
const OUT = path.resolve('public/packs');

const FLORA = [
  'CommonTree_1', 'CommonTree_2', 'CommonTree_3',
  'TwistedTree_1', 'TwistedTree_2',
  'MapleTree_1', 'MapleTree_2',
  'BirchTree_1', 'BirchTree_2',
  'Pine_1', 'Pine_2',
  'DeadTree_1', 'DeadTree_3',
  'Bush_Common', 'Bush_Common_Flowers', 'Bush_Large', 'Bush_Small_Flowers',
  'Grass_Common_Tall', 'Grass_Wispy_Tall', 'Grass_Large',
  'Fern_1', 'Plant_1', 'Plant_1_Big',
  'Flower_1_Clump', 'Flower_4_Clump', 'Mushroom_Common',
  'Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3',
  'Pebble_Round_1', 'Pebble_Round_2'
];

const ALIEN = [
  'Tree_Light_1', 'Tree_Light_2',
  'Tree_Lava_1', 'Tree_Lava_2',
  'Tree_Blob_1', 'Tree_Blob_2',
  'Tree_Floating_1',
  'Tree_Spikes_1', 'Tree_Spikes_2',
  'Tree_Spiral_1', 'Tree_Swirl_1',
  'Rock_Large_1', 'Rock_Large_2', 'Rock_Large_3',
  'Plant_2', 'Plant_3'
];

const SHIPS = ['Spaceship_RaeTheRedPanda', 'Spaceship_BarbaraTheBee', 'Spaceship_FinnTheFrog', 'Rover_Round'];

fs.mkdirSync(OUT, { recursive: true });

async function copyTexture(from, to, max = 1024) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    await sharp(from).resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 9 }).toFile(to);
  } catch (e) {
    fs.copyFileSync(from, to);
  }
}

async function copyGltf(folder, name, destFolder) {
  const src = path.join(SRC, folder, name + '.gltf');
  const dst = path.join(OUT, destFolder, name + '.gltf');
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  let gltf;
  try { gltf = JSON.parse(fs.readFileSync(src, 'utf8')); } catch { return; }
  for (const buf of gltf.buffers || []) {
    if (buf.uri && !buf.uri.startsWith('data:')) {
      const b = path.join(SRC, folder, buf.uri);
      if (fs.existsSync(b)) fs.copyFileSync(b, path.join(OUT, destFolder, buf.uri));
    }
  }
  for (const img of gltf.images || []) {
    if (img.uri && !img.uri.startsWith('data:')) {
      const b = path.join(SRC, folder, img.uri);
      if (fs.existsSync(b)) await copyTexture(b, path.join(OUT, destFolder, img.uri));
    }
  }
}

const stats = { files: 0 };
for (const n of FLORA) { await copyGltf('glTF', n, 'flora'); stats.files++; }
for (const n of ALIEN) { await copyGltf('Environment/GLTF', n, 'alien'); stats.files++; }
for (const n of SHIPS) { await copyGltf('Vehicles/GLTF', n, 'ships'); stats.files++; }

// Skyboxes
fs.mkdirSync(path.join(OUT, 'skyboxes'), { recursive: true });
for (const f of fs.readdirSync(path.join(SRC, 'Skyboxes'))) {
  if (!f.endsWith('.png')) continue;
  await copyTexture(path.join(SRC, 'Skyboxes', f), path.join(OUT, 'skyboxes', f), 2048);
}

// Station + anomaly meshes
fs.mkdirSync(path.join(OUT, 'station'), { recursive: true });
for (const f of ['InternationalSpaceStation.obj', 'InternationalSpaceStation.mtl']) {
  fs.copyFileSync(path.join(SRC, f), path.join(OUT, 'station', f));
}
await copyTexture(path.join(SRC, 'InternationalSpaceStation_BaseColor.png'), path.join(OUT, 'station', 'InternationalSpaceStation_BaseColor.png'), 2048);

fs.mkdirSync(path.join(OUT, 'anomaly'), { recursive: true });
for (const f of ['BlackHole.obj', 'BlackHole.mtl']) {
  fs.copyFileSync(path.join(SRC, f), path.join(OUT, 'anomaly', f));
}
await copyTexture(path.join(SRC, 'BlackHole_BaseColor.png'), path.join(OUT, 'anomaly', 'BlackHole_BaseColor.png'), 1024);

function walk(dir, acc = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p, acc); else acc.push(p);
  }
  return acc;
}
const all = walk(OUT);
let total = 0;
for (const f of all) total += fs.statSync(f).size;
console.log('assets:', all.length, 'size MB:', (total / 1048576).toFixed(1));
