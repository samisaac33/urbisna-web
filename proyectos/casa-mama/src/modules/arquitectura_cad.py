"""DXF arquitectónico A01 (1:1 m) + lámina profesional PDF/SVG (A2, escala al lote)."""

from __future__ import annotations

import math
from pathlib import Path

import ezdxf
import matplotlib.pyplot as plt
from ezdxf import units
from ezdxf.enums import TextEntityAlignment
from matplotlib.patches import Arc, Circle, Polygon as MplPolygon, Rectangle
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from core.geometry import ProjectGeometry
from core.implantacion import house_local_frame

DOC_NAME = "A01_planta_arquitectonica"

# Lámina A2 apaisada (mm). La escala 1:N se elige para que el lote quepa.
A2_W_MM = 594.0
A2_H_MM = 420.0
DRAW_W_MM = 470.0
DRAW_H_MM = 396.0
SHEET_SCALES = (50, 75, 100, 125, 150, 200, 250, 300, 400, 500)


def sheet_scale_for_lote(lote: Polygon, margin_m: float = 1.8) -> int:
    """Menor 1:N de la serie que deja el bbox del lote (+margen) dentro del viewport A2."""
    minx, miny, maxx, maxy = lote.bounds
    need_x = max(maxx - minx, 1.0) + 2.0 * margin_m
    need_y = max(maxy - miny, 1.0) + 2.0 * margin_m
    for den in SHEET_SCALES:
        mm_per_m = 1000.0 / den
        if need_x <= DRAW_W_MM / mm_per_m and need_y <= DRAW_H_MM / mm_per_m:
            return int(den)
    return int(SHEET_SCALES[-1])


def _mm_per_m(scale_den: int) -> float:
    return 1000.0 / float(scale_den)

LAYERS = {
    "LOTE": 3,
    "RETIRO": 1,
    "EJES": 8,
    "MURO": 7,
    "HATCH": 9,
    "EXTERIOR": 44,
    "PUERTA": 30,
    "VENTANA": 4,
    "MOBILIARIO": 8,
    "COTA": 2,
    "TEXTO": 7,
    "SIMBOLO": 9,
}

_ROOM_FILL = {
    "dormitorio_master": "#f8fafc",
    "dormitorio_2": "#f8fafc",
    "dormitorio_3": "#f8fafc",
    "sala_comedor": "#ffffff",
    "sala": "#ffffff",
    "comedor": "#ffffff",
    "cocina": "#fefce8",
    "bano_master": "#eff6ff",
    "bano_social": "#eff6ff",
    "vestidor": "#faf5ff",
    "estudio": "#faf5ff",
    "lavanderia": "#e0f2fe",
    "garaje": "#fef9c3",
}

_EXTERIOR_FILL = {
    "estacionamiento_suv": "#fef9c3",
    "estacionamiento_compacto": "#fef08a",
    "lavanderia": "#e0f2fe",
    "acceso_peatonal": "#e2e8f0",
    "porche": "#e7e5e4",
    "patio_posterior": "#dcfce7",
    "patio_servicio": "#dcfce7",
}

_ROOM_LABEL = {
    "dormitorio_master": "DORMITORIO MÁSTER",
    "dormitorio_2": "DORMITORIO 2",
    "dormitorio_3": "DORMITORIO 3",
    "vestidor": "VESTIDOR",
    "bano_master": "BAÑO MÁSTER",
    "sala_comedor": "SALA — COMEDOR",
    "sala": "SALA",
    "comedor": "COMEDOR",
    "cocina": "COCINA",
    "bano_social": "BAÑO SOCIAL",
    "estudio": "ESTUDIO",
    "lavanderia": "LAVANDERÍA",
    "garaje": "GARAJE",
}


def _p4_layout(geom: ProjectGeometry) -> bool:
    imp = geom.bundle.arquitectura.implantacion
    return bool(imp and imp.anclaje == "esquina_p4_retiros_direccionales")

_EXT_LABEL = {
    "estacionamiento_suv": "GARAJE SUV\n2.80 × 5.20 m",
    "estacionamiento_compacto": "COMPACTO\n2.50 × 4.80 m",
    "lavanderia": "LAVANDERÍA\n1.30 × 3.40 m",
    "acceso_peatonal": "ACCESO\nPEATONAL",
}


def _unit(ax: float, ay: float) -> tuple[float, float]:
    ln = math.hypot(ax, ay)
    if ln < 1e-12:
        return 1.0, 0.0
    return ax / ln, ay / ln


def _setup_doc() -> ezdxf.document.Drawing:
    doc = ezdxf.new("R2010", setup=True)
    doc.units = units.M
    for name, color in LAYERS.items():
        if name not in doc.layers:
            doc.layers.add(name, color=color)
    return doc


def _draw_polygon_dxf(
    msp, layer: str, coords: list[tuple[float, float]], close: bool = True
) -> None:
    pts = list(coords)
    if close and pts[0] != pts[-1]:
        pts.append(pts[0])
    msp.add_lwpolyline(pts, close=close, dxfattribs={"layer": layer})


def _iter_polygons(geom_obj) -> list[Polygon]:
    if geom_obj.is_empty:
        return []
    if geom_obj.geom_type == "Polygon":
        return [geom_obj]
    if hasattr(geom_obj, "geoms"):
        out: list[Polygon] = []
        for g in geom_obj.geoms:
            out.extend(_iter_polygons(g))
        return out
    return []


def _vano_endpoints(geom: ProjectGeometry, vano) -> tuple[tuple[float, float], tuple[float, float]]:
    p1 = vano.posicion_m
    if vano.hasta_m is not None:
        return p1, vano.hasta_m
    ids = geom.vertex_ids()
    verts = geom.bundle.terreno.terreno.vertices_m
    pairs = {
        "frente_largo": (2, 1),
        "frente_esquinero_1_4": (1, 4),
        "medianera_o_posterior": (4, 3),
        "medianera_lateral": (3, 2),
    }
    if vano.muro in pairs:
        a, b = pairs[vano.muro]
        pa, pb = verts[ids.index(a)], verts[ids.index(b)]
        dx, dy = _unit(pb[0] - pa[0], pb[1] - pa[1])
    else:
        dx, dy = 1.0, 0.0
    return p1, (p1[0] + dx * vano.ancho_m, p1[1] + dy * vano.ancho_m)


def _door_geometry(
    geom: ProjectGeometry, vano
) -> tuple[tuple[float, float], tuple[float, float], tuple[float, float], float, float]:
    """Devuelve (hinge, p_latch, p_open, theta1_deg, theta2_deg) con arco exacto 90°."""
    p1, p2 = _vano_endpoints(geom, vano)
    w = math.hypot(p2[0] - p1[0], p2[1] - p1[1])
    if vano.giro == "derecha":
        hinge, latch = p2, p1
    else:
        hinge, latch = p1, p2

    vx, vy = _unit(latch[0] - hinge[0], latch[1] - hinge[1])
    if vano.sentido_apertura_m is not None:
        ox, oy = _unit(vano.sentido_apertura_m[0], vano.sentido_apertura_m[1])
    else:
        ox, oy = -vy, vx

    # Ortogonalizar ox, oy respecto a la hoja cerrada
    cross = vx * oy - vy * ox
    if cross >= 0:
        px, py = -vy, vx
    else:
        px, py = vy, -vx

    p_open = (hinge[0] + px * w, hinge[1] + py * w)
    a_latch = math.degrees(math.atan2(latch[1] - hinge[1], latch[0] - hinge[0]))
    a_open = math.degrees(math.atan2(p_open[1] - hinge[1], p_open[0] - hinge[0]))

    diff = (a_open - a_latch) % 360.0
    if diff <= 180.0:
        t1, t2 = a_latch, a_latch + diff
    else:
        t1, t2 = a_open, a_open + (360.0 - diff)
    return hinge, latch, p_open, t1, t2


