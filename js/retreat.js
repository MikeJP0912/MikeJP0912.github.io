// 02 "Retreat" — Helsinki South Harbour, scroll-driven story.
// Models: assets/models/retreat.glb (helsinki.3dm: the harbour, 3D), retreat_nodes.glb (keypoint analysis.3dm: the three
// key nodes as cut blocks, the normal-2024 column only; their water boxes are raised here to each scenario's height).
// Context: retreat_context.glb, the city and islands around the model from OpenStreetMap (© OpenStreetMap contributors,
// ODbL), registered to the model's buildings and cut where the model is; drawn paler and fading out with distance.
// Coordinates: three.js x = Rhino X, y = Rhino Z, z = -Rhino Y, then shifted by CENTRE so the harbour sits at the origin.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { placeTags } from './tags.js?v=1';

const section = document.getElementById('retreat');
const canvas = document.getElementById('retreatCanvas');
const labelsEl = document.getElementById('retreatLabels');
const loadingEl = document.getElementById('retreatLoading');
const pctEl = document.getElementById('retreatPct');
const barEl = document.getElementById('retreatBar');
const fadeEl = document.getElementById('retreatFade');
const caps = [...section.querySelectorAll('.cap')];
const sheets = [...section.querySelectorAll('.rt-sheet')];
const chaps = [...section.querySelectorAll('.chap')];
const seaInput = document.getElementById('retreatSea');
const seaTicks = [...section.querySelectorAll('.rt-ticks span')];
const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;

const CENTRE = new THREE.Vector3(365, 0, -165); // three.js coords of the harbour's middle (Rhino X 365, Y 165)
const r2t = (X, Y, Z = 0) => new THREE.Vector3(X - CENTRE.x, Z, -Y - CENTRE.z); // Rhino plan point -> scene

// ---------- scenes (one scroll stop each; u = scene index, transitions between whole numbers) ----------
// view: camera framing of the scene ('harbour', 'explode', 'nodes'); panels (.rt-sheet) cover the 3D view
const SCENES = [
  { view: 'title' },    // 0 title over the harbour
  { view: 'plan' },     // 1 location map (sheet): the camera turns down into a north-up plan lying under the map
  { view: 'plan' },     // 2 existing issues + sea-level maps (sheet)
  { view: 'plan' },     // 3 strategy matrix (sheet)
  { view: 'harbour' },  // 4 masterplan in 3D, the waterfront route grows
  { view: 'explode' },  // 5 layers lifted apart
  { view: 'nodes' },    // 6 sea level: the slider on the card moves through the four scenarios (scrolling does not)
  { view: 'nodes' },    // 7 toolkit (sheet)
  { view: 'nodes' },    // 8 masterplan drawing (sheet)
  { view: 'nodes' },    // 9 axonometric (sheet)
];
const N = SCENES.length - 1;
section.style.setProperty('--story-length', Math.round(100 * (N + 1)) + 'vh');

// sea levels per node, in the node file's heights (land at +11; the harbour model is the same ground 11 m lower):
// read from the water boxes of the portfolio's scenario matrix (keypoint analysis.3dm, one column per scenario)
const SEA = { wetland: [0, 3, 5.8, 10.8], park: [0, 5, 8.26, 10.8], market: [0, 6, 10, 10.8] };
const NODE_ORDER = ['wetland', 'park', 'market']; // left to right, as the rows of the matrix
const NODE_TAG = { wetland: 'rt.n.wetland', park: 'rt.n.park', market: 'rt.n.market' };
const NODE_EN = { 'rt.n.wetland': 'Wetland Park', 'rt.n.park': 'Green Park', 'rt.n.market': 'Market Square' };
// where each node sits in the harbour (the three frames drawn in the harbour file's default layer, Rhino plan)
const NODE_AT = { market: [-5, 685], park: [347, 480], wetland: [-26, 487] };

