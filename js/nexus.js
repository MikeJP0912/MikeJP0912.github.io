// 03 "Revitalized Urban Green Nexus" — the disused Nanjing West Railway, scroll-driven story.
// Model: assets/models/nexus.glb, from p3site.3dm (read-only), built by Portfolio/nexus_build/bl_export.py:
// meshes named group__key (ground__*, context__city, west|nexus|east__bld|glass|facade|roof|red).
// Zones: assets/models/nexus.json, the portfolio's zone outlines (Rhino layer 分析图线, drawn on the Make2D copy of the
// plan and moved back onto the model: -20709, -1351).
// Coordinates: three.js x = Rhino X - 1100, y = Rhino Z, z = -(Rhino Y - 1300): the corridor's middle at the origin.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { placeTags, numberTags } from './tags.js?v=1';

const section = document.getElementById('nexus');
const canvas = document.getElementById('nexusCanvas');
const labelsEl = document.getElementById('nexusLabels');
const loadingEl = document.getElementById('nexusLoading');
const pctEl = document.getElementById('nexusPct');
const barEl = document.getElementById('nexusBar');
const fadeEl = document.getElementById('nexusFade');
const caps = [...section.querySelectorAll('.cap')];
const sheets = [...section.querySelectorAll('.rt-sheet')];
const chaps = [...section.querySelectorAll('.chap')];
const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;

const CX = 1100, CY = 1300;
const r2t = (X, Y, Z = 0) => new THREE.Vector3(X - CX, Z, -(Y - CY)); // Rhino plan point -> scene

// ---------- scenes (one scroll stop each; u = scene index) ----------
// A change of scene is a camera move, except between the sheets in DIRECT: a sheet fades out, the model turns into the next view, the next sheet fades in.
// Under a drawing the camera sits on that drawing's own view (reg:), so the model lines up with it before it appears.
const SCENES = [
  { view: 'title' },   // 0 title over the finished corridor
  { view: 'map' },     // 1 location, today, history (sheet): the plan zooms out to the city map, the site on its place in it
  { view: 'site' },    // 2 the disused line today: no new buildings, the tracks in red
  { view: 'site' },    // 3 structure: the four areas on the ground
  { view: 'site' },    // 4 the design grows
  { view: 'west' },    // 5 section 1 & 2: the riverside
  { view: 'east' },    // 6 section 3 & 4: the gateway
  { view: 'net' },     // 7 blue-green network (sheet, a plan drawn on the model's coordinates)
  { view: 'walk' },    // 8 walkable reach (sheet)
  { view: 'height' },  // 9 building heights (sheet)
  { view: 'close' },   // 10 toolkit (sheet)
  { view: 'mp' },      // 11 masterplan (sheet)
  { view: 'axw' },     // 12 axonometric, west (sheet)
  { view: 'axe' },     // 13 axonometric, east (sheet)
];
const N = SCENES.length - 1;
section.style.setProperty('--story-length', Math.round(100 * (N + 1)) + 'vh');

