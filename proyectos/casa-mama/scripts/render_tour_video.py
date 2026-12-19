#!/usr/bin/env python3
"""Genera el recorrido 3D narrado (.mp4 <= 60 s) para Loli Guadamud Farías.

Renderiza directamente la escena Three.js real (`components/casa-mama/sceneBuilders.ts`
+ `public/casa-mama/project_data.json`) en Chromium headless y la sincroniza con
narración neuronal en español ecuatoriano (`es-EC-AndreaNeural`).
"""

from __future__ import annotations

import asyncio
import http.server
import json
import os
import shutil
import socketserver
import subprocess
import tempfile
import threading
from pathlib import Path

import edge_tts
from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[3]
SCENE_BUILDERS_TS = REPO_ROOT / "components" / "casa-mama" / "sceneBuilders.ts"
PROJECT_DATA_JSON = REPO_ROOT / "public" / "casa-mama" / "project_data.json"
OUT_MP4 = REPO_ROOT / "public" / "casa-mama" / "recorrido-loli-guadamud-farias.mp4"

VOICE = "es-EC-AndreaNeural"
VOICE_RATE = "+5%"
FPS = 25
WIDTH = 1280
HEIGHT = 720

# Guion estrictamente sin mencionar "Casa Mamá" — diseño exclusivo para Loli Guadamud Farías.
SEGMENTS = [
    {
        "id": "intro",
        "title": "Loli Guadamud Farías",
        "subtitle": "Diseño Arquitectónico Exclusivo · Portoviejo",
        "mode": "intro",
        "text": (
            "Bienvenida a este diseño arquitectónico exclusivo, creado especialmente "
            "para Loli Guadamud Farías en Portoviejo."
        ),
        "pad_after": 0.45,
    },
    {
        "id": "exterior",
        "title": "Fachada Principal y Garaje",
        "subtitle": "Lote esquinero · NPT +0,45 m · Portón motorizado y 2 vehículos",
        "mode": "caption",
        "text": (
            "La residencia de una planta se eleva cuarenta y cinco centímetros sobre "
            "la rasante, con acceso peatonal con rampa, garaje para dos vehículos "
            "y portón corredizo motorizado."
        ),
        "pad_after": 0.45,
    },
    {
        "id": "social",
        "title": "Área Social Integrada · 20,8 m²",
        "subtitle": "Sala principal y amplio comedor independiente de 4,40 m",
        "mode": "caption",
        "text": (
            "En el interior, se abre una luminosa área social de veinte coma ocho "
            "metros cuadrados, que integra la sala principal con un amplio comedor "
            "para seis personas, ventilado y totalmente privado."
        ),
        "pad_after": 0.45,
    },
    {
        "id": "cocina",
        "title": "Cocina Integrada · 7,9 m²",
        "subtitle": "Ventana al este hacia el garaje · Estufa en muro privado · Barra desayunador",
        "mode": "caption",
        "text": (
            "La cocina integrada ofrece barra desayunador, estufa con alacenas sobre "
            "el muro frontal privado, fregadero bajo ventana con vista directa al "
            "garaje y salida independiente de servicio."
        ),
        "pad_after": 0.45,
    },
    {
        "id": "suite",
        "title": "Suite Máster y Núcleo de Baños",
        "subtitle": "Dormitorio 13,3 m² · Vestidor 3,2 m² · Baño máster y medio baño social",
        "mode": "caption",
        "text": (
            "En la zona privada, el dormitorio máster se acompaña de un vestidor "
            "protegido, baño máster completo y medio baño social agrupados espalda "
            "con espalda en el eje posterior."
        ),
        "pad_after": 0.45,
    },
    {
        "id": "cierre",
        "title": "Diseño Exclusivo · Loli Guadamud Farías",
        "subtitle": "Cubierta metálica 1 agua 14 % · Cielo raso gypsum · Portoviejo, Manabí",
        "mode": "outro",
        "text": (
            "Cubierta metálica a una agua con cielo raso de gypsum en toda la "
            "vivienda: un hogar funcional, fresco y pensado a tu medida."
        ),
        "pad_after": 1.2,
    },
]


def _ffprobe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


