import * as THREE from 'three';

export type ViewerMode = 'completo' | 'arquitectonico';

export type OpeningSpec = {
  id: string;
  start: number;
  end: number;
  bottom: number;
  top: number;
  tipo: 'puerta' | 'ventana';
  subtipo?: string | null;
};

export type Palette = {
  bg: number;
  lotGround: number;
  sidewalk: number;
  plinth: number;
  wallExt: number;
  wallInt: number;
  floorMain: number;
  floorBath: number;
  ceiling: number;
  roofPanel: number;
  roofFascia: number;
  roofPurlin: number;
  gutter: number;
  medianera: number;
  streetFence: number;
  fenceBase: number;
  gateMetal: number;
  doorWood: number;
  doorExt: number;
  windowFrame: number;
  glass: number;
  parkingSlab: number;
  accessConcrete: number;
  laundryRoof: number;
};

export function getPalette(mode: ViewerMode): Palette {
  if (mode === 'arquitectonico') {
    return {
      bg: 0x0f172a,
      lotGround: 0xdbe4ee,
      sidewalk: 0xcbd5e1,
      plinth: 0x94a3b8,
      wallExt: 0xf8fafc,
      wallInt: 0xf1f5f9,
      floorMain: 0xe2e8f0,
      floorBath: 0xcbd5e1,
      ceiling: 0xffffff,
      roofPanel: 0x94a3b8,
      roofFascia: 0x475569,
      roofPurlin: 0x334155,
      gutter: 0x64748b,
      medianera: 0xb8c2cc,
      streetFence: 0xe2e8f0,
      fenceBase: 0x64748b,
      gateMetal: 0x475569,
      doorWood: 0xcbd5e1,
      doorExt: 0x64748b,
      windowFrame: 0x334155,
      glass: 0x7dd3fc,
      parkingSlab: 0xdbe4ee,
      accessConcrete: 0xcbd5e1,
      laundryRoof: 0xbae6fd,
    };
  }
  return {
    bg: 0x0f172a,
    lotGround: 0x4b7746,
    sidewalk: 0x94a3b8,
    plinth: 0x78716c,
    wallExt: 0xf5f2eb,
    wallInt: 0xfafaf9,
    floorMain: 0xdccbb5,
    floorBath: 0xcbd5e1,
    ceiling: 0xf8fafc,
    roofPanel: 0x475569,
    roofFascia: 0x1e293b,
    roofPurlin: 0x1f2937,
    gutter: 0x64748b,
    medianera: 0xd6d3d1,
    streetFence: 0xf1ede4,
    fenceBase: 0x57534e,
    gateMetal: 0x27272a,
    doorWood: 0xa47148,
    doorExt: 0x3f2e21,
    windowFrame: 0x1e293b,
    glass: 0x7dd3fc,
    parkingSlab: 0x9ca3af,
    accessConcrete: 0xb8b5ae,
    laundryRoof: 0x93c5fd,
  };
}

