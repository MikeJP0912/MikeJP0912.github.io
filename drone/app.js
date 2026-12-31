// Interactive drone station. Geometry from Rhino (data.js), part notes from scripts/station_spec.py. Meters, z up.
(async () => {                                     // classic script with dynamic import, so double-clicking index.html works
const THREE = await import("three"), { OrbitControls } = await import("three/addons/controls/OrbitControls.js");

const S = window.STATION, SP = S.spec, C = SP.comp, F = SP.facts, M = S.meta, $ = i => document.getElementById(i);
const { B, D, DZ, SH } = M, FT = .3048, V3 = (x, y, z) => new THREE.Vector3(x, y, z), rad = d => d * Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = k => { k = clamp(k); return k * k * (3 - 2 * k); }, seg = (k, a, b) => clamp((k - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color("#f5f5f2");
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -3000, 4000); camera.up.set(0, 0, 1);
const ctl = new OrbitControls(camera, renderer.domElement); ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.maxPolarAngle = rad(89); ctl.zoomToCursor = true; ctl.minZoom = .0006; ctl.maxZoom = 40;
scene.add(new THREE.HemisphereLight("#ffffff", "#cfc8bb", 2.1));
const sun = new THREE.DirectionalLight("#fff4e4", 2.0); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 260 }); scene.add(sun, sun.target);
const aimSun = (x, y) => { sun.target.position.set(x, y, 0); sun.position.set(x - 45, y - 60, 95); };
aimSun(19, 9);

/* ---------- geometry ---------- */
const TINT = { asphalt: "#d6d5cf", line: "#ffffff", green: "#a9bb86", leaf: "#9fb57c", pave: "#e6dfd0", soil: "#a08c74", rubber: "#54575a", grate: "#b4b9bb", steel: "#6a7075", white: "#fbfaf7" };
const raw = b => { const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };
function geo(p) {
  const q = new Uint16Array(raw(p.v)), v = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) v[i] = p.o[i % 3] + q[i] * p.s[i % 3];
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(v, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(raw(p.n)), 3, true));
  g.setIndex(new THREE.BufferAttribute(p.w ? new Uint32Array(raw(p.i)) : new Uint16Array(raw(p.i)), 1)); return g;
}
const mats = {};
function mat(c, m) {
  const k = c + "/" + m; if (mats[k]) return mats[k];
  const [h, t] = S.mat[m], glow = m === "screenon";
  const x = new THREE.MeshLambertMaterial({ color: TINT[m] || h, transparent: t > 0, opacity: t ? .34 : 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, depthWrite: t === 0 });
  if (glow) x.emissive.set("#1b6f80");
  x.userData = { c, t, base: x.opacity, em: x.emissive.getHex() }; return mats[k] = x;
}
const edges = {}, emat = (c) => edges[c] || (edges[c] = new THREE.LineBasicMaterial({ color: "#33332f", transparent: true, opacity: .38 }));
const NOEDGE = new Set(["leaf", "soil", "line"]), NOEDGE_DEF = new Set(["shrub", "tree", "ext", "smoke", "bollard", "person0", "person1", "person2"]);

// layers: key -> lift in the exploded view (m)
const RISE = { ground: 0, room: 0, shell: 6, pv: 9, frame: 11, deck: 17, gear: 22, screen: 27, sky: 27 };
function layerOf(c, u) {
  const g = C[c].group;
  if (g === "screen" || g === "frame" || g === "pv" && c === "pv" || g === "shell") return g;
  if (g === "drone") return u ? "gear" : "room";
  if (g === "deck") return c === "deck" || c === "tray" ? "deck" : "gear";
  if (g === "watch") return u ? "sky" : "shell";
  if (u && (g === "safe" || g === "life" || g === "power")) return "gear";
  if (c === "stair" || c === "lift") return "room";
  return g === "site" || g === "base" ? "ground" : "room";
}
const LG = {}; for (const k in RISE) { LG[k] = new THREE.Group(); scene.add(LG[k]); }
const dest = new THREE.Group(); scene.add(dest);
const home = (c, u) => C[c].group === "dest" ? dest : LG[layerOf(c, u)];
const pickable = [];
function reg(o, c) { o.userData.c = c; o.castShadow = o.receiveShadow = true; pickable.push(o); return o; }
for (const p of S.parts) {
  const g = geo(p), o = reg(new THREE.Mesh(g, mat(p.c, p.m)), p.c); if (p.c === "site" || p.m === "glass") o.castShadow = false;
  const h = home(p.c, p.u); h.add(o);
  if (!NOEDGE.has(p.m)) h.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 32), emat(p.c)));
}
const defG = {}; for (const n in S.defs) defG[n] = S.defs[n].map(p => ({ m: p.m, g: geo(p) }));
const mtx = i => { const m = new THREE.Matrix4().makeTranslation(...i.p).multiply(new THREE.Matrix4().makeRotationZ(rad(i.r))); if (i.rx) m.multiply(new THREE.Matrix4().makeRotationX(rad(i.rx))); if (i.s !== 1) m.multiply(new THREE.Matrix4().makeScale(i.s, i.s, i.s)); return m; };
const wait = S.inst.filter(i => i.tag === "Waiting parcel"), waitL = wait.find(i => i.p[1] < 9), waitS = wait.find(i => i.p[1] > 9);          // dock boxes are animated
const bucket = new Map();
for (const i of S.inst) { if (wait.includes(i)) continue; const u = i.p[2] > 4.2 ? 1 : 0, k = [i.d, i.c, u].join(); (bucket.get(k) || bucket.set(k, []).get(k)).push(i); }
for (const [k, list] of bucket) {
  const [d, c, u] = k.split(","), h = home(c, +u), ms = list.map(mtx);
  for (const { m, g } of defG[d]) {
    const im = reg(new THREE.InstancedMesh(g, mat(c, m), list.length), c); ms.forEach((x, i) => im.setMatrixAt(i, x)); im.computeBoundingSphere(); h.add(im);
    if (NOEDGE.has(m) || NOEDGE_DEF.has(d)) continue;
    const e = new THREE.EdgesGeometry(g, 32).attributes.position, out = new Float32Array(e.count * 3 * list.length), v = new THREE.Vector3(); let o = 0;
    for (const x of ms) for (let i = 0; i < e.count; i++) { v.fromBufferAttribute(e, i).applyMatrix4(x); out[o++] = v.x; out[o++] = v.y; out[o++] = v.z; }
    const eg = new THREE.BufferGeometry(); eg.setAttribute("position", new THREE.BufferAttribute(out, 3)); h.add(new THREE.LineSegments(eg, emat(c)));
  }
}
function single(d, c) { const g = new THREE.Group(); for (const p of defG[d]) { g.add(reg(new THREE.Mesh(p.g, mat(c, p.m)), c)); if (!NOEDGE_DEF.has(d)) g.add(new THREE.LineSegments(new THREE.EdgesGeometry(p.g, 32), emat(c))); } return g; }

