import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  WORLD_HALF,
  WATER_LEVEL,
  getTerrainHeight,
  getTerrainNormal,
  getRoadDistance,
  isOnLake,
  createTerrainMesh,
  createWaterMesh,
  createSkyDome,
} from './terrain.js';
import { InputController } from './input.js';
import { GameAudio } from './audio.js';

// ---------- Renderer & Scene ----------
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xdde8f2, 0.0044);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.25, 450);

// ---------- Lighting & Day/Night Rig ----------
const hemi = new THREE.HemisphereLight(0xaad5ff, 0x5c7542, 0.92);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff1d4, 2.2);
sun.position.set(60, 88, 45);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 220;
const shadowBound = 58;
sun.shadow.camera.left = -shadowBound;
sun.shadow.camera.right = shadowBound;
sun.shadow.camera.top = shadowBound;
sun.shadow.camera.bottom = -shadowBound;
sun.shadow.bias = -0.0008;
scene.add(sun);
scene.add(sun.target);

// ---------- Sky, Stars, Terrain, Water ----------
const skyDome = createSkyDome();
scene.add(skyDome);
scene.add(createTerrainMesh());
const waterMesh = createWaterMesh();
scene.add(waterMesh);

// Starfield (fades in smoothly at night!)
const starCount = 420;
const starPositions = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.random() * Math.PI * 0.44;
  const r = 290;
  starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
  starPositions[i * 3 + 1] = Math.cos(phi) * r;
  starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, transparent: true, opacity: 0.0 });
const stars = new THREE.Points(starGeo, starMat);
scene.add(stars);

// Drifting low-poly clouds
const cloudGroup = new THREE.Group();
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1.0, flatShading: true });
for (let i = 0; i < 18; i++) {
  const cluster = new THREE.Group();
  const puffs = 3 + Math.floor(Math.random() * 3);
  for (let p = 0; p < puffs; p++) {
    const geo = new THREE.IcosahedronGeometry(3.2 + Math.random() * 3.0, 1);
    const m = new THREE.Mesh(geo, cloudMat);
    m.position.set((p - 1.5) * 3.4, Math.random() * 1.6, (Math.random() - 0.5) * 2.8);
    m.scale.set(1.4, 0.62, 1.0);
    cluster.add(m);
  }
  cluster.position.set(
    (Math.random() - 0.5) * 340,
    56 + Math.random() * 24,
    (Math.random() - 0.5) * 340
  );
  cloudGroup.add(cluster);
}
scene.add(cloudGroup);

// ---------- HUD Refs ----------
const loadingScreen = document.getElementById('loading-screen');
const progressFill = document.getElementById('progress-fill');
const loadingText = document.getElementById('loading-text');
const playBtn = document.getElementById('play-btn');
const hudEl = document.getElementById('hud');
const modeLabel = document.getElementById('mode-label');
const coordsLabel = document.getElementById('coords-label');
const fpsPill = document.getElementById('fps-pill');
const trophyPill = document.getElementById('trophy-pill');
const speedPill = document.getElementById('speed-pill');
const altPill = document.getElementById('alt-pill');
const interactPrompt = document.getElementById('interact-prompt');
const interactText = document.getElementById('interact-text');
const crosshair = document.getElementById('crosshair');
const toastEl = document.getElementById('toast');
const btnVehicle = document.getElementById('btn-vehicle');
const btnShoot = document.getElementById('btn-shoot');
const btnDown = document.getElementById('btn-down');
const btnUp = document.getElementById('btn-up');
const btnDayNight = document.getElementById('btn-daynight');
const btnMute = document.getElementById('btn-mute');
const minimapCanvas = document.getElementById('minimap');
const mCtx = minimapCanvas.getContext('2d');

const input = new InputController(canvas);
const audio = new GameAudio();

// ---------- Game State ----------
const state = {
  started: false,
  mode: 'foot', // 'foot' | 'car' | 'heli'
  nearVehicle: null,
  isNight: false,
  nightBlend: 0, // 0 = day, 1 = night
  trophies: 0,
  stepTimer: 0,
  callTimer: 6,
  player: {
    obj: null,
    parts: {},
    pos: new THREE.Vector3(0, 0, 12),
    velY: 0,
    yaw: Math.PI,
    grounded: true,
    walkPhase: 0,
    speed: 0,
  },
  car: {
    obj: null,
    wheels: { fl: null, fr: null, rl: null, rr: null },
    headlight: null,
    pos: new THREE.Vector3(-9.5, 0, 3.5),
    yaw: 0.45,
    speed: 0,
    steer: 0,
    wheelSpin: 0,
  },
  heli: {
    obj: null,
    mainRotor: null,
    tailRotor: null,
    pos: new THREE.Vector3(14.5, 0.45, -1.5),
    vel: new THREE.Vector3(),
    yaw: -0.6,
    pitch: 0,
    roll: 0,
    rotorSpeed: 0,
    speed: 0,
    grounded: true,
  },
  animals: [],
  templates: {},
  landmarks: [
    { name: 'Хижина', x: -2, z: -13, color: '#e06c44' },
    { name: 'Башня', x: 42, z: -38, color: '#f2c14e' },
    { name: 'Площадка', x: 14.5, z: -1.5, color: '#9aa4b2' },
  ],
};

