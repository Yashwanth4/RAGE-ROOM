// Rage Room 3D — three.js rendering + cannon-es ragdoll physics.
// Exposes the same API as the 2D game (js/game.js) so app.js can drive either.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const WEAPONS = [
  { id: 'slap',    icon: '👋', name: 'Slap',    type: 'melee', imp: 5.5, style: 'side',  dmg: 3,   sound: 'slap',   words: ['SLAP!', 'WHAP!', 'SMACK!', 'THWACK!'], color: '#ff4d6d', decal: 'hand', shake: 0.012 },
  { id: 'punch',   icon: '👊', name: 'Punch',   type: 'melee', imp: 8,   style: 'push',  dmg: 4,   sound: 'punch',  words: ['POW!', 'BAM!', 'WHAM!', 'KAPOW!'], color: '#ffd23f', shake: 0.025, hitstop: 70 },
  { id: 'hammer',  icon: '🔨', name: 'Bonk',    type: 'melee', imp: 9,   style: 'down',  dmg: 5,   sound: 'bonk',   words: ['BONK!', 'DOINK!', 'CLONK!'], color: '#7ee8c6', shake: 0.035, hitstop: 100, squish: 1.8 },
  { id: 'chicken', icon: '🐔', name: 'Chicken', type: 'melee', imp: 5,   style: 'side',  dmg: 2.5, sound: 'squeak', words: ['SQUEAK!', 'BWAK!', 'HONK!'], color: '#ffb347', shake: 0.01, feathers: 0xfff3d6 },
  { id: 'teddy',   icon: '🧸', name: 'Teddy',   type: 'melee', imp: 4.5, style: 'side',  dmg: 2,   sound: 'thud',   words: ['FLUMP!', 'FWOMP!', 'BOOF!'], color: '#c98b5a', shake: 0.008, feathers: 0xffffff },
  { id: 'tomato',  icon: '🍅', name: 'Tomato',  type: 'throw', imp: 2.5, dmg: 3,   sound: 'splat',  words: ['SPLAT!', 'SPLORT!', 'SQUELCH!'], color: '#ff6a3d', decal: 'tomato', shake: 0.01 },
  { id: 'pie',     icon: '🥧', name: 'Pie',     type: 'throw', imp: 3,   dmg: 4,   sound: 'splat',  words: ['SPLOOSH!', "PIE'D!", 'CREAMED!'], color: '#fff3e0', decal: 'cream', shake: 0.015 },
  { id: 'egg',     icon: '🥚', name: 'Egg',     type: 'throw', imp: 2,   dmg: 2.5, sound: 'splat',  words: ['CRACK!', 'EGGED!', 'YOLK!'], color: '#ffc928', decal: 'yolk', shake: 0.008 },
  { id: 'grab',    icon: '✋', name: 'Fling',   type: 'grab' },
];
const TAUNTS = ['Is that all?', 'Meh.', 'Yawn…', 'You missed a spot', 'Too slow!', '😏', 'Try harder', 'Was that a slap?', 'Tickles!', "I'm still here"];
const OUCH = ['OW!', 'Hey!', 'Okay, okay!', 'Not the face!', 'I deserved that', 'Sorry!!', 'Mercy!', 'Ouch…'];

const G_WORLD = 1, G_DUMMY = 2, G_PROJ = 4, G_FRONT = 8;
const SKIN = 0xf2c49b, SHIRT = 0xe63946, PANTS = 0x2b4c7e;

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let canvas, renderer, scene, camera, camBase = new THREE.Vector3(), camLook = new THREE.Vector3(0, 1.28, 0);
let world, parts = {}, partList = [], meshes = {}, restPose = {}, totalMass = 0, mouseBody = null, grabC = null, grabPlane = null;
let head = {}, faceImg = null, skinCol = '#f2c49b', hairCol = '#4a2c1a', targetName = '';
let hands = {}, handModels = {}, swing = null, nextHand = 1;
let projectiles = [], toRemove = [], splats = [], particles = [], spritePool = [];
let springOn = true, koTimer = 0, slowmo = 0, hitStop = 0, shake = 0, flashEl, fxLayer, bubbleEl;
let running = false, raf = 0, lastT = 0, acc = 0, idleTaunt = 0, bubble = null, lastHitAt = 0, bruise = 0, dizzy = 0, faceDirty = true, faceTimer = 0, expression = 'smug';
let weapon = WEAPONS[0];
let rage = 70, rageStart = 70, depleted = false, milestones = {};
let stats = {};
let pointer = null, screamDir = 1;
const hooks = {};
const raycaster = new THREE.Raycaster();
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
let springMesh, springBase, texCache = {};

// ====================================================================== init
function init(cnv, h) {
  canvas = cnv; Object.assign(hooks, h);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1418);
  scene.fog = new THREE.Fog(0x1a1418, 6, 14);
  camera = new THREE.PerspectiveCamera(50, 1, 0.03, 40);
  scene.add(camera);

  buildRoom();
  buildPhysics();
  buildDummy();
  buildHands();
  buildSpring();

  const arena = canvas.parentElement;
  fxLayer = document.createElement('div'); fxLayer.className = 'fx-layer'; arena.appendChild(fxLayer);
  flashEl = document.createElement('div'); flashEl.className = 'fx-flash'; arena.appendChild(flashEl);
  bubbleEl = document.createElement('div'); bubbleEl.className = 'bubble3d'; arena.appendChild(bubbleEl);

  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('resize', resize);
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const mobile = Math.min(w, h) < 700;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.setSize(w, h, false);
  const aspect = w / h;
  camera.aspect = aspect;
  // portrait screens: widen the view and step back so the whole dummy fits
  camera.fov = aspect < 1 ? 58 : 45;
  const dist = aspect < 1 ? 1.25 + 0.55 / Math.max(aspect, 0.45) : 1.6;
  camBase.set(0, 1.52, dist);
  camLook.set(0, aspect < 1 ? 1.22 : 1.3, 0);
  // keep first-person hands clear of the weapon bar
  const hx = aspect < 1 ? 0.12 : 0.21, hy = aspect < 1 ? -0.17 : -0.13;
  hands.restL.set(-hx, hy, -0.5); hands.restR.set(hx, hy, -0.5);
  camera.position.copy(camBase); camera.lookAt(camLook);
  camera.updateProjectionMatrix();
}

// ====================================================================== textures
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function brickTex(dark) {
  return canvasTex(dark ? 1024 : 2048, 1024, (g, W, H) => {
    g.fillStyle = dark ? '#1c1418' : '#2a1d22'; g.fillRect(0, 0, W, H);
    const bh = 64, bw = 150;
    for (let row = 0, y = 0; y < H; row++, y += bh) {
      for (let x = (row % 2) * -bw / 2; x < W; x += bw) {
        const l = (dark ? 14 : 22) + Math.random() * 9;
        g.fillStyle = `hsl(${352 + Math.random() * 14}, 32%, ${l}%)`;
        g.beginPath(); g.roundRect(x + 4, y + 4, bw - 8, bh - 8, 5); g.fill();
        g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(x + 6, y + 6, bw - 12, 6);
      }
    }
    if (!dark) {
      g.save(); g.globalAlpha = 0.16; g.fillStyle = '#ffd23f'; g.font = '110px Bangers, Impact'; g.translate(300, 330); g.rotate(-0.12); g.fillText('LET IT OUT', 0, 0); g.restore();
      g.save(); g.globalAlpha = 0.13; g.fillStyle = '#7ee8c6'; g.font = '90px Bangers, Impact'; g.translate(1380, 560); g.rotate(0.1); g.fillText('BREATHE', 0, 0); g.restore();
    }
  }, dark ? [3, 1] : [1, 1]);
}
function floorTex() {
  return canvasTex(512, 512, (g, W, H) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `hsl(22, 28%, ${20 + Math.random() * 7}%)`; g.fillRect(0, i * 64, W, 64);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, i * 64, W, 3);
      for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * W, i * 64 + Math.random() * 60, Math.random() * 120, 2); }
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect((i * 173) % W, i * 64, 3, 64);
    }
  }, [4, 4]);
}
function blobPath(g, x, y, r, seed) {
  g.beginPath();
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI * 2, rr = r * (0.72 + 0.38 * Math.abs(Math.sin(seed * 3.7 + i * 1.9)));
    i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}
function drawSplat(g, cx, cy, R, kind, seed) {
  const col = kind === 'cream' ? '#fffaf0' : kind === 'yolk' ? 'rgba(255,255,240,.9)' : '#f0522d';
  g.fillStyle = col; blobPath(g, cx, cy, R, seed); g.fill();
  for (let i = 0; i < 7; i++) { const a = seed + i * 0.9, d = R * (1.1 + 0.5 * Math.abs(Math.sin(seed + i))); g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * (0.1 + 0.12 * Math.abs(Math.cos(seed * 2 + i))), 0, 7); g.fill(); }
  if (kind === 'tomato') {
    g.fillStyle = '#ff8a5c'; blobPath(g, cx + R * 0.15, cy - R * 0.15, R * 0.45, seed + 3); g.fill();
    g.fillStyle = '#ffe08a'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(cx + Math.sin(seed + i * 2.1) * R * 0.6, cy + Math.cos(seed + i * 1.3) * R * 0.6, R * 0.06, R * 0.1, i, 0, 7); g.fill(); }
  } else if (kind === 'cream') {
    g.fillStyle = '#ffffff'; blobPath(g, cx - R * 0.2, cy - R * 0.2, R * 0.45, seed + 5); g.fill();
    g.fillStyle = '#e63946'; g.beginPath(); g.arc(cx - R * 0.1, cy - R * 0.35, R * 0.14, 0, 7); g.fill();
    g.fillStyle = '#c98b5a'; g.beginPath(); g.ellipse(cx + R * 0.35, cy + R * 0.35, R * 0.22, R * 0.1, 0.4, 0, 7); g.fill();
  } else if (kind === 'yolk') {
    g.fillStyle = '#ffb703'; g.beginPath(); g.arc(cx, cy, R * 0.42, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(cx - R * 0.12, cy - R * 0.12, R * 0.12, 0, 7); g.fill();
  }
}
function splatTex(kind, variant) {
  const key = kind + variant;
  if (texCache[key]) return texCache[key];
  return (texCache[key] = canvasTex(256, 256, (g) => drawSplat(g, 128, 128, 70, kind, variant * 7.3 + 1)));
}
function spriteTex(kind) {
  if (texCache['sp' + kind]) return texCache['sp' + kind];
  return (texCache['sp' + kind] = canvasTex(64, 64, (g) => {
    g.fillStyle = '#fff';
    if (kind === 'star') {
      g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 12 : 28, a = (i / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
      g.closePath(); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 3; g.stroke();
    } else if (kind === 'soft') {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    } else if (kind === 'feather') {
      g.beginPath(); g.ellipse(32, 32, 28, 9, 0.5, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(8, 20); g.lineTo(56, 44); g.stroke();
    } else if (kind === 'square') { g.fillRect(14, 22, 36, 20); }
    else { g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fill(); }
  }));
}

// ====================================================================== room
function buildRoom() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.75 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), new THREE.MeshStandardMaterial({ map: brickTex(false), roughness: 0.9 }));
  back.position.set(0, 2.5, -2.2); back.receiveShadow = true; scene.add(back);
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), new THREE.MeshStandardMaterial({ map: brickTex(true), roughness: 0.9 }));
    side.position.set(sx * 3, 2.5, 1.5); side.rotation.y = -sx * Math.PI / 2; side.receiveShadow = true; scene.add(side);
  }
  // lights
  scene.add(new THREE.HemisphereLight(0xffe6cc, 0x2a1a1a, 0.9));
  const spot = new THREE.SpotLight(0xfff0dd, 60, 14, 0.55, 0.65, 1.6);
  spot.position.set(1.1, 4.2, 2.4); spot.target.position.set(0, 1.1, 0);
  spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.02;
  scene.add(spot, spot.target);
  const rim = new THREE.DirectionalLight(0x88b4ff, 1.4); rim.position.set(-2.5, 3, -2.5); scene.add(rim);
  const fill = new THREE.PointLight(0xff9966, 4, 6, 1.5); fill.position.set(-1.8, 1.4, 1.6); scene.add(fill);
  // spring base plate
  springBase = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.05, 40), new THREE.MeshStandardMaterial({ color: 0x2a2a2e, metalness: 0.6, roughness: 0.35 }));
  plate.position.y = 0.025; plate.castShadow = plate.receiveShadow = true; springBase.add(plate);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.04, 30), new THREE.MeshStandardMaterial({ color: 0x555a62, metalness: 0.8, roughness: 0.3 }));
  cap.position.y = 0.07; springBase.add(cap);
  scene.add(springBase);
}