async def _synthesize_segments(work_dir: Path) -> tuple[list[dict], Path, float]:
    timeline: list[dict] = []
    concat_parts: list[Path] = []
    t_cursor = 0.6  # Breve apertura visual antes de la voz

    # Silencio inicial de 0.6 s
    sil_start = work_dir / "sil_start.wav"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=44100:cl=mono",
            "-t",
            f"{t_cursor:.3f}",
            str(sil_start),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    concat_parts.append(sil_start)

    for idx, seg in enumerate(SEGMENTS):
        mp3_path = work_dir / f"seg_{idx:02d}.mp3"
        wav_path = work_dir / f"seg_{idx:02d}.wav"
        comm = edge_tts.Communicate(seg["text"], VOICE, rate=VOICE_RATE)
        await comm.save(str(mp3_path))
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(mp3_path),
                "-ar",
                "44100",
                "-ac",
                "1",
                str(wav_path),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        dur = _ffprobe_duration(wav_path)
        pad = float(seg["pad_after"])
        start_t = t_cursor if idx > 0 else 0.0
        end_t = t_cursor + dur + pad
        timeline.append(
            {
                **seg,
                "start": round(start_t, 3),
                "voice_start": round(t_cursor, 3),
                "voice_end": round(t_cursor + dur, 3),
                "end": round(end_t, 3),
            }
        )
        concat_parts.append(wav_path)

        sil_pad = work_dir / f"sil_{idx:02d}.wav"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-f",
                "lavfi",
                "-i",
                "anullsrc=r=44100:cl=mono",
                "-t",
                f"{pad:.3f}",
                str(sil_pad),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        concat_parts.append(sil_pad)
        t_cursor = end_t

    concat_list = work_dir / "concat.txt"
    concat_list.write_text(
        "\n".join(f"file '{p.as_posix()}'" for p in concat_parts), encoding="utf-8"
    )
    full_audio = work_dir / "narration.m4a"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_list),
            "-af",
            "loudnorm=I=-16:TP=-1.5:LRA=11",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            str(full_audio),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    total_dur = _ffprobe_duration(full_audio)
    if total_dur > 59.5:
        raise RuntimeError(f"La duración ({total_dur:.2f} s) supera el límite de 60 s")
    return timeline, full_audio, total_dur


def _build_tour_html(work_dir: Path, timeline: list[dict], total_dur: float) -> None:
    # Compilar sceneBuilders.ts a ESM JS puro con el tsc del proyecto
    subprocess.run(
        [
            str(REPO_ROOT / "node_modules" / ".bin" / "tsc"),
            str(SCENE_BUILDERS_TS),
            "--target",
            "ES2022",
            "--module",
            "ES2022",
            "--moduleResolution",
            "bundler",
            "--outDir",
            str(work_dir),
            "--skipLibCheck",
        ],
        check=True,
    )
    # Copiar project_data.json y three.module.js al directorio servido
    shutil.copy2(PROJECT_DATA_JSON, work_dir / "project_data.json")
    three_dir = work_dir / "three"
    three_dir.mkdir(exist_ok=True)
    shutil.copy2(
        REPO_ROOT / "node_modules" / "three" / "build" / "three.module.js",
        three_dir / "three.module.js",
    )
    three_core = REPO_ROOT / "node_modules" / "three" / "build" / "three.core.js"
    if three_core.exists():
        shutil.copy2(three_core, three_dir / "three.core.js")

    tour_html = f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Recorrido 3D — Loli Guadamud Farías</title>
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: {WIDTH}px;
    height: {HEIGHT}px;
    overflow: hidden;
    background: #0f172a;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  }}
  #canvas-wrap {{
    position: absolute;
    inset: 0;
  }}
  /* Intro / Outro full glass card */
  #hero-card {{
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background: radial-gradient(circle at center, rgba(15,23,42,0.72) 0%, rgba(15,23,42,0.92) 100%);
    opacity: 0;
    pointer-events: none;
    text-align: center;
    padding: 48px;
  }}
  #hero-eyebrow {{
    font-size: 14px;
    letter-spacing: 0.28em;
    text-transform: uppercase;
    color: #38bdf8;
    font-weight: 600;
    margin-bottom: 14px;
  }}
  #hero-title {{
    font-size: 54px;
    font-weight: 700;
    color: #f8fafc;
    letter-spacing: -0.02em;
    margin-bottom: 14px;
    text-shadow: 0 4px 24px rgba(0,0,0,0.45);
  }}
  #hero-line {{
    width: 84px;
    height: 3px;
    background: linear-gradient(90deg, #38bdf8, #34d399);
    border-radius: 2px;
    margin: 0 auto 18px;
  }}
  #hero-sub {{
    font-size: 20px;
    color: #cbd5e1;
    font-weight: 400;
  }}
  /* Subtle watermark top-right */
  #badge {{
    position: absolute;
    top: 22px;
    right: 26px;
    background: rgba(15, 23, 42, 0.72);
    border: 1px solid rgba(148, 163, 184, 0.28);
    backdrop-filter: blur(8px);
    color: #e2e8f0;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    padding: 8px 14px;
    border-radius: 999px;
    opacity: 0;
  }}
  /* Lower-third architectural caption */
  #lower-third {{
    position: absolute;
    left: 32px;
    bottom: 28px;
    max-width: 680px;
    background: rgba(15, 23, 42, 0.80);
    border-left: 4px solid #38bdf8;
    border-top: 1px solid rgba(148, 163, 184, 0.22);
    border-right: 1px solid rgba(148, 163, 184, 0.22);
    border-bottom: 1px solid rgba(148, 163, 184, 0.22);
    backdrop-filter: blur(10px);
    padding: 14px 20px;
    border-radius: 10px;
    opacity: 0;
  }}
  #lt-title {{
    font-size: 21px;
    font-weight: 700;
    color: #f8fafc;
    margin-bottom: 4px;
  }}
  #lt-sub {{
    font-size: 14px;
    color: #cbd5e1;
  }}
  #progress-track {{
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 4px;
    background: rgba(15, 23, 42, 0.55);
  }}
  #progress-bar {{
    height: 100%;
    width: 0%;
    background: linear-gradient(90deg, #38bdf8, #34d399);
  }}