// ---------- materials: the portfolio's axonometric palette (white massing, pale ground, soft greens, cyan water) ----------
const PAPER = 0xf5f5f2, RED = 0xe8414f;
const COL = {
  base: 0xe8e7e2, water: 0xb9e1f0, green: 0xb4d98c, grass: 0x9fcd77, plot: 0xf1e0a8, hard: 0xe9d5b5, rail: 0x8f8f93,
  city: 0xfbfaf7, bld: 0xf8f7f3, facade: 0xf4f3ee, glass: 0xcfe0ea, roof: 0xd38a4c, red: RED,
};
const OLD = new THREE.Color(COL.base); // ground before the design: the new greens and squares read as plain ground
const DESIGN_GROUND = ['green', 'grass', 'plot', 'hard'];
// the context pales into the paper towards the edge of the model's city (a box around the corridor)
const FADE = { uFade: { value: new THREE.Vector2(2050, 900) }, uPaper: { value: new THREE.Color(PAPER) } };
function fading(m) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, FADE);
    sh.vertexShader = 'varying vec2 vFadeP;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vFadeP = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = 'varying vec2 vFadeP; uniform vec2 uFade; uniform vec3 uPaper;\n' + sh.fragmentShader.replace('#include <fog_fragment>',
      '#include <fog_fragment>\n float e = max(abs(vFadeP.x) - uFade.x, abs(vFadeP.y) - uFade.y);\n gl_FragColor.rgb = mix(gl_FragColor.rgb, uPaper, smoothstep(-250.0, 250.0, e));');
  };
  return m;
}
const LIFT = { base: 0, water: 0.15, green: 0.3, grass: 0.4, plot: 0.35, hard: 0, rail: 0.5 };
const MATS = {};
function mat(key) {
  if (MATS[key]) return MATS[key];
  let m;
  if (key === 'glass') m = new THREE.MeshStandardMaterial({ color: COL.glass, roughness: 0.15, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  else m = new THREE.MeshStandardMaterial({ color: COL[key] ?? COL.bld, roughness: key === 'water' ? 0.5 : 0.92, metalness: 0, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  m.userData.col = new THREE.Color(COL[key] ?? COL.bld);
  if (['base', 'water', 'city', 'green', 'grass', 'rail'].includes(key)) fading(m);
  return (MATS[key] = m);
}
const EDGE = new THREE.LineBasicMaterial({ color: 0x55555a, transparent: true, opacity: 0.42, depthWrite: false });
const CTX_EDGE = fading(new THREE.LineBasicMaterial({ color: 0x8a8a8e, transparent: true, opacity: 0.28, depthWrite: false }));

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.setClearColor(PAPER, 1);
const scene = new THREE.Scene();
scene.background = new THREE.Color(PAPER);
scene.fog = new THREE.Fog(PAPER, 3000, 9000);
const camera = new THREE.PerspectiveCamera(28, 1, 5, 20000);
scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 1.55));
const sun = new THREE.DirectionalLight(0xfff4e6, 2.2);
sun.position.set(-900, 1100, 700); // from the south-west
sun.castShadow = true;
sun.shadow.mapSize.set(isSmall ? 2048 : 4096, isSmall ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -2300, right: 2300, top: 1300, bottom: -1300, near: 10, far: 4000 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.8; sun.shadow.intensity = 0.5;
scene.add(sun); scene.add(sun.target);

const world = new THREE.Group(); scene.add(world);
const ground = new THREE.Group(), context = new THREE.Group(), zoneG = new THREE.Group();
const design = { west: new THREE.Group(), nexus: new THREE.Group(), east: new THREE.Group() };
world.add(ground, context, zoneG, ...Object.values(design));

// ---------- ribbon: flat stroked paths on the ground (zone outlines) ----------
function ribbonMat(color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uColor: { value: new THREE.Color(color) }, uReveal: { value: 0 }, uOpacity: { value: 0 }, uLen: { value: 1 } },
    vertexShader: `attribute float aS; varying float vS;
      void main() { vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uReveal, uOpacity, uLen; varying float vS;
      void main() { if (vS > uReveal * uLen + 0.01) discard; gl_FragColor = vec4(uColor, uOpacity); }`,
  });
}
function ribbon(pts, y, w, m) {
  const P = [], S = [], idx = [];
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    if (i) s += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    P.push(x - tz * w / 2, y, z + tx * w / 2, x + tz * w / 2, y, z - tx * w / 2); S.push(s, s);
    if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1));
  g.setIndex(idx);
  m.uniforms.uLen.value = s;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
  return mesh;
}
// the four areas of the portfolio's structure diagram (结构1), plus the connection through the West Nexus
const ZONES = [
  { k: 'eco', c: 0x7fcb8c }, { k: 'residential', c: 0xe9b824 }, { k: 'recreation', c: 0x8a35b8 },
  { k: 'historical', c: 0xd6218a }, { k: 'nexus', c: 0xf08a3c },
];
const zoneParts = []; // { fill, line }
const railLines = []; // the disused line as a red band: the spine and the two branches into the old yard
function buildZones(data) {
  for (const k of ['spine', 'north', 'south']) {
    const pts = data.rails?.[k]; if (!pts) continue;
    // the branches are drawn from the junction westward, so all three grow out of the same point
    const seq = k === 'spine' ? pts : [...pts].reverse();
    const m = ribbon(seq.map(([X, Y]) => { const v = r2t(X, Y); return [v.x, v.z]; }), 1.6, 16, ribbonMat(RED));
    m.renderOrder = 4; world.add(m); railLines.push(m);
  }
  ZONES.forEach(({ k, c }, i) => {
    const pts = data.zones[k]; if (!pts) return;
    const shape = new THREE.Shape(pts.map(([X, Y]) => new THREE.Vector2(X - CX, Y - CY)));
    const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2);
    const fm = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2 - i, polygonOffsetUnits: -2 - i });
    const fill = new THREE.Mesh(g, fm); fill.position.y = 0.8 + i * 0.05; fill.renderOrder = 2;
    const line = ribbon(pts.map(([X, Y]) => { const v = r2t(X, Y); return [v.x, v.z]; }), 1.2 + i * 0.05, 7, ribbonMat(c));
    line.renderOrder = 3;
    zoneG.add(fill, line); zoneParts.push({ fill, line });
  });
}

