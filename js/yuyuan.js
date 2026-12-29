// 04 Yuyuan East Performing Arts Centre — the design model, open to be turned, taken apart, cut and walked through.
// Model: assets/models/yuyuan.glb, read from the SketchUp design model (read-only) by Portfolio/yuyuan_build/.
// Meshes are named group__key; groups: roof, f2, f1, b1, frame, hall, equip, garden, ctx.
// Coordinates: metres, x = east, y = up, z = south; the building's long axis (4.4 deg off north) lies along z.
// Model height = drawing level + 0.7 m.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { trees as treeKit } from './trees.js?v=6';

const $ = id => document.getElementById(id);
const section = $('yuyuan'), stage = $('yyStage'), canvas = $('yyCanvas'), labelsEl = $('yyLabels'), loadingEl = $('yyLoading');
const caps = [...section.querySelectorAll('.cap')];
const isSmall = () => window.innerWidth <= 720;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), clamp01 = v => clamp(v, 0, 1);
const smooth = t => t * t * (3 - 2 * t);
const T = k => (window.t ? window.t(k) : k);
const P3 = (x, y, h) => new THREE.Vector3(x, h, -y); // plan point (x east, y north) + height

// ---------- scenes ----------
// yaw 0 = seen from the south, -90 = from the west (the street); h = metres of model in the height of the view
const AX = 1.2; // field of view of the near-parallel (axonometric) views
const ALL = { roof: 1, f2: 1, f1: 1, frame: 1, b1: 1, ctx: 1 };
const SCENES = [
  { yaw: -52, pitch: 34, h: 118, wide: 116, tgt: P3(2, -2, 0), ox: 0, oy: -0.10, vis: ALL },
  { yaw: -38, pitch: 48, h: 128, wide: 128, tgt: P3(4, -2, 0), vis: ALL, bands: 1, tags: 'site' },
  { yaw: -66, pitch: 42, h: 108, wide: 122, tgt: P3(1, -3, 0), vis: ALL, routes: 1, ghost: 1, tags: 'road' },
  { yaw: -52, pitch: 24, h: 170, wide: 134, oy: 0.06, tgt: P3(3, -2, 27), vis: { ...ALL, ctx: 0 }, explode: 1, tags: 'floors' },
  { yaw: -90, pitch: 5, h: 58, tgt: P3(0, -2, 5), wide: 122, vis: ALL, cut: ['long', 0.55], tags: 'cut' },
  { yaw: -80, pitch: 13, h: 31, wide: 58, tgt: P3(4, 27, 5.4), vis: ALL, cut: ['long', 0.47], rays: 1, tags: 'hall' },
  { yaw: -52, pitch: 34, h: 112, wide: 116, tgt: P3(2, -2, 0), vis: ALL, free: 1 },
];
const N = SCENES.length - 1;
section.style.setProperty('--story-length', 100 * (N + 1) + 'vh');

// ---------- renderer ----------
const PAPER = 0xf5f5f2;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(PAPER);
const camera = new THREE.PerspectiveCamera(AX, 1, 1, 9000);
const hemi = new THREE.HemisphereLight(0xffffff, 0xcfc9be, 1.65); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff3e2, 2.3);
sun.position.set(-95, 130, 85); sun.castShadow = true;
sun.shadow.mapSize.set(isSmall() ? 2048 : 4096, isSmall() ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -115, right: 115, top: 105, bottom: -105, near: 1, far: 380 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.12; sun.shadow.intensity = 0.62;
scene.add(sun, sun.target);

// ---------- materials ----------
const cutPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e4); // keeps n·p + d > 0
const U = {
  uBands: { value: 0 }, uGhost: { value: 0 }, uPaper: { value: new THREE.Color(PAPER) },
  uBand0: { value: new THREE.Color(0xe8b23c) }, uBand1: { value: new THREE.Color(0xc1121f) }, uBand2: { value: new THREE.Color(0x3d7ea6) },
};
const COL = {
  tile: 0x64676b, slab: 0xd9d6cf, soffit: 0xd6b48e, wall: 0xdedcd6, metal: 0x6d6f72, steel: 0x9a9388, truss: 0xa8564c, wood: 0xd3ab7c, seat: 0xdcc3a0, stage: 0xe2c8a4,
  steps: 0xd3cfc6, deck: 0xd6b487, pave: 0xe4e1d9, planter: 0xc9c6be, bridge: 0xa9bd86, grass: 0xa7bf7f, rig: 0x3a3a3d, city: 0xf6f5f1, road: 0xdddcd7, street: 0xe6e5e0, glass: 0xa9c2cc,
};
const mats = {};
function mat(key, group) {
  const id = (group === 'ctx' ? 'ctx_' : group === 'roof' ? 'roof_' : '') + key;
  if (mats[id]) return mats[id];
  const glass = key === 'glass', ctx = group === 'ctx';
  const m = new THREE.MeshStandardMaterial({
    color: COL[key] ?? COL.wall, roughness: glass ? 0.2 : 0.9, metalness: 0, side: THREE.DoubleSide,
    transparent: glass, opacity: glass ? 0.42 : 1, depthWrite: !glass,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, clippingPlanes: [cutPlane], clipShadows: true,
  });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vW; uniform float uBands, uGhost; uniform vec3 uPaper, uBand0, uBand1, uBand2;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${ctx || glass || key === 'pave' || key === 'planter' || key === 'grass' ? '' : `{ vec3 b = vW.x < ${group === 'roof' ? '-13.5' : '-7.15'} ? uBand0 : (vW.x < (vW.z < 9.0 ? 16.25 : 14.35) ? uBand1 : uBand2);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(b, vec3(1.0), 0.18), uBands * 0.78); }`}
        ${ctx ? '' : 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93), uGhost * 0.55);'}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        ${ctx ? 'float e = max(abs(vW.x - 20.0) / 128.0, abs(vW.z) / 158.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, uPaper, smoothstep(0.62, 1.0, e));' : ''}`);
  };
  m.customProgramCacheKey = () => id;
  return (mats[id] = m);
}
const lineMat = (c, o) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, clippingPlanes: [cutPlane] });
const EDGE = lineMat(0x2c2c30, 0.36);
const CTX_EDGE = lineMat(0x8a8a8e, 0.3);
CTX_EDGE.onBeforeCompile = sh => { // the context's lines pale out with it
  sh.uniforms.uPaper = U.uPaper;
  sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = 'varying vec3 vW;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `float e = max(abs(vW.x - 20.0) / 128.0, abs(vW.z) / 158.0);
    diffuseColor.a *= 1.0 - smoothstep(0.55, 0.92, e);\n#include <opaque_fragment>`);
};
const EDGED = new Set(['tile', 'slab', 'wall', 'steps', 'seat', 'stage', 'wood', 'deck', 'planter', 'city', 'steel', 'bridge']);