export function createExtrudedPolygon(
  verts: number[][],
  height: number,
  color: number,
  yOffset = 0,
  opacity = 1,
  roughness = 0.78,
): THREE.Mesh {
  const shape = new THREE.Shape();
  verts.forEach(([x, y], i) => {
    // Shape sits in XY; after rotateX(-PI/2), shape Y maps to world -Z.
    // To map plan (x, y) -> world (x, -y), shape point is (x, y).
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  const geom = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, yOffset, 0);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.05,
    transparent: opacity < 1,
    opacity,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = height >= 0.15;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a wall segment along (x1, z1) -> (x2, z2) in house local coordinates,
 * with sloped top height (hStart -> hEnd) and rectangular cutouts for doors & windows.
 */
export function buildWallWithOpenings(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  thickness: number,
  hStart: number,
  hEnd: number,
  openings: OpeningSpec[],
  wallColor: number,
  pal: Palette,
): THREE.Group {
  const group = new THREE.Group();
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return group;

  const angle = Math.atan2(-dz, dx);
  group.position.set(x1, 0, z1);
  group.rotation.y = angle;

  // Build 2D elevation profile (s in [0, len], y in [0, h(s)])
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(len, 0);
  shape.lineTo(len, hEnd);
  shape.lineTo(0, hStart);
  shape.closePath();

  const clampedOpenings = openings
    .map((o) => {
      const s0 = Math.max(0.04, Math.min(len - 0.04, Math.min(o.start, o.end)));
      const s1 = Math.max(0.04, Math.min(len - 0.04, Math.max(o.start, o.end)));
      const hLocalMin = Math.min(
        hStart + ((hEnd - hStart) * s0) / len,
        hStart + ((hEnd - hStart) * s1) / len,
      );
      const b0 = Math.max(0.005, o.bottom);
      const t0 = Math.min(hLocalMin - 0.06, o.top);
      return { ...o, s0, s1, b0, t0 };
    })
    .filter((o) => o.s1 - o.s0 > 0.1 && o.t0 - o.b0 > 0.1);

  for (const op of clampedOpenings) {
    const hole = new THREE.Path();
    hole.moveTo(op.s0, op.b0);
    hole.lineTo(op.s1, op.b0);
    hole.lineTo(op.s1, op.t0);
    hole.lineTo(op.s0, op.t0);
    hole.closePath();
    shape.holes.push(hole);
  }

  const wallGeom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
  });
  wallGeom.translate(0, 0, -thickness / 2);
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColor,
    roughness: 0.85,
    metalness: 0.02,
  });
  const wallMesh = new THREE.Mesh(wallGeom, wallMat);
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  // Add frames, glass, and door leaves inside openings
  const frameMat = new THREE.MeshStandardMaterial({
    color: pal.windowFrame,
    roughness: 0.4,
    metalness: 0.55,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: pal.glass,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });

  for (const op of clampedOpenings) {
    const ow = op.s1 - op.s0;
    const oh = op.t0 - op.b0;
    const cx = (op.s0 + op.s1) / 2;
    const cy = (op.b0 + op.t0) / 2;

    if (op.tipo === 'ventana') {
      const fThick = 0.04;
      const fDepth = thickness * 0.72;
      // Top & bottom frame rails
      const hBarGeom = new THREE.BoxGeometry(ow, fThick, fDepth);
      const topBar = new THREE.Mesh(hBarGeom, frameMat);
      topBar.position.set(cx, op.t0 - fThick / 2, 0);
      const botBar = new THREE.Mesh(hBarGeom, frameMat);
      botBar.position.set(cx, op.b0 + fThick / 2, 0);
      group.add(topBar, botBar);

      // Left, right & center mullion
      const vBarGeom = new THREE.BoxGeometry(fThick, oh, fDepth);
      const leftBar = new THREE.Mesh(vBarGeom, frameMat);
      leftBar.position.set(op.s0 + fThick / 2, cy, 0);
      const rightBar = new THREE.Mesh(vBarGeom, frameMat);
      rightBar.position.set(op.s1 - fThick / 2, cy, 0);
      group.add(leftBar, rightBar);

      if (ow >= 1.1) {
        const midBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.03, oh - fThick * 2, fDepth * 0.65),
          frameMat,
        );
        midBar.position.set(cx, cy, 0);
        group.add(midBar);
      }

      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(ow - fThick * 2, oh - fThick * 2, 0.015),
        glassMat,
      );
      glass.position.set(cx, cy, 0);
      group.add(glass);
    } else {
      // Door frame + slightly ajar leaf
      const isExt = op.id === 'puerta_principal' || op.id === 'puerta_servicio_cocina';
      const doorMat = new THREE.MeshStandardMaterial({
        color: isExt ? pal.doorExt : pal.doorWood,
        roughness: 0.58,
        metalness: isExt ? 0.15 : 0.05,
      });
      const jambW = 0.04;
      const jambD = thickness + 0.02;
      const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, oh, jambD), doorMat);
      leftJamb.position.set(op.s0 + jambW / 2, cy, 0);
      const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, oh, jambD), doorMat);
      rightJamb.position.set(op.s1 - jambW / 2, cy, 0);
      const headJamb = new THREE.Mesh(new THREE.BoxGeometry(ow, jambW, jambD), doorMat);
      headJamb.position.set(cx, op.t0 - jambW / 2, 0);
      group.add(leftJamb, rightJamb, headJamb);

      // Door leaf hinged at s0, slightly open 20 deg for depth cue
      const leafW = ow - jambW * 2;
      const leafH = oh - jambW;
      const pivot = new THREE.Group();
      pivot.position.set(op.s0 + jambW, op.b0, 0);
      pivot.rotation.y = isExt ? -0.32 : 0.35;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.045), doorMat);
      leaf.position.set(leafW / 2, leafH / 2, 0);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      pivot.add(leaf);

      // Handle
      const handleMat = new THREE.MeshStandardMaterial({
        color: 0xd4d4d8,
        roughness: 0.3,
        metalness: 0.85,
      });
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.09), handleMat);
      handle.position.set(leafW - 0.1, 0.98, 0);
      pivot.add(handle);

      group.add(pivot);
    }
  }

  return group;
}