// ---------- load ----------
const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
const loader = new GLTFLoader().setDRACOLoader(draco);
let loaded = 0;
const NEED = 2;
const greenGeoms = [];
loader.load('assets/models/nexus.glb', gltf => {
  const list = []; gltf.scene.traverse(o => { if (o.isMesh) list.push(o); });
  for (const o of list) {
    const name = o.name.includes('__') ? o.name : o.parent?.name || '';
    const [group, key] = name.split('__');
    o.updateWorldMatrix(true, false);
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    const m = new THREE.Mesh(g, mat(key));
    if (group === 'ground') {
      m.position.y = LIFT[key] ?? 0; m.receiveShadow = true; m.castShadow = key === 'hard';
      ground.add(m);
      if (key === 'green' || key === 'grass') greenGeoms.push(g);
    } else if (group === 'context') {
      m.castShadow = true; m.receiveShadow = true;
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), CTX_EDGE));
      context.add(m);
    } else if (design[group]) {
      m.castShadow = key !== 'glass'; m.receiveShadow = true;
      if (key === 'bld' || key === 'red') m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), EDGE));
      design[group].add(m);
    }
  }
  plantTrees();
  done();
}, ev => { if (ev.total) pctEl.textContent = Math.min(100, Math.round(ev.loaded / ev.total * 100)) + '%'; },
err => { loadingEl.textContent = 'Model failed to load'; console.error(err); });
fetch('assets/models/nexus.json').then(r => r.json()).then(d => { buildZones(d); done(); })
  .catch(e => { console.warn('zones', e); done(); });
function done() {
  if (++loaded < NEED) return;
  loadingEl.classList.add('done');
  resize(); needsRender = true;
}

// ---------- trees on the new green: low-poly crowns scattered over the green ground, area-weighted ----------
const trees = new THREE.Group(); world.add(trees);
let tseed = 7; const trand = () => ((tseed = (tseed * 16807) % 2147483647) / 2147483647);
function plantTrees() {
  const tris = []; let total = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const g of greenGeoms) {
    const p = g.attributes.position, ix = g.index;
    const n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const i0 = ix ? ix.getX(i) : i, i1 = ix ? ix.getX(i + 1) : i + 1, i2 = ix ? ix.getX(i + 2) : i + 2;
      a.fromBufferAttribute(p, i0); b.fromBufferAttribute(p, i1); c.fromBufferAttribute(p, i2);
      const ar = Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2;
      if (ar < 1) continue;
      total += ar; tris.push([a.clone(), b.clone(), c.clone(), total]);
    }
  }
  if (!tris.length) return;
  const count = Math.min(isSmall ? 1800 : 3600, Math.round(total / 260));
  const crown = new THREE.IcosahedronGeometry(3.4, 0); crown.scale(1, 0.9, 1); crown.translate(0, 7.2, 0);
  const trunk = new THREE.CylinderGeometry(0.25, 0.35, 5, 5); trunk.translate(0, 2.5, 0);
  const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
  const tm = new THREE.MeshStandardMaterial({ color: 0x8f8574, roughness: 0.9 });
  const C = new THREE.InstancedMesh(crown, cm, count), T = new THREE.InstancedMesh(trunk, tm, count);
  const GREENS = [0x6f9a4a, 0x7fae55, 0x5f8a42, 0x8fb862, 0xa3c46e].map(x => new THREE.Color(x));
  const D = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const r = trand() * total;
    let lo = 0, hi = tris.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tris[mid][3] < r) lo = mid + 1; else hi = mid; }
    const [A, B, Cc] = tris[lo]; let s = trand(), t = trand(); if (s + t > 1) { s = 1 - s; t = 1 - t; }
    D.position.set(A.x + (B.x - A.x) * s + (Cc.x - A.x) * t, 0.4, A.z + (B.z - A.z) * s + (Cc.z - A.z) * t);
    const k = 0.75 + trand() * 0.6; D.scale.set(k, k * (0.85 + trand() * 0.3), k); D.rotation.set(0, trand() * 6.283, 0); D.updateMatrix();
    C.setMatrixAt(i, D.matrix); T.setMatrixAt(i, D.matrix); C.setColorAt(i, GREENS[Math.floor(trand() * GREENS.length)]);
  }
  for (const m of [C, T]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); trees.add(m); }
}