// ---------- groups ----------
const world = new THREE.Group(); scene.add(world);
const G = {}; for (const k of ['roof', 'f2', 'f1', 'b1', 'frame', 'hall', 'equip', 'garden', 'ctx']) { G[k] = new THREE.Group(); world.add(G[k]); }
const LAYER_OF = { roof: 'roof', f2: 'f2', f1: 'f1', b1: 'b1', frame: 'frame', hall: 'f1', equip: 'frame', garden: 'f1', ctx: 'ctx' };
const RISE = { b1: 0, f1: 13, f2: 27, frame: 41, roof: 57, ctx: 0 }; // heights of the layers when the building is taken apart
const solids = []; // hall surfaces, for the sound rays

const manager = new THREE.LoadingManager();
const loader = new GLTFLoader(manager).setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/'));
let ready = false;
loader.load('assets/models/yuyuan.glb', gltf => {
  const list = []; gltf.scene.traverse(o => { if (o.isMesh) list.push(o); });
  for (const o of list) {
    const [group, key] = (o.name.includes('__') ? o.name : o.parent?.name || '').split('__');
    if (!G[group]) continue;
    o.updateWorldMatrix(true, false);
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat(key, group));
    m.castShadow = key !== 'glass' && !(group === 'ctx' && key !== 'city'); m.receiveShadow = true;
    if (key === 'glass') m.renderOrder = 3;
    if (EDGED.has(key)) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), group === 'ctx' ? CTX_EDGE : EDGE); m.add(e); }
    G[group].add(m);
    if (!CUT_SKIP.has(key) && !(group === 'ctx' && key === 'road')) slices.push({ group, layer: LAYER_OF[group], pos: g.attributes.position.array, ctx: group === 'ctx' });
    if (group === 'hall' || (group === 'roof' && key !== 'glass') || (group === 'f1' && key === 'wall')) solids.push(m);
  }
  buildBase(); buildSeats(); buildPlants(); buildRays();
  ready = true; loadingEl.classList.add('done'); resize(); setScene(sceneNow(), true); wake();
}, ev => { if (ev.total) $('yyPct').textContent = Math.min(100, Math.round(ev.loaded / ev.total * 100)) + '%'; },
err => { loadingEl.textContent = T('yy.fail'); console.error(err); });

// ---------- streets: a plain surface under the survey model, high on the street side, low at the lanes ----------
function buildBase() {
  const xs = [-140, -26.5, -14, 14, 32, 190], hs = [0.6, 0.6, 0.6, -1.9, -1.9, -1.9], P = [];
  const quad = (i, y0, y1) => { const a = [xs[i], hs[i]], b = [xs[i + 1], hs[i + 1]]; P.push(a[0], a[1], -y0, b[0], b[1], -y0, a[0], a[1], -y1, b[0], b[1], -y0, b[0], b[1], -y1, a[0], a[1], -y1); };
  for (let i = 0; i < 5; i++) if (i === 0 || i === 4) quad(i, -190, 190); else { quad(i, 59, 190); quad(i, -190, -64); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat('street', 'ctx')); m.receiveShadow = true; G.ctx.add(m);
}

// ---------- seats: the rows and blocks of the auditorium plan, on the model's own steps ----------
function buildSeats() {
  const X = px => -7.1 + (px - 516) / 44.3, W = 0.58, at = []; // px = position on the plan image the rows were read from
  const row = (x0, n, y, h) => { for (let i = 0; i < n; i++) at.push([X(x0) + (i + 0.5) * W, y, h]); };
  for (let i = 0; i < 13; i++) { const y = 29.2 + i, h = 1.31 + 0.3 * i; row(555, 10, y, h); row(872, 12, y, h); row(1239, i ? 10 : 4, y, h); }
  [[581, 9, 872, 12, 1239, 8], [592, 9, 884, 11, 1228, 8], [603, 9, 897, 10, 1217, 8], [615, 9, 910, 9, 1208, 8], [626, 9, 922, 8, 1197, 8], [638, 9, 935, 7, 1187, 8]]
    .forEach((r, i) => { const y = 25.9 - i; row(r[0], r[1], y, 0.71); row(r[2], r[3], y, 0.71); row(r[4], r[5], y, 0.71); });
  const m = new THREE.MeshStandardMaterial({ color: 0xa3222b, roughness: 0.85, clippingPlanes: [cutPlane] });
  const pan = new THREE.BoxGeometry(0.5, 0.16, 0.46), back = new THREE.BoxGeometry(0.5, 0.52, 0.1);
  pan.translate(0, 0.36, 0.05); back.translate(0, 0.66, -0.2);
  const mtx = new THREE.Matrix4();
  for (const g of [pan, back]) {
    const im = new THREE.InstancedMesh(g, m, at.length);
    at.forEach(([x, y, h], i) => im.setMatrixAt(i, mtx.makeTranslation(x, h, -y)));
    im.receiveShadow = true; im.castShadow = true; im.computeBoundingSphere(); G.hall.add(im);
  }
}

