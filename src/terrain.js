import * as THREE from 'three';

export const WORLD_SIZE = 440;
export const WORLD_HALF = WORLD_SIZE / 2;
export const WATER_LEVEL = -1.2;

// Road loop parameters (scenic winding loop around the central valley)
export function getRoadDistance(x, z) {
  const angle = Math.atan2(z, x);
  const targetRadius = 62 + Math.sin(angle * 2.0 + 0.4) * 14 + Math.cos(angle * 3.0) * 8;
  const dist = Math.hypot(x, z);
  const loopDist = Math.abs(dist - targetRadius);

  // Spur road connecting spawn cabin/helipad plaza (0,0) to the north road
  const spurDist = z < 4 && z > -64 ? Math.abs(x) : 999;
  return Math.min(loopDist, spurDist);
}

export function isOnLake(x, z) {
  const lx = x + 68;
  const lz = z - 56;
  const r = Math.hypot(lx * 0.9, lz * 1.12);
  return r < 38;
}

/**
 * Deterministic smooth open-world height function (in meters).
 */
export function getTerrainHeight(x, z) {
  const d = Math.hypot(x, z);

  // Gentle rolling meadow hills
  let h =
    Math.sin(x * 0.022) * Math.cos(z * 0.020) * 5.2 +
    Math.sin(x * 0.055 + 1.3) * Math.sin(z * 0.048 - 0.7) * 2.1 +
    Math.cos((x + z) * 0.032) * 1.4;

  // Scenic mountain rim around the perimeter of the medium open world
  const rimT = THREE.MathUtils.clamp((d - 115) / 85, 0, 1);
  const rimSmooth = rimT * rimT * (3 - 2 * rimT);
  const peakNoise =
    1.0 +
    0.38 * Math.sin(Math.atan2(z, x) * 5.0 + 0.8) +
    0.25 * Math.cos(Math.atan2(z, x) * 9.0 - 0.4);
  h += rimSmooth * 38.0 * peakNoise;

  // Ridge lookout plateau (north-east) for the watchtower
  const towerDist = Math.hypot(x - 42, z + 38);
  if (towerDist < 22) {
    const t = THREE.MathUtils.clamp(1 - towerDist / 22, 0, 1);
    const s = t * t * (3 - 2 * t);
    h = THREE.MathUtils.lerp(h, 9.2, s);
  }

  // Flat central plaza around (0,0) for ranger cabin, helipad, SUV, and helicopter
  if (d < 34) {
    const t = THREE.MathUtils.clamp(1 - d / 34, 0, 1);
    const s = t * t * (3 - 2 * t);
    h = THREE.MathUtils.lerp(h, 0.0, s);
  }

  // Carve smooth valley lake basin
  const lx = x + 68;
  const lz = z - 56;
  const lr = Math.hypot(lx * 0.9, lz * 1.12);
  if (lr < 46) {
    const t = THREE.MathUtils.clamp(1 - lr / 46, 0, 1);
    const s = t * t * (3 - 2 * t);
    h = THREE.MathUtils.lerp(h, -4.6, s);
  }

  // Softly flatten terrain beneath the dirt road loop so driving feels great
  const rd = getRoadDistance(x, z);
  if (rd < 9.5 && lr > 42) {
    const rt = THREE.MathUtils.clamp(1 - rd / 9.5, 0, 1);
    const rs = rt * rt * (3 - 2 * rt);
    const baseRoadH = Math.max(0.15, h * 0.55);
    h = THREE.MathUtils.lerp(h, baseRoadH, rs * 0.65);
  }

  return h;
}

export function getTerrainNormal(x, z) {
  const e = 0.6;
  const hL = getTerrainHeight(x - e, z);
  const hR = getTerrainHeight(x + e, z);
  const hD = getTerrainHeight(x, z - e);
  const hU = getTerrainHeight(x, z + e);
  return new THREE.Vector3(hL - hR, 2 * e, hD - hU).normalize();
}

function createDetailTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, size, size);

  // Subtle organic grain for grass/dirt/rock readability
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 2.6;
    const shade = 212 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    ctx.fillRect(x, y, r, r);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(34, 34);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTerrainMesh() {
  const segs = 128;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();

  const cGrassA = new THREE.Color(0x558d3b);
  const cGrassB = new THREE.Color(0x6fa142);
  const cDirt = new THREE.Color(0xb88b58);
  const cSand = new THREE.Color(0xcab585);
  const cRock = new THREE.Color(0x7c766d);
  const cSnow = new THREE.Color(0xecf2f7);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const n = getTerrainNormal(x, z);
    const slope = 1.0 - n.y;
    const rd = getRoadDistance(x, z);

    // Base biome color by altitude
    if (y < WATER_LEVEL + 0.9) {
      color.copy(cSand);
    } else if (y < 14) {
      const mix = (Math.sin(x * 0.08) * Math.cos(z * 0.08) + 1) * 0.5;
      color.lerpColors(cGrassA, cGrassB, mix);
    } else if (y < 26) {
      const t = THREE.MathUtils.clamp((y - 14) / 12, 0, 1);
      color.lerpColors(cGrassA, cRock, t);
    } else {
      const t = THREE.MathUtils.clamp((y - 26) / 10, 0, 1);
      color.lerpColors(cRock, cSnow, t);
    }

    // Steep rocky cliffs
    if (slope > 0.24 && y > WATER_LEVEL + 1.0) {
      const st = THREE.MathUtils.clamp((slope - 0.24) / 0.28, 0, 1);
      color.lerp(cRock, st * 0.85);
    }

    // Warm dirt road loop & plaza spur
    if (rd < 5.6 && y > WATER_LEVEL + 0.6) {
      const rt = THREE.MathUtils.clamp(1 - (rd - 3.6) / 2.0, 0, 1);
      color.lerp(cDirt, rt * 0.92);
    }

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: createDetailTexture(),
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export function createWaterMesh() {
  const geo = new THREE.CircleGeometry(43, 32);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x2ca9c9,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.82,
  });
  const water = new THREE.Mesh(geo, mat);
  water.position.set(-68, WATER_LEVEL, 56);
  water.receiveShadow = true;
  return water;
}

export function createSkyDome() {
  const geo = new THREE.SphereGeometry(340, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x2e78c7) },
      horizonColor: { value: new THREE.Color(0xf6d8ae) },
      bottomColor: { value: new THREE.Color(0x7aa4b8) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(h, 0.55))
          : mix(horizonColor, bottomColor, pow(-h, 0.5));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}