/* ---------- animated objects ---------- */
const worker = single("person1", "people"), cart = single("cart", "cart"); scene.add(worker, cart);
const discMat = new THREE.MeshBasicMaterial({ color: "#3d4043", transparent: true, opacity: .22, side: THREE.DoubleSide, depthWrite: false });
const grid = (xs, ys, zs) => xs.flatMap(x => ys.flatMap(y => zs.map(z => [x, y, z])));
// model, parked pad, pad height, box, rotor discs [radius, positions], hook height above the drone origin, box drop below it, box height, pickup and delivery hover height, winch dock or autoloader
const FLEET = {
  S: { def: "droneS", box: "parcelS", pad: 10, z: .173, rot: [.135, grid([.76, .43, -.21, -.54, -.84], [.42, -.42], [.29])], nose: [.115, .30, .22, .255], winch: .055, off: .105, bh: .16, dock: M.loaders[1], rest: waitS.p, tilt: 0, fol: 58, end: 7, col: "#2f6fb3" },
  M: { def: "droneM", box: "parcelM", pad: 7, z: .176, rot: [.3175, grid([.405, -.405], [.35, -.35], [.45])], winch: .17, off: .10, bh: .26, dock: M.loaders[0], rest: waitL.p, tilt: 9, fol: 60, end: 7, col: "#3f8f4c" },
  L: { def: "drone", box: "parcel", pad: 2, z: .118, rot: [.6875, grid([.7125, -.7125], [.855, -.855], [.836, .605])], winch: .33, off: .08, bh: .385, dock: M.loaders[0], rest: waitL.p, tilt: 9, fol: 64, end: 13, col: "#d9581a" },
};
for (const k in FLEET) {
  const f = FLEET[k], q = F.cls[k], st = M.stations.find(s => s[0] === f.pad); f.q = q; f.PAD = V3(st[2], st[3], DZ + f.z); f.NOSE = st[1] < 2 ? -90 : 90; f.UP = V3(st[2], st[3], 15);
  f.HOOK = V3(f.dock[0], f.rest[1], k === "S" ? 7 : k === "M" ? 10 : 12); f.REST = V3(...f.rest); f.CZ = q.cruise_ft * FT; f.DH = q.hover_m;
  f.hero = single(f.def, f.def); f.hero.rotation.order = "ZYX"; f.parcel = single(f.box, "bench"); LG.gear.add(f.hero); scene.add(f.parcel); f.discs = [];
  for (const [x, y, z] of f.rot[1]) { const o = new THREE.Mesh(new THREE.CircleGeometry(f.rot[0], 40), discMat); o.position.set(x, y, z); f.hero.add(o); f.discs.push(o); }
  if (f.nose) for (const s of [1, -1]) { const o = new THREE.Mesh(new THREE.CircleGeometry(f.nose[0], 32), discMat); o.position.set(f.nose[1], s * f.nose[2], f.nose[3]); o.rotation.y = Math.PI / 2; f.hero.add(o); f.discs.push(o); }
}
let K = "S", fl = FLEET.S, { hero, parcel, discs, PAD, NOSE, UP, HOOK, REST, CZ, DH } = fl, BOX = fl.bh, WINCH = fl.winch;
function setClass(k) { K = k; fl = FLEET[k]; ({ hero, parcel, discs, PAD, NOSE, UP, HOOK, REST, CZ, DH } = fl); BOX = fl.bh; WINCH = fl.winch; flat = Math.atan2(YARD.y - HOOK.y, YARD.x - HOOK.x) * 180 / Math.PI; trail.material.color.set(fl.col); drop.material.color.set(fl.col); for (const b of $("fleet").children) b.setAttribute("aria-pressed", b.dataset.k === k); }
function park(f) { LG.gear.add(f.hero); f.hero.position.copy(f.PAD); f.hero.rotation.set(0, 0, rad(f.NOSE)); for (const d of f.discs) d.visible = false; f.parcel.position.copy(f.REST); f.parcel.rotation.z = rad(90); f.parcel.visible = false; }
const lineObj = (c, n, o = 1) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o })); l.frustumCulled = false; scene.add(l); return l; };
const setLine = (l, pts) => { const a = l.geometry.attributes.position; pts.forEach((p, i) => a.setXYZ(i, p.x, p.y, p.z)); a.needsUpdate = true; l.geometry.setDrawRange(0, pts.length); };
const tether = lineObj("#191919", 2), drop = lineObj("#d9581a", 2, .7), trail = lineObj("#d9581a", 400);
const L0 = M.loaders[0], L1 = M.loaders[1], YARD = V3(151.6, 49.8, .02);
{ const g = new THREE.BufferGeometry().setFromPoints([V3(HOOK.x, HOOK.y, .03), V3(mix(HOOK.x, YARD.x, .68), mix(HOOK.y, YARD.y, .68), .03)]); const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color: "#8d8c86", dashSize: 2, gapSize: 1.6 })); l.computeLineDistances(); dest.add(l); }

// power flow particles
const FL = M.lines, tr = [], ry = FL.riser.at(-1);
for (const y of [7.03, D - 7.03]) for (const x of [1.2, 23.5]) tr.push([[ry[0], ry[1], DZ + .1], [ry[0], D - 7.03, DZ + .1], ...(y < 9 ? [[ry[0], 7.03, DZ + .1]] : []), [x, y, DZ + .1]]);
for (const [, g, x, sy] of M.stations) { const y = g < 2 ? 7.03 : D - 7.03, d = g < 2 ? -1 : 1; tr.push([[x, y, DZ + .1], [x, y + d * .5, DZ + .3], [x, sy - d * .7, DZ + .3]]); }
const flows = [["grid", FL.grid, "#e06a1c"], ["grid", FL.feed, "#e06a1c"], ["pv", FL.pv, "#2f6fb3"], ["ess", FL.ess, "#3f8f4c"], ["out", FL.riser, "#e06a1c"], ...tr.map(t => ["out", t, "#e06a1c"])].map(([k, pts, col]) => {
  const p = pts.map(a => V3(...a)), len = [0]; for (let i = 1; i < p.length; i++) len.push(len[i - 1] + p[i].distanceTo(p[i - 1]));
  const n = Math.max(2, Math.round(len.at(-1) / .9)), im = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 10, 8), new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true }), n);
  im.renderOrder = 9; im.frustumCulled = false; scene.add(im); return { k, p, len, n, im };
});
const at = (f, s) => { let i = 1; while (i < f.len.length - 1 && f.len[i] < s) i++; return f.p[i - 1].clone().lerp(f.p[i], clamp((s - f.len[i - 1]) / (f.len[i] - f.len[i - 1] || 1))); };
const tm = new THREE.Matrix4();
function flow(on, t) { for (const f of flows) { f.im.visible = on; if (!on) continue; const L = f.len.at(-1); for (let i = 0; i < f.n; i++) { const p = at(f, ((i / f.n + t * 2.2 / L) % 1) * L); f.im.setMatrixAt(i, tm.makeTranslation(p.x, p.y, p.z)); } f.im.instanceMatrix.needsUpdate = true; } }

