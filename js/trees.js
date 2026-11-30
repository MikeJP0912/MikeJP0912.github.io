// Tall slender trees, grown with EZ-Tree (js/vendor/ez-tree.js, MIT): a straight leader with short upswept branches,
// a narrow airy crown that keeps the buildings in view. Bark and leaf textures in assets/textures/tree (the leaf sprig
// is EZ-Tree's, recoloured to the spring green of the renderings; the mottled bark is generated).
import * as THREE from 'three';
import { generateTree } from './vendor/ez-tree.js?v=2';

const BASE = { // EZ-Tree options shared by every tree; units are EZ-Tree's, scaled to metres afterwards
  // kept as light as reads well from the aerial views (the trees are never seen up close): a trunk and one ring of
  // bark-covered branches, a second level that only places the leaves, and few, large leaf cards
  type: 'deciduous',
  branch: {
    levels: 2,
    barkLevels: 1, // the level-2 branches only carry the leaves: no bark for them
    angle: { 1: 26, 2: 34 },
    children: { 0: 9, 1: 4 },
    force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.02 },
    gnarliness: { 0: 0.01, 1: 0.08, 2: 0.12 },
    length: { 0: 30, 1: 7.5, 2: 4.5 },
    radius: { 0: 0.8, 1: 0.5, 2: 0.6 },
    sections: { 0: 6, 1: 3, 2: 2 },
    segments: { 0: 5, 1: 3, 2: 3 },
    start: { 1: 0.35, 2: 0.2 },
    taper: { 0: 0.85, 1: 0.7, 2: 0.7 },
    twist: { 0: 0, 1: 0, 2: 0 },
  },
  leaves: { billboard: 'single', angle: 35, count: 4, start: 0.15, size: 4.6, sizeVariance: 0.3 },
};
// per kind: overall height (m) and option overrides
export const TREE_KINDS = {
  broad: { height: 14, seeds: [3, 17, 29], o: {} },     // the ring and the street trees
  pit: { height: 12, seeds: [41, 53, 67], o: {} },      // the rows between the buildings
  scholar: { height: 9, seeds: [71, 83, 97], o: {} },   // the grove: younger trees
};
export const TREE_OPACITY = 0.7; // the trees are drawn 70% opaque, so the buildings show through the crowns
const merge = (a, b) => {
  const r = structuredClone(a);
  for (const [k, v] of Object.entries(b || {})) r[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(r[k] || {}, v) : v;
  return r;
};
// one variant: { branches, leaves } in metres, base at the origin. The leaf cards get the crown's round normals (so the
// light falls on the crown as a whole, not on each card) and a vertex colour that darkens them inside / under the crown.
function variant(kind, seed) {
  const K = TREE_KINDS[kind];
  const { branches, leaves } = generateTree({ ...merge(BASE, K.o), seed });
  const box = new THREE.Box3().setFromBufferAttribute(leaves.attributes.position).union(new THREE.Box3().setFromBufferAttribute(branches.attributes.position));
  const s = K.height / box.max.y;
  branches.scale(s, s, s); leaves.scale(s, s, s);
  const lb = new THREE.Box3().setFromBufferAttribute(leaves.attributes.position), c = lb.getCenter(new THREE.Vector3()), h = lb.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const p = leaves.attributes.position, n = leaves.attributes.normal, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set((p.getX(i) - c.x) / h.x, (p.getY(i) - c.y) / h.y, (p.getZ(i) - c.z) / h.z);
    const d = v.length(), up = (v.y + 1) / 2;
    v.y += 0.35; v.normalize(); n.setXYZ(i, v.x, v.y, v.z);
    const ao = (0.6 + 0.4 * THREE.MathUtils.smoothstep(d, 0.25, 0.95)) * (0.82 + 0.18 * up);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  leaves.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return { branches, leaves };
}
export const trees = {
  variants: kind => TREE_KINDS[kind].seeds.map(seed => variant(kind, seed)),
  materials(loader) {
    const tex = (f, srgb) => { const t = loader.load('assets/textures/tree/' + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
    const barkMap = tex('tree_bark.webp', true), barkN = tex('tree_bark_n.webp', false);
    const bark = new THREE.MeshStandardMaterial({ map: barkMap, normalMap: barkN, roughness: 0.9, transparent: true, opacity: TREE_OPACITY });
    const leafMap = tex('tree_leaves.webp', true); leafMap.wrapS = leafMap.wrapT = THREE.ClampToEdgeWrapping;
    const leaves = new THREE.MeshStandardMaterial({ map: leafMap, color: 0xf6faee, vertexColors: true, alphaTest: 0.5 * TREE_OPACITY, side: THREE.DoubleSide, roughness: 0.8,
      transparent: true, opacity: TREE_OPACITY });
    leaves.onBeforeCompile = sh => {
      // both faces keep the crown normal (no flip on the back face), and the alpha is lifted with the mip level so
      // distant leaves don't thin out under the alpha test; a leaf that passes is drawn at the plain tree opacity
      // (crisp edges, and the depth write keeps a crown one layer deep instead of stacking its cards)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
        .replace('#include <alphatest_fragment>', `{ vec2 dx = dFdx(vMapUv) * 512.0, dy = dFdy(vMapUv) * 512.0;
          diffuseColor.a *= 1.0 + 0.25 * max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))); }
          #include <alphatest_fragment>
          diffuseColor.a = opacity;`);
    };
    leaves.customProgramCacheKey = () => 'tree-leaves';
    return { bark, leaves };
  },
};