/**
 * Builds the 1-water 25 % sloped metallic thermoacoustic roof, purlins, fascia,
 * and rear gutter + downspouts along z = -aleroPost (4->3 drainage).
 */
export function buildSlopedRoof(
  W: number,
  D: number,
  hLow: number,
  pendPct: number,
  aleroFront: number,
  aleroPost: number,
  aleroWest: number,
  aleroEast: number,
  npt: number,
  pal: Palette,
): THREE.Group {
  const group = new THREE.Group();
  const s = pendPct / 100;
  const xMin = -aleroWest;
  const xMax = W + aleroEast;
  const zMin = -aleroPost;
  const zMax = D + aleroFront;
  const roofW = xMax - xMin;
  const roofDepthHoriz = zMax - zMin;
  const roofDepthSlope = roofDepthHoriz * Math.hypot(1, s);
  const slopeAngle = Math.atan(s);

  const zMid = (zMin + zMax) / 2;
  const yMid = hLow + s * zMid;

  // Main thermoacoustic panel tilted by -slopeAngle around X (rises toward +Z)
  const panelThick = 0.075;
  const panelGroup = new THREE.Group();
  panelGroup.position.set((xMin + xMax) / 2, yMid + panelThick / 2 + 0.06, zMid);
  panelGroup.rotation.x = -slopeAngle;

  const panelMat = new THREE.MeshStandardMaterial({
    color: pal.roofPanel,
    roughness: 0.42,
    metalness: 0.48,
  });
  const mainPanel = new THREE.Mesh(
    new THREE.BoxGeometry(roofW, panelThick, roofDepthSlope),
    panelMat,
  );
  mainPanel.castShadow = true;
  mainPanel.receiveShadow = true;
  panelGroup.add(mainPanel);

  // Subtle standing-seam ribs along slope for metallic roof realism
  const ribMat = new THREE.MeshStandardMaterial({
    color: pal.roofFascia,
    roughness: 0.35,
    metalness: 0.6,
  });
  const ribCount = Math.floor(roofW / 0.85);
  for (let i = 0; i <= ribCount; i++) {
    const rx = -roofW / 2 + (i * roofW) / ribCount;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, roofDepthSlope), ribMat);
    rib.position.set(rx, panelThick / 2 + 0.015, 0);
    panelGroup.add(rib);
  }

  // Perimeter fascia/flashing
  const fasciaH = 0.14;
  const frontFascia = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.04, fasciaH, 0.04), ribMat);
  frontFascia.position.set(0, -0.01, roofDepthSlope / 2);
  const backFascia = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.04, fasciaH, 0.04), ribMat);
  backFascia.position.set(0, -0.01, -roofDepthSlope / 2);
  const leftFascia = new THREE.Mesh(new THREE.BoxGeometry(0.04, fasciaH, roofDepthSlope + 0.04), ribMat);
  leftFascia.position.set(-roofW / 2, -0.01, 0);
  const rightFascia = new THREE.Mesh(new THREE.BoxGeometry(0.04, fasciaH, roofDepthSlope + 0.04), ribMat);
  rightFascia.position.set(roofW / 2, -0.01, 0);
  panelGroup.add(frontFascia, backFascia, leftFascia, rightFascia);

  // Visible structural metal purlins underneath (especially visible under front 1.20 m eave)
  const purlinMat = new THREE.MeshStandardMaterial({
    color: pal.roofPurlin,
    roughness: 0.5,
    metalness: 0.6,
  });
  const nPurlins = 7;
  for (let i = 0; i < nPurlins; i++) {
    const pz = -roofDepthSlope / 2 + 0.25 + (i * (roofDepthSlope - 0.5)) / (nPurlins - 1);
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(roofW - 0.08, 0.08, 0.05), purlinMat);
    purlin.position.set(0, -panelThick / 2 - 0.045, pz);
    purlin.castShadow = true;
    panelGroup.add(purlin);
  }

  group.add(panelGroup);

  // Rear rainwater gutter along z = zMin (-0.45 m) + 2 vertical PVC downspouts
  const gutterMat = new THREE.MeshStandardMaterial({
    color: pal.gutter,
    roughness: 0.45,
    metalness: 0.4,
  });
  const yRearEave = hLow + s * zMin;
  const gutter = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.1, 0.12), gutterMat);
  gutter.position.set((xMin + xMax) / 2, yRearEave - 0.04, zMin - 0.06);
  gutter.castShadow = true;
  group.add(gutter);

  const downspoutH = yRearEave + npt;
  for (const dxPos of [0.25, W - 0.25]) {
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, downspoutH, 10),
      gutterMat,
    );
    pipe.position.set(dxPos, downspoutH / 2 - npt, -0.06);
    pipe.castShadow = true;
    group.add(pipe);
  }

  return group;
}