// charging ring
const glow = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.14, 56), new THREE.MeshBasicMaterial({ color: "#2f8fd6", transparent: true, depthWrite: false, side: THREE.DoubleSide })); scene.add(glow);

// camera cones
const cones = new THREE.Group(); scene.add(cones); {
  const L = 8, g = new THREE.ConeGeometry(3.4, L, 28, 1, true); g.translate(0, -L / 2, 0);          // apex at the origin, towards -y
  const m = new THREE.MeshBasicMaterial({ color: "#1f6fc4", transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false });
  for (const i of S.inst.filter(i => i.d === "cam")) { const o = new THREE.Mesh(g, m), h = new THREE.Group(); o.rotation.x = rad(i.p[2] > 4 ? 30 : 32); o.position.set(0, -.16, -.1); h.position.set(...i.p); h.rotation.z = rad(i.r); h.add(o); cones.add(h); }
}
// program zone volumes
const ZC = { hall: "#d9581a", sort: "#c79a2b", tech: "#5b7f95", ev: "#3a5f9a", load: "#c2566a", deck: "#4c8a5d" }, zoneG = new THREE.Group(); scene.add(zoneG);
for (const [k, , x0, x1, y0, y1, z0, z1] of SP.zones) { const g = new THREE.BoxGeometry(x1 - x0 - .15, y1 - y0 - .1, z1 - z0); const o = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: ZC[k], transparent: true, opacity: .5, depthWrite: false })); o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: ZC[k] })); e.position.copy(o.position); zoneG.add(o, e); }
// setback rings
const RINGS = [[65, "federal minimum for Wing-class drones"], [120, "in Class B, C or D surface areas"], [500, "tested in the siting model"], [1000, "Cobb County notice area"], [2000, "subdivision count in the Cobb case"]], ringG = new THREE.Group(); scene.add(ringG);
RINGS.forEach(([ft], i) => { const r = ft * FT, p = []; for (const [cx, cy, a0] of [[5 * B, D, 0], [0, D, 90], [0, 0, 180], [5 * B, 0, 270]]) for (let a = 0; a <= 90; a += 6) p.push(V3(cx + r * Math.cos(rad(a0 + a)), cy + r * Math.sin(rad(a0 + a)), .05)); p.push(p[0]); ringG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color: i < 2 ? "#1f6fc4" : "#d9581a" }))); });

/* ---------- display ---------- */
let focus = null, picked = null, dirty = 3;                      // shadows update only when the view content changes
renderer.shadowMap.autoUpdate = false;
function paint() { dirty = 3;
  for (const k in mats) { const m = mats[k], u = m.userData, dim = focus && !focus.has(u.c); m.opacity = dim ? .07 : u.base; m.transparent = dim || u.t > 0; m.depthWrite = !dim && !u.t; m.emissive.setHex(picked === u.c ? 0xb8410a : u.em); m.emissiveIntensity = picked === u.c ? .55 : 1; m.needsUpdate = true; }
  for (const c in edges) edges[c].opacity = focus && !focus.has(c) ? .07 : .38;
  for (const o of pickable) o.castShadow = !(focus && !focus.has(o.userData.c)) && o.userData.c !== "site" && !o.material.userData.t;
}
const groupSet = (gs, extra = []) => new Set([...Object.keys(C).filter(c => gs.includes(C[c].group)), ...extra, "site"]);
const hide = (...ks) => { for (const k in LG) LG[k].visible = !ks.includes(k); };
const explode = f => { dirty = 3; for (const k in LG) LG[k].position.z = RISE[k] * f; };
const plane = new THREE.Plane(V3(0, 1, 0), 0), cut = y => { renderer.clippingPlanes = y == null ? [] : (plane.constant = -y, [plane]); };

/* ---------- labels ---------- */
let labs = [];
function labels(list) { $("labels").replaceChildren(); labs = list.map(([p, t, k]) => { const e = document.createElement("div"); e.className = "lb" + (k ? " k" : ""); e.textContent = t; $("labels").append(e); return { p: p.isVector3 ? p : V3(...p), e }; }); }
const pv = new THREE.Vector3();
function placeLabels() { for (const l of labs) { pv.copy(l.p).project(camera); const x = (pv.x + 1) / 2 * innerWidth, y = (1 - pv.y) / 2 * innerHeight; l.e.style.transform = `translate(${x}px,${y}px) translate(-50%,-130%)`; } }

/* ---------- camera ---------- */
const cam = { t: V3(17, 9, 2), az: -128, el: 34, h: 38 }; let tw = null, free = false;
const small = () => innerWidth < 861;
function applyCam() {
  const e = rad(cam.el), a = rad(cam.az), d = 300; ctl.target.copy(cam.t); camera.position.set(cam.t.x + d * Math.cos(e) * Math.cos(a), cam.t.y + d * Math.cos(e) * Math.sin(a), cam.t.z + d * Math.sin(e)); camera.zoom = 1 / cam.h * (small() ? .62 : 1); camera.updateProjectionMatrix();
}
function go(t, az, el, h, ms = 1100) { const from = readCam(); while (az - from.az > 180) from.az += 360; while (az - from.az < -180) from.az -= 360; tw = { from, to: { t: V3(...t), az, el, h }, t0: performance.now(), ms }; free = false; if (!ms) { Object.assign(cam, tw.to); tw = null; applyCam(); } }
function readCam() { const v = camera.position.clone().sub(ctl.target), d = v.length(); return { t: ctl.target.clone(), az: Math.atan2(v.y, v.x) * 180 / Math.PI, el: Math.asin(v.z / d) * 180 / Math.PI, h: 1 / camera.zoom * (small() ? .62 : 1) }; }
ctl.addEventListener("start", () => { tw = null; free = true; });
function size() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h); const a = w / h; camera.left = -a / 2; camera.right = a / 2; camera.top = .5; camera.bottom = -.5;
  if (small()) camera.setViewOffset(w, h, 0, h * .06, w, h); else camera.setViewOffset(w, h, -(tab === "part" && $("info").hidden ? 166 : 0), tab === "flow" ? 24 : 0, w, h); camera.updateProjectionMatrix();
}

/* ---------- info card ---------- */
const tag = b => `<span class="tag t${b}">${b}</span>`;
const srcRow = c => { const s = SP.sources[c.src]; return s[0] ? `<dt>Source</dt><dd>${s[1] ? `<a href="${s[1]}" target="_blank" rel="noopener">${s[0]}</a>` : s[0]}</dd>` : ""; };
function card(h) { $("info").innerHTML = h; $("info").hidden = !h; size(); }
function showComp(k) {
  picked = k; paint(); if (!k) return card("");
  const c = C[k], why = { Data: "Published source", Code: "Common code value", Design: "Design assumption" }[c.basis];
  card(`<button class="x" aria-label="Close">×</button><h3>${c.name}</h3><p>${c.note}</p><dl><dt>Size</dt><dd>${c.size}</dd><dt>Basis</dt><dd>${why}${tag(c.basis)}</dd>${srcRow(c)}</dl>`);
  $("info").querySelector(".x").onclick = () => showComp(null);
}