// Day / Night Colors
const DAY_SKY_TOP = new THREE.Color(0x2e78c7);
const DAY_SKY_HOR = new THREE.Color(0xf6d8ae);
const DAY_FOG = new THREE.Color(0xdde8f2);
const DAY_SUN = new THREE.Color(0xfff1d4);
const DAY_HEMI_SKY = new THREE.Color(0xaad5ff);
const DAY_HEMI_GND = new THREE.Color(0x5c7542);

const NIGHT_SKY_TOP = new THREE.Color(0x060b1c);
const NIGHT_SKY_HOR = new THREE.Color(0x16243d);
const NIGHT_FOG = new THREE.Color(0x0e1829);
const NIGHT_SUN = new THREE.Color(0x88b4ff);
const NIGHT_HEMI_SKY = new THREE.Color(0x26395c);
const NIGHT_HEMI_GND = new THREE.Color(0x121b14);

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2200);
}

function toggleDayNight() {
  state.isNight = !state.isNight;
  btnDayNight.textContent = state.isNight ? '🌙' : '☀️';
  showToast(state.isNight ? '🌙 Ночь — включены фары!' : '☀️ День — светлая долина');
}

function toggleMute() {
  audio.unlock();
  const muted = audio.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
}

btnDayNight.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  toggleDayNight();
});
btnMute.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleMute();
});

// Deterministic PRNG
let seed = 421337;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

function scatterInstancedProp(templateScene, transforms, castShadow = true) {
  templateScene.updateMatrixWorld(true);
  const subMeshes = [];
  templateScene.traverse((child) => {
    if (child.isMesh) subMeshes.push(child);
  });

  const dummy = new THREE.Matrix4();
  const localMat = new THREE.Matrix4();

  for (const src of subMeshes) {
    const geo = src.geometry.clone();
    const mat = src.material;
    const inst = new THREE.InstancedMesh(geo, mat, transforms.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    localMat.copy(src.matrixWorld);

    for (let i = 0; i < transforms.length; i++) {
      dummy.multiplyMatrices(transforms[i], localMat);
      inst.setMatrixAt(i, dummy);
    }
    inst.instanceMatrix.needsUpdate = true;
    scene.add(inst);
  }
}

function generatePropTransforms(count, minRadius, maxRadius, scaleMin, scaleMax, avoidRoad = true) {
  const list = [];
  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  let attempts = 0;
  while (list.length < count && attempts < count * 12) {
    attempts++;
    const ang = rand() * Math.PI * 2;
    const r = minRadius + Math.sqrt(rand()) * (maxRadius - minRadius);
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;

    if (isOnLake(x, z)) continue;
    if (Math.hypot(x - 42, z + 38) < 12) continue;
    if (avoidRoad && getRoadDistance(x, z) < 7.8) continue;

    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.8 || y > 32) continue;

    const s = scaleMin + rand() * (scaleMax - scaleMin);
    pos.set(x, y - 0.15, z);
    quat.setFromAxisAngle(up, rand() * Math.PI * 2);
    scl.set(s, s * (0.92 + rand() * 0.2), s);
    mat.compose(pos, quat, scl);
    list.push(mat.clone());
  }
  return list;
}

function enableShadows(obj) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
}

// ---------- Wildlife Spawner ----------
function randomAnimalSpot() {
  for (let i = 0; i < 60; i++) {
    const ang = Math.random() * Math.PI * 2;
    const r = 24 + Math.random() * 105;
    const x = Math.cos(ang) * r;
    const z = Math.sin(ang) * r;
    if (isOnLake(x, z)) continue;
    const y = getTerrainHeight(x, z);
    if (y > WATER_LEVEL + 0.8 && y < 22) return new THREE.Vector3(x, y, z);
  }
  return new THREE.Vector3(28, getTerrainHeight(28, 28), 28);
}

function spawnAnimal(type) {
  const obj = skeletonClone(state.templates[type]);
  enableShadows(obj);
  const pos = randomAnimalSpot();
  obj.position.copy(pos);
  const legs = [];
  obj.traverse((c) => {
    if (c.name.startsWith('Leg_')) legs.push(c);
  });
  scene.add(obj);

  const animal = {
    type,
    obj,
    legs,
    pos,
    yaw: Math.random() * Math.PI * 2,
    speed: type === 'deer' ? 2.6 : 1.9,
    wanderTimer: 2 + Math.random() * 5,
    phase: Math.random() * 10,
    hp: type === 'deer' ? 1 : 2,
    fleeTimer: 0,
  };
  state.animals.push(animal);
  return animal;
}

