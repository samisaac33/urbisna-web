"""Marco local único para kickoff, Estudio IA y export web."""

from __future__ import annotations

import math
from typing import Sequence

from shapely.geometry import Polygon

from core.implantacion import house_local_frame
from core.kickoff_implant import street_frame
from core.schema import ProjectBundle

KICKOFF_ANCLAJES = frozenset({"kickoff_huella", "frente_marcado_kickoff"})


def _tn(
    p: tuple[float, float],
    origin: tuple[float, float],
    u: tuple[float, float],
    n: tuple[float, float],
) -> tuple[float, float]:
    dx, dy = p[0] - origin[0], p[1] - origin[1]
    return (dx * u[0] + dy * u[1], dx * n[0] + dy * n[1])


def _dims(bundle: ProjectBundle) -> tuple[float, float]:
    arq = bundle.arquitectura
    imp = arq.implantacion
    if imp is not None and imp.fachada_ancho_m and imp.profundidad_edificio_m:
        return float(imp.fachada_ancho_m), float(imp.profundidad_edificio_m)
    try:
        huella = Polygon(arq.huella_vertices_m)
    except (TypeError, ValueError):
        huella = Polygon()
    if huella.is_empty:
        return 9.5, 5.5
    bx = list(huella.minimum_rotated_rectangle.exterior.coords)
    e0 = math.hypot(bx[1][0] - bx[0][0], bx[1][1] - bx[0][1])
    e1 = math.hypot(bx[2][0] - bx[1][0], bx[2][1] - bx[1][1])
    return max(e0, e1), min(e0, e1)


def _base_axes(bundle: ProjectBundle) -> tuple[tuple[float, float], tuple[float, float], tuple[float, float], str]:
    imp = bundle.arquitectura.implantacion
    anclaje = (imp.anclaje or "").strip() if imp else ""
    if anclaje == "esquina_p4_retiros_direccionales":
        fr = house_local_frame(bundle, ancho_edificio_m=_dims(bundle)[0], profundidad_edificio_m=_dims(bundle)[1])
        return fr["origin"], fr["u"], fr["n"], "esquina_p4"
    fr = street_frame(bundle)
    return fr["origin"], fr["T"], fr["N"], "frente_marcado"


def arquitectura_local_frame(bundle: ProjectBundle) -> dict:
    """Origen en esquina min (t,n) de la huella; ejes alineados al frente o P4 según anclaje."""
    W, D = _dims(bundle)
    origin_axes, u, n, sistema = _base_axes(bundle)
    imp = bundle.arquitectura.implantacion
    anclaje = (imp.anclaje or "") if imp else ""

    try:
        huella = Polygon(bundle.arquitectura.huella_vertices_m)
    except (TypeError, ValueError):
        huella = Polygon()

    t0 = n0 = 0.0
    origin = origin_axes
    if not huella.is_empty:
        ring = list(huella.exterior.coords)[:-1]
        tns = [_tn((float(p[0]), float(p[1])), origin_axes, u, n) for p in ring]
        t0 = min(t for t, _ in tns)
        n0 = min(nn for _, nn in tns)
        origin = (
            origin_axes[0] + u[0] * t0 + n[0] * n0,
            origin_axes[1] + u[1] * t0 + n[1] * n0,
        )

    out = {
        "origin": origin,
        "u": u,
        "n": n,
        "W": W,
        "D": D,
        "sistema": sistema,
        "anclaje": anclaje or sistema,
        "local_t0": round(t0, 4),
        "local_n0": round(n0, 4),
    }
    if sistema == "esquina_p4":
        fr = house_local_frame(bundle, ancho_edificio_m=W, profundidad_edificio_m=D)
        for key in ("v1", "v2", "v3", "v4", "t_21", "n_21"):
            if key in fr:
                out[key] = fr[key]
    else:
        fr = street_frame(bundle)
        out["frente_a"] = fr.get("a")
        out["frente_b"] = fr.get("b")
    return out


def local_to_global(bundle: ProjectBundle, ox: float, oy: float) -> tuple[float, float]:
    fr = arquitectura_local_frame(bundle)
    origin, u, n = fr["origin"], fr["u"], fr["n"]
    return (
        origin[0] + u[0] * ox + n[0] * oy,
        origin[1] + u[1] * ox + n[1] * oy,
    )


def global_to_local(bundle: ProjectBundle, x: float, y: float) -> tuple[float, float]:
    fr = arquitectura_local_frame(bundle)
    origin, u, n = fr["origin"], fr["u"], fr["n"]
    dx, dy = x - origin[0], y - origin[1]
    return (dx * u[0] + dy * u[1], dx * n[0] + dy * n[1])


def global_ring_to_local(bundle: ProjectBundle, ring: Sequence[Sequence[float]]) -> list[list[float]]:
    out: list[list[float]] = []
    for p in ring:
        lx, ly = global_to_local(bundle, float(p[0]), float(p[1]))
        out.append([round(lx, 3), round(ly, 3)])
    return out