// ---------- planting: the court tree the terrace bends round, the lane trees of the site plan, shrubs in the street planters ----------
function buildPlants() {
  const M = treeKit.materials(new THREE.TextureLoader(manager));
  for (const m of [M.bark, M.leaves]) m.clippingPlanes = [cutPlane];
  const kinds = treeKit.variants('broad');
  const put = (x, y, h, s, sx, i) => {
    const v = kinds[i % kinds.length], g = new THREE.Group();
    for (const [geo, mm] of [[v.branches, M.bark], [v.leaves, M.leaves]]) { const o = new THREE.Mesh(geo, mm); o.castShadow = true; o.renderOrder = 4; g.add(o); }
    g.position.set(x, h, -y); g.scale.set(s * sx, s, s * sx); g.rotation.y = i * 1.7; G.garden.add(g);
  };
  put(-12.8, 4.9, 0.7, 1.02, 1.75, 0);
  [[27.5, 35.5], [29, 20], [28, 3], [27, -24], [25.5, -33], [28.5, 48]].forEach(([x, y], i) => put(x, y, -1.8, 0.62, 1.25, i + 1));
  const bush = new THREE.IcosahedronGeometry(0.62, 1), bm = new THREE.MeshStandardMaterial({ color: 0x7f9a5c, roughness: 1, flatShading: true, clippingPlanes: [cutPlane] });
  const spots = [];
  for (const [x, y0, y1] of [[-20.3, 36, 49], [-25.8, 19, 34], [-25.8, -9, 9], [-25.8, -37, -23], [-25.8, -50, -45]]) for (let y = y0; y <= y1; y += 1.9) spots.push([x, y]);
  const im = new THREE.InstancedMesh(bush, bm, spots.length), mm = new THREE.Matrix4();
  spots.forEach(([x, y], i) => { const s = 0.9 + 0.25 * Math.sin(i * 2.3); im.setMatrixAt(i, mm.makeScale(s, s * 0.95, s).setPosition(x, 1.75, -y)); });
  im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); G.garden.add(im);
}

// ---------- roads: the two ways through the building, read off the model's floors ----------
const ROADS = {
  upper: { c: 0xc1121f, pts: [[-24, 20, .7], [-20.4, 24.5, .7], [-18.3, 26, .8], [-18.3, 30.5, 2.95], [-18.3, 35.2, 5.1], [-16.4, 38, 5.1], [-13.8, 33, 5.1], [-13.2, 20, 5.1], [-11.6, 12, 5.1],
    [-8.2, 8.4, 5.1], [-8.2, 2, 5.1], [-11.4, -2.5, 5.1], [-12.6, -14, 5.1], [-13, -32, 5.1], [-14.4, -45, 5.1], [-17, -48.6, 5.1], [-18.3, -46.8, 5.1], [-18.3, -42.6, 2.95], [-18.3, -38.4, .8], [-20.6, -36, .7], [-24, -32, .7]] },
  valley: { c: 0x2f6f9f, pts: [[-31, -13, .7], [-22, -15.5, .7], [-12, -17.6, .7], [-7.6, -18, .7], [-6.1, -18, -.75], [-4, -18, -.9], [5, -18, -.9], [8.6, -17.6, -1.35], [14, -17.4, -1.4], [20.5, -17.2, -1.4], [23.5, -16.4, -1.8], [29, -15, -1.8], [36, -14.6, -1.8], [50, -14.9, -1.8]] },
};
const roadG = new THREE.Group(); world.add(roadG);
for (const r of Object.values(ROADS)) {
  r.curve = new THREE.CatmullRomCurve3(r.pts.map(([x, y, h]) => P3(x, y, h)), false, 'centripetal');
  r.len = r.curve.getLength();
  const mk = (o, test) => {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: test, uniforms: { uC: { value: new THREE.Color(r.c) }, uR: { value: 0 }, uO: { value: o }, uT: { value: 0 }, uL: { value: r.len } },
      vertexShader: 'varying float vS; void main() { vS = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uC; uniform float uR, uO, uT, uL; varying float vS;
        void main() { if (vS > uR) discard; float d = fract(vS * uL / 6.0 - uT); gl_FragColor = vec4(mix(uC, vec3(1.0), 0.75 * smoothstep(0.84, 0.92, d)), uO); }` });
    const lifted = new THREE.CatmullRomCurve3(r.curve.points.map(p => p.clone().setY(p.y + 0.45)), false, 'centripetal');
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(lifted, 260, 0.34, 8), m); mesh.renderOrder = test ? 6 : 5; roadG.add(mesh); return m;
  };
  r.mats = [mk(0.98, true), mk(0.28, false)]; // the second one shows, faintly, where the road runs under the building
}

// ---------- sound rays: reflections traced on the hall's own walls and ceiling ----------
const rayG = new THREE.Group(); world.add(rayG);
let rayMat = null;
function buildRays() {
  world.updateMatrixWorld(true);
  const src = P3(4.4, 16.4, 2.6), rc = new THREE.Raycaster(); rc.far = 80;
  const targets = solids;
  const pos = [], len = [], ord = [];
  const nrm = new THREE.Vector3();
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) {
    const el = THREE.MathUtils.degToRad(10 + 60 * rnd()), az = THREE.MathUtils.degToRad(-13 + 26 * rnd()); // towards the seats
    const d = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az));
    let p = src.clone(), run = 0; const seg = [];
    for (let b = 0; b < 4; b++) {
      rc.set(p, d);
      const h = rc.intersectObjects(targets, false).find(x => x.distance > 0.05);
      if (!h || h.distance > 45) { seg.length = b ? seg.length : 0; break; }
      seg.push([p.clone(), h.point.clone(), run, run + h.distance, b]); run += h.distance;
      nrm.copy(h.face.normal); if (nrm.dot(d) > 0) nrm.negate();
      const down = nrm.y > 0.6 && h.point.y < 6.2; // reached the seats
      if (down) { if (b) for (const [a, c, r0, r1, o] of seg) { pos.push(a.x, a.y, a.z, c.x, c.y, c.z); len.push(r0, r1); ord.push(o, o); } break; }
      p = h.point.clone().addScaledVector(nrm, 0.02); d.reflect(nrm);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(len, 1)); g.setAttribute('aO', new THREE.Float32BufferAttribute(ord, 1));
  rayMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uF: { value: 0 }, uO: { value: 0 } },
    vertexShader: 'attribute float aL, aO; varying float vL, vO; void main() { vL = aL; vO = aO; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uF, uO; varying float vL, vO;
      void main() { if (vL > uF) discard; float head = 1.0 - smoothstep(0.0, 5.0, uF - vL);
        vec3 c = vO < 0.5 ? vec3(0.76, 0.07, 0.12) : (vO < 1.5 ? vec3(0.93, 0.52, 0.10) : vec3(0.18, 0.44, 0.62)); gl_FragColor = vec4(c, uO * (0.22 + 0.78 * head)); }` });
  const l = new THREE.LineSegments(g, rayMat); l.renderOrder = 8; l.frustumCulled = false; rayG.add(l);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0xc1121f, depthTest: false })); dot.position.copy(src); dot.renderOrder = 9; rayG.add(dot);
  rayG.userData.count = pos.length / 6;
}

