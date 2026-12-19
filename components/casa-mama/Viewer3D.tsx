'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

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

export type ProjectData = {
  terreno: { vertices: number[][]; area_m2: number };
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
    vertices: number[][];
    altura_m: number;
  }[];
  cerramiento: { altura_m: number };
  areas_exteriores: { id: string; nombre: string; vertices: number[][] }[];
  cisterna: { centro_m: number[]; profundidad_m: number; volumen_m3: number };
  solar: { tarde_desde_oeste: boolean };
  cubierta?: Record<string, unknown>;
  acabados?: Record<string, unknown>;
  presupuesto?: PresupuestoData | null;
};

type ToggleState = {
  techo: boolean;
  muros: boolean;
  exteriores: boolean;
  cerramiento: boolean;
  etiquetas: boolean;
  solar: boolean;
};

const exteriorColor = (id: string) => {
  if (id.includes('suv')) return 0xffeb3b;
  if (id.includes('compacto')) return 0xffc107;
  if (id.includes('estacionamiento')) return 0xffd54f;
  if (id.includes('lavanderia')) return 0x38bdf8;
  if (id.includes('acceso')) return 0x94a3b8;
  if (id === 'porche') return 0xa1887f;
  if (id.includes('patio')) return 0x81c784;
  return 0xb0bec5;
};

function polygonMesh(
  verts: number[][],
  height: number,
  color: number,
  yOffset = 0,
): THREE.Mesh {
  const shape = new THREE.Shape();
  verts.forEach(([x, y], i) => {
    const px = x;
    const pz = -y;
    if (i === 0) shape.moveTo(px, pz);
    else shape.lineTo(px, pz);
  });
  const geom = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, yOffset, 0);
  const mat = new THREE.MeshStandardMaterial({
    color,
    transparent: true,
    opacity: 0.92,
    roughness: 0.65,
  });
  return new THREE.Mesh(geom, mat);
}