function buildSpring() {
  const pts = [];
  const turns = 10, N = 400;
  for (let i = 0; i <= N; i++) { const t = i / N, a = t * turns * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 0.075, t, Math.sin(a) * 0.075)); }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N, 0.012, 8, false);
  springMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xc9d2dc, metalness: 0.9, roughness: 0.25 }));
  springMesh.castShadow = true;
  scene.add(springMesh);
}

// ====================================================================== physics
function buildPhysics() {
  world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 14;
  world.defaultContactMaterial.friction = 0.5; world.defaultContactMaterial.restitution = 0.15;
  const plane = (pos, euler, group, mask, label) => {
    const b = new CANNON.Body({ mass: 0, shape: new CANNON.Plane(), collisionFilterGroup: group, collisionFilterMask: mask });
    b.position.set(...pos); b.quaternion.setFromEuler(...euler); b.userData = { label }; world.addBody(b); return b;
  };
  plane([0, 0, 0], [-Math.PI / 2, 0, 0], G_WORLD, -1, 'floor');
  plane([0, 0, -2.2], [0, 0, 0], G_WORLD, -1, 'back');
  plane([-3, 0, 0], [0, Math.PI / 2, 0], G_WORLD, -1, 'left');
  plane([3, 0, 0], [0, -Math.PI / 2, 0], G_WORLD, -1, 'right');
  plane([0, 0, 1.0], [0, Math.PI, 0], G_FRONT, G_DUMMY, 'front'); // invisible: keeps the dummy out of your face
  world.addEventListener('preStep', preStep);
  mouseBody = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, collisionFilterGroup: 0, collisionFilterMask: 0 });
  world.addBody(mouseBody);
}

const PARTS = {
  pelvis: { box: [0.17, 0.1, 0.11], pos: [0, 1.0, 0], mass: 8 },
  chest:  { box: [0.19, 0.17, 0.11], pos: [0, 1.3, 0], mass: 10 },
  head:   { sphere: 0.14, pos: [0, 1.64, 0], mass: 3.5 },
  uArmL:  { box: [0.05, 0.14, 0.05], pos: [-0.25, 1.28, 0], mass: 2 },
  uArmR:  { box: [0.05, 0.14, 0.05], pos: [0.25, 1.28, 0], mass: 2 },
  lArmL:  { box: [0.042, 0.13, 0.042], pos: [-0.25, 1.01, 0], mass: 1.5 },
  lArmR:  { box: [0.042, 0.13, 0.042], pos: [0.25, 1.01, 0], mass: 1.5 },
  thighL: { box: [0.068, 0.19, 0.068], pos: [-0.1, 0.71, 0], mass: 4 },
  thighR: { box: [0.068, 0.19, 0.068], pos: [0.1, 0.71, 0], mass: 4 },
  shinL:  { box: [0.058, 0.19, 0.058], pos: [-0.1, 0.33, 0], mass: 3 },
  shinR:  { box: [0.058, 0.19, 0.058], pos: [0.1, 0.33, 0], mass: 3 },
};

function buildDummy() {
  totalMass = 0;
  for (const [name, d] of Object.entries(PARTS)) {
    const shape = d.sphere ? new CANNON.Sphere(d.sphere) : new CANNON.Box(new CANNON.Vec3(...d.box));
    const b = new CANNON.Body({ mass: d.mass, shape, linearDamping: 0.12, angularDamping: 0.35, collisionFilterGroup: G_DUMMY, collisionFilterMask: G_WORLD | G_PROJ | G_FRONT });
    b.position.set(...d.pos); b.userData = { part: name };
    b.addEventListener('collide', onPartCollide);
    world.addBody(b); parts[name] = b; totalMass += d.mass;
    restPose[name] = new CANNON.Vec3(...d.pos);
  }
  partList = Object.values(parts);
  const P = parts;
  const ct = (a, b, pa, pb, angle, twist) => world.addConstraint(new CANNON.ConeTwistConstraint(a, b, {
    pivotA: new CANNON.Vec3(...pa), pivotB: new CANNON.Vec3(...pb), axisA: new CANNON.Vec3(0, 1, 0), axisB: new CANNON.Vec3(0, 1, 0), angle, twistAngle: twist, collideConnected: false,
  }));
  ct(P.pelvis, P.chest, [0, 0.115, 0], [0, -0.185, 0], 0.35, 0.3);
  ct(P.chest, P.head, [0, 0.18, 0], [0, -0.16, 0], 0.55, 0.5);
  for (const s of [-1, 1]) {
    const L = s < 0 ? 'L' : 'R';
    ct(P.chest, P['uArm' + L], [s * 0.25, 0.12, 0], [0, 0.14, 0], 1.5, 0.7);
    ct(P['uArm' + L], P['lArm' + L], [0, -0.14, 0], [0, 0.13, 0], 1.0, 0.3);
    ct(P.pelvis, P['thigh' + L], [s * 0.1, -0.1, 0], [0, 0.19, 0], 0.9, 0.3);
    ct(P['thigh' + L], P['shin' + L], [0, -0.19, 0], [0, 0.19, 0], 0.7, 0.2);
  }
  buildDummyMeshes();
}

// ----------------------------------------------------------------- spring + upright control
const qErr = new CANNON.Quaternion(), qInv = new CANNON.Quaternion(), ident = new CANNON.Quaternion();
function orientSpring(b, k, c) {
  b.quaternion.conjugate(qInv);
  ident.mult(qInv, qErr);
  if (qErr.w < 0) { qErr.x = -qErr.x; qErr.y = -qErr.y; qErr.z = -qErr.z; qErr.w = -qErr.w; }
  const ang = 2 * Math.acos(clamp(qErr.w, -1, 1));
  const sn = Math.sqrt(1 - qErr.w * qErr.w) || 1;
  b.torque.x += (qErr.x / sn) * ang * k - b.angularVelocity.x * c;
  b.torque.y += (qErr.y / sn) * ang * k - b.angularVelocity.y * c;
  b.torque.z += (qErr.z / sn) * ang * k - b.angularVelocity.z * c;
}
function preStep() {
  if (!springOn) return;
  const p = parts.pelvis, r = restPose.pelvis, k = 520, c = 55;
  p.force.x += k * (r.x - p.position.x) - c * p.velocity.x;
  p.force.y += totalMass * 9.82 + k * 1.4 * (r.y - p.position.y) - c * p.velocity.y;
  p.force.z += k * 1.6 * (r.z - p.position.z) - c * p.velocity.z;
  orientSpring(p, 140, 9);
  orientSpring(parts.chest, 70, 4);
  orientSpring(parts.head, 11, 0.6);
}

// ====================================================================== dummy visuals
function mat(color, extra) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6 }, extra)); }
function addMesh(parent, geo, material, pos, scale, rot) {
  const m = new THREE.Mesh(geo, material);
  if (pos) m.position.set(...pos); if (scale) m.scale.set(...scale); if (rot) m.rotation.set(...rot);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}

function buildDummyMeshes() {
  const shirt = mat(SHIRT, { roughness: 0.75 }), shirtD = mat(0xc22a36, { roughness: 0.75 }), skin = mat(SKIN, { roughness: 0.55 });
  const pants = mat(PANTS, { roughness: 0.8 }), shoe = mat(0x1d1d22, { roughness: 0.4 }), white = mat(0xffffff);
  const grp = (name) => { const g = new THREE.Group(); g.userData.part = name; scene.add(g); meshes[name] = g; return g; };

  const chest = grp('chest');
  addMesh(chest, new THREE.CapsuleGeometry(0.17, 0.12, 8, 24), shirt, [0, 0, 0], [1.12, 1, 0.68]);
  addMesh(chest, new THREE.CylinderGeometry(0.052, 0.058, 0.1, 16), skin, [0, 0.2, 0]); // neck
  meshes.nameplate = addMesh(chest, new THREE.PlaneGeometry(0.3, 0.12), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.8 }), [0, 0.02, 0.122]);
  meshes.nameplate.castShadow = false;

  const pelvis = grp('pelvis');
  addMesh(pelvis, new THREE.CapsuleGeometry(0.11, 0.1, 8, 20), pants, [0, -0.01, 0], [1.45, 1, 0.95]);
  addMesh(pelvis, new THREE.CylinderGeometry(0.17, 0.17, 0.035, 24), mat(0x161616), [0, 0.085, 0], [1, 1, 0.66]);
  addMesh(pelvis, new THREE.BoxGeometry(0.05, 0.035, 0.01), mat(0xd4af37, { metalness: 0.8, roughness: 0.3 }), [0, 0.085, 0.115]);

  for (const L of ['L', 'R']) {
    const s = L === 'L' ? -1 : 1;
    const ua = grp('uArm' + L); addMesh(ua, new THREE.CapsuleGeometry(0.052, 0.2, 6, 14), L === 'L' ? shirtD : shirt);
    const la = grp('lArm' + L); addMesh(la, new THREE.CapsuleGeometry(0.042, 0.19, 6, 14), skin);
    addMesh(la, new THREE.SphereGeometry(0.055, 18, 14), skin, [0, -0.15, 0.005], [0.85, 1.05, 0.7]); // hand
    addMesh(la, new THREE.SphereGeometry(0.022, 10, 8), skin, [s * -0.045, -0.125, 0.02]); // thumb
    const th = grp('thigh' + L); addMesh(th, new THREE.CapsuleGeometry(0.068, 0.25, 6, 14), pants);
    const sh = grp('shin' + L); addMesh(sh, new THREE.CapsuleGeometry(0.058, 0.26, 6, 14), pants);
    addMesh(sh, new THREE.SphereGeometry(0.07, 18, 12), shoe, [0, -0.2, 0.045], [0.9, 0.62, 1.55]);
    addMesh(sh, new THREE.CylinderGeometry(0.066, 0.066, 0.02, 18), white, [0, -0.235, 0.045], [0.9, 1, 1.55]);
  }
  buildHead();
}