// ---------- Asset Loading ----------
const loader = new GLTFLoader();
const modelNames = [
  'pine_tree',
  'broadleaf_tree',
  'rock_boulder',
  'wooden_cabin',
  'watchtower',
  'helipad',
  'character',
  'car_suv',
  'helicopter',
  'deer',
  'boar',
];

async function loadAllAssets() {
  const models = {};
  let loaded = 0;
  for (const name of modelNames) {
    loadingText.textContent = `Загрузка: ${name}.glb (${loaded + 1}/${modelNames.length})`;
    const gltf = await loader.loadAsync(`./models/${name}.glb`);
    models[name] = gltf.scene;
    loaded++;
    progressFill.style.width = `${Math.round((loaded / modelNames.length) * 100)}%`;
  }

  state.templates.deer = models.deer;
  state.templates.boar = models.boar;

  // Landmarks
  const cabin = models.wooden_cabin;
  enableShadows(cabin);
  cabin.position.set(-2, getTerrainHeight(-2, -13), -13);
  cabin.rotation.y = 0.22;
  scene.add(cabin);

  const tower = models.watchtower;
  enableShadows(tower);
  tower.position.set(42, getTerrainHeight(42, -38), -38);
  tower.rotation.y = -0.75;
  scene.add(tower);

  const pad = models.helipad;
  enableShadows(pad);
  pad.position.set(14.5, getTerrainHeight(14.5, -1.5), -1.5);
  scene.add(pad);

  // InstancedMesh Forests & Rocks
  scatterInstancedProp(models.pine_tree, generatePropTransforms(155, 26, 178, 0.95, 1.65, true), true);
  scatterInstancedProp(models.broadleaf_tree, generatePropTransforms(85, 24, 130, 0.9, 1.45, true), true);
  scatterInstancedProp(models.rock_boulder, generatePropTransforms(65, 22, 170, 0.7, 2.0, true), false);

  // Playable Military Explorer Character
  const playerObj = models.character;
  enableShadows(playerObj);
  state.player.obj = playerObj;
  state.player.pos.set(0, getTerrainHeight(0, 12), 12);
  playerObj.position.copy(state.player.pos);
  playerObj.traverse((c) => {
    if (['Head', 'Torso', 'Arm_L', 'Arm_R', 'Leg_L', 'Leg_R'].includes(c.name)) {
      state.player.parts[c.name] = c;
    }
  });
  scene.add(playerObj);

  // Tactical 4x4 SUV + Night Headlight SpotLight
  const carObj = models.car_suv;
  enableShadows(carObj);
  state.car.obj = carObj;
  state.car.pos.set(-9.5, getTerrainHeight(-9.5, 3.5), 3.5);
  carObj.position.copy(state.car.pos);
  carObj.rotation.y = state.car.yaw;
  carObj.traverse((c) => {
    if (c.name === 'Wheel_FL') state.car.wheels.fl = c;
    if (c.name === 'Wheel_FR') state.car.wheels.fr = c;
    if (c.name === 'Wheel_RL') state.car.wheels.rl = c;
    if (c.name === 'Wheel_RR') state.car.wheels.rr = c;
  });
  const hl = new THREE.SpotLight(0xfff1cc, 0, 52, Math.PI * 0.24, 0.45, 1.2);
  hl.position.set(0, 1.3, 2.1);
  hl.target.position.set(0, 0.4, 18);
  carObj.add(hl);
  carObj.add(hl.target);
  state.car.headlight = hl;
  scene.add(carObj);

  // Tactical Utility Helicopter
  const heliObj = models.helicopter;
  enableShadows(heliObj);
  state.heli.obj = heliObj;
  state.heli.pos.set(14.5, getTerrainHeight(14.5, -1.5) + 0.45, -1.5);
  heliObj.position.copy(state.heli.pos);
  heliObj.rotation.y = state.heli.yaw;
  heliObj.traverse((c) => {
    if (c.name === 'MainRotor') state.heli.mainRotor = c;
    if (c.name === 'TailRotor') state.heli.tailRotor = c;
  });
  scene.add(heliObj);

  // Spawn huntable wildlife
  for (let i = 0; i < 10; i++) spawnAnimal('deer');
  for (let i = 0; i < 8; i++) spawnAnimal('boar');

  loadingText.textContent = 'Мир готов!';
  playBtn.classList.remove('hidden');
}

playBtn.addEventListener('click', () => {
  audio.unlock();
  loadingScreen.classList.add('hidden');
  hudEl.classList.remove('hidden');
  state.started = true;
  showToast('Охотьтесь (🎯 / F) · Садитесь в джип или вертолёт (E)');
});