/**
 * Builds the semi-covered light roof canopy over the western laundry corridor (P1–P4).
 */
export function buildLaundryCanopy(npt: number, pal: Palette): THREE.Group {
  const group = new THREE.Group();
  const lx1 = -1.35;
  const lx2 = -0.05;
  const lz1 = 0.0;
  const lz2 = 3.4;
  const cw = lx2 - lx1;
  const cl = lz2 - lz1;
  const cx = (lx1 + lx2) / 2;
  const cz = (lz1 + lz2) / 2;
  const hHigh = 2.48;
  const slope = 0.12;

  const frameMat = new THREE.MeshStandardMaterial({
    color: pal.roofPurlin,
    roughness: 0.45,
    metalness: 0.65,
  });
  const polyMat = new THREE.MeshStandardMaterial({
    color: pal.laundryRoof,
    roughness: 0.2,
    metalness: 0.1,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
  });

  // Translucent polycarbonate panel sloping gently away from house wall
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.03, cl), polyMat);
  canopy.position.set(cx, hHigh - (cw * slope) / 2, cz);
  canopy.rotation.z = Math.atan(slope);
  canopy.castShadow = false;
  group.add(canopy);

  // Outer light metal posts down to ground (-npt)
  const postH = hHigh - cw * slope + npt;
  for (const pz of [lz1 + 0.15, cz, lz2 - 0.15]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, postH, 0.06), frameMat);
    post.position.set(lx1 + 0.05, postH / 2 - npt, pz);
    post.castShadow = true;
    group.add(post);
  }

  // Outer longitudinal beam
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, cl), frameMat);
  beam.position.set(lx1 + 0.05, hHigh - cw * slope - 0.04, cz);
  group.add(beam);

  return group;
}

/**
 * Builds the pedestrian access steps + sloped ramp from ground (-npt) to NPT (0)
 * in front of puerta_principal (x = 4.20..5.80, z = 5.50..7.25).
 */
export function buildAccessRampAndSteps(D: number, npt: number, pal: Palette): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: pal.accessConcrete,
    roughness: 0.85,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: pal.roofFascia,
    roughness: 0.4,
    metalness: 0.7,
  });

  // Top landing right outside puerta_principal (x = 4.20..5.80, z = D..D+0.55)
  const landing = new THREE.Mesh(new THREE.BoxGeometry(1.6, npt, 0.55), mat);
  landing.position.set(5.0, -npt / 2, D + 0.275);
  landing.castShadow = true;
  landing.receiveShadow = true;
  group.add(landing);

  // 3 Steps on the right half (x = 5.05..5.80)
  const nSteps = 3;
  const tread = 0.32;
  const rise = npt / nSteps;
  for (let i = 0; i < nSteps; i++) {
    const sh = npt - (i + 1) * rise;
    if (sh <= 0.01) continue;
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.75, sh, tread), mat);
    step.position.set(5.425, -npt + sh / 2, D + 0.55 + tread * (i + 0.5));
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
  }

  // Sloped ramp on the left half (x = 4.20..5.05, z = D+0.55..D+1.75)
  const rampLen = 1.2;
  const rampShape = new THREE.Shape();
  rampShape.moveTo(0, 0);
  rampShape.lineTo(rampLen, 0);
  rampShape.lineTo(0, npt);
  rampShape.closePath();
  const rampGeom = new THREE.ExtrudeGeometry(rampShape, { depth: 0.85, bevelEnabled: false });
  // Map shape X -> +Z (outward), shape Y -> +Y (up), extrude depth -> +X
  rampGeom.rotateY(-Math.PI / 2);
  rampGeom.translate(5.05, -npt, D + 0.55);
  const rampMesh = new THREE.Mesh(rampGeom, mat);
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  group.add(rampMesh);

  // Minimal metallic handrail on outer ramp edge (x = 4.24)
  const railAngle = Math.atan2(npt, rampLen);
  const railLen = Math.hypot(rampLen, npt);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, railLen, 8), railMat);
  bar.rotation.x = Math.PI / 2 + railAngle;
  bar.position.set(4.24, -npt / 2 + 0.85, D + 0.55 + rampLen / 2);
  group.add(bar);

  for (const [rz, ry] of [
    [D + 0.58, 0],
    [D + 0.55 + rampLen - 0.04, -npt],
  ]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 8), railMat);
    p.position.set(4.24, ry + 0.425, rz);
    group.add(p);
  }

  return group;
}