// ---------- section: every surface the plane meets is cut in real time; the cut is drawn as a heavy line, the ground below it filled ----------
const cutG = new THREE.Group(); world.add(cutG);
const cutMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x1d1d20, side: THREE.DoubleSide }));
const earthMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xb9b2a6, side: THREE.DoubleSide }));
for (const m of [cutMesh, earthMesh]) { m.frustumCulled = false; cutG.add(m); }
const CUT_SKIP = new Set(['glass', 'metal', 'grass', 'truss', 'rig']);
const slices = []; // { group, pos } filled when the model loads
let cutKey = '';
function drawCut() {
  cutG.visible = !!cutAxis && now.explode < 0.01; if (!cutG.visible) return;
  const [a, b] = CUT[cutAxis], v = a + (b - a) * now.cutPos, long = cutAxis === 'long';
  const key = cutAxis + v.toFixed(2) + JSON.stringify(vis); if (key === cutKey) return; cutKey = key;
  const ax = long ? 0 : 2, al = long ? 2 : 0, at = long ? v : -v, off = long ? -0.03 : 0.03, W = 0.075; // half line width, m
  const P = []; const lo = -82, n = 656, s = 0.25, low = new Float32Array(n).fill(99);
  const put = (q, h) => { if (long) P.push(at + off, h, q); else P.push(q, h, at + off); };
  for (const { group, layer, pos, ctx } of slices) {
    if (!vis[layer]) continue;
    for (let i = 0; i < pos.length; i += 9) {
      const d0 = pos[i + ax] - at, d1 = pos[i + 3 + ax] - at, d2 = pos[i + 6 + ax] - at;
      if ((d0 > 0 && d1 > 0 && d2 > 0) || (d0 < 0 && d1 < 0 && d2 < 0)) continue;
      const hit = [];
      for (const [u, w, du, dw] of [[0, 3, d0, d1], [3, 6, d1, d2], [6, 0, d2, d0]]) if (du * dw < 0) { const k = du / (du - dw); hit.push(pos[i + u + al] + (pos[i + w + al] - pos[i + u + al]) * k, pos[i + u + 1] + (pos[i + w + 1] - pos[i + u + 1]) * k); }
      if (hit.length < 4) continue;
      const [x0, y0, x1, y1] = hit; const L = Math.hypot(x1 - x0, y1 - y0); if (L < 1e-4) continue;
      if (group !== 'roof' && group !== 'frame' && group !== 'f2') for (let j = Math.max(0, Math.floor((Math.min(x0, x1) - lo) / s)); j <= Math.min(n - 1, Math.floor((Math.max(x0, x1) - lo) / s)); j++) low[j] = Math.min(low[j], y0, y1);
      const ex = (x1 - x0) / L * W, ey = (y1 - y0) / L * W, nx = -ey, ny = ex, w = ctx ? 0.6 : 1;
      const A = [x0 - ex + nx * w, y0 - ey + ny * w], B = [x0 - ex - nx * w, y0 - ey - ny * w], C = [x1 + ex + nx * w, y1 + ey + ny * w], D = [x1 + ex - nx * w, y1 + ey - ny * w];
      put(...A); put(...B); put(...C); put(...B); put(...D); put(...C);
    }
  }
  cutMesh.geometry.dispose(); cutMesh.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  // the ground: under the lowest thing cut at every 25 cm; gaps take the level next to them
  const E = []; const base = -9; let prev = null;
  for (let j = 0; j < n; j++) if (low[j] > 90) { let r = j; while (r < n && low[r] > 90) r++; const l = j ? low[j - 1] : low[r] ?? 0, q = r < n ? low[r] : l; const m = Math.max(l, q); for (let k = j; k < r; k++) low[k] = Math.min(m, 0.7); j = r; }
  const pe = (q, h) => { if (long) E.push(at + off * 0.5, h, q); else E.push(q, h, at + off * 0.5); };
  for (let j = 0; j < n; j++) { const q = lo + j * s, r = q + s, h = low[j]; pe(q, h); pe(q, base); pe(r, h); pe(q, base); pe(r, base); pe(r, h); }
  earthMesh.geometry.dispose(); earthMesh.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(E, 3));
}