// ---------- Hunting / Shooting ----------
const raycaster = new THREE.Raycaster();
function performShoot() {
  if (state.mode !== 'foot') return;
  audio.unlock();
  audio.playGunshot();

  // Cast ray straight from center crosshair
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  let bestAnimal = null;
  let bestDist = 110;

  for (const a of state.animals) {
    const center = new THREE.Vector3(a.pos.x, a.pos.y + (a.type === 'deer' ? 1.15 : 0.65), a.pos.z);
    const toAnimal = center.clone().sub(camera.position);
    const dist = toAnimal.length();
    if (dist > bestDist) continue;
    const proj = toAnimal.dot(raycaster.ray.direction);
    if (proj < 0) continue;
    const perp = center.distanceTo(camera.position.clone().addScaledVector(raycaster.ray.direction, proj));
    const hitRadius = a.type === 'deer' ? 1.45 : 1.15;
    if (perp < hitRadius) {
      bestDist = dist;
      bestAnimal = a;
    }
  }

  // Scare nearby animals on gunshot
  for (const a of state.animals) {
    if (a.pos.distanceTo(state.player.pos) < 42) {
      a.fleeTimer = 5.5;
      a.yaw = Math.atan2(a.pos.x - state.player.pos.x, a.pos.z - state.player.pos.z);
    }
  }

  if (bestAnimal) {
    audio.playHitConfirm();
    crosshair.classList.add('hit');
    setTimeout(() => crosshair.classList.remove('hit'), 160);
    bestAnimal.hp -= 1;
    if (bestAnimal.hp <= 0) {
      state.trophies += 1;
      trophyPill.textContent = `🎯 ${state.trophies}`;
      showToast(bestAnimal.type === 'deer' ? '🏆 Добыт олень! +1' : '🏆 Добыт кабан! +1');
      // Respawn cleanly far away
      const newPos = randomAnimalSpot();
      bestAnimal.pos.copy(newPos);
      bestAnimal.obj.position.copy(newPos);
      bestAnimal.hp = bestAnimal.type === 'deer' ? 1 : 2;
      bestAnimal.fleeTimer = 0;
    } else {
      showToast('Попадание! Добейте кабана!');
    }
  }
}

// ---------- Vehicle Enter / Exit ----------
function handleVehicleInteract() {
  if (!input.consumeInteract()) return;
  audio.unlock();

  if (state.mode === 'foot') {
    if (state.nearVehicle === 'car') {
      state.mode = 'car';
      state.player.obj.visible = false;
      input.camYaw = state.car.yaw + Math.PI;
      audio.playVehicleToggle(true);
    } else if (state.nearVehicle === 'heli') {
      state.mode = 'heli';
      state.player.obj.visible = false;
      input.camYaw = state.heli.yaw + Math.PI;
      audio.playVehicleToggle(true);
    }
  } else if (state.mode === 'car') {
    state.mode = 'foot';
    const side = new THREE.Vector3(Math.cos(state.car.yaw), 0, -Math.sin(state.car.yaw));
    state.player.pos.copy(state.car.pos).addScaledVector(side, -2.5);
    state.player.pos.y = getTerrainHeight(state.player.pos.x, state.player.pos.z);
    state.player.yaw = state.car.yaw;
    state.player.obj.visible = true;
    audio.playVehicleToggle(false);
  } else if (state.mode === 'heli') {
    const groundY = getSupportHeight(state.heli.pos.x, state.heli.pos.z);
    if (state.heli.pos.y - groundY < 4.0) {
      state.mode = 'foot';
      const side = new THREE.Vector3(Math.cos(state.heli.yaw), 0, -Math.sin(state.heli.yaw));
      state.player.pos.copy(state.heli.pos).addScaledVector(side, -3.2);
      state.player.pos.y = getTerrainHeight(state.player.pos.x, state.player.pos.z);
      state.player.yaw = state.heli.yaw;
      state.player.obj.visible = true;
      state.heli.vel.set(0, 0, 0);
      state.heli.pitch = 0;
      state.heli.roll = 0;
      audio.playVehicleToggle(false);
    }
  }
}

function getSupportHeight(x, z) {
  let h = getTerrainHeight(x, z);
  const padDist = Math.hypot(x - 14.5, z + 1.5);
  if (padDist < 5.2) {
    h = Math.max(h, getTerrainHeight(14.5, -1.5) + 0.45);
  }
  return h;
}

// ---------- Physics & Controllers ----------
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _targetQuat = new THREE.Quaternion();
const _yawQuat = new THREE.Quaternion();
const _tiltQuat = new THREE.Quaternion();

function clampWorldBounds(pos) {
  const limit = WORLD_HALF - 32;
  pos.x = THREE.MathUtils.clamp(pos.x, -limit, limit);
  pos.z = THREE.MathUtils.clamp(pos.z, -limit, limit);
}

