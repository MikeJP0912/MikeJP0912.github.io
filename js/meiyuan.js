// 01 Meiyuan — scroll-driven 3D story, realistic daylight look.
// Model: assets/models/meiyuan.glb, exported from "final rhino.3dm"; explode offsets come from
// the "分组导出.3dm" file (the exploded axonometric drawn for the portfolio).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeTextures } from './textures.js?v=7';
import { trees, TREE_KINDS } from './trees.js?v=6';
import { placeTags, numberTags } from './tags.js?v=1';

const section = document.getElementById('meiyuan');
const canvas = document.getElementById('meiyuanCanvas');
const labelsEl = document.getElementById('meiyuanLabels');
const loadingEl = document.getElementById('meiyuanLoading');
const pctEl = document.getElementById('meiyuanPct');
const barEl = document.getElementById('meiyuanBar');
const fadeEl = document.getElementById('meiyuanFade');
const caps = [...section.querySelectorAll('.cap')];
const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;

// ---------- realistic materials, per Rhino layer key ----------
// tri: side texture, top: top texture (world-space triplanar); colours follow the reference
// render (warm brick, pale stone paving, dark bronze metal, greenery) and the project's own renders.
const MATS = {
  // protected buildings: Nanjing blue-grey brick, grey tile roofs, light grey stucco trim
  hb_wall:     { tri: 'brickQing', top: 'roofFlat' },
  hb_detail:   { tri: 'plaster', top: 'roofFlat', tint: 0xd2d0cb },
  hb_roof:     { tri: 'roofTile', top: 'roofTile' },
  hb_glass:    { glass: 'clear' },
  hb_window:   { color: 0x4d4944, rough: 0.5 },
  white:       { tri: 'whiteConcrete', top: 'whiteConcrete' }, // new buildings: white concrete
  shops:       { tri: 'concrete', top: 'roofFlat', tint: 0xf3f0ea },
  // east complex: white frame grid with pastel infill panels (pink / blue / green / yellow / lilac / white)
  soho_frame:  { tri: 'whiteConcrete', top: 'whiteConcrete' },
  soho_facade: { tri: 'whiteConcrete', top: 'whiteConcrete' },
  soho_glass:  { glass: 'pastel' },
  ht_glass:    { glass: 'clear' },
  deck_glass:  { glass: 'clear' },
  mus_glass:   { glass: 'clear' },
  mus_body:    { tri: 'whiteConcrete', top: 'whiteConcrete' },
  mus_facade:  { tri: 'whiteConcrete', top: 'whiteConcrete' },
  mus_fold:    { tri: 'whiteConcrete', top: 'whiteConcrete' },
  mus_stagger: { tri: 'whiteConcrete', top: 'whiteConcrete' },
  mus_perf:    { tri: 'perforated', top: 'perforated', rough: 0.4, metal: 0.45 },
  mus_green:   { tri: 'grass', top: 'grass' },
  ht_panel:    { tri: 'whiteConcrete', top: 'whiteConcrete' },
  ht_louver:   { color: 0x5b4636, rough: 0.42, metal: 0.6 },
  ht_rod:      { color: 0x5b4636, rough: 0.42, metal: 0.6 },
  ht_slab:     { tri: 'whiteConcrete', top: 'whiteConcrete' },
  ht_entry:    { color: 0x3b2f27, rough: 0.4, metal: 0.6 },
  deck:        { tri: 'concrete', top: 'paving', mask: true },  // mask: green spaces from the masterplan get grass
  paving:      { tri: 'concrete', top: 'paving', mask: true },
  truss:       { color: 0xf1f0ec, rough: 0.45, metal: 0.15 },          // white painted steel (as in the Rhino views)
  canopy:      { color: 0x8c1d1d, rough: 0.5, metal: 0.3 },          // red steel arches (heritage group)
  canopySkin:  { image: 'assets/textures/canopy.jpg', rough: 0.55, opacity: 1 }, // the woven roof itself (70% in the diagram: DIAG_COLS)
  ctx_city:    { tri: 'plaster', top: 'roofFlat', vcol: true },   // plain walls, no windows
  ctx_ground:  { tri: 'concrete', top: 'sidewalk' },
  ctx_sidewalk:{ tri: 'concrete', top: 'sidewalkTile', tint: 0xb4b0a8 }, // a shade darker than the plazas
  ctx_road:    { tri: 'asphalt', top: 'asphalt' },
  garage:      { tri: 'concrete', top: 'paving' },
  misc:        { tri: 'concrete', top: 'roofFlat' },
};
const SKY_TOP = new THREE.Color(0x5d8fcc), SKY_HORIZON = new THREE.Color(0xdbe5ee), HAZE = 0xdbe5ee; // haze == horizon: no seam

// ---------- diagram palette for the explode (the portfolio's analysis-drawing colours) ----------
// [colour, alpha for transparent layers]; everything not listed is off-white massing.
const PAPER = 0xf5f5f2, RED = 0xc1121f;
const DIAG_COLS = {
  // the site's buildings are fully opaque in the diagram, glass included
  hb_roof: [0xe4e3df], hb_window: [0x8e8e8e], hb_glass: [0xb9bec2, 1],
  soho_glass: [0xdfe4e7, 1], ht_glass: [0xdfe4e7, 1], deck_glass: [0xdfe4e7, 1], mus_glass: [0xe8ecee, 1],
  mus_green: [0xdfe3d5], mus_perf: [0xd4d4d2], ht_louver: [0xc4c4c2], ht_rod: [0xc4c4c2], ht_entry: [0xb0b0ae],
  truss: [RED], canopy: [RED], canopySkin: [0xa3121c, 0.7], // the roof is 70% opaque in the diagram only
  paving: [0xecebe7], ctx_ground: [0xf1f0ec], ctx_sidewalk: [0xe6e5e1], ctx_road: [0xd6d5d1],
};
const DIAG = { value: 0 }; // 0 = realistic, 1 = diagram; shared by every material
// program-zoning chapter: each material can be flooded with its group's programme colour (uZoneOn 0..1 per group)
function addDiag(mat, key) {
  const [col, alpha] = DIAG_COLS[key] || [0xf7f6f2];
  const c = new THREE.Color(col);
  const zone = mat.userData.zone = { col: { value: new THREE.Color(0xffffff) }, on: { value: 0 } };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uDiag = DIAG; sh.uniforms.uDiagCol = { value: c };
    sh.uniforms.uZoneCol = zone.col; sh.uniforms.uZoneOn = zone.on;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDiag; uniform vec3 uDiagCol; uniform vec3 uZoneCol; uniform float uZoneOn;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, uDiagCol, uDiag);
        ${alpha != null ? `diffuseColor.a = mix(diffuseColor.a, ${alpha.toFixed(3)}, uDiag);` : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, uZoneCol, uZoneOn);
        diffuseColor.a = mix(diffuseColor.a, max(diffuseColor.a, 0.82), uZoneOn);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - uDiag;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.92, uDiag);');
  };
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => prevKey() + '|diag' + (alpha ?? '');
  return mat;
}
// dark linework that fades in with the diagram
const EDGE_MAT = new THREE.LineBasicMaterial({ color: 0x45454a, transparent: true, opacity: 0, depthWrite: false });
const EDGE_RED = new THREE.LineBasicMaterial({ color: 0x7a1018, transparent: true, opacity: 0, depthWrite: false });
const EDGE_GROUND = new THREE.LineBasicMaterial({ color: 0x9a9a9e, transparent: true, opacity: 0, depthWrite: false }); // plot outlines, lighter
const EDGE_GROUPS = new Set(['heritage', 'museum', 'gallery', 'hotel', 'soho', 'truss', 'canopy', 'other', 'ground']);
const edgeLines = [];

// ---------- explode: vertical, in place ----------
// The site plots (paving, parcels, ground) and the buildings never move; the truss and the woven roof rise above
// them. Groups come from the portfolio's exploded file.
const EXPLODE_Y = { truss: 95, canopy: 130 }; // the buildings stay on the ground; only the truss and the roof rise
const LIFT = { truss: 40, canopy: 62 }; // first beat: roof and truss lift off together
const GROUND_KEYS = new Set(['paving', 'ctx_ground', 'ctx_sidewalk', 'ctx_road']); // stay put, never fade

// ---------- generation-logic chapter: the truss grows out from the axes' crossing, the roof vaults rise bay by bay ----------
const AXIS_X = -58, AXIS_Z = -8.6;                 // where the N-S and the diagonal truss arms cross (plan, metres)
const TRUSS_R = { value: 1e5 };                    // truss shown within this plan radius of the crossing
const ROOF_GROW = { value: 1 }, ROOF_BASE = { value: 0.8 }; // 0 = flat sheet at the base height, 1 = full vaults
const ROOF_X0 = -22.6, ROOF_X1 = 77.3;
// program-zoning chapter: Sasaki-style programme colours per design group (k = order the colours come in)
const ZONE_OF = {
  heritage: { k: 'heritage', col: 0xef3e5b }, museum: { k: 'museum', col: 0x8c62c4 }, gallery: { k: 'gallery', col: 0xe17bc4 },
  hotel: { k: 'hotel', col: 0x139f7e }, other: { k: 'hotel', col: 0x139f7e }, soho: { k: 'soho', col: 0xf7b52c },
  canopy: { k: 'canopy', col: 0x2aa7df }, truss: { k: 'canopy', col: 0x2aa7df },
};
const ZONE_ORDER = ['heritage', 'museum', 'gallery', 'hotel', 'soho', 'canopy'];
const ZONE_UNIS = {};
function addTrussReveal(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uTrussR = TRUSS_R;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPlan;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlan = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPlan; uniform float uTrussR;')
      .replace('void main() {', `void main() {\n if (length(vPlan - vec2(${AXIS_X.toFixed(1)}, ${AXIS_Z.toFixed(1)})) > uTrussR) discard;`);
  };
  const k = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (k ? k() : '') + '|truss-reveal';
  mat.needsUpdate = true;
}
// the truss's diagonal arm runs on across the woven roof as a band: draw that band in black and white
// (a separate piece in the Rhino model, merged into the roof mesh on export; its valley edges measure
//  18 m wide, centred on z = -31 - 0.465 (x + 8): the diagonal truss line continued east)
function addRidgeMono(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRidge;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRidge = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRidge;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float zc = -31.0 - 0.465 * (vRidge.x + 8.0);
          float band = 1.0 - smoothstep(8.85, 9.15, abs(vRidge.y - zc));
          float l = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          l = mix(0.96, l, 0.42); // pale: white with grey weave, as in the Rhino view
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(l), band);
        }`);
  };
  const k = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (k ? k() : '') + '|ridge-mono';
  mat.needsUpdate = true;
}
function addRoofGrow(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uGrow = ROOF_GROW; sh.uniforms.uBase = ROOF_BASE;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGrow; uniform float uBase;')
      .replace('#include <project_vertex>', `
        vec4 wpG = modelMatrix * vec4(transformed, 1.0);
        float fx = clamp((wpG.x - ${ROOF_X0.toFixed(1)}) / ${(ROOF_X1 - ROOF_X0).toFixed(1)}, 0.0, 1.0);
        float fG = smoothstep(0.0, 1.0, clamp(uGrow * 1.6 - fx * 0.6, 0.0, 1.0));
        wpG.y = uBase + (wpG.y - uBase) * fG;
        vec4 mvPosition = viewMatrix * wpG;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  const k = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (k ? k() : '') + '|roof-grow';
  mat.needsUpdate = true;
}

const TRUSS_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); addTrussReveal(TRUSS_DEPTH);
const ROOF_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); addRoofGrow(ROOF_DEPTH);

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // redrawn only when what casts the shadows changes: see shadowState()
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(HAZE, 700, 3400);
const camera = new THREE.PerspectiveCamera(28, 1, 5, 9000);
const TEX = makeTextures(renderer);