// ----------------------------------------------------------------- the head
// Two looks: (a) a face mask built from the photo's own landmarks (when a face was detected),
// (b) fallback: photo projected onto a sculpted head, or a cartoon face for the mystery dummy.
const HEAD_R = 0.14, UV_S = 0.5 / 1.18, PHOTO_R = 0.86;
const HA = 0.9, HB = 1.1, HC = 0.98; // head ellipsoid proportions (x, y, z)
function gauss(d, c, sigma) { const dx = d.x - c[0], dy = d.y - c[1], dz = d.z - c[2]; return Math.exp(-(dx * dx + dy * dy + dz * dz) / (2 * sigma * sigma)); }
function nrm(x, y, z) { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; }
const FEAT = {
  nose: nrm(0, -0.07, 1), noseTip: nrm(0, -0.17, 1), eyeL: nrm(-0.34, 0.12, 0.93), eyeR: nrm(0.34, 0.12, 0.93),
  browL: nrm(-0.3, 0.26, 0.92), browR: nrm(0.3, 0.26, 0.92), cheekL: nrm(-0.46, -0.16, 0.87), cheekR: nrm(0.46, -0.16, 0.87),
  chin: nrm(0, -0.62, 0.78), lips: nrm(0, -0.37, 0.93),
};
const LMI = {
  oval: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109],
  eyes: [
    { upper: [246, 161, 160, 159, 158, 157, 173], lower: [7, 163, 144, 145, 153, 154, 155], crease: [247, 30, 29, 27, 28, 56, 190] },
    { upper: [466, 388, 387, 386, 385, 384, 398], lower: [249, 390, 373, 374, 380, 381, 382], crease: [467, 260, 259, 257, 258, 286, 414] },
  ],
  brows: [70, 63, 105, 66, 107, 46, 53, 52, 65, 55, 300, 293, 334, 296, 336, 276, 283, 282, 295, 285],
};

function makeHeadGeo(sculpt) {
  const g = new THREE.SphereGeometry(HEAD_R, 110, 84);
  const pos = g.attributes.position, uv = g.attributes.uv, d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    let r = 1;
    r += sculpt * (0.17 * gauss(d, FEAT.nose, 0.085) + 0.09 * gauss(d, FEAT.noseTip, 0.06));
    r -= sculpt * 0.045 * (gauss(d, FEAT.eyeL, 0.09) + gauss(d, FEAT.eyeR, 0.09));
    r += sculpt * 0.03 * (gauss(d, FEAT.browL, 0.09) + gauss(d, FEAT.browR, 0.09));
    r += sculpt * 0.035 * (gauss(d, FEAT.cheekL, 0.13) + gauss(d, FEAT.cheekR, 0.13));
    r += 0.05 * gauss(d, FEAT.chin, 0.12) + sculpt * 0.02 * gauss(d, FEAT.lips, 0.05);
    let x = d.x * r * HA, y = d.y * r * HB, z = d.z * r * HC;
    if (d.y < 0) x *= 1 - 0.2 * Math.pow(-d.y, 1.6); // jaw taper
    if (d.z < -0.2) { z *= 1.06; y *= 1.02; } // fuller back of the skull
    if (d.y > 0.2 && Math.abs(d.x) > 0.5) x *= 0.97; // flatter temples
    pos.setXYZ(i, x * HEAD_R, y * HEAD_R, z * HEAD_R);
    let u, v;
    if (d.z >= 0) { u = 0.5 + d.x * UV_S; v = 0.5 + d.y * UV_S; }
    else { const rr = Math.hypot(d.x, d.y) || 1e-4, k = (1 + -d.z * 0.16) / rr; u = 0.5 + d.x * k * UV_S; v = 0.5 + d.y * k * UV_S; }
    uv.setXY(i, u, v);
  }
  g.computeVertexNormals();
  return g;
}

function makeSurface() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1024;
  const base = document.createElement('canvas'); base.width = base.height = 1024;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { canvas, ctx: canvas.getContext('2d'), base, tex };
}
function setDeformBase(mesh) {
  const g = mesh.geometry;
  mesh.userData.rest = Float32Array.from(g.attributes.position.array);
  mesh.userData.restN = Float32Array.from(g.attributes.normal.array);
}

function buildHead() {
  head.geoSculpt = makeHeadGeo(1);
  head.geoSmooth = makeHeadGeo(0);
  head.dents = [];
  head.squish = { a: 0, v: 0 };
  head.expr = { blink: 0, wince: 0, winceT: 0, jaw: 0, nextBlink: 2, blinkT: -1 };
  head.skin = makeSurface();
  head.maskSurf = makeSurface();
  head.decals = [];
  head.mat = new THREE.MeshStandardMaterial({ map: head.skin.tex, roughness: 0.62 });
  head.maskMat = new THREE.MeshStandardMaterial({ map: head.maskSurf.tex, roughness: 0.6, vertexColors: true, transparent: true });

  const hg = new THREE.Group(); hg.userData.part = 'head'; scene.add(hg); meshes.head = hg;
  head.inner = new THREE.Group(); hg.add(head.inner);
  head.mesh = addMesh(head.inner, head.geoSculpt, head.mat); head.mesh.userData.part = 'head';
  setDeformBase(head.mesh);
  head.skinMat = mat(SKIN, { roughness: 0.6 });
  for (const s of [-1, 1]) addMesh(head.inner, new THREE.SphereGeometry(0.03, 16, 12), head.skinMat, [s * HEAD_R * 0.89, -0.008, -0.014], [0.45, 1.05, 0.8]);
  head.hairMat = mat(0x4a2c1a, { roughness: 0.85 });
  head.hair = addMesh(head.inner, new THREE.SphereGeometry(HEAD_R * 1.045, 64, 32, 0, Math.PI * 2, 0, Math.PI * 0.5), head.hairMat, [0, 0.008, -0.006], [0.92, 1.12, 1.0], [-0.42, 0, 0]);
  head.stars = new THREE.Group(); hg.add(head.stars);
  const starMat = new THREE.SpriteMaterial({ map: spriteTex('star'), color: 0xffd23f, depthWrite: false });
  for (let i = 0; i < 4; i++) { const sp = new THREE.Sprite(starMat); sp.scale.setScalar(0.06); head.stars.add(sp); }
  head.stars.visible = false;
}