function updatePlayer(dt) {
  const p = state.player;
  const mv = input.getMove();
  const sprint = input.isSprint();

  _fwd.set(Math.sin(input.camYaw), 0, Math.cos(input.camYaw)).negate();
  _right.crossVectors(_fwd, _up).normalize();
  _move.set(0, 0, 0).addScaledVector(_fwd, mv.y).addScaledVector(_right, mv.x);

  const moving = _move.lengthSq() > 0.001;
  const targetSpeed = moving ? (sprint ? 12.0 : 6.5) : 0;
  p.speed = THREE.MathUtils.lerp(p.speed, targetSpeed, 10 * dt);

  if (moving) {
    _move.normalize();
    p.pos.addScaledVector(_move, p.speed * dt);
    const targetYaw = Math.atan2(_move.x, _move.z);
    let diff = targetYaw - p.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.yaw += diff * Math.min(1, 12 * dt);

    if (p.grounded) {
      state.stepTimer -= dt;
      if (state.stepTimer <= 0) {
        audio.playFootstep(sprint);
        state.stepTimer = sprint ? 0.28 : 0.44;
      }
    }
  }

  clampWorldBounds(p.pos);

  const groundY = Math.max(WATER_LEVEL + 0.1, getTerrainHeight(p.pos.x, p.pos.z));
  if (input.consumeJump() && p.grounded) {
    p.velY = 8.4;
    p.grounded = false;
  }
  p.velY -= 21.0 * dt;
  p.pos.y += p.velY * dt;
  if (p.pos.y <= groundY) {
    p.pos.y = groundY;
    p.velY = 0;
    p.grounded = true;
  }

  p.obj.position.copy(p.pos);
  p.obj.rotation.y = p.yaw;

  const { Arm_L, Arm_R, Leg_L, Leg_R } = p.parts;
  if (moving && p.grounded) {
    p.walkPhase += dt * (sprint ? 13 : 8.5);
    const swing = Math.sin(p.walkPhase) * (sprint ? 0.85 : 0.55);
    if (Leg_L) Leg_L.rotation.x = swing;
    if (Leg_R) Leg_R.rotation.x = -swing;
    if (Arm_L) Arm_L.rotation.x = -swing * 0.85;
    if (Arm_R) Arm_R.rotation.x = swing * 0.85;
  } else {
    for (const part of [Leg_L, Leg_R, Arm_L, Arm_R]) {
      if (part) part.rotation.x = THREE.MathUtils.lerp(part.rotation.x, 0, 10 * dt);
    }
  }
}

function updateCar(dt, active) {
  const c = state.car;
  const mv = active ? input.getMove() : { x: 0, y: 0 };
  const boost = active && input.isSprint();

  const maxFwd = boost ? 34 : 24;
  const maxRev = -10;
  const accel = boost ? 26 : 16;

  if (Math.abs(mv.y) > 0.05) {
    c.speed += mv.y * accel * dt;
  } else {
    c.speed *= Math.pow(0.22, dt);
    if (Math.abs(c.speed) < 0.08) c.speed = 0;
  }
  c.speed = THREE.MathUtils.clamp(c.speed, maxRev, maxFwd);

  const targetSteer = -mv.x * 0.52;
  c.steer = THREE.MathUtils.lerp(c.steer, targetSteer, 8 * dt);

  if (Math.abs(c.speed) > 0.25) {
    const dir = c.speed >= 0 ? 1 : -1;
    const speedFactor = THREE.MathUtils.clamp(Math.abs(c.speed) / 8, 0.35, 1.0);
    c.yaw += c.steer * dir * speedFactor * 2.1 * dt;
  }

  _fwd.set(Math.sin(c.yaw), 0, Math.cos(c.yaw));
  c.pos.addScaledVector(_fwd, c.speed * dt);
  clampWorldBounds(c.pos);

  if (isOnLake(c.pos.x, c.pos.z) && getTerrainHeight(c.pos.x, c.pos.z) < WATER_LEVEL - 0.5) {
    c.speed *= 0.65;
  }
  c.pos.y = Math.max(WATER_LEVEL - 0.2, getTerrainHeight(c.pos.x, c.pos.z));

  const normal = getTerrainNormal(c.pos.x, c.pos.z);
  _yawQuat.setFromAxisAngle(_up, c.yaw);
  _tiltQuat.setFromUnitVectors(_up, normal);
  _targetQuat.multiplyQuaternions(_tiltQuat, _yawQuat);
  c.obj.quaternion.slerp(_targetQuat, Math.min(1, 10 * dt));
  c.obj.position.copy(c.pos);

  c.wheelSpin += (c.speed / 0.49) * dt;
  if (c.wheels.fl) {
    c.wheels.fl.rotation.order = 'YXZ';
    c.wheels.fl.rotation.y = c.steer;
    c.wheels.fl.rotation.x = c.wheelSpin;
  }
  if (c.wheels.fr) {
    c.wheels.fr.rotation.order = 'YXZ';
    c.wheels.fr.rotation.y = c.steer;
    c.wheels.fr.rotation.x = c.wheelSpin;
  }
  if (c.wheels.rl) c.wheels.rl.rotation.x = c.wheelSpin;
  if (c.wheels.rr) c.wheels.rr.rotation.x = c.wheelSpin;

  if (active && !input.dragging && Math.abs(c.speed) > 1.0) {
    const desiredCamYaw = c.yaw + Math.PI;
    let diff = desiredCamYaw - input.camYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    input.camYaw += diff * Math.min(1, 3.2 * dt);
  }
}