/* ---------- parts tab ---------- */
const HOME = [[18, 9, 2], -128, 34, 40]; let view = "all", sysk = "";
const VIEWS = {
  all: ["Whole station", () => go(...HOME)],
  boom: ["Exploded", () => { go([17, 9, 14], -128, 24, 62); slider("Separation", v => { explode(v / 100); return v + "%"; }, 100); }],
  cut: ["Section", () => { go([20, 9, 3.6], -96, 9, 24); slider("Cut position (south to north)", v => { const y = .3 + v / 100 * (D - .6); cut(y); return y.toFixed(1) + " m"; }, 26); }],
  open: ["Ground floor", () => { hide("frame", "deck", "gear", "screen", "sky", "pv"); go([20, 9, 0], -112, 50, 31); }],
  zone: ["Program zones", () => { zoneG.visible = true; focus = new Set(["site"]); go([19, 9, 2], -124, 36, 38); labels(SP.zones.map(z => [[(z[2] + z[3]) / 2, (z[4] + z[5]) / 2, z[7]], z[1], 1])); }],
  ring: ["Setbacks", () => { ringG.visible = true; go([20, 9, 0], -110, 48, 1000); labels(RINGS.map(([ft, t], i) => [i ? [5 * B / 2, D + ft * FT, 0] : [5 * B / 2, -ft * FT - 45, 0], `${ft.toLocaleString()} ft: ${t}`])); }],
};
const SYS = { "": ["All"], power: ["Power", () => groupSet(["power", "pv"], ["station", "tray"])], watch: ["Monitoring", () => groupSet(["watch"], ["control"])], safe: ["Safety", () => groupSet(["safe"], ["bollard", "stair", "screen"])], goods: ["Logistics", () => groupSet(["sort", "hall", "load"], ["lift", "drone", "droneM", "droneS"])], frame: ["Structure", () => groupSet(["frame", "base"], ["deck"])] };
let slf = null;
function slider(n, f, v) { $("slw").hidden = false; $("sln").textContent = n; $("sl").value = v; slf = f; $("slv").textContent = f(v); }
$("sl").oninput = e => $("slv").textContent = slf(+e.target.value);
function clear() { explode(0); cut(null); hide(); labels([]); zoneG.visible = ringG.visible = cones.visible = dest.visible = glow.visible = tether.visible = drop.visible = trail.visible = worker.visible = cart.visible = false; $("slw").hidden = true; focus = null; picked = null; flow(false); aimSun(19, 9); for (const k in FLEET) park(FLEET[k]); FLEET.S.parcel.visible = FLEET.L.parcel.visible = true; glow.position.set(PAD.x, PAD.y, DZ + .19); }
function partView() {
  clear(); VIEWS[view][1]();
  if (sysk) { focus = SYS[sysk][1](); if (sysk === "watch") cones.visible = true; if (sysk === "power" || sysk === "safe" || sysk === "watch") { const seen = new Set(), L = []; const names = { power: { xfmr: [39.75, 15.7, 1.9], switch: [18.2, 17.6, 2.4], battery: [23.6, 14.2, .4], pv: [29, 6, 5] , station: [7.8, 14.9, 5.4] }, safe: { emerg: [22.4, 9.1, 5], rail: [5, 7.2, 6.2], fence: [41, 0, 2.6], fire: [-5.2, -2.2, 1], estop: [15, 10, 6.1] }, watch: { mast: [11.7, 13.1, 13.8], wind: [24.4, 11.7, 8.6], camera: [.15, .15, 8], control: [18.4, 12.2, 1.5] } }[sysk]; for (const k in names) L.push([names[k], C[k].name]); if (view !== "boom" && view !== "ring" && view !== "zone") labels(L); } }
  for (const b of $("views").children) b.setAttribute("aria-pressed", b.dataset.k === view); for (const b of $("sys").children) b.setAttribute("aria-pressed", b.dataset.k === sysk);
  card(""); paint();
}
const mk = (box, o, fn) => { for (const k in o) { const b = document.createElement("button"); b.textContent = o[k][0]; b.dataset.k = k; b.onclick = () => fn(k); $(box).append(b); } };
mk("views", VIEWS, k => { view = k; if (k === "zone" || k === "ring") sysk = ""; partView(); }); mk("sys", SYS, k => { sysk = k; if (view === "zone" || view === "ring") view = "all"; partView(); });