function setNamePlate(name) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 200;
  const g = c.getContext('2d');
  if (name) {
    let fs = 150; g.font = `${fs}px Bangers, Impact`;
    while (g.measureText(name).width > 480 && fs > 30) { fs -= 4; g.font = `${fs}px Bangers, Impact`; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.strokeStyle = '#15121a'; g.lineJoin = 'round';
    g.strokeText(name, 256, 104); g.fillStyle = '#fff'; g.fillText(name, 256, 104);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  meshes.nameplate.material.map = t; meshes.nameplate.material.needsUpdate = true;
  meshes.nameplate.visible = !!name;
}

function sampleAt(src, cx, cy, r) {
  const c = document.createElement('canvas'); c.width = c.height = 6;
  const g = c.getContext('2d'); g.drawImage(src, cx - r, cy - r, r * 2, r * 2, 0, 0, 6, 6);
  const d = g.getImageData(0, 0, 6, 6).data; let R = 0, G = 0, B = 0;
  for (let i = 0; i < d.length; i += 4) { R += d[i]; G += d[i + 1]; B += d[i + 2]; }
  const k = d.length / 4; return [R / k, G / k, B / k];
}
const rgb = (a) => `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})`;

function setFace(face, faceMesh) {
  faceImg = face; head.fm = faceMesh || null;
  if (faceMesh) {
    const P = faceMesh.pts, N = faceMesh.canvas.width;
    const c1 = sampleAt(faceMesh.canvas, P[205].u * N, P[205].v * N, N * 0.02), c2 = sampleAt(faceMesh.canvas, P[425].u * N, P[425].v * N, N * 0.02);
    skinCol = rgb([(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2, (c1[2] + c2[2]) / 2]);
    const fh = P[152].v - P[10].v;
    hairCol = rgb(sampleAt(faceMesh.canvas, P[10].u * N, (P[10].v - fh * 0.12) * N, N * 0.025));
  } else if (face) {
    const n = face.width;
    const a = sampleAt(face, 0.25 * n, 0.57 * n, n * 0.05), b = sampleAt(face, 0.75 * n, 0.57 * n, n * 0.05);
    skinCol = rgb([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
    hairCol = rgb(sampleAt(face, 0.5 * n, 0.06 * n, n * 0.05));
  } else { skinCol = '#f2c49b'; hairCol = '#4a2c1a'; }
  head.skinMat.color.set(skinCol);
  head.hairMat.color.set(hairCol);

  head.mesh.geometry = faceMesh ? head.geoSmooth : head.geoSculpt;
  setDeformBase(head.mesh);

  // skin surface: plain skin, or skin + feathered projected photo (fallback)
  const g = head.skin.base.getContext('2d'), T = 1024, R = PHOTO_R * UV_S * T;
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = skinCol; g.fillRect(0, 0, T, T);
  if (face && !faceMesh) {
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = T;
    const tg = tmp.getContext('2d');
    tg.drawImage(face, T / 2 - R, T / 2 - R, R * 2, R * 2);
    const mask = tg.createRadialGradient(T / 2, T / 2, R * 0.82, T / 2, T / 2, R);
    mask.addColorStop(0, 'rgba(0,0,0,1)'); mask.addColorStop(1, 'rgba(0,0,0,0)');
    tg.globalCompositeOperation = 'destination-in'; tg.fillStyle = mask; tg.fillRect(0, 0, T, T);
    g.drawImage(tmp, 0, 0);
  }
  buildMask(faceMesh);
  head.decals = [];
  faceDirty = true;
}

// --- face mask from landmarks
function ellZ(x, y) {
  const a = HA * HEAD_R, b = HB * HEAD_R, c = HC * HEAD_R;
  const k = 1 - (x / a) ** 2 - (y / b) ** 2;
  return k > 0 ? c * Math.sqrt(k) : 0;
}
function buildMask(fm) {
  if (head.mask) { head.inner.remove(head.mask); head.mask.geometry.dispose(); head.mask = null; }
  if (!fm) { head.hair.rotation.x = -0.42; return; }
  const P = fm.pts, n = P.length;
  // level the eyes (undo head roll in the photo)
  const eL = { u: (P[33].u + P[133].u) / 2, v: (P[33].v + P[133].v) / 2 }, eR = { u: (P[362].u + P[263].u) / 2, v: (P[362].v + P[263].v) / 2 };
  const ang = Math.atan2(eR.v - eL.v, eR.u - eL.u), ca = Math.cos(-ang), sa = Math.sin(-ang);
  const em = { u: (eL.u + eR.u) / 2, v: (eL.v + eR.v) / 2 };
  const rot = P.map((p) => { const du = p.u - em.u, dv = p.v - em.v; return { u: du * ca - dv * sa, v: du * sa + dv * ca, z: p.z }; });
  const faceW = 2 * HA * HEAD_R * 0.9;
  const s = faceW / Math.abs(rot[454].u - rot[234].u);
  const cxu = (rot[454].u + rot[234].u) / 2;
  const EYE_Y = 0.12 * HB * HEAD_R;
  let sy = s;
  const chinY = EYE_Y - rot[152].v * s, minY = -HB * HEAD_R * 0.97;
  if (chinY < minY) sy = (EYE_Y - minY) / rot[152].v;
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 4);
  const isOval = new Uint8Array(n); LMI.oval.forEach((i) => (isOval[i] = 1));
  const xy = rot.map((p) => [Math.max(-HA * HEAD_R * 0.97, Math.min(HA * HEAD_R * 0.97, (p.u - cxu) * s)), EYE_Y - p.v * sy]);
  let zc = 0; for (const i of LMI.oval) zc += ellZ(xy[i][0], xy[i][1]) + rot[i].z * s; zc /= LMI.oval.length;
  for (let i = 0; i < n; i++) {
    const [x, y] = xy[i], base = ellZ(x, y);
    let z = zc - rot[i].z * s;
    z = isOval[i] ? base - 0.0015 : Math.max(z, base + 0.0015);
    pos.set([x, y, z], i * 3);
    uv.set([P[i].u, 1 - P[i].v], i * 2);
    col.set([1, 1, 1, isOval[i] ? 0 : 1], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  // consistent winding: front faces point toward +z
  const idx = fm.tris.slice();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const cr = (pos[b] - pos[a]) * (pos[c + 1] - pos[a + 1]) - (pos[b + 1] - pos[a + 1]) * (pos[c] - pos[a]);
    if (cr < 0) { const tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp; }
  }
  g.setIndex(idx);
  g.computeVertexNormals();
  head.mask = new THREE.Mesh(g, head.maskMat);
  head.mask.userData.part = 'head'; head.mask.receiveShadow = true; head.mask.renderOrder = 2;
  head.inner.add(head.mask);
  setDeformBase(head.mask);
  head.maskSurf.base.getContext('2d').drawImage(fm.canvas, 0, 0, 1024, 1024);
  // hairline sits right at the top of the forehead
  const y10 = pos[10 * 3 + 1];
  head.hair.rotation.x = -Math.asin(clamp((y10 + 0.006) / (HEAD_R * 1.045 * 1.12), -0.95, 0.95));
}

// map a direction on the unit head sphere to skin-canvas pixels (matches the UV projection)
function dirToCanvas(x, y) { return [(0.5 + x * UV_S) * 1024, (1 - (0.5 + y * UV_S)) * 1024]; }

function drawCartoonFace(g) {
  const ink = '#15121a', [lx, ly] = dirToCanvas(-0.34, 0.12), [rx] = dirToCanvas(0.34, 0.12), [mx, my] = dirToCanvas(0, -0.37);
  const es = 34;
  g.lineCap = 'round'; g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 12;
  if (expression === 'hit' || depleted) {
    for (const ex of [lx, rx]) { g.beginPath(); g.moveTo(ex - es, ly - es); g.lineTo(ex + es, ly + es); g.moveTo(ex + es, ly - es); g.lineTo(ex - es, ly + es); g.stroke(); }
    g.beginPath(); g.ellipse(mx, my, 34, 44, 0, 0, 7); g.fill();
  } else if (expression === 'dizzy') {
    for (const ex of [lx, rx]) { g.beginPath(); for (let a = 0; a < 14; a += 0.3) g.lineTo(ex + Math.cos(a) * a * 2.6, ly + Math.sin(a) * a * 2.6); g.stroke(); }
    g.beginPath(); g.arc(mx, my + 30, 40, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
  } else {
    for (const ex of [lx, rx]) {
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, ly, es * 1.3, es, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = ink; g.beginPath(); g.arc(ex + 12, ly + 6, 15, 0, 7); g.fill();
      g.fillStyle = skinCol; g.fillRect(ex - es * 1.5, ly - es * 1.3, es * 3, es * 1.05);
      g.beginPath(); g.moveTo(ex - es * 1.4, ly - 8); g.lineTo(ex + es * 1.4, ly - 8); g.stroke();
    }
    g.beginPath(); g.moveTo(mx - 60, my + 4); g.quadraticCurveTo(mx + 15, my + 28, mx + 70, my - 26); g.stroke();
  }
}

function drawBlush(g, x, y, r) {
  const gr = g.createRadialGradient(x, y, 4, x, y, r);
  gr.addColorStop(0, `rgba(225,45,70,${bruise * 0.5})`); gr.addColorStop(1, 'rgba(225,45,70,0)');
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function drawDecals(g, surf) {
  const now = performance.now();
  for (const d of head.decals) {
    if (d.surf !== surf) continue;
    const age = (now - d.born) / 1000;
    g.save(); g.globalAlpha = clamp(1 - (age - 25) / 10, 0, 1); g.translate(d.x, d.y); g.rotate(d.rot);
    if (d.kind === 'hand') {
      g.fillStyle = 'rgba(255,110,140,.42)'; const k = d.size;
      g.beginPath(); g.ellipse(0, 18 * k, 34 * k, 40 * k, 0, 0, 7); g.fill();
      for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(-27 * k + i * 18 * k, -36 * k + Math.abs(i - 1.5) * 6 * k, 8 * k, 26 * k, (i - 1.5) * 0.12, 0, 7); g.fill(); }
      g.beginPath(); g.ellipse(40 * k, 12 * k, 8 * k, 22 * k, -0.9, 0, 7); g.fill();
    } else drawSplat(g, 0, 0, 70 * d.size, d.kind, d.seed);
    g.restore();
  }
}
function paintFace() {
  const now = performance.now();
  head.decals = head.decals.filter((d) => now - d.born < 35000);
  const g = head.skin.ctx;
  g.drawImage(head.skin.base, 0, 0);
  if (!faceImg) drawCartoonFace(g);
  if (bruise > 0.02 && !head.mask) for (const sx of [-0.46, 0.46]) { const [x, y] = dirToCanvas(sx, -0.1); drawBlush(g, x, y, 120); }
  drawDecals(g, 'skin');
  head.skin.tex.needsUpdate = true;
  if (head.mask) {
    const m = head.maskSurf.ctx, P = head.fm.pts;
    m.drawImage(head.maskSurf.base, 0, 0);
    const r = Math.abs(P[454].u - P[234].u) * 1024 * 0.2;
    if (bruise > 0.02) for (const i of [205, 425]) drawBlush(m, P[i].u * 1024, P[i].v * 1024, r);
    m.save(); const k = Math.abs(P[454].u - P[234].u) * 2.1; drawDecalsScaled(m, k); m.restore();
    head.maskSurf.tex.needsUpdate = true;
  }
  faceDirty = false;
}
// decals on the mask use the photo's scale (the face fills more of that texture)
function drawDecalsScaled(g, k) {
  const saved = head.decals.map((d) => d.size);
  head.decals.forEach((d) => { if (d.surf === 'mask') d.size = d.baseSize * k; });
  drawDecals(g, 'mask');
  head.decals.forEach((d, i) => (d.size = saved[i]));
}

// --- expressions on the photo face: blink, wince, dizzy, K.O.
function exprOffsets(out) {
  const ex = head.expr, rest = head.mask.userData.rest;
  out.fill(0);
  const shut = clamp(Math.max(ex.blink, ex.wince, koTimer > 0 ? 1 : 0, dizzy > 0 ? 0.55 : 0), 0, 1);
  if (shut > 0.001) {
    for (const e of LMI.eyes) e.upper.forEach((u, k) => {
      const l = e.lower[k], c = e.crease[k];
      for (let a = 0; a < 3; a++) {
        const d = (rest[l * 3 + a] - rest[u * 3 + a]) * (a === 2 ? 0 : 1);
        out[u * 3 + a] += d * shut * 0.95; out[c * 3 + a] += d * shut * 0.45;
      }
    });
  }
  const frown = Math.max(ex.wince, koTimer > 0 ? 0.6 : 0);
  if (frown > 0.001) for (const b of LMI.brows) out[b * 3 + 1] -= frown * HEAD_R * 0.05;
  if (ex.jaw > 0.001) {
    const lipY = rest[14 * 3 + 1];
    for (let i = 0; i < rest.length / 3; i++) {
      const y = rest[i * 3 + 1];
      if (y < lipY + 0.001) out[i * 3 + 1] -= ex.jaw * HEAD_R * 0.09 * clamp((lipY + 0.001 - y) / (HEAD_R * 0.05), 0, 1);
    }
  }
  return shut + frown + ex.jaw;
}

// ====================================================================== first-person hands & weapons
function buildHands() {
  const red = mat(0xd62828, { roughness: 0.35 }), cuff = mat(0xf5f5f5, { roughness: 0.5 }), skin = mat(0xe8b48a, { roughness: 0.55 });
  const glove = (s) => {
    const g = new THREE.Group();
    addMesh(g, new THREE.SphereGeometry(0.07, 24, 18), red, [0, 0, 0], [1, 0.95, 1.25]);
    addMesh(g, new THREE.SphereGeometry(0.03, 14, 10), red, [s * -0.06, -0.015, -0.01], [1, 1.3, 1.4]);
    addMesh(g, new THREE.CylinderGeometry(0.048, 0.052, 0.05, 18), cuff, [0, -0.01, 0.085], null, [Math.PI / 2, 0, 0]);
    return g;
  };
  const openHand = (s) => {
    const g = new THREE.Group();
    addMesh(g, new THREE.SphereGeometry(0.055, 18, 14), skin, [0, 0, 0], [1, 0.38, 1.15]);
    for (let i = 0; i < 4; i++) addMesh(g, new THREE.CapsuleGeometry(0.012, 0.055, 4, 8), skin, [-0.033 + i * 0.022, 0, -0.085 - Math.abs(i - 1.5) * -0.006], null, [Math.PI / 2, 0, 0]);
    addMesh(g, new THREE.CapsuleGeometry(0.013, 0.04, 4, 8), skin, [s * -0.058, 0, -0.01], null, [Math.PI / 2, 0, s * 0.8]);
    addMesh(g, new THREE.CylinderGeometry(0.035, 0.04, 0.12, 14), mat(0x2b2d42), [0, 0, 0.1], null, [Math.PI / 2, 0, 0]);
    return g;
  };
  const hammer = () => {
    const g = new THREE.Group();
    addMesh(g, new THREE.CylinderGeometry(0.016, 0.018, 0.32, 12), mat(0xffd23f), [0, 0.1, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.06, 0.06, 0.17, 20), mat(0xe63946, { roughness: 0.3 }), [0, 0.27, 0], null, [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) addMesh(g, new THREE.CylinderGeometry(0.062, 0.062, 0.02, 20), mat(0x3a86ff), [s * 0.09, 0.27, 0], null, [0, 0, Math.PI / 2]);
    return g;
  };
  const chicken = () => {
    const g = new THREE.Group(), y = mat(0xffe066, { roughness: 0.45 });
    addMesh(g, new THREE.CapsuleGeometry(0.035, 0.22, 6, 14), y, [0, 0.16, 0]);
    addMesh(g, new THREE.SphereGeometry(0.045, 16, 12), y, [0, 0.33, 0.01]);
    addMesh(g, new THREE.ConeGeometry(0.018, 0.05, 10), mat(0xff8c00), [0, 0.33, 0.06], null, [Math.PI / 2, 0, 0]);
    addMesh(g, new THREE.SphereGeometry(0.02, 10, 8), mat(0xe63946), [0, 0.38, 0], [0.6, 1, 1.4]);
    addMesh(g, new THREE.CylinderGeometry(0.008, 0.008, 0.08, 6), mat(0xff8c00), [0, 0.02, 0]);
    return g;
  };
  const teddy = () => {
    const g = new THREE.Group(), b = mat(0xa86b3c, { roughness: 0.95 });
    addMesh(g, new THREE.SphereGeometry(0.07, 16, 12), b, [0, 0.12, 0], [1, 1.2, 0.9]);
    addMesh(g, new THREE.SphereGeometry(0.055, 16, 12), b, [0, 0.24, 0]);
    for (const s of [-1, 1]) addMesh(g, new THREE.SphereGeometry(0.022, 10, 8), b, [s * 0.04, 0.29, 0]);
    addMesh(g, new THREE.SphereGeometry(0.025, 10, 8), mat(0xe8c39e), [0, 0.225, 0.045]);
    addMesh(g, new THREE.CapsuleGeometry(0.022, 0.06, 4, 8), b, [0, 0.02, 0]);
    return g;
  };
  const tomato = () => { const g = new THREE.Group(); addMesh(g, new THREE.SphereGeometry(0.045, 20, 14), mat(0xe8331f, { roughness: 0.25 }), null, [1, 0.85, 1]); addMesh(g, new THREE.ConeGeometry(0.02, 0.02, 5), mat(0x2f8f2f), [0, 0.04, 0]); return g; };
  const pie = () => { const g = new THREE.Group(); addMesh(g, new THREE.CylinderGeometry(0.075, 0.06, 0.03, 24), mat(0xd9a066), null); addMesh(g, new THREE.SphereGeometry(0.068, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xfffaf0), [0, 0.012, 0], [1, 0.45, 1]); addMesh(g, new THREE.SphereGeometry(0.012, 8, 6), mat(0xe63946), [0, 0.045, 0]); return g; };
  const egg = () => { const g = new THREE.Group(); addMesh(g, new THREE.SphereGeometry(0.035, 18, 14), mat(0xfff8ee, { roughness: 0.3 }), null, [1, 1.3, 1]); return g; };
  const shrink = (m, k) => { m.scale.setScalar(k); return m; };
  handModels = { gloveL: glove(-1), gloveR: glove(1), handL: openHand(-1), handR: openHand(1), hammer: shrink(hammer(), 0.62), chicken: shrink(chicken(), 0.8), teddy: shrink(teddy(), 0.85), tomato: tomato(), pie: pie(), egg: egg() };
  hands.L = new THREE.Group(); hands.R = new THREE.Group();
  camera.add(hands.L, hands.R);
  for (const m of Object.values(handModels)) { m.visible = false; m.traverse((o) => { o.castShadow = false; }); }
  ['gloveL', 'handL'].forEach((k) => hands.L.add(handModels[k]));
  ['gloveR', 'handR', 'hammer', 'chicken', 'teddy', 'tomato', 'pie', 'egg'].forEach((k) => hands.R.add(handModels[k]));
  hands.restL = new THREE.Vector3(-0.21, -0.13, -0.5); hands.restR = new THREE.Vector3(0.21, -0.13, -0.5);
  hands.L.scale.setScalar(0.75); hands.R.scale.setScalar(0.75);
  hands.L.position.copy(hands.restL); hands.R.position.copy(hands.restR);
  showWeaponModels();
}

function showWeaponModels() {
  for (const m of Object.values(handModels)) m.visible = false;
  const id = weapon.id;
  hands.L.visible = true; hands.R.visible = true;
  if (id === 'punch') { handModels.gloveL.visible = handModels.gloveR.visible = true; }
  else if (id === 'slap' || id === 'grab') { handModels.handL.visible = handModels.handR.visible = true; }
  else { handModels.handL.visible = true; handModels[id].visible = true; }
  // poses for held items
  const R = hands.R;
  R.rotation.set(0, 0, 0);
  if (id === 'hammer' || id === 'chicken' || id === 'teddy') { R.rotation.set(0.35, 0, -0.25); handModels[id].position.set(0, -0.12, 0); }
  if (id === 'slap' || id === 'grab') { handModels.handR.rotation.set(0.2, 0, 0.2); handModels.handL.rotation.set(0.2, 0, -0.2); }
  if (id === 'punch') { handModels.gloveR.rotation.set(0, 0, 0); handModels.gloveL.rotation.set(0, 0, 0); }
}

// ====================================================================== start/stop
function start({ face, faceMesh, name, anger }) {
  targetName = (name || '').trim().toUpperCase();
  rageStart = rage = anger * 10; depleted = false; milestones = {};
  stats = { hits: 0, combo: 0, bestCombo: 0, comboTimer: 0, weapons: {}, start: performance.now(), thrown: 0, flings: 0 };
  bruise = 0; dizzy = 0; expression = 'smug';
  setFace(face, faceMesh); setNamePlate(targetName);
  resetPose(); clearSplats();
  resize();
  running = true; lastT = performance.now();
  hooks.onRage && hooks.onRage(rage, rageStart, statusFor(rage));
  cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  say(pick(['Go on then.', 'Bring it.', 'Oh, hi 😏', "What'd I do?"]), 2.2);
}
function resume() { running = true; lastT = performance.now(); resize(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
function stop() { running = false; cancelAnimationFrame(raf); bubbleEl.style.opacity = 0; }

function resetPose() {
  for (const [n, b] of Object.entries(parts)) {
    b.position.copy(restPose[n]); b.quaternion.set(0, 0, 0, 1);
    b.velocity.setZero(); b.angularVelocity.setZero(); b.force.setZero(); b.torque.setZero();
  }
  springOn = true; koTimer = 0;
  head.dents = []; head.squish = { a: 0, v: 0 };
}
function reset() {
  if (!running) return;
  resetPose(); clearSplats(); bruise = 0; dizzy = 0; head.decals = []; faceDirty = true;
  Sound.play('stretch');
  say(pick(['Fresh start?', 'Round two!', 'I feel brand new 😏']), 2);
}
function clearSplats() {
  for (const s of splats) s.mesh.parent && s.mesh.parent.remove(s.mesh);
  splats = [];
  for (const p of projectiles) { world.removeBody(p.body); scene.remove(p.mesh); }
  projectiles = [];
}

// ====================================================================== input
function ndc(e) {
  const r = canvas.getBoundingClientRect();
  return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
}
const dummyMeshList = () => Object.entries(meshes).filter(([k]) => PARTS[k]).map(([, m]) => m);
function raycastDummy(n) {
  raycaster.setFromCamera(n, camera);
  const hit = raycaster.intersectObjects(dummyMeshList(), true)[0];
  if (!hit) return null;
  let o = hit.object; while (o && !o.userData.part) o = o.parent;
  const surf = hit.object === head.mesh ? 'skin' : hit.object === head.mask ? 'mask' : null;
  return { point: hit.point, part: o.userData.part, face: surf ? { uv: hit.uv, surf } : null, ray: raycaster.ray.direction.clone() };
}

function onDown(e) {
  if (!running) return;
  Sound.init();
  const n = ndc(e);
  pointer = { id: e.pointerId, n, sn: n.clone(), t: performance.now(), hist: [{ n: n.clone(), t: performance.now() }], lastHit: 0, hitDuringDrag: false };
  if (weapon.type === 'grab') {
    const h = raycastDummy(n);
    if (h) {
      const b = parts[h.part];
      const local = b.quaternion.inverse().vmult(new CANNON.Vec3(h.point.x - b.position.x, h.point.y - b.position.y, h.point.z - b.position.z));
      mouseBody.position.set(h.point.x, h.point.y, h.point.z);
      grabC = new CANNON.PointToPointConstraint(b, local, mouseBody, new CANNON.Vec3(0, 0, 0), 900);
      world.addConstraint(grabC);
      grabPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), h.point);
      Sound.play('stretch');
      animateHand(hands.R, h.point, 0.12, 'grab');
      if (Math.random() < 0.4) say(pick(['Whoa whoa!', 'Put me down!', 'Hey!!']), 1.2);
    }
  }
}
function onMove(e) {
  if (!pointer || e.pointerId !== pointer.id) return;
  const n = ndc(e), now = performance.now();
  pointer.hist.push({ n: n.clone(), t: now }); if (pointer.hist.length > 6) pointer.hist.shift();
  if (grabC) {
    raycaster.setFromCamera(n, camera);
    const p = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(grabPlane, p)) { p.y = Math.max(0.1, p.y); mouseBody.position.set(p.x, p.y, Math.min(p.z, 0.8)); }
  } else if (weapon.type === 'melee') {
    const prev = pointer.hist[pointer.hist.length - 2];
    const dt = Math.max(1, now - prev.t);
    const r = canvas.getBoundingClientRect();
    const vx = ((n.x - prev.n.x) * r.width / 2) / dt, vy = ((n.y - prev.n.y) * r.height / 2) / dt;
    const speed = Math.hypot(vx, vy);
    if (speed > 0.9 && now - pointer.lastHit > 140) {
      const h = raycastDummy(n);
      if (h) {
        const camR = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), camU = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
        const dir = camR.multiplyScalar(vx).add(camU.multiplyScalar(vy)).normalize().add(h.ray.clone().multiplyScalar(0.4)).normalize();
        strike(h, dir, clamp(speed / 2.2, 0.8, 1.8));
        pointer.lastHit = now; pointer.hitDuringDrag = true;
      }
    }
  }
  pointer.n = n;
}
function onUp(e) {
  if (!pointer || e.pointerId !== pointer.id) return;
  const n = ndc(e), r = canvas.getBoundingClientRect();
  const moved = Math.hypot((n.x - pointer.sn.x) * r.width / 2, (n.y - pointer.sn.y) * r.height / 2);
  if (grabC) {
    world.removeConstraint(grabC); grabC = null;
    const h = pointer.hist, a = h[0], z = h[h.length - 1];
    const v = Math.hypot((z.n.x - a.n.x) * r.width / 2, (z.n.y - a.n.y) * r.height / 2) / Math.max(1, z.t - a.t);
    if (v > 1.0) { stats.flings++; Sound.play('whoosh'); popText(pick(['YEET!', 'WHEEE!', 'BYE!']), parts.chest.position, '#7ee8c6', 1.1); }
  } else if (weapon.type === 'throw') {
    throwAt(n);
  } else if (weapon.type === 'melee' && !pointer.hitDuringDrag && moved < 30) {
    const h = raycastDummy(n);
    if (h) strike(h, null, 1);
    else miss(n);
  }
  pointer = null;
}

function setWeapon(id) {
  weapon = WEAPONS.find((w) => w.id === id) || WEAPONS[0];
  canvas.style.cursor = weapon.type === 'grab' ? 'grab' : 'crosshair';
  if (handModels.gloveR) showWeaponModels();
}

// ====================================================================== hand animation
function animateHand(hand, worldPoint, dur, kind, onContact) {
  const local = camera.worldToLocal(worldPoint.clone());
  // stop just short of the surface, and don't fly all the way across the room
  const len = local.length(), reach = Math.min(len - 0.06, 1.3);
  local.setLength(reach);
  const rest = hand === hands.L ? hands.restL : hands.restR;
  swing = { hand, from: rest.clone(), to: local, t: 0, dur, back: 0.22, kind, onContact, contacted: false };
}
function updateHands(dt, t) {
  const bob = Math.sin(t * 2.2) * 0.006;
  for (const [h, rest] of [[hands.L, hands.restL], [hands.R, hands.restR]]) {
    if (swing && swing.hand === h) continue;
    h.position.lerp(tmpV.set(rest.x, rest.y + bob, rest.z), Math.min(1, dt * 12));
  }
  if (!swing) return;
  const s = swing; s.t += dt;
  const h = s.hand, sideSign = h === hands.L ? -1 : 1;
  if (s.t < s.dur) {
    const k = s.t / s.dur, e = k * k * (3 - 2 * k);
    h.position.lerpVectors(s.from, s.to, e);
    if (s.kind === 'side') h.rotation.z = sideSign * (0.9 - e * 1.6);
    if (s.kind === 'down') h.rotation.x = 0.5 + 1.3 * (1 - e) - 0.6 * e;
  } else {
    if (!s.contacted) { s.contacted = true; s.onContact && s.onContact(); }
    const k = clamp((s.t - s.dur) / s.back, 0, 1), e = k * k * (3 - 2 * k);
    h.position.lerpVectors(s.to, s.from, e);
    if (k >= 1) { swing = null; showWeaponModels(); }
  }
}

// ====================================================================== combat
function strike(h, dir, strength) {
  const w = weapon;
  let hand = hands.R;
  if (w.id === 'punch') { hand = nextHand > 0 ? hands.R : hands.L; nextHand = -nextHand; }
  if (w.id === 'slap') hand = h.point.x < parts.head.position.x ? hands.L : hands.R;
  const kind = w.style === 'push' ? 'push' : w.style === 'down' ? 'down' : 'side';
  if (swing && !swing.contacted) { swing.onContact && swing.onContact(); }
  animateHand(hand, h.point, w.id === 'punch' ? 0.07 : 0.09, kind, () => {
    let d = dir;
    if (!d) {
      const fwd = h.ray.clone();
      if (w.style === 'side') { const side = hand === hands.L ? 1 : -1; d = new THREE.Vector3(side, 0.05, 0).add(fwd.multiplyScalar(0.35)).normalize(); }
      else if (w.style === 'down') d = new THREE.Vector3(0, -0.8, 0).add(fwd.multiplyScalar(0.7)).normalize();
      else d = fwd.add(new THREE.Vector3(rnd(-0.15, 0.15), 0.08, 0)).normalize();
    }
    applyHit(w, h.part, h.point, d, strength, h.face);
  });
}
function miss(n) {
  raycaster.setFromCamera(n, camera);
  const p = raycaster.ray.at(1.6, new THREE.Vector3());
  animateHand(weapon.id === 'punch' && nextHand < 0 ? hands.L : hands.R, p, 0.1, weapon.style === 'down' ? 'down' : weapon.style === 'side' ? 'side' : 'push');
  Sound.play('whoosh');
  if (Math.random() < 0.35) say(pick(['Missed!', 'Ha!', 'Over here!', 'Nope 😏']), 1.1);
}

function applyHit(w, partName, point, dir, strength, faceHit) {
  const b = parts[partName];
  const isHead = partName === 'head';
  const imp = w.imp * strength * (isHead ? 0.7 : 1);
  b.applyImpulse(new CANNON.Vec3(dir.x * imp, dir.y * imp + imp * 0.12, dir.z * imp), new CANNON.Vec3(point.x - b.position.x, point.y - b.position.y, point.z - b.position.z));
  if (partName !== 'chest') parts.chest.applyImpulse(new CANNON.Vec3(dir.x * imp * 0.35, 0, dir.z * imp * 0.35), new CANNON.Vec3(0, 0.1, 0));

  stats.hits++; stats.combo++; stats.comboTimer = 1.3;
  stats.weapons[w.id] = (stats.weapons[w.id] || 0) + 1;
  if (stats.combo > stats.bestCombo) stats.bestCombo = stats.combo;
  if (stats.combo >= 3) { Sound.play('combo', stats.combo); hooks.onCombo && hooks.onCombo(stats.combo); }
  if (stats.combo === 10) toast('ON FIRE! 🔥');
  if (stats.combo === 20) toast('UNSTOPPABLE! ⚡');
  if (stats.combo === 35) toast('LEGENDARY! 👑');

  const dmg = w.dmg * strength * (isHead ? 1.25 : 1) * (1 + Math.min(stats.combo, 25) * 0.025);
  drainRage(dmg * 0.45);

  Sound.play(w.sound, 1.4);
  if (Math.random() < (isHead ? 0.45 : 0.2) || strength > 1.5) setTimeout(() => Sound.play('oof'), 60);
  shake = Math.max(shake, (w.shake || 0.01) * Math.min(strength, 1.6));
  if (w.hitstop) hitStop = Math.max(hitStop, w.hitstop / 1000);
  flash(w.hitstop ? 0.22 : 0.1);
  burst(point, new THREE.Color(w.color), 10 + ((strength * 6) | 0), 'spark');
  burst(point, new THREE.Color('#ffffff'), 4, 'star');
  if (w.feathers) burst(point, new THREE.Color(w.feathers), 12, 'feather');
  if (w.decal && w.decal !== 'hand') burst(point, new THREE.Color(w.color), 16, 'drop');
  popText(pick(w.words), point, w.color, 0.9 + Math.min(stats.combo, 20) * 0.02);
  navigator.vibrate && navigator.vibrate(w.hitstop ? 35 : 15);

  if (isHead) {
    const local = head.mesh.worldToLocal(point.clone());
    head.dents.push({ p: local, amp: 0.022 * (w.squish || 1) * Math.min(strength, 1.6), t: 0 });
    if (head.dents.length > 6) head.dents.shift();
    head.squish.v += (w.squish || 1) * 0.55 * strength;
    bruise = Math.min(1, bruise + 0.035);
    lastHitAt = performance.now();
    if (!faceImg) { expression = 'hit'; }
    head.expr.winceT = 0.5;
    if (Math.random() < 0.3 || strength > 1.4 || w.hitstop) head.expr.jawT = 0.35;
    if (w.decal && faceHit) addFaceDecal(faceHit, w.decal);
    else if (w.decal && w.decal !== 'hand') addFaceDecal(faceFromPoint(point), w.decal);
    faceDirty = true;
    if (Math.random() < 0.18) say(pick(OUCH), 1.1);
    if (stats.combo >= 8) dizzy = 2.5;
  } else if (w.decal && w.decal !== 'hand') stickSplat(partName, point, w.decal);
  idleTaunt = 0;
}

function faceFromPoint(point) {
  const dir = point.clone().sub(meshes.head.position).normalize();
  raycaster.set(point.clone().addScaledVector(dir, 0.3), dir.negate());
  const hit = raycaster.intersectObjects(head.mask ? [head.mask, head.mesh] : [head.mesh], false)[0];
  return hit ? { uv: hit.uv, surf: hit.object === head.mask ? 'mask' : 'skin' } : null;
}
function addFaceDecal(fh, kind) {
  if (!fh || !fh.uv) return;
  const uv = fh.uv;
  const hands_ = head.decals.filter((d) => d.kind === 'hand');
  if (kind === 'hand' && hands_.length >= 2) head.decals.splice(head.decals.indexOf(hands_[0]), 1);
  const size = rnd(0.8, 1.15) * (kind === 'cream' ? 1.9 : kind === 'hand' ? 1 : 1.35);
  head.decals.push({ surf: fh.surf, x: uv.x * 1024, y: (1 - uv.y) * 1024, rot: rnd(0, 6.28), kind, size, baseSize: size, seed: Math.random() * 100, born: performance.now() });
  if (head.decals.length > 14) head.decals.shift();
}

function stickSplat(partName, point, kind) {
  const g = meshes[partName];
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), new THREE.MeshStandardMaterial({ map: splatTex(kind, (Math.random() * 4) | 0), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.4 }));
  const local = g.worldToLocal(point.clone());
  const nrm_ = local.clone().setY(local.y * 0.3).normalize();
  m.position.copy(local).addScaledVector(nrm_, 0.012);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm_);
  m.rotateZ(rnd(0, 6.28));
  g.add(m);
  splats.push({ mesh: m, part: partName });
  const mine = splats.filter((s) => s.part === partName);
  if (mine.length > 5) { const old = mine[0]; old.mesh.parent.remove(old.mesh); splats.splice(splats.indexOf(old), 1); }
}
function wallSplat(point, normal, kind) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshStandardMaterial({ map: splatTex(kind, (Math.random() * 4) | 0), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.35 }));
  m.position.copy(point).addScaledVector(normal, 0.004);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  m.rotateZ(rnd(0, 6.28));
  m.receiveShadow = true;
  scene.add(m); splats.push({ mesh: m, part: 'world' });
  const ws = splats.filter((s) => s.part === 'world');
  if (ws.length > 30) { scene.remove(ws[0].mesh); splats.splice(splats.indexOf(ws[0]), 1); }
}