/**
 * Builds the lot perimeter fence differentiating the 2 existing medianeras (0->1, 1->2)
 * from the new street walls (2->16), with exact openings for the motorized sliding gate
 * (5.40 m) and pedestrian gate (1.10 m) along edge 2->1.
 */
export function buildFenceAndGates(
  lotVerts: number[][],
  fenceH: number,
  portonS0: number,
  portonS1: number,
  peatS0: number,
  peatS1: number,
  pal: Palette,
): THREE.Group {
  const group = new THREE.Group();
  const medMat = new THREE.MeshStandardMaterial({ color: pal.medianera, roughness: 0.9 });
  const streetMat = new THREE.MeshStandardMaterial({ color: pal.streetFence, roughness: 0.82 });
  const baseMat = new THREE.MeshStandardMaterial({ color: pal.fenceBase, roughness: 0.85 });
  const metalMat = new THREE.MeshStandardMaterial({
    color: pal.gateMetal,
    roughness: 0.38,
    metalness: 0.65,
  });
  const motorMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.4,
  });

  const nVerts = lotVerts.length > 1 &&
    Math.hypot(
      lotVerts[0][0] - lotVerts[lotVerts.length - 1][0],
      lotVerts[0][1] - lotVerts[lotVerts.length - 1][1],
    ) < 1e-3
    ? lotVerts.length - 1
    : lotVerts.length;

  const addWallSpan = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    isMedianera: boolean,
  ) => {
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 0.05) return;
    const thickness = 0.15;
    const angle = Math.atan2(by - ay, bx - ax);

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(len, fenceH, thickness),
      isMedianera ? medMat : streetMat,
    );
    mesh.position.set((ax + bx) / 2, fenceH / 2, -(ay + by) / 2);
    mesh.rotation.y = angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Coping cap on top
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(len + 0.02, 0.06, thickness + 0.04),
      baseMat,
    );
    cap.position.set((ax + bx) / 2, fenceH + 0.03, -(ay + by) / 2);
    cap.rotation.y = angle;
    group.add(cap);
  };

  for (let i = 0; i < nVerts; i++) {
    const [x1, y1] = lotVerts[i];
    const [x2, y2] = lotVerts[(i + 1) % nVerts];
    const isMedianera = i === 0 || i === 1;

    if (i === 2) {
      // Edge 2->1 (main street frontage): cut porton_vehicular and puerta_peatonal_calle
      const edgeLen = Math.hypot(x2 - x1, y2 - y1);
      const ux = (x2 - x1) / edgeLen;
      const uy = (y2 - y1) / edgeLen;
      const angle = Math.atan2(uy, ux);
      const ptAt = (s: number): [number, number] => [x1 + ux * s, y1 + uy * s];

      const cuts: [number, number][] = [
        [Math.max(0, portonS0), Math.min(edgeLen, portonS1)],
        [Math.max(0, peatS0), Math.min(edgeLen, peatS1)],
      ];
      cuts.sort((a, b) => a[0] - b[0]);

      let cursor = 0;
      for (const [c0, c1] of cuts) {
        if (c0 - cursor > 0.08) {
          const [ax, ay] = ptAt(cursor);
          const [bx, by] = ptAt(c0);
          addWallSpan(ax, ay, bx, by, false);
        }
        cursor = c1;
      }
      if (edgeLen - cursor > 0.08) {
        const [ax, ay] = ptAt(cursor);
        addWallSpan(ax, ay, x2, y2, false);
      }

      // Reinforced pillars flanking sliding gate & pedestrian gate
      for (const ps of [portonS0, portonS1, peatS0, peatS1]) {
        const [px, py] = ptAt(ps);
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.28, fenceH + 0.14, 0.28), baseMat);
        pillar.position.set(px, (fenceH + 0.14) / 2, -py);
        pillar.rotation.y = angle;
        pillar.castShadow = true;
        group.add(pillar);
      }

      // Sliding motorized gate (5.40 m) with horizontal steel slats + track + motor box
      const gateLen = portonS1 - portonS0;
      const [gmX, gmY] = ptAt((portonS0 + portonS1) / 2);
      const gateGroup = new THREE.Group();
      gateGroup.position.set(gmX, 0, -gmY);
      gateGroup.rotation.y = angle;

      // Perimeter steel frame
      const gH = fenceH - 0.08;
      const topR = new THREE.Mesh(new THREE.BoxGeometry(gateLen, 0.07, 0.07), metalMat);
      topR.position.set(0, gH, 0);
      const botR = new THREE.Mesh(new THREE.BoxGeometry(gateLen, 0.07, 0.07), metalMat);
      botR.position.set(0, 0.09, 0);
      const leftR = new THREE.Mesh(new THREE.BoxGeometry(0.07, gH, 0.07), metalMat);
      leftR.position.set(-gateLen / 2 + 0.035, gH / 2 + 0.04, 0);
      const rightR = new THREE.Mesh(new THREE.BoxGeometry(0.07, gH, 0.07), metalMat);
      rightR.position.set(gateLen / 2 - 0.035, gH / 2 + 0.04, 0);
      gateGroup.add(topR, botR, leftR, rightR);

      // Horizontal modern metal slats
      const nSlats = 10;
      for (let k = 0; k < nSlats; k++) {
        const sy = 0.24 + (k * (gH - 0.34)) / (nSlats - 1);
        const slat = new THREE.Mesh(new THREE.BoxGeometry(gateLen - 0.12, 0.12, 0.03), metalMat);
        slat.position.set(0, sy, 0);
        slat.castShadow = true;
        gateGroup.add(slat);
      }

      // Bottom floor rail + electric motor housing safely INSIDE the lot (+Z) behind pillar
      const rail = new THREE.Mesh(new THREE.BoxGeometry(gateLen + 2.2, 0.03, 0.05), metalMat);
      rail.position.set(0.9, 0.02, 0.08);
      gateGroup.add(rail);

      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.24), motorMat);
      motor.position.set(gateLen / 2 + 0.32, 0.19, 0.24);
      motor.castShadow = true;
      gateGroup.add(motor);

      group.add(gateGroup);

      // Pedestrian metal gate (1.10 m)
      const peatLen = peatS1 - peatS0;
      const [pmX, pmY] = ptAt((peatS0 + peatS1) / 2);
      const peatGroup = new THREE.Group();
      peatGroup.position.set(pmX, 0, -pmY);
      peatGroup.rotation.y = angle;
      const peatLeaf = new THREE.Mesh(new THREE.BoxGeometry(peatLen - 0.08, gH, 0.05), metalMat);
      peatLeaf.position.set(0, gH / 2 + 0.04, 0);
      peatLeaf.castShadow = true;
      peatGroup.add(peatLeaf);
      group.add(peatGroup);
    } else {
      addWallSpan(x1, y1, x2, y2, isMedianera);
    }
  }

  return group;
}

