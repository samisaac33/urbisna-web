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
    "PUERTA": 30,
    "VENTANA": 4,
    "MOBILIARIO": 8,
    "COTA": 2,
    "TEXTO": 7,
    "SIMBOLO": 9,
}


def _setup_doc() -> ezdxf.document.Drawing:
    doc = ezdxf.new("R2010", setup=True)
    doc.units = units.M
    for name, color in LAYERS.items():
        if name not in doc.layers:
            doc.layers.add(name, color=color)
    return doc


def _draw_polygon(msp, layer: str, coords: list[tuple[float, float]], close: bool = True) -> None:
    pts = list(coords)
    if close and pts[0] != pts[-1]:
        pts.append(pts[0])
    msp.add_lwpolyline(pts, dxfattribs={"layer": layer, "closed": close})


def _draw_terreno(msp, geom: ProjectGeometry) -> None:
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
        msp.add_text(
            f"{ar.longitud_m:.2f}",
            dxfattribs={"layer": "COTA", "height": 0.22},
        ).set_placement((cx, cy), align=TextEntityAlignment.MIDDLE_CENTER)
        lx, ly = mx - nx * 1.2, my - ny * 1.2
        msp.add_text(
            ar.lindero[:42],
            dxfattribs={"layer": "TEXTO", "height": 0.1},
        ).set_placement((lx, ly))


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


def _draw_doors_windows(msp, geom: ProjectGeometry) -> None:
    for vano in geom.bundle.arquitectura.vanos:
        x, y = vano.posicion_m
        w = vano.ancho_m
        if vano.tipo == "puerta":
            msp.add_line((x, y), (x + w, y), dxfattribs={"layer": "PUERTA"})
            hinge = (x, y) if vano.giro == "izquierda" else (x + w, y)
            msp.add_arc(
                center=hinge,
                radius=w,
                start_angle=0,
                end_angle=90,
                dxfattribs={"layer": "PUERTA"},
            )
        else:
            msp.add_line((x - w / 2, y), (x + w / 2, y), dxfattribs={"layer": "VENTANA"})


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
    x0, y0 = bounds[0] - 0.5, bounds[3] - 4.5
    msp.add_text(
        "DATOS DE TERRENO",
        dxfattribs={"layer": "TEXTO", "height": 0.15},
    ).set_placement((x0, y0 + 0.5))
    for i, row in enumerate(geom.cuadro_areas):
        line = f"{row.nombre}: {row.area_m2:.2f} m²"
        msp.add_text(line, dxfattribs={"layer": "TEXTO", "height": 0.11}).set_placement(
            (x0, y0 - i * 0.22)
        )


def build_dxf(geom: ProjectGeometry, path: Path) -> None:
    doc = _setup_doc()
    msp = doc.modelspace()
    _draw_terreno(msp, geom)
    if geom.mostrar_edificacion:
        for amb, poly in geom.ambientes_cubiertos:
            _draw_polygon(msp, "EJES", list(poly.exterior.coords))
            msp.add_text(
                amb.nombre,
                dxfattribs={"layer": "TEXTO", "height": 0.14},
            ).set_placement(
                poly.representative_point().coords[0],
                align=TextEntityAlignment.MIDDLE_CENTER,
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

    for ar in geom.bundle.terreno.terreno.aristas:
        ids = geom.vertex_ids()
        i, j = ids.index(ar.desde_id), ids.index(ar.hasta_id)
        p1, p2 = verts[i], verts[j]
        mx, my = (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2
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
        ax.text(mx, my, f"{ar.longitud_m:.2f} m", fontsize=9, ha="center", color="#1a237e")
        ax.text(
            mx,
            my - 0.9,
            ar.lindero,
            fontsize=6.5,
            ha="center",
            color="#37474f",
            wrap=True,
        )

    if geom.mostrar_edificacion:
        if not geom.huella.is_empty:
            ax.add_patch(
                MplPolygon(
                    list(geom.huella.exterior.coords),
                    fill=False,
                    edgecolor="#37474f",
                    linewidth=1.8,
                )
            )
        for amb, poly in geom.ambientes_cubiertos:
            ax.add_patch(
                MplPolygon(
                    list(poly.exterior.coords),
                    fill=True,
                    facecolor="#e8f4fc",
                    edgecolor="#666",
                    linewidth=0.8,
                    alpha=0.9,
                )
            )
            rp = poly.representative_point()
            ax.text(
                rp.x,
                rp.y,
                amb.nombre,
                fontsize=6,
                ha="center",
                va="center",
                color="#263238",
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
    ax.set_title(titulo, fontsize=12)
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