// ----------------------------------------------------------------- throwables
function throwAt(n) {
  raycaster.setFromCamera(n, camera);
  const h = raycastDummy(n);
  let target;
  if (h) target = h.point.clone();
  else { target = raycaster.ray.at(4, new THREE.Vector3()); }
  const start = new THREE.Vector3(0.18, -0.12, -0.35).applyMatrix4(camera.matrixWorld);
  const dist = start.distanceTo(target), T = clamp(dist / 9, 0.18, 0.5);
  const v = target.clone().sub(start).divideScalar(T); v.y += 0.5 * 9.82 * T;
  const w = weapon;
  const r = w.id === 'pie' ? 0.06 : w.id === 'egg' ? 0.035 : 0.045;
  const body = new CANNON.Body({ mass: 0.3, shape: new CANNON.Sphere(r), collisionFilterGroup: G_PROJ, collisionFilterMask: G_WORLD | G_DUMMY });
  body.position.set(start.x, start.y, start.z); body.velocity.set(v.x, v.y, v.z);
  body.angularVelocity.set(rnd(-10, 10), rnd(-10, 10), rnd(-10, 10));
  const mesh = handModels[w.id].clone(); mesh.visible = true; mesh.traverse((o) => { o.castShadow = true; });
  scene.add(mesh);
  const pr = { body, mesh, w, done: false };
  body.addEventListener('collide', (e) => onProjectileHit(pr, e));
  world.addBody(body); projectiles.push(pr);
  stats.thrown++;
  Sound.play('whoosh');
  // throwing motion
  handModels[w.id].visible = false;
  animateHand(hands.R, target, 0.08, 'push');
}
function onProjectileHit(pr, e) {
  if (pr.done) return;
  pr.done = true; toRemove.push(pr);
  const other = e.body;
  const c = e.contact;
  const pt = new THREE.Vector3();
  if (c.bi === pr.body) pt.set(c.bi.position.x + c.ri.x, c.bi.position.y + c.ri.y, c.bi.position.z + c.ri.z);
  else pt.set(c.bj.position.x + c.rj.x, c.bj.position.y + c.rj.y, c.bj.position.z + c.rj.z);
  const v = pr.body.velocity, dir = new THREE.Vector3(v.x, v.y, v.z).normalize();
  if (other.userData && other.userData.part) {
    applyHit(pr.w, other.userData.part, pt, dir, 1, null);
  } else {
    const label = other.userData && other.userData.label;
    const normal = label === 'floor' ? new THREE.Vector3(0, 1, 0) : label === 'left' ? new THREE.Vector3(1, 0, 0) : label === 'right' ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, 1);
    if (label === 'floor') pt.y = 0.001; if (label === 'back') pt.z = -2.2 + 0.001;
    wallSplat(pt, normal, pr.w.decal);
    Sound.play('splat');
    burst(pt, new THREE.Color(pr.w.color), 14, 'drop');
    popText(pick(pr.w.words), pt, pr.w.color, 0.75);
  }
}