// ---------- materials: the portfolio's drawing palette (white massing, warm grey ground, olive greens, grey water) ----------
const PAPER = 0xf5f5f2, RED = 0xc1121f;
const COL = {
  bldg: 0xf7f6f2, land: 0xe3e1db, road: 0x8e8e92, green: 0xa3b27c, wetland: 0x7f9466, hill: 0xb3bf8f,
  stone: 0xc9c6bd, wall: 0x8a8a8c, espl: 0xd9d6cf, stall: 0xffffff,
  // nodes
  rail: 0x7b7b7e, glass: 0xd3dbe0, pave: 0xe9e7e1, misc: 0xf2f1ec,
};
const WATER = 0xbccad5;
function mat(key) {
  if (key === 'glass') return new THREE.MeshStandardMaterial({ color: COL.glass, roughness: 0.15, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  if (key === 'water') return new THREE.MeshStandardMaterial({ color: WATER, roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
  const c = key === 'bldg' ? COL.bldg : COL[key] ?? COL.misc;
  return new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, metalness: 0, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
}
const EDGE = new THREE.LineBasicMaterial({ color: 0x55555a, transparent: true, opacity: 0.45, depthWrite: false });
// the OSM context: paler than the model, fading into the paper with plan distance from the harbour
// (uGhost: the city pales further while the layers are lifted apart, so the model's own layers read)
const FADE = { uFade: { value: new THREE.Vector2(1500, 2500) }, uPaper: { value: new THREE.Color(PAPER) }, uGhost: { value: 0 } };
const SEA_FADE = { ...FADE, uGhost: { value: 0 } };
function fading(m, U = FADE) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec2 vFadeP;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vFadeP = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = 'varying vec2 vFadeP; uniform vec2 uFade; uniform vec3 uPaper; uniform float uGhost;\n' + sh.fragmentShader.replace('#include <fog_fragment>',
      '#include <fog_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, uPaper, max(uGhost, smoothstep(uFade.x, uFade.y, length(vFadeP))));');
  };
  return m;
}
const CTX_COL = { land: 0xebe9e4, road: 0xc4c4c7, green: 0xc3cca8, bldg: 0xfbfaf7 };
function ctxMat(key) {
  return fading(new THREE.MeshStandardMaterial({ color: CTX_COL[key] ?? CTX_COL.land, roughness: 0.95, metalness: 0, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: key === 'road' ? -2 : key === 'green' ? -1 : 1, polygonOffsetUnits: key === 'road' ? -2 : key === 'green' ? -1 : 1 }));
}
const CTX_EDGE = fading(new THREE.LineBasicMaterial({ color: 0x77777c, transparent: true, opacity: 0.3, depthWrite: false }));

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // redrawn only when a caster moves (see shadowState)
renderer.setClearColor(PAPER, 1);
const scene = new THREE.Scene();
scene.background = new THREE.Color(PAPER);
scene.fog = new THREE.Fog(PAPER, 3000, 9000);
const camera = new THREE.PerspectiveCamera(28, 1, 5, 20000);
scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 1.5));
const sun = new THREE.DirectionalLight(0xfff4e6, 2.3);
sun.position.set(-700, 900, 350); // low from the south-west: long shadows read the height of the city
sun.castShadow = true;
sun.shadow.mapSize.set(isSmall ? 2048 : 4096, isSmall ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -1150, right: 1150, top: 1150, bottom: -1150, near: 10, far: 3000 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.6; sun.shadow.intensity = 0.55;
scene.add(sun); scene.add(sun.target);

const harbour = new THREE.Group(); scene.add(harbour);
const layers = { base: new THREE.Group(), green: new THREE.Group(), top: new THREE.Group() }; // explode layers
Object.values(layers).forEach(g => harbour.add(g));
const nodes = new THREE.Group(); nodes.visible = false; scene.add(nodes);
const nodeGroups = {}, nodeWater = {};
// the sea around the harbour: one sheet at normal sea level (Rhino Z -11)
const sea = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), fading(mat('water'), SEA_FADE));
sea.rotation.x = -Math.PI / 2; sea.position.y = -11; sea.receiveShadow = true;
layers.base.add(sea);

// ---------- ribbon: the red waterfront route (flat stroked path, grows from its south end) ----------
const TIME = { value: 0 };
function ribbonMat(color, { chev = 0, depthFunc = THREE.LessEqualDepth, dim = 1 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthFunc, side: THREE.DoubleSide, fog: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uColor: { value: new THREE.Color(color) }, uReveal: { value: 0 }, uOpacity: { value: 0 }, uTime: TIME,
      uChev: { value: chev }, uLen: { value: 1 }, uDim: { value: dim } },
    vertexShader: `attribute float aS; attribute float aSide; varying float vS; varying float vSide;
      void main() { vS = aS; vSide = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uReveal, uOpacity, uTime, uChev, uLen, uDim; varying float vS; varying float vSide;
      void main() {
        if (vS > uReveal * uLen + 0.01) discard;
        float a = 1.0;
        if (uChev > 0.0) { float f = fract((vS - uTime * 18.0) / uChev - abs(vSide) * 0.5); a *= mix(0.6, 1.0, step(f, 0.35)); }
        gl_FragColor = vec4(uColor, a * uOpacity * uDim);
      }`,
  });
}
function ribbon(pts, y, w, m) {
  const P = [], S = [], SD = [], idx = [];
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    if (i) s += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    P.push(x - tz * w / 2, y, z + tx * w / 2, x + tz * w / 2, y, z - tx * w / 2); S.push(s, s); SD.push(1, -1);
    if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(SD, 1));
  g.setIndex(idx);
  m.uniforms.uLen.value = s;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
  return mesh;
}
// The route follows the flood wall (Rhino layer 挡水墙) from the Kaivopuisto tip to the Market Square: its plan
// centreline, sampled every ~12 m (Rhino X, Y)
const ROUTE_RH = [[-39.3,-732.4],[-28.9,-738.8],[-17.4,-745.8],[-4.0,-751.4],[8.1,-754.3],[20.1,-756.2],[32.9,-757.8],[47.6,-759.4],[60.3,-759.4],[72.4,-757.2],[84.0,-752.3],[94.4,-746.4],[106.0,-737.5],[115.8,-728.1],[123.8,-716.7],[129.8,-705.2],[136.1,-692.3],[141.7,-680.6],[148.6,-664.8],[153.8,-652.1],[159.2,-639.7],[167.5,-630.7],[179.9,-623.7],[191.4,-617.4],[203.0,-611.2],[215.3,-606.3],[227.8,-604.7],[241.1,-601.8],[255.1,-597.8],[274.0,-591.8],[288.7,-587.4],[304.3,-582.7],[316.7,-577.3],[327.7,-572.4],[339.1,-567.1],[349.3,-560.5],[360.1,-552.8],[370.5,-542.9],[379.7,-532.1],[387.2,-520.3],[391.9,-507.8],[394.3,-495.9],[394.4,-479.7],[392.0,-466.5],[388.3,-452.0],[384.7,-437.8],[381.6,-424.5],[379.3,-411.2],[378.9,-399.0],[378.7,-383.9],[378.6,-367.7],[377.6,-355.5],[375.5,-343.4],[372.6,-331.6],[368.3,-320.2],[362.7,-307.0],[356.6,-293.5],[349.8,-279.0],[343.1,-264.4],[338.4,-252.9],[333.3,-239.7],[328.2,-226.3],[322.6,-211.2],[317.7,-198.5],[310.8,-179.5],[304.0,-161.2],[297.5,-143.3],[292.2,-129.7],[286.2,-115.6],[280.2,-101.5],[271.5,-90.1],[261.8,-79.8],[252.1,-69.6],[240.1,-61.0],[228.1,-52.4],[215.5,-46.8],[200.8,-42.3],[186.4,-38.9],[171.9,-35.5],[156.4,-33.3],[144.5,-30.3],[133.3,-26.1],[120.9,-18.4],[109.6,-10.4],[100.0,-1.4],[92.1,7.7],[84.2,18.9],[77.1,29.6],[69.9,40.3],[58.3,56.6],[46.6,72.8],[34.9,89.0],[23.0,105.3],[3.7,103.1],[-9.3,98.8],[-22.2,94.6],[-35.2,90.3],[-48.2,86.3],[-61.1,81.8],[-74.1,77.6],[-86.1,75.6],[-78.3,86.2],[-74.3,105.2],[-71.4,122.1],[-68.6,139.0],[-66.0,156.1],[-70.7,169.2],[-75.9,182.6],[-82.2,193.7],[-94.4,203.7],[-109.2,216.5],[-120.5,227.1],[-132.0,237.8],[-142.9,248.1],[-149.9,258.9],[-153.2,271.9],[-155.6,286.8],[-157.3,299.2],[-158.9,311.4],[-160.6,323.8],[-173.1,323.2],[-173.8,348.4],[-174.8,373.4],[-175.4,392.0],[-176.5,424.8],[-177.0,441.8],[-177.6,460.2]];
let routeMesh = null, routeXray = null;