/**
 * Builds scaled 3D interior furniture + laundry appliances (only used in 'completo' mode).
 * Coordinates are in house local frame (x in [0, 9.5], z in [0, 5.5], y = 0 at NPT).
 */
export function buildInteriorFurniture(): THREE.Group {
  const g = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8d6346, roughness: 0.65 });
  const lightWoodMat = new THREE.MeshStandardMaterial({ color: 0xc8a986, roughness: 0.7 });
  const fabricSofa = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
  const bedSheet = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });
  const blanket = new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.85 });
  const ceramic = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.08 });
  const stoneTop = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.15 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.75 });
  const showerGlass = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.1,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };

  // --- 1. DORMITORIO MÁSTER (x: 0..3.8, z: 2.0..5.5) ---
  // Queen bed against west wall (x = 0.2..2.2, z = 3.75)
  addBox(2.0, 0.35, 1.65, 1.18, 0.175, 3.75, woodMat);
  addBox(1.94, 0.22, 1.58, 1.18, 0.44, 3.75, bedSheet);
  addBox(1.25, 0.06, 1.6, 1.52, 0.56, 3.75, blanket);
  addBox(0.08, 1.1, 1.72, 0.2, 0.55, 3.75, woodMat); // headboard
  // 2 pillows
  addBox(0.38, 0.13, 0.62, 0.46, 0.61, 3.35, ceramic);
  addBox(0.38, 0.13, 0.62, 0.46, 0.61, 4.15, ceramic);
  // 2 nightstands
  addBox(0.45, 0.48, 0.45, 0.42, 0.24, 2.62, lightWoodMat);
  addBox(0.45, 0.48, 0.45, 0.42, 0.24, 4.88, lightWoodMat);

  // --- 2. VESTIDOR (x: 0..1.6, z: 0..2.0) — protegido lejos de humedad ---
  addBox(0.46, 2.15, 1.65, 0.39, 1.075, 1.0, lightWoodMat); // west closet
  addBox(0.92, 2.15, 0.48, 1.06, 1.075, 0.38, lightWoodMat); // rear closet

  // --- 3. BAÑO MÁSTER (x: 1.6..3.8, z: 0..2.0) — muro húmedo compartido x=3.8 ---
  addBox(0.5, 0.82, 0.8, 3.45, 0.41, 1.48, lightWoodMat); // vanity on wet wall x=3.8
  addBox(0.52, 0.04, 0.82, 3.45, 0.84, 1.48, ceramic);
  addBox(0.42, 0.42, 0.62, 3.28, 0.21, 0.48, ceramic); // toilet
  addBox(0.42, 0.4, 0.18, 3.28, 0.6, 0.22, ceramic); // tank
  // Walk-in shower glass screen (back-left x=1.68..2.64, z=0.14..1.02)
  addBox(0.94, 1.95, 0.02, 2.16, 0.975, 1.02, showerGlass);

  // --- 4. MEDIO BAÑO SOCIAL SIN DUCHA (x: 3.8..5.1, z: 0..2.0) — espalda con espalda con baño máster ---
  addBox(0.46, 0.82, 0.7, 4.13, 0.41, 1.4, lightWoodMat); // vanity on shared wet wall x=3.8
  addBox(0.48, 0.04, 0.72, 4.13, 0.84, 1.4, ceramic);
  addBox(0.42, 0.42, 0.62, 4.41, 0.21, 0.48, ceramic); // toilet
  addBox(0.42, 0.4, 0.18, 4.41, 0.6, 0.22, ceramic); // tank

  // --- 5. SALA — COMEDOR EN L (Sala x: 3.8..7.1, Comedor ampliado 4.40 m atrás-derecha x: 5.1..9.5, z: 0..2.2) ---
  // Dining table (1.60×0.90 m centered at x=7.05, separated from half-bath by x=5.1 wall)
  addBox(1.6, 0.06, 0.9, 7.05, 0.75, 1.13, woodMat);
  for (const [lx, lz] of [
    [6.35, 0.76],
    [7.75, 0.76],
    [6.35, 1.5],
    [7.75, 1.5],
  ]) {
    addBox(0.06, 0.72, 0.06, lx, 0.36, lz, woodMat);
  }
  // 6 dining chairs
  for (const [cx, cz] of [
    [6.52, 0.46],
    [7.05, 0.46],
    [7.58, 0.46],
    [6.52, 1.8],
    [7.05, 1.8],
    [7.58, 1.8],
  ]) {
    addBox(0.4, 0.44, 0.4, cx, 0.22, cz, lightWoodMat);
    addBox(0.4, 0.45, 0.06, cx, 0.66, cz < 1.13 ? cz - 0.17 : cz + 0.17, lightWoodMat);
  }

  // Living room sofa (facing TV on wall x=3.8, clear of breakfast bar)
  addBox(0.84, 0.42, 1.9, 5.98, 0.21, 4.0, fabricSofa);
  addBox(0.2, 0.78, 1.9, 6.28, 0.39, 4.0, fabricSofa); // backrest
  addBox(0.84, 0.56, 0.18, 5.98, 0.28, 3.12, fabricSofa); // armrest
  addBox(0.84, 0.56, 0.18, 5.98, 0.28, 4.88, fabricSofa); // armrest
  // Coffee table + TV console + rug
  addBox(0.55, 0.38, 0.85, 4.98, 0.19, 3.98, lightWoodMat);
  addBox(0.3, 0.55, 1.4, 4.01, 0.275, 4.05, woodMat); // TV console against x=3.8
  addBox(2.0, 0.015, 2.2, 5.3, 0.01, 4.0, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.95 }));

  // --- 6. COCINA INTEGRADA (x: 7.1..9.5, z: 2.2..5.5): fregadero al ESTE (garaje) y estufa al FRENTE ---
  // East counter under garage window (x=8.74..9.34, z=3.15..5.34)
  addBox(0.6, 0.88, 2.2, 9.04, 0.44, 4.25, lightWoodMat);
  addBox(0.63, 0.05, 2.22, 9.04, 0.9, 4.25, stoneTop);
  // Front counter along solid street wall (x=7.2..8.74, z=4.74..5.34)
  addBox(1.56, 0.88, 0.6, 7.97, 0.44, 5.04, lightWoodMat);
  addBox(1.58, 0.05, 0.63, 7.97, 0.9, 5.04, stoneTop);
  // Upper cabinets along solid front wall
  addBox(1.6, 0.65, 0.34, 8.0, 1.88, 5.22, lightWoodMat);
  // Sink basin under east garage window + stove cooktop on front counter
  addBox(0.46, 0.04, 0.82, 9.03, 0.93, 4.12, steelMat);
  addBox(0.6, 0.04, 0.48, 7.85, 0.93, 5.04, new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3 }));
  // Fridge at rear-east end of kitchen (x=8.68..9.34, z=2.35..3.05)
  addBox(0.68, 1.78, 0.7, 9.01, 0.89, 2.7, steelMat);
  // Open breakfast bar separating living & kitchen
  addBox(0.45, 0.92, 1.75, 7.48, 0.46, 3.32, lightWoodMat);
  addBox(0.5, 0.05, 1.8, 7.48, 0.94, 3.32, stoneTop);

  // --- 7. LAVANDERÍA (pasillo oeste x = -1.3..-0.1, z = 0.2..3.2, a nivel suelo -0.45) ---
  addBox(0.65, 0.88, 0.65, -0.52, -0.45 + 0.44, 1.15, ceramic); // washer
  addBox(0.62, 0.86, 0.85, -0.52, -0.45 + 0.43, 2.1, new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 })); // sink

  return g;
}