def _build_wall_solids(geom: ProjectGeometry, fr: dict) -> tuple[list[Polygon], list[Polygon]]:
    """Muros de huella + tabiques según aristas compartidas de ambientes (no ejes fijos)."""
    t_ext = geom.bundle.arquitectura.espesor_muro_m
    t_int = 0.12
    huella = geom.huella
    perim_wall = huella.difference(huella.buffer(-t_ext, join_style=2))

    parts: list = []
    rooms = list(geom.ambientes_cubiertos)
    for i, (ai, pi) in enumerate(rooms):
        for aj, pj in rooms[i + 1 :]:
            if pi.distance(pj) > 0.08:
                continue
            shared = pi.boundary.intersection(pj.boundary)
            if shared.is_empty or getattr(shared, "length", 0) < 0.25:
                overlap = pi.buffer(0.04).intersection(pj.buffer(0.04))
                if overlap.is_empty:
                    continue
                shared = overlap.minimum_rotated_rectangle.boundary
            thick = 0.15 if ai.id.startswith("bano") and aj.id.startswith("bano") else t_int
            parts.append(shared.buffer(thick / 2.0, cap_style=2))
    house_walls = unary_union([perim_wall, *parts]).intersection(huella) if parts else perim_wall.intersection(huella)

    # Recortar vanos de casa
    house_cutouts = []
    fence_cutouts = []
    for vano in geom.bundle.arquitectura.vanos:
        p1, p2 = _vano_endpoints(geom, vano)
        cut = LineString([p1, p2]).buffer(0.22, cap_style=2)
        if vano.muro == "frente_largo_cerramiento":
            fence_cutouts.append(cut)
        else:
            house_cutouts.append(cut)

    if house_cutouts:
        house_walls = house_walls.difference(unary_union(house_cutouts))

    # Cerramiento perimetral del lote (0.15 m hacia adentro)
    fence = geom.lote.difference(geom.lote.buffer(-0.15, join_style=2))
    if fence_cutouts:
        fence = fence.difference(unary_union(fence_cutouts))

    return _iter_polygons(house_walls), _iter_polygons(fence)


def _local_rect(mp, x1: float, y1: float, x2: float, y2: float) -> list[tuple[float, float]]:
    return [mp(x1, y1), mp(x2, y1), mp(x2, y2), mp(x1, y2)]


def _car_shapes(
    pk, s_center: float, d_center: float, width: float, length: float
) -> tuple[list[tuple[float, float]], list[tuple[tuple[float, float], tuple[float, float]]]]:
    """Contorno y líneas interiores (parabrisas/techo) de vehículo a escala."""
    hw = width / 2.0
    hl = length / 2.0
    cham = 0.25
    body = [
        pk(s_center - hw + cham, d_center - hl),
        pk(s_center + hw - cham, d_center - hl),
        pk(s_center + hw, d_center - hl + cham),
        pk(s_center + hw, d_center + hl - cham),
        pk(s_center + hw - cham, d_center + hl),
        pk(s_center - hw + cham, d_center + hl),
        pk(s_center - hw, d_center + hl - cham),
        pk(s_center - hw, d_center - hl + cham),
    ]
    # Parabrisas delantero (hacia el fondo/interior o calle) y cabina
    inset = 0.16
    w_front = d_center - hl + length * 0.26
    w_back = d_center + hl - length * 0.20
    cab_f = d_center - hl + length * 0.36
    cab_b = d_center + hl - length * 0.30
    lines = [
        (pk(s_center - hw + inset, w_front), pk(s_center + hw - inset, w_front)),
        (pk(s_center - hw + inset, w_back), pk(s_center + hw - inset, w_back)),
        (pk(s_center - hw + inset * 1.4, cab_f), pk(s_center + hw - inset * 1.4, cab_f)),
        (pk(s_center - hw + inset * 1.4, cab_b), pk(s_center + hw - inset * 1.4, cab_b)),
        (pk(s_center - hw + inset * 1.4, cab_f), pk(s_center - hw + inset * 1.4, cab_b)),
        (pk(s_center + hw - inset * 1.4, cab_f), pk(s_center + hw - inset * 1.4, cab_b)),
    ]
    return body, lines


