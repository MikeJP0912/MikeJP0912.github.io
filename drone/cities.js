// Three cities on one axonometric map. Data from scripts/web_cities.py. Units: km, z up.
(async () => {
const $ = i => document.getElementById(i), D = window.CITIES, KEYS = ["atlanta", "shenzhen", "chengdu"], NAME = { atlanta: "Atlanta", shenzhen: "Shenzhen", chengdu: "Chengdu" };
const SUB = { atlanta: "Everyday delivery across the suburbs", shenzhen: "Everyday delivery between towers, Longhua District", chengdu: "Mountain rescue after roads fail" };
const fmt = n => Math.round(n).toLocaleString("en-US"), near = n => n >= 1000 ? fmt(Math.round(n / 100) * 100) : fmt(n), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let THREE, OrbitControls, LineSegments2, LineSegmentsGeometry, LineMaterial;
try {
  THREE = await import("three"); ({ OrbitControls } = await import("three/addons/controls/OrbitControls.js"));
  ({ LineSegments2 } = await import("three/addons/lines/LineSegments2.js")); ({ LineSegmentsGeometry } = await import("three/addons/lines/LineSegmentsGeometry.js")); ({ LineMaterial } = await import("three/addons/lines/LineMaterial.js"));
} catch (e) { $("err").style.display = "grid"; return; }

const renderer = new THREE.WebGLRenderer({ canvas: $("gl"), antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.autoClear = false; renderer.setClearColor("#f5f5f2");
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -900, 900); cam.up.set(0, 0, 1);
const ctl = new OrbitControls(cam, renderer.domElement); ctl.enableDamping = !calm; ctl.dampingFactor = .12; ctl.maxPolarAngle = 1.35; ctl.zoomToCursor = true; ctl.minZoom = .6; ctl.maxZoom = 24;
const DIR = new THREE.Vector3(-1, -1, 1).normalize();                 // same axonometric direction as the drawings
const load = new THREE.TextureLoader(), tex = u => { const t = load.load(u); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

/* ---------- dots: one shader for pickup points, villages, stations and drones ---------- */
function dots(n) {
  const g = new THREE.BufferGeometry(); for (const [k, m] of [["position", 3], ["fill", 3], ["ring", 3], ["size", 1], ["alpha", 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * m), m));
  const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { pr: { value: renderer.getPixelRatio() }, sq: { value: 0 } },
    vertexShader: "attribute vec3 fill,ring;attribute float size,alpha;varying vec3 f,r;varying float a,s;uniform float pr;void main(){f=fill;r=ring;a=alpha;s=size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size*pr;}",
    fragmentShader: "varying vec3 f,r;varying float a,s;uniform float sq;void main(){vec2 p=gl_PointCoord*2.-1.;float d=sq>.5?max(abs(p.x),abs(p.y)):length(p),w=2./s;float e=1.-smoothstep(1.-w,1.,d);if(e*a<.01)discard;gl_FragColor=vec4(mix(f,r,smoothstep(1.-w*2.6,1.-w*1.8,d)),e*a);}" });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}
const RGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);      // written to the screen as they are
function setDot(p, i, xyz, fill, ring, size, alpha) { const a = p.geometry.attributes; if (xyz) a.position.setXYZ(i, ...xyz); a.fill.setXYZ(i, ...fill); a.ring.setXYZ(i, ...ring); a.size.setX(i, size); a.alpha.setX(i, alpha); }
const flush = p => { for (const k in p.geometry.attributes) p.geometry.attributes[k].needsUpdate = true; };
const WHITE = RGB("#ffffff"), INK = RGB("#191919"), BLUE = RGB("#257de0"), OR = RGB("#e8601c"), RED = RGB("#d0312d"), GREY = RGB("#8d8c86");

/* ---------- build one city ---------- */
const city = {};
for (const k of KEYS) {
  const d = D[k], s = city[k] = { d, scene: new THREE.Scene(), w: d.w / 1000, h: d.h / 1000, mode: d.modes ? d.modes.findIndex(m => m.planned) : 0, layer: "routes", lines: [], heat: [] }, r = d.relief;
  s.z = (x, y) => { if (!r) return 0; const i = Math.min(r.ny - 1.001, Math.max(0, y / d.h * (r.ny - 1))), j = Math.min(r.nx - 1.001, Math.max(0, x / d.w * (r.nx - 1))), a = i | 0, b = j | 0, u = i - a, v = j - b, q = (m, n) => r.z[m * r.nx + n]; return ((q(a, b) * (1 - v) + q(a, b + 1) * v) * (1 - u) + (q(a + 1, b) * (1 - v) + q(a + 1, b + 1) * v) * u) * d.ex / 1000; };
  s.P = (x, y, up = 0) => [x / 1000 - s.w / 2, y / 1000 - s.h / 2, s.z(x, y) + up * d.ex / 1000];
  const g = new THREE.PlaneGeometry(s.w, s.h, r ? r.nx - 1 : 1, r ? r.ny - 1 : 1); s.top = 0;
  if (r) { const p = g.attributes.position; for (let i = 0; i < r.ny; i++) for (let j = 0; j < r.nx; j++) { const z = r.z[(r.ny - 1 - i) * r.nx + j] * d.ex / 1000; p.setZ(i * r.nx + j, z); s.top = Math.max(s.top, z); } }
  s.geo = g; s.scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex(d.tex), polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 })));
  if (d.towers) {                                                       // extruded blocks with a fixed light
    const pos = [], col = [], idx = [], shade = [.80, .92, .70, .86];
    for (const t of d.towers) {
      const [h, lk, z0] = t, c = lk ? RGB("#b9b6ac") : h > 120 ? RGB("#55534c") : h > 85 ? RGB("#86837a") : RGB("#d6d4cd"), n = (t.length - 3) / 2, b = z0 * d.ex / 1000, u = (z0 + h) * d.ex / 1000, V = []; for (let i = 0; i < n; i++) V.push(new THREE.Vector2(t[3 + 2 * i] / 1000 - s.w / 2, t[4 + 2 * i] / 1000 - s.h / 2));
      if (THREE.ShapeUtils.isClockWise(V)) V.reverse();
      const o = pos.length / 3; for (const v of V) { pos.push(v.x, v.y, u); col.push(...c); } for (const f of THREE.ShapeUtils.triangulateShape(V, [])) idx.push(o + f[0], o + f[1], o + f[2]);
      for (let i = 0; i < n; i++) { const a = V[i], e = V[(i + 1) % n], q = pos.length / 3, m = shade[Math.round(((Math.atan2(e.y - a.y, e.x - a.x) / Math.PI + 1) * 2)) % 4]; pos.push(a.x, a.y, b, e.x, e.y, b, e.x, e.y, u, a.x, a.y, u); for (let j = 0; j < 4; j++) col.push(c[0] * m, c[1] * m, c[2] * m); idx.push(q, q + 1, q + 2, q, q + 2, q + 3); }
    }
    const t = new THREE.BufferGeometry(); t.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); const cc = new THREE.Color(), lin = []; for (let i = 0; i < col.length; i += 3) { cc.setRGB(col[i], col[i + 1], col[i + 2], THREE.SRGBColorSpace); lin.push(cc.r, cc.g, cc.b); } t.setAttribute("color", new THREE.Float32BufferAttribute(lin, 3)); t.setIndex(idx); s.scene.add(new THREE.Mesh(t, new THREE.MeshBasicMaterial({ vertexColors: true })));
  }
  const n = d.stations.length; s.st = dots(n); s.st.material.uniforms.sq.value = 1; s.st.renderOrder = 9; d.stations.forEach((q, i) => { q.p = s.P(q.x, q.y, 15); setDot(s.st, i, q.p, BLUE, WHITE, 17, 1); }); s.scene.add(s.st);
  if (d.points) { const m = d.points.length / 2; s.pt = dots(m); s.pt.renderOrder = 6; s.ptp = []; for (let i = 0; i < m; i++) { const q = s.P(d.points[2 * i], d.points[2 * i + 1], 5); s.ptp.push(q); setDot(s.pt, i, q, WHITE, INK, 7.5, 1); } s.scene.add(s.pt); }
  if (d.rescue) {
    const m = d.other.length / 2; s.ot = dots(m); s.ot.renderOrder = 4; for (let i = 0; i < m; i++) setDot(s.ot, i, s.P(d.other[2 * i], d.other[2 * i + 1], 5), WHITE, GREY, 4.5, .45); s.scene.add(s.ot);
    const v = d.pts.length / 2; s.vl = dots(v); s.vl.renderOrder = 7; s.vlp = []; for (let i = 0; i < v; i++) s.vlp.push(s.P(d.pts[2 * i], d.pts[2 * i + 1], 8)); s.scene.add(s.vl); Object.assign(s, { sc: 4, size: "M", depot: 1, t: 0, play: false });
  }
  s.fly = dots(d.rescue ? d.pts.length / 2 : 70); s.fly.renderOrder = 10; s.scene.add(s.fly);
}