// sky dome: gradient + soft procedural clouds
function makeSky(clouds) {
  return new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: SKY_TOP }, horizon: { value: SKY_HORIZON }, clouds: { value: clouds ? 1 : 0 },
      diag: { value: 0 }, paper: { value: new THREE.Color(PAPER) } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 horizon; uniform float clouds; uniform float diag; uniform vec3 paper; varying vec3 vDir;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*n2(p); p*=2.03; a*=0.5; } return s; }
      void main(){
        float h = vDir.y;
        vec3 col = mix(horizon, top, pow(smoothstep(0.0, 0.6, h), 0.8));
        if (clouds > 0.5 && h > 0.0) {
          vec2 uv = vDir.xz / (h + 0.12) * 1.6;
          float c = fbm(uv + vec2(3.0, 1.0));
          c = smoothstep(0.52, 0.78, c) * smoothstep(0.02, 0.22, h);
          col = mix(col, vec3(1.0), c * 0.85);
        }
        col = mix(col, paper * 1.06, diag);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
}
const sky = makeSky(true); sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
const FOG_REAL = new THREE.Color(HAZE), FOG_DIAG = new THREE.Color(PAPER);
// drawing grid on the ground for the diagram phase
const grid = new THREE.GridHelper(4000, 200, 0x8d8d8f, 0x8d8d8f);
grid.material.transparent = true; grid.material.opacity = 0; grid.material.depthWrite = false;
grid.position.y = -2.0; grid.visible = false; scene.add(grid);
// image-based light from a cloudless copy of the sky (reflections on glass and metal)
{
  const envScene = new THREE.Scene();
  const envSky = makeSky(false);
  envSky.material.uniforms.top.value = new THREE.Color(0xa9bed6); // softer, less blue fill light
  envSky.material.uniforms.horizon.value = new THREE.Color(0xe6e9ea);
  envScene.add(envSky);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(5000, 32), new THREE.MeshBasicMaterial({ color: 0x9c968b }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -20; envScene.add(ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.75;
}
const sun = new THREE.DirectionalLight(0xfff1df, 2.7);
sun.position.set(-300, 430, 160);
sun.castShadow = true;
sun.shadow.mapSize.set(isSmall ? 2048 : 4096, isSmall ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -460, right: 460, top: 460, bottom: -460, near: 10, far: 1600 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.4;
scene.add(sun);
const fill = new THREE.AmbientLight(0xffffff, 0); // neutral fill for the diagram phase (no blue sky light)
scene.add(fill);

const model = new THREE.Group();
scene.add(model);
const groups = {};      // group -> THREE.Group (animated)
const contextMats = []; // fade during explode

// ---------- triplanar material ----------
function triplanar(spec) {
  const mat = new THREE.MeshStandardMaterial({
    color: spec.tint ?? 0xffffff, roughness: spec.rough ?? 0.88, metalness: spec.metal ?? 0, side: THREE.DoubleSide,
  });
  const side = TEX[spec.tri], top = TEX[spec.top || spec.tri];
  mat.onBeforeCompile = sh => {
    sh.uniforms.triSide = { value: side.map }; sh.uniforms.triTop = { value: top.map };
    sh.uniforms.triSideScale = { value: 1 / side.size }; sh.uniforms.triTopScale = { value: 1 / top.size };
    if (spec.mask) sh.uniforms.triSite = { value: SITE_GROUND };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTriPos; varying vec3 vTriN;
        ${spec.vcol ? 'attribute vec4 color; varying vec3 vTriCol;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTriPos = position; vTriN = normal; ${spec.vcol ? 'vTriCol = color.rgb;' : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D triSide; uniform sampler2D triTop; uniform float triSideScale; uniform float triTopScale;
        varying vec3 vTriPos; varying vec3 vTriN; ${spec.vcol ? 'varying vec3 vTriCol;' : ''}
        ${spec.mask ? 'uniform sampler2D triSite;' : ''}`)
      .replace('#include <map_fragment>', `
        vec3 tn = normalize(vTriN);
        vec3 bw = pow(abs(tn), vec3(8.0)); bw /= (bw.x + bw.y + bw.z);
        vec3 sx = texture2D(triSide, vTriPos.zy * triSideScale).rgb;
        vec3 sz = texture2D(triSide, vTriPos.xy * triSideScale).rgb;
        vec3 sy = texture2D(triTop, vTriPos.xz * triTopScale).rgb;
        ${spec.mask ? `{
          // the masterplan's paving layers, already resampled onto the model's own ground plan: the texture spans
          // x -157.222 .. 167.990, z -82.041 .. 83.432 (m) linearly, warped so its paving edges sit on the final
          // Rhino 铺地 / 人行道 lines
          vec2 muv = vec2((vTriPos.x + 157.222) / 325.212, (vTriPos.z + 82.041) / 165.473);
          float inb = step(0.0, muv.x) * step(muv.x, 1.0) * step(0.0, muv.y) * step(muv.y, 1.0);
          // ground materials straight from the masterplan (paving, terrazzo rings, blue tiles, water, lawns)
          sy = mix(sy, texture2D(triSite, muv).rgb, inb);
        }` : ''}
        vec3 sideC = sx * bw.x + sz * bw.z;
        ${spec.vcol ? 'sideC *= vTriCol; sy *= mix(vec3(1.0), vTriCol, 0.35);' : ''}
        diffuseColor.rgb *= sideC + sy * bw.y;`);
  };
  mat.customProgramCacheKey = () => `tri-${spec.tri}-${spec.top}-${!!spec.vcol}-${!!spec.mask}`;
  return mat;
}
const imgLoader = new THREE.TextureLoader();
// site ground: the masterplan PSD's paving layers (no shadows / linework / roofs), same crop as the colour layer
const SITE_GROUND = imgLoader.load('assets/textures/meiyuan_ground.webp?v=9', () => { needsRender = true; });
SITE_GROUND.flipY = false; SITE_GROUND.colorSpace = THREE.SRGBColorSpace;
SITE_GROUND.wrapS = SITE_GROUND.wrapT = THREE.ClampToEdgeWrapping;
SITE_GROUND.anisotropy = renderer.capabilities.getMaxAnisotropy();
function materialFor(group, key) {
  if (key === 'canopy' && group === 'canopy') key = 'canopySkin';
  const mat = baseMaterial(key);
  if (!mat.transparent) Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }); // room for edge lines
  return addDiag(mat, key);
}
function baseMaterial(key) {
  const spec = MATS[key] || MATS.misc;
  if (spec.tri) return triplanar(spec);
  if (spec.glass === 'clear') return new THREE.MeshStandardMaterial({
    color: 0x5f7584, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
  if (spec.glass === 'light') return new THREE.MeshStandardMaterial({ // pale sky-reflecting glass, reads light from above
    color: 0xc9d6de, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.1 });
  if (spec.glass === 'pastel') // tinted glass, one pastel colour per pane between the facade's mullions, as see-through as the hotel's
    return new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.5,
      depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
  if (spec.glass === 'frosted') return new THREE.MeshStandardMaterial({
    color: 0xe9eef0, roughness: 0.35, metalness: 0, transparent: true, opacity: 0.82, side: THREE.DoubleSide });
  if (spec.image) {
    const t = imgLoader.load(spec.image, () => { needsRender = true; });
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return new THREE.MeshStandardMaterial({ map: t, roughness: spec.rough, side: THREE.DoubleSide,
      ...(spec.opacity != null && { transparent: true, opacity: spec.opacity }) });
  }
  return new THREE.MeshStandardMaterial({ color: spec.color, roughness: spec.rough ?? 0.8, metalness: spec.metal ?? 0, side: THREE.DoubleSide });
}

// ground plane continuing the city into the haze
{
  DIAG_COLS.plane = [0xf7f7f4];
  const g = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), addDiag(triplanar({ tri: 'asphalt', top: 'asphalt', tint: 0xf2f0ec }), 'plane')); // the gaps between plots read as streets
  g.geometry.rotateX(-Math.PI / 2); // bake rotation so triplanar sees the plane in xz
  g.position.y = -2.2; g.receiveShadow = true;
  groups.ground = new THREE.Group(); groups.ground.name = 'ground'; model.add(groups.ground);
  groups.ground.add(g);
}

// outer city: procedural city blocks beyond the modelled context. Every building stands on its own paved plot,
// streets are the gaps between plots, and no plot is placed where the model already has plots or sidewalks.
function buildOuterCity(occupied) {
  const PAL = [0xe8e3da, 0xddd6ca, 0xcfc6b8, 0xe9ebec, 0xd6d9dc, 0xb9876c, 0xa8735c, 0xc9b8a0, 0xf0ede6, 0xc4c9ce];
  let s = 12345; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pos = [], nor = [], col = [], idx = [];
  const plot = { pos: [], nor: [], col: [], idx: [] };
  const box = (x, z, w, d, h, c, y0 = -2, T = null) => {
    const P = T || { pos, nor, col, idx };
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = h;
    const faces = [
      [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]],
      [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [-1, 0, 0]],
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]],
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
      [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0]],
    ];
    const cc = new THREE.Color(c);
    for (const f of faces) {
      const b = P.pos.length / 3;
      for (let k = 0; k < 4; k++) { P.pos.push(...f[k]); P.nor.push(...f[4]); P.col.push(cc.r, cc.g, cc.b, 1); }
      P.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  };
  const STEP = 90, ROAD = 20, R = 3200, PW = STEP - ROAD;
  for (let gx = -R; gx <= R; gx += STEP) for (let gz = -R; gz <= R; gz += STEP) {
    const cx = gx + STEP / 2, cz = gz + STEP / 2;
    const dist = Math.hypot(cx, cz);
    if (dist > R) continue;
    // skip any plot that would overlap the modelled plots / sidewalks (sample a 3 x 3 grid incl. corners)
    let hit = false;
    for (const ox of [-0.5, 0, 0.5]) for (const oz of [-0.5, 0, 0.5]) if (!hit && occupied(cx + ox * (PW + 8), cz + oz * (PW + 8))) hit = true;
    if (hit) continue;
    box(cx, cz, PW, PW, 0.9, 0xffffff, -2.2, plot); // the plot itself, kerb height above the road
    if (r() < 0.22) continue; // open plot / courtyard
    const n = r() < 0.65 ? 1 : 2;
    const near = Math.min(1, Math.max(0, (dist - 700) / 1400)); // keep the nearest ring low
    for (let i = 0; i < n; i++) {
      const w = 18 + r() * 30, d = 14 + r() * 26;
      const x = cx + (r() - 0.5) * (PW - 12 - w), z = cz + (r() - 0.5) * (PW - 12 - d);
      const tall = near > 0.4 && r() < 0.05;
      const h = tall ? 45 + r() * 70 : 8 + r() * (12 + 10 * near);
      box(x, z, w, d, Math.round(h / 3.2) * 3.2, PAL[Math.floor(r() * PAL.length)], 0.5);
    }
  }
  const mk = (P, mat) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(P.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(P.col, 4));
    geo.setIndex(P.idx);
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m;
  };
  groups.outer = new THREE.Group(); groups.outer.name = 'outer'; model.add(groups.outer);
  groups.outer.add(mk({ pos, nor, col, idx }, triplanar({ tri: 'plaster', top: 'roofFlat', vcol: true })));
  groups.outer.add(mk(plot, addDiag(triplanar({ tri: 'concrete', top: 'sidewalk' }), 'ctx_ground')));
  needsRender = true;
}
// see-through massing for the buildings around the site. A depth-only copy is drawn after every solid object,
// so each building shows just its nearest faces (no doubled back walls) blended at GHOST_OPACITY over what is behind.
const GHOST_OPACITY = 0.5;
// ---------- streets: road markings, traffic lights, street lamps (realistic look only; hidden in the diagram palette) ----------
// Road centrelines / half-widths measured from the model's road minus sidewalk / plot meshes. Each run is one
// straight stretch between junctions; cw0 / cw1 = a crosswalk, stop line and signal at that end.
const STREET_RUNS = [
  { p0: [-108, -85.5], p1: [141, -85.5], half: 5.25, centre: 'dashed', lanes: [], cw0: true, cw1: true },                  // north road
  { p0: [158, -84.7], p1: [295, -76.8], half: 5, centre: 'dashed', lanes: [], cw0: true, cw1: false },                     // its east continuation
  { p0: [76.5, -91], p1: [86, -130], half: 3, centre: 'none', lanes: [], cw0: true, cw1: false, sig: false },             // lanes north off it
  { p0: [126.5, -91], p1: [127.5, -130], half: 2.5, centre: 'none', lanes: [], cw0: true, cw1: false, sig: false },
  { p0: [148.5, -76], p1: [164.7, 78], half: 3.5, centre: 'dashed', lanes: [], cw0: true, cw1: true },                     // east road
  { p0: [-139.6, -58], p1: [-174.3, 44], half: 11.5, centre: 'double', lanes: [3.83, 7.66], cw0: true, cw1: true, zebra0: false, start0: 0 }, // west road (its north crosswalk sits further up: FREE_CROSSWALKS[0])
  { p0: [-193.4, 86], p1: [-238.3, 220], half: 9.5, centre: 'double', lanes: [3.17, 6.33], cw0: true, cw1: false },
  { p0: [-160, -89.5], p1: [-245, -112.6], half: 11.5, centre: 'double', lanes: [3.83, 7.66], cw0: true, cw1: true },      // road WNW of the NW junction
  { p0: [-258, -119], p1: [-300, -130.5], half: 11.5, centre: 'double', lanes: [3.83, 7.66], cw0: true, cw1: false },
  { p0: [-300, 47.9], p1: [-208, 57.6], half: 15.25, centre: 'double', lanes: [3.81, 7.62, 11.43], cw0: false, cw1: true, zebra1: false, start1: 2 }, // south road, west of the SW junction (its crosswalk: FREE_CROSSWALKS[2])
  { p0: [-156, 63.1], p1: [148, 95.3], half: 15.25, centre: 'double', lanes: [3.81, 7.62, 11.43], cw0: true, cw1: true, zebra0: false, start0: 1 }, // its west crosswalk: FREE_CROSSWALKS[1]
  { p0: [184, 99.15], p1: [295, 110.9], half: 15.25, centre: 'double', lanes: [3.81, 7.62, 11.43], cw0: true, cw1: false },
];
// crosswalks not tied to a run end: a (kerb) -> b (kerb) along the walking line; stripes only where the road is
const FREE_CROSSWALKS = [
  { a: [-186, -71], b: [-121, -71] }, // across the NW junction throat, north of the island (instead of the west road's north end)
  { a: [-159, 46], b: [-183, 86] },   // SW junction: site corner -> the block corner across (instead of the south road's west end)
  { a: [-196, 42], b: [-209, 75] },   // SW junction, west side: across the junction mouth (instead of the south road's west segment end)
];
const streetGroup = new THREE.Group(); streetGroup.visible = false; scene.add(streetGroup);
// entourage: Polyfork low-poly models (polyfork.dev, CC BY 4.0, credited in the footer); lives in streetGroup,
// so it shows in the realistic look only
const CAR_SLOTS = [], FURN_SLOTS = [], POLE_SLOTS = []; // POLE_SLOTS: street lamps and signals, kept clear of trees
let entSeed = 7; const entRand = () => ((entSeed = (entSeed * 16807) % 2147483647) / 2147483647);
const MARK_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
function roadHeightSampler(road) { // 1 m height raster of the road surface
  const X0 = -270, Z0 = -190, W = 540, H = 380, hg = new Float32Array(W * H).fill(NaN);
  road.updateMatrixWorld(true);
  const e = road.matrixWorld.elements, p = road.geometry.attributes.position, ix = road.geometry.index?.array, cnt = ix ? ix.length : p.count;
  const T = i => [e[0] * p.getX(i) + e[4] * p.getY(i) + e[8] * p.getZ(i) + e[12], e[2] * p.getX(i) + e[6] * p.getY(i) + e[10] * p.getZ(i) + e[14], e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13]];
  for (let t = 0; t < cnt; t += 3) {
    const a = T(ix ? ix[t] : t), b = T(ix ? ix[t + 1] : t + 1), c = T(ix ? ix[t + 2] : t + 2);
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-9) continue;
    const gx0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - X0)), gx1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]) - X0));
    const gz0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - Z0)), gz1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1]) - Z0));
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const px = X0 + gx + 0.5, pz = Z0 + gz + 0.5;
      const l1 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (pz - c[1])) / den, l2 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (pz - c[1])) / den;
      if (l1 >= -0.02 && l2 >= -0.02 && l1 + l2 <= 1.02) hg[gz * W + gx] = l1 * a[2] + l2 * b[2] + (1 - l1 - l2) * c[2];
    }
  }
  return (x, z) => { const v = hg[Math.floor(z - Z0) * W + Math.floor(x - X0)]; return Number.isFinite(v) ? v : 0.4; };
}
function buildStreets(road, occupied) {
  // Markings after GB 5768.3 (urban roads): double yellow solid centre line on multi-lane roads, single yellow
  // dashed (4 m / 6 m) on two-lane roads; white lane lines dashed (6 m / 9 m), solid for the last 30 m before a
  // stop line; solid white edge lines; stop line 0.4 m; zebra 0.45 m stripes / 0.6 m gaps, 4 m long, 1.5 m beyond
  // the stop line. Crosswalks sit where the kerbs on both sides are still straight and never leave the carriageway.
  const yAt = roadHeightSampler(road);
  const WHITE = [0.93, 0.93, 0.9], YELLOW = [0.98, 0.75, 0.15];
  const mP = [], mC = [];
  const parts = [];
  for (const r of STREET_RUNS) {
    const dx = r.p1[0] - r.p0[0], dz = r.p1[1] - r.p0[1], L = Math.hypot(dx, dz), t = [dx / L, dz / L], n = [-t[1], t[0]]; // n = right of +t
    const at = (s, o) => [r.p0[0] + t[0] * s + n[0] * o, r.p0[1] + t[1] * s + n[1] * o];
    const onRoad = (s, o) => !occupied(...at(s, o));
    // a painted rectangle s0..s1 along, o0..o1 across, split every 4 m so it hugs the road surface
    const quad = (s0, s1, o0, o1, col) => {
      for (let a = s0; a < s1 - 1e-3; a += 4) {
        const b = Math.min(s1, a + 4), q = [at(a, o0), at(b, o0), at(b, o1), at(a, o1)].map(([x, z]) => [x, yAt(x, z) + 0.06, z]);
        for (const k of [0, 1, 2, 0, 2, 3]) { mP.push(...q[k]); mC.push(...col); }
      }
    };
    // junction mouth at each end: walking in from the junction, the first place both kerbs are built up
    // (so a driveway or side lane further along does not count)
    const kerb = r.half + 1.8, mouth = end => {
      const dir = end ? -1 : 1, from = end ? L + 12 : -12;
      let hit = 0;
      for (let s = from; Math.abs(s - from) < 70; s += dir * 0.5) {
        hit = !onRoad(s, -kerb) && !onRoad(s, kerb) ? hit + 1 : 0;
        if (hit >= 4) return s - dir * 1.5;
      }
      return end ? L : 0;
    };
    const ZW = 4, GAP = 1.5; // zebra length along the road, stop line distance behind it
    const cw = [r.cw0, r.cw1];
    const m0 = cw[0] ? mouth(0) : 0, m1 = cw[1] ? mouth(1) : L;
    const z0 = m0 + 0.5, z1 = m1 - 0.5;                         // zebra outer edges (just inside the straight kerbs)
    let sA = cw[0] ? z0 + ZW + GAP + 0.4 : 0, sB = cw[1] ? z1 - ZW - GAP - 0.4 : L; // lines run between the stop lines
    // start0 / start1: that end stops at a free crosswalk instead (it may sit at an angle): stop line parallel to it,
    // GAP short of it; lo(o) / hi(o) = where that stop line's edge nearest the crosswalk crosses offset o
    let lo = () => -Infinity, hi = () => Infinity;
    const fcs = [r.start0, r.start1].map(i => i !== undefined && FREE_CROSSWALKS[i]);
    const stopAt = (fc, end) => {
      const cl = Math.hypot(fc.b[0] - fc.a[0], fc.b[1] - fc.a[1]), cu = [(fc.b[0] - fc.a[0]) / cl, (fc.b[1] - fc.a[1]) / cl];
      let cv = [-cu[1], cu[0]]; if ((cv[0] * t[0] + cv[1] * t[1] < 0) !== !!end) cv = [-cv[0], -cv[1]]; // normal pointing into this run
      const c = [fc.a[0] + cv[0] * (2 + GAP), fc.a[1] + cv[1] * (2 + GAP)], tv = t[0] * cv[0] + t[1] * cv[1];
      return o => ((c[0] - r.p0[0] - n[0] * o) * cv[0] + (c[1] - r.p0[1] - n[1] * o) * cv[1]) / tv;
    };
    if (fcs[0]) { lo = stopAt(fcs[0], 0); sA = Math.min(lo(-r.half), lo(r.half)) + 0.4; }
    if (fcs[1]) { hi = stopAt(fcs[1], 1); sB = Math.max(hi(-r.half), hi(r.half)) - 0.4; }
    const span = (s0, s1, o0, o1, col) => {
      s0 = Math.max(s0, lo((o0 + o1) / 2) + 0.4); s1 = Math.min(s1, hi((o0 + o1) / 2) - 0.4); if (s1 > s0) quad(s0, s1, o0, o1, col);
    };
    const dashed = (o, w, col, on, gap, s0 = sA, s1 = sB) => { for (let s = s0; s < s1; s += on + gap) span(s, Math.min(s + on, s1), o - w / 2, o + w / 2, col); };
    // centre line
    if (r.centre === 'double') { span(sA, sB, -0.25, -0.1, YELLOW); span(sA, sB, 0.1, 0.25, YELLOW); }
    else if (r.centre === 'dashed') { // two-lane road: dashed, solid on the junction approaches
      const a0 = cw[0] ? Math.min(sA + 30, sB) : sA, b0 = cw[1] ? Math.max(sB - 30, a0) : sB;
      span(sA, a0, -0.075, 0.075, YELLOW); dashed(0, 0.15, YELLOW, 4, 6, a0, b0); span(b0, sB, -0.075, 0.075, YELLOW);
    }
    // lane lines: the inbound side of each end turns solid for the last 30 m (guide lanes)
    for (const o of r.lanes) for (const side of [-1, 1]) {
      const inbEnd = side > 0 ? 1 : 0; // right of +t carries traffic toward p1
      const a0 = inbEnd === 0 && cw[0] ? Math.min(sA + 30, sB) : sA, b0 = inbEnd === 1 && cw[1] ? Math.max(sB - 30, sA) : sB;
      span(sA, a0, side * o - 0.075, side * o + 0.075, WHITE); dashed(side * o, 0.15, WHITE, 6, 9, a0, b0); span(b0, sB, side * o - 0.075, side * o + 0.075, WHITE);
    }
    span(sA, sB, -r.half + 0.3, -r.half + 0.45, WHITE); span(sA, sB, r.half - 0.45, r.half - 0.3, WHITE); // edge lines
    for (const end of [0, 1]) {
      if (!cw[end]) continue;
      const zs = end ? z1 - ZW : z0, sStop = end ? sB : sA - 0.4, inb = end ? [0.3, r.half - 0.3] : [-r.half + 0.3, -0.3];
      // zebra: stripes parallel to the traffic, only where the whole stripe is on the carriageway
      if (r[`zebra${end}`] !== false) for (let o = -r.half + 0.5; o + 0.45 <= r.half - 0.5; o += 1.05) {
        const oc = o + 0.225;
        if ([0, ZW / 2, ZW].every(d => onRoad(zs + d, oc))) span(zs, zs + ZW, o, o + 0.45, WHITE);
      }
      const angled = !!fcs[end], edge = end ? o => hi(o) - 0.4 : lo; // near (run-side) edge of the angled stop line
      if (angled) { // stop line parallel to the free crosswalk
        const q = [[edge(inb[0]), inb[0]], [edge(inb[0]) + 0.4, inb[0]], [edge(inb[1]) + 0.4, inb[1]], [edge(inb[1]), inb[1]]]
          .map(([ss, o]) => { const [x, z] = at(ss, o); return [x, yAt(x, z) + 0.06, z]; });
        for (const k of [0, 1, 2, 0, 2, 3]) { mP.push(...q[k]); mC.push(...WHITE); }
      } else span(sStop, sStop + 0.4, inb[0], inb[1], WHITE); // stop line across the inbound lanes
      if (r.sig === false) continue;
      // signal: pole on the inbound kerb at the stop line, arm over the inbound lanes, head facing the approaching cars
      const side = end ? 1 : -1, sP = angled ? edge(side * (r.half + 1.3)) : sStop;
      const sgn = end ? 1 : -1, [px, pz] = at(sP + 0.2, side * (r.half + 1.3)), arm = Math.min(r.half * 0.8, 7.5);
      parts.push({ kind: 'signal', x: px, z: pz, y: yAt(...at(angled ? edge(side * (r.half - 0.5)) : sStop, side * (r.half - 0.5))), ax: -n[0] * side, az: -n[1] * side, arm, fx: -t[0] * sgn, fz: -t[1] * sgn });
    }
    // street lamps on both kerbs every 30 m, kept off the crosswalks
    for (let s = sA + 8; s < sB - 4; s += 30) for (const side of [-1, 1]) {
      const [x, z] = at(s, side * (r.half + 1.0));
      parts.push({ kind: 'lamp', x, z, y: yAt(...at(s, side * (r.half - 0.5))), ax: -n[0] * side, az: -n[1] * side });
    }
    // street furniture in the lamp line, one 30 m module per lamp (Polyfork): bench + bin and bike rack in turn,
    // a hydrant every third module, one bus shelter per side of a main road; bollards at the crosswalk corners
    if (r.sig !== false) {
      const mods = Math.max(0, Math.ceil((sB - 4 - (sA + 8)) / 30)), mid = Math.floor(mods / 2);
      for (let k = 0, s = sA + 8; s < sB - 4; s += 30, k++) for (const side of [-1, 1]) {
        const out = [n[0] * side, n[1] * side];
        const put = (kind, ds, off, f) => { if (s + ds > sB - 3) return; const [x, z] = at(s + ds, side * (r.half + off)); FURN_SLOTS.push({ kind, x, z, fx: f[0], fz: f[1] }); };
        if (k % 2 === 0) { put('bench', 12, 1.0, out); put('bin', 14, 1.0, out); }
        else { put('rack', 12, 1.0, out); for (const d of [-0.65, 0, 0.65]) put('bike', 12 + d, 1.0, out); }
        if (k % 3 === 1) put('hydrant', 4, 1.0, out);
        if (r.lanes.length && k === mid) put('shelter', 21, 2.2, [-out[0], -out[1]]);
      }
      for (const end of [0, 1]) if (cw[end] && r[`zebra${end}`] !== false) {
        const zs = end ? z1 - ZW : z0;
        for (const side of [-1, 1]) for (const s of [zs - 1.2, zs + ZW + 1.2]) {
          const [x, z] = at(s, side * (r.half + 0.6)); FURN_SLOTS.push({ kind: 'bollard', x, z, fx: t[0], fz: t[1] });
        }
      }
    }
    // car slots (Polyfork entourage): one per lane every 10-55 m between the stop lines, heading with the traffic
    if (r.sig !== false) {
      const bounds = [0, ...r.lanes, r.half - 0.3];
      for (let k = 0; k + 1 < bounds.length; k++) for (const side of [-1, 1]) {
        const o = side * (bounds[k] + bounds[k + 1]) / 2;
        for (let s = Math.max(sA, lo(o) + 0.4) + 4 + entRand() * 20; s < Math.min(sB, hi(o) - 0.4) - 4; s += 10 + entRand() * 45) {
          const [x, z] = at(s, o);
          if (onRoad(s, o)) CAR_SLOTS.push({ x, z, y: yAt(x, z), hx: t[0] * side, hz: t[1] * side, wide: r.lanes.length > 0 });
        }
      }
    }
  }
  // free crosswalks: 4 m wide band along a -> b, 0.45 m stripes every 1.05 m, stripes parallel to the traffic
  for (const { a, b } of FREE_CROSSWALKS) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], v = [-u[1], u[0]];
    const P = (s, o) => [a[0] + u[0] * s + v[0] * o, a[1] + u[1] * s + v[1] * o];
    for (let s = 0.5; s + 0.45 <= L - 0.5; s += 1.05) {
      for (let o = -2; o < 2 - 1e-3; o += 1) { // 1 m pieces, each only on the carriageway, so the ends follow curved kerbs
        if (occupied(...P(s + 0.225, o + 0.5))) continue;
        const q = [P(s, o), P(s + 0.45, o), P(s + 0.45, o + 1), P(s, o + 1)].map(([x, z]) => [x, yAt(x, z) + 0.06, z]);
        for (const k of [0, 1, 2, 0, 2, 3]) { mP.push(...q[k]); mC.push(...WHITE); }
      }
    }
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute(mP, 3));
  mg.setAttribute('color', new THREE.Float32BufferAttribute(mC, 3));
  mg.computeVertexNormals();
  const marks = new THREE.Mesh(mg, MARK_MAT); marks.receiveShadow = true; marks.renderOrder = 2; streetGroup.add(marks);
  // poles, arms, heads: boxes / cylinders in each part's own frame (u = arm direction, f = facing), merged into one mesh
  const geos = [], M = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  const piece = (g, col, part, lx, ly, lz) => {
    const u = new THREE.Vector3(part.ax, 0, part.az).normalize(), w = new THREE.Vector3().crossVectors(u, up);
    M.makeBasis(u, up, w).setPosition(part.x + u.x * lx + w.x * lz, part.y + ly, part.z + u.z * lx + w.z * lz);
    g.applyMatrix4(M);
    const c = new THREE.Color(col), arr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < arr.length; i += 3) { arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); g.deleteAttribute('uv'); geos.push(g.index ? g.toNonIndexed() : g);
  };
  const POLE = 0x5b6168, HEAD = 0x1d2023;
  for (const pt of parts) {
    POLE_SLOTS.push([pt.x, pt.z]);
    if (pt.kind === 'lamp') {
      piece(new THREE.CylinderGeometry(0.09, 0.13, 9, 8), POLE, pt, 0, 4.5, 0);
      piece(new THREE.BoxGeometry(2.2, 0.1, 0.1), POLE, pt, 1.1, 8.9, 0);
      piece(new THREE.BoxGeometry(0.8, 0.16, 0.32), 0xd9d6cc, pt, 2.2, 8.85, 0);
    } else {
      piece(new THREE.CylinderGeometry(0.12, 0.16, 6.6, 10), POLE, pt, 0, 3.3, 0);
      piece(new THREE.BoxGeometry(pt.arm, 0.16, 0.16), POLE, pt, pt.arm / 2, 6.3, 0);
      // the head hangs off the arm's end; its lamps face the cars (+f), which is +/- w in the arm frame
      const fw = Math.sign(new THREE.Vector3().crossVectors(new THREE.Vector3(pt.ax, 0, pt.az), up).dot(new THREE.Vector3(pt.fx, 0, pt.fz))) || 1;
      piece(new THREE.BoxGeometry(1.15, 0.42, 0.34), HEAD, pt, pt.arm - 0.8, 5.95, 0);
      [0xff3b30, 0xffb000, 0x2bd96b].forEach((c, i) => piece(new THREE.BoxGeometry(0.26, 0.26, 0.06), c, pt, pt.arm - 1.17 + i * 0.37, 5.95, fw * 0.19));
      piece(new THREE.BoxGeometry(0.3, 0.3, 0.3), HEAD, pt, 0, 2.7, fw * 0.25); // pedestrian signal on the pole
    }
  }
  const furn = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 }));
  furn.castShadow = true; furn.receiveShadow = true; streetGroup.add(furn);
}
// ---------- entourage: Polyfork cars in the lanes; people, benches and bikes on open paving ----------
const ENT_DIR = 'assets/models/entourage/';
const ENT = {
  cars: ['town-car-56eeb6', 'compact-hatchback-386417', 'city-taxi-eefa91', 'family-crossover-suv-42027f'],
  bus: 'city-bus-49fd97',
  people: ['traveller-92f20c', 'family-traveller-9af47e', 'schoolkid-da94c1'],
  // street furniture, keyed by FURN_SLOTS kind (model front = +z)
  furn: { bench: 'park-bench-dc8b62', bin: 'street-bin-770173', rack: 'bicycle-parking-rack-282058', bike: 'city-bicycle-5b67d1',
    hydrant: 'fire-hydrant-b68b17', shelter: 'bus-shelter-f786b4', bollard: 'sidewalk-bollard-c2567e' },
};
// one static geometry (position, colour, flat normals) per asset; skinned meshes are baked in their current pose
function bakeAsset(root) {
  root.updateMatrixWorld(true);
  const geos = [], v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    const pos = o.geometry.attributes.position, col = o.geometry.attributes.color, ix = o.geometry.index;
    const n = ix ? ix.count : pos.count, P = new Float32Array(n * 3), C = new Float32Array(n * 3), base = o.material.color;
    for (let k = 0; k < n; k++) {
      const i = ix ? ix.getX(k) : k;
      v.fromBufferAttribute(pos, i);
      if (o.isSkinnedMesh) o.applyBoneTransform(i, v);
      v.applyMatrix4(o.matrixWorld);
      P[k * 3] = v.x; P[k * 3 + 1] = v.y; P[k * 3 + 2] = v.z;
      C[k * 3] = (col ? col.getX(i) : 1) * base.r; C[k * 3 + 1] = (col ? col.getY(i) : 1) * base.g; C[k * 3 + 2] = (col ? col.getZ(i) : 1) * base.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.computeVertexNormals(); geos.push(g);
  });
  return mergeGeometries(geos);
}
// 1 m grid (same frame as the road raster) of the highest surface of some meshes; NaN where there is none
const RX0 = -270, RZ0 = -190, RW = 540, RH = 380;
function topRaster(meshes) {
  const hg = new Float32Array(RW * RH).fill(NaN), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (const m of meshes) {
    m.updateMatrixWorld(true);
    const M = m.matrixWorld.clone(); if (m.parent?.parent === model) M.premultiply(new THREE.Matrix4().makeTranslation(0, -m.parent.position.y, 0)); // group at rest
    const p = m.geometry.attributes.position, ix = m.geometry.index?.array, cnt = ix ? ix.length : p.count;
    for (let t = 0; t < cnt; t += 3) {
      A.fromBufferAttribute(p, ix ? ix[t] : t).applyMatrix4(M); B.fromBufferAttribute(p, ix ? ix[t + 1] : t + 1).applyMatrix4(M); C.fromBufferAttribute(p, ix ? ix[t + 2] : t + 2).applyMatrix4(M);
      const gx0 = Math.max(0, Math.floor(Math.min(A.x, B.x, C.x) - RX0)), gx1 = Math.min(RW - 1, Math.floor(Math.max(A.x, B.x, C.x) - RX0));
      const gz0 = Math.max(0, Math.floor(Math.min(A.z, B.z, C.z) - RZ0)), gz1 = Math.min(RH - 1, Math.floor(Math.max(A.z, B.z, C.z) - RZ0));
      if (gx1 < gx0 || gz1 < gz0) continue;
      const top = Math.max(A.y, B.y, C.y);
      if (gx0 === gx1 || gz0 === gz1 || (gx1 - gx0) * (gz1 - gz0) <= 2) { // small or thin (walls): mark its cells
        for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) { const q = gz * RW + gx; if (!(hg[q] >= top)) hg[q] = top; }
        continue;
      }
      const den = (B.z - C.z) * (A.x - C.x) + (C.x - B.x) * (A.z - C.z); if (Math.abs(den) < 1e-9) continue;
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
        const px = RX0 + gx + 0.5, pz = RZ0 + gz + 0.5;
        const l1 = ((B.z - C.z) * (px - C.x) + (C.x - B.x) * (pz - C.z)) / den, l2 = ((C.z - A.z) * (px - C.x) + (A.x - C.x) * (pz - C.z)) / den;
        if (l1 < -0.05 || l2 < -0.05 || l1 + l2 > 1.05) continue;
        const y = l1 * A.y + l2 * B.y + (1 - l1 - l2) * C.y, q = gz * RW + gx;
        if (!(hg[q] >= y)) hg[q] = y;
      }
    }
  }
  return hg;
}
async function buildEntourage(occMeshes) {
  const load = id => loader.loadAsync(ENT_DIR + id + '.glb');
  // open ground: paving / sidewalk with no building over it (the woven roof and the truss are overhead, so they don't count)
  const ground = topRaster(occMeshes);
  const solid = [];
  for (const [g, grp] of Object.entries(groups)) if (!['ground', 'truss', 'canopy'].includes(g)) grp.traverse(o => { if (o.isMesh && !o.isInstancedMesh) solid.push(o); });
  const built = topRaster(solid);
  const free = (gx, gz) => gx >= 0 && gz >= 0 && gx < RW && gz < RH && Number.isFinite(ground[gz * RW + gx]) && !(built[gz * RW + gx] > ground[gz * RW + gx] + 0.3);
  const spots = [];
  for (let gz = 1; gz < RH - 1; gz++) for (let gx = 1; gx < RW - 1; gx++) {
    const x = RX0 + gx + 0.5, z = RZ0 + gz + 0.5;
    if (x < -175 || x > 175 || z < -100 || z > 112) continue;     // the site and the streets around it
    if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => free(gx + a, gz + b))) spots.push([x, ground[gz * RW + gx], z]);
  }
  const used = new Set(), take = () => {
    for (let k = 0; k < 40; k++) {
      const s = spots[Math.floor(entRand() * spots.length)], key = Math.floor(s[0] / 2) + ',' + Math.floor(s[2] / 2);
      if (!used.has(key)) { used.add(key); return s; }
    }
    return null;
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const D = new THREE.Object3D();
  // cars and buses cast shadow-map shadows; people, benches and bikes don't (too small to read from the aerial views,
  // and over a million triangles the shadow pass would otherwise draw again every time it updates)
  const place = (geo, list, cast = true) => {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((p, i) => { D.position.set(p.x, p.y, p.z); D.rotation.set(0, p.ry, 0); D.scale.setScalar(p.s || 1); D.updateMatrix(); im.setMatrixAt(i, D.matrix); });
    im.castShadow = cast; im.receiveShadow = true; im.computeBoundingSphere(); streetGroup.add(im);
    return im;
  };
  const furnKinds = Object.keys(ENT.furn);
  const [cars, bus, people, furn] = await Promise.all([
    Promise.all(ENT.cars.map(load)), load(ENT.bus), Promise.all(ENT.people.map(load)), Promise.all(furnKinds.map(k => load(ENT.furn[k])))]);
  // cars and buses: model front is +z
  const carGeos = cars.map(g => bakeAsset(g.scene)), busGeo = bakeAsset(bus.scene), carLists = carGeos.map(() => []), busList = [];
  for (const s of CAR_SLOTS) {
    const p = { x: s.x, y: s.y, z: s.z, ry: Math.atan2(s.hx, s.hz) };
    const r = entRand(); // town car, hatchback, taxi (few), SUV
    if (s.wide && entRand() < 0.07) busList.push(p); else carLists[r < 0.3 ? 0 : r < 0.6 ? 1 : r < 0.7 ? 2 : 3].push(p);
  }
  carGeos.forEach((g, i) => place(g, carLists[i])); place(busGeo, busList);
  // people: each character baked in three poses (two walking phases, standing)
  const poses = [];
  for (const g of people) {
    const mixer = new THREE.AnimationMixer(g.scene), clip = n => g.animations.find(a => a.name === n);
    for (const [name, tt] of [['Walk', 0.2], ['Walk', 0.85], ['Idle', 0.5]]) {
      const c = clip(name); if (!c) continue;
      mixer.stopAllAction(); mixer.clipAction(c).play(); mixer.setTime(tt * c.duration);
      poses.push(bakeAsset(g.scene));
    }
  }
  const peopleLists = poses.map(() => []);
  for (let i = 0; i < 190; i++) {
    const s = take(); if (!s) break;
    const ry = entRand() * Math.PI * 2, k = Math.floor(entRand() * poses.length);
    peopleLists[k].push({ x: s[0], y: s[1], z: s[2], ry });
    if (entRand() < 0.3) { // walking together
      const k2 = Math.floor(entRand() * poses.length);
      peopleLists[k2].push({ x: s[0] + Math.cos(ry) * 0.8, y: s[1], z: s[2] - Math.sin(ry) * 0.8, ry: ry + (entRand() - 0.5) * 0.3 });
    }
  }
  poses.forEach((g, i) => place(g, peopleLists[i], false));
  // street furniture on its regular slots along the sidewalks, only where the slot is open sidewalk / paving
  const furnLists = Object.fromEntries(furnKinds.map(k => [k, []]));
  for (const f of FURN_SLOTS) {
    const gx = Math.floor(f.x - RX0), gz = Math.floor(f.z - RZ0);
    if (!free(gx, gz)) continue;
    furnLists[f.kind].push({ x: f.x, y: ground[gz * RW + gx], z: f.z, ry: Math.atan2(f.fx, f.fz) });
  }
  furnKinds.forEach((k, i) => place(bakeAsset(furn[i].scene), furnLists[k], false));
  // trees where the portfolio drawings have them (TREES, already on the Rhino paving lines); a base that is not on
  // open ground (against a wall) moves to the nearest open ground within 4 m, none further than that
  // the trees (trees.js): a few generated variants per kind, each tree one of them at random
  const kinds = Object.keys(TREE_KINDS), variants = kinds.map(k => trees.variants(k)), treeMats = trees.materials(imgLoader);
  const treeLists = variants.map(vs => vs.map(() => []));
  const shape = variants.map(([v]) => { // crown radius and centre height, for the pale ground shadows
    const b = new THREE.Box3().setFromBufferAttribute(v.leaves.attributes.position), s = b.getSize(new THREE.Vector3());
    return { r: (s.x + s.z) / 4 * 0.85, h: (b.min.y + b.max.y) / 2 };
  });
  for (const [kind, scale, pts] of TREES) for (let [x, z] of pts) {
    let best = null;
    const gx0 = Math.floor(x - RX0), gz0 = Math.floor(z - RZ0);
    if (free(gx0, gz0)) best = { gx: gx0, gz: gz0 };
    else {
      for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
        const d = Math.hypot(a, b);
        if (d <= 4 && (!best || d < best.d) && free(gx0 + a, gz0 + b)) best = { d, gx: gx0 + a, gz: gz0 + b };
      }
      if (!best) continue;
      x = RX0 + best.gx + 0.5; z = RZ0 + best.gz + 0.5;
    }
    const ki = kinds.indexOf(kind), lists = treeLists[ki];
    lists[Math.floor(entRand() * lists.length)].push({ x, y: ground[best.gz * RW + best.gx], z, ry: entRand() * Math.PI * 2, s: scale * (0.9 + entRand() * 0.2), ...shape[ki] });
  }
  streetTrees(ground, built, occMeshes, treeLists.flat(2)).forEach(([x, y, z]) => {
    const ki = kinds.indexOf('broad'), lists = treeLists[ki];
    lists[Math.floor(entRand() * lists.length)].push({ x, y, z, ry: entRand() * Math.PI * 2, s: 0.9 + entRand() * 0.2, ...shape[ki] });
  });
  const tint = new THREE.Color();
  variants.forEach((vs, ki) => vs.forEach((v, vi) => {
    const list = treeLists[ki][vi]; if (!list.length) return;
    const bark = new THREE.InstancedMesh(v.branches, treeMats.bark, list.length), leaves = new THREE.InstancedMesh(v.leaves, treeMats.leaves, list.length);
    list.forEach((p, i) => {
      D.position.set(p.x, p.y, p.z); D.rotation.set(0, p.ry, 0); D.scale.setScalar(p.s); D.updateMatrix();
      bark.setMatrixAt(i, D.matrix); leaves.setMatrixAt(i, D.matrix);
      leaves.setColorAt(i, tint.setRGB(0.94 + entRand() * 0.08, 0.95 + entRand() * 0.06, 0.92 + entRand() * 0.08));
    });
    for (const im of [bark, leaves]) { // no hard shadow: a pale one is laid on the ground instead (treeShadows)
      im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); streetGroup.add(im);
    }
    leaves.renderOrder = 1; // both see-through: the branches first, so they show faintly through the leaves
  }));
  treeShadows(treeLists.flat(2));
  needsRender = true;
}
// street trees along the sidewalks of the plots around the site, in one line on the inner side of the sidewalk (Rhino
// layer ctx_sidewalk): 1-2 m in from where the sidewalk meets the plot, never shifted off that line. Where a building
// comes within 3 m of the line (the context massing included) the stretch is left without trees; the line also keeps
// 2.5 m from the road. About every 9 m, clear of the lamps and signals, the street furniture and the crosswalk
// ends, off the site itself (it has its own trees) and away from the trees already placed. Returns [x, y, z] bases.
const STREET_TREE_STEP = 9, STREET_TREE_CLEAR = 3;
function chamfer(src) { // distance (m, chamfer 1 / 1.41) to the nearest cell where src is 0, over the cells where it is not
  const dist = src, D1 = 1, D2 = Math.SQRT2;
  for (let gz = 1; gz < RH - 1; gz++) for (let gx = 1; gx < RW - 1; gx++) {
    const q = gz * RW + gx; if (!dist[q]) continue;
    dist[q] = Math.min(dist[q], dist[q - 1] + D1, dist[q - RW] + D1, dist[q - RW - 1] + D2, dist[q - RW + 1] + D2);
  }
  for (let gz = RH - 2; gz > 0; gz--) for (let gx = RW - 2; gx > 0; gx--) {
    const q = gz * RW + gx; if (!dist[q]) continue;
    dist[q] = Math.min(dist[q], dist[q + 1] + D1, dist[q + RW] + D1, dist[q + RW + 1] + D2, dist[q + RW - 1] + D2);
  }
  return dist;
}
function streetTrees(ground, built, occMeshes, placed) {
  const N = RW * RH, isPlot = q => Number.isFinite(ground[q]);
  const keyOf = m => (m.name.includes('__') ? m.name : (m.parent?.name || '')).split('__')[1];
  const walk = topRaster(occMeshes.filter(m => keyOf(m) === 'ctx_sidewalk')), isWalk = q => Number.isFinite(walk[q]);
  const site = topRaster(occMeshes.filter(m => keyOf(m) === 'paving'));
  const isBuilt = q => built[q] > (isPlot(q) ? ground[q] : 0.4) + 0.3;
  // distances: from the road (no plot, sidewalk or paving), from the plot (over the sidewalk), from the buildings, and
  // from the site's paving (kept 7 m off, so the site's own sidewalks are left to its trees)
  const fromRoad = chamfer(new Float32Array(N).map((_, q) => isPlot(q) ? 1e9 : 0));
  const fromPlot = chamfer(new Float32Array(N).map((_, q) => isWalk(q) || !isPlot(q) ? 1e9 : 0));
  const fromBuilt = chamfer(new Float32Array(N).map((_, q) => isBuilt(q) ? 0 : 1e9));
  const fromSite = chamfer(new Float32Array(N).map((_, q) => Number.isFinite(site[q]) ? 0 : 1e9));
  const cand = [];
  for (let gz = 2; gz < RH - 2; gz++) for (let gx = 2; gx < RW - 2; gx++) {
    const q = gz * RW + gx;
    if (isWalk(q) && fromPlot[q] >= 1 && fromPlot[q] < 2 && fromRoad[q] >= 2.5 && fromBuilt[q] >= STREET_TREE_CLEAR && fromSite[q] >= 7) cand.push(q);
  }
  cand.sort((a, b) => fromPlot[a] - fromPlot[b] || a - b); // the line itself first
  const near = (list, x, z, r) => list.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < r * r);
  const poles = POLE_SLOTS, furn = FURN_SLOTS.map(f => [f.x, f.z]), cross = FREE_CROSSWALKS.flatMap(c => [c.a, c.b]);
  const taken = placed.map(p => [p.x, p.z]), out = [];
  for (const q of cand) {
    const x = RX0 + q % RW + 0.5, z = RZ0 + Math.floor(q / RW) + 0.5;
    if (near(poles, x, z, 3) || near(furn, x, z, 2.5) || near(cross, x, z, 5) || near(taken, x, z, STREET_TREE_STEP)) continue;
    taken.push([x, z]); out.push([x, ground[q], z]);
  }
  return out;
}
// pale ground shadows under the trees: a soft ellipse cast away from the sun, instead of the shadow map's hard one;
// list entries carry the crown radius r and centre height h (m, unscaled) and the scale s
function treeShadows(list) {
  if (!list.length) return;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const cx = cv.getContext('2d'), gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0x3a4450, alphaMap: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.22,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const im = new THREE.InstancedMesh(geo, mat, list.length), D = new THREE.Object3D();
  const sx = -sun.position.x, sz = -sun.position.z, hl = Math.hypot(sx, sz), slope = hl / sun.position.y; // run per metre of height
  list.forEach((p, i) => {
    const r = p.r * p.s, off = p.h * p.s * slope;
    D.position.set(p.x + sx / hl * off, p.y + 0.04, p.z + sz / hl * off);
    D.rotation.set(0, Math.atan2(-sz, sx), 0);
    D.scale.set(2 * r + p.h * p.s * slope * 0.5, 1, 2 * r);
    D.updateMatrix(); im.setMatrixAt(i, D.matrix);
  });
  im.renderOrder = 1; im.computeBoundingSphere(); streetGroup.add(im);
}
// Tall slender trees (TREE_KINDS in trees.js), placed from the axonometric plan (tree bases read off the drawing,
// mapped through its fitted view), then each moved onto the nearest line where the paving changes in the final Rhino
// model (top outlines of the 铺地, 人行道 and 地块 layers: curbs, the plot's border band, the edges of the lawn strips),
// at most 3 m away. The grove (f) rings its lawn.
const TREES = [ // [kind, scale, [[x, z], ...]]
  // all the outer trees are one kind: the plot's ring, on the inner edge of its grey border band (Rhino 铺地 #23 / #18 /
  // #19 / #6); the street trees across the roads are placed by streetTrees
  ['broad', 1, [
    // +z side, corner to corner along the band's inner line (152.2,76.3) - (-152.8,43.4)
    [154.4,74.1],[129.1,73.8],[113.9,72.2],[97.9,70.4],[82.7,68.8],[66.8,67.1],[50.8,65.4],[34.9,63.6],[19.7,62.0],[3.7,60.3],
    [-12.3,58.6],[-27.5,56.9],[-42.7,55.3],[-75.3,51.8],[-90.5,50.1],[-106.5,48.4],[-122.5,46.7],[-137.7,45.0],[-154.5,40.8],
    // -x side, inner line (-156.1,38.1) - (-138.3,-11.9), then on round the bay to the -z corner
    [-150.8,23.3],[-147.1,12.7],[-143.5,2.7],[-140,-7.2],[-130.7,-33.5],[-122.8,-55.7],[-110.5,-75.6],
    // -z side, inner line z -76.4
    [-95.7,-76.3],[-79.7,-76.3],[-64.5,-76.3],[-49.3,-76.3],[-32.6,-76.3],[17.6,-76.4],[33.5,-76.4],[48.7,-76.4],[63.9,-76.4],
    [80.7,-76.4],[112.6,-76.5],[127.8,-76.5],
    // +x side, inner line (141.6,-72.9) - (147.4,-16.7) / (148.5,-6.3) - (156.6,71.9)
    [141.7,-72],[142.8,-60.7],[144,-49.5],[145.2,-38.2],[146.3,-27],[147.4,-16.7],[148.7,-4.4],[149.9,6.9],[151,18.1],[152.2,29.4],
    [153.4,40.7],[154.5,51.9],[155.7,63.2]]],
  // rows of narrow trees on the edges of the strip between buildings 1 and 2 (d) and of the one between 2 and 3
  ['pit', 1, [[45.6,50.3],[45.6,42.5],[45.6,34.6],[45.6,26.8],[45.6,19],[45.6,11.2],[33,50.3],[33,42.5],[33,34.6],[33,26.8],[33,19],
    [-21.8,35.6],[-21.8,27.6],[-21.8,16.1],[-21.8,5.8]]],
  // the grove under the truss (f): a ring on the lawn's Rhino outline offset 3 m inward, corners plus about 7 m spacing
  ['scholar', 1, [[-47.5,-41.2],[-40.6,-40.1],[-33.8,-39.1],[-33.8,-33.2],[-33.8,-27.3],[-40.6,-24.2],[-47.5,-21.0],[-47.5,-27.7],[-47.5,-34.5]]],
];
// ---------- SOHO pastel glass: cut along the facade's own mullions / transoms / floor slabs, one colour per pane ----------
const PASTELS = [[0.28, [0.96, 0.965, 0.955]], [0.45, [0.94, 0.62, 0.68]], [0.62, [0.55, 0.74, 0.90]],
  [0.78, [0.70, 0.85, 0.55]], [0.90, [0.96, 0.86, 0.50]], [1.01, [0.78, 0.70, 0.90]]];
function pastelOf(a, b, c) {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453, h = s - Math.floor(s);
  return PASTELS.find(([t]) => h < t)[1];
}
// bounding boxes of the connected pieces of a mesh (vertices welded by position), in the mesh's parent space
function pieceBoxes(mesh) {
  const g = mesh.geometry, p = g.attributes.position, n = p.count, e = mesh.matrix.elements;
  const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
  const seen = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (seen.has(k)) join(i, seen.get(k)); else seen.set(k, i);
  }
  const ix = g.index ? g.index.array : null, tc = ix ? ix.length : n;
  for (let t = 0; t < tc; t += 3) { const a = ix ? ix[t] : t, b = ix ? ix[t + 1] : t + 1, c = ix ? ix[t + 2] : t + 2; join(a, b); join(b, c); }
  const boxes = new Map();
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const w = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
    const r = find(i); let b = boxes.get(r);
    if (!b) boxes.set(r, b = { min: [...w], max: [...w] });
    for (let j = 0; j < 3; j++) { b.min[j] = Math.min(b.min[j], w[j]); b.max[j] = Math.max(b.max[j], w[j]); }
  }
  return [...boxes.values()].map(b => ({ ...b, c: b.min.map((v, j) => (v + b.max[j]) / 2), d: b.min.map((v, j) => b.max[j] - v) }));
}
function splitGlassByFrames(glass, facade, frame) {
  const bars = pieceBoxes(facade), slabs = frame ? pieceBoxes(frame).filter(b => b.d[1] < 0.8 && b.d[0] > 3 && b.d[2] > 3) : [];
  const THIN = 0.7, LONG = 1.5, NEAR = 1.2;
  const vert = bars.filter(b => b.d[0] < THIN && b.d[2] < THIN && b.d[1] > LONG);           // mullions
  const horX = bars.filter(b => b.d[1] < THIN && b.d[2] < THIN && b.d[0] > LONG);           // transoms along x
  const horZ = bars.filter(b => b.d[1] < THIN && b.d[0] < THIN && b.d[2] > LONG);           // transoms along z
  const g = glass.geometry.index ? glass.geometry.toNonIndexed() : glass.geometry;
  const p = g.attributes.position, e = glass.matrix.elements, inv = glass.matrix.clone().invert().elements;
  const W = i => [e[0] * p.getX(i) + e[4] * p.getY(i) + e[8] * p.getZ(i) + e[12], e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13], e[2] * p.getX(i) + e[6] * p.getY(i) + e[10] * p.getZ(i) + e[14]];
  const cut = (poly, ax, v) => { // split a convex polygon by the plane coord[ax] = v
    const lo = [], hi = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], da = a[ax] - v, db = b[ax] - v;
      if (da <= 0) lo.push(a); if (da >= 0) hi.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db), q = a.map((x, j) => x + (b[j] - x) * t); lo.push(q); hi.push(q); }
    }
    return [lo, hi].filter(q => q.length >= 3);
  };
  const outP = [], outC = [];
  for (let t = 0; t < p.count; t += 3) {
    const tri = [W(t), W(t + 1), W(t + 2)];
    const u1 = tri[1].map((v, j) => v - tri[0][j]), u2 = tri[2].map((v, j) => v - tri[0][j]);
    const nrm = [Math.abs(u1[1] * u2[2] - u1[2] * u2[1]), Math.abs(u1[2] * u2[0] - u1[0] * u2[2]), Math.abs(u1[0] * u2[1] - u1[1] * u2[0])];
    const mn = [0, 1, 2].map(j => Math.min(tri[0][j], tri[1][j], tri[2][j])), mx = [0, 1, 2].map(j => Math.max(tri[0][j], tri[1][j], tri[2][j]));
    let pieces = [tri], ua = -1, plane = 0, uBreaks = [], vBreaks = [];
    if (nrm[1] < Math.max(nrm[0], nrm[2])) {                       // a wall: facing x or z
      const na = nrm[0] > nrm[2] ? 0 : 2; ua = 2 - na; plane = (mn[na] + mx[na]) / 2;
      const near = b => Math.abs(b.c[na] - plane) < NEAR;
      const overl = (b, ax) => b.max[ax] > mn[ax] - 0.05 && b.min[ax] < mx[ax] + 0.05;
      uBreaks = vert.filter(b => near(b) && overl(b, 1)).map(b => b.c[ua]);
      vBreaks = (ua === 0 ? horX : horZ).filter(b => near(b) && overl(b, ua)).map(b => b.c[1])
        .concat(slabs.filter(b => b.min[na] - NEAR < plane && b.max[na] + NEAR > plane && overl(b, ua)).map(b => b.c[1]));
      for (const [ax, list] of [[ua, uBreaks], [1, vBreaks]])
        for (const v of list) if (v > mn[ax] + 0.02 && v < mx[ax] - 0.02) pieces = pieces.flatMap(q => cut(q, ax, v));
    }
    for (const q of pieces) {
      const c = [0, 1, 2].map(j => q.reduce((s, v) => s + v[j], 0) / q.length);
      const below = (list, x) => list.reduce((m, v) => (v <= x + 1e-3 && v > m ? v : m), -999);
      const col = ua < 0 ? pastelOf(Math.floor(c[0] / 3), Math.floor(c[1]), Math.floor(c[2] / 3))
        : pastelOf(Math.round(plane * 2), Math.round(below(uBreaks, c[ua]) * 10), Math.round(below(vBreaks, c[1]) * 10));
      for (let k = 1; k < q.length - 1; k++) for (const v of [q[0], q[k], q[k + 1]]) {
        outP.push(inv[0] * v[0] + inv[4] * v[1] + inv[8] * v[2] + inv[12], inv[1] * v[0] + inv[5] * v[1] + inv[9] * v[2] + inv[13], inv[2] * v[0] + inv[6] * v[1] + inv[10] * v[2] + inv[14]);
        outC.push(...col);
      }
    }
  }
  const ng = new THREE.BufferGeometry();
  ng.setAttribute('position', new THREE.Float32BufferAttribute(outP, 3));
  ng.setAttribute('color', new THREE.Float32BufferAttribute(outC, 3));
  ng.computeVertexNormals();
  glass.geometry = ng;
}
function ghost(mesh) {
  const m = mesh.material;
  const pre = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, side: m.side,
    polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits }));
  pre.renderOrder = 10; // after all opaque objects, so whatever stands behind a building is already drawn
  mesh.add(pre);
  m.transparent = true; m.opacity = GHOST_OPACITY; m.depthWrite = false;
  m.needsUpdate = true;
}
// 2-D lookup of the modelled plots, sidewalks and site paving (xz), so the procedural city stays off them
function occupancyTest(meshes) {
  const C = 20, grid = new Map();
  const tris = [];
  for (const m of meshes) {
    const g = m.geometry, p = g.attributes.position, ix = g.index;
    const n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2;
      const t = [p.getX(a), p.getZ(a), p.getX(b), p.getZ(b), p.getX(c), p.getZ(c)];
      const id = tris.push(t) - 1;
      const x0 = Math.floor(Math.min(t[0], t[2], t[4]) / C), x1 = Math.floor(Math.max(t[0], t[2], t[4]) / C);
      const z0 = Math.floor(Math.min(t[1], t[3], t[5]) / C), z1 = Math.floor(Math.max(t[1], t[3], t[5]) / C);
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const k = gx * 100003 + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(id);
      }
    }
  }
  return (x, z) => {
    const L = grid.get(Math.floor(x / C) * 100003 + Math.floor(z / C)); if (!L) return false;
    for (const id of L) {
      const [ax, az, bx, bz, cx, cz] = tris[id];
      const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz), d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz), d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true;
    }
    return false;
  };
}

// ---------- load ----------
const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
const loader = new GLTFLoader().setDRACOLoader(draco);
loader.load('assets/models/meiyuan.glb', gltf => {
  const meshes = [], occMeshes = [];
  gltf.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) {
    const name = m.name.includes('__') ? m.name : (m.parent?.name || 'context__misc');
    let [group, key] = name.split('__');
    // the small building north of the hotel (hb_* layers in the hotel group) is a protected heritage building:
    // heritage materials, explode, zoning colour; kept out of the heritage tag's anchor box
    const movedHeritage = group === 'hotel' && key.startsWith('hb_');
    if (movedHeritage) group = 'heritage';
    const mat = materialFor(group, key);
    if (group === 'canopy' && key === 'canopy') addRidgeMono(mat); // the woven skin (not the red arches)
    if (GROUND_KEYS.has(key)) group = 'ground';
    if (group === 'heritage' && key === 'canopy') group = 'canopy'; // the dome's columns rise with the dome
    if (key === 'ctx_ground' || key === 'ctx_sidewalk' || key === 'paving') occMeshes.push(m);
    const mesh = new THREE.Mesh(m.geometry, mat);
    mesh.userData.key = key;
    if (movedHeritage) mesh.userData.noTag = true;
    mesh.castShadow = !mat.transparent || group === 'canopy'; // the see-through roof still shades the ground in full
    mesh.receiveShadow = true;
    m.updateWorldMatrix(true, false);
    mesh.applyMatrix4(m.matrixWorld);
    if (!groups[group]) { groups[group] = new THREE.Group(); groups[group].name = group; model.add(groups[group]); }
    groups[group].add(mesh);
    // the shadow pass gets the same reveal / growth, so a hidden truss or a flat roof casts no full-size shadow
    if (group === 'truss') { addTrussReveal(mat); mesh.customDepthMaterial = TRUSS_DEPTH; }
    if (group === 'canopy') { addRoofGrow(mat); mesh.customDepthMaterial = ROOF_DEPTH; }
    if (ZONE_OF[group]) { mat.userData.zone.col.value.set(ZONE_OF[group].col); (ZONE_UNIS[ZONE_OF[group].k] ||= []).push(mat.userData.zone.on); }
    if (group === 'context') contextMats.push(mat);
    if (EDGE_GROUPS.has(group) && key !== 'canopy') {
      const lmat = key === 'truss' ? EDGE_RED : group === 'ground' ? EDGE_GROUND : EDGE_MAT;
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 40), lmat);
      lines.visible = false; mesh.add(lines); edgeLines.push(lines);
    }
  }
  addTrussReveal(EDGE_RED); // the truss's red linework grows with it
  const occupied = occupancyTest(occMeshes);
  buildOuterCity(occupied);
  { const road = groups.ground?.children.find(o => o.isMesh && o.userData.key === 'ctx_road');
    if (road) try { buildStreets(road, occupied); } catch (err) { console.warn('streets', err); } }
  // every building outside the site: 50 % see-through
  groups.context?.children.forEach(o => { if (o.isMesh && o.userData.key === 'ctx_city') ghost(o); });
  if (groups.outer) ghost(groups.outer.children[0]);
  // rooftop equipment removed (buildRoofKit kept below, unused)
  buildTags();
  {
    const sk = k => groups.soho?.children.find(o => o.isMesh && o.userData.key === k);
    const sg = sk('soho_glass'), sf = sk('soho_facade');
    if (sg && sf) try { splitGlassByFrames(sg, sf, sk('soho_frame')); } catch (err) { console.warn('SOHO glass split', err); }
  }
  captureRestBoxes();
  buildEntourage(occMeshes).catch(err => console.warn('entourage', err));
  // trees: the Polyfork ones placed after the drawings, in buildEntourage (the old generated street trees, buildTrees() and
  // meiyuan_trees.json, stay off)
  loadingEl.classList.add('done');
  resize();
  needsRender = true;
}, ev => {
  if (ev.total) pctEl.textContent = Math.min(100, Math.round(ev.loaded / ev.total * 100)) + '%';
}, err => {
  loadingEl.textContent = 'Model failed to load';
  console.error(err);
});

// ---------- street trees: London planes (法桐) along the road side of the outer sidewalks ----------
// positions come from the sidewalk edges of the model (scratchpad green_trees.py), ~8.5 m apart
function treeGeometries() {
  let s = 99; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const blobs = [];
  const parts = [[0, 8.6, 0, 3.6], [2.4, 7.6, 0.8, 2.8], [-2.2, 7.8, -0.9, 2.9], [0.6, 7.4, -2.4, 2.7], [-0.8, 7.2, 2.4, 2.7], [0.2, 10.4, 0.3, 2.4]];
  for (const [x, y, z, rad] of parts) {
    const g = new THREE.IcosahedronGeometry(rad, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { // lumpy leaf clumps; hash of the position so shared corners stay closed
      const h = Math.sin(p.getX(i) * 12.9898 + p.getY(i) * 78.233 + p.getZ(i) * 37.719 + rad) * 43758.5453;
      const k = 0.82 + 0.3 * (h - Math.floor(h));
      p.setXYZ(i, p.getX(i) * k + x, p.getY(i) * k * 0.85 + y, p.getZ(i) * k + z);
    }
    g.deleteAttribute('uv'); g.computeVertexNormals();
    blobs.push(g);
  }
  const crown = mergeGeometries(blobs);
  const trunk = new THREE.CylinderGeometry(0.22, 0.38, 6.4, 7).toNonIndexed();
  trunk.translate(0, 3.2, 0); trunk.deleteAttribute('uv');
  return { crown, trunk };
}
DIAG_COLS.tree = [0xf7f6f2];
function buildTrees() {
  fetch('assets/models/meiyuan_trees.json').then(r => r.json()).then(pts => {
    if (isSmall) pts = pts.filter((_, i) => i % 2 === 0);
    const { crown, trunk } = treeGeometries();
    const crownMat = addDiag(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), 'tree');
    const trunkMat = addDiag(new THREE.MeshStandardMaterial({ color: 0xc2b498, roughness: 0.85 }), 'tree');
    const crowns = new THREE.InstancedMesh(crown, crownMat, pts.length);
    const trunks = new THREE.InstancedMesh(trunk, trunkMat, pts.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
    const greens = [0x4e7a2e, 0x5a8634, 0x467028, 0x648f3a, 0x557d30].map(c => new THREE.Color(c));
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    pts.forEach(([x, y, z], i) => {
      const k = 0.8 + r() * 0.4;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2);
      m.compose(pos.set(x, y, z), q, sc.set(k, k * (0.9 + r() * 0.2), k));
      crowns.setMatrixAt(i, m); trunks.setMatrixAt(i, m);
      crowns.setColorAt(i, greens[i % greens.length].clone().offsetHSL(0, 0, (r() - 0.5) * 0.06));
    });
    for (const im of [crowns, trunks]) { im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); }
    const grp = groups.context || model;
    grp.add(crowns, trunks);
    needsRender = true;
  }).catch(e => console.warn('trees', e));
}

// ---------- rooftop equipment: only on the new buildings inside the site ----------
// Roofs are found in the model itself: each building's up-facing roof faces are rasterised on a 1 m grid in the
// building's own orientation; a cell is usable when nothing (parapet, upper storey, glass) stands above it.
// Units are then packed onto the usable cells and merged into one mesh per group, so they explode with it.
const ROOF_GROUPS = ['museum', 'gallery', 'hotel', 'soho'];
const ROOF_KEYS = new Set(['white', 'shops', 'soho_frame', 'soho_facade', 'mus_body', 'mus_facade', 'mus_fold', 'mus_stagger', 'ht_panel', 'ht_slab', 'misc']);
DIAG_COLS.roofkit = [0xeeede9];
function buildRoofKit() {
  model.updateMatrixWorld(true);
  // world triangles of every new building: [x0,y0,z0, x1,y1,z1, x2,y2,z2, group index, roof candidate]
  const T = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  ROOF_GROUPS.forEach((g, gi) => groups[g] && groups[g].traverse(o => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : pos.count;
    const okKey = ROOF_KEYS.has(o.userData.key) && !o.material.transparent;
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(o.matrixWorld);
      b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(o.matrixWorld);
      c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(o.matrixWorld);
      e1.subVectors(b, a); e2.subVectors(c, a); e1.cross(e2);
      const len = e1.length();
      const flat = len > 1e-6 && Math.abs(e1.y) / len > 0.985;
      const roof = okKey && flat && Math.min(a.y, b.y, c.y) > 4;
      T.push([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, gi, roof, flat]);
    }
  }));
  let seed = 4242; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ROOF_GROUPS.forEach((g, gi) => {
    if (!groups[g]) return;
    const mine = T.filter(t => t[9] === gi && t[10]);
    if (!mine.length) return;
    // dominant orientation of this building's roof edges (mod 90 deg)
    const hist = new Float32Array(90);
    for (const t of mine) for (let k = 0; k < 3; k++) {
      const dx = t[((k + 1) % 3) * 3] - t[k * 3], dz = t[((k + 1) % 3) * 3 + 2] - t[k * 3 + 2];
      const L = Math.hypot(dx, dz); if (L < 1) continue;
      let ang = Math.round(THREE.MathUtils.radToDeg(Math.atan2(dz, dx))); ang = ((ang % 90) + 90) % 90;
      hist[ang] += L;
    }
    let best = 0; for (let k = 1; k < 90; k++) if (hist[k] > hist[best]) best = k;
    const th = THREE.MathUtils.degToRad(best), cs = Math.cos(th), sn = Math.sin(th);
    const U = (x, z) => x * cs + z * sn, V = (x, z) => -x * sn + z * cs;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const t of mine) for (let k = 0; k < 3; k++) {
      const u = U(t[k * 3], t[k * 3 + 2]), v = V(t[k * 3], t[k * 3 + 2]);
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    u0 = Math.floor(u0) - 2; v0 = Math.floor(v0) - 2;
    const W = Math.ceil(u1 - u0) + 3, H = Math.ceil(v1 - v0) + 3;
    const roofH = new Float32Array(W * H).fill(-1e9), topH = new Float32Array(W * H).fill(-1e9), otherH = new Float32Array(W * H).fill(-1e9);
    const put = (arr, iu, iv, y) => { if (iu >= 0 && iv >= 0 && iu < W && iv < H) { const k = iv * W + iu; if (y > arr[k]) arr[k] = y; } };
    // rasterise every new-building triangle that falls on this grid: cell centres inside it, plus its edges
    for (const t of T) {
      const P = [0, 1, 2].map(k => [U(t[k * 3], t[k * 3 + 2]) - u0, t[k * 3 + 1], V(t[k * 3], t[k * 3 + 2]) - v0]);
      const mu = Math.min(P[0][0], P[1][0], P[2][0]), Mu = Math.max(P[0][0], P[1][0], P[2][0]);
      const mv = Math.min(P[0][2], P[1][2], P[2][2]), Mv = Math.max(P[0][2], P[1][2], P[2][2]);
      if (Mu < 0 || Mv < 0 || mu > W || mv > H) continue;
      const isRoof = t[9] === gi && t[10];
      for (let k = 0; k < 3; k++) { // edges, 0.4 m steps (catches walls and parapets, which have no area in plan)
        const p = P[k], q = P[(k + 1) % 3], L = Math.hypot(q[0] - p[0], q[2] - p[2]), n = Math.max(1, Math.ceil(L / 0.4));
        for (let s = 0; s <= n; s++) {
          const f = s / n, uu = p[0] + (q[0] - p[0]) * f, vv = p[2] + (q[2] - p[2]) * f, yy = p[1] + (q[1] - p[1]) * f;
          put(topH, Math.floor(uu), Math.floor(vv), yy);
        }
      }
      const d = (P[1][0] - P[0][0]) * (P[2][2] - P[0][2]) - (P[2][0] - P[0][0]) * (P[1][2] - P[0][2]);
      if (Math.abs(d) < 1e-4) continue;
      for (let iv = Math.max(0, Math.floor(mv)); iv <= Math.min(H - 1, Math.floor(Mv)); iv++)
        for (let iu = Math.max(0, Math.floor(mu)); iu <= Math.min(W - 1, Math.floor(Mu)); iu++) {
          const cu = iu + 0.5, cv = iv + 0.5;
          const l1 = ((P[1][0] - cu) * (P[2][2] - cv) - (P[2][0] - cu) * (P[1][2] - cv)) / d;
          const l2 = ((P[2][0] - cu) * (P[0][2] - cv) - (P[0][0] - cu) * (P[2][2] - cv)) / d;
          const l3 = 1 - l1 - l2;
          if (l1 < -1e-3 || l2 < -1e-3 || l3 < -1e-3) continue;
          const y = l1 * P[0][1] + l2 * P[1][1] + l3 * P[2][1];
          put(topH, iu, iv, y);
          if (isRoof) put(roofH, iu, iv, y);
          else if (t[11]) put(otherH, iu, iv, y); // grass / deck / glass lying flush on a slab
        }
    }
    const ok = new Uint8Array(W * H);
    for (let k = 0; k < W * H; k++) ok[k] = roofH[k] > -1e8 && topH[k] <= roofH[k] + 0.03 && otherH[k] < roofH[k] - 0.3 ? 1 : 0; // green roofs / decks laid on a slab block it
    const used = new Uint8Array(W * H);
    // footprint (fu x fv cells) + margin fits on one flat, free roof?
    const fits = (iu, iv, fu, fv, m) => {
      const h = roofH[iv * W + iu];
      for (let y = iv - m; y < iv + fv + m; y++) for (let x = iu - m; x < iu + fu + m; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) return false;
        const k = y * W + x;
        if (!ok[k] || used[k] || Math.abs(roofH[k] - h) > 0.3) return false;
      }
      return true;
    };
    const take = (iu, iv, fu, fv, m) => { for (let y = iv - m; y < iv + fv + m; y++) for (let x = iu - m; x < iu + fu + m; x++) used[y * W + x] = 1; };
    // ---- plain equipment blocks: at most two per roof, no detailing ----
    const parts = [];
    const BLOCK = new THREE.Color(0xd3d5d6);
    const world = (cu, cv, y) => new THREE.Vector3(cu * cs - cv * sn, y, cu * sn + cv * cs);
    const block = (iu, iv, fu, fv, h) => {
      const geo = new THREE.BoxGeometry(fu - 0.6, h, fv - 0.6); geo.deleteAttribute('uv');
      const p = world(u0 + iu + fu / 2, v0 + iv + fv / 2, roofH[iv * W + iu] + h / 2);
      geo.applyMatrix4(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationY(-th)));
      const n = geo.attributes.position.count, ca = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { ca[i * 3] = BLOCK.r; ca[i * 3 + 1] = BLOCK.g; ca[i * 3 + 2] = BLOCK.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(ca, 3));
      parts.push(geo.toNonIndexed());
    };
    const SIZES = [[4, 3, 1.8], [3, 3, 2.6], [6, 3, 1.6], [5, 4, 2.2], [4, 4, 2.8]];
    // one roof = connected usable cells at one height
    const region = new Int32Array(W * H).fill(-1), regions = [];
    for (let s = 0; s < W * H; s++) {
      if (!ok[s] || region[s] >= 0) continue;
      const id = regions.length, list = [s]; region[s] = id;
      for (let q = 0; q < list.length; q++) {
        const k = list[q], x = k % W, y = (k - x) / W;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const n = ny * W + nx;
          if (ok[n] && region[n] < 0 && Math.abs(roofH[n] - roofH[k]) < 0.3) { region[n] = id; list.push(n); }
        }
      }
      regions.push(list);
    }
    // orderly: one block type per building, centred on each roof, long side along the roof's long axis;
    // two blocks sit as a symmetric pair on that axis. If the centre is taken, slide along the axis.
    const [bw, bd, bh] = SIZES[gi % SIZES.length];
    let placed = 0, cellsTotal = 0;
    for (const list of regions) {
      cellsTotal += list.length;
      if (list.length < 30) continue; // too small to bother
      let x0 = W, x1 = 0, y0 = H, y1 = 0, sx = 0, sy = 0;
      for (const k of list) { const x = k % W, y = (k - x) / W; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); sx += x + 0.5; sy += y + 0.5; }
      const cx = sx / list.length, cy = sy / list.length, alongU = x1 - x0 >= y1 - y0;
      const fu = alongU ? bw : bd, fv = alongU ? bd : bw;
      const ax = alongU ? [1, 0] : [0, 1], pp = alongU ? [0, 1] : [1, 0];
      const at = (cu, cv) => [Math.round(cu - fu / 2), Math.round(cv - fv / 2)];
      const tryPlace = n => {
        const half = n === 2 ? ((alongU ? fu : fv) + 3) / 2 : 0;
        for (const s of [0, 2, -2, 4, -4, 6, -6, 9, -9, 12, -12]) for (const q of [0, 2, -2]) {
          const mu = cx + ax[0] * s + pp[0] * q, mv = cy + ax[1] * s + pp[1] * q;
          const spots = n === 2 ? [at(mu - ax[0] * half, mv - ax[1] * half), at(mu + ax[0] * half, mv + ax[1] * half)] : [at(mu, mv)];
          if (!spots.every(([iu, iv]) => fits(iu, iv, fu, fv, 1))) continue;
          for (const [iu, iv] of spots) { take(iu, iv, fu, fv, 1); block(iu, iv, fu, fv, bh); }
          return n;
        }
        return 0;
      };
      placed += (list.length >= 150 && tryPlace(2)) || tryPlace(1);
    }
    const cells = { length: cellsTotal };
    if (!parts.length) return;
    const geo = mergeGeometries(parts);
    const mat = addDiag(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), 'roofkit');
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 35), EDGE_MAT);
    lines.visible = false; mesh.add(lines); edgeLines.push(lines);
    groups[g].add(mesh);
    roofKitStats[g] = { roofCells: cells.length, units: placed, angle: best };
  });
}
const roofKitStats = {};

// ---------- post: ambient occlusion (desktop) ----------
let composer = null;
if (!isSmall) {
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const gtao = new GTAOPass(scene, camera, 1, 1);
    // computed at half resolution with 8 samples (the denoise pass smooths it; it reads the same at a fraction of the
    // cost), and from the buildings and ground only: the street entourage (cars, people, trees) is left out of it
    const gtaoSize = gtao.setSize.bind(gtao);
    gtao.setSize = (w, h) => gtaoSize(Math.ceil(w / 2), Math.ceil(h / 2));
    gtao.updateGtaoMaterial({ radius: 6, distanceExponent: 1.4, thickness: 3, scale: 1.2, samples: 8 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
    gtao.blendIntensity = 0.85;
    // the AO normal/depth pass draws with an override material that knows nothing of the truss reveal or the roof
    // growth, so it would darken the ground under the full truss / roof: leave them out while they are part-built
    const gtaoRender = gtao.render.bind(gtao);
    gtao.render = (...args) => {
      const hide = [TRUSS_R.value < 1e4 && groups.truss, ROOF_GROW.value < 0.999 && groups.canopy, streetGroup].filter(g => g && g.visible);
      hide.forEach(g => { g.visible = false; });
      gtaoRender(...args);
      hide.forEach(g => { g.visible = true; });
    };
    composer.addPass(gtao);
    composer.addPass(new OutputPass());
  } catch (e) { console.warn('AO disabled', e); composer = null; }
}

// ---------- labels ----------
const TAG_GROUPS = ['museum', 'gallery', 'hotel', 'soho', 'heritage', 'truss', 'canopy'];
const tags = {};
let tagKey = null;
function buildTags() {
  for (const g of TAG_GROUPS) {
    if (!groups[g]) continue;
    const el = document.createElement('div');
    el.className = 'tag' + (g === 'truss' || g === 'canopy' ? '' : ' dark');
    el.dataset.key = 'tag.' + g;
    labelsEl.appendChild(el);
    const box = new THREE.Box3();
    for (const o of groups[g].children) if (!o.userData.noTag) box.expandByObject(o);
    // anchor in rest position: the group may already be offset by the current scroll state
    const anchor = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y + 4, (box.min.z + box.max.z) / 2).sub(groups[g].position);
    tags[g] = { el, anchor, k: el.dataset.key };
  }
  tagKey = numberTags(Object.values(tags)); // canopy is last: its row goes when its tag does
  section.querySelector('.captions').append(tagKey);
}

// ---------- ribbons: flat stroked paths for axes and flows (Sasaki-style: solid, dashed or running chevrons) ----------
const TIME = { value: 0 };
function ribbonMat(color, { dash = 0, chev = 0, speed = 1, depthTest = true } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide, fog: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uColor: { value: new THREE.Color(color) }, uReveal: { value: 0 }, uOpacity: { value: 0 }, uTime: TIME,
      uDash: { value: dash }, uChev: { value: chev }, uSpeed: { value: speed }, uLen: { value: 1 }, uDim: { value: 1 } },
    vertexShader: `attribute float aS; attribute float aSide; attribute float aHead; varying float vS; varying float vSide; varying float vHead;
      void main() { vS = aS; vSide = aSide; vHead = aHead; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uReveal, uOpacity, uTime, uDash, uChev, uSpeed, uLen, uDim;
      varying float vS; varying float vSide; varying float vHead;
      void main() {
        if (vS > uReveal * uLen + 0.01) discard;
        float a = 1.0;
        if (vHead < 0.5) {
          if (uDash > 0.0) a *= step(fract((vS - uTime * 7.0 * uSpeed) / uDash), 0.58);
          if (uChev > 0.0) { float f = fract((vS - uTime * 9.0 * uSpeed) / uChev - abs(vSide) * 0.5); a *= mix(0.55, 1.0, step(f, 0.3)); }
        }
        gl_FragColor = vec4(uColor, a * uOpacity * uDim);
      }`,
  });
}
// round the corners of a polyline (plan points [x, z]) with radius r
function rounded(pts, r) {
  if (pts.length < 3 || !r) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], [cx, cz] = pts[i + 1];
    const l1 = Math.hypot(bx - ax, bz - az), l2 = Math.hypot(cx - bx, cz - bz), rr = Math.min(r, l1 / 2, l2 / 2);
    const p = [bx - (bx - ax) / l1 * rr, bz - (bz - az) / l1 * rr], q = [bx + (cx - bx) / l2 * rr, bz + (cz - bz) / l2 * rr];
    for (let k = 0; k <= 6; k++) { const t = k / 6, u = 1 - t; out.push([u * u * p[0] + 2 * u * t * bx + t * t * q[0], u * u * p[1] + 2 * u * t * bz + t * t * q[1]]); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function ribbon(pts, y, w, mat, head = 0) {
  const P = [], S = [], SD = [], HD = [], idx = [];
  let s = 0, tx = 1, tz = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    if (i) s += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    tx = b[0] - a[0]; tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const nx = -tz * w / 2, nz = tx * w / 2;
    P.push(x + nx, y, z + nz, x - nx, y, z - nz); S.push(s, s); SD.push(1, -1); HD.push(0, 0);
    if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  if (head) { // arrow head past the last point
    const [x, z] = pts[pts.length - 1], k = P.length / 3, hw = w * 1.35;
    P.push(x - tz * hw, y, z + tx * hw, x + tz * hw, y, z - tx * hw, x + tx * head, y, z + tz * head);
    S.push(s, s, s + head); SD.push(1, -1, 0); HD.push(1, 1, 1); idx.push(k, k + 1, k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(SD, 1));
  g.setAttribute('aHead', new THREE.Float32BufferAttribute(HD, 1));
  g.setIndex(idx);
  mat.uniforms.uLen.value = s + head;
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  return m;
}
// generation logic: the three axes drawn on the ground (red, dashed, like the portfolio's diagram red)
const axisGroup = new THREE.Group(); axisGroup.visible = false; scene.add(axisGroup);
// All the lines below are measured from the model (Rhino layers 桁架 / 平台 and the building masses, in plan):
// the truss's N-S arm is centred on x = AXIS_X; its diagonal arm on DIAG_Z(x) (the midline between its outer rails);
// the lane between the heritage blocks and the art center (under its deck) is z -10.5..-2.5; the deck runs along
// z -11..-2, narrowing to -7..-2 east of x 75, and turns south along SOHO on x 120..126.
const DIAG_Z = x => (-31.75 - 0.4202 * x) / 0.9074;
// each axis grows out from the crossing, with an arrow head at every outer end ([axis no., path])
const AXES = [
  [0, [[AXIS_X, AXIS_Z], [AXIS_X, -84]]], [0, [[AXIS_X, AXIS_Z], [AXIS_X, 60]]],                  // north - south (the truss's N-S arm)
  [1, [[AXIS_X, DIAG_Z(AXIS_X)], [-140, DIAG_Z(-140)]]], [1, [[AXIS_X, DIAG_Z(AXIS_X)], [6, DIAG_Z(6)]]], // diagonal (the truss's diagonal arm)
  [2, [[AXIS_X, -6.5], [150, -6.5]]],                  // east - west programme axis (the lane under the art-center deck)
].map(([axis, pts]) => Object.assign(ribbon(pts, 1.25, 3.2, ribbonMat(0xef3e6b, { dash: 7, speed: 0.6 }), 7), { axis })); // depth-tested: lies on the ground, the truss and buildings stand over it
// drawn first among the see-through things, so the buildings (see-through while the axes play) lie over them
AXES.forEach(m => { m.renderOrder = -1; axisGroup.add(m); });
// ... and where a building still covers an axis, a lighter copy is drawn over it (only where it is hidden: GreaterDepth)
const AXES_XRAY = AXES.map(m => {
  const mat = m.material.clone();
  mat.uniforms = { ...m.material.uniforms, uDim: { value: 0 } }; // shares reveal / opacity / time with the axis itself
  mat.depthFunc = THREE.GreaterDepth;
  const x = new THREE.Mesh(m.geometry, mat);
  x.frustumCulled = false; x.renderOrder = 40; axisGroup.add(x);
  return x;
});
// circulation: drawn over the plan (no depth test), each family revealed in turn, then running
const flowGroup = new THREE.Group(); flowGroup.visible = false; scene.add(flowGroup);
// vehicle loop on the road centrelines, measured from the model's road / sidewalk meshes:
// north z = -85.75, south z = 79.65 + 0.106 x, east x = 156.5 + 0.105 z, west x = -159.05 - 0.335 z (corners = their crossings)
const CAR_LOOP = [[0, -85.75], [147.5, -85.75], [165.9, 97.2], [-179.4, 60.6], [-130.3, -85.75], [0, -85.75]];
const FLOWS = [
  // + the hotel drop-off: the U-shaped drive off the west road around the planted island, along the hotel's west
  //   front (in from the northbound lane by the south arm z -16, out by the north arm z -43.5; lane x = -155.5 - 0.335 z)
  // + the garage entrance: from the north road's eastbound lane through the curb cut at x 0 into the ramp housing
  //   under the west end of the northern heritage block (model: context / garage, x -2.3..3.4, z -75..-66)
  { col: 0xb4bec8, w: 3.4, opt: { dash: 6, speed: 1.4 }, head: 0, y: 2, paths: [ // light grey: reads on the asphalt
    rounded(CAR_LOOP, 14),
    { pts: rounded([[-156.2, 2], [-150.1, -16], [-112, -16], [-112, -43.5], [-140.9, -43.5], [-136.2, -57.5]], 5), head: 6 },
    { pts: rounded([[-14, -82.5], [0.5, -82.5], [0.5, -67]], 5), head: 6 }] },
  // pedestrian spine: the truss's diagonal and N-S arms, then east along the lane (its north half; the deck link
  // takes the south half)
  // (the diagonal and the southern N-S run end at the crossing without a head: the spine carries on through it)
  { col: 0xef3e6b, w: 5, opt: { chev: 10, speed: 0.8 }, head: 9, y: 60, paths: [
    { pts: [[-136, DIAG_Z(-136)], [-62, DIAG_Z(-62)]], head: 0 }, { pts: [[AXIS_X, 58], [AXIS_X, -12]], head: 0 },
    [[AXIS_X, -14], [AXIS_X, -80]], [[-50, -9], [96, -9]]] },
  // visitors: from the north onto the N-S arm; from the north-east down the lane between the heritage blocks and the
  // shops (x 90..98), across under the deck and on south between the art center and SOHO (x 99..108.5); from the
  // south up the lane between the gallery and the art center (x -31..-15.5); from the south-west on the diagonal's
  // line; from the east to SOHO's east front (x 137)
  { col: 0xf7a823, w: 3.4, opt: { chev: 8, speed: 1 }, head: 8, y: 61, paths: [
    [[AXIS_X, -104], [AXIS_X, -88]], rounded([[91.5, -104], [91.5, -6], [103.75, -6], [103.75, 56]], 5), [[-23.25, 84], [-23.25, 2]],
    [[-170, DIAG_Z(-170)], [-145, DIAG_Z(-145)]], [[176, -28], [145, -28]]] },
  // elevated links: the deck from the art center (x -8) east to SOHO, then north and south along SOHO's deck to its ends
  { col: 0x2aa7df, w: 3.4, opt: { dash: 5, speed: 0.8 }, head: 7, y: 62, paths: [
    [[-8, -4.5], [123, -4.5], [123, 24]], [[123, -4.5], [123, -44]]] },
].map(f => ({ ...f, meshes: f.paths.map(p => {
  const [pts, head] = p.pts ? [p.pts, p.head] : [p, f.head]; // a path may override the family's arrow head
  const m = ribbon(pts, f.y, f.w, ribbonMat(f.col, { ...f.opt, depthTest: false }), head); m.renderOrder = 30; flowGroup.add(m); return m;
}) }));

// ---------- camera keyframes (p = section progress 0..1) ----------
// dir: direction from target to camera (three coords: x east, y up, z south); dist in metres
// Timeline:  0.00 aerial (title) -> 0.04-0.11 rotate up into a north-up plan -> 0.12-0.14 crossfade into the
// location map at the same scale -> 0.14-0.29 map zooms out, its layers appear (district chapter at 0.29) ->
// 0.29-0.42 ONE move back down (see BACK_*): the map zooms in to the 2600 m plan, hands over to the 3D at the same
// zoom speed, and the 3D keeps zooming while it turns and tilts down to the aerial -> 0.42-1.00 the model story.
const PLAN = [0.0, 1.0, 0.0001];
const VIEW = [-1.3, 1.55, 1.0]; // heading ~-52 deg (from the south, toward the west), ~43 deg down
const KEYS = [
  // opening axonometric: 35° down from the south-west, no perspective; framed close on the site (fit margin m),
  // site sits below the title, the city above it fades into the page
  // 0 -> 0.14 is one continuous move (see cameraAt): rotate to plan while zooming out, no stop in between
  { p: 0.00,   dir: [-0.579, 0.574, 0.579], dist: 100, tgt: [0, 85, 0], m: 1.25 },
  { p: 0.14,   dir: PLAN, dist: 2600, tgt: [0, 0, 0] }, // far enough that the map (2694 px) is shown near its own resolution
  { p: 0.29,   dir: PLAN, dist: 2600, tgt: [0, 0, 0] }, // held under the map / district sheet; the way back starts here
  // model story: distance comes from the fit; m > 0.9 trims the side margins (the fit box is conservative)
  // the whole model part keeps ONE heading and tilt (VIEW: the generation-logic view), only the framing changes,
  // so the model never swings left and right between scenes; the close-up keeps the heading, lower down
  { p: 0.42,   dir: VIEW, dist: 100, tgt: [0, 12, 0], m: 1.124, ox: 0.07 },  // aerial: the whole site in view, left margin trimmed
  { p: 0.555,  dir: VIEW, dist: 100, tgt: [0, 40, 0], m: 1.4 },
  { p: 0.6425, dir: VIEW, dist: 100, tgt: [0, 75, 0], m: 1.4 },
  { p: 0.738,  dir: VIEW, dist: 100, tgt: [0, 75, 0], m: 1.2 },
  { p: 0.841,  dir: [-1.3, 0.77, 1.0], dist: 100, tgt: [10, 14, 0], m: 1.5 }, // close-up (axonometric: framed by the fit margin)
  { p: 0.944,  dir: PLAN, dist: 640, tgt: [0, 0, 0] },
  { p: 1.00,   dir: PLAN, dist: 600, tgt: [0, 0, 0] },
];
// story time for the model part: p 0.42..1 -> q 0.27..1 (all explode / palette / label ramps are written in q)
const storyQ = p => p < 0.42 ? 0.27 : 0.27 + (p - 0.42) / 0.58 * 0.73;
// fit: the whole site (every design group, wherever the explode has moved it) stays inside the frame
const FIT_GROUPS = ['heritage', 'museum', 'gallery', 'hotel', 'soho', 'truss', 'canopy', 'other'];
const restBoxes = {};
const PLOT_BOX = new THREE.Box3(new THREE.Vector3(-162, 0, -82), new THREE.Vector3(162, 2, 82));
function captureRestBoxes() {
  for (const g of FIT_GROUPS) if (groups[g]) {
    const b = new THREE.Box3().setFromObject(groups[g]);
    b.min.y -= groups[g].position.y; b.max.y -= groups[g].position.y;
    restBoxes[g] = b;
  }
}
const fitBox = new THREE.Box3(), corner = new THREE.Vector3();
let frameHalfH = 1; // metres from frame centre to top edge at the target (base fov) — used to line up the map
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp01 = v => Math.min(1, Math.max(0, v));
const ramp = (p, a, b) => ease(clamp01((p - a) / (b - a)));
const v3 = a => new THREE.Vector3(...a);
// distance at which no corner of the site leaves the frame (any window shape), for fit margin MX
function fitDist(yaw, pitch, tgt, MX, k0) {
  const dir = new THREE.Vector3(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
  const fwd = dir.clone().negate();
  const upHint = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new THREE.Vector3().crossVectors(fwd, upHint).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd);
  fitBox.copy(PLOT_BOX);
  for (const [g, b] of Object.entries(restBoxes)) {
    const dy = groups[g].position.y;
    fitBox.expandByPoint(corner.set(b.min.x, b.min.y + dy, b.min.z)).expandByPoint(corner.set(b.max.x, b.max.y + dy, b.max.z));
  }
  const MY = MX * 0.89;
  let d = 0;
  for (let c = 0; c < 8; c++) {
    corner.set(c & 1 ? fitBox.max.x : fitBox.min.x, c & 2 ? fitBox.max.y : fitBox.min.y, c & 4 ? fitBox.max.z : fitBox.min.z).sub(tgt);
    const zf = corner.dot(fwd);
    d = Math.max(d, Math.abs(corner.dot(right)) / (MX * k0 * camera.aspect) - zf, Math.abs(corner.dot(up)) / (MY * k0) - zf);
  }
  return d;
}
const OPEN_END = 0.14, ROT_END = 0.12;
let openRate = 20; // d ln(scale) / dP with which the opening zoom arrives at OPEN_END; the map zoom continues at it
// the way back from the map to the model: BACK_0 -> BACK_1 the map zooms in (gentle start) until it is registered on
// the 3D plan at 2600 m; BACK_1 -> BACK_2 the 3D takes over at the same zoom speed (d ln scale / dP = BACK_RATE) and
// keeps zooming in while it turns to the model heading and tilts down, easing out on the aerial. Map crossfades out
// over BACK_1 .. BACK_1 + BACK_FADE, following the 3D camera (centre, scale, heading) as it starts to move.
const BACK_0 = 0.29, BACK_1 = 0.335, BACK_2 = 0.42, BACK_RATE = 40, BACK_FADE = 0.014;
const yp = d => { const v = v3(d).normalize(); return [Math.atan2(v.x, v.z), Math.asin(v.y)]; };
// the base timeline's view at p: { yaw, pitch, dist (framing at the base fov), tgt }
function viewAt(p) {
  if (p > BACK_0 && p < BACK_2) {
    const A = viewAt(BACK_0);
    if (p <= BACK_1) return A; // under the map while it zooms in
    const B = viewAt(BACK_2), x = (p - BACK_1) / (BACK_2 - BACK_1);
    // log-distance Hermite: starts at the map's zoom speed, ends at rest on the aerial
    const L = Math.log(A.dist / B.dist);
    const s0 = L > 0.05 ? Math.min(3, BACK_RATE * (BACK_2 - BACK_1) / L) : 0;
    const w = s0 * (x - 2 * x * x + x * x * x) + (3 * x * x - 2 * x * x * x);
    const r = x * x * (3 - 2 * x); // turn + tilt: smoothstep, so it is under way while the zoom still runs
    let dy = B.yaw - A.yaw; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI;
    return { yaw: A.yaw + dy * r, pitch: A.pitch + (B.pitch - A.pitch) * r,
      dist: Math.exp(Math.log(A.dist) + (Math.log(B.dist) - Math.log(A.dist)) * w), tgt: A.tgt.clone().lerp(B.tgt, r) };
  }
  const k0 = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  let yaw, pitch, dist, tgt;
  if (p < OPEN_END) {
    // opening -> plan -> map as ONE move: rotation eases into north-up by ROT_END while the zoom-out keeps going
    // (log scale, gentle start, full speed at OPEN_END) so it hands over to the map zoom without a stop
    const A = KEYS[0], B = KEYS[1];
    const [ya, pa] = yp(A.dir), [yb, pb] = yp(B.dir);
    let dy = yb - ya; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI;
    const r = ease(clamp01(p / ROT_END));
    yaw = ya + dy * r; pitch = Math.min(pa + (pb - pa) * r, Math.PI / 2 - 1e-4);
    tgt = v3(A.tgt).lerp(v3(B.tgt), r);
    const u = clamp01(p / OPEN_END), w = 1 - Math.cos(u * Math.PI / 2);
    const d0 = fitDist(ya, pa, v3(A.tgt), A.m, k0);
    dist = Math.exp(Math.log(d0) + (Math.log(B.dist) - Math.log(d0)) * w);
    dist = Math.max(dist, fitDist(yaw, pitch, tgt, A.m + (0.9 - A.m) * r, k0));
    openRate = Math.log(B.dist / d0) * (Math.PI / 2) / OPEN_END;
  } else {
    let i = 1;
    while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
    const A = KEYS[i], B = KEYS[i + 1];
    const t = ease(clamp01((p - A.p) / (B.p - A.p)));
    // heading (yaw) and tilt (pitch) interpolate separately, so moves into a plan are one steady rotation
    const [ya, pa] = yp(A.dir), [yb, pb] = yp(B.dir);
    let dy = yb - ya; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI;
    yaw = ya + dy * t; pitch = Math.min(pa + (pb - pa) * t, Math.PI / 2 - 1e-4);
    tgt = v3(A.tgt).lerp(v3(B.tgt), t);
    dist = A.dist + (B.dist - A.dist) * t;
    dist = Math.max(dist, fitDist(yaw, pitch, tgt, (A.m || 0.9) + ((B.m || 0.9) - (A.m || 0.9)) * t, k0));
    // ox: pan the framed view sideways after the fit (fraction of the half frame width, + = view moves right)
    const ox = (A.ox || 0) + ((B.ox || 0) - (A.ox || 0)) * t;
    if (ox) tgt.add(new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(ox * dist * k0 * camera.aspect));
  }
  return { yaw, pitch, dist, tgt };
}
const cameraAt = p => placeCamera(viewAt(p));
// cut: how far in front of the target (toward the camera) the view starts; back: how far behind it it ends
// k: tan of half the vertical fov. The story is a parallel (axonometric) projection: by default a near-orthographic
// view (fov 0.6 deg, camera pulled far back, framing kept); a larger k is a real perspective with the same framing
// at the target. shift: lens shift of the principal point in NDC (two-point perspective: level camera, verticals
// stay vertical, the horizon sits off-centre)
const K_ORTHO = Math.tan(THREE.MathUtils.degToRad(0.3));
function placeCamera({ yaw, pitch, dist, tgt, cut = dist + 400, back = 9000 - dist, k = K_ORTHO, shift = null }) {
  const k0 = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  const dir = new THREE.Vector3(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
  frameHalfH = dist * k0;
  const extra = dist * k0 / k - dist;
  dist += extra;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(k));
  camera.near = Math.max(5, dist - cut);
  camera.far = dist + back;
  camera.updateProjectionMatrix();
  if (shift) {
    camera.projectionMatrix.elements[8] -= shift[0]; camera.projectionMatrix.elements[9] -= shift[1];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  scene.fog.near = 850 + extra + dist; scene.fog.far = 3700 + extra + dist; // no haze in plan views
  camera.position.copy(tgt).addScaledVector(dir, dist);
  // the camera's own up: world-up tipped back by the pitch (horizontal "forward" when looking straight down)
  camera.up.set(-Math.sin(pitch) * Math.sin(yaw), Math.cos(pitch), -Math.sin(pitch) * Math.cos(yaw));
  camera.lookAt(tgt);
  camera.updateMatrixWorld(); // labels project with this frame's camera, not the previous one
}

// ---------- analysis chapters inserted into the story: the base timeline u pauses while a chapter plays ----------
// at = base-timeline moment the chapter plays at, len = its scroll length (in base-timeline units), stops = local
// positions the next-scene arrow halts at
const CHAPTERS = [
  { id: 'district', at: 0.29,  len: 0.10, stops: [0.95] }, // the six themes (in by 0.53 on narrow screens; the stop
  // sits at the end so the way on to the model starts moving at once)
  { id: 'roofgen',  at: 0.54,  len: 0.15, stops: [0.29, 0.57, 0.90] }, // each stop: that step finished, its label still on
  { id: 'zoning',   at: 0.69,  len: 0.10, stops: [0.84] },
  { id: 'flow',     at: 0.975, len: 0.08, stops: [0.6] }, // all four families drawn together
  { id: 'drawings', at: 1,     len: 0.45, stops: [0.26, 0.593, 0.95] }, // the story's tail: three portfolio drawings, one per third
];
const TOTAL = 1 + CHAPTERS.reduce((s, c) => s + c.len, 0);
section.style.setProperty('--story-length', Math.round(1400 * TOTAL) + 'vh');
// section progress -> { u: base timeline, ch: chapter id or null, t: progress inside the chapter }
function timeline(P) {
  let T = P * TOTAL;
  for (const c of CHAPTERS) {
    if (T < c.at) break;
    if (T < c.at + c.len || c.at >= 1) return { u: c.at, ch: c.id, t: Math.min(1, (T - c.at) / c.len) }; // a tail chapter holds its end
    T -= c.len;
  }
  return { u: Math.min(1, T), ch: null, t: 0 };
}
// base-timeline moment (or a chapter's local t) -> section progress
function toP(u, ch = null, t = 0) {
  let T = u;
  for (const c of CHAPTERS) {
    if (ch === c.id) return (T + c.len * t) / TOTAL;
    if (u > c.at) T += c.len;
  }
  return T / TOTAL;
}
const chapterIn = (tl, id) => tl.ch === id ? ramp(tl.t, 0, 0.07) * (1 - ramp(tl.t, 0.93, 1)) : 0;
const distEl = document.getElementById('meiyuanDistrict');
const dCards = distEl ? [...distEl.querySelectorAll('.d-card')] : [];
const dLayers = dCards.map(c => c.querySelector('.d-layer'));
const chapEls = Object.fromEntries([...section.querySelectorAll('.chap')].map(e => [e.dataset.ch, e]));
let chapterNow = { u: 0, ch: null, t: 0 };
let distSlide = 0, distGap = 0; // how far (0..1) the district sheet has slid up under the location map, and over how many px
function updateDistrict(tl) {
  if (!distEl) return;
  // the six themes sit below the location map (wide screens: one row on the same page; narrow: the sheet slides up
  // over the map like the next page); once read they fade off the map, which then zooms back in to the 3D plan
  let on = 0;
  if (tl.ch === 'district') on = 1; // distSlide / distGap are set by updateMap just before
  // after the chapter the themes fade off, so the map comes back alone before it zooms in to the 3D plan
  else if (!tl.ch && tl.u > 0.29) on = 1 - ramp(tl.u, 0.29, 0.302);
  // wide screens: the themes come in beside the map together with its caption, so the map never stands alone
  else if (mapWide && !tl.ch && tl.u < 0.29) on = ramp(tl.u, 0.16, 0.18);
  distEl.style.opacity = on.toFixed(3);
  distEl.style.visibility = on > 0.001 ? 'visible' : 'hidden';
  // no transform at all once it has arrived (wide screens: never)
  const dy = tl.ch === 'district' && distSlide < 1 ? (1 - distSlide) * distGap : 0;
  const tf = dy > 0.5 ? `translateY(${dy.toFixed(1)}px)` : '';
  if (distEl.style.transform !== tf) distEl.style.transform = tf;
  if (on <= 0.001) return;
  // during the chapter (narrow) or on the way in with the caption (wide); complete while it fades after
  const t = tl.ch === 'district' ? (mapWide ? 1 : tl.t) : !tl.ch && tl.u > 0.29 ? 1 : ramp(tl.u, 0.15, 0.27);
  // the six themes as one sheet: cards come up one after another, each layer wipes in over its base map
  dCards.forEach((c, i) => {
    const v = ramp(t, 0.09 + i * 0.045, 0.19 + i * 0.045);
    c.style.opacity = v.toFixed(3);
    c.style.transform = v < 1 ? `translateY(${((1 - v) * 10).toFixed(1)}px)` : 'none';
    const w = ramp(t, 0.14 + i * 0.045, 0.30 + i * 0.045);
    if (dLayers[i]) dLayers[i].style.clipPath = w < 1 ? `inset(0 ${((1 - w) * 100).toFixed(1)}% 0 0)` : '';
  });
}
// ---------- portfolio drawings (the story's tail): turn + zoom onto each drawing's own view, then it fades in ----------
// The drawings are parallel projections; each view was solved from roof corners matched between the model and the
// drawing (2-6 px rms): yaw / pitch as in viewAt, s = drawing px per metre, (ox, oy) = drawing px of the world origin.
// lift: groups raised while that drawing is shown (the axonometric draws the roof and truss lifted off)
const DRAWINGS = [
  { W: 3000, H: 1725, yaw: 180, pitch: 51, s: 6.5788, ox: 1555.68, oy: 805.6 },                                       // axonometric plan (from the north)
  { W: 3000, H: 1193, yaw: -42.9, pitch: 45.7, s: 4.2898, ox: 1438.45, oy: 775.64, lift: { truss: 40, canopy: 118 } }, // axonometric
  // elevation from the north, a two-point perspective (level camera, verticals vertical): solved from the canopy
  // peaks, the hall front and the SOHO / hotel tower tops (9 px rms). persp = camera position, yaw, focal length and
  // principal point in drawing px; depth = how far ahead the turn pivots (the canopy front); the city in front and
  // the far filler blocks cut away
  { W: 3200, H: 950, persp: { C: [13.58, 27.78, -309.67], yaw: 180.967, F: 2620.8, cx: 1582.6, cy: 566.9 }, depth: 234,
    cut: 40, back: 450 },
];
const dwEl = document.getElementById('meiyuanDrawings');
const dwFigs = dwEl ? [...dwEl.querySelectorAll('figure')] : [];
const DW_MOVE = 0.45, DW_IN = 0.6, DW_OUT = 0.92; // within each third: camera move, drawing fades in, holds, fades out
let dwCover = false;
// where drawing d sits on screen: as large as fits between the top bar, the side arrows and its caption
function dwRect(d, w, h) {
  const x0 = w < 720 ? 12 : 40, x1 = w - (w < 720 ? 12 : 72), y0 = w < 720 ? 64 : 70, y1 = h - (w < 720 ? 190 : 64); // phones: the key and the arrows go below
  const S = Math.min((x1 - x0) / d.W, (y1 - y0) / d.H);
  return { S, x: (x0 + x1 - d.W * S) / 2, y: (y0 + y1 - d.H * S) / 2 };
}
// the camera that shows the model exactly as drawing d sits in dwRect
function dwView(d) {
  const w = canvas.clientWidth, h = canvas.clientHeight, { S, x, y } = dwRect(d, w, h);
  const k0 = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  if (d.persp) {
    const p = d.persp, yaw = THREE.MathUtils.degToRad(p.yaw), k = h / 2 / (S * p.F);
    const tgt = new THREE.Vector3(...p.C).add(new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(d.depth));
    const shift = [(x + S * p.cx - w / 2) / (w / 2), (h / 2 - y - S * p.cy) / (h / 2)];
    return { yaw, pitch: 0, dist: d.depth * k / k0, tgt, k, shift, cut: d.cut, back: d.back };
  }
  const F = S * d.s, sx = x + S * d.ox, sy = y + S * d.oy; // screen px per metre, screen position of the world origin
  const yaw = THREE.MathUtils.degToRad(d.yaw), pitch = THREE.MathUtils.degToRad(d.pitch);
  const fwd = new THREE.Vector3(-Math.cos(pitch) * Math.sin(yaw), -Math.sin(pitch), -Math.cos(pitch) * Math.cos(yaw));
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd);
  const tgt = right.multiplyScalar((w / 2 - sx) / F).add(up.multiplyScalar((sy - h / 2) / F));
  const dist = h / (2 * F) / k0;
  return { yaw, pitch, dist, tgt, cut: d.cut ?? dist + 400, back: d.back ?? 9000 - dist };
}
function mixView(a, b, m) {
  let dy = b.yaw - a.yaw; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI;
  const ca = a.cut ?? a.dist + 400, cb = b.cut ?? b.dist + 400, ba = a.back ?? 9000 - a.dist, bb = b.back ?? 9000 - b.dist;
  const lg = (u, v) => Math.exp(Math.log(u) + (Math.log(v) - Math.log(u)) * m);
  const sa = a.shift || [0, 0], sb = b.shift || [0, 0];
  return { yaw: a.yaw + dy * m, pitch: a.pitch + (b.pitch - a.pitch) * m,
    dist: lg(a.dist, b.dist), tgt: a.tgt.clone().lerp(b.tgt, m),
    cut: ca + (cb - ca) * m, back: lg(ba, bb), k: lg(a.k ?? K_ORTHO, b.k ?? K_ORTHO),
    shift: [sa[0] + (sb[0] - sa[0]) * m, sa[1] + (sb[1] - sa[1]) * m] };
}
const dwPart = t => { const x = Math.min(DRAWINGS.length - 1e-6, t * DRAWINGS.length), i = Math.floor(x); return [i, x - i]; };
const dwCamera = t => {
  const [i, s] = dwPart(t);
  return mixView(i ? dwView(DRAWINGS[i - 1]) : viewAt(1), dwView(DRAWINGS[i]), ease(clamp01(s / DW_MOVE)));
};
// how far each group is raised: up on the way into a drawing that lifts it, down on the way out of it
function dwLift(t) {
  const [i, s] = dwPart(t), m = ramp(s, 0, DW_MOVE), out = {};
  for (const [g, v] of Object.entries(DRAWINGS[i].lift || {})) out[g] = v * m;
  if (i) for (const [g, v] of Object.entries(DRAWINGS[i - 1].lift || {})) out[g] = (out[g] || 0) + v * (1 - m);
  return out;
}
function updateDrawings(tl) {
  if (!dwEl) return;
  let o = 0, i = -1;
  if (tl.ch === 'drawings') {
    const [k, s] = dwPart(tl.t); i = k;
    o = ramp(s, DW_MOVE, DW_IN) * (k < DRAWINGS.length - 1 ? 1 - ramp(s, DW_OUT, 1) : 1);
  }
  dwEl.style.opacity = o.toFixed(3);
  dwEl.style.visibility = o > 0.001 ? 'visible' : 'hidden';
  dwCover = o > 0.999;
  dwFigs.forEach((f, k) => {
    const on = k === i && o > 0.001;
    if (on !== (f.style.display === 'block')) f.style.display = on ? 'block' : '';
    if (!on) return;
    const { S, x, y } = dwRect(DRAWINGS[k], canvas.clientWidth, canvas.clientHeight);
    f.style.width = (DRAWINGS[k].W * S).toFixed(1) + 'px';
    f.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  });
}
function showChap(id, on) {
  const el = chapEls[id]; if (!el) return;
  el.style.opacity = on.toFixed(3);
  el.style.visibility = on > 0.001 ? 'visible' : 'hidden';
  el.style.transform = `translateY(${((1 - on) * 14).toFixed(1)}px)`;
}
function updateChapters(tl) {
  updateDistrict(tl);
  // generation logic: collapse, then axes -> truss -> roof
  const g = chapterIn(tl, 'roofgen');
  showChap('roofgen', g);
  if (tl.ch === 'roofgen') {
    const t = tl.t;
    const collapse = ramp(t, 0.0, 0.1);
    const axes = ramp(t, 0.1, 0.27), truss = ramp(t, 0.33, 0.55), roof = ramp(t, 0.62, 0.88);
    TRUSS_R.value = truss > 0 ? 2 + truss * 150 : (1 - collapse) * 150 + 0.001;
    ROOF_GROW.value = roof > 0 ? roof : 1 - collapse;
    if (groups.canopy) groups.canopy.visible = roof > 0 || collapse < 1;
    axisGroup.visible = true;
    AXES.forEach(m => {
      m.material.uniforms.uReveal.value = axes; // all three axes together
      m.material.uniforms.uOpacity.value = (1 - ramp(t, 0.92, 1)) * 0.95;
    });
    // buildings stay opaque; while the axes play (step 01) the parts behind them show lighter through them
    const fade = ramp(t, 0.04, 0.1) * (1 - ramp(t, 0.31, 0.35));
    AXES_XRAY.forEach(x => { x.material.uniforms.uDim.value = 0.55 * fade; x.visible = fade > 0.001; });
    const step = t < 0.31 ? 0 : t < 0.6 ? 1 : 2;
    chapEls.roofgen?.querySelectorAll('.d-steps li').forEach((li, i) => li.classList.toggle('on', i === step));
  } else {
    TRUSS_R.value = 1e5; ROOF_GROW.value = 1; axisGroup.visible = false;
    if (groups.canopy) groups.canopy.visible = true;
  }
  if (groups.canopy) ROOF_BASE.value = 0.8 + groups.canopy.position.y;
  // programme zoning: groups flood with their colour one after another
  const z = chapterIn(tl, 'zoning');
  showChap('zoning', z);
  ZONE_ORDER.forEach((k, i) => {
    const v = tl.ch === 'zoning' ? ramp(tl.t, 0.08 + i * 0.1, 0.18 + i * 0.1) * (1 - ramp(tl.t, 0.92, 1)) : 0;
    for (const u of ZONE_UNIS[k] || []) u.value = v;
    chapEls.zoning?.querySelector(`[data-g="${k}"]`)?.classList.toggle('on', v > 0.5);
  });
  // circulation: vehicles, spine, visitor routes, elevated links all drawn at once, then keep running
  const f = chapterIn(tl, 'flow');
  showChap('flow', f);
  flowGroup.visible = f > 0.001;
  if (f > 0.001) {
    const keys = chapEls.flow?.querySelectorAll('.f-keys span') || [];
    FLOWS.forEach((fl, i) => {
      const r = ramp(tl.t, 0.08, 0.45);
      fl.meshes.forEach(m => { m.material.uniforms.uReveal.value = r; m.material.uniforms.uOpacity.value = f * 0.95; });
      keys[i]?.classList.toggle('on', r > 0.3);
    });
  }
  const dw = tl.ch === 'drawings' ? ramp(tl.t, 0, 0.04) : 0; // masterplan caption and tags leave as the camera starts turning
  return { district: chapterIn(tl, 'district'), flow: f, card: Math.max(g, z, f), any: Math.max(chapterIn(tl, 'district'), g, z, f, dw) };
}

// ---------- animation state from progress ----------
const tmp = new THREE.Vector3();
function applyState(Pn) {
  const tl = chapterNow = timeline(Pn);
  const P = tl.u; let p = storyQ(P); // p below is story time; P is the base timeline (chapters paused out)
  // generation-logic chapter plays at the lifted moment: set roof + truss back down while it grows, lift again after
  const seat = tl.ch === 'roofgen' ? ramp(tl.t, 0, 0.1) * (1 - ramp(tl.t, 0.92, 1)) : 0;
  const lift = ramp(p, 0.30, 0.42) * (1 - ramp(p, 0.69, 0.79)) * (1 - seat);
  const spread = ramp(p, 0.46, 0.56) * (1 - ramp(p, 0.68, 0.77));
  const dl = tl.ch === 'drawings' ? dwLift(tl.t) : null;
  for (const [g, grp] of Object.entries(groups)) {
    const ex = EXPLODE_Y[g] || 0, li = LIFT[g] || 0;
    // lift first (roof + truss), then every layer settles at its exploded height
    grp.position.set(0, dl ? dl[g] || 0 : li * lift * (1 - spread) + ex * spread, 0);
  }
  // surrounding city sinks into the ground while the design is exploded (no transparency artefacts)
  const ctx = 1 - ramp(p, 0.44, 0.52) * (1 - ramp(p, 0.70, 0.78));
  for (const g of ['context', 'outer']) if (groups[g]) {
    groups[g].scale.y = Math.max(0.001, ctx);
    groups[g].visible = ctx > 0.01;
  }
  // realistic -> drawing palette while the design is taken apart, back to realistic for the close-up
  const dg = ramp(p, 0.30, 0.38) * (1 - ramp(p, 0.70, 0.77));
  DIAG.value = dg;
  streetGroup.visible = dg < 0.5 && ctx > 0.98; // markings, signals, lamps: realistic look only
  MARK_MAT.opacity = clamp01(1 - dg * 2);
  labelsEl.classList.toggle('drawing', dg > 0.5);
  EDGE_MAT.opacity = dg * 0.42; EDGE_RED.opacity = dg * 0.5; EDGE_GROUND.opacity = dg * 0.5;
  for (const l of edgeLines) l.visible = dg > 0.01;
  grid.material.opacity = dg * 0.45; grid.visible = dg > 0.01;
  sky.material.uniforms.diag.value = dg;
  scene.fog.color.copy(FOG_REAL).lerp(FOG_DIAG, dg);
  sun.intensity = 2.7 - 0.9 * dg;
  scene.environmentIntensity = 0.75 * (1 - 0.85 * dg);
  fill.intensity = 1.5 * dg;
  sun.shadow.intensity = 1 - 0.45 * dg;
  if (tl.ch === 'drawings') placeCamera(dwCamera(tl.t)); else cameraAt(P);
  updateMap(P);
  updateDrawings(tl);
  const chv = updateChapters(tl);
  // phones: the model moves clear of the card on screen, up from a legend card below it, down from the tall caption
  // (Activation · Revitalization · Integration) above it
  if (canvas.clientWidth <= 720) {
    const cw = canvas.clientWidth, chh = canvas.clientHeight;
    const off = 120 * chv.card - 0.2 * chh * ramp(P, 0.744, 0.774) * (1 - ramp(P, 0.853, 0.883));
    if (Math.abs(off) > 0.1) camera.setViewOffset(cw, chh, 0, off, cw, chh);
    else if (camera.view?.enabled) camera.clearViewOffset();
  }

  // labels: during spread, and in the final plan view (not over the circulation diagram)
  const showTags = Math.max(ramp(p, 0.52, 0.57) * (1 - ramp(p, 0.66, 0.70)), ramp(p, 0.90, 0.95)) * (1 - chv.any);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  for (const [g, t] of Object.entries(tags)) {
    let vis = showTags;
    if (g === 'canopy' && p > 0.85) vis = 0;
    tmp.copy(t.anchor).add(groups[g].position).project(camera);
    if (tmp.z > 1) vis = 0;
    t.vis = vis; t.x = (tmp.x * 0.5 + 0.5) * w; t.y = (-tmp.y * 0.5 + 0.5) * h;
  }
  placeTags(Object.values(tags), w);
  if (tagKey) {
    tagKey.style.opacity = showTags.toFixed(3);
    tagKey.style.visibility = showTags > 0.001 ? 'visible' : 'hidden';
    tagKey.style.transform = 'none';
    if (tags.canopy) tagKey.querySelector('li:last-child').style.display = p > 0.85 ? 'none' : '';
  }

  // captions (data-from / data-to are section progress)
  for (const c of caps) {
    const a = +c.dataset.from, b = +c.dataset.to, f = 0.02;
    // wide screens: the map caption stays in its side column through the district row, and fades as card 05 zooms
    const o = mapWide && c === mapCap
      ? clamp01((P - a) / f) * (tl.ch === 'district' ? 1 : tl.ch ? 0 : P > 0.29 ? 1 - ramp(P, 0.29, 0.302) : 1)
      : clamp01((P - a) / f) * clamp01((b - P) / f) * (1 - chv.any);
    c.style.opacity = o.toFixed(3);
    const y = (1 - o) * 24;
    c.style.transform = c.classList.contains('cap-title') ? `translate(-50%, ${y}px)` : `translateY(${y}px)`;
  }
  barEl.style.height = (Pn * 100).toFixed(2) + '%';
  if (fadeEl) fadeEl.style.opacity = (1 - ramp(P, 0.025, 0.07)).toFixed(3); // the city above the site fades out behind the title
}

// ---------- location map (区位分析): layers exported from the portfolio's Illustrator file ----------
// plane = 2694 x 1847 px (map + landmark collage below it); the red site frame is centred at (54.64 %, 33.73 %)
// and is 86.4 px (= 320.8 m) wide
const mapEl = document.getElementById('meiyuanMap');
const mapPlane = mapEl && mapEl.querySelector('.map-plane');
const mapLayers = mapEl ? Object.fromEntries([...mapEl.querySelectorAll('[data-layer]')].map(e => [e.dataset.layer, e])) : {};
const MAP_W = 2694, MAP_H = 1847, MAP_AX = 0.5464, MAP_AY = 0.4921 * 1266 / 1847, MAP_SITE_PX = 86.4, SITE_M = 320.8;
const mapCap = caps.find(c => c.dataset.from === '0.16'); // the map's caption: keep the fitted map above it
let mapCover = false, mapWide = false;
function updateMap(P) {
  if (!mapEl) return;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  // wide screens: caption in a left column, map + collage top right, the six district themes in one row below it
  // (one page, nothing slides); narrow screens: the district sheet slides up under the map like the next page
  const wide = w >= 1100 && w / h >= 1.3;
  if (wide !== mapWide) { mapWide = wide; section.classList.toggle('map-wide', wide); }
  const ch = chapterNow.ch;
  // shown from the crossfade on; after the district themes it zooms back in to the site and crossfades into the 3D plan
  // (linear crossfade on the way back: the 3D under it is already moving)
  const on = ramp(P, 0.08, 0.10) * (ch === 'district' ? 1 : ch ? 0 : 1 - clamp01((P - BACK_1) / BACK_FADE));
  mapEl.style.opacity = on.toFixed(3);
  mapEl.style.visibility = on > 0.001 ? 'visible' : 'hidden';
  let x0 = w * 0.02, x1 = w * 0.98, y0 = 60, y1;
  if (wide) {
    // left column = caption + the district sheet under it; the map fills the rest, top to bottom
    x0 = mapCap ? mapCap.offsetLeft + mapCap.offsetWidth + 28 : w * 0.25; x1 = w - 64; y0 = 50; y1 = h - 10;
    if (distEl && mapCap) { const top = (mapCap.offsetTop + mapCap.offsetHeight + 18) + 'px'; if (distEl.style.top !== top) distEl.style.top = top; }
  } else {
    if (distEl && distEl.style.top) distEl.style.top = '';
    // whole map + collage in view, between the top bar and the caption box
    y1 = Math.max(y0 + 200, mapCap ? Math.min(h - 8, mapCap.offsetTop - 14) : h - 8);
  }
  const sFit = Math.min((x1 - x0) / MAP_W, (y1 - y0) / MAP_H);
  // narrow: the district sheet follows right under the fitted map, like the next page: both move up by the map's bottom edge
  distSlide = !wide && ch === 'district' ? ramp(chapterNow.t, 0, 0.08) : 0;
  distGap = wide ? 0 : Math.min(h, (y0 + y1) / 2 + MAP_H * sFit / 2 + 28);
  mapEl.style.transform = distSlide > 0 ? `translateY(${(-distSlide * distGap).toFixed(1)}px)` : '';
  mapCover = on > 0.999;
  if (on <= 0.001) return;
  const sMatch = (SITE_M * (h / 2) / frameHalfH) / MAP_SITE_PX;      // same scale as the 3D plan underneath
  // zoom-out starts at the speed the 3D zoom arrived with (ease-out only), so there is no stop at the handover
  // (Hermite curve: start slope = the 3D zoom's speed, end slope 0)
  const L = 0.07, zu = clamp01((P - OPEN_END) / L);
  const s0 = Math.min(3, openRate * L / Math.max(0.05, Math.log(sMatch / sFit)));
  const zin = s0 * (zu - 2 * zu * zu + zu * zu * zu) + (3 * zu * zu - 2 * zu * zu * zu);
  const back = !ch && P > BACK_0;
  let cx = w / 2, cy = h / 2, s3 = sMatch, rot = 0;
  if (back || P < OPEN_END) {
    // land on (or come in over) the site exactly as the 3D camera shows it: centre, metres-per-pixel and heading
    // from the projection, so the map can fade in while the opening move is still settling into the plan, and
    // out while the 3D is already turning away from it
    camera.updateMatrixWorld(); // the 3D frame is not drawn while the map covers it, so refresh the matrices here
    const o = new THREE.Vector3(0, 0, 0).project(camera), e = new THREE.Vector3(100, 0, 0).project(camera);
    const ex = (e.x - o.x) / 2 * w, ey = -(e.y - o.y) / 2 * h;
    cx = (o.x + 1) / 2 * w; cy = (1 - o.y) / 2 * h;
    s3 = Math.hypot(ex, ey) / 100 * SITE_M / MAP_SITE_PX;
    rot = Math.atan2(ey, ex);
  }
  // zoom back in after the district themes: gentle start, and it arrives on the 3D plan at BACK_RATE, the speed the
  // 3D zoom then carries on with (Hermite: start slope 0, end slope k)
  let zb = 0;
  if (back) {
    const x = clamp01((P - BACK_0) / (BACK_1 - BACK_0));
    const k = Math.min(3, BACK_RATE * (BACK_1 - BACK_0) / Math.max(0.05, Math.log(s3 / sFit)));
    zb = (3 * x * x - 2 * x * x * x) + k * (x * x * x - x * x);
  }
  const z = zin * (1 - zb);
  const s = Math.exp(Math.log(s3) + (Math.log(sFit) - Math.log(s3)) * z);
  const ax = cx + (((x0 + x1) / 2 - MAP_W * sFit / 2 + MAP_AX * MAP_W * sFit) - cx) * z;
  const ay = cy + (((y0 + y1) / 2 - MAP_H * sFit / 2 + MAP_AY * MAP_H * sFit) - cy) * z;
  mapPlane.style.transform = `translate(${ax.toFixed(1)}px, ${ay.toFixed(1)}px)` + (rot ? ` rotate(${rot.toFixed(4)}rad)` : '')
    + ` scale(${s.toFixed(5)}) translate(${(-MAP_AX * MAP_W).toFixed(1)}px, ${(-MAP_AY * MAP_H).toFixed(1)}px)`;
  // the full mapping is there from the start; only the landmark collage below it comes in on scroll
  // (map + grid + rings + axis + insets are pre-merged into one image, so only two layers are composited)
  const cOp = ramp(P, 0.21, 0.25).toFixed(3);
  if (mapLayers.collage && +mapLayers.collage.style.opacity !== +cOp)mapLayers.collage.style.opacity = cOp;
}

// ---------- scroll + render loop ----------
let target = 0, current = 0, needsRender = true, baseFov = 28;
function readScroll() {
  const r = section.getBoundingClientRect();
  const total = section.offsetHeight - window.innerHeight;
  target = clamp01(-r.top / total);
}
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  camera.aspect = w / h;
  baseFov = w / h < 0.8 ? 42 : 28;
  camera.fov = baseFov;
  camera.updateProjectionMatrix();
  needsRender = true;
}
// the sun and its shadow camera are fixed, so the shadow map only needs redrawing when a caster moves, grows, is shown,
// hidden or added: a layer lifting or exploding, the city sinking, the roof growing, the truss being revealed, the
// street entourage coming and going, a model finishing loading. Camera moves alone reuse the last shadow map.
let shadowKey = '';
function shadowState() {
  let k = `${ROOF_GROW.value.toFixed(4)}|${ROOF_BASE.value.toFixed(3)}|${TRUSS_R.value.toFixed(2)}|${streetGroup.visible}|${streetGroup.children.length}|${model.children.length}`;
  for (const g of Object.values(groups)) k += `|${g.visible ? 1 : 0}${g.position.y.toFixed(3)},${g.scale.y.toFixed(4)},${g.children.length}`;
  return k;
}
function draw() {
  if (mapCover || dwCover) return; // the location map / a drawing fully covers the 3D view
  const sk = shadowState();
  if (sk !== shadowKey) { shadowKey = sk; renderer.shadowMap.needsUpdate = true; }
  if (composer) composer.render(); else renderer.render(scene, camera);
}
window.addEventListener('scroll', () => { readScroll(); needsRender = true; }, { passive: true });
window.addEventListener('resize', resize);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// ---------- normal scrolling + a "next scene" arrow on the right that glides to the next preset scene ----------
// stops: opening axon · full location map · aerial · roof + truss lifted · the roof-and-truss caption after the
// generation logic · full explode · close-up · masterplan
// (base-timeline moments, mapped through the inserted chapters, plus every chapter's own steps)
const STOPS = [...[0, 0.275, 0.42, 0.54, 0.555, 0.69, 0.84, 0.975].map(u => toP(u)),
  ...CHAPTERS.flatMap(c => c.stops.map(t => toP(c.at, c.id, t))), 1].sort((a, b) => a - b);
const STOP_MAP = toP(0.275);
let tween = null;
const scrollForP = p => section.offsetTop + p * (section.offsetHeight - window.innerHeight);
// quadratic in-out: every scene's own motion already eases in and out, so a cubic glide on top of it left the first
// and last second of each glide nearly still
const easeIO = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const nextStop = () => STOPS.find(s => s > target + 0.004);
function glideTo(pn, dur) {
  // slow, deliberate glide: ~4.5-11 s per scene
  tween = { y0: window.scrollY, y1: scrollForP(pn), t0: performance.now(), dur: reduced ? 0 : dur ?? Math.min(11000, 4500 + 17500 * Math.abs(pn - target)) };
}
const nextBtn = document.getElementById('meiyuanNext'), prevBtn = document.getElementById('meiyuanPrev');
// wide screens: no stop on the map alone, the arrow goes straight to the map with the six district themes beside it
const activeStops = () => mapWide ? STOPS.filter(s => s !== STOP_MAP) : STOPS;
function step(dir) {
  // during a glide another click skips on to the scene after (or before) it
  const from = tween ? tween.p1 : target;
  const stops = activeStops();
  const n = dir > 0 ? stops.find(s => s > from + 0.004) : [...stops].reverse().find(s => s < from - 0.004);
  if (n === undefined) {
    tween = null;
    window.scrollTo({ top: dir > 0 ? section.offsetTop + section.offsetHeight : section.offsetTop - window.innerHeight, behavior: reduced ? 'auto' : 'smooth' });
    return;
  }
  glideTo(n); tween.p1 = n;
}
if (nextBtn) nextBtn.addEventListener('click', () => step(1));
if (prevBtn) prevBtn.addEventListener('click', () => step(-1));
// any manual scroll input takes over from a running glide
let lastInput = 0, touching = false, scrollDir = 0, lastTarget = target;
const cancelGlide = () => { tween = null; lastInput = performance.now(); };
window.addEventListener('wheel', cancelGlide, { passive: true });
window.addEventListener('touchstart', () => { touching = true; cancelGlide(); }, { passive: true });
window.addEventListener('touchend', () => { touching = false; lastInput = performance.now(); }, { passive: true });
window.addEventListener('touchcancel', () => { touching = false; }, { passive: true });
// dragging the scrollbar: no snapping while the mouse button is held
window.addEventListener('mousedown', e => { if (e.target === document.documentElement) touching = true; });
window.addEventListener('mouseup', () => { if (touching) { touching = false; lastInput = performance.now(); } });
window.addEventListener('keydown', e => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End'].includes(e.key)) cancelGlide(); });
window.addEventListener('scroll', () => {
  if (tween) return; // the glide's own scrolling
  lastInput = performance.now();
  if (Math.abs(target - lastTarget) > 1e-5) scrollDir = Math.sign(target - lastTarget);
  lastTarget = target;
}, { passive: true });
// scroll snap: once manual scrolling has been still for a moment inside the pinned story, glide on to a scene, so it
// never rests between two. Past ~12 % of the way to the next scene (in the direction scrolled) it carries on to it,
// otherwise it settles back on the scene it came from.
const SNAP_IDLE = 220;
function snap() {
  if (tween || touching || performance.now() - lastInput < SNAP_IDLE) return;
  const r = section.getBoundingClientRect();
  if (r.top > 1 || r.bottom < window.innerHeight - 1 || target <= 0 || target >= 1) return;
  const stops = activeStops();
  if (stops.some(s => Math.abs(s - target) < 0.0015)) return; // already on a scene
  const b = stops.find(s => s > target), a = [...stops].reverse().find(s => s < target);
  if (a === undefined || b === undefined) return;
  const f = (target - a) / (b - a);
  const n = scrollDir < 0 ? (f < 0.88 ? a : b) : (f > 0.12 ? b : a);
  glideTo(n, Math.min(4000, 700 + 45000 * Math.abs(n - target))); tween.p1 = n;
  lastTarget = n;
}
function updateNextBtn() {
  if (!nextBtn) return;
  const r = section.getBoundingClientRect();
  const pinnedNow = r.top <= 1 && r.bottom >= window.innerHeight - 1;
  nextBtn.classList.toggle('show', pinnedNow && target < 0.99);
  if (prevBtn) prevBtn.classList.toggle('show', pinnedNow && target > 0.01);
}

function frame() {
  if (tween) {
    const now = performance.now();
    const k = tween.dur ? clamp01((now - tween.t0) / tween.dur) : 1;
    window.scrollTo({ top: tween.y0 + (tween.y1 - tween.y0) * easeIO(k), behavior: 'instant' });
    readScroll();
    current = target; needsRender = true; // the glide is already eased: follow it exactly
    if (k >= 1) tween = null;
  } else snap();
  updateNextBtn();
  // running dashes / chevrons in the axis and circulation diagrams
  if (chapterNow.ch === 'flow' || chapterNow.ch === 'roofgen') { TIME.value = performance.now() / 1000; needsRender = true; }
  const d = target - current;
  if (Math.abs(d) > 0.00005 || needsRender) {
    current = reduced ? target : current + d * 0.1;
    applyState(current);
    draw();
    needsRender = false;
  }
  requestAnimationFrame(frame);
}
readScroll(); current = target; resize(); frame();
// debug hook: jump straight to a progress value without smoothing
window.__meiyuan = { jump(p) { current = target = p; applyState(p); draw(); }, KEYS, camera, streetGroup, groups, roofKitStats, toP, timeline, CHAPTERS, STOPS };