function updateHeli(dt, active) {
  const h = state.heli;
  const mv = active ? input.getMove() : { x: 0, y: 0 };
  const boost = active && input.isSprint();
  const goingUp = active && input.isUp();
  const goingDown = active && input.isDown();

  const targetRotor = active ? 22.0 : 0.0;
  h.rotorSpeed = THREE.MathUtils.lerp(h.rotorSpeed, targetRotor, (active ? 2.4 : 1.1) * dt);
  if (h.mainRotor) h.mainRotor.rotation.y += h.rotorSpeed * dt;
  if (h.tailRotor) h.tailRotor.rotation.x += h.rotorSpeed * 1.9 * dt;

  const groundY = Math.max(WATER_LEVEL + 0.35, getSupportHeight(h.pos.x, h.pos.z));
  if (active) {
    let targetVy = 0;
    if (goingUp) targetVy = boost ? 18 : 11;
    else if (goingDown) targetVy = -10;
    h.vel.y = THREE.MathUtils.lerp(h.vel.y, targetVy, 5 * dt);
  } else {
    h.vel.y -= 10 * dt;
  }

  const airborne = h.pos.y > groundY + 0.35;
  if (active && airborne) {
    h.yaw -= mv.x * 1.55 * dt;
    const flySpeed = boost ? 40 : 25;
    _fwd.set(Math.sin(h.yaw), 0, Math.cos(h.yaw));
    const targetVx = _fwd.x * mv.y * flySpeed;
    const targetVz = _fwd.z * mv.y * flySpeed;
    h.vel.x = THREE.MathUtils.lerp(h.vel.x, targetVx, 3.2 * dt);
    h.vel.z = THREE.MathUtils.lerp(h.vel.z, targetVz, 3.2 * dt);

    h.pitch = THREE.MathUtils.lerp(h.pitch, mv.y * 0.24, 5 * dt);
    h.roll = THREE.MathUtils.lerp(h.roll, mv.x * 0.32, 5 * dt);
  } else {
    h.vel.x *= Math.pow(0.08, dt);
    h.vel.z *= Math.pow(0.08, dt);
    h.pitch = THREE.MathUtils.lerp(h.pitch, 0, 5 * dt);
    h.roll = THREE.MathUtils.lerp(h.roll, 0, 5 * dt);
  }

  h.pos.addScaledVector(h.vel, dt);
  clampWorldBounds(h.pos);
  h.pos.y = Math.min(h.pos.y, 110);

  if (h.pos.y <= groundY) {
    h.pos.y = groundY;
    h.vel.y = 0;
    h.grounded = true;
  } else {
    h.grounded = false;
  }

  h.speed = Math.hypot(h.vel.x, h.vel.z);
  h.obj.position.copy(h.pos);
  h.obj.rotation.order = 'YXZ';
  h.obj.rotation.y = h.yaw;
  h.obj.rotation.x = h.pitch;
  h.obj.rotation.z = h.roll;

  if (active && !input.dragging) {
    const desiredCamYaw = h.yaw + Math.PI;
    let diff = desiredCamYaw - input.camYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    input.camYaw += diff * Math.min(1, 3.0 * dt);
  }
}

function updateAnimals(dt) {
  for (const a of state.animals) {
    a.wanderTimer -= dt;
    if (a.fleeTimer > 0) a.fleeTimer -= dt;
    else if (a.wanderTimer <= 0) {
      a.yaw += (Math.random() - 0.5) * 2.2;
      a.wanderTimer = 3 + Math.random() * 5;
    }

    const moveSpeed = a.fleeTimer > 0 ? a.speed * 3.1 : a.speed;
    const nx = a.pos.x + Math.sin(a.yaw) * moveSpeed * dt;
    const nz = a.pos.z + Math.cos(a.yaw) * moveSpeed * dt;
    if (!isOnLake(nx, nz) && Math.hypot(nx, nz) < WORLD_HALF - 42) {
      a.pos.x = nx;
      a.pos.z = nz;
    } else {
      a.yaw += Math.PI * 0.7;
    }
    a.pos.y = getTerrainHeight(a.pos.x, a.pos.z);
    a.obj.position.copy(a.pos);
    a.obj.rotation.y = a.yaw;

    a.phase += dt * moveSpeed * 2.6;
    const swing = Math.sin(a.phase) * 0.45;
    if (a.legs[0]) a.legs[0].rotation.x = swing;
    if (a.legs[1]) a.legs[1].rotation.x = -swing;
    if (a.legs[2]) a.legs[2].rotation.x = -swing;
    if (a.legs[3]) a.legs[3].rotation.x = swing;
  }

  // Occasional subtle ambient wildlife call
  state.callTimer -= dt;
  if (state.callTimer <= 0 && state.animals.length > 0) {
    const a = state.animals[Math.floor(Math.random() * state.animals.length)];
    if (a.pos.distanceTo(state.player.pos) < 85) {
      audio.playAnimalCall(a.type);
    }
    state.callTimer = 9 + Math.random() * 14;
  }
}

