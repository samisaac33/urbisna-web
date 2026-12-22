"""Escribe terreno.yaml desde vértices GPS (kickoff de proyecto genérico)."""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from pathlib import Path

import yaml

from core.project_paths import config_dir, data_dir


def local_xy(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
    lat0 = points[0][0] * math.pi / 180.0
    m_lat = 111_132.0
    m_lon = 111_320.0 * math.cos(lat0)
    lon0, lat_ref = points[0][1], points[0][0]
    return [((lon - lon0) * m_lon, (lat - lat_ref) * m_lat) for lat, lon in points]


def ring_area(xy: list[tuple[float, float]]) -> float:
    a = 0.0
    n = len(xy)
    for i in range(n):
        j = (i + 1) % n
        a += xy[i][0] * xy[j][1] - xy[j][0] * xy[i][1]
    return abs(a) / 2.0


def edge_lens(xy: list[tuple[float, float]]) -> list[float]:
    n = len(xy)
    return [
        math.hypot(xy[(i + 1) % n][0] - xy[i][0], xy[(i + 1) % n][1] - xy[i][1])
        for i in range(n)
    ]


def _cardinal(dx: float, dy: float) -> str:
    ang = (math.degrees(math.atan2(dx, dy)) + 360.0) % 360.0
    dirs = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"]
    return dirs[int((ang + 22.5) // 45) % 8]


def _frente_fields(
    n: int, frente_edge: int | None, frente2_edge: int | None
) -> dict:
    out: dict = {
        "frente_desde_id": None,
        "frente_hasta_id": None,
        "frente2_desde_id": None,
        "frente2_hasta_id": None,
    }
    if frente_edge is not None and 0 <= int(frente_edge) < n:
        i = int(frente_edge)
        out["frente_desde_id"] = i + 1
        out["frente_hasta_id"] = (i + 1) % n + 1
    if frente2_edge is not None and 0 <= int(frente2_edge) < n:
        i = int(frente2_edge)
        out["frente2_desde_id"] = i + 1
        out["frente2_hasta_id"] = (i + 1) % n + 1
    return out


def write_terreno_from_gps(
    *,
    name: str,
    points: list[tuple[float, float]],
    retiros: dict,
    program: dict | None = None,
    frente_edge: int | None = None,
    frente2_edge: int | None = None,
    huella: dict | None = None,
) -> dict:
    if len(points) < 3:
        raise ValueError("Se necesitan al menos 3 vértices")
    xy = local_xy(points)
    area = ring_area(xy)
    if area < 5:
        raise ValueError("Polígono demasiado pequeño o inválido")
    lens = edge_lens(xy)
    i_long = max(range(len(lens)), key=lambda i: lens[i])
    i_short = min(range(len(lens)), key=lambda i: lens[i])
    perim = sum(lens)
    lats = [p[0] for p in points]
    lons = [p[1] for p in points]
    gps = [
        {"id": i + 1, "lat": round(lat, 8), "lon": round(lon, 8), "etiqueta": f"Vértice {i + 1}"}
        for i, (lat, lon) in enumerate(points)
    ]
    aristas = []
    n = len(points)
    for i in range(n):
        j = (i + 1) % n
        dx = xy[j][0] - xy[i][0]
        dy = xy[j][1] - xy[i][1]
        aristas.append(
            {
                "desde_id": i + 1,
                "hasta_id": j + 1,
                "longitud_m": round(lens[i], 2),
                "lindero": f"Arista {i + 1}→{j + 1} ({_cardinal(dx, dy)})",
            }
        )
    r_front = float(retiros.get("frontal_m", 1.8))
    r_lat = float(retiros.get("lateral_m", 1.5))
    r_post = float(retiros.get("posterior_m", 3.0))
    payload = {
        "proyecto": {
            "nombre": name,
            "ubicacion": program.get("ciudad", "Manabí, Ecuador") if program else "Manabí, Ecuador",
            "latitud": round(sum(lats) / len(lats), 7),
            "longitud": round(sum(lons) / len(lons), 7),
            "npt_sobre_rasante_m": 0.45,
        },
        "terreno": {
            "vertices_m": [[round(x, 3), round(y, 3)] for x, y in xy],
            "vertices_gps": gps,
            "aristas": aristas,
            "chaflanes": [],
            "area_medida_gps_m2": round(area, 2),
            "area_esperada_m2": round(area, 2),
            "frente_corto_m": round(lens[i_short], 2),
            "frente_largo_m": round(lens[i_long], 2),
            "orientacion_frente_corto": _cardinal(
                xy[(i_short + 1) % n][0] - xy[i_short][0],
                xy[(i_short + 1) % n][1] - xy[i_short][1],
            ),
            "orientacion_frente_largo": _cardinal(
                xy[(i_long + 1) % n][0] - xy[i_long][0],
                xy[(i_long + 1) % n][1] - xy[i_long][1],
            ),
            **_frente_fields(n, frente_edge, frente2_edge),
        },
        "retiros": {
            "oeste_frente_m": r_lat,
            "sur_frente_m": r_front,
            "este_colindancia_m": r_lat,
            "norte_posterior_m": r_post,
            "observacion": "Retiros definidos en kickoff de lote (frontal al lado marcado).",
        },
        "cerramiento": {
            "perimetro_ml": round(perim, 2),
            "frentes_esquineros_ml": round(lens[i_long] + lens[i_short], 2),
            "altura_m": 2.2,
        },
        "sismo": {
            "norma": "NEC-SE-DS",
            "zona": "VI",
            "aceleracion_z_g": 0.5,
            "tipo_suelo": "M4",
        },
    }
    cfg = config_dir()
    cfg.mkdir(parents=True, exist_ok=True)
    with (cfg / "terreno.yaml").open("w", encoding="utf-8") as f:
        yaml.dump(payload, f, allow_unicode=True, sort_keys=False, default_flow_style=None)
    if program is not None:
        data = data_dir()
        data.mkdir(parents=True, exist_ok=True)
        meta = {
            "updatedAt": datetime.now(timezone.utc).isoformat(),
            "program": program,
            "vertexCount": n,
            "area_m2": round(area, 2),
            "frente_edge": frente_edge,
            "frente2_edge": frente2_edge,
            "huella": huella,
        }
        (data / "programa.json").write_text(
            json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    return {"ok": True, "area_m2": round(area, 2), "perimetro_m": round(perim, 2), "n": n}