// ---------- labels: the places named on the portfolio's two axonometrics (Rhino plan points, 0 = ground) ----------
const TAGS = [
  // section 1 & 2 (scene 5)
  { k: 'nx.t.community', at: [-470, 1650, 30], s: 5 }, { k: 'nx.t.wetland', at: [-530, 1440, 4], s: 5 },
  { k: 'nx.t.riverside', at: [-790, 1300, 72], s: 5 }, { k: 'nx.t.museum', at: [-690, 1090, 25], s: 5 },
  { k: 'nx.t.corridor', at: [-955, 1420, 4], s: 5 }, { k: 'nx.t.creative', at: [-230, 1330, 20], s: 5 },
  
  // the link, then section 3 & 4 (scene 6)
  { k: 'nx.t.verdant', at: [480, 1325, 4], s: 6, wide: true }, { k: 'nx.t.westnexus', at: [1000, 1255, 40], s: 6 },
  { k: 'nx.t.revival', at: [1450, 1170, 4], s: 6 }, { k: 'nx.t.market', at: [1650, 1110, 14], s: 6 },
  { k: 'nx.t.harmonia', at: [1640, 1290, 50], s: 6 }, { k: 'nx.t.harmonia', at: [1810, 930, 80], s: 6 },
  { k: 'nx.t.horizons', at: [1990, 1260, 60], s: 6 }, { k: 'nx.t.gateway', at: [2230, 1040, 90], s: 6 },
  { k: 'nx.t.interchange', at: [2050, 760, 28], s: 6 }, { k: 'nx.t.greenway', at: [2650, 960, 4], s: 6 },
];
for (const t of TAGS) {
  t.el = document.createElement('div'); t.el.className = 'tag'; t.p = r2t(...t.at);
  labelsEl.appendChild(t.el);
}
for (const s of [5, 6]) { // numbers run west to east
  const card = numberTags(TAGS.filter(t => t.s === s).sort((a, b) => a.at[0] - b.at[0]));
  card.dataset.k = s; section.querySelector('.captions').append(card); caps.push(card);
}

