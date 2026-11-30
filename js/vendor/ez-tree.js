// Geometry-only extract of EZ-Tree 1.1.0 (https://github.com/dgreenheck/ez-tree), MIT License,
// Copyright (c) 2024 Daniel Greenheck. Kept: the seeded RNG and the branch / leaf generation of src/lib/tree.js, unchanged
// in behaviour except the branch uv's v (see below); dropped: presets, trellis, textures, materials and the wind shader (the page makes its own materials).
//
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
// documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
// rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
// persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice
// and this permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
// COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import * as THREE from 'three';

class RNG {
  constructor(seed) {
    this.mask = 0xffffffff;
    this.m_w = (123456789 + seed) & this.mask;
    this.m_z = (987654321 - seed) & this.mask;
  }
  random(max = 1, min = 0) {
    this.m_z = (36969 * (this.m_z & 65535) + (this.m_z >> 16)) & this.mask;
    this.m_w = (18000 * (this.m_w & 65535) + (this.m_w >> 16)) & this.mask;
    let result = ((this.m_z << 16) + (this.m_w & 65535)) >>> 0;
    result /= 4294967296;
    return (max - min) * result + min;
  }
}

class Branch {
  constructor(origin, orientation, length, radius, level, sectionCount, segmentCount) {
    this.origin = origin.clone();
    this.orientation = orientation.clone();
    this.length = length;
    this.radius = radius;
    this.level = level;
    this.sectionCount = sectionCount;
    this.segmentCount = segmentCount;
  }
}