/* ---------- framing: centre each map on its stations, points and routes ---------- */
for (const k of KEYS) {
  const s = city[k], d = s.d, F = d.stations.map(q => q.p); if (s.ptp) F.push(...s.ptp); if (s.vlp) F.push(...s.vlp); if (d.modes) for (const r of d.modes[s.mode].routes) for (let i = 0; i < r.length; i += 2) F.push(s.P(r[i], r[i + 1]));
  let a = [1e9, -1e9, 1e9, -1e9]; for (const [x, y, z] of F) { const u = (x - y) / Math.SQRT2, v = (x + y) / Math.sqrt(6) + z * Math.sqrt(2 / 3); a = [Math.min(a[0], u), Math.max(a[1], u), Math.min(a[2], v), Math.max(a[3], v)]; }
  const u = (a[0] + a[1]) / 2, v = (a[2] + a[3]) / 2 * Math.sqrt(6); s.off = [(u * Math.SQRT2 + v) / 2, (v - u * Math.SQRT2) / 2]; s.half = [(a[1] - a[0]) / 2, (a[3] - a[2]) / 2]; s.scene.position.set(-s.off[0], -s.off[1], 0);
}

/* ---------- routes ---------- */
const track = (s, r, up) => { const q = []; let L = 0; for (let i = 0; i < r.length; i += 2) { const p = s.P(r[i], r[i + 1], up); if (q.length) { const a = q[q.length - 1], m = Math.max(1, Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / (s.w / 90))); for (let j = 1; j < m && s.d.relief; j++) { const x = r[i - 2] + (r[i] - r[i - 2]) * j / m, y = r[i - 1] + (r[i + 1] - r[i - 1]) * j / m, e = s.P(x, y, up), b = q[q.length - 1]; L += Math.hypot(e[0] - b[0], e[1] - b[1]); q.push([...e, L]); } const b = q[q.length - 1]; L += Math.hypot(p[0] - b[0], p[1] - b[1]); } q.push([...p, L]); } return q; };
function at(q, k) { const L = q[q.length - 1][3] * k; let a = 0, b = q.length - 1; while (b - a > 1) { const m = (a + b) >> 1; q[m][3] <= L ? a = m : b = m; } const u = Math.min(1, Math.max(0, (L - q[a][3]) / Math.max(1e-9, q[b][3] - q[a][3]))); return [0, 1, 2].map(i => q[a][i] + (q[b][i] - q[a][i]) * u); }
function lineSet(tracks, width, color, alpha, drop) {
  const v = []; for (const q of tracks) { for (let i = 1; i < q.length; i++) v.push(...q[i - 1].slice(0, 3), ...q[i].slice(0, 3)); if (drop) { const e = q[q.length - 1]; v.push(e[0], e[1], e[2], e[0], e[1], e[2] - drop); } }
  if (!v.length) return new THREE.Group(); const g = new LineSegmentsGeometry(); g.setPositions(v); const l = new LineSegments2(g, new LineMaterial({ color, linewidth: width, transparent: true, opacity: alpha, depthWrite: false, depthTest: true })); l.frustumCulled = false; l.renderOrder = 5; return l;
}
function routes(k) {                                                    // builds each route set once
  const s = city[k], d = s.d; if (d.rescue) {
    const id = s.size + s.depot + s.sc; for (const i in s.lines) s.lines[i].visible = i === id; const set = d.rescue.sets.find(q => q.size === s.size && q.depot === s.depot); s.set = set; set.tr ||= set.routes.map(r => r.length ? track(s, r, d.lift) : null);
    if (!s.lines[id]) { s.lines[id] = lineSet(set.tr.filter((q, i) => q && d.rescue.scen[s.sc].p[i] > 0), 1.8, "#e8601c", .8, d.lift * d.ex / 1000); s.scene.add(s.lines[id]); } return;
  }
  d.modes.forEach((m, i) => { const on = i === s.mode; if (on && !m.tr) { m.tr = m.routes.map(r => track(s, r, d.lift)); const g = new THREE.Group(), hi = Math.max(...m.w), dr = k === "shenzhen" ? d.lift * d.ex / 1000 : 0; for (const [a, b, w] of [[-1, .33, 1.2], [.33, .66, 1.9], [.66, 9, 2.8]]) { const q = m.tr.filter((_, j) => m.w[j] / hi > a && m.w[j] / hi <= b || (hi === 1 && a < 0)); if (q.length && !(hi === 1 && a >= 0)) g.add(lineSet(q, w, "#e8601c", hi === 1 ? .5 : .75, dr)); } s.lines[i] = g; s.scene.add(g); }
    if (s.lines[i]) s.lines[i].visible = on && s.layer === "routes";
    if (on && s.layer === "heat" && !s.heat[i]) { const h = new THREE.Mesh(s.geo, new THREE.MeshBasicMaterial({ map: tex(m.heat), transparent: true, depthWrite: false })); h.material.map.magFilter = THREE.NearestFilter; h.renderOrder = 1; s.heat[i] = h; s.scene.add(h); } if (s.heat[i]) s.heat[i].visible = on && s.layer === "heat"; });
  s.trip = []; const m = d.modes[s.mode]; for (let i = 0; i < 70; i++) { const j = Math.floor(((i * .618034) % 1) * m.tr.length), q = m.tr[j]; s.trip.push({ q, T: 5 + 13 * q[q.length - 1][3] / (Math.max(s.w, s.h) * .3), o: (i * .7548) % 1 }); }
}
function fly(k, now) {
  const s = city[k], d = s.d, p = s.fly;
  if (d.rescue) { for (let i = 0; i < d.pts.length / 2; i++) { const T = s.set.t[i], q = s.set.tr[i], on = q && T != null && d.rescue.scen[s.sc].p[i] > 0 && s.t > 10 && s.t < T; setDot(p, i, on ? at(q, (s.t - 10) / (T - 10)) : [0, 0, 0], INK, WHITE, 11, on ? 1 : 0); } return flush(p); }
  s.trip.forEach((t, i) => { let u = (now / 1000 / t.T + t.o) % 1; u = u < .5 ? u * 2 : 2 - u * 2; setDot(p, i, at(t.q, u), INK, WHITE, 8.5, s.layer === "routes" ? 1 : 0); }); flush(p);
}
function villages() {
  const s = city.chengdu, q = s.d.rescue.scen[s.sc]; for (let i = 0; i < s.vlp.length; i++) { const p = q.p[i], a = s.set.t[i], f = q.foot[i], dr = a != null && s.t >= a, ft = f != null && s.t >= f; setDot(s.vl, i, s.vlp[i], dr ? BLUE : ft ? GREY : WHITE, dr || ft ? WHITE : RED, 9 + Math.sqrt(s.d.pres[i]) * .75, p > 0 ? .35 + .65 * p : 0); } flush(s.vl);
}

