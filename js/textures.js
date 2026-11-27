// Procedural material textures drawn on canvas (no downloaded assets).
// Each texture covers `size` metres of real world; materials sample them in world space (triplanar).
import * as THREE from 'three';

let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const jitter = (c, amt) => {
  const col = new THREE.Color(c); const hsl = {}; col.getHSL(hsl);
  col.setHSL(hsl.h + (rnd() - 0.5) * amt * 0.08, Math.min(1, Math.max(0, hsl.s + (rnd() - 0.5) * amt * 0.3)), Math.min(1, Math.max(0, hsl.l + (rnd() - 0.5) * amt * 0.25)));
  return '#' + col.getHexString();
};
function speckle(ctx, w, h, n, alpha, light = false) {
  for (let i = 0; i < n; i++) {
    const v = light ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${rnd() * alpha})`;
    const s = 1 + rnd() * 2.2;
    ctx.fillRect(rnd() * w, rnd() * h, s, s);
  }
}
function canvasTex(px, draw, renderer, s = 7) {
  seed = s;
  const c = document.createElement('canvas'); c.width = c.height = px;
  const ctx = c.getContext('2d');
  draw(ctx, px);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.generateMipmaps = true;
  return t;
}

export function makeTextures(renderer) {
  const T = {};
  // ---- brick: running bond, 240 x 53 mm + 10 mm joints; tile = 2.0 m
  const brick = (base, mortar, s) => canvasTex(1024, (ctx, W) => {
    ctx.fillStyle = mortar; ctx.fillRect(0, 0, W, W);
    const m = W / 2.0, bw = 0.25 * m, bh = 0.063 * m, j = 0.010 * m;
    for (let row = 0, y = 0; y < W; row++, y += bh) {
      const off = (row % 2) * bw / 2;
      for (let x = -bw; x < W + bw; x += bw) {
        ctx.fillStyle = jitter(base, 1.4);
        ctx.fillRect(x + off + j / 2, y + j / 2, bw - j, bh - j);
      }
    }
    speckle(ctx, W, W, 9000, 0.10); speckle(ctx, W, W, 3000, 0.08, true);
  }, renderer, s);
  T.brickRed = { map: brick('#8d4a36', '#b9ab9a', 3), size: 2.0 };
  T.brickGrey = { map: brick('#6f7275', '#c3bdb2', 5), size: 2.0 };
  // Nanjing Republic-era blue-grey brick (青砖): dark bricks, mortar only slightly lighter
  T.brickQing = { map: brick('#5c6064', '#7e807e', 9), size: 2.0 };

  // ---- fair-faced concrete with formwork joints and tie holes; tile = 3.6 m
  const concrete = (base, s, joint = 0.35, holes = 0.55) => canvasTex(1024, (ctx, W) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, W);
    const m = W / 3.6;
    for (let py = 0; py < 4; py++) for (let px = 0; px < 2; px++) {
      ctx.fillStyle = jitter(base, 0.3);
      ctx.fillRect(px * 1.8 * m, py * 0.9 * m, 1.8 * m, 0.9 * m);
    }
    speckle(ctx, W, W, 14000, 0.06); speckle(ctx, W, W, 6000, 0.08, true);
    ctx.strokeStyle = `rgba(80,76,70,${joint})`; ctx.lineWidth = 2;
    for (let i = 0; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 1.8 * m, 0); ctx.lineTo(i * 1.8 * m, W); ctx.stroke(); }
    for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(0, i * 0.9 * m); ctx.lineTo(W, i * 0.9 * m); ctx.stroke(); }
    ctx.fillStyle = `rgba(60,58,55,${holes})`;
    for (let x = 0.225; x < 3.6; x += 0.45) for (let y = 0.225; y < 3.6; y += 0.45) {
      ctx.beginPath(); ctx.arc(x * m, y * m, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  }, renderer, s);
  T.concrete = { size: 3.6, map: concrete('#bdb8b0', 11) };
  T.whiteConcrete = { size: 3.6, map: concrete('#e6e4df', 47, 0.18, 0.3) }; // new hotel / art center / museum

  // ---- city sidewalk: small grey stone pavers 300 x 300 in stack bond; tile = 3.6 m
  T.sidewalkTile = { size: 3.6, map: canvasTex(1024, (ctx, W) => {
    ctx.fillStyle = '#a8a49b'; ctx.fillRect(0, 0, W, W);
    const m = W / 3.6, s = 0.3 * m, j = 0.008 * m;
    for (let y = 0; y < W; y += s) for (let x = 0; x < W; x += s) {
      ctx.fillStyle = jitter('#cbc7be', 0.5); // light stone, clearly lighter than the asphalt
      ctx.fillRect(x + j / 2, y + j / 2, s - j, s - j);
    }
    speckle(ctx, W, W, 14000, 0.08); speckle(ctx, W, W, 5000, 0.06, true);
  }, renderer, 53) };

  // ---- light stone paving, stretcher slabs 600 x 300; tile = 3.6 m
  const paving = (base, joint, s) => canvasTex(1024, (ctx, W) => {
    ctx.fillStyle = joint; ctx.fillRect(0, 0, W, W);
    const m = W / 3.6, sw = 0.6 * m, sh = 0.3 * m, j = 0.012 * m;
    for (let row = 0, y = 0; y < W; row++, y += sh) {
      const off = (row % 2) * sw / 2;
      for (let x = -sw; x < W + sw; x += sw) {
        ctx.fillStyle = jitter(base, 0.6);
        ctx.fillRect(x + off + j / 2, y + j / 2, sw - j, sh - j);
      }
    }
    speckle(ctx, W, W, 12000, 0.06);
  }, renderer, s);
  T.paving = { map: paving('#cfc9be', '#a9a397', 13), size: 3.6 };
  T.sidewalk = { map: paving('#d9d5cc', '#b4afa5', 17), size: 3.6 };

  // ---- asphalt; tile = 8 m
  T.asphalt = { size: 8, map: canvasTex(512, (ctx, W) => {
    ctx.fillStyle = '#6e6d6a'; ctx.fillRect(0, 0, W, W);
    speckle(ctx, W, W, 16000, 0.14); speckle(ctx, W, W, 9000, 0.10, true);
  }, renderer, 19) };

  // ---- grass / sedum; tile = 4 m
  T.grass = { size: 4, map: canvasTex(512, (ctx, W) => {
    ctx.fillStyle = '#5f8a3c'; ctx.fillRect(0, 0, W, W);
    for (let i = 0; i < 12000; i++) {
      ctx.fillStyle = jitter(['#5f8a3c', '#77a04a', '#4d7533', '#8eac55'][i % 4], 1.2);
      ctx.fillRect(rnd() * W, rnd() * W, 2 + rnd() * 3, 2 + rnd() * 3);
    }
  }, renderer, 23) };

  // ---- clay roof tiles (dark grey), ridges every 0.2 m; tile = 2 m
  T.roofTile = { size: 2, map: canvasTex(512, (ctx, W) => {
    const m = W / 2;
    for (let y = 0; y < W; y += 0.2 * m) {
      const g = ctx.createLinearGradient(0, y, 0, y + 0.2 * m);
      g.addColorStop(0, '#5d6064'); g.addColorStop(0.7, '#4a4d51'); g.addColorStop(1, '#34363a');
      ctx.fillStyle = g; ctx.fillRect(0, y, W, 0.2 * m);
    }
    speckle(ctx, W, W, 6000, 0.15);
  }, renderer, 29) };

  // ---- flat roof membrane / gravel; tile = 6 m
  T.roofFlat = { size: 6, map: canvasTex(512, (ctx, W) => {
    ctx.fillStyle = '#c4c0b8'; ctx.fillRect(0, 0, W, W);
    speckle(ctx, W, W, 14000, 0.14); speckle(ctx, W, W, 8000, 0.12, true);
  }, renderer, 31) };

  // ---- perforated aluminium; tile = 1.2 m
  T.perforated = { size: 1.2, map: canvasTex(512, (ctx, W) => {
    ctx.fillStyle = '#c9cacb'; ctx.fillRect(0, 0, W, W);
    ctx.fillStyle = 'rgba(40,42,45,.55)';
    const step = W / 24;
    for (let x = 0; x < 24; x++) for (let y = 0; y < 24; y++) {
      ctx.beginPath(); ctx.arc((x + 0.5 + (y % 2) * 0.5) * step, (y + 0.5) * step, step * 0.22, 0, Math.PI * 2); ctx.fill();
    }
  }, renderer, 37) };

  // ---- generic city facade: light wall (tinted by vertex colour) with window bands; tile = 6.6 m x 6.4 m (2 bays x 2 floors)
  T.facade = { size: 6.4, map: canvasTex(512, (ctx, W) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, W);
    speckle(ctx, W, W, 4000, 0.05);
    const m = W / 6.4;
    for (let bx = 0; bx < 2; bx++) for (let fy = 0; fy < 2; fy++) {
      const x = bx * 3.2 * m + 0.8 * m, y = fy * 3.2 * m + 0.9 * m;
      const g = ctx.createLinearGradient(0, y, 0, y + 1.6 * m);
      g.addColorStop(0, '#7d8994'); g.addColorStop(1, '#56606a');
      ctx.fillStyle = g; ctx.fillRect(x, y, 1.6 * m, 1.6 * m);
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x, y, 1.6 * m, 0.25 * m);
    }
  }, renderer, 41) };

  // ---- plain light wall (white render) and a flat white for tinted-by-vertex tops
  T.plaster = { size: 4, map: canvasTex(256, (ctx, W) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, W); speckle(ctx, W, W, 2500, 0.05);
  }, renderer, 43) };
  return T;
}