</style>
<script type="importmap">
{{
  "imports": {{
    "three": "/three/three.module.js"
  }}
}}
</script>
</head>
<body>
  <div id="canvas-wrap"></div>
  <div id="badge">Diseño Exclusivo · Loli Guadamud Farías</div>
  <div id="lower-third">
    <div id="lt-title"></div>
    <div id="lt-sub"></div>
  </div>
  <div id="hero-card">
    <div id="hero-eyebrow">DISEÑO ARQUITECTÓNICO EXCLUSIVO · PORTOVIEJO</div>
    <div id="hero-title">Loli Guadamud Farías</div>
    <div id="hero-line"></div>
    <div id="hero-sub">Residencia Suite de Una Planta · 52,25 m² en Lote Esquinero</div>
  </div>
  <div id="progress-track"><div id="progress-bar"></div></div>

<script type="module">
import * as THREE from 'three';
import {{
  buildAccessRampAndSteps,
  buildCar3D,
  buildFenceAndGates,
  buildInteriorFurniture,
  buildLaundryCanopy,
  buildSlopedRoof,
  buildWallWithOpenings,
  createExtrudedPolygon,
  getPalette,
}} from '/sceneBuilders.js';

const TIMELINE = {json.dumps(timeline, ensure_ascii=False)};
const TOTAL_DUR = {total_dur:.4f};

const data = await (await fetch('/project_data.json')).json();

const pal = getPalette('completo');
const npt = data.proyecto?.npt_m ?? 0.45;
const cub = data.cubierta ?? {{}};
const hCielo = cub.altura_libre_cielo_m ?? 2.55;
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

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c1424);

const camera = new THREE.PerspectiveCamera(42, {WIDTH} / {HEIGHT}, 0.1, 400);
const renderer = new THREE.WebGLRenderer({{ antialias: true, preserveDrawingBuffer: true }});
renderer.setSize({WIDTH}, {HEIGHT});
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.getElementById('canvas-wrap').appendChild(renderer.domElement);

