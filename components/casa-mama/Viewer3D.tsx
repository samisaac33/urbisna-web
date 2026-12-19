'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  buildAccessRampAndSteps,
  buildCar3D,
  buildFenceAndGates,
  buildInteriorFurniture,
  buildLaundryCanopy,
  buildSlopedRoof,
  buildWallWithOpenings,
  createExtrudedPolygon,
  getPalette,
  type OpeningSpec,
  type ViewerMode,
} from './sceneBuilders';

export type PresupuestoPartida = {
  codigo: string;
  etapa: 'obra_gris' | 'acabados';
  capitulo: string;
  rubro: string;
  unidad: string;
  cantidad: number;
  precio_unitario_usd: number;
  subtotal_usd: number;
  es_exterior: boolean;
  formula: string;
};

export type VerificacionCubierta = {
  tipo: string;
  aguas: number;
  pendiente_pct: number;
  direccion_caida: string;
  lado_alto: string;
  cielo_raso: string;
  altura_libre_cielo_m: number;
  altura_habitable_min_nec_m: number;
  altura_bajo_estructura_lado_bajo_m: number;
  altura_bajo_estructura_lado_alto_m: number;
  desnivel_cubierta_m: number;
  plenum_min_m: number;
  plenum_max_m: number;
  alero_posterior_m: number;
  holgura_medianera_posterior_m: number;
  altura_alero_posterior_rasante_m: number;
  alero_frontal_m: number;
  holgura_frente_calle_m: number;
  area_inclinada_m2: number;
  todos_ambientes_cumplen: boolean;
  nota_sin_losa: string;
  ambientes: {
    id: string;
    nombre: string;
    tipo: string;
    area_m2: number;
    altura_cielo_raso_m: number;
    altura_bajo_estructura_min_m: number;
    altura_bajo_estructura_max_m: number;
    plenum_min_m: number;
    plenum_max_m: number;
    cumple_habitable: boolean;
  }[];
};

export type PresupuestoData = {
  fase: number;
  estado: string;
  moneda: string;
  proposito: string;
  alcance: string;
  nivel_constructivo: string;
  referencia_precios: string;
  area_cubierta_m2: number;
  area_lote_m2: number;
  resumen: {
    obra_gris_usd: number;
    obra_gris_pct: number;
    acabados_usd: number;
    acabados_pct: number;
    costo_directo_usd: number;
    solo_edificacion_usd: number;
    obras_exteriores_y_cerramiento_usd: number;
    imprevistos_pct: number;
    imprevistos_usd: number;
    total_viabilidad_usd: number;
    costo_m2_edificacion_usd: number;
    costo_m2_directo_total_usd: number;
    costo_m2_con_imprevistos_usd: number;
  };
  parametros_financieros: {
    imprevistos_pct: number;
    iva_aplicable: boolean;
    nota_iva: string;
  };
  criterios_alcance: Record<string, string | boolean>;
  exclusiones: string[];
  verificacion_cubierta: VerificacionCubierta;
  capitulos: { capitulo: string; etapa: string; subtotal_usd: number; items: number }[];
  partidas: PresupuestoPartida[];
};

export type MarcoLocal = {
  origin: [number, number];
  u: [number, number];
  n: [number, number];
  W: number;
  D: number;
  v1: [number, number];
  v2: [number, number];
  v3: [number, number];
  v4: [number, number];
  t_21: [number, number];
  n_21: [number, number];
};

export type VanoData = {
  id: string;
  muro: string;
  posicion_m: [number, number];
  hasta_m?: [number, number] | null;
  ancho_m: number;
  tipo: 'puerta' | 'ventana';
  subtipo?: string | null;
};

export type CubiertaData = {
  tipo?: string;
  aguas?: number;
  pendiente_pct?: number;
  direccion_caida?: string;
  altura_libre_cielo_m?: number;
  altura_bajo_estructura_lado_bajo_m?: number;
  altura_bajo_estructura_lado_alto_m?: number;
  alero_frontal_m?: number;
  alero_posterior_m?: number;
  alero_lateral_oeste_m?: number;
  alero_lateral_este_m?: number;
};