/* ---------- capacity ---------- */
const A = { hours: 14, peak: 1.8, eff: .85, tl: 1.5, kwp: 28, sunh: 4, pr: .8 }, KG = 2.2046, KEYS = ["S", "M", "L"];
// Large: published range and hover time, interpolated by payload. Medium: published range and hover time, scaled by total weight to the power 1.5. Small: assumed values.
const ENERGY = {
  L: (q, w) => [mix(q.batt / q.km_empty, q.batt / q.km_full, w / q.full_kg), 60 * mix(q.batt / q.hov_empty, q.batt / q.hov_full, w / q.full_kg)],
  M: (q, w) => { const f = ((q.empty_kg + w) / q.ref_kg) ** 1.5; return [q.batt / q.km * f, 60 * q.batt / q.hover_min * f]; },
  S: q => [q.wh_km, q.hover_w],
};
function trip(k, d = +$("rD").value) {
  const q = F.cls[k], N = +$("r" + k).value, lb = q.max_lb * $("rW").value / 100, P = q.chg_kw * $("rP").value / 100, km = d * 1.609344, [e1, h1] = ENERGY[k](q, lb / KG), [e0, h0] = ENERGY[k](q, 0);
  const hov = h0 * (q.load_s / 3600 + A.tl / 60) + h1 * q.drop_s / 3600, wh = km * (e0 + e1) + hov, dmax = Math.min(q.max_mi || 99, ((1 - F.reserve) * q.batt - hov) / (e0 + e1) / 1.609344);
  const fly = 2 * km * 1000 / q.ms / 60, chg = wh / A.eff / (P * 1000) * 60, cyc = fly + (q.load_s + q.drop_s) / 60 + A.tl + chg, pk = N / A.hours * A.peak, far = d > dmax + 1e-9;
  return { q, N, d, lb, P, wh, use: wh / q.batt, dmax, far, fly, chg, cyc, pk, need: Math.ceil(pk * cyc / 60 - 1e-9), most: far ? 0 : Math.floor(q.pads * 60 / cyc / A.peak * A.hours), kwh: N * wh / A.eff / 1000, dock: pk * q.load_s / 3600 };
}
const ops = () => trip(K);
function calc() {
  const o = Object.fromEntries(KEYS.map(k => [k, trip(k)])), pl = n => n + (n === 1 ? " drone" : " drones"); for (const k of KEYS) $("v" + k).textContent = o[k].N; $("vD").textContent = $("rD").value + " mi"; $("vW").textContent = $("rW").value + "%"; $("vP").textContent = $("rP").value + "%";
  if (tab !== "calc") return;
  const bad = KEYS.filter(k => o[k].N > 0 && (o[k].far || o[k].need > o[k].q.pads)), run = KEYS.filter(k => !o[k].far), tot = run.reduce((a, k) => a + o[k].kwh, 0), most = run.reduce((a, k) => a + o[k].most, 0), pv = A.kwp * A.sunh * A.pr;
  const say = k => o[k].far ? `${o[k].q.name} drones can fly about ${o[k].dmax.toFixed(1)} mi each way with this load.` : `${o[k].q.name}: ${pl(o[k].need)} needed, ${o[k].q.pads} pads.`;
  card(`<h3>Can the station keep up?</h3><p><span class="big ${bad.length ? "no" : "ok"}">${bad.length ? "No" : "Yes"}</span><br>${bad.length ? bad.map(say).join(" ") : `All three sizes fit on the 20 pads. The most the station can handle with these settings is about ${most} orders per day.`}</p>
  <table><tr><th>Size</th><th>Drones / pads</th><th>Most per day</th><th>Farthest</th></tr>${KEYS.map(k => `<tr><td>${o[k].q.name}</td><td class="${o[k].N && (o[k].far || o[k].need > o[k].q.pads) ? "no" : ""}">${o[k].far ? "–" : o[k].need} / ${o[k].q.pads}</td><td>${o[k].far ? "–" : o[k].most}</td><td>${o[k].dmax.toFixed(1)} mi</td></tr>`).join("")}</table>
  <table><tr><th>Per trip</th><th>Load</th><th>Battery</th><th>Recharge</th><th>Cycle</th></tr>${KEYS.map(k => `<tr><td>${o[k].q.name}</td><td>${o[k].lb.toFixed(o[k].lb < 10 ? 1 : 0)} lb</td>${o[k].far ? "<td>–</td><td>–</td><td>–</td>" : `<td>${(o[k].use * 100).toFixed(0)}%</td><td>${o[k].chg.toFixed(0)} min</td><td>${o[k].cyc.toFixed(0)} min</td>`}</tr>`).join("")}</table>
  <dl><dt>Winch dock use at peak</dt><dd>${((o.M.dock + o.L.dock) * 100).toFixed(0)}%${tag("Calc")}</dd><dt>Autoloader use at peak</dt><dd>${(o.S.dock * 100).toFixed(0)}%${tag("Calc")}</dd><dt>Charging energy per day</dt><dd>${tot.toFixed(0)} kWh${tag("Calc")}</dd><dt>Solar share</dt><dd>${tot ? "about " + Math.min(100, pv / tot * 100).toFixed(0) + "%" : "–"}${tag("Design")}</dd></dl>
  <p class="hint">Large and medium drones use DJI's published range, hover time and battery size, adjusted for load. The small drone's battery, energy use and charging power are our assumptions, because Wing publishes none. Assumes one order per flight, 14 operating hours, a peak of 1.8 times the average, 85% charging efficiency and a 20% battery reserve. Wind is not included.</p>
  <p class="hint"><b>Weight limits:</b> the small (24 lb) and medium (35 lb) drones are under the 55 lb limit of FAA Part 107. The large drone (209 lb) is far above it, and above the 110 lb limit proposed for certificated package delivery in Part 108.</p>`);
}
for (const k of ["rS", "rM", "rL", "rD", "rW", "rP"]) $(k).oninput = calc;