// Warm architectural lighting
scene.add(new THREE.AmbientLight(0xffffff, 0.48));
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.52));
const sun = new THREE.DirectionalLight(0xfff4e0, 1.35);
sun.position.set(16, 22, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 80;
sun.shadow.camera.left = -24;
sun.shadow.camera.right = 24;
sun.shadow.camera.top = 24;
sun.shadow.camera.bottom = -24;
sun.shadow.bias = -0.0005;
scene.add(sun);

const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.35);
fillLight.position.set(-18, 12, -16);
scene.add(fillLight);

// Ground + lot
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(140, 140),
  new THREE.MeshStandardMaterial({{ color: 0x1e293b, roughness: 0.96 }}),
);
ground.rotation.x = -Math.PI / 2;
ground.position.set(9.5, -0.09, -8.0);
ground.receiveShadow = true;
scene.add(ground);

const lotVerts = data.terreno.vertices;
scene.add(createExtrudedPolygon(lotVerts, 0.06, pal.lotGround, -0.06, 1, 0.92));

// Exact orthonormal houseGroup & parkingGroup matching Viewer3D.tsx
const ml = data.marco_local;
const houseGroup = new THREE.Group();
const parkingGroup = new THREE.Group();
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
scene.add(houseGroup);
scene.add(parkingGroup);

// Street sidewalk strip along 2->1
const frontLen = Math.hypot(ml.v1[0] - ml.v2[0], ml.v1[1] - ml.v2[1]);
const swFront = new THREE.Mesh(
  new THREE.BoxGeometry(frontLen + 4, 0.06, 2.2),
  new THREE.MeshStandardMaterial({{ color: pal.sidewalk, roughness: 0.9 }}),
);
swFront.position.set(frontLen / 2, -0.04, -1.15);
swFront.receiveShadow = true;
parkingGroup.add(swFront);

// Coordinate helper: house local (lx, ly, lz) -> world (wx, wy, wz)
const houseToWorld = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(hMat);
const toPk = (pt) => {{
  const dx = pt[0] - ml.v2[0];
  const dy = pt[1] - ml.v2[1];
  return [dx * ml.t_21[0] + dy * ml.t_21[1], dx * ml.n_21[0] + dy * ml.n_21[1]];
}};

// Plinth + slabs
const plinth = new THREE.Mesh(
  new THREE.BoxGeometry(W + 0.08, npt, D + 0.08),
  new THREE.MeshStandardMaterial({{ color: pal.plinth, roughness: 0.9 }}),
);
plinth.position.set(W / 2, -npt / 2, D / 2);
plinth.castShadow = true;
plinth.receiveShadow = true;
houseGroup.add(plinth);

const floorSlab = new THREE.Mesh(
  new THREE.BoxGeometry(W - 0.04, 0.04, D - 0.04),
  new THREE.MeshStandardMaterial({{ color: pal.floorMain, roughness: 0.72 }}),
);
floorSlab.position.set(W / 2, 0.01, D / 2);
floorSlab.receiveShadow = true;
houseGroup.add(floorSlab);

const bathFloorMat = new THREE.MeshStandardMaterial({{ color: pal.floorBath, roughness: 0.55 }});
const bathMasterFloor = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.012, 1.95), bathFloorMat);
bathMasterFloor.position.set(2.7, 0.032, 1.0);
const bathSocFloor = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.012, 1.95), bathFloorMat);
bathSocFloor.position.set(4.45, 0.032, 1.0);
houseGroup.add(bathMasterFloor, bathSocFloor);

// Walls & openings
const toHouse = (pt) => {{
  const dx = pt[0] - ml.origin[0];
  const dy = pt[1] - ml.origin[1];
  return [dx * ml.u[0] + dy * ml.u[1], dx * ml.n[0] + dy * ml.n[1]];
}};
const openingHeights = (v) => {{
  if (v.tipo === 'puerta') return [0.005, 2.1];
  if (v.subtipo === 'ventana_alta') return [1.85, 2.45];
  return [0.95, 2.15];
}};
const vanos = data.vanos ?? [];
const wallOpenings = (pred) => {{
  const list = [];
  for (const v of vanos) {{
    if (!v.hasta_m || v.muro === 'frente_largo_cerramiento') continue;
    const a = toHouse(v.posicion_m);
    const b = toHouse(v.hasta_m);
    const span = pred(a, b, v);
    if (span) {{
      const [bottom, top] = openingHeights(v);
      list.push({{ id: v.id, start: span[0], end: span[1], bottom, top, tipo: v.tipo, subtipo: v.subtipo }});
    }}
  }}
  return list;
}};

