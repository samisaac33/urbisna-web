"""DXF arquitectónico A01 + exportación PDF/SVG."""

from __future__ import annotations

import math
from pathlib import Path

import ezdxf
import matplotlib.pyplot as plt
from ezdxf import units
from ezdxf.enums import TextEntityAlignment
from matplotlib.patches import Arc, Polygon as MplPolygon

from shapely.geometry import LineString, Point

from core.geometry import ProjectGeometry

DOC_NAME = "A01_planta_arquitectonica"
LAYERS = {
    "LOTE": 3,
    "RETIRO": 1,
    "EJES": 8,
    "MURO": 5,
    "HATCH": 6,
    "EXTERIOR": 44,
    "PUERTA": 30,
    "VENTANA": 4,
    "MOBILIARIO": 8,
    "COTA": 2,
    "TEXTO": 7,
    "SIMBOLO": 9,
}

_EXTERIOR_FILL = {
    "estacionamiento_suv": "#fff59d",
    "estacionamiento_compacto": "#fff176",
    "estacionamiento_2_vehiculos": "#fff59d",
    "porche": "#d7ccc8",
    "patio_posterior": "#a5d6a7",
    "patio_servicio": "#c5e1a5",
}

_ROOM_SHORT = {
    "dormitorio_master": "Dorm. máster",
    "vestidor": "Vestidor",
    "bano_master": "Baño máster",
    "sala_comedor": "Sala — com.",
    "cocina": "Cocina",
    "bano_social": "Baño social",
    "lavanderia": "Lavandería",
}

_EXTERIOR_SHORT = {
    "estacionamiento_suv": "SUV",
    "estacionamiento_compacto": "Compacto",
    "estacionamiento_2_vehiculos": "2 plazas",
    "porche": "Porche",
    "patio_posterior": "Patio post.",
    "patio_servicio": "Patio serv.",
}


def _setup_doc() -> ezdxf.document.Drawing:
    doc = ezdxf.new("R2010", setup=True)
    doc.units = units.M
    for name, color in LAYERS.items():
        if name not in doc.layers:
            doc.layers.add(name, color=color)
    return doc


def _wall_axis(geom: ProjectGeometry, muro: str) -> tuple[float, float]:
    ids = geom.vertex_ids()
    verts = geom.bundle.terreno.terreno.vertices_m

    def vtx(vid: int) -> tuple[float, float]:
        return verts[ids.index(vid)]

    pairs = {
        "frente_largo": (2, 1),
        "frente_esquinero_1_4": (1, 4),
        "medianera_o_posterior": (4, 3),
        "medianera_lateral": (3, 2),
    }
    if muro in pairs:
        a, b = pairs[muro]
        p1, p2 = vtx(a), vtx(b)
        return _unit(p2[0] - p1[0], p2[1] - p1[1])
    return (1.0, 0.0)


def _unit(ax: float, ay: float) -> tuple[float, float]:
    ln = math.hypot(ax, ay)
    if ln < 1e-12:
        return 1.0, 0.0
    return ax / ln, ay / ln


def _draw_polygon(msp, layer: str, coords: list[tuple[float, float]], close: bool = True) -> None:
    pts = list(coords)
    if close and pts[0] != pts[-1]:
        pts.append(pts[0])
    msp.add_lwpolyline(pts, dxfattribs={"layer": layer, "closed": close})


def _poly_edges(poly) -> list[tuple[float, tuple[float, float], tuple[float, float]]]:
    coords = list(poly.exterior.coords)
    out: list[tuple[float, tuple[float, float], tuple[float, float]]] = []
    for i in range(len(coords) - 1):
        a, b = coords[i], coords[i + 1]
        ln = math.hypot(b[0] - a[0], b[1] - a[1])
        if ln >= 0.4:
            out.append((ln, a, b))
    return out


def _dim_outward_sign(
    a: tuple[float, float], b: tuple[float, float], cx: float, cy: float
) -> float:
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    dx, dy = b[0] - a[0], b[1] - a[1]
    ln = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / ln, dx / ln
    vx, vy = mx - cx, my - cy
    return -1.0 if (nx * vx + ny * vy) > 0 else 1.0