// ---------- load ----------
const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
const loader = new GLTFLoader().setDRACOLoader(draco);
let loaded = 0;
const shift = new THREE.Matrix4().makeTranslation(-CENTRE.x, -CENTRE.y, -CENTRE.z);
function meshesOf(gltf, fn) {
  const list = []; gltf.scene.traverse(o => { if (o.isMesh) list.push(o); });
  for (const m of list) {
    const name = m.name.includes('__') ? m.name : m.parent?.name || '';
    const [group, key] = name.split('__');
    m.updateWorldMatrix(true, false);
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    fn(group, key, g);
  }
}
const LAYER_OF = { road: 'top', green: 'green', wetland: 'green', hill: 'green' };
loader.load('assets/models/retreat.glb', gltf => {
  meshesOf(gltf, (group, key, g) => {
    g.applyMatrix4(shift);
    const m = new THREE.Mesh(g, mat(key));
    m.castShadow = key === 'bldg' || key === 'hill' || key === 'stall';
    m.receiveShadow = true;
    if (key === 'road') m.position.y = 0.25; // the road strips lie on the street plates (both at Z 0)
    if (key === 'bldg') m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), EDGE));
    layers[LAYER_OF[key] || 'base'].add(m);
  });
  // waterfront route along the flood wall, on the promenade (Z 0); a lighter copy shows it where buildings hide it
  const pts = ROUTE_RH.map(([X, Y]) => { const v = r2t(X, Y); return [v.x, v.z]; });
  routeMesh = ribbon(pts, 0.6, 9, ribbonMat(RED, { chev: 16 }));
  routeXray = ribbon(pts, 0.6, 9, ribbonMat(RED, { chev: 16, depthFunc: THREE.GreaterDepth, dim: 0.35 }));
  layers.top.add(routeMesh, routeXray);
  done();
}, ev => { if (ev.total) pctEl.textContent = Math.min(100, Math.round(ev.loaded / ev.total * 100)) + '%'; },
err => { loadingEl.textContent = 'Model failed to load'; console.error(err); });

// the surrounding city (Rhino coordinates like the harbour; part of the harbour's base layer)
loader.load('assets/models/retreat_context.glb', gltf => {
  meshesOf(gltf, (group, key, g) => {
    g.applyMatrix4(shift);
    const m = new THREE.Mesh(g, ctxMat(key));
    m.castShadow = key === 'bldg'; m.receiveShadow = true;
    if (key === 'bldg') m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), CTX_EDGE));
    layers.base.add(m);
  });
  done();
}, undefined, err => console.error(err));