const postOps = wallOpenings((a, b, v) => (v.muro === 'posterior' ? [a[0], b[0]] : null));
const frontOps = wallOpenings((a, b, v) => (v.muro === 'frente_largo' ? [a[0], b[0]] : null));
const eastOps = wallOpenings((a, b, v) => (v.muro === 'este_garaje' ? [a[1], b[1]] : null));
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

const wallsGroup = new THREE.Group();
wallsGroup.add(
  buildWallWithOpenings(0, 0, W, 0, tExt, hLow, hLow, postOps, pal.wallExt, pal),
  buildWallWithOpenings(0, D, W, D, tExt, hHigh, hHigh, frontOps, pal.wallExt, pal),
  buildWallWithOpenings(0, 0, 0, D, tExt, hLow, hHigh, [], pal.wallExt, pal),
  buildWallWithOpenings(W, 0, W, D, tExt, hLow, hHigh, eastOps, pal.wallExt, pal),
  buildWallWithOpenings(3.8, 0, 3.8, 2.0, 0.15, hCielo, hCielo, [], pal.wallInt, pal),
  buildWallWithOpenings(3.8, 2.0, 3.8, D, tInt, hCielo, hCielo, pPrivOps, pal.wallInt, pal),
  buildWallWithOpenings(0, 2.0, 5.1, 2.0, tInt, hCielo, hCielo, pRearStripOps, pal.wallInt, pal),
  buildWallWithOpenings(1.6, 0, 1.6, 2.0, tInt, hCielo, hCielo, [], pal.wallInt, pal),
  buildWallWithOpenings(5.1, 0, 5.1, 2.0, tInt, hCielo, hCielo, [], pal.wallInt, pal),
  buildAccessRampAndSteps(D, npt, pal),
);
houseGroup.add(wallsGroup);

// Ceiling & roof (toggleable for smooth interior cutaway)
const ceilingGroup = new THREE.Group();
const ceilingSlab = new THREE.Mesh(
  new THREE.BoxGeometry(W - tExt, 0.04, D - tExt),
  new THREE.MeshStandardMaterial({{ color: pal.ceiling, roughness: 0.9, transparent: true, opacity: 0.95 }}),
);
ceilingSlab.position.set(W / 2, hCielo + 0.02, D / 2);
ceilingGroup.add(ceilingSlab);
houseGroup.add(ceilingGroup);

const roofGroup = buildSlopedRoof(W, D, hLow, pendPct, aleroFront, aleroPost, aleroWest, aleroEast, npt, pal);
roofGroup.add(buildLaundryCanopy(npt, pal));
houseGroup.add(roofGroup);

// Perimeter fence & motorized gate
const portonVano = vanos.find((v) => v.id === 'porton_vehicular');
const peatVano = vanos.find((v) => v.id === 'puerta_peatonal_calle');
const pS0 = portonVano ? toPk(portonVano.posicion_m)[0] : 0.25;
const pS1 = portonVano?.hasta_m ? toPk(portonVano.hasta_m)[0] : 5.65;
const peS0 = peatVano ? toPk(peatVano.posicion_m)[0] : 10.87;
const peS1 = peatVano?.hasta_m ? toPk(peatVano.hasta_m)[0] : 11.97;

const fenceGroup = buildFenceAndGates(
  lotVerts,
  data.cerramiento.altura_m,
  Math.min(pS0, pS1),
  Math.max(pS0, pS1),
  Math.min(peS0, peS1),
  Math.max(peS0, peS1),
  pal,
);
scene.add(fenceGroup);