export default function Viewer3D({ data }: { data: ProjectData }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<{
    roof?: THREE.Mesh;
    walls: THREE.Object3D[];
    exteriores: THREE.Object3D[];
    fence: THREE.Object3D[];
    labels: THREE.Object3D[];
    sun?: THREE.DirectionalLight;
  }>({ walls: [], exteriores: [], fence: [], labels: [] });
  const [toggles, setToggles] = useState<ToggleState>({
    techo: true,
    muros: true,
    exteriores: true,
    cerramiento: true,
    etiquetas: true,
    solar: true,
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const w = el.clientWidth;
    const h = Math.max(360, el.clientHeight || 420);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);

    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 500);
    camera.position.set(22, 18, 22);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(9, 0, -4);

    scene.add(new THREE.AmbientLight(0xffffff, 0.45));
    const sun = new THREE.DirectionalLight(0xfff4d6, 1.1);
    sun.position.set(-15, 20, 8);
    sceneRef.current.sun = sun;
    scene.add(sun);
    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x334155, 0.35));

    const ground = polygonMesh(data.terreno.vertices, 0.05, 0x3d5a3e);
    scene.add(ground);

    const wallH = data.edificacion.altura_m;
    const walls: THREE.Object3D[] = [];

    data.ambientes.forEach((amb) => {
      const floor = polygonMesh(amb.vertices, 0.08, 0xc4b5a0, 0.02);
      scene.add(floor);
      walls.push(floor);
      const vol = polygonMesh(amb.vertices, wallH - 0.1, 0xe2e8f0, 0.1);
      scene.add(vol);
      walls.push(vol);
    });

    const roof = polygonMesh(data.edificacion.huella, 0.12, 0x64748b, wallH);
    scene.add(roof);
    sceneRef.current.roof = roof;

    const exteriorGroup: THREE.Object3D[] = [];
    data.areas_exteriores.forEach((ext) => {
      const slab = polygonMesh(ext.vertices, 0.06, exteriorColor(ext.id), 0.01);
      scene.add(slab);
      exteriorGroup.push(slab);
      const xs = ext.vertices.map((v) => v[0]);
      const ys = ext.vertices.map((v) => v[1]);
      const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const my = (Math.min(...ys) + Math.max(...ys)) / 2;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      canvas.width = 640;
      canvas.height = 128;
      ctx.fillStyle = 'rgba(230, 81, 0, 0.85)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#fff8e1';
      ctx.font = 'bold 26px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(ext.nombre.replace(' (cielo abierto)', ''), 320, 72);
      const tex = new THREE.CanvasTexture(canvas);
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, depthTest: false }),
      );
      spr.scale.set(5, 1, 1);
      spr.position.set(mx, 0.25, -my);
      scene.add(spr);
      exteriorGroup.push(spr);
    });
    sceneRef.current.exteriores = exteriorGroup;

    const fenceH = data.cerramiento.altura_m;
    const lot = data.terreno.vertices;
    const fenceGroup: THREE.Object3D[] = [];
    for (let i = 0; i < lot.length; i++) {
      const [x1, y1] = lot[i];
      const [x2, y2] = lot[(i + 1) % lot.length];
      const len = Math.hypot(x2 - x1, y2 - y1);
      const geom = new THREE.BoxGeometry(len, fenceH, 0.08);
      const mesh = new THREE.Mesh(
        geom,
        new THREE.MeshStandardMaterial({ color: 0x94a3b8 }),
      );
      mesh.position.set((x1 + x2) / 2, fenceH / 2, -(y1 + y2) / 2);
      mesh.rotation.y = -Math.atan2(y2 - y1, x2 - x1);
      scene.add(mesh);
      fenceGroup.push(mesh);
    }
    sceneRef.current.fence = fenceGroup;

    const [cx, cy] = data.cisterna.centro_m;
    const cistGeom = new THREE.CylinderGeometry(1.1, 1.1, data.cisterna.profundidad_m, 24);
    const cist = new THREE.Mesh(
      cistGeom,
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.6 }),
    );
    cist.position.set(cx, -data.cisterna.profundidad_m / 2, -cy);
    scene.add(cist);

    const labelGroup: THREE.Object3D[] = [];
    data.ambientes.forEach((amb) => {
      const xs = amb.vertices.map((v) => v[0]);
      const ys = amb.vertices.map((v) => v[1]);
      const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const my = (Math.min(...ys) + Math.max(...ys)) / 2;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      canvas.width = 512;
      canvas.height = 128;
      ctx.fillStyle = 'rgba(15,23,42,0.75)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 28px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(amb.nombre, 256, 72);
      const tex = new THREE.CanvasTexture(canvas);
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, depthTest: false }),
      );
      spr.scale.set(4, 1, 1);
      spr.position.set(mx, wallH + 0.8, -my);
      scene.add(spr);
      labelGroup.push(spr);
    });
    sceneRef.current.walls = walls;
    sceneRef.current.labels = labelGroup;

    const grid = new THREE.GridHelper(24, 24, 0x334155, 0x1e293b);
    grid.position.set(9, 0, -4);
    scene.add(grid);

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      const nw = el.clientWidth;
      const nh = Math.max(360, el.clientHeight || 420);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, [data]);

  useEffect(() => {
    const s = sceneRef.current;
    if (s.roof) s.roof.visible = toggles.techo;
    s.walls.forEach((m) => {
      m.visible = toggles.muros;
    });
    s.exteriores.forEach((m) => {
      m.visible = toggles.exteriores;
    });
    s.fence.forEach((m) => {
      m.visible = toggles.cerramiento;
    });
    s.labels.forEach((m) => {
      m.visible = toggles.etiquetas;
    });
    if (s.sun) {
      s.sun.visible = toggles.solar;
      if (toggles.solar) s.sun.position.set(-15, 20, 8);
    }
  }, [toggles]);

  const btn = (key: keyof ToggleState, label: string) => (
    <button
      key={key}
      type="button"
      onClick={() => setToggles((t) => ({ ...t, [key]: !t[key] }))}
      className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
        toggles[key]
          ? 'bg-cyan-700 text-white'
          : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {btn('techo', 'Techo')}
        {btn('muros', 'Muros / ambientes')}
        {btn('exteriores', 'Estacionamiento / exterior')}
        {btn('cerramiento', 'Cerramiento')}
        {btn('etiquetas', 'Etiquetas')}
        {btn('solar', 'Sol (tarde O/SO)')}
      </div>
      <div
        ref={mountRef}
        className="h-[min(62vh,520px)] w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-900"
      />
    </div>
  );
}