// everything of a node (ground, buildings, line work) is cut off at its water surface: the opaque water box covers what is
// below, and nothing under water may show through it or be outlined
renderer.localClippingEnabled = true;
const dryPlane = {}, edgePlane = {}, edgeMat = {};
for (const k of NODE_ORDER) {
  dryPlane[k] = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); edgePlane[k] = dryPlane[k].clone();
  edgeMat[k] = EDGE.clone(); edgeMat[k].clippingPlanes = [edgePlane[k]];
}
// railings go with the deck they stand on: triangles ordered by the height of their foot (the lowest railing point
// within ~2 m), highest first, so drawing only the first ones leaves out the railings of flooded decks
const railing = {}; // node -> [{ g, feet }]
function sortByFoot(g, k) {
  g = g.index ? g.toNonIndexed() : g;
  const p = g.attributes.position, n = p.count / 3, foot = new Map(), key = (x, z) => x * 100003 + z, C = 1;
  for (let i = 0; i < p.count; i++) {
    const h = key(Math.floor(p.getX(i) / C), Math.floor(p.getZ(i) / C)), y = p.getY(i);
    if (!(foot.get(h) <= y)) foot.set(h, y);
  }
  const base = new Float32Array(n);
  for (let t = 0; t < n; t++) {
    let b = Infinity;
    const x = Math.floor((p.getX(3 * t) + p.getX(3 * t + 1) + p.getX(3 * t + 2)) / 3 / C), z = Math.floor((p.getZ(3 * t) + p.getZ(3 * t + 1) + p.getZ(3 * t + 2)) / 3 / C);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) b = Math.min(b, foot.get(key(x + i, z + j)) ?? Infinity);
    base[t] = b;
  }
  const order = [...base.keys()].sort((a, b) => base[b] - base[a]), idx = new Uint32Array(3 * n);
  order.forEach((t, i) => { idx[3 * i] = 3 * t; idx[3 * i + 1] = 3 * t + 1; idx[3 * i + 2] = 3 * t + 2; });
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  (railing[k] ??= []).push({ g, feet: order.map(t => base[t]) });
  return g;
}
loader.load('assets/models/retreat_nodes.glb', gltf => {
  meshesOf(gltf, (group, key, g) => {
    if (!nodeGroups[group]) { nodeGroups[group] = new THREE.Group(); nodes.add(nodeGroups[group]); }
    let m;
    if (key === 'water') {
      // the block's water box: bottom at Z -30, top at the sea level; scaled from its bottom
      g.translate(0, 30, 0);
      // 0.3 m wider than the ground on every side, so no ground shows through on the cut faces
      g.computeBoundingBox();
      const c = g.boundingBox.getCenter(new THREE.Vector3()), z = g.boundingBox.getSize(new THREE.Vector3());
      g.translate(-c.x, 0, -c.z); g.scale(1 + 0.6 / z.x, 1, 1 + 0.6 / z.z); g.translate(c.x, 0, c.z);
      // same slope offset as the ground, so that ground 0.2 m above the water still shows dry; the small constant lets
      // the water win where it lies in the same plane (the cut sides of the block)
      const wm = mat('water'); wm.polygonOffset = true; wm.polygonOffsetFactor = 1; wm.polygonOffsetUnits = -4;
      m = new THREE.Mesh(g, wm); m.position.y = -30; nodeWater[group] = m;
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), EDGE));
    } else {
      if (key === 'rail' || key === 'glass') g = sortByFoot(g, group);
      m = new THREE.Mesh(g, mat(key)); m.material.clippingPlanes = [dryPlane[group]];
      if (key === 'land' || key === 'bldg') m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), edgeMat[group]));
    }
    m.castShadow = key !== 'water' && key !== 'glass'; m.receiveShadow = true;
    nodeGroups[group].add(m);
  });
  layoutNodes();
  done();
}, undefined, err => console.error(err));

// the three blocks side by side across the screen (along the camera's right vector), lowered by 11 m so their
// ground matches the harbour's
const NODE_VIEW = [1.0, 0.95, 0.75]; // from the east-south-east, as the portfolio's isometric blocks (sea in front)
const nodeBox = new THREE.Box3();
function layoutNodes() {
  const [yaw] = yp(NODE_VIEW);
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const boxes = NODE_ORDER.map(k => new THREE.Box3().setFromObject(nodeGroups[k]));
  const span = Math.max(...boxes.map(b => Math.max(b.max.x - b.min.x, b.max.z - b.min.z)));
  NODE_ORDER.forEach((k, i) => {
    const b = boxes[i], c = b.getCenter(new THREE.Vector3());
    const at = right.clone().multiplyScalar((i - 1) * span * 1.12);
    nodeGroups[k].position.set(at.x - c.x, -11, at.z - c.z);
  });
  nodeBox.setFromObject(nodes);
  // labels under each block, at its corner nearest the camera (as the row titles of the portfolio's matrix)
  const toward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  for (const k of NODE_ORDER) {
    const b = new THREE.Box3().setFromObject(nodeGroups[k]);
    let best = -Infinity;
    for (const x of [b.min.x, b.max.x]) for (const z of [b.min.z, b.max.z]) {
      const d = x * toward.x + z * toward.z;
      if (d > best) { best = d; tags[k].anchor.set(x, b.min.y - span * 0.1, z); }
    }
  }
}
function done() {
  if (++loaded < 3) return;
  loadingEl.classList.add('done');
  resize(); needsRender = true;
  if (sceneData) buildLife(sceneData);
}

// ---------- trees on the green, people on the promenade and paving (retreat_scene.json, placed by
// retreat_osm/scene_place.py from the model's own layers: groves with open lawns between, people mostly along the route) ----------
let sceneData = null, lifeBuilt = false;
fetch('assets/models/retreat_scene.json').then(r => r.json()).then(d => { sceneData = d; if (loaded >= 3) buildLife(d); })
  .catch(e => console.warn('scene', e));