// ---------- labels ----------
const TAGS = [
  ['site', 'yy.t.street', -28, 24, 1], ['site', 'yy.t.garden', -46, 4, 1], ['site', 'yy.t.lanes', 58, 8, 6], ['site', 'yy.t.hall', 4, 34, 14.2], ['site', 'yy.t.rehearsal', 4, -30, 9.6],
  ['road', 'yy.t.street', -29, 34, 1], ['road', 'yy.t.lookout', -13, 24, 5.4], ['road', 'yy.t.tree', -12.8, 4.9, 15], ['road', 'yy.t.amph', 11, 1, 0.4], ['road', 'yy.t.lane', 44, -14.8, -1],
  ['floors', 'yy.l.roof', -8, 47, 9, 'roof'], ['floors', 'yy.l.frame', -18, 50, 8, 'frame'], ['floors', 'yy.l.f2', -18, 50, 5, 'f2'], ['floors', 'yy.l.f1', -18, 50, 1, 'f1'], ['floors', 'yy.l.b1', -6, -20, -1, 'b1'],
  ['cut', 'yy.t.hall', 4, 34, 11], ['cut', 'yy.t.amph', 4, 4, 2], ['cut', 'yy.t.rehearsal', 4, -26, 7], ['cut', 'yy.t.parking', 4, -14, -3.2],
  ['hall', 'yy.t.stage', 4.4, 13.4, 2.6], ['hall', 'yy.t.front', 4.4, 23.4, 1.7], ['hall', 'yy.t.rear', 4.4, 36, 4.8],
].map(([set, k, x, y, h, layer]) => {
  const el = document.createElement('span'); el.className = 'tag' + (set === 'floors' || set === 'cut' || set === 'hall' ? ' dark' : ''); labelsEl.append(el);
  return { set, k, p: P3(x, y, h), layer, el };
});
const nameTags = () => TAGS.forEach(t => { t.el.textContent = T(t.k); });
nameTags(); document.addEventListener('langchange', () => { nameTags(); syncUI(); wake(); });

// ---------- state: goal (set by scenes, tools and dragging) and now (eases towards it) ----------
const rad = THREE.MathUtils.degToRad;
const goal = { yaw: 0, pitch: 0, h: 100, fov: AX, tgt: new THREE.Vector3(), explode: 0, bands: 0, ghost: 0, routes: 0, rays: 0, cutPos: 0, ox: 0, oy: 0 };
const now = { ...goal, tgt: new THREE.Vector3() };
let vis = { ...ALL }, cutAxis = null, tagSet = '', eye = false, walk = null, sceneI = -1, dirty = 8;
const wake = (n = 8) => { dirty = Math.max(dirty, n); };
const CUT = { long: [-19.5, 25], cross: [-56, 53] }; // range of the section plane: x (long section), plan y (cross section)

function heightFor(s) { // metres in the view's height; `wide`: metres that have to fit in its width
  const a = canvas.clientWidth / Math.max(1, canvas.clientHeight);
  return Math.max(s.h, (s.wide ?? s.h * 1.28) / a);
}
function setScene(i, jump) {
  sceneI = i; const s = SCENES[i];
  walk = null; eye = false; const wasCut = !!cutAxis;
  Object.assign(goal, { yaw: rad(s.yaw), pitch: rad(s.pitch), h: heightFor(s), fov: AX, explode: s.explode || 0, bands: s.bands || 0, ghost: s.ghost || 0, routes: s.routes || 0, rays: s.rays || 0, ox: s.ox ?? -0.03, oy: s.oy ?? 0.07 });
  goal.tgt.copy(s.tgt);
  now.yaw = goal.yaw + Math.atan2(Math.sin(now.yaw - goal.yaw), Math.cos(now.yaw - goal.yaw)); // shortest way round
  vis = { ...s.vis }; tagSet = s.tags || '';
  if (s.cut) { cutAxis = s.cut[0]; goal.cutPos = s.cut[1]; if (!wasCut) now.cutPos = 0; } else cutAxis = null;
  if (jump || reduced) { const t = now.tgt; Object.assign(now, goal); now.tgt = t.copy(goal.tgt); }
  rayT = 0; if (!toolsTouched) openTools(i > 0 && !isSmall()); syncUI(); wake();
}
function eyeView(pos, look, fov = 62) { // stand in the model; dragging then looks around
  walk = null; eye = true;
  const d = look.clone().sub(pos).normalize();
  goal.fov = fov; goal.h = 2 * Math.tan(rad(fov / 2)); goal.oy = 0;
  goal.yaw = Math.atan2(-d.x, -d.z); goal.pitch = Math.asin(-d.y); goal.tgt.copy(pos).add(d);
  now.yaw = goal.yaw + Math.atan2(Math.sin(now.yaw - goal.yaw), Math.cos(now.yaw - goal.yaw));
}

let toolsTouched = false;
function openTools(o) { $('yyTools').classList.toggle('open', o); $('yyToggle').setAttribute('aria-expanded', String(o)); }

// ---------- camera ----------
const dirV = new THREE.Vector3(), tmp = new THREE.Vector3();
function place() {
  const { yaw, pitch, h, fov, tgt } = now;
  const D = h / (2 * Math.tan(rad(fov / 2)));
  dirV.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
  camera.fov = fov; camera.near = Math.max(0.15, D - 330); camera.far = D + 520;
  camera.position.copy(tgt).addScaledVector(dirV, D);
  camera.up.set(-Math.sin(pitch) * Math.sin(yaw), Math.cos(pitch), -Math.sin(pitch) * Math.cos(yaw));
  camera.lookAt(tgt);
  const w = canvas.clientWidth, H = canvas.clientHeight;
  // keep the model clear of the caption: to the right of it on wide screens, above it on phones
  const free = now.fov > 10 ? 0 : 1 - smooth(clamp01((now.fov - AX) / 6));
  const ox = isSmall() ? 0 : now.ox, oy = isSmall() ? (sceneI > 0 ? 0.13 : now.oy) : now.oy;
  camera.setViewOffset(w, H, ox * w * free, oy * H * free, w, H);
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}