// Exteriors (parking slab, laundry slab, cistern) + cars + interior furniture
const extGroup = new THREE.Group();
for (const ext of data.areas_exteriores ?? []) {{
  if (ext.id === 'acceso_peatonal') continue;
  const color = ext.id.includes('lavanderia') ? pal.accessConcrete : pal.parkingSlab;
  extGroup.add(createExtrudedPolygon(ext.vertices, 0.05, color, 0.005, 1, 0.88));
}}
const lineMat = new THREE.MeshBasicMaterial({{ color: 0xfacc15 }});
for (const sx of [0.3, 2.8, 5.6]) {{
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.01, 4.9), lineMat);
  strip.position.set(sx, 0.06, 2.8);
  parkingGroup.add(strip);
}}
const [cx, cy] = data.cisterna.centro_m;
const cistLid = new THREE.Mesh(
  new THREE.BoxGeometry(0.7, 0.06, 0.7),
  new THREE.MeshStandardMaterial({{ color: 0x475569, roughness: 0.6, metalness: 0.4 }}),
);
cistLid.position.set(cx, 0.03, -cy);
extGroup.add(cistLid);
scene.add(extGroup);

houseGroup.add(buildInteriorFurniture());

const compactCar = buildCar3D(1.75, 4.05, 0.58, 0.52, 0xf8fafc);
compactCar.position.set(1.55, 0.06, 2.75);
const suvCar = buildCar3D(1.9, 4.65, 0.72, 0.62, 0x1e3a5f);
suvCar.position.set(4.2, 0.06, 2.95);
parkingGroup.add(compactCar, suvCar);

// Keyframes synced directly to TIMELINE segments
const segById = Object.fromEntries(TIMELINE.map((s) => [s.id, s]));
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// Compute world-space targets for each room
const pHouseCenter = houseToWorld(W / 2, 1.2, D / 2);
const pFrontCenter = houseToWorld(6.5, 1.4, D + 0.5);
const pSocial = houseToWorld(6.1, 0.7, 2.4);
const pDining = houseToWorld(7.1, 0.7, 1.2);
const pKitchen = houseToWorld(8.3, 0.85, 3.8);
const pMaster = houseToWorld(2.2, 0.8, 3.3);
const pRearCore = houseToWorld(2.8, 0.8, 1.1);

const heroCard = document.getElementById('hero-card');
const heroEyebrow = document.getElementById('hero-eyebrow');
const heroTitle = document.getElementById('hero-title');
const heroSub = document.getElementById('hero-sub');
const lowerThird = document.getElementById('lower-third');
const ltTitle = document.getElementById('lt-title');
const ltSub = document.getElementById('lt-sub');
const badge = document.getElementById('badge');
const progressBar = document.getElementById('progress-bar');

const lerpVec = (a, b, t) => new THREE.Vector3().lerpVectors(a, b, t);

// Precompute camera positions in world coordinates
const camIntro0 = houseToWorld(-6.5, 8.8, D + 13.5);
const camIntro1 = houseToWorld(-1.0, 6.6, D + 12.2);
const camExt0 = camIntro1.clone();
const camExt1 = houseToWorld(15.2, 6.8, D + 10.5);
const camSocial0 = houseToWorld(6.2, 9.8, D + 5.8);
const camSocial1 = houseToWorld(7.6, 6.8, -4.6);
const camKit0 = houseToWorld(5.8, 7.8, -1.2);
const camKit1 = houseToWorld(4.8, 6.8, 4.6);
const camSuite0 = houseToWorld(-1.2, 6.8, D + 5.6);
const camSuite1 = houseToWorld(2.6, 6.6, -5.2);
const camOut0 = houseToWorld(14.5, 8.5, -8.0);
const camOut1 = houseToWorld(-5.5, 10.5, D + 14.2);