def _build_furniture(fr: dict) -> tuple[list[list[tuple[float, float]]], list[tuple[tuple[float, float], tuple[float, float]]], list[tuple[tuple[float, float], float]]]:
    """Devuelve (polígonos, líneas, círculos) de mobiliario y autos a escala real 1:1."""
    origin, u, n = fr["origin"], fr["u"], fr["n"]
    v2, t_21, n_21 = fr["v2"], fr["t_21"], fr["n_21"]

    def mp(ox: float, oy: float) -> tuple[float, float]:
        return (origin[0] + u[0] * ox + n[0] * oy, origin[1] + u[1] * ox + n[1] * oy)

    def pk(s: float, d: float) -> tuple[float, float]:
        return (v2[0] + t_21[0] * s + n_21[0] * d, v2[1] + t_21[1] * s + n_21[1] * d)

    polys: list[list[tuple[float, float]]] = []
    lines: list[tuple[tuple[float, float], tuple[float, float]]] = []
    circles: list[tuple[tuple[float, float], float]] = []

    # 1. Dormitorio máster (x: 0→3.8, y: 2.0→5.5): cama Queen 1.60×2.00 + 2 veladores + consola
    polys.append(_local_rect(mp, 0.20, 2.95, 2.20, 4.55))  # Cama Queen
    polys.append(_local_rect(mp, 0.28, 3.05, 0.65, 3.68))  # Almohada 1
    polys.append(_local_rect(mp, 0.28, 3.82, 0.65, 4.45))  # Almohada 2
    lines.append((mp(0.85, 2.95), mp(0.85, 4.55)))  # Doblez sábana
    polys.append(_local_rect(mp, 0.20, 2.40, 0.65, 2.85))  # Velador izq
    polys.append(_local_rect(mp, 0.20, 4.65, 0.65, 5.10))  # Velador der
    polys.append(_local_rect(mp, 3.35, 3.30, 3.72, 4.90))  # Cómoda / TV

    # 2. Vestidor (x: 0→1.6, y: 0→2.0) — protegido lejos de la humedad entre baños
    polys.append(_local_rect(mp, 0.16, 0.16, 0.62, 1.86))  # Clóset oeste
    lines.append((mp(0.39, 0.20), mp(0.39, 1.82)))
    polys.append(_local_rect(mp, 0.62, 0.16, 1.52, 0.64))  # Clóset norte
    lines.append((mp(0.66, 0.40), mp(1.48, 0.40)))

    # 3. Baño máster accesible (x: 1.6→3.8, y: 0→2.0) — muro húmedo compartido x=3.8
    polys.append(_local_rect(mp, 1.68, 0.14, 2.64, 1.02))  # Ducha a ras de piso
    lines.append((mp(1.68, 0.14), mp(2.64, 1.02)))
    lines.append((mp(2.64, 0.14), mp(1.68, 1.02)))
    circles.append((mp(2.16, 0.58), 0.06))
    polys.append(_local_rect(mp, 3.05, 0.16, 3.52, 0.40))  # Tanque WC junto a muro húmedo
    circles.append((mp(3.28, 0.62), 0.20))  # Taza WC
    polys.append(_local_rect(mp, 3.20, 1.08, 3.70, 1.88))  # Mesón lavamanos en muro húmedo x=3.8
    circles.append((mp(3.45, 1.48), 0.17))

    # 4. Medio baño social SIN ducha (x: 3.8→5.1, y: 0→2.0) — espalda con espalda con baño máster
    polys.append(_local_rect(mp, 4.18, 0.16, 4.64, 0.40))  # Tanque WC
    circles.append((mp(4.41, 0.62), 0.18))  # Taza WC
    polys.append(_local_rect(mp, 3.90, 1.05, 4.36, 1.75))  # Lavamanos en muro húmedo x=3.8
    circles.append((mp(4.13, 1.40), 0.16))

    # 5. Sala — comedor en L (Sala frente x: 3.8→7.1, Comedor ampliado atrás-derecha x: 5.1→9.5, y: 0→2.2)
    # Comedor 6 puestos (4.40 m de ancho, totalmente separado del medio baño por muro x=5.1)
    polys.append(_local_rect(mp, 6.25, 0.68, 7.85, 1.58))  # Mesa comedor 1.60×0.90
    for sx in (6.52, 7.05, 7.58):
        polys.append(_local_rect(mp, sx - 0.18, 0.30, sx + 0.18, 0.62))
        polys.append(_local_rect(mp, sx - 0.18, 1.64, sx + 0.18, 1.96))
    # Sala (frente-centro, dejando paso limpio desde puerta x=4.5→5.5 y pasillo detrás del sofá)
    polys.append(_local_rect(mp, 5.55, 3.05, 6.40, 4.95))  # Sofá 3 cuerpos 1.90×0.85
    lines.append((mp(6.18, 3.05), mp(6.18, 4.95)))  # Respaldo sofá
    polys.append(_local_rect(mp, 4.70, 3.55, 5.25, 4.40))  # Mesa centro
    polys.append(_local_rect(mp, 3.86, 3.35, 4.16, 4.75))  # Consola TV sobre muro x=3.8

    # 6. Cocina integrada (x: 7.1→9.5, y: 2.2→5.5): fregadero al ESTE (ventana garaje) y estufa al FRENTE
    polys.append(_local_rect(mp, 8.74, 3.15, 9.34, 5.34))  # Mesón este bajo ventana al garaje
    polys.append(_local_rect(mp, 8.80, 3.70, 9.26, 4.55))  # Fregadero doble bajo ventana este
    lines.append((mp(8.80, 4.12), mp(9.26, 4.12)))
    polys.append(_local_rect(mp, 7.20, 4.74, 8.74, 5.34))  # Mesón frontal (muro ciego privado + alacenas)
    polys.append(_local_rect(mp, 7.55, 4.80, 8.15, 5.28))  # Estufa 4 hornillas
    for hx, hy in ((7.70, 4.93), (8.00, 4.93), (7.70, 5.15), (8.00, 5.15)):
        circles.append((mp(hx, hy), 0.08))
    polys.append(_local_rect(mp, 8.68, 2.35, 9.34, 3.05))  # Refrigeradora
    polys.append(_local_rect(mp, 7.25, 2.45, 7.70, 4.20))  # Barra desayunador (1.04 m paso cocina)
    for by in (2.75, 3.32, 3.90):
        circles.append((mp(7.02, by), 0.15))  # Bancos barra (separados del sofá)

    # 7. Lavandería en pasillo lateral oeste P1–P4 (x: -1.35→-0.05, y: 0→3.40)
    polys.append(_local_rect(mp, -0.72, 0.25, -0.08, 0.90))  # Lavadora
    circles.append((mp(-0.40, 0.58), 0.22))
    polys.append(_local_rect(mp, -0.72, 1.05, -0.08, 1.70))  # Secadora / mesa
    polys.append(_local_rect(mp, -0.68, 1.90, -0.08, 2.75))  # Piedra de lavar
    lines.append((mp(-0.38, 1.95), mp(-0.38, 2.70)))

    # 8. Gradas + rampa acceso peatonal (x: 4.20→5.80, y: 5.50→7.25)
    for gy in (5.85, 6.20, 6.55):
        lines.append((mp(4.22, gy), mp(5.15, gy)))  # 3 peldaños
    lines.append((mp(5.18, 5.50), mp(5.18, 7.20)))  # Separador rampa / gradas

    # 9. Siluetas de vehículos a escala en P2 (Compacto 1.75×4.20 m + SUV 1.90×4.80 m)
    c_body, c_lines = _car_shapes(pk, s_center=1.55, d_center=2.70, width=1.75, length=4.20)
    s_body, s_lines = _car_shapes(pk, s_center=4.20, d_center=2.90, width=1.90, length=4.80)
    polys.extend([c_body, s_body])
    lines.extend(c_lines + s_lines)

    return polys, lines, circles