// o: { seed, type: 'deciduous' | 'evergreen', branch: { levels, angle, children, force, gnarliness, length, radius,
// sections, segments, start, taper, twist }, leaves: { billboard: 'single' | 'double', angle, count, start, size,
// sizeVariance } } (same fields as EZ-Tree's TreeOptions). Returns { branches, leaves } BufferGeometries; the branch
// uv runs 0..1 around and with the length along, the leaf quads have uv 0..1 with v = 0 at the stem.
export function generateTree(o) {
  const B = { verts: [], normals: [], indices: [], uvs: [] }, L = { verts: [], normals: [], indices: [], uvs: [] };
  const rng = new RNG(o.seed), queue = [];
  queue.push(new Branch(new THREE.Vector3(), new THREE.Euler(), o.branch.length[0], o.branch.radius[0], 0,
    o.branch.sections[0], o.branch.segments[0]));

  const leaf = (origin, orientation) => {
    let i = L.verts.length / 3;
    const size = o.leaves.size * (1 + rng.random(o.leaves.sizeVariance, -o.leaves.sizeVariance)), W = size, H = size;
    const quad = rot => {
      const v = [new THREE.Vector3(-W / 2, H, 0), new THREE.Vector3(-W / 2, 0, 0), new THREE.Vector3(W / 2, 0, 0), new THREE.Vector3(W / 2, H, 0)]
        .map(p => p.applyEuler(new THREE.Euler(0, rot, 0)).applyEuler(orientation).add(origin));
      for (const p of v) L.verts.push(p.x, p.y, p.z);
      const n = new THREE.Vector3(0, 0, 1).applyEuler(orientation);
      for (let k = 0; k < 4; k++) L.normals.push(n.x, n.y, n.z);
      L.uvs.push(0, 1, 0, 0, 1, 0, 1, 1);
      L.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
      i += 4;
    };
    quad(0);
    if (o.leaves.billboard === 'double') quad(Math.PI / 2);
  };

  const sample = (sections, t) => { // origin, orientation, radius at fraction t along a branch's sections
    const idx = Math.floor(t * (sections.length - 1)), a = sections[idx], b = idx === sections.length - 1 ? a : sections[idx + 1];
    const alpha = (t - idx / (sections.length - 1)) / (1 / (sections.length - 1));
    const qA = new THREE.Quaternion().setFromEuler(a.orientation), qB = new THREE.Quaternion().setFromEuler(b.orientation);
    return { origin: new THREE.Vector3().lerpVectors(a.origin, b.origin, alpha), radius: (1 - alpha) * a.radius + alpha * b.radius,
      orientation: new THREE.Euler().setFromQuaternion(qB.slerp(qA, alpha)) };
  };
  const childOrientation = (parent, angleDeg, radialAngle) => {
    const q1 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angleDeg / (180 / Math.PI));
    const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), radialAngle);
    const q3 = new THREE.Quaternion().setFromEuler(parent);
    return new THREE.Euler().setFromQuaternion(q3.multiply(q2.multiply(q1)));
  };

  while (queue.length) {
    const br = queue.shift(), indexOffset = B.verts.length / 3;
    // (added: branches above o.branch.barkLevels are only walked for their leaves, no bark is built for them)
    const bark = br.level <= (o.branch.barkLevels ?? o.branch.levels);
    let orient = br.orientation.clone();
    const origin = br.origin.clone();
    const sectionLength = br.length / br.sectionCount / (o.type === 'Deciduous' ? o.branch.levels - 1 : 1); // (sic, as upstream)
    const sections = [];
    for (let i = 0; i <= br.sectionCount; i++) {
      let r = br.radius;
      if (i === br.sectionCount && br.level === o.branch.levels) r = 0.001;
      else if (o.type === 'deciduous') r *= 1 - o.branch.taper[br.level] * (i / br.sectionCount);
      else r *= 1 - i / br.sectionCount;
      let first;
      for (let j = 0; j < br.segmentCount; j++) {
        const a = 2 * Math.PI * j / br.segmentCount;
        const vtx = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(r).applyEuler(orient).add(origin);
        const nrm = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).applyEuler(orient).normalize();
        // (changed from upstream's v = 0 / 1 per section: v runs with the length, one unit per 4π r of the branch's
        // base radius, so a 1:2 texture keeps its aspect around and along the branch)
        const uv = [j / br.segmentCount, i * sectionLength / (4 * Math.PI * br.radius)];
        if (bark) { B.verts.push(vtx.x, vtx.y, vtx.z); B.normals.push(nrm.x, nrm.y, nrm.z); B.uvs.push(...uv); }
        if (j === 0) first = { vtx, nrm, uv };
      }
      if (bark) { B.verts.push(first.vtx.x, first.vtx.y, first.vtx.z); B.normals.push(first.nrm.x, first.nrm.y, first.nrm.z); B.uvs.push(1, first.uv[1]); }
      sections.push({ origin: origin.clone(), orientation: orient.clone(), radius: r });
      origin.add(new THREE.Vector3(0, sectionLength, 0).applyEuler(orient));
      const g = Math.max(1, 1 / Math.sqrt(r)) * o.branch.gnarliness[br.level];
      orient.x += rng.random(g, -g);
      orient.z += rng.random(g, -g);
      const qS = new THREE.Quaternion().setFromEuler(orient);
      const qT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.branch.twist[br.level]);
      const qF = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().copy(o.branch.force.direction));
      qS.multiply(qT);
      qS.rotateTowards(qF, o.branch.force.strength / r);
      orient.setFromQuaternion(qS);
    }
    const N = br.segmentCount + 1;
    if (bark) for (let i = 0; i < br.sectionCount; i++) for (let j = 0; j < br.segmentCount; j++) {
      const v1 = indexOffset + i * N + j, v2 = v1 + 1, v3 = v1 + N, v4 = v2 + N;
      B.indices.push(v1, v3, v2, v2, v3, v4);
    }
    if (o.type === 'deciduous') {
      const last = sections[sections.length - 1];
      if (br.level < o.branch.levels) queue.push(new Branch(last.origin, last.orientation, o.branch.length[br.level + 1], last.radius,
        br.level + 1, br.sectionCount, br.segmentCount));
      else leaf(last.origin, last.orientation);
    }
    if (br.level === o.branch.levels) {
      const off = rng.random();
      for (let i = 0; i < o.leaves.count; i++) {
        const s = sample(sections, rng.random(1, o.leaves.start));
        leaf(s.origin, childOrientation(s.orientation, o.leaves.angle, 2 * Math.PI * (off + i / o.leaves.count)));
      }
    } else if (br.level < o.branch.levels) {
      const off = rng.random(), level = br.level + 1, count = o.branch.children[br.level];
      for (let i = 0; i < count; i++) {
        const t = rng.random(1, o.branch.start[level]), s = sample(sections, t);
        queue.push(new Branch(s.origin, childOrientation(s.orientation, o.branch.angle[level], 2 * Math.PI * (off + i / count)),
          o.branch.length[level] * (o.type === 'evergreen' ? 1 - t : 1), o.branch.radius[level] * s.radius, level,
          o.branch.sections[level], o.branch.segments[level]));
      }
    }
  }
  const geo = (S, n) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(S.verts, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(S.normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(S.uvs, 2));
    g.setIndex(S.indices);
    return g;
  };
  return { branches: geo(B), leaves: geo(L) };
}