function updateDayNight(dt) {
  const target = state.isNight ? 1 : 0;
  state.nightBlend = THREE.MathUtils.lerp(state.nightBlend, target, Math.min(1, 2.2 * dt));
  const t = state.nightBlend;

  skyDome.material.uniforms.topColor.value.copy(DAY_SKY_TOP).lerp(NIGHT_SKY_TOP, t);
  skyDome.material.uniforms.horizonColor.value.copy(DAY_SKY_HOR).lerp(NIGHT_SKY_HOR, t);
  scene.fog.color.copy(DAY_FOG).lerp(NIGHT_FOG, t);
  sun.color.copy(DAY_SUN).lerp(NIGHT_SUN, t);
  sun.intensity = THREE.MathUtils.lerp(2.2, 0.55, t);
  hemi.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, t);
  hemi.groundColor.copy(DAY_HEMI_GND).lerp(NIGHT_HEMI_GND, t);
  hemi.intensity = THREE.MathUtils.lerp(0.92, 0.34, t);
  starMat.opacity = Math.max(0, (t - 0.3) / 0.7) * 0.92;
  if (state.car.headlight) {
    state.car.headlight.intensity = t > 0.25 ? (t - 0.25) * 16 : 0;
  }
}

function updateProximity() {
  if (state.mode === 'foot') {
    const dCar = state.player.pos.distanceTo(state.car.pos);
    const dHeli = state.player.pos.distanceTo(state.heli.pos);
    if (dCar < 5.5 && dCar <= dHeli) {
      state.nearVehicle = 'car';
      interactText.textContent = 'Сесть в джип 4×4';
      interactPrompt.classList.remove('hidden');
      btnVehicle.classList.remove('hidden');
    } else if (dHeli < 7.2) {
      state.nearVehicle = 'heli';
      interactText.textContent = 'Сесть в вертолёт';
      interactPrompt.classList.remove('hidden');
      btnVehicle.classList.remove('hidden');
    } else {
      state.nearVehicle = null;
      interactPrompt.classList.add('hidden');
      btnVehicle.classList.add('hidden');
    }
    btnDown.classList.add('hidden');
    btnShoot.classList.remove('hidden');
    crosshair.classList.remove('hidden');
  } else if (state.mode === 'car') {
    state.nearVehicle = null;
    interactText.textContent = 'Выйти из джипа';
    interactPrompt.classList.remove('hidden');
    btnVehicle.classList.remove('hidden');
    btnDown.classList.add('hidden');
    btnShoot.classList.add('hidden');
    crosshair.classList.add('hidden');
  } else {
    const groundY = getSupportHeight(state.heli.pos.x, state.heli.pos.z);
    const canExit = state.heli.pos.y - groundY < 4.0;
    interactText.textContent = canExit ? 'Выйти из вертолёта' : 'Снизьтесь для выхода';
    interactPrompt.classList.remove('hidden');
    btnVehicle.classList.toggle('hidden', !canExit);
    btnDown.classList.remove('hidden');
    btnShoot.classList.add('hidden');
    crosshair.classList.add('hidden');
  }
}

function updateCamera(dt) {
  let targetPos = state.player.pos;
  let dist = 8.4;
  let heightOffset = 1.75;

  if (state.mode === 'car') {
    targetPos = state.car.pos;
    dist = 11.8;
    heightOffset = 1.9;
  } else if (state.mode === 'heli') {
    targetPos = state.heli.pos;
    dist = 18.0;
    heightOffset = 2.6;
  }

  _camTarget.set(targetPos.x, targetPos.y + heightOffset, targetPos.z);
  const cx = Math.sin(input.camYaw) * Math.cos(input.camPitch) * dist;
  const cy = Math.sin(input.camPitch) * dist;
  const cz = Math.cos(input.camYaw) * Math.cos(input.camPitch) * dist;
  _camDesired.set(_camTarget.x + cx, _camTarget.y + cy, _camTarget.z + cz);

  const camGround = getTerrainHeight(_camDesired.x, _camDesired.z) + 1.1;
  if (_camDesired.y < camGround) _camDesired.y = camGround;

  camera.position.lerp(_camDesired, Math.min(1, 9.5 * dt));
  camera.lookAt(_camTarget);

  sun.position.set(targetPos.x + 55, targetPos.y + 84, targetPos.z + 42);
  sun.target.position.copy(targetPos);
  sun.target.updateMatrixWorld();
}