// ----------------------------------------------------------------- collisions with floor / walls
function onPartCollide(e) {
  const other = e.body;
  if (other.mass !== 0 || !(other.userData && other.userData.label)) return;
  const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
  const b = e.target, now = performance.now();
  if (v > 2.6 && now - (b._lastThud || 0) > 160) {
    b._lastThud = now;
    const k = v / 2.6;
    Sound.play('thud', k);
    shake = Math.max(shake, Math.min(0.03, k * 0.008));
    const pt = new THREE.Vector3(b.position.x, Math.max(0.02, b.position.y - 0.1), b.position.z);
    burst(pt, new THREE.Color('#c9b8a8'), 8, 'dust');
    if (v > 4.2) { popText(pick(['THUD!', 'CRASH!', 'WHUMP!']), pt, '#ffb347', 0.8); drainRage(Math.min(4, k) * 0.5); }
  }
}

// ----------------------------------------------------------------- rage
function drainRage(amount) {
  if (depleted) return;
  rage = Math.max(0, rage - amount);
  const pct = rage / rageStart;
  [[0.75, 'KEEP GOING! 💪'], [0.5, 'HALFWAY THERE!'], [0.25, 'LET IT ALL OUT!']].forEach(([m, txt]) => {
    if (pct <= m && !milestones[m]) { milestones[m] = true; toast(txt); }
  });
  hooks.onRage && hooks.onRage(rage, rageStart, statusFor(rage));
  if (rage <= 0) knockout();
}
function statusFor(r) {
  if (r <= 0) return 'ZEN 🧘';
  if (r > 80) return 'Volcanic 🌋';
  if (r > 60) return 'Fuming 😡';
  if (r > 40) return 'Simmering 😤';
  if (r > 20) return 'Cooling off 😮‍💨';
  return 'Almost zen 😌';
}
function knockout() {
  depleted = true; faceDirty = true;
  toast('K.O.!  RAGE RELEASED 🎉');
  Sound.play('cheer');
  slowmo = 1.6; koTimer = 3.4; springOn = false;
  parts.chest.applyImpulse(new CANNON.Vec3(rnd(-6, 6), 10, -14), new CANNON.Vec3(0, 0.1, 0));
  const cols = ['#ff3b3b', '#ffd23f', '#7ee8c6', '#4fc3f7', '#ff8a00', '#c77dff'];
  for (let i = 0; i < 160; i++) {
    const p = spawnParticle('square', new THREE.Color(pick(cols)));
    if (!p) break;
    p.pos.set(rnd(-2.5, 2.5), rnd(2.6, 4), rnd(-1.8, 0.8)); p.vel.set(rnd(-0.3, 0.3), rnd(-1.5, -0.5), rnd(-0.3, 0.3));
    p.life = p.max = rnd(3.5, 5.5); p.size = rnd(0.03, 0.05); p.g = -0.6; p.drag = 0.98;
  }
  hooks.onDepleted && hooks.onDepleted();
}