// ---------- post: ambient occlusion (desktop) ----------
let composer = null;
if (!isSmall) {
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const gtao = new GTAOPass(scene, camera, 1, 1);
    const gtaoSize = gtao.setSize.bind(gtao);
    gtao.setSize = (w, h) => gtaoSize(Math.ceil(w / 2), Math.ceil(h / 2));
    gtao.updateGtaoMaterial({ radius: 14, distanceExponent: 1.4, thickness: 6, scale: 1.1, samples: 8 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
    gtao.blendIntensity = 0.65;
    composer.addPass(gtao);
    composer.addPass(new OutputPass());
  } catch (e) { console.warn('AO disabled', e); composer = null; }
}

// ---------- camera: one heading for every model scene (as the portfolio's axonometrics), distance from a fit box ----------
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp01 = v => Math.min(1, Math.max(0, v));
const ramp = (p, a, b) => ease(clamp01((p - a) / (b - a)));
const v3 = a => new THREE.Vector3(...a);
const yp = d => { const v = v3(d).normalize(); return [Math.atan2(v.x, v.z), Math.asin(v.y)]; };
const VIEW = [-0.38, 0.9, 1.0]; // from the south-south-west, ~40 deg down: the line rises to the right, the Yangtze on the left
const BOX = {
  site: new THREE.Box3(r2t(-1080, 2080, 0), r2t(3000, 760, 60)),
  west: new THREE.Box3(r2t(-1060, 1880, 0), r2t(260, 1000, 60)),
  east: new THREE.Box3(r2t(700, 1460, 0), r2t(2950, 720, 90)),
  close: new THREE.Box3(r2t(1380, 1380, 0), r2t(2150, 860, 80)),
};
// Drawings on the model's coordinates (found by matching their water, tracks and interchange to the model's).
// Plans, north up: X0 / Y1 = Rhino X at the image's left edge and Rhino Y at its top edge, ppm = image pixels per metre.
// Axonometrics, parallel: screen right = plan (cos psi, sin psi), phi = elevation;
// pixel = ppm * (X cos psi + Y sin psi, -(sin phi (-X sin psi + Y cos psi) + cos phi Z)) + (ox, oy).
const AN = { W: 3000, H: 995, ppm: 3000 / 4400, X0: -1250, Y1: 2080 }; // nexus_build/analysis.py's window
const REG = {
  map:    { sel: 'mapping', W: 2400, H: 1698, ppm: 0.14377, X0: -6672.4, Y1: 5295.6 },
  net:    { sel: 'an_network', ...AN },
  walk:   { sel: 'an_walk', ...AN },
  height: { sel: 'an_height', ...AN },
  mp:     { sel: 'masterplan', W: 3000, H: 1537, ppm: 0.71984, X0: -1309.49, Y1: 2339.26 },
  axw:    { sel: 'axon_west', W: 3000, H: 1926, ppm: 1.41938, psi: -34, phi: 32, ox: 2415.93, oy: 1942.06 },
  axe:    { sel: 'axon_east', W: 3000, H: 1926, ppm: 1.94237, psi: -34, phi: 34, ox: -244.11, oy: 3154.21 },
};
const VIEWS = {
  title: { dir: VIEW, box: 'site', m: 1.25, oy: 0.12 },
  site:  { dir: VIEW, box: 'site', m: 0.9, ox: 0.08, oy: -0.04 }, // ox: + = model moves right, clear of the caption
  west:  { dir: VIEW, box: 'west', m: 0.86, ox: 0.16 },
  east:  { dir: VIEW, box: 'east', m: 0.9, ox: 0.12 },
  close: { dir: [-0.62, 0.62, 1.0], box: 'close', m: 1.0 },
};
for (const k in REG) VIEWS[k] = { reg: k };
let baseFov = 28;
const corner = new THREE.Vector3();
const PLAN = yp([0, 1, 0.0001]); // straight down, north up
function planView() {
  const k0 = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  const b = BOX.site, tgt = b.getCenter(new THREE.Vector3()); tgt.y = 0;
  const w = b.max.x - b.min.x, h = b.max.z - b.min.z;
  return { yaw: PLAN[0], pitch: PLAN[1], dist: Math.max(h / 2 / (0.9 * k0), w / 2 / (0.95 * k0 * camera.aspect)), tgt };
}
// the camera that puts the model exactly under a drawing as the sheet lays it out (object-fit: contain)
const regCache = {};
function regView(key) {
  if (regCache[key]) return regCache[key];
  const r = REG[key];
  const img = section.querySelector(`.rt-sheet img[src*="${r.sel}"]`);
  const cr = canvas.getBoundingClientRect(), b = img?.getBoundingClientRect();
  if (!b || !b.width || !b.height) return planView();
  const f = Math.min(b.width / r.W, b.height / r.H);
  const cl = b.left + (b.width - r.W * f) / 2 - cr.left, ct = b.top + (b.height - r.H * f) / 2 - cr.top;
  const px = (cr.width / 2 - cl) / f, py = (cr.height / 2 - ct) / f; // the canvas centre, in image pixels
  const k0 = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  const dist = cr.height / 2 / (f * r.ppm) / k0;
  let v;
  if (r.psi === undefined) v = { yaw: PLAN[0], pitch: PLAN[1], dist, tgt: r2t(r.X0 + px / r.ppm, r.Y1 - py / r.ppm, 0) };
  else {
    const ps = THREE.MathUtils.degToRad(r.psi), ph = THREE.MathUtils.degToRad(r.phi);
    const uc = (px - r.ox) / r.ppm, w = -((py - r.oy) / r.ppm) / Math.sin(ph);
    v = { yaw: ps, pitch: ph, dist, tgt: r2t(uc * Math.cos(ps) - w * Math.sin(ps), uc * Math.sin(ps) + w * Math.cos(ps), 0) };
  }
  return (regCache[key] = v);
}
const clearReg = () => { for (const k in regCache) delete regCache[k]; needsRender = true; };
section.querySelectorAll('.rt-sheet img').forEach(im => im.addEventListener('load', clearReg));
document.addEventListener('langchange', () => requestAnimationFrame(clearReg));
// phones: the first sheet shows one part at a time
const one = section.querySelector('.nx-one'), tabs = [...section.querySelectorAll('.nx-tabs button')];
tabs.forEach(b => b.addEventListener('click', () => {
  one.dataset.tab = b.dataset.tab; tabs.forEach(x => x.setAttribute('aria-pressed', x === b)); clearReg();
}));
function frameView(v) {
  if (v.reg) return regView(v.reg);
  const k0 = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  const [yaw, pitch] = yp(v.dir);
  const dir = new THREE.Vector3(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
  const fwd = dir.clone().negate();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd);
  const box = BOX[v.box], tgt = box.getCenter(new THREE.Vector3());
  let d = 0;
  for (let c = 0; c < 8; c++) {
    corner.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z).sub(tgt);
    const zf = corner.dot(fwd);
    d = Math.max(d, Math.abs(corner.dot(right)) / (v.m * k0 * camera.aspect) - zf, Math.abs(corner.dot(up)) / (v.m * 0.9 * k0) - zf);
  }
  if (v.oy) tgt.addScaledVector(up, v.oy * d * k0 * 2);
  if (v.ox && camera.aspect > 1.2) tgt.addScaledVector(right, -v.ox * d * k0 * camera.aspect);
  return { yaw, pitch, dist: d, tgt };
}
const HAS_SHEET = new Set(sheets.map(s => +s.dataset.k));
// between two model scenes the camera moves over the whole step; next to a sheet it moves only while no sheet covers it
const MOVE = [0.28, 0.72], SHEET_IN = [-0.3, -0.04], SHEET_OUT = [0.04, 0.3];
// sheets that change straight into the next one, with no model in between: the next sheet fades in over this one
const DIRECT = new Set([7, 8, 9, 10, 11, 12]), DIRECT_IN = [0.2, 0.8]; // every drawing from 7 blue-green network to 13 axonometric, east
function viewAt(u) {
  const i = Math.min(N - 1, Math.floor(u));
  const t = HAS_SHEET.has(i) || HAS_SHEET.has(i + 1) ? ramp(u - i, ...MOVE) : ease(clamp01(u - i));
  const a = frameView(VIEWS[SCENES[i].view]), b = frameView(VIEWS[SCENES[i + 1].view]);
  if (t <= 0) return a;
  let dy = b.yaw - a.yaw; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI;
  // pan in step with the zoom, so the model stays in the frame when the scale changes a lot (city map <-> corridor)
  const dist = a.dist * Math.pow(b.dist / a.dist, t);
  const pan = Math.abs(b.dist / a.dist - 1) < 0.05 ? t : (dist - a.dist) / (b.dist - a.dist);
  return { yaw: a.yaw + dy * t, pitch: a.pitch + (b.pitch - a.pitch) * t, dist, tgt: a.tgt.clone().lerp(b.tgt, pan) };
}
const K_ORTHO = Math.tan(THREE.MathUtils.degToRad(0.6)); // near-parallel projection, as the portfolio's axonometrics
function placeCamera({ yaw, pitch, dist, tgt }) {
  const k0 = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  const dir = new THREE.Vector3(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
  const D = dist * k0 / K_ORTHO;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(K_ORTHO));
  camera.near = Math.max(5, D - dist - 3500); camera.far = D + 5000;
  camera.updateProjectionMatrix();
  scene.fog.near = D + 3500; scene.fog.far = D + 9000;
  camera.position.copy(tgt).addScaledVector(dir, D);
  camera.up.set(-Math.sin(pitch) * Math.sin(yaw), Math.cos(pitch), -Math.sin(pitch) * Math.cos(yaw));
  camera.lookAt(tgt);
  camera.updateMatrixWorld();
}