let lseed = 11; const lrand = () => ((lseed = (lseed * 16807) % 2147483647) / 2147483647);
function treeGeometry() { // a lumpy low-poly crown on a short trunk, ~11 m tall
  const parts = [[0, 7.6, 0, 3.4], [2.1, 6.6, 0.7, 2.6], [-1.9, 6.8, -0.8, 2.7], [0.5, 6.4, -2.1, 2.5], [-0.6, 6.3, 2.1, 2.5], [0.2, 9.2, 0.2, 2.2]];
  const pos = [];
  for (const [x, y, z, rad] of parts) {
    const g = new THREE.IcosahedronGeometry(rad, 1).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const h = Math.sin(p.getX(i) * 12.9898 + p.getY(i) * 78.233 + p.getZ(i) * 37.719 + rad) * 43758.5453, k = 0.82 + 0.3 * (h - Math.floor(h));
      pos.push(p.getX(i) * k + x, p.getY(i) * k * 0.85 + y, p.getZ(i) * k + z);
    }
  }
  const trunk = new THREE.CylinderGeometry(0.2, 0.32, 5.2, 6).toNonIndexed(); trunk.translate(0, 2.6, 0);
  const crown = new THREE.BufferGeometry(); crown.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); crown.computeVertexNormals();
  trunk.deleteAttribute('uv'); trunk.deleteAttribute('normal'); trunk.computeVertexNormals();
  return { crown, trunk };
}
function personGeometry() { // a simple figure, 1.75 m: body and head
  const body = new THREE.CylinderGeometry(0.2, 0.26, 1.45, 6).toNonIndexed(); body.translate(0, 0.73, 0);
  const head = new THREE.IcosahedronGeometry(0.16, 0).toNonIndexed(); head.translate(0, 1.6, 0);
  const pos = [...body.attributes.position.array, ...head.attributes.position.array];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
const TREE_GREENS = [0x6f8a4a, 0x7a9452, 0x667f43, 0x84995a].map(c => new THREE.Color(c)), WET_GREEN = new THREE.Color(0x93a86a);
const PEOPLE_COLS = [0x34363c, 0x4a5462, 0x2f4a6a, 0x6b5a4c, 0xe8e4da, 0xa8463a, 0x5e6b4f].map(c => new THREE.Color(c));
const nodeLife = {}; // node -> [{ mesh, list, mats }] (trees and people on ground the water covers are hidden)
function buildLife(d) {
  if (lifeBuilt) return; lifeBuilt = true;
  const { crown, trunk } = treeGeometry(), person = personGeometry();
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8f8574, roughness: 0.9 });
  const personMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const D = new THREE.Object3D();
  const thin = a => isSmall ? a.filter((_, i) => i % 2 === 0) : a;
  const floodable = (mesh, list) => ({ mesh, list, mats: list.map((_, i) => { const a = new THREE.Matrix4(); mesh.getMatrixAt(i, a); return a; }) });
  function addTrees(list, parent, dx, dy, dz) {
    list = thin(list); if (!list.length) return [];
    const c = new THREE.InstancedMesh(crown, crownMat, list.length), t = new THREE.InstancedMesh(trunk, trunkMat, list.length);
    list.forEach(([x, y, z, s, kind], i) => {
      const k = (kind ? 0.62 : 1) * s * 1.1;
      D.position.set(x + dx, y + dy, z + dz); D.rotation.set(0, lrand() * Math.PI * 2, 0); D.scale.set(k, k * (0.9 + lrand() * 0.2), k); D.updateMatrix();
      c.setMatrixAt(i, D.matrix); t.setMatrixAt(i, D.matrix);
      c.setColorAt(i, (kind ? WET_GREEN : TREE_GREENS[i % TREE_GREENS.length]).clone().offsetHSL(0, 0, (lrand() - 0.5) * 0.05));
    });
    for (const m of [c, t]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); parent.add(m); }
    return [c, t].map(m => floodable(m, list));
  }
  function addPeople(list, parent, dx, dy, dz, big) { // drawn a little larger than life (big), as figures in a drawing
    list = thin(list); if (!list.length) return null;
    const m = new THREE.InstancedMesh(person, personMat, list.length);
    list.forEach(([x, y, z, ry], i) => {
      D.position.set(x + dx, y + dy, z + dz); D.rotation.set(0, ry, 0); D.scale.setScalar(big * (0.92 + lrand() * 0.16)); D.updateMatrix();
      m.setMatrixAt(i, D.matrix); m.setColorAt(i, PEOPLE_COLS[Math.floor(lrand() * PEOPLE_COLS.length)]);
    });
    m.castShadow = false; m.receiveShadow = true; m.computeBoundingSphere(); parent.add(m);
    return floodable(m, list);
  }
  // harbour: trees go with the green layer (lifted with it in the explode), people stay on the base
  addTrees(d.harbour.trees, layers.green, -CENTRE.x, -CENTRE.y, -CENTRE.z);
  harbourPeople = addPeople(d.harbour.people, layers.base, -CENTRE.x, -CENTRE.y, -CENTRE.z, 1.3)?.mesh || null;
  for (const k of NODE_ORDER) {
    const n = d.nodes[k]; if (!n || !nodeGroups[k]) continue;
    nodeLife[k] = [...addTrees(n.trees, nodeGroups[k], 0, 0, 0), addPeople(n.people, nodeGroups[k], 0, 0, 0, 1.5)].filter(Boolean);
  }
  floodLevel = {}; shadowKey = ''; needsRender = true;
}
let harbourPeople = null, floodLevel = {};
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function floodLife(k, level) { // hide the trees and people standing where the water now is
  const L = nodeLife[k]; if (!L || floodLevel[k] === level) return;
  floodLevel[k] = level;
  for (const P of L) {
    P.list.forEach(([, y], i) => P.mesh.setMatrixAt(i, y < level + 0.15 ? ZERO : P.mats[i]));
    P.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- labels: the three key nodes (on the harbour in the masterplan scene, over the blocks in the sea scenes) ----------
const tags = {};
for (const k of NODE_ORDER) {
  const el = document.createElement('div');
  el.className = 'tag dark'; el.dataset.key = NODE_TAG[k];
  el.textContent = window.t ? window.t(el.dataset.key) : NODE_EN[el.dataset.key];
  labelsEl.appendChild(el);
  tags[k] = { el, anchor: new THREE.Vector3(), site: r2t(NODE_AT[k][0], NODE_AT[k][1], 8) };
}
document.addEventListener('langchange', () => { for (const { el } of Object.values(tags)) el.textContent = window.t(el.dataset.key); });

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
    gtao.blendIntensity = 0.7;
    composer.addPass(gtao);
    composer.addPass(new OutputPass());
  } catch (e) { console.warn('AO disabled', e); composer = null; }
}

