"""Geometría de lote: chaflán / filete en vértice esquinero (gráfico IPRUS)."""

from __future__ import annotations

import math
from typing import Sequence

from shapely.geometry import Point, Polygon


def _unit(ax: float, ay: float) -> tuple[float, float]:
    ln = math.hypot(ax, ay)
    if ln < 1e-12:
        return 0.0, 0.0
    return ax / ln, ay / ln


def _signed_area(vertices: Sequence[tuple[float, float]]) -> float:
    a = 0.0
    n = len(vertices)
    for k in range(n):
        x1, y1 = vertices[k]
        x2, y2 = vertices[(k + 1) % n]
        a += x1 * y2 - x2 * y1
    return a * 0.5


def _arc_points(
    cx: float,
    cy: float,
    t1: tuple[float, float],
    t2: tuple[float, float],
    radius_m: float,
    arc_segments: int,
    corner: tuple[float, float],
    sharp: Polygon,
) -> list[tuple[float, float]]:
    a1 = math.atan2(t1[1] - cy, t1[0] - cx)
    a2 = math.atan2(t2[1] - cy, t2[0] - cx)

    def sample(a_start: float, a_end: float) -> list[tuple[float, float]]:
        if a_end < a_start:
            a_end += 2 * math.pi
        pts: list[tuple[float, float]] = []
        for k in range(arc_segments + 1):
            ang = a_start + (a_end - a_start) * k / arc_segments
            pts.append((cx + radius_m * math.cos(ang), cy + radius_m * math.sin(ang)))
        return pts

    cand1 = sample(a1, a2)
    cand2 = sample(a2, a1)

    def orient_from_t1(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
        d_start_t1 = math.hypot(pts[0][0] - t1[0], pts[0][1] - t1[1])
        d_end_t1 = math.hypot(pts[-1][0] - t1[0], pts[-1][1] - t1[1])
        if d_end_t1 < d_start_t1:
            pts = list(reversed(pts))
        return pts

    def score(pts: list[tuple[float, float]]) -> tuple[int, float]:
        mid = pts[len(pts) // 2]
        cut = 0 if sharp.contains(Point(mid)) else 1
        dist = Point(corner).distance(Point(mid))
        return (cut, -dist)

    chosen = cand1 if score(cand1) >= score(cand2) else cand2
    return orient_from_t1(chosen)


def fillet_polygon(
    vertices: Sequence[tuple[float, float]],
    fillet_at_index: int,
    radius_m: float,
    arc_segments: int = 12,
) -> list[tuple[float, float]]:
    """Recorta el vértice `fillet_at_index` con un arco circular (chaflán vial IPRUS)."""
    n = len(vertices)
    if radius_m <= 0 or n < 3:
        return list(vertices)

    i = fillet_at_index
    p_prev = vertices[(i - 1) % n]
    p_corner = vertices[i]
    p_next = vertices[(i + 1) % n]
    sharp = Polygon(vertices)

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

    best_coords: list[tuple[float, float]] | None = None
    corner_pt = Point(p_corner)
    for sign in (1.0, -1.0):
        cx = p_corner[0] + sign * bis_x * h
        cy = p_corner[1] + sign * bis_y * h
        arc_pts = _arc_points(cx, cy, t1, t2, radius_m, arc_segments, p_corner, sharp)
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
        poly = Polygon(out)
        if not poly.is_valid or poly.is_empty:
            continue
        if poly.contains(corner_pt):
            continue
        if poly.area > sharp.area + 0.05:
            continue
        if best_coords is None or poly.area < Polygon(best_coords).area:
            best_coords = out

    if best_coords is not None:
        return best_coords
    return list(vertices)


def apply_edge_setbacks(
    lote: Polygon,
    vertices_m: Sequence[tuple[float, float]],
    ids: Sequence[int],
    edge_setbacks: Sequence[tuple[int, int, float]],
) -> Polygon:
    """Aplica retiros por arista (id_a → id_b, distancia)."""
    zona = lote
    big = 120.0
    for id_a, id_b, d in edge_setbacks:
        if d <= 1e-6 or id_a not in ids or id_b not in ids:
            continue
        p1 = vertices_m[ids.index(id_a)]
        p2 = vertices_m[ids.index(id_b)]
        tx, ty = _unit(p2[0] - p1[0], p2[1] - p1[1])
        mx, my = (p1[0] + p2[0]) / 2.0, (p1[1] + p2[1]) / 2.0
        nx, ny = -ty, tx
        if not lote.contains(Point(mx + nx * 0.8, my + ny * 0.8)):
            nx, ny = ty, -tx
        a = (p1[0] + nx * d - tx * big, p1[1] + ny * d - ty * big)
        b = (p2[0] + nx * d + tx * big, p2[1] + ny * d + ty * big)
        c = (b[0] + nx * big, b[1] + ny * big)
        e = (a[0] + nx * big, a[1] + ny * big)
        zona = zona.intersection(Polygon([a, b, c, e]))
        if zona.is_empty:
            raise ValueError(f"Zona edificable vacía tras retiro en arista {id_a}→{id_b}")
    if zona.geom_type == "MultiPolygon":
        zona = max(zona.geoms, key=lambda g: g.area)
    if not zona.is_valid:
        zona = zona.buffer(0)
        if zona.geom_type == "MultiPolygon":
            zona = max(zona.geoms, key=lambda g: g.area)
    return zona


def setbacks_from_frente(
    vertices_m: Sequence[tuple[float, float]],
    ids: Sequence[int],
    frente_desde_id: int,
    *,
    frontal_m: float,
    lateral_m: float,
    posterior_m: float,
    frente2_desde_id: int | None = None,
) -> list[tuple[int, int, float]]:
    """Retiros: frente (y calle 2) = frontal, opuesto = posterior, resto = lateral."""
    n = len(ids)
    i0 = ids.index(frente_desde_id)
    i2 = ids.index(frente2_desde_id) if frente2_desde_id in ids else None

    def mid(i: int) -> tuple[float, float]:
        p1 = vertices_m[i]
        p2 = vertices_m[(i + 1) % n]
        return (p1[0] + p2[0]) / 2.0, (p1[1] + p2[1]) / 2.0

    back = (i0 + 2) % n if n == 4 else None
    if n != 4:
        fm = mid(i0)
        best_d = -1.0
        for i in range(n):
            if i == i0 or i == i2:
                continue
            mx, my = mid(i)
            d = math.hypot(mx - fm[0], my - fm[1])
            if d > best_d:
                best_d = d
                back = i

    out: list[tuple[int, int, float]] = []
    for i in range(n):
        a, b = ids[i], ids[(i + 1) % n]
        if i == i0 or i == i2:
            d = frontal_m
        elif back is not None and i == back:
            d = posterior_m
        else:
            d = lateral_m
        out.append((a, b, d))
    return out


def compute_zona_edificable(
    lote: Polygon,
    vertices_m: Sequence[tuple[float, float]],
    ids: Sequence[int],
    *,
    posterior_4_3_m: float,
    este_3_2_m: float,
    frontal_2_1_m: float,
    oeste_1_4_m: float,
) -> Polygon:
    """Calcula la zona edificable aplicando retiros direccionales por arista (Casa Mamá 1-4)."""
    return apply_edge_setbacks(
        lote,
        vertices_m,
        ids,
        [
            (4, 3, posterior_4_3_m),
            (3, 2, este_3_2_m),
            (2, 1, frontal_2_1_m),
            (1, 4, oeste_1_4_m),
        ],
    )