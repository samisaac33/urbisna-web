"""Implante determinista del primer borrador (lote + silueta + programa).

Misma receta que map_program_esquina_p4: escribe huella, ambientes, vanos
y áreas exteriores en coordenadas locales. La huella y el garaje vienen
del kickoff (UI), no de un rectángulo 9.50×5.50 fijo.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

import yaml
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import split, unary_union

from core.implantacion import _inward_normal, _round_ring, _unit, build_lote_polygon
from core.schema import ProjectBundle


def _polygons_from_split(geom, min_area: float = 0.8) -> list[Polygon]:
    if geom is None or geom.is_empty:
        return []
    if geom.geom_type == "Polygon":
        return [geom] if geom.area > min_area else []
    return [g for g in geom.geoms if g.geom_type == "Polygon" and g.area > min_area]


@dataclass
class RoomSpec:
    id: str
    nombre: str
    tipo: str
    target: float
    wet: bool = False
    front: bool = False


def _ring(poly: Polygon) -> list[list[float]]:
    if poly.is_empty or poly.geom_type != "Polygon":
        if hasattr(poly, "geoms"):
            poly = max((g for g in poly.geoms if g.geom_type == "Polygon"), key=lambda g: g.area)
        else:
            return []
    simple = poly.simplify(0.02, preserve_topology=True)
    if simple.is_empty or simple.geom_type != "Polygon":
        simple = poly
    return _round_ring(list(simple.exterior.coords)[:-1])


def _as_poly(geom) -> Polygon | None:
    if geom is None or geom.is_empty:
        return None
    if geom.geom_type == "Polygon":
        return geom if geom.area > 0.4 else None
    if hasattr(geom, "geoms"):
        polys = [g for g in geom.geoms if g.geom_type == "Polygon" and g.area > 0.4]
        if not polys:
            return None
        return max(polys, key=lambda g: g.area)
    return None


def _poly_pieces(geom, min_area: float = 0.35) -> list[Polygon]:
    if geom is None or geom.is_empty:
        return []
    if geom.geom_type == "Polygon":
        return [geom] if geom.area >= min_area else []
    out: list[Polygon] = []
    for g in getattr(geom, "geoms", []):
        out.extend(_poly_pieces(g, min_area))
    return out


def _merge_poly(a: Polygon, b: Polygon) -> Polygon | None:
    """Une dos polígonos; si no se tocan, cierra el hueco con un buffer mínimo."""
    u = unary_union([a, b])
    if u.geom_type == "Polygon" and not u.is_empty and u.area > 0.4:
        return u
    joined = unary_union([a.buffer(0.05, join_style=2), b.buffer(0.05, join_style=2)])
    joined = joined.buffer(-0.05, join_style=2)
    got = _as_poly(joined)
    if got is not None:
        return got
    return _as_poly(u)


def _bed_cols(width_m: float) -> int:
    """Columnas de dormitorio que caben de verdad (8.80 m → 2, no 3)."""
    return max(1, int((float(width_m) + 1e-6) // MIN_BED))


def _xy_of(verts: list) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for p in verts:
        if isinstance(p, dict):
            out.append((float(p["x"]), float(p["y"])))
        else:
            out.append((float(p[0]), float(p[1])))
    return out


def street_frame(bundle: ProjectBundle) -> dict:
    td = bundle.terreno.terreno
    verts = list(td.vertices_m)
    ids = [g.id for g in td.vertices_gps] or list(range(1, len(verts) + 1))
    lote = build_lote_polygon(bundle)
    fid = td.frente_desde_id or ids[0]
    i = ids.index(fid) if fid in ids else 0
    hid = td.frente_hasta_id
    j = ids.index(hid) if hid in ids else (i + 1) % len(ids)
    a, b = verts[i], verts[j]
    t = _unit(b[0] - a[0], b[1] - a[1])
    n = _inward_normal(a, b, lote)
    return {
        "origin": a,
        "T": t,
        "N": n,
        "a": a,
        "b": b,
        "lote": lote,
        "i": i,
        "j": j,
        "len": math.hypot(b[0] - a[0], b[1] - a[1]),
    }


def _tn(p: tuple[float, float], origin: tuple[float, float], t: tuple[float, float], n: tuple[float, float]) -> tuple[float, float]:
    dx, dy = p[0] - origin[0], p[1] - origin[1]
    return dx * t[0] + dy * t[1], dx * n[0] + dy * n[1]


def _xy(
    tu: float,
    nv: float,
    origin: tuple[float, float],
    t: tuple[float, float],
    n: tuple[float, float],
) -> tuple[float, float]:
    return (origin[0] + t[0] * tu + n[0] * nv, origin[1] + t[1] * tu + n[1] * nv)


def _bbox_tn(poly: Polygon, origin, t, n) -> tuple[float, float, float, float]:
    pts = [_tn(p, origin, t, n) for p in poly.exterior.coords]
    ts, ns = [p[0] for p in pts], [p[1] for p in pts]
    return min(ts), max(ts), min(ns), max(ns)


def _cisterna_al_frente(
    lote: Polygon,
    huella: Polygon,
    garage: Polygon | None,
    origin,
    t,
    n,
) -> tuple[float, float]:
    """Cisterna en el tercio del lote hacia la vía (acometida / medidor)."""
    avail = lote.difference(huella.buffer(0.5))
    if garage is not None and not garage.is_empty:
        avail = avail.difference(garage.buffer(0.3))
    poly = _as_poly(avail)
    if poly is None:
        c = lote.centroid
        return (c.x, c.y)
    t0, t1, n0, n1 = _bbox_tn(lote, origin, t, n)
    depth = max(n1 - n0, 0.8)
    band = _rect_poly(t0 - 2.0, n0, (t1 - t0) + 4.0, depth * 0.38, origin, t, n)
    cand = _as_poly(poly.intersection(band))
    use = cand if cand is not None and cand.area >= 0.4 else poly
    best: tuple[float, float] | None = None
    best_n = 1e9
    samples = [use.representative_point(), use.centroid]
    coords = list(use.exterior.coords)
    step = max(1, len(coords) // 10)
    for xy in coords[::step]:
        samples.append(Point(xy))
    for p in samples:
        if not (use.contains(p) or use.covers(p)):
            continue
        _, nv = _tn((p.x, p.y), origin, t, n)
        if nv < best_n:
            best_n = nv
            best = (p.x, p.y)
    if best is None:
        rp = use.representative_point()
        return (rp.x, rp.y)
    return best


def _rect_poly(t0: float, n0: float, tw: float, dn: float, origin, t, n) -> Polygon:
    return Polygon(
        [
            _xy(t0, n0, origin, t, n),
            _xy(t0 + tw, n0, origin, t, n),
            _xy(t0 + tw, n0 + dn, origin, t, n),
            _xy(t0, n0 + dn, origin, t, n),
        ]
    )


def _place(
    spec: RoomSpec,
    t0: float,
    n0: float,
    tw: float,
    dn: float,
    living: Polygon,
    origin,
    t,
    n,
) -> tuple[RoomSpec, Polygon] | None:
    if tw < 1.22 or dn < 1.22:
        return None
    raw = _rect_poly(t0, n0, tw, dn, origin, t, n).intersection(living)
    got = _as_poly(raw)
    if got is None or got.area < 1.8:
        return None
    return (spec, got)


def _canonical_tipo(tipo: str | None) -> str:
    t = (tipo or "compacta").strip().lower()
    if t == "ele":
        return "ele_izq"
    if t in ("compacta", "barra", "ele_izq", "ele_der", "patio", "ce"):
        return t
    return "compacta"


def _band_t_span(poly: Polygon, origin, t, n, n_lo: float, n_hi: float, t0: float, t1: float):
    band = _rect_poly(t0 - 8, n_lo, (t1 - t0) + 16, max(n_hi - n_lo, 0.2), origin, t, n)
    inter = _as_poly(poly.intersection(band))
    if inter is None:
        return None
    pts = [_tn(p, origin, t, n) for p in inter.exterior.coords]
    ts = [p[0] for p in pts]
    return min(ts), max(ts)


def _inscribed_tn_box(poly: Polygon, origin, t, n) -> tuple[float, float, float, float]:
    """Mayor caja alineada a T/N que cabe en poly (evita slivers tras clip de retiros)."""
    t0, t1, n0, n1 = _bbox_tn(poly, origin, t, n)
    pad = poly.buffer(0.04)
    for _ in range(40):
        if t1 - t0 < 3.2 or n1 - n0 < 2.4:
            break
        cand = _rect_poly(t0, n0, t1 - t0, n1 - n0, origin, t, n)
        overflow = cand.difference(pad)
        if overflow.is_empty or overflow.area < 0.12:
            break
        c = overflow.centroid
        ct, cn = _tn((c.x, c.y), origin, t, n)
        midt, midn = (t0 + t1) / 2, (n0 + n1) / 2
        step = 0.08
        if abs(ct - midt) >= abs(cn - midn):
            if ct < midt:
                t0 += step
            else:
                t1 -= step
        else:
            if cn < midn:
                n0 += step
            else:
                n1 -= step
    return t0, t1, n0, n1


def _zones(poly: Polygon, origin, tvec, nvec, tipo: str) -> dict:
    t0, t1, n0, n1 = _bbox_tn(poly, origin, tvec, nvec)
    W, D = max(t1 - t0, 0.5), max(n1 - n0, 0.5)
    tipo = _canonical_tipo(tipo)
    front = _band_t_span(poly, origin, tvec, nvec, n0, n0 + min(0.5, D * 0.08), t0, t1)
    front_w = (front[1] - front[0]) if front else W
    bar_d = D
    for k in range(4, 48):
        n_cut = n0 + D * k / 48.0
        sp = _band_t_span(poly, origin, tvec, nvec, n_cut, n_cut + 0.18, t0, t1)
        if sp is None:
            bar_d = n_cut - n0
            break
        if (sp[1] - sp[0]) < 0.78 * front_w:
            lo, hi = n0, n_cut
            for _ in range(14):
                mid = (lo + hi) / 2
                sm = _band_t_span(poly, origin, tvec, nvec, mid, mid + 0.12, t0, t1)
                if sm is not None and (sm[1] - sm[0]) >= 0.78 * front_w:
                    lo = mid
                else:
                    hi = mid
            bar_d = hi - n0
            break
    if tipo in ("compacta", "barra"):
        bar_d = D
    else:
        stem_d = D - bar_d
        # Un ala corta sigue siendo L: no colapsar a compacta (eso deja el tallo vacío).
        min_stem = 2.4 if tipo in ("ele_izq", "ele_der", "patio", "ce") else 3.3
        if stem_d < min_stem or bar_d < 2.8:
            bar_d = D

    back = _band_t_span(poly, origin, tvec, nvec, n1 - 0.55, n1, t0, t1)
    stem_side = None
    st0, st1 = t0, t1
    if tipo == "ele_izq":
        stem_side = "izq"
    elif tipo == "ele_der":
        stem_side = "der"
    elif tipo in ("patio", "ce"):
        stem_side = "ambos"
    if back and (back[1] - back[0]) < 0.78 * front_w and stem_side not in ("ambos",):
        mid = (back[0] + back[1]) / 2
        stem_side = "izq" if mid < (t0 + t1) / 2 else "der"
        st0, st1 = back
    elif stem_side == "izq":
        st0, st1 = t0, t0 + min(max(4.0, W * 0.38), W - 3.2)
    elif stem_side == "der":
        st0, st1 = t1 - min(max(4.0, W * 0.38), W - 3.2), t1
    return {
        "t0": t0,
        "t1": t1,
        "n0": n0,
        "n1": n1,
        "W": W,
        "D": D,
        "bar_d": bar_d,
        "stem_side": stem_side if bar_d < D - 0.4 else None,
        "stem_t0": st0,
        "stem_t1": st1,
    }


def rooms_from_program(program: dict, usable_m2: float | None = None) -> list[RoomSpec]:
    """Lista de ambientes con áreas mínimas (sin treemap)."""
    p = program or {}
    n_hab = max(1, int(p.get("habitaciones") or 2))
    n_ban = max(1, int(p.get("banos") or 1))
    ensuite = bool(p.get("dormPrincipalEnsuite", True))
    unidos = bool(p.get("salaComedorUnidos", True))
    cocina_abierta = str(p.get("cocina") or "abierta") == "abierta"
    rooms: list[RoomSpec] = [
        RoomSpec("dormitorio_master", "Dormitorio máster", "habitacion", 14.0),
    ]
    for i in range(2, n_hab + 1):
        rooms.append(RoomSpec(f"dormitorio_{i}", f"Dormitorio {i}", "habitacion", 10.0))
    baths = n_ban
    if ensuite and baths:
        rooms.append(RoomSpec("bano_master", "Baño máster", "servicio", 4.0, wet=True))
        baths -= 1
        rooms.append(RoomSpec("vestidor", "Vestidor", "servicio", 2.6, wet=True))
    if baths:
        rooms.append(RoomSpec("bano_social", "Baño social", "servicio", 3.2, wet=True))
        baths -= 1
    for i in range(baths):
        rooms.append(RoomSpec(f"bano_{i + 2}", f"Baño {i + 2}", "servicio", 3.5, wet=True))
    if unidos:
        rooms.append(RoomSpec("sala_comedor", "Sala — comedor", "social", 20.0, front=True))
    else:
        rooms.append(RoomSpec("sala", "Sala", "social", 14.0, front=True))
        rooms.append(RoomSpec("comedor", "Comedor", "social", 10.0, front=True))
    rooms.append(
        RoomSpec(
            "cocina",
            "Cocina integrada" if cocina_abierta else "Cocina",
            "servicio",
            8.5,
            front=True,
        )
    )
    if p.get("estudio") and (usable_m2 is None or usable_m2 >= 78):
        rooms.append(RoomSpec("estudio", "Estudio", "habitacion", 8.5))
    if p.get("lavanderia", True):
        rooms.append(RoomSpec("lavanderia", "Lavandería", "servicio", 3.2, wet=True))
    return rooms


def _spec(rooms: list[RoomSpec], rid: str) -> RoomSpec | None:
    return next((r for r in rooms if r.id == rid), None)


PASILLO_IDS = frozenset(
    {"pasillo", "circulacion", "circulación", "hall", "vestibulo", "vestíbulo"}
)
PASILLO_WIDTH = 0.95

WET_W = {
    "vestidor": 1.50,
    "bano_master": 2.00,
    "bano_social": 1.55,
    "bano_2": 1.60,
    "bano_3": 1.60,
    "lavanderia": 1.65,
}
WET_ROW_D = 1.90
MIN_BED = 2.95
MIN_MASTER = 3.30
MAX_CRUJIA = 4.40
MAX_ASPECT = 2.45


def _bed_specs(rooms: list[RoomSpec]) -> list[RoomSpec]:
    return [r for r in rooms if r.tipo == "habitacion"]


def _wet_queue(rooms: list[RoomSpec]) -> list[RoomSpec]:
    order = ["bano_social", "bano_master", "bano_2", "bano_3", "vestidor", "lavanderia"]
    by = {r.id: r for r in rooms}
    return [by[i] for i in order if i in by]


def _spread_row(items: list[tuple[RoomSpec, float]], W: float) -> list[tuple[RoomSpec, float]]:
    if not items:
        return items
    total = sum(w for _, w in items)
    if total <= 0:
        return items
    if total > W + 0.08:
        scale = W / total
        return [(s, w * scale) for s, w in items]
    if len(items) == 1:
        # Un solo húmedo no se estira a todo el frente; el residual va al pasillo.
        spec, w = items[0]
        return [(spec, min(W, max(w, 1.70)))]
    extra = (W - total) / len(items)
    return [(s, w + extra) for s, w in items]


def _wrap_wet(queue: list[RoomSpec], W: float) -> list[list[tuple[RoomSpec, float]]]:
    rows: list[list[tuple[RoomSpec, float]]] = []
    row: list[tuple[RoomSpec, float]] = []
    used = 0.0
    for spec in queue:
        w = WET_W.get(spec.id, 1.55)
        if w > W:
            w = W
        if row and used + w > W + 0.05:
            rows.append(_spread_row(row, W))
            row = [(spec, w)]
            used = w
        else:
            row.append((spec, w))
            used += w
    if row:
        rows.append(_spread_row(row, W))
    return rows


def _force_wet_rows(
    queue: list[RoomSpec], W: float, n_rows: int
) -> list[list[tuple[RoomSpec, float]]]:
    """Reparte húmedos en N crujías aunque el ancho preferido pida más filas."""
    if not queue:
        return []
    n_rows = max(1, min(int(n_rows), len(queue)))
    base, extra = divmod(len(queue), n_rows)
    rows: list[list[tuple[RoomSpec, float]]] = []
    i = 0
    for r in range(n_rows):
        take = base + (1 if r < extra else 0)
        chunk = queue[i : i + take]
        i += take
        items = [(s, min(W, WET_W.get(s.id, 1.55))) for s in chunk]
        rows.append(_spread_row(items, W))
    return rows


def _layout_wet_block(
    t0: float,
    n0: float,
    W: float,
    rooms: list[RoomSpec],
    living: Polygon,
    origin,
    t,
    n,
    *,
    max_d: float | None = None,
) -> tuple[list[tuple[RoomSpec, Polygon]], float]:
    """Húmedos en una o más crujías. Recorta vestidor/lavandería si no hay fondo."""
    queue = _wet_queue(rooms)
    if not queue or W < 1.38:
        return [], 0.0
    min_w = 1.45
    per = max(1, int((W + 1e-6) / min_w))
    need_rows = math.ceil(len(queue) / per)
    pref = _wrap_wet(queue, W)
    pref_ok = bool(pref) and all(w + 1e-6 >= min_w for row in pref for _, w in row)
    if pref_ok and (max_d is None or len(pref) * 1.55 <= max_d + 0.08):
        rows = pref
    else:
        rows = _force_wet_rows(queue, W, need_rows)
    out: list[tuple[RoomSpec, Polygon]] = []
    cursor_n = n0
    row_d = WET_ROW_D
    if max_d is not None and rows:
        row_d = min(WET_ROW_D, max(1.50, max_d / len(rows)))
    for row in rows:
        if max_d is not None and cursor_n + 1.20 > n0 + max_d + 0.05:
            break
        cursor_t = t0
        for spec, w in row:
            placed = _place(spec, cursor_t, cursor_n, w, row_d, living, origin, t, n)
            if placed:
                out.append(placed)
            cursor_t += w
        cursor_n += row_d
    return out, cursor_n - n0


def _pack_private(
    t0: float,
    n0: float,
    W: float,
    D: float,
    beds: list[RoomSpec],
    living: Polygon,
    origin,
    t,
    n,
) -> list[tuple[RoomSpec, Polygon]]:
    """Dormitorios en la zona privada: extras delante, máster al fondo, proporción habitable."""
    out: list[tuple[RoomSpec, Polygon]] = []
    if not beds or W < 2.7 or D < 2.6:
        return out
    master = next((r for r in beds if r.id == "dormitorio_master"), beds[0])
    extras = [r for r in beds if r.id != master.id]
    cols = _bed_cols(W)
    if not extras:
        placed = _place(master, t0, n0, W, D, living, origin, t, n)
        if placed:
            out.append(placed)
        return out

    n_ex = len(extras)
    n_rows = math.ceil(n_ex / cols)
    want_row = 2.90 if D + 1e-6 >= MIN_MASTER + n_rows * 2.90 else 2.55
    master_d = min(MAX_CRUJIA, max(3.25, D - n_rows * want_row))
    if master_d > D - n_rows * 1.70:
        master_d = max(2.60, D - n_rows * 1.70)
    extra_d = max(0.0, D - master_d)
    row_d = extra_d / n_rows if n_rows else 0.0
    if row_d > 0 and master_d + 1e-6 < row_d + 0.15 and D >= 2.60 + n_rows * 1.70:
        master_d = min(D - n_rows * 1.70, row_d + 0.20)
        extra_d = max(0.0, D - master_d)
        row_d = extra_d / n_rows if n_rows else 0.0
    cursor = n0
    idx = 0
    for _ in range(n_rows):
        left = n_ex - idx
        n_in = min(cols, left)
        while n_in > 1 and W / n_in < 2.70:
            n_in -= 1
        bw = W / max(n_in, 1)
        for i in range(n_in):
            spec = extras[idx]
            placed = _place(spec, t0 + i * bw, cursor, bw, row_d, living, origin, t, n)
            if placed:
                out.append(placed)
            idx += 1
        cursor += row_d
    master_n = cursor
    master_d = max(0.0, n0 + D - cursor)
    mw = W
    if master_d >= 2.7 and mw / master_d > MAX_ASPECT:
        mw = min(W, MAX_ASPECT * master_d)
    placed = _place(master, t0, master_n, mw, max(master_d, 2.6), living, origin, t, n)
    if placed:
        out.append(placed)
    return out


def _layout_front_social(
    t0: float,
    n0: float,
    W: float,
    D: float,
    rooms: list[RoomSpec],
    living: Polygon,
    origin,
    t,
    n,
    *,
    include_master: bool,
) -> list[tuple[RoomSpec, Polygon]]:
    kit_w = min(2.75, max(2.30, W * 0.24))
    kit_d = D if D <= 4.0 else min(3.60, max(3.20, D * 0.42))
    out: list[tuple[RoomSpec, Polygon]] = []
    cocina = _spec(rooms, "cocina")
    if cocina:
        placed = _place(cocina, t0 + W - kit_w, n0, kit_w, kit_d, living, origin, t, n)
        if placed:
            out.append(placed)
    x = t0
    if include_master:
        master = _spec(rooms, "dormitorio_master")
        master_w = min(max(3.50, W * 0.38), W - kit_w - 2.30)
        if master_w < MIN_MASTER:
            master_w = min(max(MIN_MASTER, W * 0.40), W - kit_w - 2.0)
        if master:
            placed = _place(master, x, n0, master_w, D, living, origin, t, n)
            if placed:
                out.append(placed)
                x += master_w
    sala = _spec(rooms, "sala_comedor") or _spec(rooms, "sala")
    sala_w = (t0 + W - kit_w) - x
    if sala and sala_w >= 1.8:
        placed = _place(sala, x, n0, sala_w, D, living, origin, t, n)
        if placed:
            out.append(placed)
        comedor = _spec(rooms, "comedor")
        if comedor and sala_w >= 5.5:
            half = sala_w * 0.45
            placed_c = _place(comedor, x + sala_w - half, n0, half, D, living, origin, t, n)
            if placed_c:
                out = [(s, p) for s, p in out if s.id != sala.id]
                sala_p = _place(sala, x, n0, sala_w - half, D, living, origin, t, n)
                if sala_p:
                    out.append(sala_p)
                out.append(placed_c)
    return out


def _layout_linear(
    living: Polygon,
    z: dict,
    rooms: list[RoomSpec],
    origin,
    t,
    n,
) -> list[tuple[RoomSpec, Polygon]]:
    """Franja a lo largo de T: dormitorios del programa, cocina y sala; baño si cabe."""
    t0, n0, W, D = z["t0"], z["n0"], z["W"], z["D"]
    beds = _bed_specs(rooms)
    master = next((r for r in beds if r.id == "dormitorio_master"), beds[0] if beds else None)
    extras = [r for r in beds if master is not None and r.id != master.id]
    cocina = _spec(rooms, "cocina")
    sala = _spec(rooms, "sala_comedor") or _spec(rooms, "sala")
    bath = _spec(rooms, "bano_social") or _spec(rooms, "bano_master")
    # spec, min, pref, required
    slots: list[tuple[RoomSpec, float, float, bool]] = []
    if master:
        slots.append((master, 2.80, 3.40, True))
    for spec in extras:
        slots.append((spec, 2.70, 3.10, True))
    if cocina:
        slots.append((cocina, 2.05, 2.40, True))
    if sala:
        slots.append((sala, 1.70, 2.80, True))
    if bath:
        slots.append((bath, 1.40, 1.55, False))

    def _req_min(items: list[tuple[RoomSpec, float, float, bool]]) -> float:
        return sum(mn for _, mn, _, req in items if req)

    while _req_min(slots) > W + 0.05:
        cut = next(
            (
                i
                for i in range(len(slots) - 1, -1, -1)
                if slots[i][3]
                and slots[i][0].id.startswith("dormitorio_")
                and slots[i][0].id != "dormitorio_master"
            ),
            None,
        )
        if cut is None:
            break
        slots.pop(cut)
    while _req_min(slots) + sum(mn for _, mn, _, req in slots if not req) > W + 0.05:
        opt = [i for i, s in enumerate(slots) if not s[3]]
        if not opt:
            break
        slots.pop(opt[-1])

    leftover = max(0.0, W - sum(mn for _, mn, _, _ in slots))
    widths: list[tuple[RoomSpec, float]] = []
    for spec, mn, pref, _req in slots:
        add = min(leftover, max(0.0, pref - mn))
        leftover -= add
        widths.append((spec, mn + add))
    if leftover > 0 and widths:
        sala_i = next((i for i, (s, _) in enumerate(widths) if s.id in ("sala_comedor", "sala")), len(widths) - 1)
        spec, w = widths[sala_i]
        widths[sala_i] = (spec, w + leftover)

    out: list[tuple[RoomSpec, Polygon]] = []
    cursor = t0
    for spec, w in widths:
        placed = _place(spec, cursor, n0, w, D, living, origin, t, n)
        if placed:
            out.append(placed)
            cursor += w
    return out


def _layout_compacta(
    living: Polygon,
    z: dict,
    rooms: list[RoomSpec],
    origin,
    t,
    n,
) -> list[tuple[RoomSpec, Polygon]]:
    """Social al frente (fondo acotado); húmedos; dormitorios en zona privada."""
    t0, n0, W, D = z["t0"], z["n0"], z["W"], z["D"]
    beds = _bed_specs(rooms)
    extras = [b for b in beds if b.id != "dormitorio_master"]
    cols = _bed_cols(W)
    extra_rows = math.ceil(len(extras) / cols) if extras else 0
    pas_need = PASILLO_WIDTH if len(beds) >= 2 else 0.0
    priv_min = (MIN_MASTER if beds else 0.0) + extra_rows * 2.70
    social_d = min(4.40, max(3.20, D * 0.24))
    wet_q = _wet_queue(rooms)
    wet_rows = len(_wrap_wet(wet_q, W)) if wet_q else 0
    wet_est = max(WET_ROW_D, wet_rows * 1.70) if wet_q else 0.0
    deep = D + 0.15 >= 3.05 + (1.70 if wet_q else 0.0) + pas_need + priv_min
    if deep:
        while social_d > 3.05 and social_d + wet_est + pas_need + priv_min > D + 0.05:
            social_d = max(3.05, social_d - 0.10)
        max_wet = max(1.70, D - social_d - pas_need - priv_min) if wet_q else 0.0
        out = _layout_front_social(
            t0, n0, W, social_d, rooms, living, origin, t, n, include_master=False
        )
        cursor = n0 + social_d
        wet, wet_d = _layout_wet_block(
            t0, cursor, W, rooms, living, origin, t, n, max_d=max_wet or None
        )
        out.extend(wet)
        cursor += wet_d
        remain = n0 + D - cursor
        pasillo_d = 0.0
        if len(beds) >= 2 and remain >= 0.85 + MIN_MASTER:
            pasillo_d = min(1.05, max(PASILLO_WIDTH, remain * 0.07))
            if remain - pasillo_d < priv_min:
                pasillo_d = max(0.85, remain - priv_min)
        if pasillo_d >= 0.85:
            pas = _as_poly(
                _rect_poly(t0, cursor, W, pasillo_d, origin, t, n).intersection(living)
            )
            if pas is not None and pas.area >= 0.7:
                out.append(
                    (RoomSpec("pasillo", "Pasillo", "servicio", pas.area), pas)
                )
                cursor += pasillo_d
                remain = n0 + D - cursor
        out.extend(_pack_private(t0, cursor, W, remain, beds, living, origin, t, n))
        return out

    # Dos bandas: extras (+húmedos) atrás; máster y social al frente.
    rear_d = 0.0
    extras_in_rear = False
    if extras:
        rear_d = min(MAX_CRUJIA, max(3.10, extra_rows * 3.10))
        if D - rear_d < 3.05:
            rear_d = max(0.0, D - 3.15)
        extras_in_rear = rear_d >= 2.90
    if not extras_in_rear:
        rear_d = min(2.20, max(1.80, D * 0.32))
        if D - rear_d < 3.05:
            rear_d = max(1.70, D - 3.15)
    front_d = D - rear_d
    rear_n = n0 + front_d
    out = _layout_front_social(
        t0, n0, W, front_d, rooms, living, origin, t, n, include_master=True
    )
    cursor_t = t0
    wet_q = _wet_queue(rooms)
    if extras_in_rear:
        n_ex = len(extras)
        n_in = min(cols, n_ex)
        while n_in > 1 and W / n_in < MIN_BED:
            n_in -= 1
        kit_w = min(2.75, max(2.30, W * 0.24))
        master_w_est = min(max(3.50, W * 0.38), W - kit_w - 2.30)
        max_each = min(4.00, max(MIN_BED, master_w_est - 0.15))
        wet_min = 1.55 if wet_q else 0.0
        bed_span = min(n_in * max_each, W - (wet_min if wet_q else 0.0))
        each = bed_span / n_in
        for i, spec in enumerate(extras[:n_in]):
            placed = _place(spec, t0 + i * each, rear_n, each, rear_d, living, origin, t, n)
            if placed and placed[1].area >= 7.2:
                out.append(placed)
        cursor_t = t0 + bed_span
    wet_w = t0 + W - cursor_t
    if wet_w >= 1.38:
        wet, _ = _layout_wet_block(
            cursor_t, rear_n, wet_w, rooms, living, origin, t, n, max_d=rear_d
        )
        out.extend(wet)
    return out


def _layout_stem(
    stem: Polygon,
    rooms: list[RoomSpec],
    origin,
    t,
    n,
    used: set[str],
) -> list[tuple[RoomSpec, Polygon]]:
    """Ala: pasillo, húmedos (sin comer dormitorios) y recintos privados apilados."""
    t0, t1, n0, n1 = _bbox_tn(stem, origin, t, n)
    W, D = t1 - t0, n1 - n0
    if W < 1.6 or D < 1.6:
        return []
    wet_rooms = [r for r in rooms if r.wet and r.id not in used]
    beds = [r for r in rooms if r.tipo == "habitacion" and r.id not in used]
    if D < 2.55 or not beds:
        wet, _ = _layout_wet_block(t0, n0, W, wet_rooms, stem, origin, t, n, max_d=D)
        used.update(s.id for s, _ in wet)
        return wet

    extras = [b for b in beds if b.id != "dormitorio_master"]
    cols = _bed_cols(W)
    extra_rows = math.ceil(len(extras) / cols) if extras else 0
    priv_floor = 2.70 + extra_rows * 2.55
    priv_min = MIN_MASTER + extra_rows * (2.90 if D >= 9.0 else 2.70)
    per_wet = max(1, int((W + 1e-6) / 1.45))
    wet_rows = math.ceil(len(wet_rooms) / per_wet) if wet_rooms else 0
    wet_need = wet_rows * 1.60
    hall_d = 0.0
    if (
        len(beds) >= 2
        and D >= 6.0
        and D - 0.90 - wet_need >= priv_min - 0.05
    ):
        hall_d = min(1.05, max(0.90, PASILLO_WIDTH))
    out: list[tuple[RoomSpec, Polygon]] = []
    cursor = n0
    if hall_d >= 0.85:
        pas = _as_poly(_rect_poly(t0, n0, W, hall_d, origin, t, n).intersection(stem))
        if pas is not None and pas.area >= 0.65:
            out.append((RoomSpec("pasillo", "Pasillo", "servicio", pas.area), pas))
            cursor = n0 + hall_d
    remain_stem = D - (cursor - n0)
    max_wet = max(wet_need, 1.55, remain_stem - priv_min)
    if remain_stem - max_wet < priv_floor:
        max_wet = max(1.55, remain_stem - priv_floor)
    wet, wet_d = _layout_wet_block(
        t0, cursor, W, wet_rooms, stem, origin, t, n, max_d=max_wet
    )
    out.extend(wet)
    used.update(s.id for s, _ in wet)
    cursor += wet_d
    remain = n1 - cursor
    packed = _pack_private(t0, cursor, W, remain, beds, stem, origin, t, n)
    out.extend(packed)
    used.update(s.id for s, _ in packed)
    return out


def _layout_bar_social(
    bar: Polygon,
    rooms: list[RoomSpec],
    origin,
    t,
    n,
    cocina_side: str,
    used: set[str],
) -> list[tuple[RoomSpec, Polygon]]:
    t0, t1, n0, n1 = _bbox_tn(bar, origin, t, n)
    W, D = t1 - t0, n1 - n0
    kit_w = min(2.75, max(2.35, W * 0.26))
    kit_d = D if D <= 4.0 else min(3.60, max(3.20, D * 0.45))
    if cocina_side == "izq":
        kt0 = t0
        st0 = t0 + kit_w
    else:
        kt0 = t1 - kit_w
        st0 = t0
    out: list[tuple[RoomSpec, Polygon]] = []
    cocina = _spec(rooms, "cocina")
    if cocina:
        placed = _place(cocina, kt0, n0, kit_w, kit_d, bar, origin, t, n)
        if placed:
            out.append(placed)
            used.add(cocina.id)
    sala = _spec(rooms, "sala_comedor") or _spec(rooms, "sala")
    sala_w = W - kit_w
    if sala:
        placed = _place(sala, st0, n0, sala_w, D, bar, origin, t, n)
        if placed:
            out.append(placed)
            used.add(sala.id)
    return out


def layout_typology(
    living: Polygon,
    origin,
    t,
    n,
    program: dict,
    tipo: str,
) -> list[tuple[RoomSpec, Polygon]]:
    """Plantillas por silueta: social al frente, húmedos, dormitorios del programa."""
    rooms = rooms_from_program(program, living.area)
    z = _zones(living, origin, t, n, tipo)
    used: set[str] = set()

    if z["stem_side"] is None:
        it0, it1, in0, in1 = _inscribed_tn_box(living, origin, t, n)
        z = {
            **z,
            "t0": it0,
            "t1": it1,
            "n0": in0,
            "n1": in1,
            "W": it1 - it0,
            "D": in1 - in0,
            "bar_d": in1 - in0,
            "stem_side": None,
        }
        if z["D"] < 5.4:
            return _layout_linear(living, z, rooms, origin, t, n)
        return _layout_compacta(living, z, rooms, origin, t, n)

    bar_rect = _rect_poly(z["t0"], z["n0"], z["W"], z["bar_d"], origin, t, n)
    bar = _as_poly(living.intersection(bar_rect)) or living
    rest = living.difference(bar_rect.buffer(0.03))
    rest = rest.buffer(0)
    wings: list[Polygon] = []
    if not rest.is_empty:
        if rest.geom_type == "Polygon" and rest.area >= 4.0:
            wings = [rest]
        elif hasattr(rest, "geoms"):
            wings = [g for g in rest.geoms if g.geom_type == "Polygon" and g.area >= 4.0]
            wings.sort(key=lambda g: g.area, reverse=True)

    cocina_side = "der" if z["stem_side"] == "der" else "izq"
    out = _layout_bar_social(bar, rooms, origin, t, n, cocina_side, used)
    bar_end_n = z["n0"] + z["bar_d"]
    for wing in wings:
        wc = wing.centroid
        _, wn = _tn((wc.x, wc.y), origin, t, n)
        if wn < bar_end_n - 0.25:
            continue
        out.extend(_layout_stem(wing, rooms, origin, t, n, used))

    return out


def _absorb_leftover(
    huella: Polygon,
    parts: list[tuple[RoomSpec, Polygon]],
    origin: tuple[float, float] | None = None,
    t: tuple[float, float] | None = None,
    n: tuple[float, float] | None = None,
) -> list[tuple[RoomSpec, Polygon]]:
    if not parts:
        return parts
    occupied = unary_union([p for _, p in parts])
    leftover = huella.difference(occupied.buffer(0.008)).buffer(0)
    if leftover.is_empty:
        return parts
    pieces = _poly_pieces(leftover, 0.35)
    out = list(parts)
    for piece in pieces:
        best_i = 0
        best_score = -1e18
        pn0 = pn1 = None
        if origin is not None and t is not None and n is not None:
            try:
                _pt0, _pt1, pn0, pn1 = _bbox_tn(piece, origin, t, n)
            except Exception:
                pn0 = pn1 = None
        for i, (spec, poly) in enumerate(out):
            try:
                contact = float(poly.boundary.intersection(piece.buffer(0.05)).length)
            except Exception:
                contact = 0.0
            n_ov = 0.0
            if pn0 is not None and origin is not None and t is not None and n is not None:
                try:
                    _rt0, _rt1, rn0, rn1 = _bbox_tn(poly, origin, t, n)
                    n_ov = max(0.0, min(pn1, rn1) - max(pn0, rn0))
                except Exception:
                    n_ov = 0.0
            sid = str(spec.id or "").lower()
            score = contact * 8.0 + n_ov * 3.0 - poly.distance(piece)
            if sid in PASILLO_IDS and n_ov < 0.35:
                score -= 6.0
            if score > best_score:
                best_score = score
                best_i = i
        spec, poly = out[best_i]
        got = _merge_poly(poly, piece)
        if got is not None:
            out[best_i] = (spec, got)
    return out


def _subtract_overlaps(parts: list[tuple[RoomSpec, Polygon]]) -> list[tuple[RoomSpec, Polygon]]:
    """Evita slivers compartidos tras clip / leftover."""
    cleaned: list[tuple[RoomSpec, Polygon]] = []
    occupied = None
    for spec, poly in parts:
        got = poly
        if occupied is not None:
            got = _as_poly(poly.difference(occupied.buffer(0.012)))
            if got is None:
                continue
        cleaned.append((spec, got))
        occupied = got if occupied is None else unary_union([occupied, got])
    return cleaned


def _has_pasillo(parts: list[tuple[RoomSpec, Polygon]]) -> bool:
    return any(str(s.id or "").lower() in PASILLO_IDS for s, _ in parts)


def carve_pasillo_lateral(
    packed: list[tuple[RoomSpec, Polygon]],
    huella: Polygon,
    origin: tuple[float, float],
    t: tuple[float, float],
    n: tuple[float, float],
) -> list[tuple[RoomSpec, Polygon]] | None:
    """Franja de circulación lateral entre zona social y dormitorios (sin cruzar recintos)."""
    if _has_pasillo(packed) or len(packed) < 3:
        return None
    social = [
        p
        for s, p in packed
        if s.tipo == "social" or s.id in ("sala_comedor", "sala")
    ]
    beds = [
        p
        for s, p in packed
        if s.tipo == "habitacion" or str(s.id or "").startswith("dormitorio")
    ]
    if not social or not beds:
        return None

    ht0, ht1, hn0, hn1 = _bbox_tn(huella, origin, t, n)
    bt0, bt1, bn0, bn1 = _bbox_tn(unary_union(beds), origin, t, n)
    st0, st1, sn0, sn1 = _bbox_tn(unary_union(social), origin, t, n)
    width = min(1.05, max(PASILLO_WIDTH, (ht1 - ht0) * 0.11))
    if (bt0 - ht0) <= (ht1 - bt1):
        c0, c1 = ht0, ht0 + width
    else:
        c0, c1 = ht1 - width, ht1
    n_lo = min(sn1 - 0.05, bn0 - 0.15)
    n_hi = hn1
    if n_hi - n_lo < 2.4:
        return None
    corridor = _as_poly(
        _rect_poly(c0, n_lo, c1 - c0, n_hi - n_lo, origin, t, n).intersection(huella)
    )
    if corridor is None or corridor.area < 1.8:
        return None

    new_packed: list[tuple[RoomSpec, Polygon]] = []
    n_beds = 0
    for spec, poly in packed:
        cut = _as_poly(poly.difference(corridor.buffer(0.012)))
        sid = str(spec.id or "")
        if sid.startswith("dormitorio"):
            min_a = 7.2
        elif sid.startswith("bano") or sid in {"vestidor", "lavanderia"}:
            min_a = 2.4
        else:
            min_a = 0.8
        if cut is None or cut.area < min_a:
            return None
        new_packed.append((spec, cut))
        if str(spec.id or "").startswith("dormitorio"):
            n_beds += 1
    if n_beds < len(beds):
        return None
    new_packed.append(
        (RoomSpec("pasillo", "Pasillo", "servicio", corridor.area), corridor)
    )
    return new_packed


def carve_pasillo_banda(
    packed: list[tuple[RoomSpec, Polygon]],
    huella: Polygon,
    origin: tuple[float, float],
    t: tuple[float, float],
    n: tuple[float, float],
) -> list[tuple[RoomSpec, Polygon]] | None:
    """Franja horizontal delante de los dormitorios cuando el lateral no cabe."""
    if _has_pasillo(packed) or len(packed) < 3:
        return None
    beds = [
        p
        for s, p in packed
        if s.tipo == "habitacion" or str(s.id or "").startswith("dormitorio")
    ]
    if len(beds) < 2:
        return None
    ht0, ht1, hn0, hn1 = _bbox_tn(huella, origin, t, n)
    bt0, bt1, bn0, bn1 = _bbox_tn(unary_union(beds), origin, t, n)
    width = min(1.05, max(0.90, PASILLO_WIDTH))
    n_hi = bn0
    n_lo = n_hi - width
    if n_lo < hn0 + 1.2:
        return None
    corridor = _as_poly(
        _rect_poly(bt0, n_lo, max(bt1 - bt0, 1.2), width, origin, t, n).intersection(huella)
    )
    if corridor is None or corridor.area < 1.6:
        return None
    new_packed: list[tuple[RoomSpec, Polygon]] = []
    for spec, poly in packed:
        cut = _as_poly(poly.difference(corridor.buffer(0.012)))
        sid = str(spec.id or "")
        if cut is None:
            if poly.intersection(corridor).area > 0.6 * poly.area:
                continue
            return None
        if sid.startswith("dormitorio") and cut.area < 7.2:
            return None
        if (sid.startswith("bano") or sid in {"vestidor", "lavanderia"}) and cut.area < 2.4:
            return None
        if cut.area < 0.8:
            return None
        new_packed.append((spec, cut))
    new_packed.append(
        (RoomSpec("pasillo", "Pasillo", "servicio", corridor.area), corridor)
    )
    return new_packed


def ensure_pasillo(
    packed: list[tuple[RoomSpec, Polygon]],
    *,
    huella: Polygon,
    origin: tuple[float, float],
    t: tuple[float, float],
    n: tuple[float, float],
) -> list[tuple[RoomSpec, Polygon]]:
    """Garantiza un recinto de circulación cuando hay varios dormitorios."""
    if _has_pasillo(packed):
        return packed
    n_beds = sum(
        1 for s, _ in packed if str(s.id or "").startswith("dormitorio")
    )
    if n_beds < 2:
        return packed
    carved = carve_pasillo_lateral(packed, huella, origin, t, n)
    if carved is not None:
        return carved
    banded = carve_pasillo_banda(packed, huella, origin, t, n)
    return banded if banded is not None else packed


def _vano(
    vid: str,
    muro: str,
    p_start: tuple[float, float],
    p_end: tuple[float, float],
    tipo: str,
    subtipo: str,
    *,
    giro: str | None = None,
    apertura: tuple[float, float] | None = None,
) -> dict:
    rec: dict = {
        "id": vid,
        "muro": muro,
        "posicion_m": [round(p_start[0], 3), round(p_start[1], 3)],
        "hasta_m": [round(p_end[0], 3), round(p_end[1], 3)],
        "ancho_m": round(math.hypot(p_end[0] - p_start[0], p_end[1] - p_start[1]), 3),
        "tipo": tipo,
        "subtipo": subtipo,
    }
    if giro:
        rec["giro"] = giro
    if apertura:
        rec["sentido_apertura_m"] = [round(apertura[0], 4), round(apertura[1], 4)]
    return rec


def _segment_at(a: tuple[float, float], b: tuple[float, float], width: float) -> tuple[tuple[float, float], tuple[float, float]]:
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    ln = math.hypot(b[0] - a[0], b[1] - a[1]) or 1.0
    half = min(width / 2, ln / 2 - 0.05)
    ux, uy = (b[0] - a[0]) / ln, (b[1] - a[1]) / ln
    return (mx - ux * half, my - uy * half), (mx + ux * half, my + uy * half)


def _boundary_segments(poly: Polygon, min_len: float = 0.7) -> list[tuple[tuple[float, float], tuple[float, float]]]:
    coords = list(poly.exterior.coords)
    segs = []
    for i in range(len(coords) - 1):
        a, b = coords[i], coords[i + 1]
        if math.hypot(b[0] - a[0], b[1] - a[1]) >= min_len:
            segs.append((a, b))
    return segs


def _build_vanos(
    *,
    fr: dict,
    huella: Polygon,
    packed: list[tuple[RoomSpec, Polygon]],
    garage_poly: Polygon | None,
    cubierto: bool,
    vehiculos: int,
) -> list[dict]:
    origin, t, n = fr["origin"], fr["T"], fr["N"]
    a_edge, b_edge = fr["a"], fr["b"]
    vanos: list[dict] = []
    by_id = {s.id: p for s, p in packed}

    def project_s(p: tuple[float, float]) -> float:
        return (p[0] - a_edge[0]) * t[0] + (p[1] - a_edge[1]) * t[1]

    # Portón sobre el cerramiento del frente
    if garage_poly is not None and not garage_poly.is_empty:
        gs = [project_s(p) for p in list(garage_poly.exterior.coords)[:-1]]
        s0, s1 = min(gs), max(gs)
        p0 = (a_edge[0] + t[0] * s0, a_edge[1] + t[1] * s0)
        p1 = (a_edge[0] + t[0] * s1, a_edge[1] + t[1] * s1)
        if math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 2.4:
            mid_s = (s0 + s1) / 2
            half = 1.6 if vehiculos < 2 else 2.7
            p0 = (a_edge[0] + t[0] * (mid_s - half), a_edge[1] + t[1] * (mid_s - half))
            p1 = (a_edge[0] + t[0] * (mid_s + half), a_edge[1] + t[1] * (mid_s + half))
        vanos.append(
            _vano("porton_vehicular", "frente_largo_cerramiento", p0, p1, "puerta", "corredizo", apertura=n)
        )

    social = by_id.get("sala_comedor") or by_id.get("sala") or (packed[0][1] if packed else huella)
    # Arista de la huella más al frente (menor n)
    front_seg = None
    best_n = 1e9
    for p1, p2 in _boundary_segments(huella, 0.9):
        mid = ((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2)
        nn = _tn(mid, origin, t, n)[1]
        if nn < best_n:
            best_n = nn
            front_seg = (p1, p2)
    if front_seg:
        # Preferir tramo que toque sala
        for p1, p2 in _boundary_segments(social, 0.9):
            mid = Point((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2)
            if huella.exterior.distance(mid) < 0.08:
                nn = _tn((mid.x, mid.y), origin, t, n)[1]
                if nn <= best_n + 0.6:
                    front_seg = (p1, p2)
                    best_n = nn
                    break
        d0, d1 = _segment_at(front_seg[0], front_seg[1], 1.0)
        vanos.append(
            _vano(
                "puerta_principal",
                "frente_largo",
                d0,
                d1,
                "puerta",
                "batiente",
                giro="izquierda",
                apertura=(-n[0], -n[1]),
            )
        )
        s_door = project_s(((d0[0] + d1[0]) / 2, (d0[1] + d1[1]) / 2))
        peat0 = (a_edge[0] + t[0] * (s_door - 0.55), a_edge[1] + t[1] * (s_door - 0.55))
        peat1 = (a_edge[0] + t[0] * (s_door + 0.55), a_edge[1] + t[1] * (s_door + 0.55))
        vanos.append(
            _vano(
                "puerta_peatonal_calle",
                "frente_largo_cerramiento",
                peat0,
                peat1,
                "puerta",
                "peatonal",
                giro="izquierda",
                apertura=n,
            )
        )

    # Puertas interiores: privado abre a pasillo; social/húmedo social a sala
    social_ids = {"sala_comedor", "sala", "cocina"}
    circ_ids = {"pasillo", "circulacion", "hall", "vestibulo"}
    used_pairs: set[tuple[str, str]] = set()
    for spec, poly in packed:
        if spec.id in social_ids:
            continue
        best = None
        best_len = 0.7
        prefer = None
        prefer_len = 0.7
        want = circ_ids if (spec.tipo == "habitacion" or spec.id.startswith("dormitorio")) else social_ids | circ_ids
        if spec.id == "bano_social":
            want = social_ids | circ_ids
        for other, op in packed:
            if other.id == spec.id:
                continue
            shared = poly.boundary.intersection(op.boundary)
            ln = float(getattr(shared, "length", 0.0) or 0.0)
            if ln > best_len:
                best_len = ln
                best = (other, op, shared)
            if other.id in want and ln > prefer_len:
                prefer_len = ln
                prefer = (other, op, shared)
        chosen = prefer or best
        if not chosen:
            continue
        other, op, shared = chosen
        key = tuple(sorted((spec.id, other.id)))
        if key in used_pairs:
            continue
        used_pairs.add(key)
        if shared.geom_type == "MultiLineString":
            shared = max(shared.geoms, key=lambda g: g.length)
        if shared.geom_type != "LineString" or shared.length < 0.75:
            continue
        c0 = shared.coords[0]
        c1 = shared.coords[-1]
        width = 0.9 if spec.id.startswith("dormitorio") else 0.85
        p0, p1 = _segment_at(c0, c1, width)
        mid = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
        inward = (poly.centroid.x - mid[0], poly.centroid.y - mid[1])
        vanos.append(
            _vano(
                f"puerta_{spec.id}",
                "interior",
                p0,
                p1,
                "puerta",
                "batiente",
                giro="izquierda",
                apertura=_unit(inward[0], inward[1]),
            )
        )

    if cubierto and "garaje" in by_id and "cocina" in by_id:
        gp, cp = by_id["garaje"], by_id["cocina"]
        shared = gp.boundary.intersection(cp.boundary)
        if getattr(shared, "length", 0) > 0.8:
            if shared.geom_type == "MultiLineString":
                shared = max(shared.geoms, key=lambda g: g.length)
            if shared.geom_type == "LineString":
                p0, p1 = _segment_at(shared.coords[0], shared.coords[-1], 0.9)
                vanos.append(
                    _vano(
                        "puerta_servicio_cocina",
                        "este_garaje",
                        p0,
                        p1,
                        "puerta",
                        "batiente",
                        giro="izquierda",
                        apertura=_unit(cp.centroid.x - gp.centroid.x, cp.centroid.y - gp.centroid.y),
                    )
                )

    # Ventanas en muros exteriores
    for spec, poly in packed:
        if spec.id == "garaje":
            continue
        for p1, p2 in _boundary_segments(poly, 1.1):
            mid = Point((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2)
            if huella.exterior.distance(mid) > 0.06:
                continue
            ln = math.hypot(p2[0] - p1[0], p2[1] - p1[1])
            if spec.wet:
                w = min(0.9, ln - 0.2)
                sub = "ventana_alta"
            elif spec.tipo == "habitacion":
                w = min(1.6, ln - 0.3)
                sub = "ventana"
            else:
                w = min(2.0, ln - 0.3)
                sub = "ventana"
            if w < 0.7:
                continue
            v0, v1 = _segment_at(p1, p2, w)
            muro = "frente_largo" if _tn((mid.x, mid.y), origin, t, n)[1] < best_n + 0.8 else "posterior"
            vanos.append(_vano(f"ventana_{spec.id}", muro, v0, v1, "ventana", sub))
            break
    return vanos


def map_program_from_kickoff(
    bundle: ProjectBundle,
    *,
    program: dict | None,
    huella: dict,
    packing: str = "rooms",
) -> dict:
    fr = street_frame(bundle)
    lote: Polygon = fr["lote"]
    origin, t, n = fr["origin"], fr["T"], fr["N"]
    r = bundle.terreno.retiros
    program = program or {}

    hverts = _xy_of(huella.get("vertices") or [])
    if len(hverts) < 3:
        raise ValueError("Huella inválida: se necesitan ≥ 3 vértices")
    huella_poly = Polygon(hverts)
    if not huella_poly.is_valid:
        huella_poly = huella_poly.buffer(0)
    if huella_poly.area < 8:
        raise ValueError(f"Huella demasiado pequeña ({huella_poly.area:.1f} m²)")
    from core.geometry import ProjectGeometry

    zona = ProjectGeometry(bundle).zona_edificable
    core = zona.buffer(-0.03)
    if core.is_empty:
        core = zona
    clipped = _as_poly(huella_poly.intersection(core))
    if clipped is None:
        raise ValueError("La huella no cabe en la zona edificable (retiros)")
    huella_poly = clipped
    if huella_poly.area < 8:
        raise ValueError(f"Huella demasiado pequeña tras retiros ({huella_poly.area:.1f} m²)")

    ginfo = huella.get("garaje") or {}
    gverts = _xy_of(ginfo.get("vertices") or [])
    garage_poly = Polygon(gverts) if len(gverts) >= 3 else None
    if garage_poly is not None and not garage_poly.is_valid:
        garage_poly = garage_poly.buffer(0)
    cubierto = bool(ginfo.get("cubierto"))
    vehiculos = int(ginfo.get("vehiculos") or program.get("garaje") or 0)
    if str(program.get("garaje")) == "no":
        vehiculos = 0
        garage_poly = None
        cubierto = False

    living = huella_poly
    packed: list[tuple[RoomSpec, Polygon]] = []
    if cubierto and garage_poly is not None:
        g_in = _as_poly(garage_poly.intersection(huella_poly))
        if g_in is not None and g_in.area >= 6:
            packed.append(
                (RoomSpec("garaje", "Garaje cubierto", "servicio", g_in.area, front=True), g_in)
            )
            rest = huella_poly.difference(g_in.buffer(0.02))
            living = _as_poly(rest) or huella_poly

    tipo = str(huella.get("tipo") or "compacta")
    if packing == "shell":
        packed.append(
            (
                RoomSpec(
                    "volumen_silueta",
                    "Volumen (silueta vacía)",
                    "social",
                    living.area,
                    front=True,
                ),
                living,
            )
        )
    else:
        packed.extend(layout_typology(living, origin, t, n, program, tipo))
        packed = ensure_pasillo(
            packed,
            huella=huella_poly,
            origin=origin,
            t=t,
            n=n,
        )
        packed = _absorb_leftover(
            huella_poly if cubierto else living, packed, origin, t, n
        )
        packed = _subtract_overlaps(packed)

    ambientes = []
    for spec, poly in packed:
        if poly.area < 0.8:
            continue
        ambientes.append(
            {
                "id": spec.id,
                "nombre": spec.nombre,
                "tipo": spec.tipo,
                "vertices_m": _ring(poly),
            }
        )
    min_amb = 1 if packing == "shell" else 2
    if len(ambientes) < min_amb:
        raise ValueError("No se pudo partir la huella en ambientes")
    if packing != "shell":
        ids = {str(a["id"]) for a in ambientes}
        need_hab = max(1, int(program.get("habitaciones") or 1))
        need_ban = max(1, int(program.get("banos") or 1))
        beds = [i for i in ids if i.startswith("dormitorio")]
        baths = [i for i in ids if i.startswith("bano")]
        if len(beds) < need_hab or len(baths) < need_ban:
            raise ValueError(
                f"El packing no implantó el programa: {len(beds)}/{need_hab} dorm. "
                f"y {len(baths)}/{need_ban} baños."
            )
        if need_hab >= 2 and "pasillo" not in ids:
            raise ValueError("El packing no implantó pasillo para ≥ 2 dormitorios.")

    areas_exteriores: list[dict] = []
    if garage_poly is not None and not cubierto:
        g_out = _as_poly(garage_poly.intersection(lote))
        if g_out is not None:
            nombre = (
                "Estacionamiento 2 vehículos"
                if vehiculos >= 2
                else "Estacionamiento"
            )
            areas_exteriores.append(
                {
                    "id": "estacionamiento_suv" if vehiculos >= 2 else "estacionamiento_compacto",
                    "nombre": f"{nombre} (cielo abierto)",
                    "tipo": "exterior",
                    "vertices_m": _ring(g_out),
                }
            )
            if vehiculos >= 2 and g_out.area >= 16:
                # Parte en dos plazas a lo largo del frente
                c = g_out.centroid
                line = LineString(
                    [
                        (c.x - t[0] * 40, c.y - t[1] * 40),
                        (c.x + t[0] * 40, c.y + t[1] * 40),
                    ]
                )
                parts = _polygons_from_split(split(g_out, line))
                if len(parts) >= 2:
                    parts.sort(key=lambda g: g.area, reverse=True)
                    areas_exteriores = [
                        {
                            "id": "estacionamiento_suv",
                            "nombre": "Estacionamiento SUV (cielo abierto)",
                            "tipo": "exterior",
                            "vertices_m": _ring(parts[0]),
                        },
                        {
                            "id": "estacionamiento_compacto",
                            "nombre": "Estacionamiento compacto (cielo abierto)",
                            "tipo": "exterior",
                            "vertices_m": _ring(parts[1]),
                        },
                    ]

    # Acceso peatonal: franja desde puerta hasta el lindero
    social_poly = next((p for s, p in packed if s.id in ("sala_comedor", "sala")), packed[0][1])
    door_pt = min(
        list(social_poly.exterior.coords),
        key=lambda p: _tn(p, origin, t, n)[1],
    )
    acceso = Polygon(
        [
            (door_pt[0] - t[0] * 0.7, door_pt[1] - t[1] * 0.7),
            (door_pt[0] + t[0] * 0.7, door_pt[1] + t[1] * 0.7),
            (door_pt[0] + t[0] * 0.7 - n[0] * 2.2, door_pt[1] + t[1] * 0.7 - n[1] * 2.2),
            (door_pt[0] - t[0] * 0.7 - n[0] * 2.2, door_pt[1] - t[1] * 0.7 - n[1] * 2.2),
        ]
    ).intersection(lote.difference(huella_poly.buffer(0.05)))
    acc_p = _as_poly(acceso)
    if acc_p is not None and acc_p.area > 0.8:
        areas_exteriores.append(
            {
                "id": "acceso_peatonal",
                "nombre": "Acceso peatonal",
                "tipo": "exterior",
                "vertices_m": _ring(acc_p),
            }
        )

    if program.get("patioServicio"):
        avail = lote.difference(huella_poly.buffer(0.15))
        if garage_poly is not None:
            avail = avail.difference(garage_poly.buffer(0.1))
        patio = _as_poly(avail)
        if patio is not None and patio.area > 6:
            # Toma una pieza compacta cerca de cocina/lavandería
            patio = patio.intersection(Point(social_poly.centroid).buffer(6.0))
            patio = _as_poly(patio)
            if patio is not None and patio.area > 4:
                areas_exteriores.append(
                    {
                        "id": "patio_servicio",
                        "nombre": "Patio de servicio",
                        "tipo": "exterior",
                        "vertices_m": _ring(patio),
                    }
                )

    vanos = _build_vanos(
        fr=fr,
        huella=huella_poly,
        packed=packed,
        garage_poly=garage_poly,
        cubierto=cubierto,
        vehiculos=vehiculos,
    )

    cisterna_pt = _cisterna_al_frente(
        lote, huella_poly, garage_poly, origin, t, n
    )

    box = huella_poly.minimum_rotated_rectangle
    bx = list(box.exterior.coords)
    e0 = math.hypot(bx[1][0] - bx[0][0], bx[1][1] - bx[0][1])
    e1 = math.hypot(bx[2][0] - bx[1][0], bx[2][1] - bx[1][1])
    ancho = float(huella.get("ancho_m") or max(e0, e1))
    fondo = float(huella.get("fondo_m") or min(e0, e1))
    tipo = str(huella.get("tipo") or "compacta")
    gtxt = "sin garaje"
    if garage_poly is not None:
        gtxt = f"{'cubierto' if cubierto else 'abierto'} {vehiculos or 1} vehículo(s)"
    area_c = sum(p.area for _, p in packed)

    return {
        "nota": (
            f"Implantación kickoff «{tipo}» {ancho:.2f}×{fondo:.2f} m; "
            f"{len(ambientes)} ambientes ({area_c:.1f} m²); garaje {gtxt}."
        ),
        "implantacion": {
            "fachada_principal": "frente_marcado_kickoff",
            "anclaje": "kickoff_huella",
            "fachada_ancho_m": round(ancho, 3),
            "profundidad_edificio_m": round(fondo, 3),
            "retiro_posterior_m": r.norte_posterior_m,
            "retiro_oeste_m": r.oeste_frente_m,
            "retiro_frontal_m": r.sur_frente_m,
            "retiro_este_m": r.este_colindancia_m,
            "acceso_vehicular": "porton_frente_marcado" if garage_poly is not None else "peatonal",
            "estacionamiento": gtxt,
        },
        "huella_vertices_m": _ring(huella_poly),
        "ambientes": ambientes,
        "areas_exteriores": areas_exteriores,
        "cisterna_centro_m": [round(cisterna_pt[0], 3), round(cisterna_pt[1], 3)],
        "vanos": vanos,
        "area_cubierta_m2": round(area_c, 2),
    }


def apply_mapped_to_yaml(mapped: dict, arq_path: Path, program: dict | None = None) -> None:
    with arq_path.open(encoding="utf-8") as f:
        arq = yaml.safe_load(f) or {}
    plano = arq.setdefault("plano", {})
    plano["mostrar_edificacion"] = True
    plano["nota"] = mapped["nota"]
    arq["implantacion"] = mapped["implantacion"]
    arq["edificacion"] = {"huella_vertices_m": mapped["huella_vertices_m"]}
    arq["ambientes"] = mapped["ambientes"]
    arq["areas_exteriores"] = mapped["areas_exteriores"]
    cis = arq.setdefault("cisterna", {"volumen_m3": 3.0, "profundidad_m": 1.8, "centro_m": [0, 0]})
    cis["centro_m"] = mapped["cisterna_centro_m"]
    arq["vanos"] = mapped["vanos"]
    p = program or {}
    if p.get("alturaLibreM"):
        arq["altura_entrepiso_m"] = float(p["alturaLibreM"])
        cub = arq.setdefault("cubierta", {})
        cub["altura_libre_cielo_m"] = float(p["alturaLibreM"])
    if p.get("cubierta"):
        arq.setdefault("cubierta", {})["tipo"] = p["cubierta"]
    if int(p.get("pisos") or 1) > 1:
        arq["proyeccion_segundo_piso"] = True
    n_hab_req = int(p.get("habitaciones") or 0)
    n_ban_req = int(p.get("banos") or 0)
    n_hab_got = sum(1 for a in mapped["ambientes"] if str(a.get("id") or "").startswith("dormitorio"))
    n_ban_got = sum(1 for a in mapped["ambientes"] if str(a.get("id") or "").startswith("bano"))
    area_obj = p.get("areaConstruccionM2")
    arq["kickoff_programa"] = {
        "habitaciones": n_hab_req,
        "banos": n_ban_req,
        "area_objetivo_m2": float(area_obj) if area_obj not in (None, "") else None,
        "implantados_habitaciones": n_hab_got,
        "implantados_banos": n_ban_got,
    }
    with arq_path.open("w", encoding="utf-8") as f:
        yaml.dump(arq, f, allow_unicode=True, sort_keys=False, default_flow_style=None, width=100)


def implant_kickoff_to_draft(packing: str = "rooms") -> dict:
    """Copia config oficial → borrador y escribe el implante del kickoff.

    packing=shell: huella vacía (solo para pruebas).
    packing=rooms: planta base completa del programa (por defecto).
    """
    from core.project_paths import data_dir
    from modules import draft_arquitectura

    mode = packing if packing in ("shell", "rooms") else "rooms"
    meta_path = data_dir() / "programa.json"
    if not meta_path.is_file():
        raise FileNotFoundError("No hay programa.json del kickoff")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    huella = meta.get("huella")
    if not huella or not (huella.get("vertices") or []):
        raise ValueError("Elija una silueta antes de generar el borrador")
    draft_arquitectura.reset_draft()
    cfg = draft_arquitectura._draft_config()
    bundle = ProjectBundle.load(cfg)
    mapped = map_program_from_kickoff(
        bundle, program=meta.get("program") or {}, huella=huella, packing=mode
    )
    apply_mapped_to_yaml(mapped, cfg / "arquitectura.yaml", meta.get("program"))
    draft_arquitectura._write_meta(
        implant="kickoff_shell" if mode == "shell" else "kickoff",
        nAmbientes=len(mapped["ambientes"]),
        area_cubierta_m2=mapped["area_cubierta_m2"],
        lastApplyOk=True,
        accion="kickoff_silueta" if mode == "shell" else "kickoff_implant",
        packing=mode,
    )
    return {
        "ok": True,
        "n_ambientes": len(mapped["ambientes"]),
        "n_vanos": len(mapped["vanos"]),
        "area_cubierta_m2": mapped["area_cubierta_m2"],
        "anclaje": "kickoff_huella",
        "packing": mode,
    }