export type ProjectData = {
  proyecto?: { nombre?: string; npt_m?: number };
  terreno: { vertices: number[][]; area_m2: number };
  marco_local?: MarcoLocal;
  edificacion: {
    altura_m: number;
    huella: number[][];
    espesor_muro_m: number;
    area_cubierta_m2: number;
    cos: number;
  };
  ambientes: {
    id: string;
    nombre: string;
    tipo?: string;
    vertices: number[][];
    altura_m: number;
  }[];
  cerramiento: { altura_m: number };
  areas_exteriores: { id: string; nombre: string; vertices: number[][] }[];
  cisterna: { centro_m: number[]; profundidad_m: number; volumen_m3: number };
  vanos?: VanoData[];
  solar: { tarde_desde_oeste: boolean };
  cubierta?: CubiertaData;
  acabados?: Record<string, unknown>;
  presupuesto?: PresupuestoData | null;
};

type SunPreset = 'manana' | 'mediodia' | 'tarde' | 'difuso';
type CameraPreset = 'esquina' | 'fachada' | 'planta' | 'posterior';

type ToggleState = {
  techo: boolean;
  cielo: boolean;
  muros: boolean;
  exteriores: boolean;
  cerramiento: boolean;
  etiquetas: boolean;
  mobiliario: boolean;
};

const SUN_CONFIG: Record<SunPreset, { pos: [number, number, number]; intensity: number; color: number }> = {
  manana: { pos: [26, 16, -6], intensity: 1.2, color: 0xfff8e7 },
  mediodia: { pos: [10, 32, -8], intensity: 1.35, color: 0xffffff },
  tarde: { pos: [-18, 13, 6], intensity: 1.3, color: 0xffe0b2 },
  difuso: { pos: [8, 22, 12], intensity: 0.25, color: 0xe2e8f0 },
};

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  esquina: { pos: [4.5, 11.5, 14.5], target: [9.2, 1.5, -7.8] },
  fachada: { pos: [17.0, 6.2, 11.2], target: [9.5, 1.8, -7.2] },
  planta: { pos: [8.8, 22.0, -5.5], target: [8.8, 0.5, -7.8] },
  posterior: { pos: [1.5, 9.0, -21.5], target: [9.2, 1.6, -8.5] },
};

function makeLabelSprite(text: string, bg: string, fg: string, scaleX = 3.6): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(12, 14, 488, 84, 18);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 58);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const spr = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }),
  );
  spr.scale.set(scaleX, (scaleX * 112) / 512, 1);
  return spr;
}