function scream(level) {
  if (!running || level < 0.12) return;
  if (Math.random() < 0.02) screamDir = -screamDir;
  const f = level * 260;
  for (const b of partList) b.applyForce(new CANNON.Vec3(screamDir * f * 0.25 * b.mass / 5, f * 0.1 * b.mass / 5, -f * b.mass / 5), new CANNON.Vec3(0, 0, 0));
  drainRage(level * 0.35);
  if (Math.random() < level * 0.3) burst(new THREE.Vector3(rnd(-0.4, 0.4), rnd(0.8, 1.6), 0.6), new THREE.Color('#ff8a00'), 6, 'dust');
  if (Math.random() < level * 0.12) popText('A' + 'A'.repeat(2 + ((level * 8) | 0)) + 'H!', new THREE.Vector3(rnd(-0.8, 0.8), rnd(1, 1.9), 0.3), '#ff8a00', 0.7 + level);
  shake = Math.max(shake, level * 0.02);
}

// ====================================================================== fx: particles, text, flash
function spawnParticle(kind, color) {
  let p = spritePool.find((q) => !q.alive);
  if (!p) {
    if (spritePool.length > 400) return null;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, transparent: true }));
    scene.add(sp); p = { sprite: sp, pos: new THREE.Vector3(), vel: new THREE.Vector3() }; spritePool.push(p);
  }
  p.alive = true; p.kind = kind; p.sprite.visible = true;
  p.sprite.material.map = spriteTex(kind === 'spark' || kind === 'dust' ? 'soft' : kind === 'drop' ? 'circle' : kind);
  p.sprite.material.color.copy(color); p.sprite.material.rotation = rnd(0, 6.28); p.sprite.material.needsUpdate = true;
  p.drag = 0.94; p.g = 9.8;
  return p;
}
function burst(point, color, n, kind) {
  for (let i = 0; i < n; i++) {
    const p = spawnParticle(kind, color); if (!p) return;
    p.pos.copy(point);
    const sp = kind === 'feather' ? rnd(0.4, 1.4) : kind === 'dust' ? rnd(0.2, 0.7) : rnd(1.2, 3.8);
    p.vel.set(rnd(-1, 1), rnd(-0.4, 1.2), rnd(-0.3, 1)).normalize().multiplyScalar(sp);
    p.life = p.max = kind === 'feather' ? rnd(1.2, 2.2) : kind === 'dust' ? rnd(0.5, 0.9) : rnd(0.3, 0.7);
    p.size = kind === 'star' ? rnd(0.04, 0.07) : kind === 'feather' ? rnd(0.04, 0.06) : kind === 'dust' ? rnd(0.08, 0.16) : kind === 'spark' ? rnd(0.025, 0.05) : rnd(0.015, 0.03);
    p.g = kind === 'feather' ? 0.6 : kind === 'dust' ? -0.4 : 9.8;
    p.drag = kind === 'feather' ? 0.93 : 0.97;
  }
}
function updateParticles(dt) {
  for (const p of spritePool) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; p.sprite.visible = false; continue; }
    p.vel.y -= p.g * dt; p.vel.multiplyScalar(Math.pow(p.drag, dt * 60));
    if (p.kind === 'feather' || p.kind === 'square') p.vel.x += Math.sin(p.life * 5 + p.size * 100) * dt * 0.8;
    p.pos.addScaledVector(p.vel, dt);
    if (p.pos.y < 0.005) { p.pos.y = 0.005; p.vel.y *= -0.2; p.vel.x *= 0.6; p.vel.z *= 0.6; }
    const a = clamp(p.life / p.max, 0, 1);
    p.sprite.position.copy(p.pos);
    p.sprite.material.opacity = p.kind === 'square' ? Math.min(1, p.life) : p.kind === 'dust' ? a * 0.5 : a;
    p.sprite.material.rotation += dt * 3;
    const grow = p.kind === 'dust' ? 1.6 - a : 1;
    p.sprite.scale.set(p.size * grow, p.size * grow * (p.kind === 'square' ? Math.abs(Math.sin(p.life * 6)) + 0.2 : 1), 1);
  }
}
function toScreen(v) {
  const p = v.clone().project(camera);
  return [(p.x * 0.5 + 0.5) * canvas.clientWidth, (-p.y * 0.5 + 0.5) * canvas.clientHeight];
}
function popText(text, worldPos, color, scale = 1) {
  const [x, y] = toScreen(worldPos.clone().add(new THREE.Vector3(0, 0.12, 0)));
  const el = document.createElement('div');
  el.className = 'pop'; el.textContent = text;
  el.style.left = clamp(x + rnd(-20, 20), 70, canvas.clientWidth - 70) + 'px';
  el.style.top = clamp(y, 90, canvas.clientHeight - 150) + 'px';
  el.style.setProperty('--c', color); el.style.setProperty('--s', scale); el.style.setProperty('--r', rnd(-14, 14) + 'deg');
  fxLayer.appendChild(el);
  setTimeout(() => el.remove(), 800);
  while (fxLayer.children.length > 8) fxLayer.firstChild.remove();
}
function flash(a) { flashEl.style.transition = 'none'; flashEl.style.opacity = a; requestAnimationFrame(() => { flashEl.style.transition = 'opacity .25s'; flashEl.style.opacity = 0; }); }
function toast(t) { hooks.onToast && hooks.onToast(t); }
function say(text, dur) { bubble = { text, t: 0, dur }; bubbleEl.textContent = text; bubbleEl.classList.remove('show'); void bubbleEl.offsetWidth; bubbleEl.classList.add('show'); }