// ---------- apply ----------
let shadowKey = '', rayT = 0, roadT = 0;
const LERP = ['yaw', 'pitch', 'explode', 'bands', 'ghost', 'routes', 'rays', 'cutPos', 'ox', 'oy'];
function update(dt) {
  const k = reduced ? 1 : 1 - Math.exp(-dt * (eye && !walk ? 3.4 : 4.2)); let moving = 0;
  if (walk) stepWalk(dt);
  for (const n of LERP) { const d = goal[n] - now[n]; if (Math.abs(d) > 1e-4) { now[n] += d * k; moving = 1; } else now[n] = goal[n]; }
  for (const n of ['h', 'fov']) { const a = Math.log(now[n]), b = Math.log(goal[n]); if (Math.abs(b - a) > 1e-4) { now[n] = Math.exp(a + (b - a) * k); moving = 1; } else now[n] = goal[n]; }
  if (now.tgt.distanceTo(goal.tgt) > 1e-3) { now.tgt.lerp(goal.tgt, k); moving = 1; } else now.tgt.copy(goal.tgt);

  for (const [n, g] of Object.entries(G)) { const l = LAYER_OF[n]; g.visible = !!vis[l] && !(l === 'ctx' && now.explode > 0.5); g.position.y = RISE[l] * smooth(clamp01(now.explode)); }
  U.uBands.value = now.bands; U.uGhost.value = now.ghost;
  if (cutAxis) {
    const [a, b] = CUT[cutAxis], v = a + (b - a) * now.cutPos;
    if (cutAxis === 'long') { cutPlane.normal.set(1, 0, 0); cutPlane.constant = -v; } // looking east
    else { cutPlane.normal.set(0, 0, -1); cutPlane.constant = -v; }                      // looking north (z = -y)
  } else cutPlane.constant = 1e4;
  drawCut();
  roadG.visible = now.routes > 0.01;
  if (roadG.visible) { roadG.position.y = walk ? -0.66 : 0; roadT += dt * 0.35; for (const r of Object.values(ROADS)) r.mats.forEach((m, i) => { m.uniforms.uR.value = now.routes; m.uniforms.uT.value = roadT; m.uniforms.uO.value = (i ? 0.28 : 0.98) * (walk ? (i ? 0 : 0.5) : 1); }); moving = 1; }
  rayG.visible = !!rayMat && now.rays > 0.02;
  if (rayG.visible) { rayT = (rayT + dt * 15) % 78; rayMat.uniforms.uF.value = rayT; rayMat.uniforms.uO.value = now.rays * (1 - smooth(clamp01((rayT - 64) / 13))); moving = 1; }

  const sk = Object.values(G).map(g => +g.visible + g.position.y.toFixed(2)).join() + cutAxis + cutPlane.constant.toFixed(2);
  if (sk !== shadowKey) { shadowKey = sk; renderer.shadowMap.needsUpdate = true; }
  place();
  const w = canvas.clientWidth, H = canvas.clientHeight;
  const small = isSmall(), taken = [];
  for (const t of TAGS) {
    let on = ready && !eye && !walk && t.set === tagSet && (!t.layer || vis[t.layer]);
    tmp.copy(t.p); if (t.layer) tmp.y += G[t.layer].position.y; else if (t.set === 'floors') on = false;
    tmp.project(camera);
    let x = (tmp.x * .5 + .5) * w; const y = (-tmp.y * .5 + .5) * H;
    if (on && small) { // phones: keep the label on the screen and drop it if it would cover another
      const hw = t.el.offsetWidth / 2, hh = t.el.offsetHeight; x = clamp(x, hw + 6, w - hw - 6);
      if (taken.some(b => Math.abs(b[0] - x) < b[2] + hw + 3 && Math.abs(b[1] - y) < hh + 3)) on = false; else taken.push([x, y, hw]);
    }
    t.el.style.opacity = on ? 1 : 0;
    t.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }
  return moving;
}

// ---------- walking the roads ----------
function startWalk(name) {
  const r = ROADS[name]; eye = true;
  walk = { r, s: 0, name }; cutAxis = null; goal.explode = 0; goal.bands = 0; goal.ghost = 0; goal.oy = 0; vis = { ...ALL };
  goal.fov = now.fov = 64; goal.h = now.h = 2 * Math.tan(rad(32)); walk.look = 0; walk.tilt = 0;
  now.yaw = goal.yaw = NaN; stepWalk(0); settle(); stepWalk(0); settle(); syncUI(); wake();
}
function stepWalk(dt) {
  const w = walk, r = w.r;
  w.s += dt * 3.2;
  if (Number.isNaN(now.yaw)) now.yaw = 0;
  const u = clamp01(w.s / r.len), eyeP = r.curve.getPointAt(u), ahead = r.curve.getPointAt(clamp01(u + 5 / r.len));
  if (u > 1 - 5 / r.len) ahead.copy(eyeP).add(r.curve.getTangentAt(1).multiplyScalar(5));
  eyeP.y += 1.6; ahead.y = eyeP.y + (ahead.y + 1.6 - eyeP.y) * 0.45;
  const d = ahead.sub(eyeP).normalize();
  const yaw = Math.atan2(-d.x, -d.z) + w.look, pitch = clamp(Math.asin(-d.y) + w.tilt, -1.2, 1.2);
  goal.yaw = now.yaw + Math.atan2(Math.sin(yaw - now.yaw), Math.cos(yaw - now.yaw)); goal.pitch = pitch;
  dirV.set(Math.cos(now.pitch) * Math.sin(now.yaw), Math.sin(now.pitch), Math.cos(now.pitch) * Math.cos(now.yaw));
  goal.tgt.copy(eyeP).sub(dirV); // the eye stays on the road, the view turns after it
  if (now.fov > 50) now.tgt.copy(goal.tgt);
  $('yyWalkBar').style.width = (u * 100).toFixed(1) + '%';
  if (u >= 1) { w.done = (w.done || 0) + dt; if (w.done > 1.4) leaveEye(); }
}
function leaveEye() { fadeTo(() => setScene(sceneI, true)); }
let fading = 0;
function fadeTo(fn) { // the view fades out, changes, and fades back in
  clearTimeout(fading); canvas.style.opacity = 0;
  fading = setTimeout(() => { fn(); wake(20); setTimeout(() => { canvas.style.opacity = 1; }, 60); }, reduced ? 0 : 260);
}
const settle = () => { const t = now.tgt; Object.assign(now, goal); now.tgt = t.copy(goal.tgt); };

