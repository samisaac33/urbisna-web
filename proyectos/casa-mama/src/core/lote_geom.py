"""Geometría de lote: chaflán / filete en vértice esquinero (gráfico IPRUS)."""

from __future__ import annotations

import math
from typing import Sequence


def _unit(ax: float, ay: float) -> tuple[float, float]:
    ln = math.hypot(ax, ay)
    if ln < 1e-12:
        return 0.0, 0.0
    return ax / ln, ay / ln


def fillet_polygon(
    vertices: Sequence[tuple[float, float]],
    fillet_at_index: int,
    radius_m: float,
    arc_segments: int = 12,
) -> list[tuple[float, float]]:
    """Reemplaza el vértice `fillet_at_index` por un arco circular (chaflán vial)."""
    n = len(vertices)
    if radius_m <= 0 or n < 3:
        return list(vertices)

    i = fillet_at_index
    p_prev = vertices[(i - 1) % n]
    p_corner = vertices[i]
    p_next = vertices[(i + 1) % n]

    v1x, v1y = _unit(p_prev[0] - p_corner[0], p_prev[1] - p_corner[1])
    v2x, v2y = _unit(p_next[0] - p_corner[0], p_next[1] - p_corner[1])
    dot = max(-1.0, min(1.0, v1x * v2x + v1y * v2y))
    theta = math.acos(dot)
    if theta < 0.05 or theta > math.pi - 0.05:
        return list(vertices)

    tan_h = math.tan(theta / 2)
    if tan_h < 1e-6:
        return list(vertices)
    t = radius_m / tan_h
    len_in = math.hypot(p_prev[0] - p_corner[0], p_prev[1] - p_corner[1])
    len_out = math.hypot(p_next[0] - p_corner[0], p_next[1] - p_corner[1])
    if t >= min(len_in, len_out) * 0.45:
        t = min(len_in, len_out) * 0.4

    t1 = (p_corner[0] + v1x * t, p_corner[1] + v1y * t)
    t2 = (p_corner[0] + v2x * t, p_corner[1] + v2y * t)

    bis_x, bis_y = _unit(v1x + v2x, v1y + v2y)
    h = radius_m / math.sin(theta / 2)
    # Centro del arco hacia el interior del lote (esquina convexa vial)
    cx = p_corner[0] - bis_x * h
    cy = p_corner[1] - bis_y * h

    a1 = math.atan2(t1[1] - cy, t1[0] - cx)
    a2 = math.atan2(t2[1] - cy, t2[0] - cx)
    if a2 < a1:
        a2 += 2 * math.pi
    if a2 - a1 > math.pi:
        a1, a2 = a2, a1 + 2 * math.pi

    arc_pts: list[tuple[float, float]] = []
    for k in range(arc_segments + 1):
        ang = a1 + (a2 - a1) * k / arc_segments
        arc_pts.append((cx + radius_m * math.cos(ang), cy + radius_m * math.sin(ang)))

    out: list[tuple[float, float]] = []
    for j in range(n):
        if j == i:
            out.append(t1)
            if len(arc_pts) > 2:
                out.extend(arc_pts[1:-1])
            else:
                out.extend(arc_pts)
            out.append(t2)
        else:
            out.append(vertices[j])
    return out