export default function Viewer3D({
  data,
  mode = 'completo',
}: {
  data: ProjectData;
  mode?: ViewerMode;
}) {
  const isCompleto = mode === 'completo';
  const mountRef = useRef<HTMLDivElement>(null);

  const sceneRef = useRef<{
    roof?: THREE.Object3D;
    ceiling?: THREE.Object3D;
    walls?: THREE.Object3D;
    exteriores?: THREE.Object3D;
    fence?: THREE.Object3D;
    labels?: THREE.Object3D;
    furniture?: THREE.Object3D;
    sun?: THREE.DirectionalLight;
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    camGoal?: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
  }>({});

  const [sunPreset, setSunPreset] = useState<SunPreset>('tarde');
  const [activeCam, setActiveCam] = useState<CameraPreset>('esquina');
  const [toggles, setToggles] = useState<ToggleState>({
    techo: true,
    cielo: true,
    muros: true,
    exteriores: true,
    cerramiento: true,
    etiquetas: true,
    mobiliario: isCompleto,
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const pal = getPalette(mode);
    const npt = data.proyecto?.npt_m ?? 0.45;
    const cub = data.cubierta ?? {};
    const hCielo = cub.altura_libre_cielo_m ?? data.edificacion.altura_m ?? 2.55;
    const hLow = cub.altura_bajo_estructura_lado_bajo_m ?? 2.7;
    const pendPct = cub.pendiente_pct ?? 14;
    const pend = pendPct / 100;
    const aleroFront = cub.alero_frontal_m ?? 0.8;
    const aleroPost = cub.alero_posterior_m ?? 0.45;
    const aleroWest = cub.alero_lateral_oeste_m ?? 0.4;
    const aleroEast = cub.alero_lateral_este_m ?? 0.15;

    const W = data.marco_local?.W ?? 9.5;
    const D = data.marco_local?.D ?? 5.5;
    const hHigh = hLow + pend * D;
    const tExt = data.edificacion.espesor_muro_m || 0.15;
    const tInt = 0.12;

    const w = el.clientWidth;
    const h = Math.max(420, el.clientHeight || 520);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(pal.bg);

    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 400);
    camera.position.set(...CAMERA_PRESETS.esquina.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.target.set(...CAMERA_PRESETS.esquina.target);

    sceneRef.current.camera = camera;
    sceneRef.current.controls = controls;
    sceneRef.current.camGoal = null;

    // Lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.42));
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.48));

    const sun = new THREE.DirectionalLight(SUN_CONFIG.tarde.color, SUN_CONFIG.tarde.intensity);
    sun.position.set(...SUN_CONFIG.tarde.pos);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 90;
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    sun.shadow.bias = -0.0005;
    sun.target.position.set(9.5, 0, -8.0);
    scene.add(sun);
    scene.add(sun.target);
    sceneRef.current.sun = sun;

    // Reference ground plane & subtle grid
    const envFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 110),
      new THREE.MeshStandardMaterial({
        color: mode === 'arquitectonico' ? 0x1e293b : 0x1e293b,
        roughness: 0.95,
      }),
    );
    envFloor.rotation.x = -Math.PI / 2;
    envFloor.position.set(9.5, -0.08, -8);
    envFloor.receiveShadow = true;
    scene.add(envFloor);

    const grid = new THREE.GridHelper(38, 38, 0x334155, 0x1e293b);
    grid.position.set(9.5, -0.06, -8);
    scene.add(grid);

    // Lot ground polygon (exact GPS + chamfer R=2m)
    const lotGround = createExtrudedPolygon(data.terreno.vertices, 0.06, pal.lotGround, -0.06, 1, 0.92);
    scene.add(lotGround);

    // Build orthonormal houseGroup (exact alignment with house_local_frame)
    const ml = data.marco_local;
    const houseGroup = new THREE.Group();
    const parkingGroup = new THREE.Group();

    const toHouse = (pt: [number, number]): [number, number] => {
      if (!ml) return [0, 0];
      const dx = pt[0] - ml.origin[0];
      const dy = pt[1] - ml.origin[1];
      return [dx * ml.u[0] + dy * ml.u[1], dx * ml.n[0] + dy * ml.n[1]];
    };

    const toPk = (pt: [number, number]): [number, number] => {
      if (!ml) return [0, 0];
      const dx = pt[0] - ml.v2[0];
      const dy = pt[1] - ml.v2[1];
      return [dx * ml.t_21[0] + dy * ml.t_21[1], dx * ml.n_21[0] + dy * ml.n_21[1]];
    };

    if (ml) {
      const u3 = new THREE.Vector3(ml.u[0], 0, -ml.u[1]);
      const y3 = new THREE.Vector3(0, 1, 0);
      const n3 = new THREE.Vector3(ml.n[0], 0, -ml.n[1]);
      const hMat = new THREE.Matrix4().makeBasis(u3, y3, n3);
      hMat.setPosition(ml.origin[0], npt, -ml.origin[1]);
      houseGroup.matrixAutoUpdate = false;
      houseGroup.matrix.copy(hMat);

      const t3 = new THREE.Vector3(ml.t_21[0], 0, -ml.t_21[1]);
      const n21_3 = new THREE.Vector3(ml.n_21[0], 0, -ml.n_21[1]);
      const pMat = new THREE.Matrix4().makeBasis(t3, y3, n21_3);
      pMat.setPosition(ml.v2[0], 0, -ml.v2[1]);
      parkingGroup.matrixAutoUpdate = false;
      parkingGroup.matrix.copy(pMat);
    }
    scene.add(houseGroup);
    scene.add(parkingGroup);

    // Subtle urban sidewalk strips along the 2 street frontages
    if (ml) {
      const swMat = new THREE.MeshStandardMaterial({ color: pal.sidewalk, roughness: 0.9 });
      const frontLen = Math.hypot(ml.v1[0] - ml.v2[0], ml.v1[1] - ml.v2[1]);
      const swFront = new THREE.Mesh(new THREE.BoxGeometry(frontLen + 2, 0.05, 1.5), swMat);
      swFront.position.set(frontLen / 2, -0.04, -0.82);
      swFront.receiveShadow = true;
      parkingGroup.add(swFront);
    }

    // --- 1. PLATAFORMA NPT +0.45 m + PISOS + MUROS + VANOS ---
    const wallsGroup = new THREE.Group();

    // Raised concrete plinth (0 -> npt)
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.08, npt, D + 0.08),
      new THREE.MeshStandardMaterial({ color: pal.plinth, roughness: 0.88 }),
    );
    plinth.position.set(W / 2, -npt / 2, D / 2);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    wallsGroup.add(plinth);

    // Interior floors per room at y = 0 (NPT)
    const floorSpecs: [string, number, number, number, number, number][] = [
      ['vestidor', 0, 1.6, 0, 2.0, pal.floorMain],
      ['bano_master', 1.6, 3.8, 0, 2.0, pal.floorBath],
      ['bano_social', 3.8, 5.1, 0, 2.0, pal.floorBath],
      ['dormitorio_master', 0, 3.8, 2.0, D, pal.floorMain],
      ['sala_comedor_post', 5.1, W, 0, 2.0, pal.floorMain],
      ['sala_comedor_front', 3.8, 7.3, 2.0, D, pal.floorMain],
      ['cocina', 7.3, W, 2.0, D, pal.floorMain],
    ];
    for (const [, x0, x1, z0, z1, col] of floorSpecs) {
      const fm = new THREE.Mesh(
        new THREE.BoxGeometry(x1 - x0 - 0.01, 0.025, z1 - z0 - 0.01),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }),
      );
      fm.position.set((x0 + x1) / 2, 0.012, (z0 + z1) / 2);
      fm.receiveShadow = true;
      wallsGroup.add(fm);
    }

    // Parse openings from project_data.json into house-local wall coordinates
    const vanos = data.vanos ?? [];
    const openingHeights = (v: VanoData): [number, number] => {
      if (v.tipo === 'puerta') return [0.005, 2.1];
      if (v.subtipo === 'ventana_alta') return [1.85, 2.45];
      return [0.95, 2.15];
    };

    const wallOpenings = (predicate: (a: [number, number], b: [number, number], v: VanoData) => [number, number] | null): OpeningSpec[] => {
      const list: OpeningSpec[] = [];
      for (const v of vanos) {
        if (!v.hasta_m || v.muro === 'frente_largo_cerramiento') continue;
        const a = toHouse(v.posicion_m);
        const b = toHouse(v.hasta_m);
        const span = predicate(a, b, v);
        if (span) {
          const [bottom, top] = openingHeights(v);
          list.push({
            id: v.id,
            start: span[0],
            end: span[1],
            bottom,
            top,
            tipo: v.tipo,
            subtipo: v.subtipo,
          });
        }
      }
      return list;
    };

    // Exterior walls (e = 0.15 m) with sloped heights matching 1-water roof
    const postOps = wallOpenings((a, b, v) =>
      v.muro === 'posterior' ? [a[0], b[0]] : null,
    );
    const frontOps = wallOpenings((a, b, v) =>
      v.muro === 'frente_largo' ? [a[0], b[0]] : null,
    );
    const eastOps = wallOpenings((a, b, v) =>
      v.muro === 'este_garaje' ? [a[1], b[1]] : null,
    );

    wallsGroup.add(
      buildWallWithOpenings(0, 0, W, 0, tExt, hLow, hLow, postOps, pal.wallExt, pal),
      buildWallWithOpenings(0, D, W, D, tExt, hHigh, hHigh, frontOps, pal.wallExt, pal),
      buildWallWithOpenings(0, 0, 0, D, tExt, hLow, hHigh, [], pal.wallExt, pal),
      buildWallWithOpenings(W, 0, W, D, tExt, hLow, hHigh, eastOps, pal.wallExt, pal),
    );

    // 5 Interior partitions (e = 0.12 m, plus e = 0.15 m shared wet wall x=3.8 between both baths)
    const pPrivOps = wallOpenings((a, b, v) =>
      v.muro === 'interior' && Math.abs(a[0] - 3.8) < 0.15 && Math.abs(b[0] - 3.8) < 0.15
        ? [a[1] - 2.0, b[1] - 2.0]
        : null,
    );
    const pRearStripOps = wallOpenings((a, b, v) =>
      v.muro === 'interior' && Math.abs(a[1] - 2.0) < 0.15 && Math.abs(b[1] - 2.0) < 0.15
        ? [a[0], b[0]]
        : null,
    );

    wallsGroup.add(
      buildWallWithOpenings(3.8, 0, 3.8, 2.0, 0.15, hCielo, hCielo, [], pal.wallInt, pal),
      buildWallWithOpenings(3.8, 2.0, 3.8, D, tInt, hCielo, hCielo, pPrivOps, pal.wallInt, pal),
      buildWallWithOpenings(0, 2.0, 5.1, 2.0, tInt, hCielo, hCielo, pRearStripOps, pal.wallInt, pal),
      buildWallWithOpenings(1.6, 0, 1.6, 2.0, tInt, hCielo, hCielo, [], pal.wallInt, pal),
      buildWallWithOpenings(5.1, 0, 5.1, 2.0, tInt, hCielo, hCielo, [], pal.wallInt, pal),
    );

    // Pedestrian access steps + ramp up to NPT +0.45 m
    wallsGroup.add(buildAccessRampAndSteps(D, npt, pal));

    houseGroup.add(wallsGroup);
    sceneRef.current.walls = wallsGroup;

    // --- 2. CIELO RASO HORIZONTAL DE GYPSUM EN TODA LA VIVIENDA (h = 2.55 m) ---
    const ceilingGroup = new THREE.Group();
    const ceilingSlab = new THREE.Mesh(
      new THREE.BoxGeometry(W - tExt, 0.04, D - tExt),
      new THREE.MeshStandardMaterial({
        color: pal.ceiling,
        roughness: 0.9,
        transparent: true,
        opacity: 0.94,
      }),
    );
    ceilingSlab.position.set(W / 2, hCielo + 0.02, D / 2);
    ceilingSlab.receiveShadow = true;
    ceilingGroup.add(ceilingSlab);
    houseGroup.add(ceilingGroup);
    sceneRef.current.ceiling = ceilingGroup;

    // --- 3. CUBIERTA METÁLICA 1 AGUA (25 % → posterior 4→3) + ALEROS + CANALETA ---
    const roofGroup = buildSlopedRoof(
      W,
      D,
      hLow,
      pendPct,
      aleroFront,
      aleroPost,
      aleroWest,
      aleroEast,
      npt,
      pal,
    );
    // Semi-covered laundry canopy attached to west wall
    roofGroup.add(buildLaundryCanopy(npt, pal));
    houseGroup.add(roofGroup);
    sceneRef.current.roof = roofGroup;

    // --- 4. CERRAMIENTO PERIMETRAL (2 MEDIANERAS EXISTENTES + FRENTES VIALES + PORTÓN MOTORIZADO) ---
    const portonVano = vanos.find((v) => v.id === 'porton_vehicular');
    const peatVano = vanos.find((v) => v.id === 'puerta_peatonal_calle');
    const pS0 = portonVano ? toPk(portonVano.posicion_m)[0] : 0.25;
    const pS1 = portonVano?.hasta_m ? toPk(portonVano.hasta_m)[0] : 5.65;
    const peS0 = peatVano ? toPk(peatVano.posicion_m)[0] : 10.87;
    const peS1 = peatVano?.hasta_m ? toPk(peatVano.hasta_m)[0] : 11.97;

    const fenceGroup = buildFenceAndGates(
      data.terreno.vertices,
      data.cerramiento.altura_m,
      Math.min(pS0, pS1),
      Math.max(pS0, pS1),
      Math.min(peS0, peS1),
      Math.max(peS0, peS1),
      pal,
    );
    scene.add(fenceGroup);
    sceneRef.current.fence = fenceGroup;

    // --- 5. EXTERIORES (ESTACIONAMIENTO, LAVANDERÍA, CISTERNA 4 m³) ---
    const extGroup = new THREE.Group();
    for (const ext of data.areas_exteriores) {
      if (ext.id === 'acceso_peatonal') continue; // rendered as 3D ramp + steps
      const color = ext.id.includes('lavanderia') ? pal.accessConcrete : pal.parkingSlab;
      const slab = createExtrudedPolygon(ext.vertices, 0.05, color, 0.005, 1, 0.88);
      extGroup.add(slab);
    }

    // Parking bay dashed border markings in parkingGroup
    const lineMat = new THREE.MeshBasicMaterial({
      color: mode === 'arquitectonico' ? 0x64748b : 0xfacc15,
    });
    for (const sx of [0.3, 2.8, 5.6]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.01, 4.9), lineMat);
      strip.position.set(sx, 0.06, 2.8);
      parkingGroup.add(strip);
    }

    // Underground cistern (4.0 m³) + surface sanitary lid
    const [cx, cy] = data.cisterna.centro_m;
    const cist = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.05, data.cisterna.profundidad_m, 24),
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.45,
        roughness: 0.4,
      }),
    );
    cist.position.set(cx, -data.cisterna.profundidad_m / 2 - 0.02, -cy);
    extGroup.add(cist);

    const cistLid = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.06, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.4 }),
    );
    cistLid.position.set(cx, 0.03, -cy);
    extGroup.add(cistLid);

    scene.add(extGroup);
    sceneRef.current.exteriores = extGroup;

    // --- 6. MOBILIARIO INTERIOR Y 2 VEHÍCULOS 3D (SOLO EN MODO COMPLETO) ---
    const furnitureRoot = new THREE.Group();
    if (isCompleto) {
      const houseFurn = buildInteriorFurniture();
      houseGroup.add(houseFurn);

      // 2 Scaled 3D cars inside parking bays alongside P2 (facing inward +d)
      const carsGroup = new THREE.Group();
      const compactCar = buildCar3D(1.75, 4.05, 0.58, 0.52, 0xf8fafc);
      compactCar.position.set(1.55, 0.06, 2.75);
      carsGroup.add(compactCar);

      const suvCar = buildCar3D(1.9, 4.65, 0.72, 0.62, 0x1e3a5f);
      suvCar.position.set(4.2, 0.06, 2.95);
      carsGroup.add(suvCar);

      parkingGroup.add(carsGroup);
      // Track both groups together via visibility proxy
      furnitureRoot.userData.mirrors = [houseFurn, carsGroup];
    }
    sceneRef.current.furniture = furnitureRoot;

    // --- 7. ETIQUETAS DE AMBIENTES Y ELEMENTOS ---
    const labelGroup = new THREE.Group();
    for (const amb of data.ambientes) {
      const xs = amb.vertices.map((v) => v[0]);
      const ys = amb.vertices.map((v) => v[1]);
      const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const my = (Math.min(...ys) + Math.max(...ys)) / 2;
      const spr = makeLabelSprite(amb.nombre, 'rgba(15, 23, 42, 0.82)', '#f8fafc', 3.3);
      spr.position.set(mx, npt + hHigh + 0.55, -my);
      labelGroup.add(spr);
    }

    const cistLbl = makeLabelSprite('Cisterna 4 m³', 'rgba(3, 105, 161, 0.85)', '#e0f2fe', 2.8);
    cistLbl.position.set(cx, 0.9, -cy);
    labelGroup.add(cistLbl);

    if (ml) {
      const gateMid = toPkWorld(ml, (pS0 + pS1) / 2, 0);
      const gateLbl = makeLabelSprite(
        'Portón motorizado 5,40 m',
        'rgba(30, 41, 59, 0.88)',
        '#fde68a',
        4.1,
      );
      gateLbl.position.set(gateMid[0], 2.85, -gateMid[1]);
      labelGroup.add(gateLbl);
    }

    scene.add(labelGroup);
    sceneRef.current.labels = labelGroup;

    // Animation loop (handles smooth camera preset transitions)
    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      const goal = sceneRef.current.camGoal;
      if (goal) {
        camera.position.lerp(goal.pos, 0.12);
        controls.target.lerp(goal.target, 0.12);
        if (
          camera.position.distanceTo(goal.pos) < 0.06 &&
          controls.target.distanceTo(goal.target) < 0.06
        ) {
          sceneRef.current.camGoal = null;
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      const nw = el.clientWidth;
      const nh = Math.max(420, el.clientHeight || 520);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) {
        el.removeChild(renderer.domElement);
      }
    };
  }, [data, mode, isCompleto]);

  // Sync layer visibility toggles
  useEffect(() => {
    const s = sceneRef.current;
    if (s.roof) s.roof.visible = toggles.techo;
    if (s.ceiling) s.ceiling.visible = toggles.cielo;
    if (s.walls) s.walls.visible = toggles.muros;
    if (s.exteriores) s.exteriores.visible = toggles.exteriores;
    if (s.fence) s.fence.visible = toggles.cerramiento;
    if (s.labels) s.labels.visible = toggles.etiquetas;
    if (s.furniture) {
      const mirrors = (s.furniture.userData.mirrors as THREE.Object3D[] | undefined) ?? [];
      mirrors.forEach((m) => {
        m.visible = toggles.mobiliario;
      });
    }
  }, [toggles]);

  // Sync sun lighting preset
  useEffect(() => {
    const sun = sceneRef.current.sun;
    if (!sun) return;
    const cfg = SUN_CONFIG[sunPreset];
    sun.position.set(...cfg.pos);
    sun.intensity = cfg.intensity;
    sun.color.setHex(cfg.color);
    sun.castShadow = sunPreset !== 'difuso';
  }, [sunPreset]);

  const applyCamera = (preset: CameraPreset) => {
    setActiveCam(preset);
    const p = CAMERA_PRESETS[preset];
    sceneRef.current.camGoal = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
    if (preset === 'planta') {
      setToggles((t) => ({ ...t, techo: false, cielo: false }));
    }
  };

  const toggleBtn = (key: keyof ToggleState, label: string) => (
    <button
      key={key}
      type="button"
      onClick={() => setToggles((t) => ({ ...t, [key]: !t[key] }))}
      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
        toggles[key]
          ? 'bg-cyan-700 text-white'
          : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
      }`}
    >
      {label}
    </button>
  );

  const pendPctDisplay = data.cubierta?.pendiente_pct ?? 14;
  const hLowDisplay = data.cubierta?.altura_bajo_estructura_lado_bajo_m ?? 2.7;
  const hHighDisplay = data.cubierta?.altura_bajo_estructura_lado_alto_m ?? 3.47;
  const hCieloDisplay = data.cubierta?.altura_libre_cielo_m ?? 2.55;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Visor 3D Completo (paquete integral con capas arquitectónicas y mobiliario)
          </p>
          <p className="text-xs text-slate-400">
            Cubierta 1 agua {pendPctDisplay.toFixed(0)} % → posterior 4→3 ({hLowDisplay.toFixed(2).replace('.', ',')} → {hHighDisplay.toFixed(2).replace('.', ',')} m) · Cielo gypsum h = {hCieloDisplay.toFixed(2).replace('.', ',')} m · NPT +0,45 m
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {isCompleto && (
            <a
              href="/casa-mama/recorrido-loli-guadamud-farias.mp4"
              download="Diseno_Exclusivo_Loli_Guadamud_Farias.mp4"
              className="mr-2 inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500"
            >
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Descargar recorrido 3D narrado (.mp4)
            </a>
          )}
          <span className="mr-1 text-[11px] uppercase tracking-wide text-slate-500">Cámara:</span>
          {(
            [
              ['esquina', 'Esquina P1'],
              ['fachada', 'Fachada 2→1'],
              ['planta', 'Planta interior'],
              ['posterior', 'Posterior 4→3'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => applyCamera(id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                activeCam === id
                  ? 'bg-slate-200 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {toggleBtn('techo', 'Cubierta 1 agua')}
          {toggleBtn('cielo', 'Cielo raso gypsum')}
          {toggleBtn('muros', 'Muros y vanos')}
          {toggleBtn('cerramiento', 'Cerramiento y portón')}
          {toggleBtn('exteriores', 'Exteriores / cisterna')}
          {isCompleto && toggleBtn('mobiliario', 'Mobiliario y vehículos')}
          {toggleBtn('etiquetas', 'Etiquetas')}
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
          <span className="px-1.5 text-[11px] text-slate-500">Sol:</span>
          {(
            [
              ['manana', 'Mañana E'],
              ['mediodia', 'Mediodía'],
              ['tarde', 'Tarde O/SO'],
              ['difuso', 'Difuso'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSunPreset(id)}
              className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                sunPreset === id
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <div
          ref={mountRef}
          className="h-[min(68vh,580px)] w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-950"
        />
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-slate-950/80 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur">
          Arrastrar: rotar · Rueda: zoom · Click derecho: desplazar · Apaga «Cubierta 1 agua» para ver el plenum y cielo raso
        </div>
      </div>
    </div>
  );
}

function toPkWorld(ml: MarcoLocal, s: number, d: number): [number, number] {
  return [
    ml.v2[0] + ml.t_21[0] * s + ml.n_21[0] * d,
    ml.v2[1] + ml.t_21[1] * s + ml.n_21[1] * d,
  ];
}