// ---------- pointer: drag turns the model (or the head), shift / right / two fingers move it, ctrl + wheel or pinch zooms ----------
const ptr = new Map(); let pinch = 0;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); stage.classList.add('grabbing'); if (ptr.size === 2) pinch = spread(); $('yyHint').classList.add('gone'); });
const spread = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
canvas.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
  if (ptr.size === 2) { const s = spread(); if (pinch) zoom(pinch / s); pinch = s; pan(dx / 2, dy / 2); }
  else if (e.shiftKey || e.buttons & 2) pan(dx, dy);
  else if (walk) { walk.look += dx * 0.004; walk.tilt = clamp(walk.tilt - dy * 0.004, -0.9, 0.9); }
  else if (eye) { // turn on the spot
    const pos = tmp.copy(camera.position).clone();
    goal.yaw += dx * 0.004; goal.pitch = clamp(goal.pitch - dy * 0.004, -1.2, 1.2); now.yaw = goal.yaw; now.pitch = goal.pitch;
    dirV.set(Math.cos(goal.pitch) * Math.sin(goal.yaw), Math.sin(goal.pitch), Math.cos(goal.pitch) * Math.cos(goal.yaw));
    goal.tgt.copy(pos).sub(dirV); now.tgt.copy(goal.tgt);
  } else { goal.yaw -= dx * 0.0062; goal.pitch = clamp(goal.pitch + dy * 0.005, rad(3), rad(89)); }
  wake();
});
const up = e => { ptr.delete(e.pointerId); pinch = 0; if (!ptr.size) stage.classList.remove('grabbing'); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
function pan(dx, dy) {
  if (eye) return;
  const k = now.h / canvas.clientHeight, right = tmp.set(Math.cos(now.yaw), 0, -Math.sin(now.yaw));
  goal.tgt.addScaledVector(right, -dx * k).addScaledVector(camera.up, dy * k);
  goal.tgt.set(clamp(goal.tgt.x, -70, 80), clamp(goal.tgt.y, -20, 70), clamp(goal.tgt.z, -90, 90));
}
function zoom(f) { if (eye) { goal.fov = clamp(goal.fov * f, 30, 85); goal.h = now.h * Math.tan(rad(goal.fov / 2)) / Math.tan(rad(now.fov / 2)); } else goal.h = clamp(goal.h * f, 12, 300); wake(); }
canvas.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -60, 60) * 0.006)); }, { passive: false });
canvas.addEventListener('keydown', e => {
  const s = 0.14; let hit = true;
  if (e.key === 'ArrowLeft') goal.yaw += s; else if (e.key === 'ArrowRight') goal.yaw -= s;
  else if (e.key === '+' || e.key === '=') zoom(0.85); else if (e.key === '-') zoom(1.18); else hit = false;
  if (hit) { e.preventDefault(); wake(); }
});

// ---------- tools ----------
const layerBtns = [...section.querySelectorAll('[data-layer]')], viewBtns = [...section.querySelectorAll('[data-view]')], cutBtns = [...section.querySelectorAll('[data-cut]')];
const exR = $('yyExplode'), cutR = $('yyCut');
const VIEWS = { axon: [-52, 34, 112], street: [-90, 8, 74], lanes: [62, 36, 112], top: [0, 89, 168] };
function syncUI() {
  layerBtns.forEach(b => b.setAttribute('aria-pressed', String(!!vis[b.dataset.layer])));
  cutBtns.forEach(b => b.setAttribute('aria-pressed', String((cutAxis || 'off') === b.dataset.cut)));
  exR.value = goal.explode * 100; cutR.value = goal.cutPos * 100; cutR.disabled = !cutAxis;
  stage.classList.toggle('walking', !!walk); stage.classList.toggle('inside', eye);
  $('yyRays')?.setAttribute('aria-pressed', String(goal.rays > 0.5));
}
layerBtns.forEach(b => b.addEventListener('click', () => { vis[b.dataset.layer] = vis[b.dataset.layer] ? 0 : 1; syncUI(); wake(); }));
exR.addEventListener('input', () => { goal.explode = exR.value / 100; if (goal.explode > 0.05) { if (eye) { eye = false; setScene(sceneI); goal.explode = exR.value / 100; } cutAxis = null; goal.routes = 0; goal.rays = 0; tagSet = 'floors'; goal.tgt.y = 27 * goal.explode; goal.h = Math.max(goal.h, heightFor({ h: 112 + 58 * goal.explode })); } else if (tagSet === 'floors') tagSet = SCENES[sceneI].tags || ''; syncUI(); wake(); });
cutR.addEventListener('input', () => { goal.cutPos = cutR.value / 100; wake(); });
cutBtns.forEach(b => b.addEventListener('click', () => {
  const a = b.dataset.cut; if (eye) setScene(sceneI);
  if (a === 'off') cutAxis = null;
  else { cutAxis = a; goal.explode = 0; goal.rays = 0; goal.bands = 0; goal.routes = 0; tagSet = ''; goal.cutPos = now.cutPos = a === 'long' ? 0.62 : 0.82; goal.yaw = rad(a === 'long' ? -90 : 0); goal.pitch = rad(12); goal.h = heightFor(a === 'long' ? { h: 60, wide: 124 } : { h: 46, wide: 80 }); goal.tgt.copy(P3(3, a === 'long' ? -2 : 0, 5)); }
  syncUI(); wake();
}));
viewBtns.forEach(b => b.addEventListener('click', () => {
  const [y, p, h] = VIEWS[b.dataset.view]; if (eye) setScene(sceneI);
  goal.yaw = rad(y); goal.pitch = rad(p); goal.h = heightFor({ h: h + 58 * goal.explode }); goal.fov = AX; goal.tgt.copy(P3(2, -2, goal.explode * 27));
  now.yaw = goal.yaw + Math.atan2(Math.sin(now.yaw - goal.yaw), Math.cos(now.yaw - goal.yaw)); syncUI(); wake();
}));
$('yyReset').addEventListener('click', () => setScene(sceneI));
$('yyIn').addEventListener('click', () => zoom(0.78)); $('yyOut').addEventListener('click', () => zoom(1.28));
$('yyLeave').addEventListener('click', leaveEye);
$('yyToggle').addEventListener('click', () => { toolsTouched = true; openTools(!$('yyTools').classList.contains('open')); });
section.querySelectorAll('[data-walk]').forEach(b => b.addEventListener('click', () => fadeTo(() => startWalk(b.dataset.walk))));
$('yyRays').addEventListener('click', () => { goal.rays = goal.rays > 0.5 ? 0 : 1; rayT = 0; syncUI(); wake(); });
section.querySelectorAll('[data-eye]').forEach(b => b.addEventListener('click', () => fadeTo(() => {
  vis = { ...ALL }; goal.rays = 0; cutAxis = null;
  if (b.dataset.eye === 'stage') eyeView(P3(4.4, 14.2, 3.1), P3(4.4, 40, 4.2), 72); else eyeView(P3(4.4, 40.6, 6.0), P3(4.4, 14, 2.2), 66);
  settle(); syncUI(); wake();
})));

