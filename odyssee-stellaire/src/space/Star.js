import * as THREE from 'three';

// The local sun: a granulated, slowly turning core, a hot rim, a wide corona and
// a glare sprite. Its radius beats every planet in the system.
export class Star {
  constructor(starClass, radius = 5200) {
    this.group = new THREE.Group();
    this.radius = radius;
    const color = new THREE.Color(starClass.color);

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 64, 48),
      new THREE.MeshBasicMaterial({ map: makeStarTexture(color), fog: false })
    );
    this.group.add(core);
    this.core = core;

    // Thin hot rim just above the photosphere.
    const rim = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.035, 48, 32),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: color.clone().lerp(new THREE.Color(0xffffff), 0.35) }, uTime: { value: 0 } },
        vertexShader: `
          varying vec3 vN; varying vec3 vV;
          void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }
        `,
        fragmentShader: `
          uniform vec3 uColor; uniform float uTime; varying vec3 vN; varying vec3 vV;
          void main(){
            float rim = pow(1.0 - abs(dot(vN, vV)), 2.2);
            float flicker = 0.82 + 0.18 * sin(vN.x * 9.0 + uTime * 0.9) * sin(vN.y * 7.0 - uTime * 0.6);
            gl_FragColor = vec4(uColor, rim * 0.85 * flicker);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        depthWrite: false,
        fog: false
      })
    );
    this.group.add(rim);
    this.rim = rim;

    const corona = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.55, 40, 28),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: color }, uTime: { value: 0 } },
        vertexShader: `
          varying vec3 vN; varying vec3 vV;
          void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }
        `,
        fragmentShader: `
          uniform vec3 uColor; uniform float uTime; varying vec3 vN; varying vec3 vV;
          void main(){
            float rim = pow(1.0 - abs(dot(vN, vV)), 3.2);
            float breathe = 0.86 + 0.14 * sin(uTime * 0.5 + vN.y * 4.0);
            gl_FragColor = vec4(uColor, rim * 0.6 * breathe);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
      })
    );
    this.group.add(corona);
    this.corona = corona;

    const glare = makeGlareSprite(color);
    glare.scale.setScalar(radius * 1.7);
    this.group.add(glare);
    this.glare = glare;

    this.light = new THREE.PointLight(color, 4.5, 0, 0);
    this.group.add(this.light);
  }

  update(dt) {
    this._t = (this._t || 0) + dt;
    this.core.rotation.y += dt * 0.006;
    this.corona.rotation.y += dt * 0.02;
    this.rim.rotation.y -= dt * 0.01;
    this.rim.material.uniforms.uTime.value = this._t;
    this.corona.material.uniforms.uTime.value = this._t;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
  }
}

// Granulation: slow rolling cells plus a few dark spots.
const starCache = new Map();
function makeStarTexture(color) {
  const key = color.getHexString();
  if (starCache.has(key)) return starCache.get(key);
  const W = 512;
  const H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  const base = color.clone();
  const hot = color.clone().lerp(new THREE.Color(0xffffff), 0.65);
  const cool = color.clone().multiplyScalar(0.55);
  const tmp = new THREE.Color();
  const seed = parseInt(key, 16) % 997;

  const hash = (x, y) => {
    const h = Math.sin(x * 127.1 + y * 311.7 + seed) * 43758.5453;
    return h - Math.floor(h);
  };
  const vnoise = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi);
    const b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1);
    const d = hash(xi + 1, yi + 1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let n = vnoise(x * 0.09, y * 0.09) * 0.55 + vnoise(x * 0.24, y * 0.24) * 0.3 + vnoise(x * 0.6, y * 0.6) * 0.15;
      const spot = vnoise(x * 0.03 + 40, y * 0.03 + 12);
      const dark = Math.max(0, (spot - 0.72) / 0.28);
      n = n * (1 - dark * 0.75);
      tmp.copy(base).lerp(hot, Math.min(1, n * 1.25));
      tmp.lerp(cool, Math.max(0, 0.55 - n) * 1.4);
      const i = (y * W + x) * 4;
      img.data[i] = Math.min(255, tmp.r * 255);
      img.data[i + 1] = Math.min(255, tmp.g * 255);
      img.data[i + 2] = Math.min(255, tmp.b * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  starCache.set(key, tex);
  return tex;
}

let glareTexture = null;
function makeGlareSprite(color) {
  if (!glareTexture) {
    const size = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.12, 'rgba(255,250,235,0.85)');
    g.addColorStop(0.35, 'rgba(255,220,180,0.18)');
    g.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    glareTexture = new THREE.CanvasTexture(cv);
    glareTexture.colorSpace = THREE.SRGBColorSpace;
  }
  const mat = new THREE.SpriteMaterial({
    map: glareTexture,
    color,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    fog: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = -5;
  return sprite;
}