/* ---------- panels ---------- */
let tab = "", scale = "fit";
const bars = (m, i, hi, v) => `<button class="mode" data-m="${i}" aria-pressed="false"><span>${m.name}<b>${near(v)}</b></span><i style="width:${100 * v / hi}%"></i></button>`;
function panel(k) {
  const s = city[k], d = s.d, P = $("panel"); let h = `<h1>${NAME[k]}<em>Simulated</em></h1><p class="sub">${SUB[k]}</p>`;
  if (d.modes) {
    const hi = Math.max(...d.modes.map(m => m.people)); h += `<h2 style="margin-top:0">Residents within 150 m of each flight</h2>` + d.modes.map((m, i) => bars(m, i, hi, m.people)).join("") + `<div class="stats" id="st"></div><h2>Map</h2><div class="row"><button data-l="routes">Routes</button><button data-l="heat">Heat map</button></div><div class="leg" id="lg"></div>`; P.innerHTML = h;
    P.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { s.mode = +b.dataset.m; upd(k); }); P.querySelectorAll("[data-l]").forEach(b => b.onclick = () => { s.layer = b.dataset.l; upd(k); });
  } else {
    const nm = ["2010 storm", "2%", "5%", "10%", "25%", "All"]; h += `<h2 style="margin-top:0">Roads cut by a storm or a share of 2008 landslides</h2><div class="row">${nm.map((n, i) => `<button data-c="${i}">${n}</button>`).join("")}</div><h2>Drone and depot</h2><div class="row"><button data-z="M">Medium</button><button data-z="L">Large</button><button id="dp">Hongkou depot</button></div>
<h2>Minutes after the call</h2><div class="time"><button id="pl" aria-label="Play or pause">Play</button><b id="tv"></b></div><input type="range" id="ts" min="0" max="300" step="1" aria-label="Minutes after the call"><div class="cmpbar"><span>Drone</span><div><i id="b1" style="background:var(--bl)"></i></div><b id="v1"></b></div><div class="cmpbar"><span>On foot</span><div><i id="b2" style="background:#8d8c86"></i></div><b id="v2"></b></div><div class="stats" id="st"></div>
<div class="leg"><span><i class="dot"></i>Cut off</span><span><i style="background:var(--bl);border-radius:50%"></i>Reached by drone</span><span><i style="background:#8d8c86;border-radius:50%"></i>Reached on foot</span><span><i class="ln" style="background:var(--red)"></i>Road near a 2008 slide</span></div>`; P.innerHTML = h;
    P.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { s.sc = +b.dataset.c; upd(k); }); P.querySelectorAll("[data-z]").forEach(b => b.onclick = () => { s.size = b.dataset.z; upd(k); }); $("dp").onclick = () => { s.depot ^= 1; upd(k); }; $("ts").oninput = e => { s.t = +e.target.value; s.play = false; time(); }; $("pl").onclick = () => { if (s.t >= 300) s.t = 0; s.play = !s.play; time(); };
  }
  upd(k);
}
const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`, press = (q, f) => $("panel").querySelectorAll(q).forEach(b => b.setAttribute("aria-pressed", f(b)));
function upd(k) {
  const s = city[k], d = s.d; routes(k);
  if (d.modes) {
    const m = d.modes[s.mode]; press("[data-m]", b => +b.dataset.m === s.mode); press("[data-l]", b => b.dataset.l === s.layer); $("st").innerHTML = stat(m.km.toFixed(1) + " km", "average one way") + stat((m.extra > 0 ? "+" : m.extra < 0 ? "−" : "") + Math.abs(Math.round(m.extra)) + "%", "distance against " + (k === "atlanta" ? "straight" : "shortest clear")) + stat(near(m.fifty), "residents with 50+ flights a day") + (k === "shenzhen" ? stat(Math.round(m.blocked) + "%", "of orders blocked by towers") : "");
    $("lg").innerHTML = s.layer === "heat" ? ["#cfe1f7 1 to 9", "#8fbaf0 10 to 49", "#257de0 50 to 99", "#123a73 100 or more"].map(q => `<span><i style="background:${q.slice(0, 7)}"></i>${q.slice(8)}</span>`).join("") + "<span>flights a day within 150 m</span>" : `<span><i style="background:var(--bl)"></i>Station</span>` + (k === "shenzhen" ? `<span><i style="background:#fff;border:2px solid var(--ink);border-radius:50%"></i>Pickup point</span><span><i style="background:#55534c"></i>Over 120 m</span><span><i style="background:#86837a"></i>85 to 120 m</span><span><i style="background:#b9b6ac"></i>Likely over 85 m</span>` : `<span><i style="background:#e9c4be"></i>No-fly area</span><span><i style="background:#b0aea5"></i>More residents</span>`);
  } else {
    press("[data-c]", b => +b.dataset.c === s.sc); press("[data-z]", b => b.dataset.z === s.size); $("dp").setAttribute("aria-pressed", !!s.depot); setDot(s.st, 2, null, s.depot ? BLUE : WHITE, s.depot ? WHITE : GREY, 17, 1); flush(s.st); const q = s.d.rescue.scen[s.sc], c = q.curve[s.size + s.depot], hf = c.findIndex(v => v >= 50); $("st").innerHTML = stat(near(q.cut), "residents cut off, average") + stat(Math.round(c[c.length - 1]) + "%", "of them in drone range"); time();
  }
}
function time() {
  const s = city.chengdu, q = s.d.rescue.scen[s.sc].curve, v = c => { const i = Math.min(c.length - 1.001, s.t / 5), a = i | 0; return c[a] + (c[a + 1] - c[a]) * (i - a); }, a = v(q[s.size + s.depot]), b = v(q.foot); villages(); if (tab !== "chengdu") return;
  $("tv").textContent = Math.round(s.t); $("ts").value = s.t; $("pl").textContent = s.play ? "Pause" : "Play"; $("b1").style.width = a + "%"; $("b2").style.width = b + "%"; $("v1").textContent = Math.round(a) + "%"; $("v2").textContent = Math.round(b) + "%";
}

/* ---------- comparison table ---------- */
function table() {
  const a = D.atlanta, z = D.shenzhen, c = D.chengdu, A = i => a.modes[i], Z = i => z.modes[i], q = c.rescue.scen[4], na = t => `<span class="na">${t}</span>`, B = (v, hi, t, col = "var(--gr)") => `<b>${t}</b><i class="bar" style="width:${Math.max(.6, 100 * v / hi)}%;background:${col}"></i>`, pct = (x, y) => Math.round(100 * (x / y - 1)), sg = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + "%";
  const res = [a, z, c].map(d => d.residents), den = [a, z, c].map(d => d.residents / d.area), mi = [a, z, c].map(d => d.med_min), row = (l, ...v) => `<tr><th scope="row">${l}</th>${v.map(x => `<td>${x}</td>`).join("")}</tr>`, grp = t => `<tr class="g"><th colspan="4" scope="colgroup">${t}</th></tr>`, br = (v, f, col) => v.map(x => B(x, Math.max(...v), f(x), col)), two = (x, y, hi) => B(x, hi, near(x)) + B(y, hi, near(y), "var(--bl)");
  const rf = (v, u, r) => `<b>${v}</b> ${u}`, half = q.curve.M1.findIndex(v => v >= 50);
  $("cmp").innerHTML = `<table><colgroup><col><col><col><col></colgroup><thead><tr><th></th>${KEYS.map(k => `<th scope="col">${NAME[k]}</th>`).join("")}</tr></thead><tbody>`
    + grp("Place") + row("Study area", "Metro Atlanta", "Longhua District", "Dujiangyan and Pengzhou mountains") + row("Purpose", "Everyday delivery", "Everyday delivery", "Mountain rescue") + row("Residents in study area", ...br(res, v => v > 1e6 ? (v / 1e6).toFixed(1) + " million" : near(v))) + row("Residents per km²", ...br(den, near))
    + grp("Network") + row("Stations", "<b>12</b>", "<b>4</b>", "<b>2</b> and a forward depot") + row("Drones per station", "12 small, 6 medium, 2 large", "12 small, 6 medium, 2 large", "6 medium, 2 large in rescue") + row("Drop-off", "Home yard", "Shared pickup point", "Village") + row("Orders a day, simulated", "<b>2,760</b>", "<b>920</b>", na("On call"))
    + grp("Service") + row("Reach", rf("54%", "of residents in four core counties, within 9.7 km"), rf("99%", "of residents within 5 km"), rf(Math.round(q.curve.M1.at(-1)) + "%", "of cut-off residents")) + row("Medium drone, one way", ...br(mi, v => v.toFixed(1) + " min")) + row("Drone against ground", na("Not compared"), na("Not compared"), `<b>13 min</b> by drone, <b>${q.foot_med} min</b> on foot`)
    + grp("Obstacles") + row("Main obstacle", "No-fly areas", "Towers", "Landslides, signal") + row("Straight routes blocked", B(a.blocked, 100, Math.round(a.blocked) + "%"), B(z.blocked, 100, Math.round(z.blocked) + "%"), na("Not measured"))
    + grp(`Effect on residents: <span style="color:#77756c">■</span> shortest route, <span style="color:var(--bl)">■</span> proposed route`) + row("Residents within 150 m of each flight", two(A(0).people, A(1).people, Z(1).people), two(Z(1).people, Z(3).people, Z(1).people), na("Not measured")) + row("Change", `<b>${sg(pct(A(1).people, A(0).people))}</b>`, `<b>${sg(pct(Z(3).people, Z(1).people))}</b>`, na("Not measured")) + row("Residents with 50+ flights a day", two(A(0).fifty, A(1).fifty, Z(1).fifty), two(Z(1).fifty, Z(3).fifty, Z(1).fifty), na("Not measured")) + row("Extra distance", `<b>${sg(Math.round(A(1).extra))}</b>`, `<b>${sg(Math.round(Z(3).extra))}</b>`, na("Not measured")) + row("Following roads and rail", `Works: <b>${sg(pct(A(1).people, A(0).people))}</b> residents`, `Fails: <b>${sg(pct(Z(2).people, Z(1).people))}</b> residents`, na("Not tested"))
    + grp("Rules") + row("Flight height limit", "<b>400 ft</b> (122 m)", "<b>120 m</b>", "<b>120 m</b>") + row("Large drone", "Over the proposed 110 lb delivery limit", "Allowed class, type certified", "Allowed class, type certified")
    + `</tbody></table><p class="note">All flights and rescues are simulated. Chengdu: a quarter of the 2008 landslides move again. Station sites are model results.</p>`;
}

/* ---------- views ---------- */
const labels = {}; for (const k of KEYS) labels[k] = D[k].stations.map(q => { const e = document.createElement("div"); e.className = "lb"; e.textContent = q.id; e.hidden = true; $("labels").append(e); return e; });
const caps = KEYS.map(() => { const e = document.createElement("div"); e.className = "cap"; e.innerHTML = "<hr><span></span>"; e.hidden = true; document.body.append(e); return e; });
const small = () => innerWidth <= 860, v3 = new THREE.Vector3(); let W = 1, H = 1, view = [];
function size() {
  W = innerWidth; H = innerHeight - 48; renderer.setSize(W, H); const cmp = tab === "compare";
  if (cmp) { const h = Math.round(H * (small() ? .3 : .42)); $("cmp").style.top = 48 + h + "px"; const L = small() ? 0 : W * .19, w = (W - L) / 3; view = KEYS.map((k, i) => ({ k, x: L + i * w, y: 0, w, h })); } else { const pw = small() ? 0 : 332, ph = small() ? H * .48 : 0; view = [{ k: tab, x: pw, y: 0, w: W - pw, h: H - ph }]; }
  const f = view.map(v => { const [x, y] = city[v.k].half; return Math.max(x / v.w, y / v.h) * (cmp ? 1.18 : 1.14); }), m = Math.max(...f); view.forEach((v, i) => v.kp = cmp && scale === "same" ? m : f[i]); for (const k of KEYS) { const s = city[k]; s.fly.visible = !cmp; for (const p of [s.st, s.pt, s.vl, s.ot]) if (p) p.material.uniforms.pr.value = renderer.getPixelRatio() * (cmp ? .55 : 1); s.scene.traverse(o => { if (o.isLineSegments2) { o.userData.w ||= o.material.linewidth; o.material.linewidth = o.userData.w * (cmp ? .6 : 1); } }); }      // km per pixel at zoom 1
}
function aim(v) { const a = v.w * v.kp, b = v.h * v.kp; cam.left = -a; cam.right = a; cam.top = b; cam.bottom = -b; cam.updateProjectionMatrix(); }
function frame(now) {
  requestAnimationFrame(frame); if (!view.length) return; const dt = Math.min(.1, (now - (frame.l || now)) / 1000); frame.l = now; const c = city.chengdu; if (tab === "chengdu" && c.play) { c.t = Math.min(300, c.t + dt * (c.t < 25 ? 2.2 : 16)); if (c.t >= 300) c.play = false; time(); }
  aim(view[0]); ctl.update(); renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); renderer.clear(); renderer.setScissorTest(true);
  for (const v of view) { if (!calm || !v.done) { fly(v.k, now); } aim(v); renderer.setViewport(v.x, H - v.y - v.h, v.w, v.h); renderer.setScissor(v.x, H - v.y - v.h, v.w, v.h); renderer.render(city[v.k].scene, cam); }
  for (const k of KEYS) labels[k].forEach((e, i) => { const on = tab === k; e.hidden = !on; if (!on) return; const [x, y] = px(view[0], D[k].stations[i].p); e.hidden = x < view[0].x || y > view[0].h; e.style.transform = `translate(${x}px,${y + 48 - 14}px) translate(-50%,-100%)`; });
  caps.forEach((e, i) => { const v = view[tab === "compare" ? i : 0]; e.hidden = tab !== "compare" && i > 0; if (e.hidden) return; const kpp = v.kp * 2 / cam.zoom, w = Math.min(120, v.w * .3) * kpp, n = [.1, .2, .5, 1, 2, 5, 10, 20, 50].filter(q => q <= w).pop() || .1; e.style.width = n / kpp + "px"; e.style.left = v.x + (tab === "compare" ? 12 : v.w - n / kpp - 24) + "px"; e.style.top = 48 + v.h - (tab === "compare" ? 28 : 40) + "px"; e.lastChild.textContent = n + " km"; });
}
const px = (v, p) => { v3.set(p[0] - city[v.k].off[0], p[1] - city[v.k].off[1], p[2]).applyMatrix4(cam.matrixWorldInverse); return [v.x + v.w / 2 + v3.x * cam.zoom / (v.kp * 2), v.y + v.h / 2 - v3.y * cam.zoom / (v.kp * 2)]; };
function go(t) {
  tab = [...KEYS, "compare"].includes(t) ? t : "compare"; const cmp = tab === "compare"; document.querySelectorAll("nav a").forEach(a => a.getAttribute("href") === "#" + tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")); $("panel").hidden = cmp; $("cmp").hidden = $("scale").hidden = !cmp; $("tip").style.display = "none";
  ctl.target.set(0, 0, 0); cam.position.copy(DIR).multiplyScalar(200); cam.zoom = 1; ctl.enablePan = !cmp; ctl.enableZoom = !cmp; const c = city.chengdu;
  if (cmp) { for (const k of KEYS) { const s = city[k]; s.layer = "routes"; if (s.d.modes) s.mode = s.d.modes.findIndex(m => m.planned); routes(k); } c.t = 30; c.play = false; villages(); } else { if (tab === "chengdu") { c.t = calm ? 30 : 0; c.play = !calm; } panel(tab); } size(); document.title = (cmp ? "Three cities" : NAME[tab]) + ": Drone Delivery";
}
document.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { scale = b.dataset.s; sc(); size(); }); const sc = () => document.querySelectorAll("[data-s]").forEach(b => b.setAttribute("aria-pressed", b.dataset.s === scale)); sc();
renderer.domElement.addEventListener("pointermove", e => {
  const T = $("tip"); if (e.buttons || tab === "compare") return T.style.display = "none"; const s = city[tab], d = s.d, X = e.clientX, Y = e.clientY - 48; let b = 13, t = ""; const near1 = (p, f) => { const [x, y] = px(view[0], p), q = Math.hypot(x - X, y - Y); if (q < b) { b = q; t = f(); } };
  if (d.rescue) { const q = d.rescue.scen[s.sc]; s.vlp.forEach((p, i) => q.p[i] > 0 && near1(p, () => `${near(d.pres[i])} residents\nDrone: ${s.set.t[i] == null ? "out of range" : Math.round(s.set.t[i]) + " min"}\nOn foot: ${q.foot[i]} min\nCut off in ${Math.round(q.p[i] * 100)}% of runs`)); }
  if (s.ptp) s.ptp.forEach((p, i) => near1(p, () => `Pickup point\n${near(d.pres[i])} residents nearby`)); d.stations.forEach(q => near1(q.p, () => `${q.id}: ${q.name}` + (q.km ? `\nAverage route ${q.km} km` : "") + (q.points ? `\n${q.points} pickup points` : "")));
  T.style.display = t ? "block" : "none"; T.textContent = t; T.style.left = Math.min(X + 14, innerWidth - 230) + "px"; T.style.top = Math.min(e.clientY + 14, innerHeight - 90) + "px";
});
renderer.domElement.addEventListener("pointerleave", () => $("tip").style.display = "none");
table(); addEventListener("resize", size); addEventListener("hashchange", () => go(location.hash.slice(1))); go(location.hash.slice(1)); requestAnimationFrame(frame); window.__c = { city, go, time, view: () => view, cam, renderer };
})();