window.renderAtTime = (t) => {{
  progressBar.style.width = `${{(clamp01(t / TOTAL_DUR) * 100).toFixed(2)}}%`;

  const sIntro = segById.intro;
  const sExt = segById.exterior;
  const sSoc = segById.social;
  const sKit = segById.cocina;
  const sSuite = segById.suite;
  const sOut = segById.cierre;

  let pos = camIntro0;
  let tgt = pHouseCenter;
  let showRoof = true;

  if (t < sExt.start) {{
    const u = ease(clamp01((t - sIntro.start) / (sIntro.end - sIntro.start)));
    pos = lerpVec(camIntro0, camIntro1, u);
    tgt = lerpVec(pHouseCenter, pFrontCenter, u * 0.5);
    showRoof = true;
    // Hero card fades out smoothly during last 1.2 s of intro
    const fadeIn = clamp01(t / 0.6);
    const fadeOut = clamp01((sIntro.end - t) / 1.1);
    heroEyebrow.textContent = 'DISEÑO ARQUITECTÓNICO EXCLUSIVO · PORTOVIEJO';
    heroTitle.textContent = 'Loli Guadamud Farías';
    heroSub.textContent = 'Residencia Suite de Una Planta · 52,25 m² en Lote Esquinero';
    heroCard.style.opacity = (fadeIn * fadeOut).toFixed(3);
    lowerThird.style.opacity = '0';
    badge.style.opacity = (1 - fadeOut).toFixed(3);
  }} else if (t < sSoc.start) {{
    const u = ease(clamp01((t - sExt.start) / (sExt.end - sExt.start)));
    pos = lerpVec(camExt0, camExt1, u);
    tgt = lerpVec(pFrontCenter, houseToWorld(10.5, 1.1, D - 0.5), u);
    showRoof = true;
    heroCard.style.opacity = '0';
    badge.style.opacity = '1';
    ltTitle.textContent = sExt.title;
    ltSub.textContent = sExt.subtitle;
    lowerThird.style.opacity = (clamp01((t - sExt.start) / 0.45) * clamp01((sExt.end - t) / 0.35)).toFixed(3);
  }} else if (t < sKit.start) {{
    const u = ease(clamp01((t - sSoc.start) / (sSoc.end - sSoc.start)));
    pos = lerpVec(camSocial0, camSocial1, u);
    tgt = lerpVec(pSocial, pDining, u);
    showRoof = false;
    heroCard.style.opacity = '0';
    badge.style.opacity = '1';
    ltTitle.textContent = sSoc.title;
    ltSub.textContent = sSoc.subtitle;
    lowerThird.style.opacity = (clamp01((t - sSoc.start) / 0.45) * clamp01((sSoc.end - t) / 0.35)).toFixed(3);
  }} else if (t < sSuite.start) {{
    const u = ease(clamp01((t - sKit.start) / (sKit.end - sKit.start)));
    pos = lerpVec(camKit0, camKit1, u);
    tgt = lerpVec(pKitchen, houseToWorld(8.6, 0.85, 3.2), u);
    showRoof = false;
    heroCard.style.opacity = '0';
    badge.style.opacity = '1';
    ltTitle.textContent = sKit.title;
    ltSub.textContent = sKit.subtitle;
    lowerThird.style.opacity = (clamp01((t - sKit.start) / 0.45) * clamp01((sKit.end - t) / 0.35)).toFixed(3);
  }} else if (t < sOut.start) {{
    const u = ease(clamp01((t - sSuite.start) / (sSuite.end - sSuite.start)));
    pos = lerpVec(camSuite0, camSuite1, u);
    tgt = lerpVec(pMaster, pRearCore, u);
    showRoof = false;
    heroCard.style.opacity = '0';
    badge.style.opacity = '1';
    ltTitle.textContent = sSuite.title;
    ltSub.textContent = sSuite.subtitle;
    lowerThird.style.opacity = (clamp01((t - sSuite.start) / 0.45) * clamp01((sSuite.end - t) / 0.35)).toFixed(3);
  }} else {{
    const u = ease(clamp01((t - sOut.start) / (TOTAL_DUR - sOut.start)));
    pos = lerpVec(camOut0, camOut1, u);
    tgt = pHouseCenter;
    showRoof = true;
    const endFade = clamp01((t - (TOTAL_DUR - 2.6)) / 1.0);
    heroEyebrow.textContent = 'UN HOGAR PENSADO A TU MEDIDA · PORTOVIEJO';
    heroTitle.textContent = 'Loli Guadamud Farías';
    heroSub.textContent = 'Diseño Exclusivo · Funcionalidad, Confort y Eficiencia';
    heroCard.style.opacity = endFade.toFixed(3);
    badge.style.opacity = (1 - endFade).toFixed(3);
    ltTitle.textContent = sOut.title;
    ltSub.textContent = sOut.subtitle;
    lowerThird.style.opacity = (clamp01((t - sOut.start) / 0.4) * (1 - endFade)).toFixed(3);
  }}

  const roofChanged = roofGroup.visible !== showRoof;
  roofGroup.visible = showRoof;
  ceilingGroup.visible = showRoof;
  if (roofChanged) {{
    renderer.shadowMap.needsUpdate = true;
  }}
  camera.position.copy(pos);
  camera.lookAt(tgt);
  renderer.render(scene, camera);
}};