def _draw_dimension_mpl(
    ax,
    a: tuple[float, float],
    b: tuple[float, float],
    *,
    sign: float,
    pad: float,
    label: str | None = None,
    fontsize: float = 4.8,
) -> None:
    dx, dy = b[0] - a[0], b[1] - a[1]
    ln = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / ln * sign, dx / ln * sign
    a2 = (a[0] + nx * pad, a[1] + ny * pad)
    b2 = (b[0] + nx * pad, b[1] + ny * pad)
    col = "#263238"
    ax.plot([a[0], a2[0]], [a[1], a2[1]], color=col, linewidth=0.35, zorder=6)
    ax.plot([b[0], b2[0]], [b[1], b2[1]], color=col, linewidth=0.35, zorder=6)
    ax.plot([a2[0], b2[0]], [a2[1], b2[1]], color=col, linewidth=0.55, zorder=6)
    txt = label if label is not None else f"{ln:.2f}"
    mx, my = (a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2
    ax.text(
        mx,
        my,
        txt,
        fontsize=fontsize,
        ha="center",
        va="center",
        color=col,
        zorder=7,
        bbox=dict(boxstyle="round,pad=0.12", facecolor="white", edgecolor="#cfd8dc", linewidth=0.3),
    )


def _draw_dimension_dxf(
    msp,
    a: tuple[float, float],
    b: tuple[float, float],
    *,
    sign: float,
    pad: float,
    label: str | None = None,
) -> None:
    dx, dy = b[0] - a[0], b[1] - a[1]
    ln = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / ln * sign, dx / ln * sign
    a2 = (a[0] + nx * pad, a[1] + ny * pad)
    b2 = (b[0] + nx * pad, b[1] + ny * pad)
    msp.add_line((a[0], a[1]), a2, dxfattribs={"layer": "COTA"})
    msp.add_line((b[0], b[1]), b2, dxfattribs={"layer": "COTA"})
    msp.add_line(a2, b2, dxfattribs={"layer": "COTA"})
    txt = label if label is not None else f"{ln:.2f}"
    msp.add_text(txt, dxfattribs={"layer": "COTA", "height": 0.1}).set_placement(
        ((a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2),
        align=TextEntityAlignment.MIDDLE_CENTER,
    )


def _room_dimension_edges(poly, max_edges: int = 2) -> list[tuple[float, tuple[float, float], tuple[float, float]]]:
    edges = _poly_edges(poly)
    if not edges:
        return []
    uniq: list[tuple[float, tuple[float, float], tuple[float, float]]] = []
    seen: set[float] = set()
    for ln, a, b in sorted(edges, reverse=True, key=lambda e: e[0]):
        key = round(ln, 2)
        if key in seen:
            continue
        seen.add(key)
        uniq.append((ln, a, b))
        if len(uniq) >= max_edges:
            break
    return uniq


def _draw_room_dims_mpl(ax, geom: ProjectGeometry) -> None:
    for amb, poly in geom.ambientes_cubiertos:
        cx, cy = poly.centroid.x, poly.centroid.y
        for ln, a, b in _room_dimension_edges(poly):
            sign = _dim_outward_sign(a, b, cx, cy)
            _draw_dimension_mpl(ax, a, b, sign=sign, pad=0.32, label=f"{ln:.2f}", fontsize=4.4)


def _draw_room_dims_dxf(msp, geom: ProjectGeometry) -> None:
    for _, poly in geom.ambientes_cubiertos:
        cx, cy = poly.centroid.x, poly.centroid.y
        for ln, a, b in _room_dimension_edges(poly):
            sign = _dim_outward_sign(a, b, cx, cy)
            _draw_dimension_dxf(msp, a, b, sign=sign, pad=0.3, label=f"{ln:.2f}")


def _draw_door_mpl(ax, geom: ProjectGeometry, vano) -> None:
    (x1, y1), (x2, y2) = _vano_segment(geom, vano)
    w = vano.ancho_m
    ax.plot([x1, x2], [y1, y2], color="#4e342e", linewidth=1.6, zorder=8)
    hinge = (x1, y1) if vano.giro == "izquierda" else (x2, y2)
    ang = math.degrees(math.atan2(y2 - y1, x2 - x1))
    t1 = ang if vano.giro == "izquierda" else ang - 90
    ax.add_patch(
        Arc(
            hinge,
            w * 2,
            w * 2,
            angle=0,
            theta1=t1,
            theta2=t1 + 90,
            edgecolor="#6d4c41",
            linewidth=0.75,
            fill=False,
            zorder=8,
        )
    )


def _draw_terreno(msp, geom: ProjectGeometry, *, plano_arquitectonico: bool = False) -> None:
    lote_coords = list(geom.lote.exterior.coords)
    _draw_polygon(msp, "LOTE", lote_coords)
    try:
        hatch = msp.add_hatch(dxfattribs={"layer": "HATCH", "color": 92})
        hatch.set_solid_fill(color=92)
        hatch.paths.add_polyline_path(lote_coords, is_closed=True)
    except Exception:
        pass

    zona = geom.zona_edificable
    if not zona.is_empty:
        zc = list(zona.exterior.coords)
        msp.add_lwpolyline(zc, dxfattribs={"layer": "RETIRO", "linetype": "DASHED"})

    verts = geom.bundle.terreno.terreno.vertices_m
    ids = geom.vertex_ids()
    chaflan_ids = {c.vertice_id for c in geom.bundle.terreno.terreno.chaflanes}
    for (x, y), vid in zip(verts, ids):
        if vid in chaflan_ids:
            msp.add_text(
                f"{vid} (R={next(c.radio_m for c in geom.bundle.terreno.terreno.chaflanes if c.vertice_id==vid):.1f}m)",
                dxfattribs={"layer": "TEXTO", "height": 0.12},
            ).set_placement((x, y - 0.6), align=TextEntityAlignment.TOP_CENTER)
            continue
        msp.add_circle((x, y), 0.15, dxfattribs={"layer": "SIMBOLO"})
        msp.add_text(
            str(vid),
            dxfattribs={"layer": "TEXTO", "height": 0.35},
        ).set_placement((x, y), align=TextEntityAlignment.MIDDLE_CENTER)

    for ar in geom.bundle.terreno.terreno.aristas:
        i = ids.index(ar.desde_id)
        j = ids.index(ar.hasta_id)
        p1 = verts[i]
        p2 = verts[j]
        mx, my = (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2
        dx, dy = p2[0] - p1[0], p2[1] - p1[1]
        ln = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / ln, dx / ln
        off = 0.55
        cx, cy = mx + nx * off, my + ny * off
        if not plano_arquitectonico:
            msp.add_text(
                f"{ar.longitud_m:.2f}",
                dxfattribs={"layer": "COTA", "height": 0.22},
            ).set_placement((cx, cy), align=TextEntityAlignment.MIDDLE_CENTER)
            lx, ly = mx - nx * 1.2, my - ny * 1.2
            msp.add_text(
                ar.lindero[:42],
                dxfattribs={"layer": "TEXTO", "height": 0.1},
            ).set_placement((lx, ly))
        else:
            msp.add_text(
                f"{ar.desde_id}-{ar.hasta_id}: {ar.longitud_m:.2f}m",
                dxfattribs={"layer": "COTA", "height": 0.09},
            ).set_placement((cx + nx * 1.8, cy + ny * 1.8), align=TextEntityAlignment.MIDDLE_CENTER)


def _wall_double_hatch(msp, geom: ProjectGeometry) -> None:
    arq = geom.bundle.arquitectura
    huella = geom.huella
    msp.add_lwpolyline(
        list(huella.exterior.coords),
        dxfattribs={"layer": "MURO", "closed": True},
    )
    inner = huella.buffer(-arq.espesor_muro_m)
    if not inner.is_empty:
        _draw_polygon(msp, "MURO", list(inner.exterior.coords))


def _vano_segment(
    geom: ProjectGeometry, vano
) -> tuple[tuple[float, float], tuple[float, float]]:
    x, y = vano.posicion_m
    dx, dy = _wall_axis(geom, vano.muro)
    w = vano.ancho_m
    return (x, y), (x + dx * w, y + dy * w)


def _draw_doors_windows(msp, geom: ProjectGeometry) -> None:
    for vano in geom.bundle.arquitectura.vanos:
        (x, y), (x2, y2) = _vano_segment(geom, vano)
        w = vano.ancho_m
        if vano.tipo == "puerta":
            msp.add_line((x, y), (x2, y2), dxfattribs={"layer": "PUERTA"})
            dx, dy = x2 - x, y2 - y
            hinge = (x, y) if vano.giro == "izquierda" else (x2, y2)
            ang = math.degrees(math.atan2(dy, dx))
            msp.add_arc(
                center=hinge,
                radius=w,
                start_angle=ang,
                end_angle=ang + 90,
                dxfattribs={"layer": "PUERTA"},
            )
            if vano.id == "porton_vehicular":
                mx, my = (x + x2) / 2, (y + y2) / 2
                msp.add_text(
                    "PORTÓN 5.2m",
                    dxfattribs={"layer": "TEXTO", "height": 0.12},
                ).set_placement((mx, my - 0.35), align=TextEntityAlignment.TOP_CENTER)
        else:
            mx, my = (x + x2) / 2, (y + y2) / 2
            dx, dy = _unit(x2 - x, y2 - y)
            nx, ny = -dy * (w / 2), dx * (w / 2)
            msp.add_line(
                (mx - nx, my - ny),
                (mx + nx, my + ny),
                dxfattribs={"layer": "VENTANA"},
            )


def _draw_exterior_areas(msp, geom: ProjectGeometry) -> None:
    for amb, poly in geom.areas_exteriores:
        layer = "EXTERIOR"
        _draw_polygon(msp, layer, list(poly.exterior.coords))
        if amb.id.startswith("estacionamiento"):
            try:
                hatch = msp.add_hatch(dxfattribs={"layer": "HATCH", "color": 44})
                hatch.set_pattern_fill("ANSI31", scale=0.04, color=44)
                hatch.paths.add_polyline_path(
                    list(poly.exterior.coords), is_closed=True
                )
            except Exception:
                pass
        rp = poly.representative_point()
        short = _EXTERIOR_SHORT.get(amb.id, amb.nombre)
        msp.add_text(
            short,
            dxfattribs={"layer": "TEXTO", "height": 0.1},
        ).set_placement(rp.coords[0], align=TextEntityAlignment.MIDDLE_CENTER)


def _north_arrow(msp, geom: ProjectGeometry) -> None:
    bounds = geom.lote.bounds
    x = bounds[2] + 1.0
    y = bounds[1] + 1.0
    msp.add_line((x, y), (x, y + 1.2), dxfattribs={"layer": "SIMBOLO"})
    msp.add_line((x - 0.15, y + 1.0), (x, y + 1.2), dxfattribs={"layer": "SIMBOLO"})
    msp.add_line((x + 0.15, y + 1.0), (x, y + 1.2), dxfattribs={"layer": "SIMBOLO"})
    msp.add_text("N", dxfattribs={"layer": "SIMBOLO", "height": 0.22}).set_placement(
        (x, y + 1.25), align=TextEntityAlignment.BOTTOM_CENTER
    )


def _title_block(msp, geom: ProjectGeometry) -> None:
    meta = geom.bundle.terreno.proyecto
    escala = geom.bundle.arquitectura.plano.escala
    bounds = geom.lote.bounds
    x0, y0 = bounds[2] - 1.0, bounds[3] - 6.5
    msp.add_lwpolyline(
        [(x0, y0), (x0 + 8, y0), (x0 + 8, y0 + 2.8), (x0, y0 + 2.8)],
        dxfattribs={"layer": "TEXTO", "closed": True},
    )
    area = geom.lote.area
    cos_txt = f"{geom.cos:.3f}" if geom.mostrar_edificacion else "— (obra pendiente)"
    doc_tipo = (
        "PLANTA ARQUITECTÓNICA — ESC."
        if geom.mostrar_edificacion
        else "PLANTA DE UBICACIÓN EN LOTE — ESC."
    )
    lines = [
        "GAD MUNICIPAL DE PORTOVIEJO",
        meta.nombre.upper(),
        f"{doc_tipo} {escala}",
        f"ÁREA LOTE: {area:.2f} m² | PERÍMETRO: {geom.lote.length:.2f} m",
        f"COS: {cos_txt}",
        "Vértices 1–4 georreferenciados (GPS)",
    ]
    for i, line in enumerate(lines):
        msp.add_text(line, dxfattribs={"layer": "TEXTO", "height": 0.11}).set_placement(
            (x0 + 0.15, y0 + 2.5 - i * 0.38)
        )


def _area_table(msp, geom: ProjectGeometry) -> None:
    bounds = geom.lote.bounds
    x0, y0 = bounds[2] - 7.8, bounds[1] - 0.2
    msp.add_text(
        "CUADRO DE ÁREAS (m²)",
        dxfattribs={"layer": "TEXTO", "height": 0.12},
    ).set_placement((x0, y0 + 2.9))
    rows = [r for r in geom.cuadro_areas if r.tipo in ("habitacion", "social", "servicio", "exterior", "resumen")]
    for i, row in enumerate(rows[:14]):
        short = _ROOM_SHORT.get(row.id, row.nombre)
        if row.id.startswith("estacionamiento"):
            short = _EXTERIOR_SHORT.get(row.id, row.nombre)
        line = f"{short}: {row.area_m2:.2f}"
        msp.add_text(line, dxfattribs={"layer": "TEXTO", "height": 0.09}).set_placement(
            (x0, y0 + 2.55 - i * 0.18)
        )


def build_dxf(geom: ProjectGeometry, path: Path) -> None:
    doc = _setup_doc()
    msp = doc.modelspace()
    arch = geom.mostrar_edificacion
    _draw_terreno(msp, geom, plano_arquitectonico=arch)
    if arch:
        _draw_exterior_areas(msp, geom)
        for amb, poly in geom.ambientes_cubiertos:
            _draw_polygon(msp, "EJES", list(poly.exterior.coords))
            rp = poly.representative_point()
            msp.add_text(
                _ROOM_SHORT.get(amb.id, amb.nombre),
                dxfattribs={"layer": "TEXTO", "height": 0.11},
            ).set_placement(rp.coords[0], align=TextEntityAlignment.MIDDLE_CENTER)
        _draw_room_dims_dxf(msp, geom)
        if not geom.huella.is_empty:
            edges = _room_dimension_edges(geom.huella, max_edges=2)
            cx, cy = geom.huella.centroid.x, geom.huella.centroid.y
            for ln, a, b in edges:
                sign = _dim_outward_sign(a, b, cx, cy)
                _draw_dimension_dxf(
                    msp, a, b, sign=sign, pad=0.55, label=f"{ln:.2f} (huella)"
                )
        _wall_double_hatch(msp, geom)
        _draw_doors_windows(msp, geom)
    _north_arrow(msp, geom)
    _title_block(msp, geom)
    _area_table(msp, geom)
    doc.saveas(path)


def _render_matplotlib(geom: ProjectGeometry, out_base: Path) -> None:
    fig, ax = plt.subplots(figsize=(16, 12), dpi=150)
    ax.set_aspect("equal")

    ax.add_patch(
        MplPolygon(
            list(geom.lote.exterior.coords),
            fill=True,
            facecolor="#c8e6c9",
            edgecolor="#1b5e20",
            linewidth=2,
            alpha=0.85,
        )
    )
    if not geom.zona_edificable.is_empty:
        ax.add_patch(
            MplPolygon(
                list(geom.zona_edificable.exterior.coords),
                fill=False,
                edgecolor="#1565c0",
                linewidth=1.2,
                linestyle="--",
            )
        )

    lote_xy = list(geom.lote.exterior.coords)
    verts = geom.bundle.terreno.terreno.vertices_m
    chaflan_ids = {c.vertice_id for c in geom.bundle.terreno.terreno.chaflanes}
    for (x, y), vid in zip(verts, geom.vertex_ids()):
        px, py = x, y
        if vid in chaflan_ids:
            corner = Point(x, y)
            d_min = float("inf")
            for a in range(len(lote_xy) - 1):
                mid = Point(
                    (lote_xy[a][0] + lote_xy[a + 1][0]) / 2,
                    (lote_xy[a][1] + lote_xy[a + 1][1]) / 2,
                )
                if not corner.buffer(3.5).contains(mid):
                    continue
                d = corner.distance(mid)
                if d < d_min and d > 0.05:
                    d_min = d
                    px, py = mid.x, mid.y
        ax.plot(px, py, "o", color="#c62828", markersize=8)
        label = f" {vid}" if vid not in chaflan_ids else f" {vid} (R=2m)"
        ax.text(px, py, label, fontsize=11, fontweight="bold", color="#b71c1c")

    arch = geom.mostrar_edificacion
    for ar in geom.bundle.terreno.terreno.aristas:
        ids = geom.vertex_ids()
        i, j = ids.index(ar.desde_id), ids.index(ar.hasta_id)
        p1, p2 = verts[i], verts[j]
        mx, my = (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2
        dx, dy = p2[0] - p1[0], p2[1] - p1[1]
        ln = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / ln, dx / ln
        chaflan_at = {c.vertice_id for c in geom.bundle.terreno.terreno.chaflanes}
        if ar.desde_id in chaflan_at or ar.hasta_id in chaflan_at:
            seg = LineString([p1, p2])
            best = None
            best_d = float("inf")
            for a in range(len(lote_xy) - 1):
                mid = Point((lote_xy[a][0] + lote_xy[a + 1][0]) / 2, (lote_xy[a][1] + lote_xy[a + 1][1]) / 2)
                d = seg.distance(mid)
                if d < best_d:
                    best_d = d
                    best = (mid.x, mid.y)
            if best and best_d < 2.5:
                mx, my = best
        off = 2.4 if arch else 0.55
        ax.text(
            mx + nx * off,
            my + ny * off,
            f"{ar.desde_id}–{ar.hasta_id}: {ar.longitud_m:.2f} m",
            fontsize=6 if arch else 9,
            ha="center",
            color="#1a237e",
            bbox=dict(boxstyle="round,pad=0.15", facecolor="white", edgecolor="none", alpha=0.75)
            if arch
            else None,
        )
        if not arch:
            ax.text(mx, my - 0.9, ar.lindero, fontsize=6.5, ha="center", color="#37474f", wrap=True)

    if arch:
        for amb, poly in geom.areas_exteriores:
            fc = _EXTERIOR_FILL.get(amb.id, "#eceff1")
            hatch = "///" if amb.id.startswith("estacionamiento") else None
            ax.add_patch(
                MplPolygon(
                    list(poly.exterior.coords),
                    fill=True,
                    facecolor=fc,
                    edgecolor="#ef6c00" if amb.id.startswith("estacionamiento") else "#5d4037",
                    linewidth=1.0,
                    alpha=0.72,
                    hatch=hatch,
                    zorder=3,
                )
            )
            rp = poly.representative_point()
            ax.text(
                rp.x,
                rp.y,
                _EXTERIOR_SHORT.get(amb.id, amb.nombre),
                fontsize=5.5,
                ha="center",
                va="center",
                color="#e65100",
                fontweight="bold",
                zorder=4,
            )
        if not geom.huella.is_empty:
            ax.add_patch(
                MplPolygon(
                    list(geom.huella.exterior.coords),
                    fill=False,
                    edgecolor="#263238",
                    linewidth=1.6,
                    zorder=5,
                )
            )
        for amb, poly in geom.ambientes_cubiertos:
            ax.add_patch(
                MplPolygon(
                    list(poly.exterior.coords),
                    fill=True,
                    facecolor="#e3f2fd",
                    edgecolor="#455a64",
                    linewidth=0.9,
                    alpha=0.92,
                    zorder=5,
                )
            )
            rp = poly.representative_point()
            ax.text(
                rp.x,
                rp.y,
                _ROOM_SHORT.get(amb.id, amb.nombre),
                fontsize=5.2,
                ha="center",
                va="center",
                color="#102027",
                zorder=6,
                bbox=dict(boxstyle="round,pad=0.2", facecolor="white", edgecolor="none", alpha=0.7),
            )
        _draw_room_dims_mpl(ax, geom)
        if not geom.huella.is_empty:
            cx, cy = geom.huella.centroid.x, geom.huella.centroid.y
            for ln, a, b in _room_dimension_edges(geom.huella, max_edges=2):
                sign = _dim_outward_sign(a, b, cx, cy)
                _draw_dimension_mpl(ax, a, b, sign=sign, pad=0.62, label=f"{ln:.2f}", fontsize=5.2)
        for vano in geom.bundle.arquitectura.vanos:
            if vano.tipo == "puerta":
                _draw_door_mpl(ax, geom, vano)
            else:
                (x1, y1), (x2, y2) = _vano_segment(geom, vano)
                mx, my = (x1 + x2) / 2, (y1 + y2) / 2
                dx, dy = _unit(x2 - x1, y2 - y1)
                nx, ny = -dy * (vano.ancho_m / 2), dx * (vano.ancho_m / 2)
                ax.plot(
                    [mx - nx, mx + nx],
                    [my - ny, my + ny],
                    color="#1565c0",
                    linewidth=1.8,
                    zorder=8,
                )
        impl = geom.bundle.arquitectura.implantacion
        legend = (
            f"Implantación: {impl.anclaje or '—'} | "
            f"Huella {impl.fachada_ancho_m:.1f}×{impl.profundidad_edificio_m:.1f} m | "
            f"{impl.estacionamiento or ''}"
        )
        b = geom.lote.bounds
        ax.text(
            b[0] - 1.2,
            b[1] - 1.0,
            legend,
            fontsize=5.5,
            ha="left",
            va="top",
            color="#37474f",
            bbox=dict(boxstyle="round,pad=0.25", facecolor="#fafafa", edgecolor="#b0bec5"),
        )
        rows = [r for r in geom.cuadro_areas if r.tipo in ("habitacion", "social", "servicio", "exterior", "resumen")]
        y_tab = b[3] - 0.5
        ax.text(b[2] - 0.5, y_tab, "Cuadro de áreas (m²)", fontsize=6, ha="right", color="#263238")
        for i, row in enumerate(rows[:10]):
            short = _ROOM_SHORT.get(row.id, row.nombre)
            if row.id.startswith("estacionamiento"):
                short = _EXTERIOR_SHORT.get(row.id, row.nombre)
            ax.text(
                b[2] - 0.5,
                y_tab - 0.45 - i * 0.38,
                f"{short}: {row.area_m2:.2f}",
                fontsize=5,
                ha="right",
                color="#455a64",
            )

    b = geom.lote.bounds
    pad = 2.5
    ax.set_xlim(b[0] - pad, b[2] + pad + 3)
    ax.set_ylim(b[1] - pad - 5, b[3] + pad)
    ax.annotate(
        "",
        xy=(b[2] + 0.5, b[3] - 1),
        xytext=(b[2] + 0.5, b[3] - 2.5),
        arrowprops=dict(arrowstyle="-|>", color="black"),
    )
    ax.text(b[2] + 0.5, b[3] - 0.5, "N", ha="center", fontsize=10)

    ax.axis("off")
    titulo = "Ubicación en lote — terreno y linderos"
    if geom.mostrar_edificacion:
        titulo = f"Planta arquitectónica — {geom.bundle.terreno.proyecto.nombre}"
    escala = geom.bundle.arquitectura.plano.escala
    ax.set_title(f"{titulo}  ·  Escala {escala}", fontsize=11)
    fig.tight_layout()
    fig.savefig(out_base.with_suffix(".pdf"), bbox_inches="tight")
    fig.savefig(out_base.with_suffix(".svg"), bbox_inches="tight")
    plt.close(fig)


def generate(geom: ProjectGeometry, out_dir: Path) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    dxf_path = out_dir / f"{DOC_NAME}.dxf"
    build_dxf(geom, dxf_path)
    base = out_dir / DOC_NAME
    _render_matplotlib(geom, base)
    return {
        "dxf": str(dxf_path),
        "pdf": str(base.with_suffix(".pdf")),
        "svg": str(base.with_suffix(".svg")),
    }