/* ---------- process animation ---------- */
let flat = 0;
function setHero(p, h, spin, cruise = 0) { hero.position.copy(p); hero.rotation.z = rad(h); hero.rotation.y = rad(fl.tilt * cruise); for (const d of discs) d.visible = spin > 0; }
const turn = (a, b, k) => { let d = ((b - a + 540) % 360) - 180; return a + d * k; };
// carry routes: south to the winch dock, north to the autoloader
const route = a => { const p = a.map(a => V3(a[0], a[1], 0)), l = [0], g = []; for (let i = 1; i < p.length; i++) { l.push(l[i - 1] + p[i].distanceTo(p[i - 1])); g.push(Math.atan2(p[i].y - p[i - 1].y, p[i].x - p[i - 1].x) * 180 / Math.PI); } return { p, l, g }; };
const RT = { L: route([[15.5, 7.9], [15.5, 9.3], [34.7, 9.3], [L0[0], 8.2], [L0[0], 3.75]]), S: route([[15.5, 7.9], [15.5, 9.3], [34.7, 9.3], [L1[0], 10.4], [L1[0], 15.05]]) }; RT.M = RT.L;
const row = (a, b, t) => `<dt>${a}</dt><dd>${b}${t ? tag(t) : ""}</dd>`;
const hang = (p, len) => { parcel.visible = true; parcel.position.set(p.x, p.y, p.z - fl.off - len); parcel.rotation.z = hero.rotation.z; tether.visible = len > .1; if (tether.visible) setLine(tether, [V3(p.x, p.y, p.z + WINCH), V3(p.x, p.y, parcel.position.z + BOX)]); };
const pubL = { S: "Wing 8000-A", M: "DJI Matrice 400", L: "DJI FlyCart 30" };
const STEPS = [
  { n: "Power supply", s: 8, cam: () => [[23, 9, 2], -118, 42, 50], txt: () => "Grid power enters through the transformer and joins solar and battery power in the electrical room. A riser takes it up to the deck and out to 20 charging pads.", rows: () => row("Battery", "4 × 50 kWh", "Design") + row("Solar", "70 panels, about 28 kWp", "Design") + row("All 20 pads charging", "About 44 kW", "Calc"),
    on() { focus = groupSet(["power", "pv"], ["station", "tray", "drone", "droneM", "droneS"]); labels([[[39.75, 15.7, 1.9], "1 Grid and transformer"], [[29, 5, 5], "2 Solar canopy"], [[22.6, 14.6, .4], "3 Battery storage"], [[17.9, 17.5, 2.3], "4 Switchgear"], [[13.6, 13, 5], "5 Riser to the deck"]]); },
    run(k, t) { flow(true, t); setHero(PAD, NOSE, 0); } },
  { n: "Charging on the pad", s: 7, cam: () => K === "L" ? [[PAD.x - .2, PAD.y + .85, 5.3], -128, 36, 8] : [[PAD.x, PAD.y, 5.15], -128, 38, 5.6], txt: () => ({ S: "The small drone lands on its pad and charges without a plug. Wing publishes no battery data, so battery size and power are our assumptions.", M: "The medium drone lands with its skids on two contact strips. DJI charges this battery in a separate station, so charging on the pad is our design assumption.", L: "The large drone lands with its two batteries facing the charging arm, which connects automatically. DJI charges these batteries on a separate charger, so the arm is our design assumption." })[K], rows: () => { const o = ops(); return row("Model", pubL[K], "Data") + row("Battery", { S: "0.7 kWh", M: "0.98 kWh", L: "2 × 1.98 kWh" }[K], K === "S" ? "Design" : "Data") + row("Charging power", { S: "1.0 kW", M: "About 1.5 kW", L: "2 × 5.7 kW" }[K], K === "L" ? "Data" : K === "M" ? "Calc" : "Design") + row("Energy per order", (o.wh / 1000).toFixed(2) + " kWh", "Calc") + row("Charging time", o.chg.toFixed(0) + " min", "Calc"); },
    on() { labels([[hero.position, "", 1]]); }, run(k, t) { const o = ops(), b = mix(Math.max(0, 1 - o.use), 1, ease(k / .92)); setHero(PAD, NOSE, 0); glow.visible = true; glow.scale.setScalar(.8 + (t * .7 % 1) * (K === "L" ? .9 : .4)); glow.material.opacity = .9 * (1 - t * .7 % 1); live(`Battery ${(b * 100).toFixed(0)}%`, V3(PAD.x, PAD.y, PAD.z + (K === "L" ? 1.3 : .7))); } },
  { n: "Sorting and loading", s: 13, cam: () => [[17.4, 9.2, 0], -62, 48, 45], txt: () => "Orders are weighed and sorted by size: small, medium or large drone. " + (K === "S" ? "Staff carry small boxes to the autoloader on the north side of the yard." : "The box rolls out on a lift cart at the same height as the winch dock, so nobody lifts a heavy box.") + " The pickup hall is separate from the yard, so customers never walk under a drone.", rows: () => row("Load limit", { S: "5 lb", M: "11 lb (5 kg) after the winch", L: "66 lb (30 kg)" }[K], K === "M" ? "Design" : "Data") + row("Box size", { S: "0.30 × 0.22 × 0.16 m", M: "0.42 × 0.32 × 0.26 m", L: "0.75 × 0.47 × 0.39 m" }[K], K === "L" ? "Data" : "Design") + row("Typical goods", { S: "Medicine, meals", M: "Groceries", L: "Water, appliances" }[K], "Design"),
    on() { hide("frame", "deck", "gear", "screen", "sky", "pv"); focus = null; labels([[[12, 7.9, 1.6], "Weigh and box"], [[24.7, 9.3, 2.4], "Staff-only door"], [[L0[0], 2.2, 2.6], "Winch dock: medium, large"], [[L1[0], D - 2, 3.4], "Autoloader: small"], [[4, 9, 1.8], "Pickup hall (public)"]]); worker.visible = true; cart.visible = K !== "S"; if (K === "L") return; FLEET.L.parcel.visible = false; },
    run(k) {
      const { p: CARRY, l: CL, g: CA } = RT[K], a = ease(seg(k, 0, .26)), a2 = ease(seg(k, .26, .33)), L = seg(k, .36, .9) * CL.at(-1), c = ease(seg(k, .92, 1)); let i = 1; while (i < CL.length - 1 && CL[i] < L) i++;
      const p = CARRY[i - 1].clone().lerp(CARRY[i], clamp((L - CL[i - 1]) / (CL[i] - CL[i - 1]))), an = turn(CA[Math.max(0, i - 2)], CA[i - 1], ease((L - CL[i - 1]) / .9)), r = rad(an), hand = K === "S", gap = hand ? .42 : .88, top = hand ? 1.02 : .805;
      cart.position.copy(p); cart.rotation.z = r; worker.position.set(p.x - gap * Math.cos(r), p.y - gap * Math.sin(r), 0); worker.rotation.z = r - Math.PI / 2; parcel.visible = true;
      if (a2 < 1) { parcel.position.set(a2 > 0 ? mix(14.4, 15.5, a2) : mix(9.4, 14.4, a), 7.9, mix(.885, top, a2)); parcel.rotation.z = rad(90 * a2); }
      else { parcel.position.set(p.x, p.y, top).lerp(REST, c); parcel.rotation.z = r; }
    } },
  { n: "Checks and takeoff", s: 10, cam: () => [[PAD.x + { S: 1.5, M: -1, L: -.8 }[K], PAD.y + (K === "L" ? 2 : 0), 8.6], -126, 28, 22], txt: () => "Weather, nearby aircraft and gate locks are checked first. When all checks pass, the drone climbs straight up and turns only after clearing the screen.", chk: ["Wind and rain within limits", "No crewed aircraft nearby", "Gate to this pad group locked", "Enough charge for the round trip plus a 20% reserve", "Emergency pad clear"], rows: () => row("Maximum takeoff weight", { S: "About 24 lb", M: "35 lb (15.8 kg)", L: "209 lb (95 kg)" }[K], "Data") + (K === "S" ? "" : row("Wind limit", "12 m/s (27 mph)", "Data")) + row("Screen height", "2.44 m (8 ft)", "Data"),
    on() { cones.visible = true; labels([[[11.7, 13.1, 13.9], "Weather and ADS-B mast"], [[22.4, 9.1, 5.1], "Emergency pad"], [{ S: [5.5, 11.3, 6.3], M: [19.2, 7.2, 6.3], L: [5.5, 7.2, 6.3] }[K], "Interlocked gate"]]); },
    run(k) { [...$("info").querySelectorAll("#chk li")].forEach((e, i) => e.classList.toggle("on", k > .07 + i * .09)); const z = ease(seg(k, .55, 1)); setHero(PAD.clone().lerp(UP, z), turn(NOSE, -5, ease(seg(k, .85, 1))), k > .5 ? 1 : 0); } },
  { n: "Hover pickup", s: 11, cam: () => K === "S" ? [[36.2, 15.6, 4.4], -58, 22, 15] : [[32.5, 4.5, K === "M" ? 6.2 : 7.2], -118, 20, K === "M" ? 21 : 25], txt: () => K === "S" ? "The small drone hovers above the autoloader, lowers its line and lifts the parcel without landing. Nobody needs to stand nearby." : "Staff leave the yard first. The drone hovers above the winch dock, lowers its hook and winches the box up. Medium and large drones take turns at this dock.", rows: () => row("Hover height", { S: "7 m (23 ft)", M: "10 m (33 ft)", L: "12 m (39 ft)" }[K], K === "S" ? "Data" : "Design") + (K === "L" ? row("Cable length", "20 m (66 ft)", "Data") + row("Winch speed", "Up to 0.8 m/s", "Data") : K === "M" ? row("Winch", "Added part, about 1 kg", "Design") : "") + row("Time per pickup", "90 s", "Design"),
    on() { labels([]); }, run(k) {
      const a = ease(seg(k, 0, .3)), b = ease(seg(k, .3, .42)), top = V3(HOOK.x, HOOK.y, 15), p = UP.clone().lerp(top, a), end = K === "S" ? -90 : 90; if (k > .3) p.lerp(HOOK, b); const h = a < 1 ? turn(-5, 0, a) : 0; setHero(p, turn(h, end, seg(k, .28, .42)), 1);
      const dn = ease(seg(k, .43, .6)), up = ease(seg(k, .66, .95)), full = p.z - fl.off - REST.z;
      if (k < .66) { parcel.visible = true; parcel.position.copy(REST); parcel.rotation.z = rad(end); tether.visible = dn > 0; if (dn > 0) setLine(tether, [V3(p.x, p.y, p.z + WINCH), V3(p.x, p.y, mix(p.z + WINCH, REST.z + BOX, dn))]); }
      else hang(p, mix(full, 0, up));
    } },
  { n: "Climb and cruise", s: 11, follow: 1, cam: () => [0, -112, 26], txt: () => ({ S: "The small drone switches to its front propellers and flies on its wing, which makes it the fastest of the three.", M: "The medium drone climbs to about 200 ft and flies to the address with the box held under its body.", L: "The large drone climbs to about 200 ft. Its parachute needs at least 60 m (197 ft) to open, so it cruises above that height." })[K], rows: () => { const o = ops(); return row("Cruise height", o.q.cruise_ft + " ft", K === "S" ? "Data" : "Design") + row("Cruise speed", { S: "26 m/s (59 mph)", M: "17 m/s (38 mph)", L: "15 m/s (34 mph)" }[K], "Data") + row("One-way time", (o.fly / 2).toFixed(1) + " min", "Calc") + row("Farthest one-way distance", o.dmax.toFixed(1) + " mi", K === "S" ? "Data" : "Calc"); },
    on() { dest.visible = true; labels([[hero.position, "", 1], [[(HOOK.x + YARD.x) / 2, (HOOK.y + YARD.y) / 2, 0], `Shortened here, about ${ops().d} mi in reality`]]); drop.visible = trail.visible = true; },
    run(k) { const p = out(k); setHero(p, turn(K === "S" ? -90 : 90, flat, ease(seg(k, .02, .2))), 1, ease(seg(k, .18, .32)) * (1 - ease(seg(k, .85, 1)))); hang(p, 0); drop.visible = true; setLine(drop, [p, V3(p.x, p.y, .03)]); setLine(trail, Array.from({ length: 120 }, (_, i) => out(k * i / 119))); live(`${Math.round(p.z / FT)} ft`, V3(p.x, p.y, p.z + 2)); } },
  { n: "Delivery", s: 12, cam: () => K === "L" ? [[150, 53, 7.5], -116, 22, 32] : K === "M" ? [[150, 53, 6.6], -116, 22, 29] : [[150, 53, 4.6], -116, 22, 24], txt: () => `The drone hovers at about ${Math.round(DH / FT)} ft, lowers the box to the yard and releases it. It never lands, so the propellers stay away from people and trees.`, rows: () => row("Hover height", `${DH} m (${Math.round(DH / FT)} ft)`, K === "S" ? "Data" : "Design") + row("Drop time", ops().q.drop_s + " s", "Design") + row("Apartment residents", "Use the station lockers", "Design"),
    on() { dest.visible = true; labels([[[YARD.x, YARD.y - 1.5, 0], "Drop point"]]); },
    run(k) { const z = mix(mix(24, DH, ease(seg(k, 0, .3))), 24, ease(seg(k, .8, 1))), p = V3(YARD.x, YARD.y, z), dn = ease(seg(k, .32, .58)), up = ease(seg(k, .63, .78)), full = DH - fl.off - YARD.z; setHero(p, flat, 1);
      if (k < .61) hang(p, mix(0, full, dn)); else { parcel.visible = true; parcel.position.copy(YARD); parcel.rotation.z = rad(flat); tether.visible = up < .97; setLine(tether, [V3(p.x, p.y, p.z + WINCH), V3(p.x, p.y, mix(YARD.z + BOX, p.z, up))]); } } },
  { n: "Return and recharge", s: 15, follow: 1, cam: () => [0, -122, 28], txt: () => "The empty drone returns, lines up with the marker on its own pad, lands and starts charging. If the pad is blocked or charge is low, it uses the emergency pad.", rows: () => { const o = ops(); return row("Charge left on return", ((1 - o.use) * 100).toFixed(0) + "%", "Calc") + (K === "L" ? row("Landing accuracy", "±10 cm with RTK", "Data") : "") + row("Full cycle per order", o.cyc.toFixed(0) + " min", "Calc") + row("Pads for this size", o.q.pads, "Design"); },
    on() { dest.visible = true; labels([[hero.position, "", 1]]); trail.visible = true; },
    run(k, t) { const p = back(k); parcel.visible = true; parcel.position.copy(YARD); const land = k > .9; setHero(p, turn(flat + 180, NOSE, ease(seg(k, .52, .62))), land ? 0 : 1, ease(seg(k, .08, .16)) * (1 - ease(seg(k, .44, .52)))); drop.visible = !land && k < .62; if (drop.visible) setLine(drop, [p, V3(p.x, p.y, .03)]); trail.visible = !land; setLine(trail, Array.from({ length: 160 }, (_, i) => back(k * i / 159))); glow.visible = land; if (land) { glow.scale.setScalar(.8 + (t * .7 % 1) * (K === "L" ? .9 : .4)); glow.material.opacity = .9 * (1 - t * .7 % 1); } live(land ? "Charging" : `${Math.round(p.z / FT)} ft`, V3(p.x, p.y, p.z + (k > .6 ? (K === "L" ? 1.4 : .7) : 2))); },
    view(k, p) { const z = ease(seg(k, .55, .8)); return { t: V3(p.x, p.y, mix(p.z * .66, Math.max(K === "L" ? 5.6 : 5.2, p.z - (K === "L" ? 1.5 : .8)), z)), h: mix(fl.fol, fl.end, z) }; } },
];
function out(k) { const a = ease(seg(k, 0, .3)), b = ease(seg(k, .1, .95)), z = ease(seg(k, .9, 1)); return V3(mix(HOOK.x, YARD.x, b), mix(HOOK.y, YARD.y, b), mix(mix(HOOK.z, CZ, a), 24, z)); }
function back(k) { const a = ease(seg(k, 0, .12)), b = ease(seg(k, .04, .55)), z = ease(seg(k, .52, .9)); return V3(mix(YARD.x, PAD.x, b), mix(YARD.y, PAD.y, b), mix(mix(24, CZ, a), PAD.z, z)); }
function live(t, p) { if (labs[0]) { labs[0].e.textContent = t; labs[0].p = p; } }
let acc = 0; for (const s of STEPS) { s.t0 = acc; acc += s.s; } const TT = acc;
let T = 0, cur = -1, playing = false, loop = false;
for (const k of KEYS) { const b = document.createElement("button"); b.textContent = F.cls[k].name; b.dataset.k = k; b.onclick = () => { setClass(k); if (tab === "flow") { T = STEPS[cur].t0; enter(cur, true); } }; $("fleet").append(b); }
STEPS.forEach((s, i) => { const b = document.createElement("button"); b.innerHTML = `<i>${i + 1}</i><span>${s.n}</span>`; b.onclick = () => { T = s.t0; playing = true; enter(i, true); }; $("steps").append(b); });
function enter(i, snap) {
  cur = i; clear(); const s = STEPS[i]; scene.add(hero); if (i < 2) parcel.visible = false; else { parcel.visible = true; if (K !== "L") FLEET.L.parcel.visible = i !== 4 && K === "S"; } s.on(); paint(); if (i >= 5) aimSun(...(i === 6 ? [150, 56] : [19, 9]));
  card(`<h3>${i + 1}. ${s.n}: ${F.cls[K].name.toLowerCase()} drone</h3><p>${s.txt()}</p>${s.chk ? `<ul id="chk">${s.chk.map(c => `<li>${c}</li>`).join("")}</ul>` : ""}<dl>${s.rows()}</dl>`);
  [...$("steps").children].forEach((b, j) => b.setAttribute("aria-pressed", j === i)); free = false; recam(i > 0 && !snap ? 1100 : 900);
}
function recam(ms = 900) { const s = STEPS[cur]; free = false; if (s.follow) { s.run(kOf(), 0); const v = followView(s); const c = s.cam(); go(v.t.toArray(), c[1], c[2], v.h, ms); } else go(...s.cam(), ms); }
const kOf = () => clamp((T - STEPS[cur].t0) / STEPS[cur].s), followView = s => s.view ? s.view(kOf(), hero.position) : { t: V3(hero.position.x, hero.position.y, hero.position.z * .66), h: fl.fol };
const lastF = V3(0, 0, 0);
function seek(t) { T = clamp(t, 0, TT - .001); let i = STEPS.findIndex(s => T < s.t0 + s.s); if (i !== cur) enter(i); const s = STEPS[cur]; s.run(kOf(), T - s.t0); }
$("recam").onclick = () => recam(); $("one").onclick = () => { loop = !loop; $("one").setAttribute("aria-pressed", loop); };
$("play").onclick = () => { playing = !playing; }; $("tl").oninput = e => { playing = false; seek(+e.target.value / 1000 * TT); };