window.renderAtTime(0);
window.__TOUR_READY__ = true;
</script>
</body>
</html>
"""
    (work_dir / "tour.html").write_text(tour_html, encoding="utf-8")


def main() -> int:
    work_dir = Path(tempfile.mkdtemp(prefix="tour_loli_"))
    try:
        print("1/3 Sintetizando narración neuronal en español ecuatoriano (es-EC-AndreaNeural)…")
        timeline, audio_path, total_dur = asyncio.run(_synthesize_segments(work_dir))
        print(f"    Narración lista: {total_dur:.2f} s ({len(timeline)} segmentos)")
        for seg in timeline:
            print(f"    - [{seg['start']:5.2f}s → {seg['end']:5.2f}s] {seg['id']}: {seg['title']}")

        print("2/3 Preparando escena Three.js real (sceneBuilders.ts + project_data.json)…")
        _build_tour_html(work_dir, timeline, total_dur)

        # Servidor HTTP local silencioso
        class QuietHandler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(work_dir), **kwargs)

            def log_message(self, format, *args):
                pass

        httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
        port = httpd.server_address[1]
        srv_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        srv_thread.start()

        total_frames = int(round(total_dur * FPS))
        print(f"3/3 Renderizando {total_frames} cuadros HD ({WIDTH}×{HEIGHT} @ {FPS} fps) y codificando MP4…")

        OUT_MP4.parent.mkdir(parents=True, exist_ok=True)
        ffmpeg_log = work_dir / "ffmpeg.log"
        ffmpeg_log_fh = ffmpeg_log.open("wb")
        ffmpeg_proc = subprocess.Popen(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "warning",
                "-f",
                "image2pipe",
                "-vcodec",
                "mjpeg",
                "-framerate",
                str(FPS),
                "-i",
                "-",
                "-i",
                str(audio_path),
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "22",
                "-pix_fmt",
                "yuv420p",
                "-profile:v",
                "high",
                "-c:a",
                "aac",
                "-b:a",
                "128k",
                "-movflags",
                "+faststart",
                "-shortest",
                str(OUT_MP4),
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.DEVNULL,
            stderr=ffmpeg_log_fh,
        )

        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path="/usr/local/bin/google-chrome",
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                    "--no-sandbox",
                ],
            )
            page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT})
            page.on("pageerror", lambda err: print("PAGEERROR:", err, flush=True))
            page.on(
                "console",
                lambda msg: print(f"CONSOLE[{msg.type}]: {msg.text}", flush=True)
                if msg.type == "error"
                else None,
            )
            page.goto(f"http://127.0.0.1:{port}/tour.html", wait_until="networkidle")
            page.wait_for_function("window.__TOUR_READY__ === true", timeout=20000)

            assert ffmpeg_proc.stdin is not None
            for f in range(total_frames):
                t = f / FPS
                page.evaluate("t => window.renderAtTime(t)", t)
                jpg_bytes = page.screenshot(type="jpeg", quality=92)
                ffmpeg_proc.stdin.write(jpg_bytes)
                if (f + 1) % 125 == 0 or f + 1 == total_frames:
                    print(
                        f"    Progreso: {f + 1}/{total_frames} cuadros ({100.0 * (f + 1) / total_frames:.0f} %)",
                        flush=True,
                    )

            browser.close()

        ffmpeg_proc.stdin.close()
        ret = ffmpeg_proc.wait()
        ffmpeg_log_fh.close()
        stderr_out = ffmpeg_log.read_text(encoding="utf-8", errors="replace")
        httpd.shutdown()
        if ret != 0:
            raise RuntimeError(f"ffmpeg falló ({ret}): {stderr_out[-1000:]}")

        final_dur = _ffprobe_duration(OUT_MP4)
        size_mb = OUT_MP4.stat().st_size / (1024 * 1024)
        print(f"Listo → {OUT_MP4} ({final_dur:.2f} s, {size_mb:.2f} MB)")
        if final_dur > 60.0:
            raise RuntimeError(f"Video final ({final_dur:.2f} s) excede 60 s!")
        return 0
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