// ====================================================================== loop
function loop(t) {
  if (!running) return;
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  update(dt, t / 1000);
  renderer.render(scene, camera);
  raf = requestAnimationFrame(loop);
}

function update(dt, time) {
  if (hitStop > 0) hitStop -= dt;
  else {
    const scale = slowmo > 0 ? 0.3 : 1;
    world.step(1 / 90, dt * scale, 6);
  }
  if (slowmo > 0) slowmo -= dt;
  if (koTimer > 0) {
    koTimer -= dt;
    if (koTimer <= 0) { springOn = true; Sound.play('bonk'); say(pick(["I'm okay!", 'Still standing… barely', 'Okay, you win 🏳️']), 2.2); }
  }
  for (const pr of toRemove) { world.removeBody(pr.body); scene.remove(pr.mesh); projectiles.splice(projectiles.indexOf(pr), 1); }
  toRemove = [];
  for (const pr of projectiles) {
    pr.mesh.position.copy(pr.body.position); pr.mesh.quaternion.copy(pr.body.quaternion);
    if (pr.body.position.y < -1 || pr.body.position.z < -3) { pr.done = true; toRemove.push(pr); }
  }
  // safety: if the ragdoll explodes out of the room, put it back
  for (const b of partList) if (!isFinite(b.position.y) || b.position.y < -1 || b.position.y > 8 || Math.abs(b.position.x) > 4) { resetPose(); break; }

  // sync meshes
  for (const [n, b] of Object.entries(parts)) { meshes[n].position.copy(b.position); meshes[n].quaternion.copy(b.quaternion); }
  // spring
  const p = parts.pelvis, bottom = tmpV.set(0, -0.1, 0).applyQuaternion(meshes.pelvis.quaternion).add(meshes.pelvis.position);
  springMesh.visible = springOn;
  if (springOn) {
    const base = tmpV2.set(0, 0.09, 0), d = bottom.clone().sub(base), len = d.length();
    springMesh.position.copy(base); springMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    springMesh.scale.set(1, Math.max(0.05, len), 1);
  }

  updateHead(dt, time);
  updateHands(dt, time);
  updateParticles(dt);

  // combo / taunts / bubble
  if (stats.comboTimer > 0) { stats.comboTimer -= dt; if (stats.comboTimer <= 0) { stats.combo = 0; hooks.onCombo && hooks.onCombo(0); } }
  idleTaunt += dt;
  if (idleTaunt > 5.5 && !depleted) { idleTaunt = 0; say(pick(TAUNTS), 1.8); }
  if (bubble) {
    bubble.t += dt;
    const [x, y] = toScreen(meshes.head.position.clone().add(new THREE.Vector3(0, 0.2, 0)));
    bubbleEl.style.transform = `translate(${x + 40}px, ${y - 30}px)`;
    if (bubble.t > bubble.dur) { bubble = null; bubbleEl.classList.remove('show'); }
  }

  // camera shake + gentle breathing sway
  shake *= Math.pow(0.0015, dt); if (shake < 0.0005) shake = 0;
  camera.position.set(camBase.x + rnd(-shake, shake) + Math.sin(time * 0.5) * 0.01, camBase.y + rnd(-shake, shake) + Math.sin(time * 0.8) * 0.006, camBase.z);
  camera.lookAt(camLook);
}

function updateHead(dt, time) {
  // squash & stretch
  const sq = head.squish;
  sq.v += (-sq.a * 260 - sq.v * 14) * dt; sq.a += sq.v * dt;
  head.inner.scale.set(1 + sq.a * 0.3, 1 - sq.a * 0.26, 1 + sq.a * 0.2);
  // jelly dents + facial expressions (vertex deformation)
  for (const d of head.dents) d.t += dt;
  head.dents = head.dents.filter((d) => d.t < 1.4);
  const ex = head.expr;
  ex.winceT = Math.max(0, ex.winceT - dt); ex.wince = ex.winceT > 0.2 ? 1 : ex.winceT / 0.2;
  ex.jawT = Math.max(0, (ex.jawT || 0) - dt);
  const jawTarget = koTimer > 0 ? 0.7 : ex.jawT > 0 ? 0.5 : 0;
  ex.jaw += (jawTarget - ex.jaw) * Math.min(1, dt * 14);
  ex.nextBlink -= dt;
  if (ex.nextBlink <= 0) { ex.blinkT = 0; ex.nextBlink = rnd(2.2, 5.5); }
  if (ex.blinkT >= 0) { ex.blinkT += dt; ex.blink = Math.sin(clamp(ex.blinkT / 0.17, 0, 1) * Math.PI); if (ex.blinkT > 0.17) { ex.blinkT = -1; ex.blink = 0; } }
  deform(head.mesh, false);
  if (head.mask) deform(head.mask, true);
  // expression for the cartoon face
  if (!faceImg) {
    const want = depleted || performance.now() - lastHitAt < 450 ? 'hit' : dizzy > 0 ? 'dizzy' : 'smug';
    if (want !== expression) { expression = want; faceDirty = true; }
  }
  dizzy = Math.max(0, dizzy - dt);
  bruise = Math.max(0, bruise - dt * 0.004);
  faceTimer += dt;
  if (faceTimer > 1.5) { faceTimer = 0; if (head.decals.length || bruise > 0.02) faceDirty = true; }
  if (faceDirty) paintFace();
  // dizzy stars orbit
  head.stars.visible = dizzy > 0;
  if (dizzy > 0) head.stars.children.forEach((s, i) => { const a = time * 4 + i * Math.PI / 2; s.position.set(Math.cos(a) * 0.17, 0.2 + Math.sin(a * 2) * 0.015, Math.sin(a) * 0.17); });
  head.stars.quaternion.copy(meshes.head.quaternion).invert();
}

const exprBuf = { arr: null };
function deform(mesh, withExpr) {
  const ud = mesh.userData, g = mesh.geometry, pos = g.attributes.position;
  let active = head.dents.length > 0;
  let off = null;
  if (withExpr) {
    if (!exprBuf.arr || exprBuf.arr.length !== ud.rest.length) exprBuf.arr = new Float32Array(ud.rest.length);
    if (exprOffsets(exprBuf.arr) > 0.001) { off = exprBuf.arr; active = true; }
  }
  if (!active) { if (ud.dirty) { pos.array.set(ud.rest); pos.needsUpdate = true; g.computeVertexNormals(); ud.dirty = false; } return; }
  ud.dirty = true;
  const rest = ud.rest, rn = ud.restN, R2 = 0.055 * 0.055 * 2;
  for (let i = 0; i < pos.count; i++) {
    let bx = rest[i * 3], by = rest[i * 3 + 1], bz = rest[i * 3 + 2];
    if (off) { bx += off[i * 3]; by += off[i * 3 + 1]; bz += off[i * 3 + 2]; }
    let d = 0;
    for (const dn of head.dents) {
      const dx = bx - dn.p.x, dy = by - dn.p.y, dz = bz - dn.p.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > R2 * 4) continue;
      d -= dn.amp * Math.exp(-d2 / R2) * Math.exp(-dn.t * 5) * Math.cos(dn.t * 26);
    }
    pos.setXYZ(i, bx + rn[i * 3] * d, by + rn[i * 3 + 1] * d, bz + rn[i * 3 + 2] * d);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
}

function autoHit() {
  if (!running || weapon.type === 'grab') return;
  const name = Math.random() < 0.5 ? 'head' : pick(['chest', 'pelvis', 'uArmL', 'uArmR', 'head']);
  const b = parts[name];
  const pt = new THREE.Vector3(b.position.x + rnd(-0.04, 0.04), b.position.y + rnd(-0.04, 0.04), b.position.z + 0.1);
  const n = new THREE.Vector2(); const pr = pt.clone().project(camera); n.set(pr.x, pr.y);
  if (weapon.type === 'throw') return throwAt(n);
  const h = raycastDummy(n);
  if (h) strike(h, null, 1);
}

window.Game3D = {
  WEAPONS, init, start, resume, stop, reset, setWeapon, scream, autoHit,
  get stats() { return stats; }, get rage() { return rage; }, get rageStart() { return rageStart; },
};
export default window.Game3D;
