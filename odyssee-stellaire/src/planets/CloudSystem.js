import * as THREE from 'three';

// Low cloud deck seen from the ground: large soft billboards drifting overhead.
export class CloudSystem {
  constructor(planet, quality) {
    this.planet = planet;
    this.quality = quality;
    this.group = new THREE.Group();
    this.group.name = 'clouds';
    this.group.visible = false;
    this.sprites = [];
    this.texture = makeCloudTexture();
    this.count = quality.clouds === 'simple' ? 6 : quality.clouds === 'detailed' ? 12 : 18;
    this._build();
  }

  _build() {
    const def = this.planet.def;
    const color = new THREE.Color(def.sky.horizon).lerp(new THREE.Color(0xffffff), 0.55);
    for (let i = 0; i < this.count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.texture,
        color,
        transparent: true,
        opacity: 0.09 + Math.random() * 0.12,
        depthWrite: false,
        fog: true
      });
      const s = new THREE.Sprite(mat);
      const dist = 900 + Math.random() * 2600;
      const a = Math.random() * Math.PI * 2;
      s.position.set(Math.cos(a) * dist, 900 + Math.random() * 900, Math.sin(a) * dist);
      const scale = 800 + Math.random() * 1300;
      s.scale.set(scale, scale * 0.42, 1);
      s.userData.speed = 2 + Math.random() * 6;
      this.group.add(s);
      this.sprites.push(s);
    }
  }

  setVisible(v) {
    this.group.visible = v;
  }

  update(dt, cameraPos) {
    if (!this.group.visible) return;
    for (const s of this.sprites) {
      s.position.x += s.userData.speed * dt;
      if (s.position.x - cameraPos.x > 3600) s.position.x -= 7200;
      if (s.position.x - cameraPos.x < -3600) s.position.x += 7200;
      s.position.z += s.userData.speed * 0.25 * dt;
      if (s.position.z - cameraPos.z > 3600) s.position.z -= 7200;
      if (s.position.z - cameraPos.z < -3600) s.position.z += 7200;
    }
  }

  dispose() {
    for (const s of this.sprites) s.material.dispose();
    this.texture.dispose();
    this.group.clear();
  }
}

let cachedCloudTexture = null;
function makeCloudTexture() {
  if (cachedCloudTexture) return cachedCloudTexture;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 42; i++) {
    const x = size * 0.5 + (Math.random() - 0.5) * size * 0.72;
    const y = size * 0.55 + (Math.random() - 0.5) * size * 0.34;
    const r = size * (0.08 + Math.random() * 0.19);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.34)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCloudTexture = tex;
  return tex;
}