/* ---------- tabs ---------- */
let tab = "part";
function setTab(t) {
  tab = t; for (const b of document.querySelectorAll("[data-tab]")) b.setAttribute("aria-selected", b.dataset.tab === t); for (const k of ["part", "flow", "calc"]) $("p-" + k).hidden = k !== t; $("bar").hidden = t !== "flow"; playing = false;
  if (t === "part") partView(); else if (t === "flow") { cur = -1; T = 0; playing = !matchMedia("(prefers-reduced-motion:reduce)").matches; seek(0); } else { clear(); paint(); go(...HOME); calc(); }
  size();
}
document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => setTab(b.dataset.tab));

/* ---------- picking ---------- */
const rc = new THREE.Raycaster(), mp = new THREE.Vector2(); let dn = null, lastHover = 0;
function hit(e) {
  mp.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); rc.setFromCamera(mp, camera);
  const vis = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const h = rc.intersectObjects(pickable.filter(o => vis(o) && !(focus && !focus.has(o.userData.c))), false).find(h => !renderer.clippingPlanes.length || plane.distanceToPoint(h.point) > 0); return h ? h.object.userData.c : null;
}
renderer.domElement.addEventListener("pointerdown", e => dn = [e.clientX, e.clientY]);
renderer.domElement.addEventListener("pointerup", e => { if (tab === "part" && dn && Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) < 5) showComp(hit(e)); dn = null; });
renderer.domElement.addEventListener("pointermove", e => { const n = performance.now(); if (tab !== "part" || e.buttons || e.pointerType === "touch" || n - lastHover < 90) { if (e.buttons) $("tip").style.display = "none"; return; } lastHover = n; const c = hit(e); $("tip").style.display = c ? "block" : "none"; if (c) { $("tip").textContent = C[c].name; $("tip").style.left = e.clientX + 14 + "px"; $("tip").style.top = e.clientY + 14 + "px"; } });
renderer.domElement.addEventListener("pointerleave", () => $("tip").style.display = "none");