// ---------- camera: one heading for the harbour scenes, one for the blocks; distance from a fit box ----------
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp01 = v => Math.min(1, Math.max(0, v));
const ramp = (p, a, b) => ease(clamp01((p - a) / (b - a)));
const v3 = a => new THREE.Vector3(...a);
const yp = d => { const v = v3(d).normalize(); return [Math.atan2(v.x, v.z), Math.asin(v.y)]; };
const HARBOUR_VIEW = [0.42, 0.78, 1.0]; // from the south-south-east, ~30 deg down, as the portfolio's axonometric
// waterfront in view: Kaivopuisto tip to Katajanokka (Rhino X -250..1100, Y -780..900)
const HARBOUR_BOX = new THREE.Box3(r2t(-250, 900, 0), r2t(1100, -780, 30));
const EXPLODE = { green: 650, top: 1300 };
const VIEWS = {
  title:   { dir: HARBOUR_VIEW, box: 'harbour', m: 1.5, oy: 0.1 }, // close in: the city around fills the frame, site under the title
  harbour: { dir: HARBOUR_VIEW, box: 'harbour', m: 0.98, ox: 0.1 }, // ox: + = model moves right (clear of the caption)
  explode: { dir: HARBOUR_VIEW, box: 'explode', m: 0.96, ox: -0.08 },
  nodes:   { dir: NODE_VIEW, box: 'nodes', m: 0.95, oy: 0.04, ox: -0.1 },
  plan:    { plan: true },
};
// the location map (sheet 1) registered to the model on its coastline (retreat_osm/map_reg.py): Rhino X of the image's
// left edge, Rhino Y of its top edge, metres per image pixel; north up
const MAP = { W: 2400, H: 1733, x0: -2336, y1: 1676, s: 1.58 };
const mapImg = section.querySelector('.rt-sheet[data-k="1"] .rt-fig img');
const OPEN = { cam: 0.6, fade0: 0.55, fade1: 0.92 }; // scene 0 -> 1: the camera move ends at u = cam, then the map fades in
// straight down, north up, at the scale and place where the sheet lays the map out (object-fit: contain), so the map
// fades in exactly over the model and city it shows
function planView() {
  const k0 = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  const st = canvas.getBoundingClientRect(), b = mapImg?.getBoundingClientRect();
  if (!b || b.width < 1 || b.height < 1) return frameView(VIEWS.title);
  const sc = Math.min(b.width / MAP.W, b.height / MAP.H), ppm = sc / MAP.s; // screen px per metre
  const cx = b.left + b.width / 2 - st.left - st.width / 2, cy = b.top + b.height / 2 - st.top - st.height / 2;
  const tgt = r2t(MAP.x0 + MAP.W * MAP.s / 2, MAP.y1 - MAP.H * MAP.s / 2, 0);
  tgt.x -= cx / ppm; tgt.z -= cy / ppm; // screen right = east (+x), screen down = south (+z)
  const [yaw, pitch] = yp([0, 1, 0.0001]);
  return { yaw, pitch, dist: st.height / ppm / (2 * k0), tgt };
}
// how far the camera is into the plan (0 = axonometric, 1 = plan)
const planAt = u => u < 1 ? ease(clamp01(u / OPEN.cam)) : u <= 3 ? 1 : 1 - ease(clamp01(u - 3));
const tmpBox = new THREE.Box3(), corner = new THREE.Vector3();
function boxFor(name) {
  if (name === 'nodes') return nodeBox.isEmpty() ? HARBOUR_BOX : nodeBox;
  tmpBox.copy(HARBOUR_BOX);
  if (name === 'explode') tmpBox.max.y += EXPLODE.top;
  return tmpBox;
}
let baseFov = 28;
// distance at which the whole box stays in frame, and the box centre as target
function frameView(v) {
  if (v.plan) return planView();
  const k0 = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  const [yaw, pitch] = yp(v.dir);
  const dir = new THREE.Vector3(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
  const fwd = dir.clone().negate();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd);
  const box = boxFor(v.box), tgt = box.getCenter(new THREE.Vector3());
  let d = 0;
  for (let c = 0; c < 8; c++) {
    corner.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z).sub(tgt);
    const zf = corner.dot(fwd);
    d = Math.max(d, Math.abs(corner.dot(right)) / (v.m * k0 * camera.aspect) - zf, Math.abs(corner.dot(up)) / (v.m * 0.9 * k0) - zf);
  }
  if (v.oy) tgt.addScaledVector(up, v.oy * d * k0 * 2); // + = the model sits lower in the frame
  // side pan only where the cards sit beside the model (wide windows)
  if (v.ox && camera.aspect > 1.2) tgt.addScaledVector(right, -v.ox * d * k0 * camera.aspect);
  return { yaw, pitch, dist: d, tgt };
}
function viewAt(u) {
  const i = Math.min(N - 1, Math.floor(u)), t = i === 0 ? planAt(u) : ease(clamp01(u - i));
  const a = frameView(VIEWS[SCENES[i].view]), b = frameView(VIEWS[SCENES[i + 1].view]);
  if (t <= 0) return a;
  let dy = b.yaw - a.yaw; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI;
  return { yaw: a.yaw + dy * t, pitch: a.pitch + (b.pitch - a.pitch) * t,
    dist: Math.exp(Math.log(a.dist) + (Math.log(b.dist) - Math.log(a.dist)) * t), tgt: a.tgt.clone().lerp(b.tgt, t) };
}
const K_ORTHO = Math.tan(THREE.MathUtils.degToRad(0.6)); // near-parallel projection, as the portfolio's axonometrics
function placeCamera({ yaw, pitch, dist, tgt }) {
  const k0 = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  const dir = new THREE.Vector3(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
  const D = dist * k0 / K_ORTHO;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(K_ORTHO));
  camera.near = Math.max(5, D - dist - 2500); camera.far = D + 4000;
  camera.updateProjectionMatrix();
  scene.fog.near = D + 2500; scene.fog.far = D + 7000;
  camera.position.copy(tgt).addScaledVector(dir, D);
  camera.up.set(-Math.sin(pitch) * Math.sin(yaw), Math.cos(pitch), -Math.sin(pitch) * Math.cos(yaw));
  camera.lookAt(tgt);
  camera.updateMatrixWorld();
}