function drawMinimap() {
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  const r = w / 2;
  const scale = 0.42;

  const activePos =
    state.mode === 'car' ? state.car.pos : state.mode === 'heli' ? state.heli.pos : state.player.pos;
  const activeYaw =
    state.mode === 'car' ? state.car.yaw : state.mode === 'heli' ? state.heli.yaw : state.player.yaw;

  mCtx.clearRect(0, 0, w, h);
  mCtx.save();
  mCtx.beginPath();
  mCtx.arc(r, r, r - 2, 0, Math.PI * 2);
  mCtx.clip();

  mCtx.fillStyle = state.isNight ? '#13201b' : '#233829';
  mCtx.fillRect(0, 0, w, h);

  mCtx.fillStyle = state.isNight ? '#1a5a75' : '#2ca9c9';
  mCtx.beginPath();
  mCtx.arc(r + (-68 - activePos.x) * scale, r + (56 - activePos.z) * scale, 38 * scale, 0, Math.PI * 2);
  mCtx.fill();

  mCtx.strokeStyle = 'rgba(202, 165, 112, 0.75)';
  mCtx.lineWidth = 4;
  mCtx.beginPath();
  mCtx.arc(r - activePos.x * scale, r - activePos.z * scale, 62 * scale, 0, Math.PI * 2);
  mCtx.stroke();

  for (const lm of state.landmarks) {
    mCtx.fillStyle = lm.color;
    mCtx.fillRect(r + (lm.x - activePos.x) * scale - 3, r + (lm.z - activePos.z) * scale - 3, 6, 6);
  }

  const drawDot = (x, z, color, size) => {
    mCtx.fillStyle = color;
    mCtx.beginPath();
    mCtx.arc(r + (x - activePos.x) * scale, r + (z - activePos.z) * scale, size, 0, Math.PI * 2);
    mCtx.fill();
  };

  // Wildlife dots on minimap
  for (const a of state.animals) {
    drawDot(a.pos.x, a.pos.z, a.type === 'deer' ? '#e8b878' : '#b88672', 2.4);
  }

  drawDot(state.car.pos.x, state.car.pos.z, '#ff6a1a', 4.5);
  drawDot(state.heli.pos.x, state.heli.pos.z, '#90b868', 4.5);

  mCtx.translate(r, r);
  mCtx.rotate(Math.atan2(Math.sin(activeYaw), -Math.cos(activeYaw)));
  mCtx.fillStyle = '#ffffff';
  mCtx.beginPath();
  mCtx.moveTo(0, -7);
  mCtx.lineTo(5, 6);
  mCtx.lineTo(-5, 6);
  mCtx.closePath();
  mCtx.fill();
  mCtx.restore();
}

// ---------- Main Loop ----------
const clock = new THREE.Clock();
let fpsFrames = 0;
let fpsAccum = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  for (const cl of cloudGroup.children) {
    cl.position.x += dt * 1.4;
    if (cl.position.x > 190) cl.position.x = -190;
  }
  waterMesh.position.y = WATER_LEVEL + Math.sin(clock.elapsedTime * 1.3) * 0.08;

  updateDayNight(dt);

  if (state.started) {
    if (input.consumeDayNight()) toggleDayNight();
    if (input.consumeMute()) toggleMute();
    if (input.consumeShoot()) performShoot();

    handleVehicleInteract();
    if (state.mode === 'foot') updatePlayer(dt);
    updateCar(dt, state.mode === 'car');
    updateHeli(dt, state.mode === 'heli');
    updateAnimals(dt);
    updateProximity();
    updateCamera(dt);

    const active = state.mode === 'car' ? state.car : state.mode === 'heli' ? state.heli : state.player;
    audio.update({
      dt,
      mode: state.mode,
      speed: active.speed,
      rotorSpeed: state.heli.rotorSpeed,
      isNight: state.isNight,
      grounded: state.mode === 'heli' ? state.heli.grounded : state.player.grounded,
    });

    modeLabel.textContent =
      state.mode === 'car' ? 'ДЖИП 4×4' : state.mode === 'heli' ? 'ВЕРТОЛЁТ' : 'ПЕШКОМ';
    coordsLabel.textContent = `X ${Math.round(active.pos.x)} · Z ${Math.round(active.pos.z)}`;
    speedPill.textContent = `${Math.round(Math.abs(active.speed) * 3.6)} км/ч`;
    const agl = Math.max(0, Math.round(active.pos.y - getTerrainHeight(active.pos.x, active.pos.z)));
    altPill.textContent = `ALT ${agl} м`;
    drawMinimap();
  } else {
    const t = clock.elapsedTime * 0.22;
    camera.position.set(Math.sin(t) * 28, 12.5, Math.cos(t) * 28);
    camera.lookAt(2, 1.8, -2);
  }

  renderer.render(scene, camera);

  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.5) {
    fpsPill.textContent = `${Math.round(fpsFrames / fpsAccum)} FPS`;
    fpsFrames = 0;
    fpsAccum = 0;
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

loadAllAssets().catch((err) => {
  console.error(err);
  loadingText.textContent = `Ошибка загрузки: ${err.message}`;
});
animate();