// ---------- state from progress ----------
const tmp = new THREE.Vector3(), tc = new THREE.Color(), RED_C = new THREE.Color(RED);
let cover = false, u = 0;
const GROW = { west: [3.25, 3.75], nexus: [3.4, 3.9], east: [3.5, 4.0] }; // the design rises west to east
function applyState(P) {
  u = P * N;
  cover = false;
  for (const s of sheets) {
    const k = +s.dataset.k;
    const fadeIn = DIRECT.has(k - 1) ? ramp(u, k - 1 + DIRECT_IN[0], k - 1 + DIRECT_IN[1]) : ramp(u, k + SHEET_IN[0], k + SHEET_IN[1]);
    const stay = DIRECT.has(k) ? +(u < k + DIRECT_IN[1]) : 1 - ramp(u, k + SHEET_OUT[0], k + SHEET_OUT[1]);
    const o = Math.min(fadeIn, stay);
    if (u > k - 1.5 && !s.dataset.eager) { s.dataset.eager = 1; s.querySelectorAll('img[loading="lazy"]').forEach(im => { im.loading = 'eager'; }); }
    s.style.opacity = o.toFixed(3);
    s.style.visibility = o > 0.001 ? 'visible' : 'hidden';
    s.classList.toggle('rt-live', o > 0.5);
    if (o > 0.999) cover = true;
  }
  // before / after: the finished corridor in the title; under the location sheet it turns back to the disused line,
  // and the design grows again after the structure scene
  const before = u < 1 ? ramp(u, 0.965, 0.99) : 1 - ramp(u, 3.2, 3.7); // 1 = the line as it is today
  for (const [k, g] of Object.entries(design)) {
    const s = u < 1 ? 1 - ramp(u, 0.965, 0.99) : ramp(u, ...GROW[k]);
    g.visible = s > 0.005; g.scale.y = Math.max(0.005, s);
  }
  const tr = u < 1 ? 1 - ramp(u, 0.965, 0.99) : ramp(u, 3.55, 4.0);
  trees.visible = tr > 0.005; trees.scale.set(1, Math.max(0.005, tr), 1);
  for (const k of DESIGN_GROUND) if (MATS[k]) MATS[k].color.copy(MATS[k].userData.col).lerp(OLD, before);
  // the tracks: red while the line is shown as a barrier, back to grey before the zones come in
  const rr = ramp(u, 1.55, 2.0) * (1 - ramp(u, 2.4, 2.9));
  if (MATS.rail) MATS.rail.color.copy(MATS.rail.userData.col).lerp(RED_C, rr * 0.6);
  for (const m of railLines) { m.visible = rr > 0.002; m.material.uniforms.uOpacity.value = 0.85 * rr; m.material.uniforms.uReveal.value = ramp(u, 1.45, 2.0); }
  // the four areas in the structure scene
  const zo = ramp(u, 2.55, 3.0) * (1 - ramp(u, 3.3, 3.7));
  zoneG.visible = zo > 0.002;
  for (const { fill, line } of zoneParts) {
    fill.material.opacity = 0.42 * zo;
    line.material.uniforms.uOpacity.value = 0.95 * zo; line.material.uniforms.uReveal.value = ramp(u, 2.5, 3.0);
  }
  placeCamera(viewAt(u));
  for (const c of [...caps, ...chaps]) {
    const a = +c.dataset.k, b = +(c.dataset.k2 ?? a);
    const o = 1 - ramp(Math.max(a - u, u - b, 0), 0.22, 0.42);
    c.style.opacity = o.toFixed(3);
    c.style.visibility = o > 0.001 ? 'visible' : 'hidden';
    const y = (1 - o) * 20;
    c.style.transform = c.classList.contains('cap-title') ? `translate(-50%, ${y}px)` : `translateY(${y}px)`;
  }
  chaps.forEach(c => c.querySelectorAll('.d-keys span').forEach(sp => sp.classList.add('on')));
  const w = canvas.clientWidth, h = canvas.clientHeight;
  for (const t of TAGS) {
    let vis = 1 - ramp(Math.abs(u - t.s), 0.2, 0.4);
    tmp.copy(t.p).project(camera);
    if (tmp.z > 1 || loaded < NEED) vis = 0;
    t.vis = vis; t.x = (tmp.x * 0.5 + 0.5) * w; t.y = (-tmp.y * 0.5 + 0.5) * h;
  }
  placeTags(TAGS, w);
  barEl.style.height = (P * 100).toFixed(2) + '%';
  if (fadeEl) fadeEl.style.opacity = (1 - ramp(u, 0.2, 0.5)).toFixed(3);
}