// ---------- sea level: set by the slider on the card only (0 = normal 2024 ... 3 = 2100) ----------
let sea4 = 0;
const levelAt = (k, s) => { // node k, scenario position s (0..3, fractional between scenarios)
  const L = SEA[k], i = Math.min(2, Math.floor(s)), f = s - i;
  return L[i] + (L[i + 1] - L[i]) * f;
};

// ---------- state from progress ----------
const tmp = new THREE.Vector3();
let cover = false, u = 0;
function applyState(P) {
  u = P * N;
  // panels: each fully shown within +-0.25 of its scene, crossfading over the next quarter
  cover = false;
  for (const s of sheets) {
    const k = +s.dataset.k, d = Math.abs(u - k);
    let o = k === 1 && u < 1 ? ramp(u, OPEN.fade0, OPEN.fade1) : 1 - ramp(d, 0.25, 0.5); // the map: after the camera lands
    // the next sheet fades in over this one (it comes later in the page, so it is drawn on top): stay opaque under it
    if (u > k && u < k + 1 && sheets.some(x => +x.dataset.k === k + 1)) o = 1;
    s.style.opacity = o.toFixed(3);
    s.style.visibility = o > 0.001 ? 'visible' : 'hidden';
    s.classList.toggle('rt-live', o > 0.5);
    if (o > 0.999) cover = true;
  }
  // harbour <-> blocks between the explode and the first sea level
  const swap = ramp(u, 5.35, 5.7);
  const sink = clamp01(1 - ramp(u, 5.2, 5.5)), rise = ramp(u, 5.5, 5.85);
  harbour.visible = sink > 0.01; harbour.scale.y = Math.max(0.001, sink);
  nodes.visible = rise > 0.01; nodes.scale.y = Math.max(0.001, rise);
  // explode: green layer and the route + roads rise off the ground
  const ex = ramp(u, 4.25, 4.95) * (1 - ramp(u, 5.25, 5.4));
  layers.green.position.y = EXPLODE.green * ex; layers.top.position.y = EXPLODE.top * ex;
  FADE.uGhost.value = 0.75 * ex;
  const pl = planAt(u); FADE.uFade.value.set(1500 + 400 * pl, 2500 + 200 * pl); // the plan: a little more city, softened before the context's west edge (2.7 km out)
  if (harbourPeople) harbourPeople.visible = ex < 0.02; // people stay off the lifted layers
  // route grows in the masterplan scene and stays
  const rr = ramp(u, 3.5, 4.0);
  for (const m of [routeMesh, routeXray]) if (m) { m.material.uniforms.uReveal.value = rr; m.material.uniforms.uOpacity.value = rr > 0 ? 0.95 : 0; }
  // sea level
  const s = sea4;
  for (const k of NODE_ORDER) {
    const l = levelAt(k, s);
    if (nodeWater[k]) nodeWater[k].scale.y = (30 + l) / 30;
    dryPlane[k].constant = -(l - 11 + 0.01) * nodes.scale.y; edgePlane[k].constant = -(l - 11 + 0.12) * nodes.scale.y;
    for (const { g, feet } of railing[k] || []) { let c = feet.findIndex(y => y < l); if (c < 0) c = feet.length; g.setDrawRange(0, c * 3); }
    floodLife(k, +l.toFixed(2));
  }
  seaTicks.forEach((el, i) => el.classList.toggle('on', Math.abs(s - i) < 0.5));
  sun.target.position.set(0, 0, 0); sun.position.set(-700, 900, 350);
  placeCamera(viewAt(u));
  // captions and cards (data-k = scene; data-k2 = last scene of a card that spans several)
  for (const c of [...caps, ...chaps]) {
    const a = +c.dataset.k, b = +(c.dataset.k2 ?? a);
    const o = 1 - ramp(Math.max(a - u, u - b, 0), 0.22, 0.42);
    c.style.opacity = o.toFixed(3);
    c.style.visibility = o > 0.001 ? 'visible' : 'hidden';
    c.classList.toggle('rt-live', o > 0.5);
    const y = (1 - o) * 20;
    c.style.transform = c.classList.contains('cap-title') ? `translate(-50%, ${y}px)` : `translateY(${y}px)`;
  }
  chaps.forEach(c => c.querySelectorAll('.d-keys span').forEach(sp => sp.classList.add('on')));
  // node tags: on the harbour in the masterplan scene, over the blocks in the sea scenes
  const onHarbour = 1 - ramp(Math.abs(u - 4), 0.2, 0.4), onBlocks = ramp(u, 5.8, 6.0) * (1 - ramp(u, 6.25, 6.5));
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const blocks = u > 5.5;
  for (const t of Object.values(tags)) {
    const { el, anchor, site } = t;
    let vis = blocks ? onBlocks : onHarbour;
    tmp.copy(blocks ? anchor : site).project(camera);
    if (tmp.z > 1 || !loaded) vis = 0;
    el.classList.toggle('below', blocks);
    t.vis = vis; t.x = (tmp.x * 0.5 + 0.5) * w; t.y = (-tmp.y * 0.5 + 0.5) * h + (blocks ? 14 + el.offsetHeight : 0);
  }
  placeTags(Object.values(tags), w);
  barEl.style.height = (P * 100).toFixed(2) + '%';
  if (fadeEl) fadeEl.style.opacity = (1 - ramp(u, 0.2, 0.5)).toFixed(3);
  return swap;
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
  needsRender = true;
}
let shadowKey = '';
function shadowState() {
  let k = `${harbour.visible}|${harbour.scale.y.toFixed(3)}|${nodes.visible}|${nodes.scale.y.toFixed(3)}|${loaded}`;
  for (const g of Object.values(layers)) k += `|${g.position.y.toFixed(2)}`;
  for (const m of Object.values(nodeWater)) k += `|${m.scale.y.toFixed(4)}`;
  return k;
}
function draw() {
  if (cover || loaded < 3) return;
  const sk = shadowState();
  if (sk !== shadowKey) { shadowKey = sk; renderer.shadowMap.needsUpdate = true; }
  if (composer) composer.render(); else renderer.render(scene, camera);
}
window.addEventListener('scroll', () => { readScroll(); needsRender = true; }, { passive: true });
window.addEventListener('resize', resize);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- scene stops, next / previous arrows, scroll snap (as in the Meiyuan story) ----------
const STOPS = SCENES.map((_, k) => k / N);
let tween = null;
const scrollForP = p => section.offsetTop + p * (section.offsetHeight - window.innerHeight);
function glideTo(pn, dur) {
  tween = { y0: window.scrollY, y1: scrollForP(pn), t0: performance.now(), dur: reduced ? 0 : dur ?? Math.min(6000, 2600 + 2000 * N * Math.abs(pn - target)) };
}
const nextBtn = document.getElementById('retreatNext'), prevBtn = document.getElementById('retreatPrev');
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
window.addEventListener('touchstart', e => { if (seaInput && e.target === seaInput) return; touching = true; takeOver(); }, { passive: true });
window.addEventListener('touchend', () => { touching = false; lastInput = performance.now(); }, { passive: true });
window.addEventListener('touchcancel', () => { touching = false; }, { passive: true });
window.addEventListener('mousedown', e => { if (e.target === document.documentElement) touching = true; });
window.addEventListener('mouseup', () => { if (touching) { touching = false; lastInput = performance.now(); } });
window.addEventListener('keydown', e => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End'].includes(e.key) && e.target !== seaInput) takeOver(); });
window.addEventListener('scroll', () => {
  if (tween) return;
  lastInput = performance.now();
  if (Math.abs(target - lastTarget) > 1e-5) scrollDir = Math.sign(target - lastTarget);
  lastTarget = target;
}, { passive: true });
seaInput?.addEventListener('input', () => { sea4 = +seaInput.value; needsRender = true; });
if (seaInput) seaInput.value = 0; // browsers may restore an old value on reload
// strategy matrix on phones: the buttons pick the stage shown
const mxTabs = [...section.querySelectorAll('.mx-tabs button')], mx = section.querySelector('.rt-mx');
for (const b of mxTabs) b.addEventListener('click', () => {
  mx.dataset.c = b.dataset.c; mxTabs.forEach(x => x.setAttribute('aria-pressed', x === b));
});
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
  glideTo(n, Math.min(3000, 600 + 2300 * N * Math.abs(n - target))); tween.p1 = n;
  lastTarget = n;
}
function updateNextBtn() {
  const r = section.getBoundingClientRect();
  const pinnedNow = r.top <= 1 && r.bottom >= window.innerHeight - 1;
  nextBtn?.classList.toggle('show', pinnedNow && target < 0.99);
  prevBtn?.classList.toggle('show', pinnedNow && target > 0.01);
}
function frame() {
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
  if (onScreen && u > 3.4 && u < 5.6) { TIME.value = performance.now() / 1000; needsRender = true; } // running chevrons on the route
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
window.__retreat = { jump(p) { current = target = p; applyState(p); draw(); }, STOPS, camera, scene, layers, nodes, nodeGroups, nodeWater, VIEWS, FADE };