/**
 * Builds a clean low-poly architectural 3D vehicle (SUV or Compact) oriented along local +Z.
 */
export function buildCar3D(
  width: number,
  length: number,
  bodyH: number,
  cabinH: number,
  bodyColor: number,
): THREE.Group {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.32,
    metalness: 0.45,
  });
  const cabinGlass = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.15,
    metalness: 0.6,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.3, metalness: 0.7 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0x713f12, roughness: 0.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, roughness: 0.2 });

  const wheelR = 0.33;
  // Lower body
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, bodyH, length), bodyMat);
  body.position.set(0, wheelR + bodyH / 2 - 0.06, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  car.add(body);

  // Upper cabin
  const cabLen = length * 0.54;
  const cabW = width * 0.86;
  const cabY = wheelR + bodyH - 0.06 + cabinH / 2;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabinH, cabLen), bodyMat);
  cabin.position.set(0, cabY, -length * 0.06);
  cabin.castShadow = true;
  car.add(cabin);

  // Tinted glass band around cabin
  const glassBand = new THREE.Mesh(
    new THREE.BoxGeometry(cabW + 0.02, cabinH * 0.68, cabLen + 0.02),
    cabinGlass,
  );
  glassBand.position.set(0, cabY + 0.02, -length * 0.06);
  car.add(glassBand);

  // 4 Wheels
  const wheelGeom = new THREE.CylinderGeometry(wheelR, wheelR, 0.22, 16);
  wheelGeom.rotateZ(Math.PI / 2);
  const rimGeom = new THREE.CylinderGeometry(wheelR * 0.55, wheelR * 0.55, 0.24, 12);
  rimGeom.rotateZ(Math.PI / 2);

  for (const wx of [-width / 2 + 0.06, width / 2 - 0.06]) {
    for (const wz of [-length * 0.31, length * 0.31]) {
      const wMesh = new THREE.Mesh(wheelGeom, wheelMat);
      wMesh.position.set(wx, wheelR, wz);
      wMesh.castShadow = true;
      const rMesh = new THREE.Mesh(rimGeom, rimMat);
      rMesh.position.set(wx, wheelR, wz);
      car.add(wMesh, rMesh);
    }
  }

  // Headlights (+Z front) and taillights (-Z rear)
  for (const lx of [-width * 0.34, width * 0.34]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.04), headMat);
    hl.position.set(lx, wheelR + bodyH * 0.55, length / 2 + 0.01);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.04), tailMat);
    tl.position.set(lx, wheelR + bodyH * 0.55, -length / 2 - 0.01);
    car.add(hl, tl);
  }

  return car;
}