// ---------- scroll + render loop ----------
let target = 0, current = 0, needsRender = true;
function readScroll() {
  const r = section.getBoundingClientRect();
  target = clamp01(-r.top / (section.offsetHeight - window.innerHeight));
}
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  camera.aspect = w / h;
  baseFov = w / h < 0.8 ? 42 : 28;
  clearReg();
}
let shadowKey = '';
function shadowState() {
  let k = `${loaded}|${trees.visible}|${trees.scale.y.toFixed(3)}`;
  for (const g of Object.values(design)) k += `|${g.visible}|${g.scale.y.toFixed(3)}`;
  return k;
}
function draw() {
  if (cover || loaded < NEED) return;
  const sk = shadowState();
  if (sk !== shadowKey) { shadowKey = sk; renderer.shadowMap.needsUpdate = true; }
  if (composer) composer.render(); else renderer.render(scene, camera);
}
window.addEventListener('scroll', () => { readScroll(); needsRender = true; }, { passive: true });
window.addEventListener('resize', resize);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- scene stops, next / previous arrows, scroll snap (as in the other stories) ----------
const STOPS = SCENES.map((_, k) => k / N);
let tween = null;
const scrollForP = p => section.offsetTop + p * (section.offsetHeight - window.innerHeight);
function glideTo(pn, dur) {
  const lo = Math.min(pn, target) * N, hi = Math.max(pn, target) * N, k = Math.floor(lo + 0.05);
  if (DIRECT.has(k) && hi < k + 1.05) dur = 1100; // a direct change is quick: there is no camera move to follow
  tween = { y0: window.scrollY, y1: scrollForP(pn), t0: performance.now(), dur: reduced ? 0 : dur ?? Math.min(6000, 2600 + 26000 * Math.abs(pn - target)) };
}
const nextBtn = document.getElementById('nexusNext'), prevBtn = document.getElementById('nexusPrev');
function step(dir) {
  const from = tween ? tween.p1 : target;
  const n = dir > 0 ? STOPS.find(s => s > from + 0.004) : [...STOPS].reverse().find(s => s < from - 0.004);
  if (n === undefined) {
    tween = null;
    window.scrollTo({ top: dir > 0 ? section.offsetTop + section.offsetHeight : section.offsetTop - window.innerHeight, behavior: reduced ? 'auto' : 'smooth' });
    return;
  }
  glideTo(n); tween.p1 = n;
}
nextBtn?.addEventListener('click', () => step(1));
prevBtn?.addEventListener('click', () => step(-1));
let lastInput = 0, touching = false, scrollDir = 0, lastTarget = target;
const takeOver = () => { tween = null; lastInput = performance.now(); };
window.addEventListener('wheel', takeOver, { passive: true });
window.addEventListener('touchstart', () => { touching = true; takeOver(); }, { passive: true });
window.addEventListener('touchend', () => { touching = false; lastInput = performance.now(); }, { passive: true });
window.addEventListener('touchcancel', () => { touching = false; }, { passive: true });
window.addEventListener('mousedown', e => { if (e.target === document.documentElement) touching = true; });
window.addEventListener('mouseup', () => { if (touching) { touching = false; lastInput = performance.now(); } });
window.addEventListener('keydown', e => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End'].includes(e.key)) takeOver(); });
window.addEventListener('scroll', () => {
  if (tween) return;
  lastInput = performance.now();
  if (Math.abs(target - lastTarget) > 1e-5) scrollDir = Math.sign(target - lastTarget);
  lastTarget = target;
}, { passive: true });
const SNAP_IDLE = 220;
function snap() {
  if (tween || touching || performance.now() - lastInput < SNAP_IDLE) return;
  const r = section.getBoundingClientRect();
  if (r.top > 1 || r.bottom < window.innerHeight - 1 || target <= 0 || target >= 1) return;
  if (STOPS.some(s => Math.abs(s - target) < 0.0015)) return;
  const b = STOPS.find(s => s > target), a = [...STOPS].reverse().find(s => s < target);
  if (a === undefined || b === undefined) return;
  const f = (target - a) / (b - a);
  const n = scrollDir < 0 ? (f < 0.88 ? a : b) : (f > 0.12 ? b : a);
  glideTo(n, Math.min(3000, 600 + 30000 * Math.abs(n - target))); tween.p1 = n;
  lastTarget = n;
}
function updateNextBtn() {
  const r = section.getBoundingClientRect();
  const pinnedNow = r.top <= 1 && r.bottom >= window.innerHeight - 1;
  nextBtn?.classList.toggle('show', pinnedNow && target < 0.99);
  prevBtn?.classList.toggle('show', pinnedNow && target > 0.01);
}
let frozen = false; // debug: __nexus.jump() holds the story still for screenshots
function frame() {
  if (frozen) { requestAnimationFrame(frame); return; }
  if (tween) {
    const k = tween.dur ? clamp01((performance.now() - tween.t0) / tween.dur) : 1;
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    window.scrollTo({ top: tween.y0 + (tween.y1 - tween.y0) * e, behavior: 'instant' });
    readScroll(); current = target; needsRender = true;
    if (k >= 1) tween = null;
  } else snap();
  updateNextBtn();
  const r = section.getBoundingClientRect();
  const onScreen = r.bottom > 0 && r.top < window.innerHeight;
  const d = target - current;
  if (onScreen && (Math.abs(d) > 0.00005 || needsRender)) {
    current = reduced ? target : current + d * 0.1;
    applyState(current);
    draw();
    needsRender = false;
  }
  requestAnimationFrame(frame);
}
readScroll(); current = target; resize(); frame();
window.__nexus = { jump(p) { frozen = true; current = target = p; applyState(p); draw(); }, free() { frozen = false; }, STOPS, camera, VIEWS, BOX, TAGS };