/* ---------- loop ---------- */
let pt = performance.now();
function frame(now) {
  const dt = Math.min(.1, (now - pt) / 1000); pt = now;
  if (tab === "flow") {
    const before = lastF.copy(hero.position).clone();
    if (playing) { let n = T + dt; const s = STEPS[cur]; if (loop && n >= s.t0 + s.s) { n = s.t0; } if (n >= TT) { n = 0; setClass(KEYS[(KEYS.indexOf(K) + 1) % 3]); cur = -1; } seek(n); } else STEPS[cur].run(kOf(), cur === 0 || cur === 1 ? now / 1000 : T - STEPS[cur].t0);
    const s = STEPS[cur];
    if (s.follow) { const v = followView(s); if (tw) { tw.to.t = v.t; tw.to.h = v.h; } else if (free) { const d = hero.position.clone().sub(before); ctl.target.add(d); camera.position.add(d); } else { const c = readCam(); cam.t.copy(v.t); cam.az = c.az; cam.el = c.el; cam.h = v.h; applyCam(); } }
    $("tl").value = T / TT * 1000; $("tt").textContent = `${F.cls[K].name}, step ${cur + 1} of ${STEPS.length}`; $("play").textContent = playing ? "Pause" : "Play";
  }
  if (tw) { const k = clamp((now - tw.t0) / tw.ms), e = ease(k), a = tw.from, b = tw.to; cam.t.lerpVectors(a.t, b.t, e); cam.az = mix(a.az, b.az, e); cam.el = mix(a.el, b.el, e); cam.h = Math.exp(mix(Math.log(a.h), Math.log(b.h), e)); applyCam(); if (k >= 1) tw = null; }
  if (tab === "flow" || dirty > 0) { renderer.shadowMap.needsUpdate = true; dirty--; }
  ctl.update(); renderer.render(scene, camera); placeLabels();
}
addEventListener("resize", size); size(); go(...HOME, 0); setClass("S"); setTab("part"); calc();
const q = new URLSearchParams(location.search || location.hash.slice(1)); if (q.get("tab")) setTab(q.get("tab"));
renderer.setAnimationLoop(frame); $("load").remove();
window.__ok = true; window.__st = { seek: (t) => { playing = false; seek(t); if (tw) { tw.t0 = -1e9; } frame(performance.now()); frame(performance.now()); }, STEPS, setTab, ops, trip, calc, FLEET, setClass: k => { setClass(k); cur = -1; }, setView: k => { view = k; partView(); tw && (tw.t0 = -1e9); frame(performance.now()); }, setSys: k => { sysk = k; partView(); tw && (tw.t0 = -1e9); frame(performance.now()); }, info: () => renderer.info.render, show: showComp, C };
})().catch(e => { console.error(e); document.getElementById("err").style.display = "grid"; });
