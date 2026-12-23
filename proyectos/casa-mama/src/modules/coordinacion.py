"""Coordinación interdisciplinar (arquitectura ↔ estructura ↔ MEP).

Reglas genéricas para cualquier lote (NEC-SE-VIVIENDA luces ≤ 5 m;
cisterna hacia la acometida en el frente; núcleo húmedo compacto).
"""

from __future__ import annotations

import math
from typing import Any

from shapely.geometry import Point, Polygon

from core.geometry import ProjectGeometry
from core.kickoff_implant import street_frame

# Guía NEC-SE-VIVIENDA: luces de hasta 5 m; pórtico 1 piso tabla 4.0 m.
LUZ_MAX_M = 5.0
LUZ_PREF_M = 4.0
# Cisterna en el tercio del lote más cercano a la vía (eje N del frente).
CISTERNA_FRENTE_MAX_FRAC = 0.40
# Distancia cocina ↔ baño más cercano (recorrido AASS corto).
WET_CLUSTER_M = 8.0
SKIP_LUZ = frozenset({"pasillo", "garaje", "parqueo", "volumen_silueta", "corredor"})


def _luz_libre_m(poly: Polygon) -> float:
    box = poly.minimum_rotated_rectangle
    if box.is_empty:
        return 0.0
    xs = list(box.exterior.coords)
    e0 = math.hypot(xs[1][0] - xs[0][0], xs[1][1] - xs[0][1])
    e1 = math.hypot(xs[2][0] - xs[1][0], xs[2][1] - xs[1][1])
    return max(e0, e1)


def _tn(p: tuple[float, float], origin, t, n) -> tuple[float, float]:
    dx, dy = p[0] - origin[0], p[1] - origin[1]
    return dx * t[0] + dy * t[1], dx * n[0] + dy * n[1]


def verify(geom: ProjectGeometry) -> list[dict[str, Any]]:
    alerts: list[dict[str, Any]] = []
    alerts.extend(_luces(geom))
    alerts.extend(_cisterna_frente(geom))
    alerts.extend(_nucleo_humedo(geom))
    return alerts


def _luces(geom: ProjectGeometry) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for amb, poly in geom.ambientes_cubiertos:
        aid = str(amb.id or "")
        if aid in SKIP_LUZ or str(amb.tipo or "") == "exterior":
            continue
        luz = _luz_libre_m(poly)
        if luz > LUZ_MAX_M + 0.05:
            out.append(
                {
                    "disciplina": "estructural",
                    "nivel": "error",
                    "codigo": "LUZ_AMBIENTE",
                    "elemento_id": aid,
                    "mensaje": (
                        f"{aid}: luz libre {luz:.2f} m > {LUZ_MAX_M} m "
                        "(NEC-SE-VIVIENDA: pórtico vivienda ≤ 5 m; partí el recinto o alineá columnas)."
                    ),
                }
            )
        elif luz > LUZ_PREF_M + 0.05 and str(amb.tipo or "") in ("social", "habitacion"):
            out.append(
                {
                    "disciplina": "estructural",
                    "nivel": "warning",
                    "codigo": "LUZ_PREFERENTE",
                    "elemento_id": aid,
                    "mensaje": (
                        f"{aid}: luz {luz:.2f} m > {LUZ_PREF_M} m (guía pórtico 1 piso). "
                        "Preferí tabique de carga o viga intermedia."
                    ),
                }
            )
    return out


def _cisterna_frente(geom: ProjectGeometry) -> list[dict[str, Any]]:
    cis = geom.bundle.arquitectura.cisterna
    centro = tuple(float(x) for x in cis.centro_m)
    fr = street_frame(geom.bundle)
    origin, t, nvec = fr["origin"], fr["T"], fr["N"]
    lote: Polygon = fr["lote"]
    ns = [_tn(p, origin, t, nvec)[1] for p in lote.exterior.coords]
    n0, n1 = min(ns), max(ns)
    depth = max(n1 - n0, 0.5)
    _, n_c = _tn(centro, origin, t, nvec)
    frac = (n_c - n0) / depth
    pt = Point(centro)
    if not lote.buffer(0.4).contains(pt):
        return [
            {
                "disciplina": "hidrosanitario",
                "nivel": "error",
                "codigo": "CISTERNA_FUERA_LOTE",
                "mensaje": "Cisterna fuera del lote.",
            }
        ]
    if geom.huella.buffer(-0.15).contains(pt):
        return [
            {
                "disciplina": "hidrosanitario",
                "nivel": "error",
                "codigo": "CISTERNA_BAJO_HUELLA",
                "mensaje": "Cisterna bajo la huella cubierta: colocala en patio o retiro, no bajo losa.",
            }
        ]
    if frac > CISTERNA_FRENTE_MAX_FRAC:
        nivel = "error" if frac > 0.65 else "warning"
        return [
            {
                "disciplina": "hidrosanitario",
                "nivel": nivel,
                "codigo": "CISTERNA_FRENTE",
                "mensaje": (
                    f"Cisterna al {frac:.0%} de la profundidad del lote (0 % = vía). "
                    "La acometida y el medidor están en el frente: ubicá la cisterna "
                    "en el tercio cercano a la calle (retiro frontal / patio de acceso)."
                ),
            }
        ]
    return []


def _nucleo_humedo(geom: ProjectGeometry) -> list[dict[str, Any]]:
    cocina = None
    banos: list[tuple[str, Point]] = []
    for amb, poly in geom.ambientes_cubiertos:
        aid = str(amb.id or "")
        c = poly.centroid
        if aid.startswith("cocina"):
            cocina = c
        if aid.startswith("bano") or "inodoro" in aid:
            banos.append((aid, c))
    if cocina is None or not banos:
        return []
    nearest = min(c.distance(cocina) for _, c in banos)
    if nearest > WET_CLUSTER_M:
        return [
            {
                "disciplina": "hidrosanitario",
                "nivel": "warning",
                "codigo": "NUCLEO_HUMEDO",
                "mensaje": (
                    f"Baños a {nearest:.1f} m de la cocina (>{WET_CLUSTER_M} m). "
                    "Agrupá núcleo húmedo para AASS corto (≥ 2 % de pendiente)."
                ),
            }
        ]
    return []