// ---------- scroll: one scene per screen, settling on the nearest ----------
let target = 0, tween = null, lastInput = 0, touching = false, dirS = 0, lastT = 0;
const sceneNow = () => clamp(Math.round(target * N), 0, N);
const readScroll = () => { const r = section.getBoundingClientRect(); target = clamp01(-r.top / (section.offsetHeight - window.innerHeight)); };
const scrollFor = i => section.offsetTop + (i / N) * (section.offsetHeight - window.innerHeight);
function glide(i, dur = 900) { tween = { y0: window.scrollY, y1: scrollFor(i), t0: performance.now(), dur: reduced ? 1 : dur, i }; }
function step(d) {
  const i = (tween ? tween.i : sceneNow()) + d;
  if (i < 0) return;
  if (i > N) { tween = null; $('yyDrawings').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); return; }
  glide(i);
}
$('yyNext').addEventListener('click', () => step(1)); $('yyPrev').addEventListener('click', () => step(-1));
const take = () => { tween = null; lastInput = performance.now(); };
window.addEventListener('wheel', e => { if (!e.ctrlKey) take(); }, { passive: true });
window.addEventListener('touchstart', () => { touching = true; take(); }, { passive: true });
window.addEventListener('touchend', () => { touching = false; lastInput = performance.now(); }, { passive: true });
window.addEventListener('touchcancel', () => { touching = false; }, { passive: true });
window.addEventListener('keydown', e => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End'].includes(e.key)) take(); if (e.key === 'Escape' && eye) leaveEye(); });
window.addEventListener('mousedown', e => { if (e.target === document.documentElement) touching = true; });
window.addEventListener('mouseup', () => { if (touching) { touching = false; lastInput = performance.now(); } });
window.addEventListener('scroll', () => { readScroll(); if (!tween) { lastInput = performance.now(); if (Math.abs(target - lastT) > 1e-5) dirS = Math.sign(target - lastT); lastT = target; } onScene(); }, { passive: true });
function onScene() { const i = sceneNow(); if (ready && i !== sceneI) setScene(i); }
function snap() {
  if (tween || touching || performance.now() - lastInput < 220 || target <= 0 || target >= 1) return;
  const f = target * N, a = Math.floor(f + 1e-3); if (Math.abs(f - Math.round(f)) < 0.004) return;
  const t = f - a; glide(dirS < 0 ? (t < 0.86 ? a : a + 1) : (t > 0.14 ? a + 1 : a), 650);
}
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
  if (sceneI >= 0 && !eye) goal.h = heightFor(SCENES[sceneI]); wake();
}
window.addEventListener('resize', resize);

function overlay() {
  const f = target * N, r = section.getBoundingClientRect(), pinned = r.top <= 1 && r.bottom >= window.innerHeight - 1;
  for (const c of caps) {
    const k = +c.dataset.k, o = eye ? 0 : 1 - smooth(clamp01((Math.abs(f - k) - 0.2) / 0.25));
    c.style.opacity = o.toFixed(3); c.style.visibility = o > 0.01 ? 'visible' : 'hidden';
    c.style.transform = c.classList.contains('cap-title') ? `translate(-50%, ${(1 - o) * 20}px)` : `translateY(${(1 - o) * 20}px)`;
  }
  $('yyBar').style.height = (target * 100).toFixed(1) + '%';
  $('yyNext').classList.toggle('show', pinned && !eye); $('yyPrev').classList.toggle('show', pinned && target > 0.01 && !eye);
  $('yyFade').style.opacity = eye ? 0 : 1 - smooth(clamp01(f / 0.5));
}
let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (tween) {
    const k = clamp01((performance.now() - tween.t0) / tween.dur);
    window.scrollTo({ top: tween.y0 + (tween.y1 - tween.y0) * smooth(k), behavior: 'instant' });
    if (k >= 1) { tween = null; lastT = target; }
  } else snap();
  overlay();
  const r = section.getBoundingClientRect();
  if (!ready || r.bottom < 0 || r.top > window.innerHeight || dirty <= 0) return;
  dirty--; if (update(dt) || walk) dirty = Math.max(dirty, 3);
  renderer.render(scene, camera);
}
manager.onLoad = () => { renderer.shadowMap.needsUpdate = true; wake(20); };
readScroll(); resize(); requestAnimationFrame(frame);
window.__yuyuan = { go: i => { window.scrollTo({ top: scrollFor(i), behavior: 'instant' }); readScroll(); setScene(i, true); }, goal, now, G, rayG, camera, step: (n, dt = 0.05) => { for (let i = 0; i < n; i++) update(dt); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); }, settle: () => { for (let i = 0; i < 90; i++) update(0.05); renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); } };
