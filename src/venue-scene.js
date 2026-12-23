import * as THREE from 'three';
import { tierArcs, tierContainsAngle, tierHeightOffset, bowlInset } from './venue-layout.js';

// All dimensions are metres. The published 230 × 170 × 68 m interior is the
// outer envelope; individual tier profiles remain estimates.
export function createVenue(canvas, tiers, sections) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  const scene = new THREE.Scene();
  // Bright, daylight-lit indoor dome: a light neutral sky and soft fog keep the
  // interior airy and high-key, matching the reference venue's open feel.
  scene.background = new THREE.Color(0x5c666e);
  scene.fog = new THREE.FogExp2(0x5c666e, .0015);
  const camera = new THREE.PerspectiveCamera(70, 1, .08, 500);
  scene.add(new THREE.HemisphereLight(0xf3f8fa, 0x586169, 2.7));
  const light = new THREE.DirectionalLight(0xfff7e4, 2.1);
  light.position.set(-45, 62, 30); scene.add(light);
  const farLight = new THREE.DirectionalLight(0xc4ddec, 1.35);
  farLight.position.set(35, 55, -65); scene.add(farLight);
  const mat = (color, roughness = 1, side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ color, roughness, side });
  const dark = mat(0x20272a), concrete = mat(0xccd0d1), dirt = mat(0xa26644), white = mat(0xeeeee6), metal = mat(0x8e999e, .6);
  const turfCanvas = document.createElement('canvas'); turfCanvas.width = turfCanvas.height = 256;
  const turfContext = turfCanvas.getContext('2d'), turfPixels = turfContext.createImageData(256, 256);
  for (let y = 0; y < 256; y++)for (let x = 0; x < 256; x++) {
    const noise = (((x * 73 + y * 151) ^ (x * y * 17)) % 9) - 4;
    const stripe = Math.sin(y * Math.PI / 32) * 1.2;
    const pixel = (y * 256 + x) * 4;
    turfPixels.data[pixel] = 80 + noise + stripe;
    turfPixels.data[pixel + 1] = 141 + noise + stripe;
    turfPixels.data[pixel + 2] = 69 + noise + stripe;
    turfPixels.data[pixel + 3] = 255;
  }
  turfContext.putImageData(turfPixels, 0, 0);
  const turfTexture = new THREE.CanvasTexture(turfCanvas); turfTexture.colorSpace = THREE.SRGBColorSpace;
  turfTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const grass = new THREE.MeshBasicMaterial({ map: turfTexture, side: THREE.DoubleSide, toneMapped: false });
  function turfUv(geometry) {
    const positions = geometry.getAttribute('position'), uv = [];
    for (let i = 0; i < positions.count; i++)uv.push((positions.getX(i) + 64) / 128, (positions.getY(i) + 74) / 144);
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return geometry;
  }
  const railMaterial = mat(0x1b2024, .72);
  // mesh/box/line/ribbon add to currentParent; temporarily repoint it to group
  // the playing field so the whole diamond can be offset in one place.
  let currentParent = scene;
  function mesh(geometry, material, x = 0, y = 0, z = 0) { const object = new THREE.Mesh(geometry, material); object.position.set(x, y, z); currentParent.add(object); return object; }
  function box(w, h, d, material, x, y, z) { return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z); }
  function line(points, material, radius = .07) { const result = []; for (let i = 1; i < points.length; i++) { const a = new THREE.Vector3(...points[i - 1]), b = new THREE.Vector3(...points[i]), d = b.clone().sub(a); const m = mesh(new THREE.CylinderGeometry(radius, radius, d.length(), 5), material, ...a.clone().add(b).multiplyScalar(.5).toArray()); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); result.push(m); } return result; }
  function arcRail(rx, rz, y, material, from, to, tierId) {
    const span = to - from, segments = Math.max(8, Math.ceil(span * 96 / (Math.PI * 2)));
    const points = Array.from({ length: segments + 1 }, (_, j) => {
      const angle = from + span * j / segments;
      return ringPoint(angle, rx, rz, y + tierHeightOffset(tierId, angle));
    });
    return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false), segments * 2, .055, 5, false), material);
  }
  const ringPoint = (angle, rx, rz, y) => {
    const inset = bowlInset(angle, y);
    return new THREE.Vector3(Math.sin(angle) * rx + inset.x, y, Math.cos(angle) * rz - 7 + inset.z);
  };
  const tierSeatLift = tierId => tierId === 'L3' ? 0.7 : 0;
  // Schematic urban surroundings give the exterior view scale and context.
  // Street and building positions are illustrative, not survey coordinates.
  const streets = new THREE.Group(); scene.add(streets);
  const outside = (geometry, material, x = 0, y = 0, z = 0) => { const object = new THREE.Mesh(geometry, material); object.position.set(x, y, z); streets.add(object); return object; };
  const outsideBox = (w, h, d, material, x, y, z) => outside(new THREE.BoxGeometry(w, h, d), material, x, y, z);
  const pavement = mat(0x59636a), road = mat(0x283039), lane = new THREE.MeshBasicMaterial({ color: 0xb0b4aa }), treeGreen = mat(0x385745), treeTrunk = mat(0x675b49);
  outsideBox(460, .2, 490, mat(0x3a4649), 0, -1.15, -7);
  for (const x of [-133, 133]) {
    outsideBox(27, .12, 480, road, x, -.91, -7);
    outsideBox(4, .13, 480, pavement, x - 18, -.83, -7);
    outsideBox(4, .13, 480, pavement, x + 18, -.83, -7);
    for (let z = -225; z <= 215; z += 20)outsideBox(.23, .02, 9, lane, x, -.83, z);
  }
  for (const z of [-155, 141]) {
    outsideBox(440, .12, 27, road, 0, -.9, z);
    outsideBox(440, .13, 4, pavement, 0, -.82, z - 18);
    outsideBox(440, .13, 4, pavement, 0, -.82, z + 18);
    for (let x = -210; x <= 210; x += 20)outsideBox(9, .02, .23, lane, x, -.82, z);
  }
  const buildingColors = [0x50616a, 0x56636c, 0x46545d, 0x647079, 0x4c5c63];
  const windowMaterial = new THREE.MeshBasicMaterial({ color: 0x9bb2b4 });
  const addBuilding = (x, z, w, d, h, index) => {
    outsideBox(w, h, d, mat(buildingColors[index % buildingColors.length]), x, h / 2 - .72, z);
    outsideBox(w * .72, .35, d * .67, pavement, x, h - .5, z);
    for (let floor = 3; floor < h - 2; floor += 3.6) {
      outsideBox(w * .75, .38, .06, windowMaterial, x, floor, z + d / 2 + .04);
      outsideBox(w * .75, .38, .06, windowMaterial, x, floor, z - d / 2 - .04);
    }
  };
  for (let i = 0; i < 5; i++)for (const side of [-1, 1]) addBuilding(side * 188, -183 + i * 86, 25 + (i % 2) * 7, 48, 19 + (i * 11) % 25, i + (side + 1) * 3);
  for (let i = 0; i < 5; i++)for (const side of [-1, 1]) addBuilding(-172 + i * 86, side === -1 ? -216 : 202, 41, 29, 16 + (i * 9) % 27, i + (side + 1) * 4);
  for (const x of [-112, 112]) for (let z = -118; z <= 104; z += 37) {
    outside(new THREE.CylinderGeometry(.17, .21, 5, 6), treeTrunk, x, 1.65, z);
    outside(new THREE.SphereGeometry(2.1, 7, 6), treeGreen, x, 5, z);
  }
  for (const x of [-148, 148]) for (let z = -110; z <= 100; z += 53) {
    outside(new THREE.CylinderGeometry(.1, .12, 8, 6), metal, x, 3.1, z);
    outsideBox(2, .17, .65, new THREE.MeshBasicMaterial({ color: 0xdbe4d7 }), x, 7.2, z);
  }
  function ribbon(innerX, innerZ, outerX, outerZ, y0, y1, material, from = 0, to = Math.PI * 2, segments = 128, heightOffset = () => 0) {
    const verts = [], indices = [];
    for (let i = 0; i <= segments; i++) { const a = from + (to - from) * i / segments, offset = heightOffset(a); const p = ringPoint(a, innerX, innerZ, y0 + offset), q = ringPoint(a, outerX, outerZ, y1 + offset); verts.push(...p.toArray(), ...q.toArray()); if (i < segments) { const n = i * 2; indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setIndex(indices); g.computeVertexNormals(); return mesh(g, material);
  }
  function tierEndWall(tier, angle, material, rowCount = 8) {
    const base = tier.height + tierSeatLift(tier.id) + tierHeightOffset(tier.id, angle);
    const outerRx = tier.rx + rowCount * .66 + .72, outerRz = tier.rz + rowCount * .71 + .78;
    const vertices = [
      ringPoint(angle, tier.rx, tier.rz, base - 2),
      ringPoint(angle, tier.rx, tier.rz, base + .72),
      ringPoint(angle, outerRx, outerRz, base + rowCount * .72 + .72),
      ringPoint(angle, outerRx, outerRz, base - 2),
    ];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flatMap(point => point.toArray()), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]); geometry.computeVertexNormals();
    mesh(geometry, material);
  }
  // Preserve the supplied photo's alternating ivory/charcoal seat model.
  const chairMaterials = [mat(0xd6d8d3, .84), mat(0x41464a, .85), new THREE.MeshBasicMaterial({ color: 0xd1d3d5, toneMapped: false }), mat(0x93999b, .84)];
  const plaqueMaterial = mat(0xe8e6da, .9);
  function combine(geometries) {
    const positions = [], normals = [], indices = []; let offset = 0;
    for (const geometry of geometries) {
      const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal'), index = geometry.getIndex();
      for (let i = 0; i < p.count; i++) { positions.push(p.getX(i), p.getY(i), p.getZ(i)); normals.push(n.getX(i), n.getY(i), n.getZ(i)); }
      for (let i = 0; i < index.count; i++)indices.push(index.getX(i) + offset);
      offset += p.count; geometry.dispose();
    }
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    result.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    result.setIndex(indices); return result;
  }
  const backShape = new THREE.Shape();
  backShape.moveTo(-.25, 0); backShape.lineTo(.25, 0); backShape.quadraticCurveTo(.31, 0, .31, .08);
  backShape.lineTo(.31, .69); backShape.quadraticCurveTo(.31, .79, .2, .79);
  backShape.lineTo(-.2, .79); backShape.quadraticCurveTo(-.31, .79, -.31, .69);
  backShape.lineTo(-.31, .08); backShape.quadraticCurveTo(-.31, 0, -.25, 0);
  const chairBack = new THREE.ExtrudeGeometry(backShape, { depth: .11, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 2, curveSegments: 4 });
  chairBack.translate(0, .31, .18);
  const chairPan = new THREE.BoxGeometry(.6, .12, .48); chairPan.translate(0, .4, -.14);
  const chairArms = combine([-1, 1].map(side => {
    const g = new THREE.BoxGeometry(.1, .1, .58); g.translate(side * .35, .58, -.06); return g;
  }));
  const chairPosts = combine([-1, 1].map(side => {
    const g = new THREE.BoxGeometry(.10, .38, .12); g.translate(side * .35, .19, .12); return g;
  }));
  const chairPlaque = new THREE.BoxGeometry(.16, .105, .016); chairPlaque.translate(0, 1.01, .345);
  const chairParts = [chairBack, chairPan, chairArms, chairPosts];
  // Big staircase vomitories only at a handful of real stair sections
  // (B1: between 111|110 and 115|116; L2: between 211|210 and 215|216).
  // Other section edges are simple colour dividers, not aisles, so the deck
  // doesn't read as a mess of stripes.
  const stairSections = { B1: ['111', '115'], L2: ['211', '215'], L3: ['304', '308', '312', '316'], L4: ['404', '408', '412', '416'], L5: ['505', '509', '513'] };
  const boundaryByTier = {};
  for (const s of sections) {
    const stairs = stairSections[s.tier.id];
    if (!stairs || !stairs.includes(s.id)) continue;
    (boundaryByTier[s.tier.id] || (boundaryByTier[s.tier.id] = new Set())).add(s.angle - s.halfAngle);
    boundaryByTier[s.tier.id].add(s.angle + s.halfAngle);
  }
  const l3SuiteLimit = 45;
  const inAisleDeg = (tierId, aDeg) => { const tb = boundaryByTier[tierId]; return tb ? [...tb].some(b => Math.abs(((aDeg - b) % 360 + 540) % 360 - 180) < (['L3', 'L4', 'L5'].includes(tierId) ? 1.4 : .6)) : false; };
  const stairAngles = sections.filter(section => section.tier.id === 'B1' && ['111', '115'].includes(section.id)).map(section => section.angle);
  const inStairOpening = (angle, radius) => stairAngles.some(center => Math.abs(((angle * 180 / Math.PI - center + 540) % 360) - 180) < Math.asin(3.1 / radius) * 180 / Math.PI);
  // Keep the opening within the lower seating bank rather than extending it
  // into the field, while preserving the original rear row.
  const recessedVoidFrontRow = 0, recessedVoidRows = 8;
  const cheerGapFrom = 59, cheerGapTo = 61.5, cheerGapRows = 3;
  const inCheerBay = a => { const d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI; return d >= 22.9 && d <= 59; };
  const b1FanLimit = row => THREE.MathUtils.clamp(83 + (row + 6) * 17 / 17, 83, 100);
  const aisleMat = mat(0x363d43, .92, THREE.DoubleSide), railBarrierMat = mat(0x20262b, .85, THREE.DoubleSide), railCapMat = mat(0x303338, .6);
  const screenBayArcs = [[102, 110], [120, 240], [250, 258]].map(([from, to]) => [from * Math.PI / 180, to * Math.PI / 180]);
  const inScreenBay = degrees => { const angle = ((degrees % 360) + 360) % 360; return (angle > 109 && angle < 121) || (angle > 239 && angle < 251); };
  const splitAtScreenBays = arcs => arcs.flatMap(([from, to]) => from > Math.PI / 2 ? screenBayArcs : [[from, to]]);
  const splitL3Outfield = arcs => arcs.flatMap(([from, to]) => from > Math.PI / 2 ? [[120 * Math.PI / 180, 240 * Math.PI / 180]] : [[from, to]]);
  const upperRailGlass = new THREE.MeshStandardMaterial({ color: 0x74868c, roughness: .32, metalness: .18, transparent: true, opacity: .42, side: THREE.DoubleSide, depthWrite: false });
  const seatHash = (j, r, t) => {
    let value = Math.imul(j + 1, 0x9e3779b1) ^ Math.imul(r + 1, 0x85ebca6b) ^ Math.imul(t + 1, 0xc2b2ae35);
    value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
    value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
    return (value ^ (value >>> 16)) >>> 0;
  };
  // Substructure and five stepped seating decks.
  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t];
    const arcs = tierArcs[tier.id].map(([from, to]) => [from * Math.PI / 180, to * Math.PI / 180]);
    const offset = angle => tierHeightOffset(tier.id, angle);
    const boundaries = [...(boundaryByTier[tier.id] || [])];
    const fascia = mat(t === 0 ? 0xcfd3d4 : t === 1 ? 0xd6d9da : 0xdcdfe0, 1, THREE.DoubleSide);
    const seatDeck = mat(0xe6e8e7, 1, THREE.DoubleSide);
    const upperAisle = mat(0xaeb3b5, 1, THREE.DoubleSide);
    const upperOutfieldDeck = new THREE.MeshBasicMaterial({ color: 0xc4c8ca, side: THREE.DoubleSide, toneMapped: false });
    const upperOutfieldRiser = new THREE.MeshBasicMaterial({ color: 0xb3b9bd, side: THREE.DoubleSide, toneMapped: false });
    const rowCount = tier.id === 'L4' || tier.id === 'L5' ? 10 : 8;
    const totalRows = tier.id === 'L2' ? 14 : tier.id === 'B1' ? 12 : rowCount;
    const b1InnerTaper = a => { const d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI; return d >= 80 ? 0 : Math.cos(d / 80 * Math.PI / 2); };
    const b1Point = (r, a, dr = 0, dz = 0, dy = 0) => {
      const tIn = r < 0 ? b1InnerTaper(a) : 0;
      const rx = tier.rx + (r < 0 ? r * .78 * tIn : r * .66) + dr;
      const rz = tier.rz + (r < 0 ? r * 1.15 * tIn : r * .71) + dz;
      const baseOff = offset(a);
      const isHome = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI <= 14;
      const y = isHome ? .35 + (r + 6) * .504 + baseOff * (r < 0 ? (r + 6) / 6 : 1) + dy : r < 0 ? .35 + (r + 6) * (.65 / 6) + baseOff * ((r + 6) / 6) + dy : tier.height + tierSeatLift(tier.id) + r * .72 + baseOff + dy;
      return ringPoint(a, rx, rz, y);
    };
    const customRibbon = (from, to, segments, matFront, matTop, r) => {
      const vF = [], iF = [], vT = [], iT = [];
      for (let i = 0; i <= segments; i++) {
        const a = from + (to - from) * i / segments;
        const stepDy = from >= -15 * Math.PI / 180 && to <= 15 * Math.PI / 180 ? .504 : .22;
        const p0 = b1Point(r, a, 0, 0, 0), p1 = b1Point(r, a, .72, .78, stepDy);
        const q0 = b1Point(r, a, .03, .03, stepDy), q1 = b1Point(r, a, .62, .67, stepDy);
        vF.push(...p0.toArray(), ...p1.toArray()); vT.push(...q0.toArray(), ...q1.toArray());
        if (i < segments) { const n = i * 2; iF.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); iT.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
      }
      for (const [verts, indices, material] of [[vF, iF, matFront], [vT, iT, matTop]]) {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setIndex(indices); g.computeVertexNormals(); mesh(g, material);
      }
    };
    if (tier.id === 'B1') {
      for (let r = -6; r < 0; r++) {
        const limit = b1FanLimit(r);
        for (const [from, to] of [[-limit, -cheerGapTo], [-cheerGapFrom, -22], [-14, 14], [22, cheerGapFrom], [cheerGapTo, limit]].map(([s, e]) => [s * Math.PI / 180, e * Math.PI / 180])) {
          const seg = Math.max(8, Math.ceil((to - from) * 128 / (Math.PI * 2)));
          customRibbon(from, to, seg, fascia, seatDeck, r);
        }
      }
    }
    for (let r = 0; r < totalRows; r++) {
      const rx = tier.rx + r * .66, rz = tier.rz + r * .71;
      const fan = tier.id === 'B1' ? b1FanLimit(r) : 100;
      const deckArcs = tier.id === 'L3' ? (r >= 3 ? [[-100, -l3SuiteLimit], [l3SuiteLimit, 100]].map(([s, e]) => [s * Math.PI / 180, e * Math.PI / 180]) : splitL3Outfield(arcs)) : tier.id === 'L2' ? splitAtScreenBays(arcs) : tier.id === 'B1' ? (r < cheerGapRows ? [[-fan, -cheerGapTo], [-cheerGapFrom, -22], [-14, 14], [22, cheerGapFrom], [cheerGapTo, fan], [100, 260]] : r < recessedVoidRows ? [[-fan, -22], [-14, 14], [22, fan], [100, 260]] : [[-fan, -14], [-14, 14], [14, fan], [100, 260]]).map(([start, end]) => [start * Math.PI / 180, end * Math.PI / 180]) : arcs;
      const extendedArcs = tier.id === 'B1' ? deckArcs.filter(([from]) => from < Math.PI / 2) : deckArcs.filter(([from]) => from > Math.PI / 2);
      for (const [from, to] of (r < rowCount ? deckArcs : extendedArcs)) {
        // The pink outfield suite strip is a narrow crown, not a third bowl.
        if (tier.id === 'L3' && from > Math.PI / 2 && r >= 2) continue;
        const isHomeB1 = tier.id === 'B1' && from >= -15 * Math.PI / 180 && to <= 15 * Math.PI / 180;
        const stepH = isHomeB1 ? .504 : .72;
        const y = isHomeB1 ? .35 + (r + 6) * .504 : tier.height + tierSeatLift(tier.id) + r * .72;
        const segments = Math.max(8, Math.ceil((to - from) * 128 / (Math.PI * 2)));
        const upperOutfield = tier.id === 'L2' && from > Math.PI / 2;
        ribbon(rx, rz, rx + .72, rz + .78, y, y + stepH, upperOutfield ? upperOutfieldRiser : fascia, from, to, segments, offset);
        ribbon(rx + .03, rz + .03, rx + .62, rz + .67, y + stepH, y + stepH, upperOutfield ? upperOutfieldDeck : seatDeck, from, to, segments, offset);
      }
      if (['L3', 'L4', 'L5'].includes(tier.id)) for (const degrees of boundaries) {
        if (Math.abs(degrees) > 100) continue;
        const a = degrees * Math.PI / 180, half = 1.4 * Math.PI / 180;
        const y = tier.height + tierSeatLift(tier.id) + r * .72;
        ribbon(rx + .04, rz + .04, rx + .64, rz + .69, y + .735, y + .735, upperAisle, a - half, a + half, 2, offset);
      }
    }
    for (const [from, to] of (tier.id === 'L3' ? splitL3Outfield(arcs) : arcs)) {
      if (tier.id === 'B1' && from < Math.PI / 2) continue;
      const rows = tier.id === 'L3' && from > Math.PI / 2 ? 2 : tier.id === 'L2' && from > Math.PI / 2 ? totalRows : rowCount;
      tierEndWall(tier, from, fascia, rows); tierEndWall(tier, to, fascia, rows);
    }
    if (tier.id === 'B1') for (const side of [-1, 1]) for (let r = -6; r < 12; r++) {
      const from = b1Point(r, side * b1FanLimit(r) * Math.PI / 180);
      const to = b1Point(r + 1, side * b1FanLimit(r + 1) * Math.PI / 180);
      const verts = [from, to, new THREE.Vector3(to.x, 0, to.z), new THREE.Vector3(from.x, 0, from.z)];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(verts.flatMap(p => p.toArray()), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); mesh(g, railBarrierMat);
    }
    if (tier.id === 'B1') for (const side of [-1, 1]) for (const degree of [14, 22]) tierEndWall(tier, side * degree * Math.PI / 180, fascia, 8);
    if (tier.id === 'L2') for (const boundary of [110, 120, 240, 250]) tierEndWall(tier, boundary * Math.PI / 180, aisleMat, totalRows);
    const chairsPerRow = 640, matrices = [[], [], [], []], dummy = new THREE.Object3D();
    for (let r = (tier.id === 'B1' ? -6 : 0); r < totalRows; r++)for (let j = 0; j < chairsPerRow; j++) {
      const a = (j + .5) * Math.PI * 2 / chairsPerRow;
      if (r < 0 && (a >= 100 * Math.PI / 180 && a <= 260 * Math.PI / 180)) continue;
      if (r >= rowCount && (tier.id === 'L2' ? (a < 102 * Math.PI / 180 || a > 258 * Math.PI / 180) : tier.id === 'B1' ? a >= 100 * Math.PI / 180 && a <= 260 * Math.PI / 180 : true)) continue;
      if (inAisleDeg(tier.id, a * 180 / Math.PI)) continue; // vomitory aisles at section edges
      if (!tierContainsAngle(tier.id, a)) continue;
      const homeSide = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI;
      if (tier.id === 'B1' && homeSide < 100 && homeSide > b1FanLimit(r)) continue;
      if (tier.id === 'L3' && homeSide >= 102 && (homeSide < 120 || r >= 2)) continue;
      if (tier.id === 'L3' && homeSide <= l3SuiteLimit) continue;
      if (tier.id === 'B1' && r < 0 && inCheerBay(a)) continue;
      if (tier.id === 'B1' && r < recessedVoidRows && homeSide > 14 && homeSide < 22) continue;
      if (tier.id === 'B1' && r < cheerGapRows && homeSide >= cheerGapFrom && homeSide <= cheerGapTo) continue;
      if (tier.id === 'B1' && r >= recessedVoidFrontRow && r < recessedVoidRows && inStairOpening(a, tier.rx + r * .66)) continue;
      if ((tier.id === 'L2' || tier.id === 'L3') && inScreenBay(a * 180 / Math.PI)) continue;
      const outfield = (tier.id === 'B1' || tier.id === 'L2') && homeSide >= 100;
      if (outfield && homeSide > 169) continue;
      const isHomeB1 = tier.id === 'B1' && homeSide <= 14;
      dummy.position.copy(r < 0 ? b1Point(r, a, .52, .55, isHomeB1 ? .504 : .22) : ringPoint(a, tier.rx + r * .66 + .52, tier.rz + r * .71 + .55, (isHomeB1 ? .35 + (r + 6) * .504 : tier.height + tierSeatLift(tier.id) + r * .72) + offset(a) + (isHomeB1 ? .504 : .72)));
      dummy.rotation.y = a; dummy.updateMatrix();
      const paleHome = ['L4', 'L5'].includes(tier.id) && homeSide <= 100;
      const h = seatHash(j, r, t);
      const palette = tier.id === 'L3' ? 1 : paleHome ? ((h % 19) < 18 ? 2 : 1) : tier.id === 'B1' ? ((h % 10) < 3 ? 1 : 0) : ((h % 10) < 2 ? 1 : (h % 23) < 21 ? 0 : 2);
      matrices[palette].push(dummy.matrix.clone());
    }
    if (tier.id === 'L3') {
      for (let deg = -42; deg <= 42; deg += 6) {
        const bayAngle = deg * Math.PI / 180;
        for (let r = 0; r < 3; r++) {
          const rx = tier.rx + r * .66 + .52, rz = tier.rz + r * .71 + .55;
          const y = tier.height + tierSeatLift('L3') + offset(bayAngle) + r * .72 + .72;
          for (let col = -1; col <= 1; col++) {
            const seatAngle = bayAngle + col * (.68 / rx);
            dummy.position.copy(ringPoint(seatAngle, rx, rz, y));
            dummy.rotation.y = seatAngle; dummy.updateMatrix();
            matrices[1].push(dummy.matrix.clone());
          }
        }
      }
    }
    matrices.forEach((group, palette) => {
      for (const geometry of chairParts) {
        const seats = new THREE.InstancedMesh(geometry, chairMaterials[palette], group.length);
        group.forEach((matrix, i) => seats.setMatrixAt(i, matrix));
        seats.instanceMatrix.needsUpdate = true; seats.frustumCulled = false; scene.add(seats);
      }
    });
    const allChairs = matrices.flat();
    const plaques = new THREE.InstancedMesh(chairPlaque, plaqueMaterial, allChairs.length);
    allChairs.forEach((matrix, i) => plaques.setMatrixAt(i, matrix));
    plaques.instanceMatrix.needsUpdate = true; plaques.frustumCulled = false; scene.add(plaques);
    const railArcs = tier.id === 'L2' ? splitAtScreenBays(arcs) : tier.id === 'B1' ? [[-b1FanLimit(0), b1FanLimit(0)], [100, 260]].map(([from, to]) => [from * Math.PI / 180, to * Math.PI / 180]) : arcs;
    for (const [from, to] of railArcs) {
      if (tier.id === 'L3') continue;
      arcRail(tier.rx - .18, tier.rz - .18, tier.height + .82, railMaterial, from, to, tier.id);
      arcRail(tier.rx - .18, tier.rz - .18, tier.height + 1.35, railMaterial, from, to, tier.id);
      if (t > 0) {
        const panels = Math.max(1, Math.ceil((to - from) * 25 / (Math.PI * 2)));
        for (let panel = 0; panel < panels; panel++) {
          const panelFrom = from + (to - from) * (panel + .035) / panels;
          const panelTo = from + (to - from) * (panel + .965) / panels;
          ribbon(tier.rx - .2, tier.rz - .2, tier.rx - .2, tier.rz - .2, tier.height + .8, tier.height + 1.32, upperRailGlass, panelFrom, panelTo, 2, offset);
        }
      }
    }
    const postAngles = railArcs.flatMap(([from, to]) => {
      const count = Math.max(5, Math.ceil((to - from) * 64 / (Math.PI * 2)));
      return Array.from({ length: count }, (_, j) => from + (to - from) * j / (count - 1));
    });
    if (tier.id !== 'L3') {
      const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.045, .045, 1.3, 5), railMaterial, postAngles.length);
      const postDummy = new THREE.Object3D();
      postAngles.forEach((angle, j) => { postDummy.position.copy(ringPoint(angle, tier.rx - .18, tier.rz - .18, tier.height + offset(angle) + .74)); postDummy.updateMatrix(); posts.setMatrixAt(j, postDummy.matrix); });
      posts.instanceMatrix.needsUpdate = true; posts.frustumCulled = false; scene.add(posts);
    }
    // Stair vomitories are the exposed deck where seats were skipped (inset).
    // No extra ribbon is drawn on top so the aisle does not look protruding.
    // Solid front barrier / railing along the lower-bowl front edge (like the
    // reference venue's foreground rail between the field and the first row).
    if (t === 0) for (const [from, to] of [[-b1FanLimit(-6), b1FanLimit(-6)], [100, 260]].map(([start, end]) => [start * Math.PI / 180, end * Math.PI / 180])) {
      const seg = Math.max(8, Math.ceil((to - from) * 128 / (Math.PI * 2)));
      const bV = [], bI = [], cP = [];
      for (let i = 0; i <= seg; i++) {
        const a = from + (to - from) * i / seg;
        const deg = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI;
        const ramp = deg > 59 && deg < 100 ? THREE.MathUtils.clamp((deg - 59) / (83 - 59), 0, 1) : 0;
        const h = 1.05 + 1.75 * ramp;
        const p0 = b1Point(-6, a, -.55, -.55, -.15), p1 = b1Point(-6, a, -.55, -.55, h);
        bV.push(...p0.toArray(), ...p1.toArray()); cP.push(b1Point(-6, a, -.55, -.55, h + .05));
        if (i < seg) { const n = i * 2; bI.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
      }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bV, 3)); bg.setIndex(bI); bg.computeVertexNormals(); mesh(bg, railBarrierMat);
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cP, false), seg * 2, .055, 5, false), railCapMat);
    }
    if (t === 0) for (const side of [-1, 1]) {
      const pStart = b1Point(-6, side * b1FanLimit(-6) * Math.PI / 180, -.55, -.55, 0);
      const pEnd = ringPoint(side * 100 * Math.PI / 180, 64.5, 71.5, 0);
      const g = new THREE.BufferGeometry();
      const v = [new THREE.Vector3(pStart.x, -.15, pStart.z), new THREE.Vector3(pEnd.x, -.15, pEnd.z), new THREE.Vector3(pEnd.x, 2.8, pEnd.z), new THREE.Vector3(pStart.x, 2.8, pStart.z)];
      g.setAttribute('position', new THREE.Float32BufferAttribute(v.flatMap(p => p.toArray()), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); mesh(g, railBarrierMat);
      line([[pStart.x, 2.85, pStart.z], [pEnd.x, 2.85, pEnd.z]], railCapMat, .055);
    }
    // A narrow concourse separates each deck, making the levels legible.
    if (t < tiers.length - 1) for (const [from, to] of (tier.id === 'L3' ? splitL3Outfield(arcs) : tier.id === 'L2' ? splitAtScreenBays(arcs) : arcs)) {
      if (tier.id === 'B1' && from < Math.PI / 2) {
        ribbon(tier.rx + 7.9, tier.rz + 8.5, tier.rx + 9.5, tier.rz + 10.1, tier.height + 8.64, tier.height + 8.64, concrete, from, to, 48, offset);
        continue;
      }
      const crown = tier.id === 'L3' && from > Math.PI / 2;
      ribbon(tier.rx + (crown ? 1.4 : 5), tier.rz + (crown ? 1.4 : 5), tier.rx + (crown ? 3 : 8), tier.rz + (crown ? 3 : 8), tier.height + (crown ? 2.2 : 6.3), tier.height + (crown ? 2.2 : 6.3), concrete, from, to, Math.max(8, Math.ceil((to - from) * 128 / (Math.PI * 2))), offset);
    }
  }
  // Recessed bunker walls and railings in the 14–22° home-plate bays.
  const bunkerMat = mat(0x464a4d, .92, THREE.DoubleSide);
  for (const side of [-1, 1]) {
    const a14 = side * 14 * Math.PI / 180, a22 = side * 22 * Math.PI / 180;
    const p14 = ringPoint(a14, tiers[0].rx + 8 * .66, tiers[0].rz + 8 * .71, tiers[0].height + 8 * .72 + tierHeightOffset('B1', a14));
    const p22 = ringPoint(a22, tiers[0].rx + 8 * .66, tiers[0].rz + 8 * .71, tiers[0].height + 8 * .72 + tierHeightOffset('B1', a22));
    const f14 = ringPoint(a14, tiers[0].rx - 4.0, tiers[0].rz - 6.0, .35);
    const f22 = ringPoint(a22, tiers[0].rx - 4.0, tiers[0].rz - 6.0, .35);
    const addQuad = (v0, v1, v2, v3, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([v0, v1, v2, v3].flatMap(v => v.toArray()), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); mesh(g, m); };
    addQuad(new THREE.Vector3(p14.x, 0, p14.z), new THREE.Vector3(p22.x, 0, p22.z), p22, p14, bunkerMat);
    addQuad(new THREE.Vector3(f14.x, 0, f14.z), new THREE.Vector3(p14.x, 0, p14.z), p14, f14, bunkerMat);
    addQuad(new THREE.Vector3(f22.x, 0, f22.z), new THREE.Vector3(p22.x, 0, p22.z), p22, f22, bunkerMat);
    addQuad(new THREE.Vector3(f14.x, .18, f14.z), new THREE.Vector3(f22.x, .18, f22.z), new THREE.Vector3(p22.x, .18, p22.z), new THREE.Vector3(p14.x, .18, p14.z), railBarrierMat);
    line([[f14.x, f14.y + .85, f14.z], [p14.x, p14.y + .85, p14.z], [p22.x, p22.y + .85, p22.z], [f22.x, f22.y + .85, f22.z]], railCapMat, .06);
  }
  const doorPos = ringPoint(-18 * Math.PI / 180, tiers[0].rx + 7.6 * .66, tiers[0].rz + 7.6 * .71, 1.65);
  const doorFrame = box(2.2, 3.1, .25, concrete, doorPos.x, doorPos.y, doorPos.z); doorFrame.rotation.y = -18 * Math.PI / 180;
  const doorInner = box(1.5, 2.5, .3, mat(0x202427), doorPos.x, doorPos.y - .2, doorPos.z); doorInner.rotation.y = -18 * Math.PI / 180;
  const batterEyeDeck = mat(0x202020, 1, THREE.DoubleSide);
  for (const [tier, rows] of [[tiers[0], 8], [tiers[1], 14]]) {
    ribbon(tier.rx, tier.rz, tier.rx + rows * .66, tier.rz + rows * .71,
      tier.height + .72, tier.height + rows * .72 + .72, batterEyeDeck,
      169 * Math.PI / 180, 191 * Math.PI / 180, 16, angle => tierHeightOffset(tier.id, angle));
  }
  // The L3 seating projects over the L2 bowl. Its parapet and open black rail
  // sit several metres ahead of the third-row eye position, as seen in the
  // supplied 311-section reference view.
  const [l3FromDeg, l3ToDeg] = tierArcs.L3[0];
  const l3From = l3FromDeg * Math.PI / 180, l3To = l3ToDeg * Math.PI / 180;
  const l3Offset = angle => tierHeightOffset('L3', angle);
  const balconyDeck = mat(0xd9d8d0, 1, THREE.DoubleSide);
  const balconyRise = tiers[2].height - 18.5;
  ribbon(70.8, 92.8, 75, 97, 18.85 + balconyRise, 18.85 + balconyRise, balconyDeck, l3From, l3To, 56, l3Offset);
  ribbon(70.8, 92.8, 70.8, 92.8, 17.9 + balconyRise, 18.9 + balconyRise, balconyDeck, l3From, l3To, 56, l3Offset);
  arcRail(70.65, 92.65, 19.25 + balconyRise, railMaterial, l3From, l3To, 'L3');
  arcRail(70.65, 92.65, 20.08 + balconyRise, railMaterial, l3From, l3To, 'L3');
  const balconyPostCount = 57;
  const balconyPosts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.047, .047, 1.24, 5), railMaterial, balconyPostCount);
  const balconyPost = new THREE.Object3D();
  for (let j = 0; j < balconyPostCount; j++) {
    const angle = l3From + (l3To - l3From) * j / (balconyPostCount - 1);
    balconyPost.position.copy(ringPoint(angle, 70.65, 92.65, 19.46 + balconyRise + l3Offset(angle)));
    balconyPost.updateMatrix(); balconyPosts.setMatrixAt(j, balconyPost.matrix);
  }
  balconyPosts.instanceMatrix.needsUpdate = true; balconyPosts.frustumCulled = false; scene.add(balconyPosts);
  // Two front balcony rows put the existing black/ivory chair model between
  // the third-row camera and the rail, instead of leaving a bare floor.
  const balconyChairMatrices = [[], []], balconyChair = new THREE.Object3D();
  for (let row = 0; row < 2; row++) {
    const rx = 72.3 + row * 1.35, rz = 94.3 + row * 1.35, y = 19.2 + balconyRise + row * .7;
    ribbon(rx - .25, rz - .25, rx + .48, rz + .48, y, y, balconyDeck, l3From, l3To, 56, l3Offset);
    for (let j = 0; j < 640; j++) {
      const angle = (j + .5) * Math.PI * 2 / 640;
      // This balcony exists only over the infield. Using all L3 sections here
      // generated floating outfield chairs across both television bays.
      const homeAngle = Math.atan2(Math.sin(angle), Math.cos(angle));
      if (homeAngle < l3From || homeAngle > l3To || Math.abs(homeAngle) <= l3SuiteLimit * Math.PI / 180 || inAisleDeg('L3', angle * 180 / Math.PI)) continue;
      balconyChair.position.copy(ringPoint(angle, rx, rz, y + l3Offset(angle)));
      balconyChair.rotation.y = angle; balconyChair.updateMatrix();
      balconyChairMatrices[1].push(balconyChair.matrix.clone());
    }
  }
  balconyChairMatrices.forEach((matrices, palette) => {
    for (const geometry of chairParts) {
      const seats = new THREE.InstancedMesh(geometry, chairMaterials[palette], matrices.length);
      matrices.forEach((matrix, i) => seats.setMatrixAt(i, matrix));
      seats.instanceMatrix.needsUpdate = true; seats.frustumCulled = false; scene.add(seats);
    }
  });
  const balconyPlaques = new THREE.InstancedMesh(chairPlaque, plaqueMaterial, balconyChairMatrices[0].length + balconyChairMatrices[1].length);
  [...balconyChairMatrices[0], ...balconyChairMatrices[1]].forEach((matrix, i) => balconyPlaques.setMatrixAt(i, matrix));
  balconyPlaques.instanceMatrix.needsUpdate = true; balconyPlaques.frustumCulled = false; scene.add(balconyPlaques);
  // Dark luxury-suite / press-box bands wrap the front of each upper deck, giving
  // the bowl the reference venue's stacked "white seats · dark glass band" profile
  // instead of one continuous bank of pale seats.
  const suiteWallMat = mat(0x262c31, .92, THREE.DoubleSide);
  const suiteGlassMat = new THREE.MeshStandardMaterial({ color: 0x586069, roughness: .32, metalness: .12, emissive: 0x1b2126, emissiveIntensity: .55, side: THREE.DoubleSide });
  const suiteMullionMat = mat(0x1b2024, .8, THREE.DoubleSide);
  for (let t = 1; t < tiers.length; t++) {
    const tier = tiers[t];
    const arcs = tierArcs[tier.id].map(([from, to]) => [from * Math.PI / 180, to * Math.PI / 180]);
    const offset = angle => tierHeightOffset(tier.id, angle);
    const R = tier.rx - .25, Rz = tier.rz - .25;
    const yTop = tier.height + .6, yBottom = Math.max(tiers[t - 1].height + 4.8, tier.height - 7);
    for (const [from, to] of (tier.id === 'L3' ? splitL3Outfield(arcs) : tier.id === 'L2' ? splitAtScreenBays(arcs) : arcs)) {
      const segments = Math.max(12, Math.ceil((to - from) * 140 / (Math.PI * 2)));
      const wallBottom = tier.id === 'L3' && from < Math.PI / 2 ? yBottom - 5 : yBottom;
      const gBottom = wallBottom + (yTop - wallBottom) * .34, gTop = wallBottom + (yTop - wallBottom) * .76;
      ribbon(R, Rz, R, Rz, wallBottom, yTop, suiteWallMat, from, to, segments, offset);                 // dark suite wall
      ribbon(R - .09, Rz - .09, R - .09, Rz - .09, gBottom, gTop, suiteGlassMat, from, to, segments, offset); // horizontal glass window band
      ribbon(R - .05, Rz - .05, R - .05, Rz - .05, gTop, gTop + .09, suiteMullionMat, from, to, segments, offset);    // window header
      ribbon(R - .05, Rz - .05, R - .05, Rz - .05, gBottom - .09, gBottom, suiteMullionMat, from, to, segments, offset); // window sill
      // The recessed concourse is divided into structural bays, so each
      // level reads as a separate deck instead of a continuous dark stripe.
      if (t >= 2 && from < Math.PI / 2) {
        const pierCount = Math.max(2, Math.round((to - from) * 12 / Math.PI));
        for (let j = 1; j < pierCount; j++) {
          const a = from + (to - from) * j / pierCount;
          const p = ringPoint(a, R - .16, Rz - .16, (wallBottom + yTop) / 2 + offset(a));
          const pier = box(.65, yTop - wallBottom, .75, concrete, p.x, p.y, p.z);
          pier.rotation.y = a;
        }
      }
    }
    // Evenly spaced vertical mullions break the glass band into suite bays.
    const bays = arcs.flatMap(([from, to]) => { const n = Math.max(6, Math.round((to - from) * 64 / (Math.PI * 2))); return Array.from({ length: n + 1 }, (_, j) => from + (to - from) * j / n); });
    const gBottom = yBottom + (yTop - yBottom) * .34, gTop = yBottom + (yTop - yBottom) * .76;
    const mullion = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, gTop - gBottom, .1), suiteMullionMat, bays.length);
    const md = new THREE.Object3D();
    bays.forEach((a, j) => { const p = ringPoint(a, R - .1, Rz - .1, (gBottom + gTop) / 2 + offset(a)); md.position.copy(p); md.rotation.y = a; md.updateMatrix(); mullion.setMatrixAt(j, md.matrix); });
    mullion.instanceMatrix.needsUpdate = true; mullion.frustumCulled = false; scene.add(mullion);
  }
  // VIP suite boxes directly behind the 3 front rows in the middle of L3.
  const l3SuiteFrom = -l3SuiteLimit * Math.PI / 180, l3SuiteTo = l3SuiteLimit * Math.PI / 180;
  const l3SuiteBaseY = tiers[2].height + tierSeatLift('L3') + 3 * .72, l3SuiteTopY = l3SuiteBaseY + 4.4;
  const l3SuiteGlassMat = new THREE.MeshStandardMaterial({ color: 0x8fa1a8, roughness: .22, metalness: .15, emissive: 0x364247, emissiveIntensity: .45, side: THREE.DoubleSide });
  ribbon(76.95, 99.1, 78.2, 100.4, l3SuiteBaseY, l3SuiteBaseY, concrete, l3SuiteFrom, l3SuiteTo, 48, l3Offset);
  ribbon(78, 100.2, 78, 100.2, l3SuiteBaseY, l3SuiteBaseY + .75, suiteWallMat, l3SuiteFrom, l3SuiteTo, 48, l3Offset);
  ribbon(77.92, 100.12, 77.92, 100.12, l3SuiteBaseY + .75, l3SuiteTopY - .7, l3SuiteGlassMat, l3SuiteFrom, l3SuiteTo, 48, l3Offset);
  ribbon(77.7, 99.9, 78.1, 100.3, l3SuiteTopY - .7, l3SuiteTopY, concrete, l3SuiteFrom, l3SuiteTo, 48, l3Offset);
  for (let deg = -l3SuiteLimit; deg <= l3SuiteLimit; deg += 3) {
    const a = deg * Math.PI / 180, isBay = (deg + l3SuiteLimit) % 6 === 0;
    const p = ringPoint(a, 77.88, 100.08, (l3SuiteBaseY + l3SuiteTopY - .35) / 2 + l3Offset(a));
    const post = box(isBay ? .42 : .1, l3SuiteTopY - l3SuiteBaseY - .35, isBay ? .32 : .12, isBay ? concrete : suiteMullionMat, p.x, p.y, p.z);
    post.rotation.y = a;
  }
  for (const deg of [-l3SuiteLimit, l3SuiteLimit]) {
    const a = deg * Math.PI / 180;
    const p = ringPoint(a, 77.55, 99.75, (l3SuiteBaseY + l3SuiteTopY) / 2 + l3Offset(a));
    const endCap = box(.25, l3SuiteTopY - l3SuiteBaseY, 1.2, concrete, p.x, p.y, p.z);
    endCap.rotation.y = a;
  }
  // Blue structural piers punctuate the dark concourse behind the infield B1 seats.
  const lowerPierMat = new THREE.MeshBasicMaterial({ color: 0x245fbd, toneMapped: false });
  for (let degrees = -84; degrees <= 84; degrees += 12) {
    const a = degrees * Math.PI / 180, p = ringPoint(a, 71.4, 90.4, 8.9);
    const pier = box(.9, 6.8, .85, lowerPierMat, p.x, p.y, p.z); pier.rotation.y = a;
  }
  // Home-plate press boxes interrupt the otherwise continuous suite ring.
  const pressWall = new THREE.MeshBasicMaterial({ color: 0xd2d0c6, toneMapped: false });
  const pressWindow = new THREE.MeshBasicMaterial({ color: 0x30383b, toneMapped: false });
  box(24, 6.2, 1.1, pressWall, 0, 22.2, 89.4);
  box(25, .35, 2.1, railMaterial, 0, 25.5, 89.4);
  box(25, .45, 2.1, concrete, 0, 18.9, 89.4);
  for (let i = 0; i < 12; i++)box(1.25, 2.7, .08, pressWindow, (i - 5.5) * 1.85, 22.3, 88.78);
  // Cheer seats use the mapped B1 sections above.  No extra free-standing
  // rings are generated between those sections and the playing field.
  const audience = new THREE.Group(); scene.add(audience);
  const spectatorColors = [0x242c37, 0xb83b42, 0xd9d8ce, 0x485d78];
  const spectatorBodies = spectatorColors.map(() => []), spectatorHeads = [];
  const animatedSpectators = spectatorColors.map(() => []);
  const spectatorDummy = new THREE.Object3D();
  const addSpectator = (p, a, seed, r, t) => {
    const colorIndex = (seed >>> 9) % spectatorColors.length;
    if ((seed >>> 14) % 5 === 0) { animatedSpectators[colorIndex].push({ p, a, phase: seed % 1000 * .01 + r * .8 + t }); return; }
    spectatorDummy.position.set(p.x, p.y + .75, p.z); spectatorDummy.rotation.y = a; spectatorDummy.updateMatrix();
    spectatorBodies[colorIndex].push(spectatorDummy.matrix.clone());
    spectatorDummy.position.y = p.y + 1.25; spectatorDummy.updateMatrix(); spectatorHeads.push(spectatorDummy.matrix.clone());
  };
  for (let t = 0; t < tiers.length; t++)for (let r = (t === 0 ? -6 : 0); r < 16; r++)for (let j = 0; j < 640; j++) {
    const seed = seatHash(j, r, t);
    const a = (j + .5) * Math.PI * 2 / 640, tier = tiers[t];
    if (r < 0 && ((a >= 100 * Math.PI / 180 && a <= 260 * Math.PI / 180) || inCheerBay(a))) continue;
    if (inAisleDeg(tier.id, a * 180 / Math.PI)) continue; // keep spectators out of the aisles
    if (!tierContainsAngle(tier.id, a)) continue;
    const homeSide = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI;
    if (tier.id === 'B1' && homeSide < 100 && homeSide > b1FanLimit(r)) continue;
    if (tier.id === 'L3' && homeSide <= l3SuiteLimit) continue;
    const allowedRows = tier.id === 'B1' ? (homeSide < 100 ? 12 : 8) : tier.id === 'L2' ? (homeSide >= 102 ? 14 : 8) : tier.id === 'L3' ? (homeSide >= 120 ? 2 : homeSide >= 102 ? 0 : 8) : tier.id === 'L4' || tier.id === 'L5' ? 10 : 8;
    if (r >= allowedRows) continue;
    if (tier.id === 'B1' && r < 0 && seed % 2 !== 0) continue;
    if (t >= 2 && homeSide < 100 && seed % 3 !== 0) continue;
    if ((tier.id === 'B1' || tier.id === 'L2') && homeSide > 169) continue;
    if ((tier.id === 'L2' || tier.id === 'L3') && inScreenBay(a * 180 / Math.PI)) continue;
    if (tier.id === 'B1' && r < recessedVoidRows && homeSide > 14 && homeSide < 22) continue;
    if (tier.id === 'B1' && r < cheerGapRows && homeSide >= cheerGapFrom && homeSide <= cheerGapTo) continue;
    const isHomeB1 = tier.id === 'B1' && homeSide <= 14;
    const tIn = r < 0 ? (homeSide >= 80 ? 0 : Math.cos(homeSide / 80 * Math.PI / 2)) : 0;
    const sRx = tier.rx + (r < 0 ? r * .78 * tIn : r * .66) + .52, sRz = tier.rz + (r < 0 ? r * 1.15 * tIn : r * .71) + .55;
    const bOff = tierHeightOffset(tier.id, a);
    const sY = r < 0 ? .35 + (r + 6) * (isHomeB1 ? .504 : .65 / 6) + bOff * ((r + 6) / 6) + (isHomeB1 ? .504 : .22) : (isHomeB1 ? .35 + (r + 6) * .504 : tier.height + tierSeatLift(tier.id) + r * .72) + bOff + (isHomeB1 ? .504 : .72);
    addSpectator(ringPoint(a, sRx, sRz, sY), a, seed, r, t);
  }
  for (let deg = -42; deg <= 42; deg += 6) {
    const bayAngle = deg * Math.PI / 180, tier = tiers[2];
    for (let r = 0; r < 3; r++) {
      const rx = tier.rx + r * .66 + .52, rz = tier.rz + r * .71 + .55;
      const y = tier.height + tierSeatLift('L3') + tierHeightOffset('L3', bayAngle) + r * .72 + .72;
      for (let col = -1; col <= 1; col++) {
        const seed = seatHash(deg + col + 50, r, 2);
        if (seed % 2 !== 0) continue;
        const seatAngle = bayAngle + col * (.68 / rx);
        addSpectator(ringPoint(seatAngle, rx, rz, y), seatAngle, seed, r, 2);
      }
    }
  }
  spectatorBodies.forEach((matrices, i) => {
    const people = new THREE.InstancedMesh(new THREE.CylinderGeometry(.16, .2, .55, 6), mat(spectatorColors[i], .95), matrices.length);
    matrices.forEach((matrix, n) => people.setMatrixAt(n, matrix)); people.instanceMatrix.needsUpdate = true; people.frustumCulled = false; audience.add(people);
  });
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(.135, 6, 4), mat(0xa98973, .9), spectatorHeads.length);
  spectatorHeads.forEach((matrix, n) => heads.setMatrixAt(n, matrix)); heads.instanceMatrix.needsUpdate = true; heads.frustumCulled = false; audience.add(heads);
  const animatedBodies = animatedSpectators.map((group, i) => {
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(.16, .2, .55, 6), mat(spectatorColors[i], .95), group.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; audience.add(mesh); return mesh;
  });
  const animatedCount = animatedSpectators.reduce((count, group) => count + group.length, 0);
  const animatedHeads = new THREE.InstancedMesh(new THREE.SphereGeometry(.135, 6, 4), mat(0xa98973, .9), animatedCount);
  const wavingArms = new THREE.InstancedMesh(new THREE.CylinderGeometry(.055, .07, .53, 5), mat(0xb99275, .9), animatedCount);
  for (const mesh of [animatedHeads, wavingArms]) { mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; audience.add(mesh); }
  const movingDummy = new THREE.Object3D(); let lastAudienceUpdate = -1;
  function updateAudience(seconds) {
    if (!audience.visible || seconds - lastAudienceUpdate < .085) return;
    lastAudienceUpdate = seconds; let headIndex = 0;
    animatedSpectators.forEach((group, colorIndex) => {
      group.forEach(({ p, a, phase }, index) => {
        const bob = Math.sin(seconds * 2.3 + phase) * .045;
        movingDummy.rotation.set(0, a, 0); movingDummy.position.set(p.x, p.y + .75 + bob, p.z); movingDummy.updateMatrix(); animatedBodies[colorIndex].setMatrixAt(index, movingDummy.matrix);
        movingDummy.position.y = p.y + 1.25 + bob; movingDummy.updateMatrix(); animatedHeads.setMatrixAt(headIndex, movingDummy.matrix);
        movingDummy.position.set(p.x + Math.cos(a) * .23, p.y + 1.11 + bob, p.z - Math.sin(a) * .23);
        movingDummy.rotation.set(0, a, .55 + Math.sin(seconds * 2 + phase) * .38); movingDummy.updateMatrix(); wavingArms.setMatrixAt(headIndex, movingDummy.matrix);
        headIndex++;
      });
      animatedBodies[colorIndex].instanceMatrix.needsUpdate = true;
    });
    animatedHeads.instanceMatrix.needsUpdate = true; wavingArms.instanceMatrix.needsUpdate = true;
  }
  // Interior perimeter, dense space-frame roof truss, and curved off-white wall.
  // DoubleSide so the dome stays a solid opaque shell from the outside (no
  // seeing the field/scoreboard through it); a small polygon offset keeps it
  // behind the bright inner membrane when viewed from a seat.
  const roof = new THREE.MeshStandardMaterial({ color: 0x9aa3a7, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 1.2 });
  // Bright, evenly-lit translucent membrane read from below, like the reference
  // dome's roof — unlit so the underside stays luminous instead of shading dark.
  const roofInterior = new THREE.MeshBasicMaterial({ color: 0xd5dadd, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5 });
  const outerWall = new THREE.MeshBasicMaterial({ color: 0xc9c7bf, side: THREE.DoubleSide, toneMapped: false });
  const roofRib = mat(0xdde3e5);
  const roofProfile = [
    [85, 114, 54], [80, 109, 56.5], [74, 102, 59], [66, 93, 61.5], [57, 82, 63.5],
    [47, 69, 65], [36, 54, 66.2], [24, 36, 67.1], [12, 18, 67.7], [0, 0, 68]
  ];
  const roofParts = [ribbon(83, 110, 85, 114, 0, 54, outerWall)];
  for (let i = 0; i < roofProfile.length - 1; i++) {
    const [rx0, rz0, y0] = roofProfile[i], [rx1, rz1, y1] = roofProfile[i + 1];
    const shell = ribbon(rx0, rz0, rx1, rz1, y0, y1, roof);
    const innerShell = new THREE.Mesh(shell.geometry, roofInterior); scene.add(innerShell);
    roofParts.push(shell, innerShell);
  }
  for (let j = 0; j < 36; j++) {
    const a = j * Math.PI * 2 / 36;
    roofParts.push(...line([ringPoint(a, 83, 111, 54).toArray(), ringPoint(a, 65, 92, 61.5).toArray(), ringPoint(a, 36, 54, 66.2).toArray(), [0, 68, -7]], roofRib, .12));
  }
  for (const [rx, rz, y] of [[83, 111, 54], [72, 100, 59.5], [55, 80, 63.8]]) {
    const path = []; for (let j = 0; j <= 100; j++)path.push(ringPoint(j * Math.PI * 2 / 100, rx, rz, y).toArray());
    roofParts.push(...line(path, roofRib, .14));
  }
  const roofLatticeMaterial = new THREE.LineBasicMaterial({ color: 0xe6ecee, transparent: true, opacity: .9, depthWrite: false });
  const latticePoints = [];
  const roofVertex = (ring, angle) => {
    const [rx, rz, y] = roofProfile[ring]; return ringPoint(angle, rx, rz, y - .12);
  };
  const addLattice = (a, b) => latticePoints.push(...a.toArray(), ...b.toArray());
  for (let ring = 0; ring < roofProfile.length - 1; ring++)for (let j = 0; j < 72; j++) {
    const a = j * Math.PI * 2 / 72, b = (j + 1) * Math.PI * 2 / 72;
    addLattice(roofVertex(ring, a), roofVertex(ring, b));
    addLattice(roofVertex(ring, a), roofVertex(ring + 1, a));
    if (ring < roofProfile.length - 2) addLattice(roofVertex(ring, a), roofVertex(ring + 1, b));
  }
  const latticeGeometry = new THREE.BufferGeometry();
  latticeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(latticePoints, 3));
  const roofLattice = new THREE.LineSegments(latticeGeometry, roofLatticeMaterial); scene.add(roofLattice);
  // Outfield suite fascia band and architectural acoustic vents along the curved wall.
  ribbon(81.5, 108.5, 82.5, 109.5, 25, 29.5, mat(0x1b2123, 1, THREE.DoubleSide), Math.PI * 0.62, Math.PI * 1.38, 48);
  const wallSeam = mat(0xa9aaa5), greenColumn = new THREE.MeshBasicMaterial({ color: 0x43a047, toneMapped: false });
  for (let deg = 104; deg <= 256; deg += 5) {
    const a = deg * Math.PI / 180, p = ringPoint(a, 83.15, 110.15, 41.5);
    box(.045, 25, .045, wallSeam, p.x, p.y, p.z);
  }
  for (let deg = -100; deg <= 100; deg += 5) {
    const a = deg * Math.PI / 180, p = ringPoint(a, 83.15, 110.15, 41.5);
    box(.045, 25, .045, wallSeam, p.x, p.y, p.z);
  }
  for (let deg = 112; deg <= 248; deg += 9) {
    const a = deg * Math.PI / 180, p = ringPoint(a, 82, 108.7, 22.5);
    box(.8, 7, .8, greenColumn, p.x, p.y, p.z);
  }
  const fasciaMullion = new THREE.MeshBasicMaterial({ color: 0xd5d2c7 });
  for (let deg = 110; deg <= 250; deg += 6.5) {
    const a = deg * Math.PI / 180, p = ringPoint(a, 81.2, 108.2, 27.25);
    box(.42, 4.5, .42, fasciaMullion, p.x, p.y, p.z);
  }
  const bluePost = new THREE.MeshBasicMaterial({ color: 0x3489c2, toneMapped: false });
  for (let deg = 107; deg <= 253; deg += 9) {
    const a = deg * Math.PI / 180, p = ringPoint(a, 71.9, 90.9, 7.4);
    box(.72, 3.2, .72, bluePost, p.x, p.y, p.z);
  }
  for (let deg = -99; deg <= 99; deg += 9) {
    const a = deg * Math.PI / 180, p = ringPoint(a, 71.9, 90.9, 7.4);
    box(.72, 3.2, .72, bluePost, p.x, p.y, p.z);
  }
  for (let i = 0; i <= 18; i++) {
    const a = Math.PI * (0.64 + i * 0.72 / 18);
    const p = ringPoint(a, 82, 109, 27.2);
    box(.45, 4.6, .45, mat(0x283033), p.x, p.y, p.z);
  }
  for (const deg of [115, 245]) {
    const a = deg * Math.PI / 180, p = ringPoint(a, 83.2, 110.2, 40.5);
    const vent = new THREE.Group(); vent.position.copy(p); vent.rotation.y = a; scene.add(vent);
    vent.add(new THREE.Mesh(new THREE.BoxGeometry(9.5, 8.5, .6), mat(0x252c2e)));
    const braceMaterial = new THREE.MeshBasicMaterial({ color: 0x8c9897, toneMapped: false });
    for (const x of [-3, 0, 3]) for (const slope of [-1, 1]) {
      const start = new THREE.Vector3(x - 1.5, -3.9, .36), end = new THREE.Vector3(x + 1.5, slope * 3.9, .36);
      if (slope < 0) start.y = 3.9;
      const delta = end.clone().sub(start), brace = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, delta.length(), 5), braceMaterial);
      brace.position.copy(start.add(end).multiplyScalar(.5)); brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()); vent.add(brace);
    }
  }
  const sectionMeshes = sections.map(section => {
    const a = section.angle * Math.PI / 180, h = section.halfAngle * Math.PI / 180;
    const tier = section.tier;
    const material = new THREE.MeshBasicMaterial({ color: section.tier.color, side: THREE.DoubleSide, transparent: true, opacity: .34, depthWrite: false });
    const object = ribbon(tier.rx - .3, tier.rz - .3, tier.rx + 5.6, tier.rz + 5.8, tier.height + 5.5, tier.height + 5.5, material, a - h, a + h, 4, angle => tierHeightOffset(tier.id, angle));
    object.userData.sectionId = section.id; object.visible = false; return object;
  });
  // The field origin is home plate; center-field distance is 122 m.
  // Shift the whole playing field + players a few metres toward centre field so
  // home plate sits further off the backstop seats (see diamond.position below).
  const diamond = new THREE.Group(); diamond.position.z = -5; scene.add(diamond); currentParent = diamond;
  // Smooth outfield arc between the two foul poles. A radius that decreased
  // linearly with angle produced a pointed centre field in the overhead view.
  // Use the outer corner of each TV-tower structural bay as the shared end
  // of the outfield wall, yellow cap, foul line, and foul pole.
  const towerBay = { x: 69.4, z: -47.7, rotation: 1, scaleX: .68, width: 19.8, depth: 5, connectorZ: -4.2 };
  const edge = [];
  // Follow the B1 outfield perimeter wall (260° left field to 100° right field)
  // so the outfield wall wraps tightly around the bowl with no rear gap.
  for (let i = 0; i <= 72; i++) {
    const a = (260 - 160 * i / 72) * Math.PI / 180;
    const p = ringPoint(a, 64.5, 71.5, 0);
    edge.push([p.x, 0, p.z + 5]);
  }
  // Continuous terracotta warning-track apron filling the bowl floor to B1 (no gray concrete).
  const warningTrackMat = new THREE.MeshBasicMaterial({ color: 0xad6041, side: THREE.DoubleSide, toneMapped: false });
  const bowlFloorShape = new THREE.Shape();
  for (let i = 0; i <= 96; i++) {
    const a = i * Math.PI * 2 / 96;
    const p = ringPoint(a, 64.2, 70.1, 0);
    if (i === 0) bowlFloorShape.moveTo(p.x, p.z + 5); else bowlFloorShape.lineTo(p.x, p.z + 5);
  }
  bowlFloorShape.closePath();
  const turfPad = mesh(new THREE.ShapeGeometry(bowlFloorShape, 64), warningTrackMat, 0, -.18, 0);
  turfPad.rotation.x = Math.PI / 2;
  // Expanded green turf: outfield arc plus foul territory and curved home-plate apron.
  const fieldShape = new THREE.Shape();
  for (let i = 0; i <= 72; i++) {
    const a = (260 - 160 * i / 72) * Math.PI / 180, p = ringPoint(a, 60.3, 67.3, 0);
    if (i === 0) fieldShape.moveTo(p.x, p.z + 5); else fieldShape.lineTo(p.x, p.z + 5);
  }
  for (let i = 0; i <= 48; i++) {
    const deg = 92 - i * 184 / 48, a = deg * Math.PI / 180;
    const tIn = Math.abs(deg) >= 80 ? 0 : Math.cos(Math.abs(deg) / 80 * Math.PI / 2);
    const p = ringPoint(a, 64.45 - 4.68 * tIn, 71.45 - 6.9 * tIn, .35);
    const sideFade = Math.min(1, Math.abs(deg) / 38);
    const marginX = 4.2 + 2.0 * (1 - sideFade), marginZ = 6 - 1.5 * sideFade;
    const fx = p.x - Math.sign(p.x || 1) * Math.min(Math.abs(p.x) * .25, marginX);
    const fz = p.z + 5 - (Math.cos(a) > 0 ? marginZ * Math.cos(a) : 0);
    fieldShape.lineTo(fx, fz);
  }
  fieldShape.closePath();
  const field = mesh(turfUv(new THREE.ShapeGeometry(fieldShape, 64)), grass, 0, .03, 0);
  // ShapeGeometry lies in XY; rotating it maps its local y to world z.
  field.rotation.x = Math.PI / 2;
  const wallPadMat = mat(0x264a32);
  const eyePadMat = mat(0x171c1d);
  const wallTopMat = mat(0xd9c242);
  for (let i = 0; i < edge.length - 1; i++) {
    const a = edge[i], b = edge[i + 1]; line([[a[0], .1, a[2]], [b[0], .1, b[2]]], metal, .13);
    const mid = [(a[0] + b[0]) / 2, 1.45, (a[2] + b[2]) / 2], d = new THREE.Vector3(b[0] - a[0], 0, b[2] - a[2]).length();
    const wall = box(d, 2.8, .18, Math.abs(mid[0]) < 6 ? eyePadMat : wallPadMat, ...mid); wall.rotation.y = -Math.atan2(b[2] - a[2], b[0] - a[0]);
    const capRail = box(d, .18, .22, wallTopMat, mid[0], 2.95, mid[2]); capRail.rotation.y = wall.rotation.y;
  }
  const baseballMarkings = [];
  // The reference keeps the infield green, with separate dirt islands at each
  // base and home plate instead of one solid clay diamond.
  for (const [x, z, r, segs] of [[0, 49, 5.5, 36], [-19.4, 29.6, 3.2, 36], [19.4, 29.6, 3.2, 36], [0, 10.2, 3.4, 4]]) {
    const island = mesh(new THREE.CircleGeometry(r, segs), dirt, x, .075, z);
    island.rotation.x = -Math.PI / 2; baseballMarkings.push(island);
  }
  const infieldArc = [];
  for (let i = 0; i <= 48; i++) {
    const angle = -1.25 + i * 2.5 / 48;
    infieldArc.push([Math.sin(angle) * 29, .13, 30.6 - Math.cos(angle) * 29]);
  }
  baseballMarkings.push(...line(infieldArc, white, .035));
  for (const side of [-1, 1]) {
    // Batter's box: 1.22 by 1.83 m, on either side of the plate.
    const inner = side > 0 ? .32 : -1.54, outer = side > 0 ? 1.54 : -.32;
    const boxLine = [[inner, .15, 48.1], [outer, .15, 48.1], [outer, .15, 49.93], [inner, .15, 49.93], [inner, .15, 48.1]];
    baseballMarkings.push(...line(boxLine, white, .045));
    // The runner's lane is parallel to the first-base foul line.
    if (side > 0) baseballMarkings.push(...line([[10.7, .15, 39.3], [18.5, .15, 31.5]], white, .045));
    // Short open coaching boxes sit in foul territory beside first and third, parallel to the foul lines.
    baseballMarkings.push(...line([[side * 22.8, .15, 29.0], [side * 24.5, .15, 30.7], [side * 27.3, .15, 27.9], [side * 25.6, .15, 26.2]], white, .045));
  }
  // Five-sided home plate and a centered pitcher's rubber follow the white
  // schematic's diamond; the earlier rectangular plate was misleading.
  baseballMarkings.push(...line([[-.43, .15, 49.65], [.43, .15, 49.65], [.43, .15, 50.1], [0, .15, 50.53], [-.43, .15, 50.1], [-.43, .15, 49.65]], white, .045));
  const bases = [[0, 49], [19.4, 29.6], [0, 10.2], [-19.4, 29.6]];
  for (const [x, z] of bases.slice(1)) { const base = box(.38, .08, .38, white, x, .18, z); base.rotation.y = Math.PI / 4; baseballMarkings.push(base); }
  const mound = mesh(new THREE.CylinderGeometry(3.2, 3.5, .18, 32), dirt, 0, .14, 30.6); baseballMarkings.push(mound);
  baseballMarkings.push(box(.61, .04, .15, white, 0, .26, 30.6));
  // The reference has two foul lines, not a white diamond connecting all bases.
  const [leftPole, rightPole] = [edge[0], edge[edge.length - 1]];
  baseballMarkings.push(...[leftPole, rightPole].map(end => line([[0, .16, 49], [end[0], .16, end[2]]], white, .07)).flat());
  for (const pole of [leftPole, rightPole]) line([[pole[0], 0, pole[2]], [pole[0], 18, pole[2]]], mat(0xe8cb46), .17);
  // Unlit center board on the high rear wall and a separate lower batter's eye.
  box(26, 18, 1.2, mat(0x17191b, 1, THREE.DoubleSide), 0, 19, -105);
  box(36, 22, 1.0, mat(0x05070d), 0, 43, -110);
  currentParent = scene; // back to venue space for the remaining fixtures
  // The auxiliary boards are built into two outfield buttresses. Their rear
  // volumes meet the perimeter wall while the front faces fill the L2 gaps.
  const pylonFront = new THREE.MeshBasicMaterial({ color: 0xd0cec4, toneMapped: false });
  const pylonSide = new THREE.MeshBasicMaterial({ color: 0x56636c, toneMapped: false });
  // The middle level is a flat passage through each screen bay, below the
  // screen face. B1 seating remains continuous underneath.
  for (const [from, to] of [[109, 121], [239, 251]]) {
    ribbon(72, 91, 79, 99, 12, 12, mat(0x777d80, 1, THREE.DoubleSide), from * Math.PI / 180, to * Math.PI / 180, 12);
    arcRail(79, 99, 13.1, railMaterial, from * Math.PI / 180, to * Math.PI / 180, 'L2');
  }
  for (const side of [-1, 1]) {
    // Each auxiliary screen fills the 110–120° / 240–250° break in L2 seating.
    // The tower stays entirely behind the inner seating sightline plane.
    const sideScreen = new THREE.Group(); sideScreen.position.set(side * towerBay.x, 15, towerBay.z); sideScreen.rotation.y = -side * towerBay.rotation; sideScreen.scale.set(towerBay.scaleX, .82, 1); scene.add(sideScreen);
    // A wide structural bay, not a freestanding sign: it bridges the seating
    // opening from the lower bowl up to the L2 fascia.
    const connector = new THREE.Mesh(new THREE.BoxGeometry(towerBay.width, 19, towerBay.depth), pylonSide); connector.position.set(0, 9, towerBay.connectorZ); sideScreen.add(connector);
    const backing = new THREE.Mesh(new THREE.BoxGeometry(18.8, 20, 1.25), pylonFront); backing.position.set(0, 9, -1.5); sideScreen.add(backing);
    const reveal = new THREE.Mesh(new THREE.BoxGeometry(2.35, 19, 2.2), new THREE.MeshBasicMaterial({ color: 0x9fc0ca, toneMapped: false })); reveal.position.set(-side * 10.65, 9, -2.15); sideScreen.add(reveal);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(20.1, 1, 2.1), pylonFront); crown.position.set(0, 18.9, -1.1); sideScreen.add(crown);
    const railing = new THREE.Mesh(new THREE.BoxGeometry(21, .17, .3), railMaterial); railing.position.set(0, -1.2, -.35); sideScreen.add(railing);
    // Fill the hollow area BELOW the pylon right down to field level so there is
    // no visible gap between the pylon base and the lower bowl.
    const pylonBase = new THREE.Mesh(new THREE.BoxGeometry(18.8, 17.3, 1.25), pylonFront); pylonBase.position.set(0, -9.65, -1.5); sideScreen.add(pylonBase);
    const pylonBaseSide = new THREE.Mesh(new THREE.BoxGeometry(towerBay.width, 17.3, towerBay.depth), pylonSide); pylonBaseSide.position.set(0, -9.65, towerBay.connectorZ); sideScreen.add(pylonBaseSide);
    // Recessed screen face: it looks inward, without projecting into seats.
    const frame = new THREE.Mesh(new THREE.BoxGeometry(13.2, 11.1, .72), new THREE.MeshBasicMaterial({ color: 0x222a2e, toneMapped: false })); frame.position.set(0, 7, -.72); sideScreen.add(frame);
    const display = new THREE.Mesh(new THREE.PlaneGeometry(11.85, 9.75), new THREE.MeshBasicMaterial({ color: 0x05070d, side: THREE.DoubleSide })); display.position.set(0, 7, -.34); sideScreen.add(display);
  }

  // Leave these front bays as clean, unoccupied recessed voids inside the lower
  // seating bank, wrapped entirely in the same black wall.
  const wellMat = railBarrierMat;
  for (const side of [-1, 1]) {
    const stairSection = sections.find(section => section.id === (side > 0 ? '111' : '115'));
    const angle = stairSection.angle * Math.PI / 180;
    const front = ringPoint(angle, 60.8, 65.8, .34);
    const rear = ringPoint(angle, 73.25, 80.8, 1.45);
    // Only the perimeter is modelled; the recessed interior remains open. The
    // side-wall tops rise gently with the seating instead of ending abruptly.
    for (const sign of [-1, 1]) {
      const tangent = new THREE.Vector3(sign * 2.9 * Math.cos(angle), 0, -sign * 2.9 * Math.sin(angle));
      const lowFront = new THREE.Vector3(front.x, 0.12, front.z).add(tangent), topFront = new THREE.Vector3(front.x, 1.55, front.z).add(tangent);
      const lowRear = new THREE.Vector3(rear.x, 0.12, rear.z).add(tangent), topRear = new THREE.Vector3(rear.x, 3.15, rear.z).add(tangent);
      const wallGeometry = new THREE.BufferGeometry();
      wallGeometry.setAttribute('position', new THREE.Float32BufferAttribute([lowFront, topFront, lowRear, topRear].flatMap(point => point.toArray()), 3));
      wallGeometry.setIndex([0, 2, 1, 1, 2, 3]); wallGeometry.computeVertexNormals(); mesh(wallGeometry, wellMat);
    }
    const rearWall = box(5.8, 3.05, .42, wellMat, rear.x, 1.645, rear.z); rearWall.rotation.y = angle;
    const cap = box(6.15, .2, .62, wellMat, rear.x, 3.25, rear.z); cap.rotation.y = angle;
    // This full-width retaining wall closes the foreground and keeps clay from
    // appearing directly in front of the recessed void.
    const frontWall = box(6.15, 1.35, .48, wellMat, front.x, .78, front.z); frontWall.rotation.y = angle;
    const frontCap = box(6.35, .18, .66, wellMat, front.x, 1.5, front.z); frontCap.rotation.y = angle;
  }
  // Cheerleader walkway gaps beside both cheer stages (59°–64° on 1B and 3B sides).
  for (const side of [-1, 1]) {
    const aIn = side * cheerGapFrom * Math.PI / 180, aOut = side * cheerGapTo * Math.PI / 180;
    const fIn = ringPoint(aIn, 63.4, 69.6, .35), fOut = ringPoint(aOut, 63.4, 69.6, .35);
    const rIn = ringPoint(aIn, tiers[0].rx + cheerGapRows * .66, tiers[0].rz + cheerGapRows * .71, tiers[0].height + cheerGapRows * .72 + tierHeightOffset('B1', aIn));
    const rOut = ringPoint(aOut, tiers[0].rx + cheerGapRows * .66, tiers[0].rz + cheerGapRows * .71, tiers[0].height + cheerGapRows * .72 + tierHeightOffset('B1', aOut));
    const addQuad = (v0, v1, v2, v3, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([v0, v1, v2, v3].flatMap(v => v.toArray()), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); mesh(g, m); };
    addQuad(new THREE.Vector3(fIn.x, .2, fIn.z), new THREE.Vector3(fOut.x, .2, fOut.z), new THREE.Vector3(rOut.x, .2, rOut.z), new THREE.Vector3(rIn.x, .2, rIn.z), concrete);
    addQuad(new THREE.Vector3(fIn.x, 0, fIn.z), new THREE.Vector3(rIn.x, 0, rIn.z), rIn, fIn, concrete);
    addQuad(new THREE.Vector3(fOut.x, 0, fOut.z), new THREE.Vector3(rOut.x, 0, rOut.z), rOut, fOut, concrete);
    addQuad(new THREE.Vector3(rIn.x, 0, rIn.z), new THREE.Vector3(rOut.x, 0, rOut.z), rOut, rIn, concrete);
    for (const h of [.55, .95]) {
      line([[fIn.x, fIn.y + h, fIn.z], [rIn.x, rIn.y + h, rIn.z], [rOut.x, rOut.y + h, rOut.z], [fOut.x, fOut.y + h, fOut.z]], railMaterial, .04);
    }
    for (const p of [fIn, fIn.clone().lerp(rIn, .5), rIn, rIn.clone().lerp(rOut, .5), rOut, fOut.clone().lerp(rOut, .5), fOut]) {
      box(.06, 1, .06, railMaterial, p.x, p.y + .5, p.z);
    }
  }

  // An illustrative baseball scene. It has no relationship to a real fixture,
  // score or player identity and can be switched off without changing the venue.
  const baseball = new THREE.Group(); baseball.position.z = -5; scene.add(baseball);
  const homeUniform = mat(0xb84434, .8), awayUniform = mat(0xe4e5de, .8), skin = mat(0xb68b69, .9), cap = mat(0x732b29, .8);
  function addTo(group, geometry, material, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); group.add(m); return m; }
  function player(x, z, shirt = homeUniform) {
    const group = new THREE.Group(); group.position.set(x, .12, z); baseball.add(group);
    addTo(group, new THREE.CylinderGeometry(.18, .25, .62, 8), shirt, 0, 1.1, 0);
    addTo(group, new THREE.SphereGeometry(.17, 8, 6), skin, 0, 1.62, 0);
    addTo(group, new THREE.CylinderGeometry(.19, .19, .07, 8), cap, 0, 1.76, 0);
    for (const side of [-1, 1]) {
      const arm = addTo(group, new THREE.CylinderGeometry(.065, .07, .58, 6), shirt, side * .27, 1.1, 0);
      arm.rotation.z = side * .4;
      const leg = addTo(group, new THREE.CylinderGeometry(.075, .09, .65, 6), mat(0xd5d8d7), side * .12, .45, 0);
      leg.rotation.z = side * .08;
    }
    return group;
  }
  const pitcher = player(0, 30.6), batter = player(1.5, 49, awayUniform), catcher = player(0, 52, awayUniform);
  for (const [x, z] of [[19.4, 29.6], [-19.4, 29.6], [0, 10.2], [-30, -4], [30, -4], [-53, -30], [0, -46], [53, -30]]) player(x, z);
  const bat = addTo(batter, new THREE.CylinderGeometry(.045, .025, 1.05, 7), mat(0xc79b5e), .55, 1.2, .1); bat.rotation.z = -.65;
  const ball = addTo(baseball, new THREE.SphereGeometry(.22, 10, 8), mat(0xf5eee0), 0, 2.2, 30.6);
  // Continuous recessed standing terraces span 107?110 and 116?119.
  const cheerGroups = [];
  const terraceWall = mat(0x505052, .9, THREE.DoubleSide);
  for (const side of [-1, 1]) {
    const start = side > 0 ? 22.9 : -59, end = side > 0 ? 59 : -22.9;
    const terraceMat = mat(side > 0 ? 0x8e272b : 0x9f651d, .9, THREE.DoubleSide);
    const point = (a, back, y) => {
      const taper = Math.cos(Math.abs(a) * 180 / Math.PI / 80 * Math.PI / 2);
      return ringPoint(a, 65 - (back ? 0 : 4.68 * taper), 72 - (back ? 0 : 6.9 * taper), y);
    };
    const surface = (back0, y0, back1, y1, material) => {
      const verts = [], indices = [];
      for (let i = 0; i <= 40; i++) {
        const a = (start + (end - start) * i / 40) * Math.PI / 180;
        verts.push(...point(a, back0, y0).toArray(), ...point(a, back1, y1).toArray());
        if (i < 40) { const n = i * 2; indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setIndex(indices); g.computeVertexNormals(); mesh(g, material);
    };
    surface(false, .95, true, .95, terraceMat);
    surface(false, 0, false, .95, terraceWall);
    surface(true, 0, true, 1.4, terraceWall);
    for (const degree of [start, end]) {
      const a = degree * Math.PI / 180, front = point(a, false, .95), back = point(a, true, .95);
      const verts = [front, back, back.clone().setY(1.8), front.clone().setY(1.8)];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(verts.flatMap(p => p.toArray()), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); mesh(g, terraceWall);
    }
    for (const height of [1.55, 1.95]) {
      const path = Array.from({ length: 41 }, (_, i) => point((start + (end - start) * i / 40) * Math.PI / 180, true, height));
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 80, .035, 5, false), railMaterial);
    }
    const dancers = [];
    for (let i = 0; i < 12; i++) {
      const a = (start + (end - start) * (i + .5) / 12) * Math.PI / 180, p = point(a, true, 1.7);
      box(.06, .9, .06, railMaterial, p.x, p.y, p.z);
      if (i % 2) continue;
      const front = point(a, false, .95), back = point(a, true, .95), pos = front.lerp(back, .45);
      const dancer = new THREE.Group(); dancer.position.set(pos.x, pos.y, pos.z + 5); dancer.rotation.y = a; baseball.add(dancer);
      addTo(dancer, new THREE.CylinderGeometry(.13, .18, .52, 7), terraceMat, 0, .78, 0);
      addTo(dancer, new THREE.SphereGeometry(.14, 7, 6), skin, 0, 1.2, 0);
      for (const armSide of [-1, 1]) { const arm = addTo(dancer, new THREE.CylinderGeometry(.045, .06, .5, 5), white, armSide * .18, 1.02, 0); arm.rotation.z = armSide * .85; }
      dancers.push(dancer);
    }
    cheerGroups.push({ dancers, phase: side > 0 ? 1.7 : 0 });
  }
  const stadiumLights = [];
  for (let j = 0; j < 8; j++) {
    const a = j * Math.PI * 2 / 8, p = ringPoint(a, 62, 91, 56);
    const lamp = addTo(baseball, new THREE.BoxGeometry(4, .35, 1.2), new THREE.MeshBasicMaterial({ color: 0xe9f7ff }), p.x, p.y, p.z);
    lamp.rotation.y = a; stadiumLights.push(lamp);
  }
  const concert = new THREE.Group(); scene.add(concert);
  const concertFloor = mat(0x222832, .95), stageMaterial = mat(0x202331, .8);
  addTo(concert, new THREE.BoxGeometry(116, .22, 124), concertFloor, 0, .22, -5);
  addTo(concert, new THREE.BoxGeometry(65, 1.8, 22), stageMaterial, 0, 1.2, -53);
  addTo(concert, new THREE.BoxGeometry(66, 23, 1), mat(0x080d19), 0, 13, -66);
  const concertCanvas = document.createElement('canvas'); concertCanvas.width = 512; concertCanvas.height = 256;
  const concertCtx = concertCanvas.getContext('2d');
  const stageGradient = concertCtx.createRadialGradient(256, 128, 10, 256, 128, 260);
  stageGradient.addColorStop(0, '#6077b5'); stageGradient.addColorStop(.45, '#252b66'); stageGradient.addColorStop(1, '#080d22');
  concertCtx.fillStyle = stageGradient; concertCtx.fillRect(0, 0, 512, 256);
  concertCtx.strokeStyle = '#d0b2ff'; concertCtx.lineWidth = 4;
  for (let i = 0; i < 6; i++) { concertCtx.beginPath(); concertCtx.arc(256, 128, 38 + i * 27, 0, Math.PI * 2); concertCtx.stroke(); }
  concertCtx.fillStyle = '#ffffff'; concertCtx.font = 'bold 54px sans-serif'; concertCtx.fillText('DOMEVIEW LIVE', 52, 140);
  concertCtx.font = '22px sans-serif'; concertCtx.fillText('CONCERT SCENE · DEMO', 118, 205);
  const concertTexture = new THREE.CanvasTexture(concertCanvas); concertTexture.colorSpace = THREE.SRGBColorSpace;
  addTo(concert, new THREE.PlaneGeometry(60, 20), new THREE.MeshBasicMaterial({ map: concertTexture, side: THREE.DoubleSide }), 0, 13, -65.42);
  for (const x of [-31, 31]) addTo(concert, new THREE.BoxGeometry(.45, 25, .45), metal, x, 14, -63);
  addTo(concert, new THREE.BoxGeometry(64, .45, .5), metal, 0, 26, -63);
  const concertBeams = [];
  for (let i = 0; i < 7; i++) {
    const color = new THREE.Color().setHSL(i / 7, .8, .65);
    const beam = addTo(concert, new THREE.ConeGeometry(4.3, 20, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide }), -24 + i * 8, 15, -57);
    concertBeams.push(beam);
    addTo(concert, new THREE.BoxGeometry(5, .18, .25), new THREE.MeshBasicMaterial({ color }), -24 + i * 8, 3, -42);
  }
  for (const x of [-16, -5, 5, 16]) {
    const person = new THREE.Group(); person.position.set(x, 2.2, -54); concert.add(person);
    addTo(person, new THREE.CylinderGeometry(.24, .32, 1.05, 8), mat(0xd8e0e9), 0, .95, 0);
    addTo(person, new THREE.SphereGeometry(.19, 8, 6), skin, 0, 1.65, 0);
  }
  // Sparse standing silhouettes indicate an audience without claiming a real
  // concert floor seating chart or ticket allocation.
  const crowdCount = 420, crowdBody = new THREE.InstancedMesh(new THREE.CylinderGeometry(.18, .2, .72, 5), mat(0x68718e), crowdCount);
  const crowdHead = new THREE.InstancedMesh(new THREE.SphereGeometry(.14, 6, 4), skin, crowdCount);
  const crowdDummy = new THREE.Object3D();
  for (let i = 0; i < crowdCount; i++) {
    const column = i % 21, row = Math.floor(i / 21), x = (column - 10) * 2.35 + (row % 2) * .6, z = 35 - row * 3.5;
    crowdDummy.position.set(x, 1.08, z); crowdDummy.updateMatrix(); crowdBody.setMatrixAt(i, crowdDummy.matrix);
    crowdDummy.position.y = 1.61; crowdDummy.updateMatrix(); crowdHead.setMatrixAt(i, crowdDummy.matrix);
  }
  crowdBody.instanceMatrix.needsUpdate = true; crowdHead.instanceMatrix.needsUpdate = true;
  concert.add(crowdBody, crowdHead);
  let simulationMode = 'venue';
  function setSimulationMode(mode) { simulationMode = mode; baseball.visible = mode === 'baseball'; concert.visible = mode === 'concert'; audience.visible = mode !== 'venue'; for (const mark of baseballMarkings) mark.visible = mode !== 'concert'; }
  function updateSimulation(seconds) {
    updateAudience(seconds);
    for (const { dancers, phase } of cheerGroups) for (let i = 0; i < dancers.length; i++) {
      const dancer = dancers[i];
      dancer.position.y = .35 + Math.sin(seconds * 3 + phase + i * .8) * .055;
      dancer.rotation.y = Math.sin(seconds * 1.6 + phase + i) * .18;
    }
    if (simulationMode === 'concert') {
      for (let i = 0; i < concertBeams.length; i++) {
        concertBeams[i].rotation.z = Math.sin(seconds * 1.7 + i * .8) * .22;
        concertBeams[i].material.opacity = .14 + .09 * (1 + Math.sin(seconds * 2 + i)) * .5;
      }
      return;
    }
    if (simulationMode !== 'baseball') return;
    const phase = seconds % 5.2;
    pitcher.rotation.z = phase < 1.2 ? Math.sin(phase * 5) * .13 : 0;
    batter.rotation.y = phase > 1.45 && phase < 2.2 ? Math.sin((phase - 1.45) / .75 * Math.PI) * .75 : 0;
    if (phase < 1.45) { ball.position.set(0, 2.1, 30.6); ball.visible = false; }
    else if (phase < 2.1) { const t = (phase - 1.45) / .65; ball.position.set(t * 1.2, 2.1 + .25 * Math.sin(t * Math.PI), 30.6 + (49 - 30.6) * t); ball.visible = true; }
    else if (phase < 4.8) { const t = (phase - 2.1) / 2.7; ball.position.set(1.2 + t * 24, 2.2 + 21 * Math.sin(t * Math.PI), 49 - t * 98); ball.visible = true; }
    else ball.visible = false;
  }
  setSimulationMode('venue');

  function setAudienceDensity(fraction) {
    for (const part of audience.children) {
      if (!part.isInstancedMesh) continue;
      if (part.userData.fullCount === undefined) part.userData.fullCount = part.count;
      part.count = Math.floor(part.userData.fullCount * fraction);
    }
  }

  // Screen-space pan (fractions of the viewport height) applied after lookAt.
  let panFx = 0, panFy = 0;
  function setPan(x = 0, y = 0) { panFx = x; panFy = y; }
  function applyPan(dist, fov) {
    if (!panFx && !panFy) return;
    const unit = 2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2) * dist;
    camera.translateX(-panFx * unit); camera.translateY(panFy * unit);
  }
  function render(position, target, yaw = 0, pitch = 0, zoom = 1) {
    camera.position.set(position.x, position.y, position.z);
    const direction = new THREE.Vector3(target.x - position.x, target.y - position.y, target.z - position.z).normalize();
    direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const right = new THREE.Vector3().crossVectors(direction, new THREE.Vector3(0, 1, 0)).normalize();
    direction.applyAxisAngle(right, pitch);
    camera.lookAt(camera.position.clone().add(direction));
    camera.fov = THREE.MathUtils.clamp(70 / zoom, 38, 95); camera.updateProjectionMatrix();
    applyPan(60, camera.fov); renderer.render(scene, camera);
  }
  const raycaster = new THREE.Raycaster();
  function renderOverview(yaw = 0, tilt = 0, zoom = 1, selectedId = null) {
    streets.visible = true;
    setAudienceDensity(1);
    audience.visible = simulationMode !== 'venue';
    const reveal = THREE.MathUtils.clamp((zoom - 1.05) / 1.15, 0, 1);
    roof.visible = reveal < .99; roof.transparent = reveal > .001; roof.opacity = (1 - reveal) ** 2; roof.depthWrite = reveal < .001;
    roofInterior.visible = reveal < .99; roofInterior.transparent = reveal > .001; roofInterior.opacity = (1 - reveal) ** 2; roofInterior.depthWrite = reveal < .001;
    outerWall.transparent = reveal > .001; outerWall.opacity = 1 - reveal; outerWall.depthWrite = reveal < .001;
    roofRib.transparent = true; roofRib.opacity = 0; roofRib.depthWrite = false;
    roofLattice.visible = false;
    for (const part of roofParts) part.visible = reveal < .99;
    for (const part of sectionMeshes) { part.visible = zoom < 5.5; part.material.opacity = part.userData.sectionId === selectedId ? .45 : 0; }
    const focus = sections.find(section => section.id === selectedId);
    const focusBlend = THREE.MathUtils.smoothstep(zoom, 1.4, 4);
    const target = new THREE.Vector3(0, 19, -7);
    if (focus) { const angle = focus.angle * Math.PI / 180; target.lerp(ringPoint(angle, focus.tier.rx + 3, focus.tier.rz + 3, focus.tier.height + tierHeightOffset(focus.tier.id, angle) + 4), focusBlend); }
    const elevation = THREE.MathUtils.clamp(.78 + tilt - focusBlend * .15, .3, 1.23);
    const distance = THREE.MathUtils.clamp(240 / zoom, 12, 480);
    camera.up.set(0, 1, 0);
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(elevation) * distance, target.y + Math.sin(elevation) * distance, target.z + Math.cos(yaw) * Math.cos(elevation) * distance);
    if (focus) {
      const nearAngle = focus.angle * Math.PI / 180 + yaw;
      const near = new THREE.Vector3(target.x - Math.sin(nearAngle) * distance * .68, target.y + distance * .62 + tilt * distance * .25, target.z - Math.cos(nearAngle) * distance * .68);
      camera.position.lerp(near, THREE.MathUtils.smoothstep(zoom, 2.2, 3.4));
    }
    camera.lookAt(target); camera.fov = 58; camera.updateProjectionMatrix();
    applyPan(distance, 58); renderer.render(scene, camera);
  }
  function renderSeat(position, target, yaw = 0, pitch = 0, zoom = 1, hideAudience = false, audienceFraction = 1, roofOpacity = .9) {
    streets.visible = false;
    setAudienceDensity(audienceFraction);
    audience.visible = simulationMode !== 'venue' && !hideAudience;
    roof.visible = true; roofInterior.visible = true;
    roof.transparent = false; roof.opacity = 1; roof.depthWrite = true;
    roofInterior.transparent = false; roofInterior.opacity = 1; roofInterior.depthWrite = true;
    outerWall.transparent = false; outerWall.opacity = 1; outerWall.depthWrite = true;
    roofRib.transparent = false; roofRib.opacity = 1; roofRib.depthWrite = true;
    roofLattice.visible = true; roofLatticeMaterial.opacity = roofOpacity;
    for (const part of roofParts) part.visible = true;
    for (const part of sectionMeshes) part.visible = false;
    camera.up.set(0, 1, 0); render(position, target, yaw, pitch, zoom);
  }
  function renderHomeView(yaw = 0, pitch = 0, zoom = 1) {
    renderSeat({ x: 0, y: 42, z: 78 }, { x: 0, y: -10, z: -26 }, yaw, pitch, zoom, false, 1, .45);
  }
  function renderBaselineView(side, yaw = 0, pitch = 0, zoom = 1) {
    const a = side * 43 * Math.PI / 180, p = ringPoint(a, 68.2, 75.5, 5.8);
    renderSeat({ x: p.x, y: p.y, z: p.z }, { x: 0, y: 3, z: -8 }, yaw, pitch, zoom, false, 1, .7);
  }
  function renderTopView(zoom = 1, panX = 0, panZ = 0, yaw = 0) {
    streets.visible = false; setAudienceDensity(1); audience.visible = simulationMode !== 'venue';
    roof.visible = false; roofInterior.visible = false; roofLattice.visible = false;
    for (const part of roofParts) part.visible = false;
    for (const part of sectionMeshes) part.visible = false;
    outerWall.transparent = false; outerWall.opacity = 1; outerWall.depthWrite = true;
    camera.up.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    // At the default 16:9 canvas, the previous 155 m camera height clipped
    // the long north/south ends. Frame the complete bowl around its center.
    const topTargetZ = -7 + panZ, topHeight = THREE.MathUtils.clamp(215 / zoom, 38, 460);
    camera.position.set(panX, topHeight, topTargetZ);
    camera.lookAt(panX, 0, topTargetZ); camera.fov = 58; camera.updateProjectionMatrix(); renderer.render(scene, camera);
  }
  function renderOutfieldView(yaw = 0, pitch = 0, zoom = 1) {
    streets.visible = false; setAudienceDensity(1); audience.visible = simulationMode !== 'venue';
    roof.visible = true; roofInterior.visible = true; roofLattice.visible = true;
    roof.transparent = false; roof.opacity = 1; roof.depthWrite = true;
    roofInterior.transparent = false; roofInterior.opacity = 1; roofInterior.depthWrite = true;
    outerWall.transparent = false; outerWall.opacity = 1; outerWall.depthWrite = true;
    roofRib.transparent = false; roofRib.opacity = 1; roofRib.depthWrite = true;
    roofLatticeMaterial.opacity = .9;
    for (const part of roofParts) part.visible = true;
    for (const part of sectionMeshes) part.visible = false;
    camera.up.set(0, 1, 0);
    render({ x: 0, y: 6, z: -30 }, { x: 0, y: -2, z: 78 }, yaw, pitch, zoom);
  }
  function pickSection(x, y, width, height) {
    const hidden = sectionMeshes.filter(part => !part.visible);
    for (const part of hidden) part.visible = true;
    raycaster.setFromCamera(new THREE.Vector2(x / width * 2 - 1, -(y / height * 2 - 1)), camera);
    const id = raycaster.intersectObjects(sectionMeshes, false)[0]?.object.userData.sectionId || null;
    for (const part of hidden) part.visible = false;
    return id;
  }
  function resize(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  return { renderOverview, renderSeat, renderBaselineView, renderHomeView, renderTopView, renderOutfieldView, pickSection, setPan, resize, setSimulationMode, updateSimulation };
}