def _draw_dim_chain_mpl(
    ax,
    pts: list[tuple[float, float]],
    offset_dir: tuple[float, float],
    offset_m: float,
    *,
    color: str = "#1e293b",
    fontsize: float = 6.2,
    unit_suffix: str = "",
) -> None:
    """Dibuja cadena continua de cotas con ticks arquitectónicos a 45°."""
    nx, ny = _unit(offset_dir[0], offset_dir[1])
    shifted = [(p[0] + nx * offset_m, p[1] + ny * offset_m) for p in pts]
    ext_over = 0.16
    ext_gap = 0.12

    # Líneas de extensión
    for p, s in zip(pts, shifted):
        p0 = (p[0] + nx * ext_gap, p[1] + ny * ext_gap)
        p1 = (s[0] + nx * ext_over, s[1] + ny * ext_over)
        ax.plot([p0[0], p1[0]], [p0[1], p1[1]], color="#64748b", linewidth=0.45, zorder=12)

    # Línea principal de cota
    ax.plot(
        [shifted[0][0], shifted[-1][0]],
        [shifted[0][1], shifted[-1][1]],
        color=color,
        linewidth=0.65,
        zorder=12,
    )

    # Dirección tangente de la cadena
    tx, ty = _unit(shifted[-1][0] - shifted[0][0], shifted[-1][1] - shifted[0][1])
    ang = math.degrees(math.atan2(ty, tx))
    if ang > 90 or ang < -90:
        ang += 180.0

    # Ticks a 45° en cada nodo
    tick = 0.12
    dx_t = (tx + nx) * 0.7071 * tick
    dy_t = (ty + ny) * 0.7071 * tick
    for s in shifted:
        ax.plot(
            [s[0] - dx_t, s[0] + dx_t],
            [s[1] - dy_t, s[1] + dy_t],
            color=color,
            linewidth=0.9,
            zorder=13,
        )

    # Valores centrados por tramo
    for a, b in zip(shifted[:-1], shifted[1:]):
        dist = math.hypot(b[0] - a[0], b[1] - a[1])
        mx, my = (a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0
        # Desplazar texto ligeramente hacia afuera de la línea de cota
        lx, ly = mx + nx * 0.22, my + ny * 0.22
        ax.text(
            lx,
            ly,
            f"{dist:.2f}{unit_suffix}",
            fontsize=fontsize,
            ha="center",
            va="center",
            rotation=ang,
            rotation_mode="anchor",
            color=color,
            fontweight="bold",
            zorder=14,
            bbox=dict(boxstyle="square,pad=0.06", facecolor="white", edgecolor="none", alpha=0.85),
        )


def _draw_dim_chain_dxf(
    msp,
    pts: list[tuple[float, float]],
    offset_dir: tuple[float, float],
    offset_m: float,
) -> None:
    nx, ny = _unit(offset_dir[0], offset_dir[1])
    shifted = [(p[0] + nx * offset_m, p[1] + ny * offset_m) for p in pts]
    for p, s in zip(pts, shifted):
        msp.add_line(
            (p[0] + nx * 0.1, p[1] + ny * 0.1),
            (s[0] + nx * 0.15, s[1] + ny * 0.15),
            dxfattribs={"layer": "COTA"},
        )
    msp.add_line(shifted[0], shifted[-1], dxfattribs={"layer": "COTA"})
    tx, ty = _unit(shifted[-1][0] - shifted[0][0], shifted[-1][1] - shifted[0][1])
    ang = math.degrees(math.atan2(ty, tx))
    if ang > 90 or ang < -90:
        ang += 180.0
    for a, b in zip(shifted[:-1], shifted[1:]):
        dist = math.hypot(b[0] - a[0], b[1] - a[1])
        mx = (a[0] + b[0]) / 2.0 + nx * 0.20
        my = (a[1] + b[1]) / 2.0 + ny * 0.20
        msp.add_text(
            f"{dist:.2f}",
            dxfattribs={"layer": "COTA", "height": 0.14, "rotation": ang},
        ).set_placement((mx, my), align=TextEntityAlignment.MIDDLE_CENTER)


def _draw_doors_windows_dxf(msp, geom: ProjectGeometry) -> None:
    for vano in geom.bundle.arquitectura.vanos:
        p1, p2 = _vano_endpoints(geom, vano)
        if vano.tipo == "paso":
            continue
        if vano.tipo == "puerta":
            if vano.subtipo == "corredizo":
                dx, dy = _unit(p2[0] - p1[0], p2[1] - p1[1])
                nx, ny = -dy * 0.05, dx * 0.05
                msp.add_line(
                    (p1[0] + nx, p1[1] + ny),
                    (p2[0] + nx, p2[1] + ny),
                    dxfattribs={"layer": "PUERTA"},
                )
                msp.add_line(
                    (p1[0] - nx, p1[1] - ny),
                    (p2[0] - nx, p2[1] - ny),
                    dxfattribs={"layer": "PUERTA"},
                )
            else:
                hinge, _, p_open, t1, t2 = _door_geometry(geom, vano)
                w = math.hypot(p2[0] - p1[0], p2[1] - p1[1])
                msp.add_line(hinge, p_open, dxfattribs={"layer": "PUERTA"})
                msp.add_arc(
                    center=hinge,
                    radius=w,
                    start_angle=t1,
                    end_angle=t2,
                    dxfattribs={"layer": "PUERTA"},
                )
        else:
            dx, dy = _unit(p2[0] - p1[0], p2[1] - p1[1])
            nx, ny = -dy * 0.04, dx * 0.04
            msp.add_line(p1, p2, dxfattribs={"layer": "VENTANA"})
            msp.add_line(
                (p1[0] + nx, p1[1] + ny),
                (p2[0] + nx, p2[1] + ny),
                dxfattribs={"layer": "VENTANA"},
            )
            msp.add_line(
                (p1[0] - nx, p1[1] - ny),
                (p2[0] - nx, p2[1] - ny),
                dxfattribs={"layer": "VENTANA"},
            )


def build_dxf(geom: ProjectGeometry, path: Path) -> None:
    doc = _setup_doc()
    msp = doc.modelspace()
    fr = house_local_frame(geom.bundle)
    origin, u, n = fr["origin"], fr["u"], fr["n"]
    W, D = fr["W"], fr["D"]

    def mp(ox: float, oy: float) -> tuple[float, float]:
        return (origin[0] + u[0] * ox + n[0] * oy, origin[1] + u[1] * ox + n[1] * oy)

    # Terreno y zona edificable
    _draw_polygon_dxf(msp, "LOTE", list(geom.lote.exterior.coords))
    if not geom.zona_edificable.is_empty:
        msp.add_lwpolyline(
            list(geom.zona_edificable.exterior.coords),
            close=True,
            dxfattribs={"layer": "RETIRO", "linetype": "DASHED"},
        )

    if geom.mostrar_edificacion:
        # Áreas exteriores
        for amb, poly in geom.areas_exteriores:
            _draw_polygon_dxf(msp, "EXTERIOR", list(poly.exterior.coords))
            rp = poly.representative_point()
            msp.add_text(
                amb.nombre,
                dxfattribs={"layer": "TEXTO", "height": 0.14},
            ).set_placement(rp.coords[0], align=TextEntityAlignment.MIDDLE_CENTER)

        # Muros sólidos con vanos recortados + cerramiento
        house_walls, fence_walls = _build_wall_solids(geom, fr)
        for wp in house_walls + fence_walls:
            _draw_polygon_dxf(msp, "MURO", list(wp.exterior.coords))

        # Etiquetas ambientes
        for amb, poly in geom.ambientes_cubiertos:
            rp = poly.representative_point()
            label = f"{_ROOM_LABEL.get(amb.id, amb.nombre)} ({poly.area:.1f} m²)"
            msp.add_text(
                label,
                dxfattribs={"layer": "TEXTO", "height": 0.15},
            ).set_placement(rp.coords[0], align=TextEntityAlignment.MIDDLE_CENTER)

        # Puertas y ventanas
        _draw_doors_windows_dxf(msp, geom)

        if _p4_layout(geom):
            f_polys, f_lines, f_circles = _build_furniture(fr)
            for fp in f_polys:
                _draw_polygon_dxf(msp, "MOBILIARIO", fp)
            for a, b in f_lines:
                msp.add_line(a, b, dxfattribs={"layer": "MOBILIARIO"})
            for ctr, rad in f_circles:
                msp.add_circle(ctr, rad, dxfattribs={"layer": "MOBILIARIO"})

        # Cisterna
        cx, cy = geom.bundle.arquitectura.cisterna.centro_m
        msp.add_circle((cx, cy), 0.90, dxfattribs={"layer": "SIMBOLO"})
        msp.add_text(
            f"CISTERNA {geom.bundle.arquitectura.cisterna.volumen_m3:.1f} m³",
            dxfattribs={"layer": "TEXTO", "height": 0.12},
        ).set_placement((cx, cy), align=TextEntityAlignment.MIDDLE_CENTER)

        if _p4_layout(geom):
            _draw_dim_chain_dxf(
                msp, [mp(0, 0), mp(1.6, 0), mp(3.8, 0), mp(5.1, 0), mp(W, 0)], (-n[0], -n[1]), 1.15
            )
            _draw_dim_chain_dxf(msp, [mp(0, 0), mp(W, 0)], (-n[0], -n[1]), 1.75)
            _draw_dim_chain_dxf(msp, [mp(0, 0), mp(0, 2.0), mp(0, D)], (-u[0], -u[1]), 1.95)
            _draw_dim_chain_dxf(msp, [mp(0, 0), mp(0, D)], (-u[0], -u[1]), 2.55)
        else:
            hb = geom.huella.bounds
            _draw_dim_chain_dxf(
                msp,
                [(hb[0], hb[1]), (hb[2], hb[1])],
                (0.0, -1.0),
                0.9,
            )
            _draw_dim_chain_dxf(
                msp,
                [(hb[0], hb[1]), (hb[0], hb[3])],
                (-1.0, 0.0),
                0.9,
            )

    # Cuadro de áreas y membrete a la derecha del lote
    b = geom.lote.bounds
    x0, y0 = b[2] + 2.0, b[3] - 1.0
    msp.add_text(
        f"PLANTA ARQUITECTÓNICA — {geom.bundle.terreno.proyecto.nombre.upper()}",
        dxfattribs={"layer": "TEXTO", "height": 0.24},
    ).set_placement((x0, y0))
    msp.add_text(
        f"ESC. 1:{sheet_scale_for_lote(geom.lote)} | LOTE: {geom.lote.area:.2f} m² | CUBIERTA: {geom.area_cubierta_m2:.2f} m² | COS: {geom.cos:.3f}",
        dxfattribs={"layer": "TEXTO", "height": 0.16},
    ).set_placement((x0, y0 - 0.5))
    for i, row in enumerate(geom.cuadro_areas):
        msp.add_text(
            f"{row.nombre}: {row.area_m2:.2f} m²",
            dxfattribs={"layer": "TEXTO", "height": 0.14},
        ).set_placement((x0, y0 - 1.2 - i * 0.30))

    doc.saveas(path)


def _draw_door_mpl(ax, geom: ProjectGeometry, vano) -> None:
    p1, p2 = _vano_endpoints(geom, vano)
    if vano.subtipo == "corredizo":
        dx, dy = _unit(p2[0] - p1[0], p2[1] - p1[1])
        nx, ny = -dy * 0.07, dx * 0.07
        # Doble riel corredizo + flecha de deslizamiento
        ax.plot(
            [p1[0] + nx, p2[0] + nx],
            [p1[1] + ny, p2[1] + ny],
            color="#334155",
            linewidth=1.5,
            zorder=10,
        )
        ax.plot(
            [p1[0] - nx, p2[0] - nx],
            [p1[1] - ny, p2[1] - ny],
            color="#334155",
            linewidth=0.8,
            linestyle="--",
            zorder=10,
        )
        mx, my = (p1[0] + p2[0]) / 2.0, (p1[1] + p2[1]) / 2.0
        # Flecha indicando sentido corredizo (hacia exterior de calle 2–1)
        ax.annotate(
            "",
            xy=(mx + dx * 1.4 + nx * 4.5, my + dy * 1.4 + ny * 4.5),
            xytext=(mx - dx * 1.4 + nx * 4.5, my - dy * 1.4 + ny * 4.5),
            arrowprops=dict(arrowstyle="-|>", color="#1e293b", lw=1.0),
            zorder=11,
        )
        ang = math.degrees(math.atan2(dy, dx))
        if ang > 90 or ang < -90:
            ang += 180.0
        ax.text(
            mx + nx * 9.5,
            my + ny * 9.5,
            f"PORTÓN CORREDIZO {vano.ancho_m:.2f} m",
            fontsize=6.0,
            ha="center",
            va="center",
            rotation=ang,
            rotation_mode="anchor",
            color="#0f172a",
            fontweight="bold",
            zorder=12,
            bbox=dict(boxstyle="square,pad=0.10", facecolor="white", edgecolor="none", alpha=0.9),
        )
        return

    hinge, _, p_open, t1, t2 = _door_geometry(geom, vano)
    w = math.hypot(p2[0] - p1[0], p2[1] - p1[1])
    # Hoja de puerta
    ax.plot(
        [hinge[0], p_open[0]],
        [hinge[1], p_open[1]],
        color="#7c2d12",
        linewidth=1.35,
        solid_capstyle="butt",
        zorder=10,
    )
    # Arco de abatimiento 90°
    ax.add_patch(
        Arc(
            hinge,
            w * 2.0,
            w * 2.0,
            angle=0.0,
            theta1=t1,
            theta2=t2,
            edgecolor="#9a3412",
            linewidth=0.65,
            linestyle="--",
            fill=False,
            zorder=9,
        )
    )


def _draw_window_mpl(ax, geom: ProjectGeometry, vano) -> None:
    p1, p2 = _vano_endpoints(geom, vano)
    dx, dy = _unit(p2[0] - p1[0], p2[1] - p1[1])
    nx, ny = -dy * 0.075, dx * 0.075
    frame = [
        (p1[0] - nx, p1[1] - ny),
        (p2[0] - nx, p2[1] - ny),
        (p2[0] + nx, p2[1] + ny),
        (p1[0] + nx, p1[1] + ny),
    ]
    ax.add_patch(
        MplPolygon(
            frame,
            fill=True,
            facecolor="#e0f2fe",
            edgecolor="#0369a1",
            linewidth=0.65,
            zorder=10,
        )
    )
    ls = "--" if vano.subtipo == "ventana_alta" else "-"
    ax.plot(
        [p1[0], p2[0]],
        [p1[1], p2[1]],
        color="#0284c7",
        linewidth=0.85,
        linestyle=ls,
        zorder=11,
    )


def _draw_sidebar(fig, geom: ProjectGeometry, scale_den: int = 50) -> None:
    """Columna derecha de lámina A2: Norte, escala gráfica, cuadro de áreas y membrete."""
    sb = fig.add_axes([488.0 / A2_W_MM, 12.0 / A2_H_MM, 94.0 / A2_W_MM, 396.0 / A2_H_MM])
    sb.set_xlim(0.0, 94.0)
    sb.set_ylim(0.0, 396.0)
    sb.axis("off")

    # Marco exterior columna
    sb.add_patch(
        Rectangle((0.0, 0.0), 94.0, 396.0, fill=True, facecolor="#ffffff", edgecolor="#0f172a", linewidth=1.2)
    )

    # --- 1. NORTE + ESCALA GRÁFICA ---
    sb.plot([0, 94], [336, 336], color="#0f172a", linewidth=0.9)
    # Flecha Norte
    nx, ny = 22.0, 366.0
    sb.add_patch(Circle((nx, ny), 13.0, fill=False, edgecolor="#0f172a", linewidth=0.8))
    sb.add_patch(MplPolygon([(nx, ny + 12.0), (nx - 4.5, ny - 6.0), (nx, ny - 2.0)], facecolor="#0f172a", edgecolor="#0f172a"))
    sb.add_patch(MplPolygon([(nx, ny + 12.0), (nx + 4.5, ny - 6.0), (nx, ny - 2.0)], facecolor="white", edgecolor="#0f172a", linewidth=0.7))
    sb.text(nx, ny + 15.5, "N", fontsize=9.5, fontweight="bold", ha="center", va="bottom", color="#0f172a")
    sb.text(nx, ny - 18.0, "NORTE", fontsize=6.0, ha="center", va="top", color="#475569")

    mm_m = _mm_per_m(scale_den)
    # Barra ~40 mm: 2 m a 1:50, 5 m a 1:100, etc.
    bar_m = 2.0
    for cand in (2.0, 5.0, 10.0, 20.0, 50.0):
        if cand * mm_m <= 44.0:
            bar_m = cand
        else:
            break
    sx0, sy0 = 46.0, 358.0
    sb.text(
        sx0 + 20.0,
        sy0 + 14.0,
        f"ESCALA GRÁFICA 1:{scale_den}",
        fontsize=6.3,
        fontweight="bold",
        ha="center",
        color="#0f172a",
    )
    sb.text(
        sx0 + 20.0,
        sy0 + 8.5,
        f"(1 m = {mm_m:.0f} mm en hoja A2)",
        fontsize=5.3,
        ha="center",
        color="#475569",
    )
    half = bar_m / 2.0
    segs = [(0.0, half / 2.0), (half / 2.0, half / 2.0), (half, half)]
    for i, (x0_m, w_m) in enumerate(segs):
        col = "#0f172a" if i % 2 == 0 else "#ffffff"
        sb.add_patch(
            Rectangle(
                (sx0 + x0_m * mm_m, sy0),
                w_m * mm_m,
                3.8,
                facecolor=col,
                edgecolor="#0f172a",
                linewidth=0.6,
            )
        )
    for x_m, lbl in [(0.0, "0"), (half, f"{half:g}"), (bar_m, f"{bar_m:g} m")]:
        sb.text(sx0 + x_m * mm_m, sy0 - 4.2, lbl, fontsize=5.5, ha="center", color="#0f172a")

    # --- 2. CUADRO DE ÁREAS ---
    sb.text(47.0, 326.0, "CUADRO DE ÁREAS", fontsize=8.8, fontweight="bold", ha="center", color="#0f172a")
    sb.plot([4, 90], [322, 322], color="#334155", linewidth=0.7)
    y_cur = 314.5
    sb.text(5.0, y_cur, "ESPACIO", fontsize=6.6, fontweight="bold", color="#334155")
    sb.text(89.0, y_cur, "m²", fontsize=6.6, fontweight="bold", ha="right", color="#334155")
    y_cur -= 5.2
    sb.plot([4, 90], [y_cur + 2.6, y_cur + 2.6], color="#cbd5e1", linewidth=0.5)

    for row in geom.cuadro_areas:
        if row.id == "terreno_escritura":
            continue
        is_bold = row.tipo in ("resumen", "terreno")
        color = "#0f172a" if is_bold else "#334155"
        name = row.nombre.replace(" (medida GPS)", "")
        if row.tipo == "resumen":
            sb.plot([4, 90], [y_cur + 3.2, y_cur + 3.2], color="#334155", linewidth=0.6)
        sb.text(5.0, y_cur, name[:32], fontsize=6.5, fontweight="bold" if is_bold else "normal", color=color)
        sb.text(89.0, y_cur, f"{row.area_m2:.2f}", fontsize=6.5, fontweight="bold" if is_bold else "normal", ha="right", color=color)
        y_cur -= 7.2

    sb.plot([4, 90], [y_cur + 2.5, y_cur + 2.5], color="#0f172a", linewidth=0.7)
    y_cur -= 4.2
    sb.text(5.0, y_cur, f"COS (Ocupación): {geom.cos * 100:.1f} % ({geom.cos:.3f})", fontsize=6.9, fontweight="bold", color="#0369a1")
    kp = getattr(geom.bundle.arquitectura, "kickoff_programa", None)
    if kp and (kp.habitaciones or kp.banos):
        y_cur -= 7.0
        sb.text(
            5.0,
            y_cur,
            f"Programa: {kp.habitaciones} dorm. / {kp.banos} baños → {kp.implantados_habitaciones} / {kp.implantados_banos}",
            fontsize=6.3,
            fontweight="bold",
            color="#0369a1",
        )

    # --- 3. RETIROS Y NORMATIVA ---
    sb.plot([0, 94], [200, 200], color="#0f172a", linewidth=0.9)
    sb.text(47.0, 191.0, "RETIROS Y ESPECIFICACIONES", fontsize=8.0, fontweight="bold", ha="center", color="#0f172a")
    r = geom.bundle.terreno.retiros
    iprus = geom.bundle.terreno.iprus
    cub = geom.bundle.arquitectura.cubierta
    specs = [
        f"• Retiro posterior (4–3): {r.norte_posterior_m:.2f} m",
        f"• Retiro lateral oeste (1–4): {r.oeste_frente_m:.2f} m",
        f"• Retiro frontal (2–1): {r.sur_frente_m:.2f} m",
        f"• Retiro lateral este (3–2): {r.este_colindancia_m:.2f} m",
        f"• Chaflán vértice 1: R = 2.00 m",
        f"• Nivel piso interior: NPT +{geom.bundle.terreno.proyecto.npt_sobre_rasante_m:.2f} m",
        f"• Cielo gypsum toda casa: h = {cub.altura_libre_cielo_m:.2f} m",
        f"• Cubierta: {cub.aguas} agua {cub.pendiente_pct:.0f}% → post. 4–3 (h={cub.altura_bajo_estructura_lado_bajo_m:.2f}→{cub.altura_bajo_estructura_lado_alto_m:.2f} m)",
        f"• Mampostería exterior: e = {geom.bundle.arquitectura.espesor_muro_m:.2f} m",
        f"• Cisterna subterránea: {geom.bundle.arquitectura.cisterna.volumen_m3:.1f} m³",
        f"• Sismo: NEC-SE-DS Zona VI (Z = 0.50 g)",
    ]
    if iprus:
        specs.append(f"• Clave predial: {iprus.clave_predial}")
        specs.append(f"• Microzona: {iprus.microzona_sismica} · Riesgo inund.: {iprus.riesgo_inundacion_etiqueta}")
    ys = 182.0
    for ln in specs:
        sb.text(5.0, ys, ln, fontsize=6.0, color="#334155")
        ys -= 6.8

    # --- 4. SIMBOLOGÍA ---
    sb.plot([0, 94], [89, 89], color="#0f172a", linewidth=0.9)
    sb.text(47.0, 81.0, "SIMBOLOGÍA", fontsize=7.8, fontweight="bold", ha="center", color="#0f172a")
    sym_items = [
        ("#1e293b", "solid", "Muro mampostería (e = 0.15 m)"),
        ("#15803d", "solid", "Linderos de lote GPS"),
        ("#1d4ed8", "dashed", "Línea de retiros / zona edificable"),
        ("#0284c7", "solid", "Ventana (punteada = ventana alta)"),
        ("#7c2d12", "solid", "Puerta batiente / portón corredizo"),
    ]
    yy = 73.0
    for col, ls, txt in sym_items:
        sb.plot([6.0, 18.0], [yy + 1.5, yy + 1.5], color=col, linewidth=1.8 if ls == "solid" else 1.1, linestyle=ls)
        sb.text(21.0, yy, txt, fontsize=6.1, color="#334155", va="bottom")
        yy -= 6.8

    # --- 5. CAJETÍN / MEMBRETE ---
    sb.plot([0, 94], [42, 42], color="#0f172a", linewidth=1.2)
    meta = geom.bundle.terreno.proyecto
    sb.text(47.0, 35.0, "GAD MUNICIPAL DE PORTOVIEJO", fontsize=6.5, fontweight="bold", ha="center", color="#334155")
    sb.text(47.0, 27.5, meta.nombre.upper(), fontsize=7.6, fontweight="bold", ha="center", color="#0f172a")
    sb.text(47.0, 21.0, meta.ubicacion, fontsize=5.8, ha="center", color="#475569")
    sb.plot([0, 94], [16.5, 16.5], color="#0f172a", linewidth=0.7)
    sb.text(5.0, 10.5, "CONTENIDO:", fontsize=5.2, fontweight="bold", color="#475569")
    sb.text(5.0, 5.0, "PLANTA ARQUITECTÓNICA", fontsize=6.8, fontweight="bold", color="#0f172a")
    sb.plot([62, 62], [0, 16.5], color="#0f172a", linewidth=0.7)
    sb.text(78.0, 11.0, "LÁMINA", fontsize=5.2, fontweight="bold", ha="center", color="#475569")
    sb.text(78.0, 4.0, "A01", fontsize=11.0, fontweight="bold", ha="center", color="#0f172a")


def _render_matplotlib(geom: ProjectGeometry, out_base: Path) -> None:
    fig = plt.figure(figsize=(A2_W_MM / 25.4, A2_H_MM / 25.4), dpi=200, facecolor="white")

    # Marco exterior de lámina A2
    border_ax = fig.add_axes([0.0, 0.0, 1.0, 1.0], facecolor="none")
    border_ax.set_xlim(0.0, A2_W_MM)
    border_ax.set_ylim(0.0, A2_H_MM)
    border_ax.axis("off")
    border_ax.add_patch(
        Rectangle((6.0, 6.0), A2_W_MM - 12.0, A2_H_MM - 12.0, fill=False, edgecolor="#0f172a", linewidth=1.4)
    )

    draw_w_mm, draw_h_mm = DRAW_W_MM, DRAW_H_MM
    scale_den = sheet_scale_for_lote(geom.lote)
    mm_m = _mm_per_m(scale_den)
    ax = fig.add_axes([12.0 / A2_W_MM, 12.0 / A2_H_MM, draw_w_mm / A2_W_MM, draw_h_mm / A2_H_MM])
    ax.set_aspect("equal", adjustable="box")

    b = geom.lote.bounds
    cx = (b[0] + b[2]) / 2.0
    cy = (b[1] + b[3]) / 2.0
    span_x = draw_w_mm / mm_m
    span_y = draw_h_mm / mm_m
    ax.set_xlim(cx - span_x / 2.0, cx + span_x / 2.0)
    ax.set_ylim(cy - span_y / 2.0, cy + span_y / 2.0)
    ax.axis("off")

    fr = house_local_frame(geom.bundle)
    origin, u, n = fr["origin"], fr["u"], fr["n"]
    W, D = fr["W"], fr["D"]
    v2, t_21, n_21 = fr["v2"], fr["t_21"], fr["n_21"]

    def mp(ox: float, oy: float) -> tuple[float, float]:
        return (origin[0] + u[0] * ox + n[0] * oy, origin[1] + u[1] * ox + n[1] * oy)

    def pk(s: float, d: float) -> tuple[float, float]:
        return (v2[0] + t_21[0] * s + n_21[0] * d, v2[1] + t_21[1] * s + n_21[1] * d)

    # 1. Lote y zona edificable (retiros direccionales reales)
    ax.add_patch(
        MplPolygon(
            list(geom.lote.exterior.coords),
            fill=True,
            facecolor="#f0fdf4",
            edgecolor="#15803d",
            linewidth=1.5,
            zorder=1,
        )
    )
    if not geom.zona_edificable.is_empty:
        ax.add_patch(
            MplPolygon(
                list(geom.zona_edificable.exterior.coords),
                fill=False,
                edgecolor="#1d4ed8",
                linewidth=0.85,
                linestyle=(0, (5, 3)),
                zorder=2,
            )
        )

    # Vértices del lote (P1..P4)
    lote_xy = list(geom.lote.exterior.coords)
    verts = geom.bundle.terreno.terreno.vertices_m
    chaflan_ids = {c.vertice_id for c in geom.bundle.terreno.terreno.chaflanes}
    for (x, y), vid in zip(verts, geom.vertex_ids()):
        px, py = x, y
        if vid in chaflan_ids:
            corner = Point(x, y)
            d_min = float("inf")
            for a_idx in range(len(lote_xy) - 1):
                mid = Point(
                    (lote_xy[a_idx][0] + lote_xy[a_idx + 1][0]) / 2,
                    (lote_xy[a_idx][1] + lote_xy[a_idx + 1][1]) / 2,
                )
                if corner.buffer(3.5).contains(mid):
                    d = corner.distance(mid)
                    if 0.05 < d < d_min:
                        d_min = d
                        px, py = mid.x, mid.y
        ax.plot(px, py, "o", color="#b91c1c", markersize=4.5, zorder=15)
        ox_lbl = -0.55 if vid == 4 else (0.50 if vid in (2, 3) else 0.0)
        oy_lbl = -0.55 if vid == 1 else (0.45 if vid == 3 else 0.0)
        lbl = f"P{vid} (R=2m)" if vid in chaflan_ids else f"P{vid}"
        ax.text(
            px + ox_lbl,
            py + oy_lbl,
            lbl,
            fontsize=7.2,
            fontweight="bold",
            ha="center",
            va="center",
            color="#991b1b",
            zorder=16,
        )

    # Etiquetas limpias de los 4 linderos (desplazadas fuera del lote)
    lote_centroid = geom.lote.centroid
    short_edge_desc = {
        (4, 3): "MEDIANERA POSTERIOR · 18.19 m",
        (3, 2): "MEDIANERA ESTE · 8.17 m",
        (2, 1): "CALLE — FRENTE LARGO · 18.45 m",
        (1, 4): "CALLE ESQUINERA (OESTE) · 8.02 m",
    }
    ids = geom.vertex_ids()
    for ar in geom.bundle.terreno.terreno.aristas:
        p1 = verts[ids.index(ar.desde_id)]
        p2 = verts[ids.index(ar.hasta_id)]
        mx, my = (p1[0] + p2[0]) / 2.0, (p1[1] + p2[1]) / 2.0
        tx, ty = _unit(p2[0] - p1[0], p2[1] - p1[1])
        nx, ny = -ty, tx
        if (nx * (mx - lote_centroid.x) + ny * (my - lote_centroid.y)) < 0:
            nx, ny = -nx, -ny
        ang = math.degrees(math.atan2(ty, tx))
        if ang > 90 or ang < -90:
            ang += 180.0
        # Extra separación en lados 4-3 y 1-4 para dejar paso a cadenas de cotas + ejes
        edge_key = (ar.desde_id, ar.hasta_id)
        dist_out = 2.95 if edge_key == (4, 3) else (3.35 if edge_key == (1, 4) else 1.35)
        ax.text(
            mx + nx * dist_out,
            my + ny * dist_out,
            short_edge_desc.get(edge_key, f"{ar.longitud_m:.2f} m"),
            fontsize=6.4,
            fontweight="bold",
            ha="center",
            va="center",
            rotation=ang,
            rotation_mode="anchor",
            color="#334155",
            zorder=12,
        )

    if geom.mostrar_edificacion:
        # 2. Áreas exteriores
        for amb, poly in geom.areas_exteriores:
            covered = bool(getattr(amb, "cubierta", None))
            fc = _EXTERIOR_FILL.get(amb.id, "#f1f5f9")
            if covered and amb.id.startswith("estacionamiento"):
                fc = "#fcd34d"
            ec = "#b45309" if covered else ("#ca8a04" if amb.id.startswith("estacionamiento") else "#64748b")
            ls = "-" if covered else ("--" if amb.id.startswith("estacionamiento") else "-")
            ax.add_patch(
                MplPolygon(
                    list(poly.exterior.coords),
                    fill=True,
                    facecolor=fc,
                    edgecolor=ec,
                    linewidth=0.85,
                    linestyle=ls,
                    alpha=0.65,
                    zorder=3,
                )
            )

        # 3. Ambientes interiores (pisos)
        for amb, poly in geom.ambientes_cubiertos:
            ax.add_patch(
                MplPolygon(
                    list(poly.exterior.coords),
                    fill=True,
                    facecolor=_ROOM_FILL.get(amb.id, "#ffffff"),
                    edgecolor="none",
                    zorder=4,
                )
            )

        p4 = _p4_layout(geom)
        if p4:
            x_axes = [(0.0, "1"), (3.8, "2"), (7.1, "3"), (W, "4")]
            y_axes = [(0.0, "A"), (2.0, "B"), (D, "C")]
            for x_val, lbl in x_axes:
                p_top = mp(x_val, -1.85)
                p_bot = mp(x_val, D + 0.50)
                ax.plot([p_top[0], p_bot[0]], [p_top[1], p_bot[1]], color="#94a3b8", linewidth=0.45, linestyle="-.", zorder=4)
                bub = mp(x_val, -2.18)
                ax.add_patch(Circle(bub, 0.28, facecolor="white", edgecolor="#334155", linewidth=0.75, zorder=14))
                ax.text(bub[0], bub[1], lbl, fontsize=6.5, fontweight="bold", ha="center", va="center", color="#0f172a", zorder=15)

            for y_val, lbl in y_axes:
                p_left = mp(-3.00, y_val)
                p_right = mp(W + 0.45, y_val)
                ax.plot([p_left[0], p_right[0]], [p_left[1], p_right[1]], color="#94a3b8", linewidth=0.45, linestyle="-.", zorder=4)
                bub = mp(-3.35, y_val)
                ax.add_patch(Circle(bub, 0.28, facecolor="white", edgecolor="#334155", linewidth=0.75, zorder=14))
                ax.text(bub[0], bub[1], lbl, fontsize=6.5, fontweight="bold", ha="center", va="center", color="#0f172a", zorder=15)

        # 5. Mobiliario, aparatos sanitarios, gradas y vehículos a escala real
        f_polys, f_lines, f_circles = _build_furniture(fr) if p4 else ([], [], [])
        occupy = unary_union(
            [p for _, p in geom.ambientes_cubiertos] + [p for _, p in geom.areas_exteriores]
        ).buffer(0.1)
        kept: list[list[tuple[float, float]]] = []
        for fp in f_polys:
            g = Polygon(fp)
            inter = g.intersection(occupy)
            if inter.is_empty or inter.area < g.area * 0.3:
                continue
            if inter.geom_type == "Polygon":
                kept.append(list(inter.exterior.coords))
            elif hasattr(inter, "geoms"):
                for gg in inter.geoms:
                    if gg.geom_type == "Polygon" and gg.area > 0.04:
                        kept.append(list(gg.exterior.coords))
        f_polys = kept
        for fp in f_polys:
            ax.add_patch(
                MplPolygon(
                    fp,
                    fill=True,
                    facecolor="#f8fafc",
                    edgecolor="#64748b",
                    linewidth=0.55,
                    alpha=0.9,
                    zorder=6,
                )
            )
        for a_pt, b_pt in f_lines:
            ax.plot([a_pt[0], b_pt[0]], [a_pt[1], b_pt[1]], color="#64748b", linewidth=0.5, zorder=6)
        for ctr, rad in f_circles:
            ax.add_patch(Circle(ctr, rad, facecolor="#f8fafc", edgecolor="#64748b", linewidth=0.55, zorder=6))

        # Cisterna subterránea
        ccx, ccy = geom.bundle.arquitectura.cisterna.centro_m
        ax.add_patch(
            Circle((ccx, ccy), 0.90, facecolor="#dbeafe", edgecolor="#1d4ed8", linewidth=0.8, linestyle="--", alpha=0.65, zorder=5)
        )
        ax.text(
            ccx,
            ccy,
            f"CISTERNA\n{geom.bundle.arquitectura.cisterna.volumen_m3:.1f} m³",
            fontsize=5.4,
            fontweight="bold",
            ha="center",
            va="center",
            color="#1e40af",
            zorder=7,
        )

        # 6. Muros sólidos (e = 0.15 m) con vanos recortados + cerramiento
        house_walls, fence_walls = _build_wall_solids(geom, fr)
        for wp in house_walls:
            ax.add_patch(
                MplPolygon(
                    list(wp.exterior.coords),
                    fill=True,
                    facecolor="#1e293b",
                    edgecolor="#0f172a",
                    linewidth=0.6,
                    zorder=8,
                )
            )
        for fp in fence_walls:
            ax.add_patch(
                MplPolygon(
                    list(fp.exterior.coords),
                    fill=True,
                    facecolor="#475569",
                    edgecolor="#1e293b",
                    linewidth=0.5,
                    zorder=8,
                )
            )

        # 7. Puertas, portón corredizo y ventanas (orientación exacta)
        for vano in geom.bundle.arquitectura.vanos:
            if vano.tipo == "paso":
                continue
            if vano.tipo == "puerta":
                _draw_door_mpl(ax, geom, vano)
            else:
                _draw_window_mpl(ax, geom, vano)

        # 8. Etiquetas limpias de ambientes (ubicadas en espacio libre, con área y dimensiones)
        room_label_pos = {
            "dormitorio_master": (mp(2.70, 3.70), "3.80 × 3.50 m"),
            "vestidor": (mp(0.88, 1.25), "1.60 × 2.00 m"),
            "bano_master": (mp(2.70, 1.25), "2.20 × 2.00 m"),
            "bano_social": (mp(4.45, 1.25), "1.30 × 2.00 m"),
            "sala_comedor": (mp(5.40, 2.55), "Sala + Comedor 4.40 m"),
            "cocina": (mp(8.22, 3.55), "2.40 × 3.30 m"),
        }
        house_ang = math.degrees(math.atan2(u[1], u[0]))
        if house_ang > 90 or house_ang < -90:
            house_ang += 180.0
        for amb, poly in geom.ambientes_cubiertos:
            if p4:
                pos, dims_txt = room_label_pos.get(amb.id, (poly.representative_point().coords[0], ""))
            else:
                pos, dims_txt = poly.representative_point().coords[0], ""
            title = _ROOM_LABEL.get(amb.id, amb.nombre.upper())
            txt = f"{title}\n{poly.area:.1f} m² · {dims_txt}" if dims_txt else f"{title}\n{poly.area:.1f} m²"
            ax.text(
                pos[0],
                pos[1],
                txt,
                fontsize=5.2,
                ha="center",
                va="center",
                rotation=house_ang,
                rotation_mode="anchor",
                color="#0f172a",
                fontweight="bold",
                zorder=13,
                bbox=dict(boxstyle="round,pad=0.14", facecolor="white", edgecolor="#cbd5e1", linewidth=0.35, alpha=0.88),
            )

        # Etiquetas de áreas exteriores
        ext_pos = {
            "lavanderia": mp(-0.75, 3.05),
            "estacionamiento_suv": pk(4.20, 5.15),
            "estacionamiento_compacto": pk(1.55, 4.75),
            "acceso_peatonal": mp(5.00, D + 1.25),
        }
        for amb, poly in geom.areas_exteriores:
            pos = ext_pos.get(amb.id, poly.representative_point().coords[0]) if p4 else poly.representative_point().coords[0]
            base = _EXT_LABEL.get(amb.id, amb.nombre)
            if getattr(amb, "cubierta", None) and amb.id.startswith("estacionamiento"):
                base = f"{base}\nCUBIERTA METÁLICA"
            ax.text(
                pos[0],
                pos[1],
                base,
                fontsize=5.1,
                fontweight="bold",
                ha="center",
                va="center",
                rotation=house_ang,
                rotation_mode="anchor",
                color="#854d0e" if amb.id.startswith("estacionamiento") else "#0369a1",
                zorder=13,
                bbox=dict(boxstyle="round,pad=0.12", facecolor="white", edgecolor="none", alpha=0.85),
            )

        if p4:
            for pt, npt_txt in [
                (mp(4.55, 3.35), "NPT +0.45"),
                (pk(6.15, 1.15), "NPT ±0.00"),
            ]:
                ax.text(
                    pt[0],
                    pt[1],
                    npt_txt,
                    fontsize=4.9,
                    fontweight="bold",
                    ha="center",
                    va="center",
                    rotation=house_ang,
                    rotation_mode="anchor",
                    color="#0f766e",
                    zorder=13,
                    bbox=dict(boxstyle="square,pad=0.08", facecolor="#f0fdfa", edgecolor="#0f766e", linewidth=0.4),
                )

            _draw_dim_chain_mpl(
                ax,
                [mp(0.0, 0.0), mp(1.6, 0.0), mp(3.8, 0.0), mp(5.1, 0.0), mp(W, 0.0)],
                (-n[0], -n[1]),
                0.95,
            )
            _draw_dim_chain_mpl(ax, [mp(0.0, 0.0), mp(W, 0.0)], (-n[0], -n[1]), 1.55)
            _draw_dim_chain_mpl(ax, [mp(0.0, 0.0), mp(0.0, 2.0), mp(0.0, D)], (-u[0], -u[1]), 1.80)
            _draw_dim_chain_mpl(ax, [mp(0.0, 0.0), mp(0.0, D)], (-u[0], -u[1]), 2.40)
            _draw_dim_chain_mpl(
                ax, [mp(W, -fr["retiro_post"]), mp(W, 0.0)], (u[0], u[1]), 0.55, color="#1d4ed8", fontsize=5.6
            )
            _draw_dim_chain_mpl(
                ax, [mp(-1.50, 4.75), mp(0.0, 4.75)], (n[0], n[1]), 0.20, color="#1d4ed8", fontsize=5.4
            )
            _draw_dim_chain_mpl(
                ax, [mp(2.20, D), mp(2.20, D + fr["retiro_front"])], (u[0], u[1]), 0.25, color="#1d4ed8", fontsize=5.4
            )
            _draw_dim_chain_mpl(
                ax, [pk(0.30, 5.50), pk(2.80, 5.50), pk(5.60, 5.50)], n_21, 0.35, color="#854d0e", fontsize=5.5
            )
        else:
            hb = geom.huella.bounds
            _draw_dim_chain_mpl(ax, [(hb[0], hb[1]), (hb[2], hb[1])], (0.0, -1.0), 0.85)
            _draw_dim_chain_mpl(ax, [(hb[0], hb[1]), (hb[0], hb[3])], (-1.0, 0.0), 0.85)

    _draw_sidebar(fig, geom, scale_den)

    # Guardar sin bbox_inches="tight" para preservar la escala física en A2
    fig.savefig(out_base.with_suffix(".pdf"))
    fig.savefig(out_base.with_suffix(".svg"))
    fig.savefig(out_base.with_suffix(".png"), dpi=160)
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
        "png": str(base.with_suffix(".png")),
    }
