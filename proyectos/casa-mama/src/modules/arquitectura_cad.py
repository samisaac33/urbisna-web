"""DXF arquitectónico A01 + exportación PDF/SVG."""

from __future__ import annotations

from pathlib import Path

import ezdxf
import matplotlib.pyplot as plt
from ezdxf import units
from ezdxf.enums import TextEntityAlignment
from matplotlib.patches import Arc, Polygon as MplPolygon, Rectangle, Wedge
from matplotlib.transforms import Affine2D

from core.geometry import ProjectGeometry

DOC_NAME = "A01_planta_arquitectonica"
LAYERS = {
    "EJES": 1,
    "MURO": 5,
    "HATCH": 6,
    "PUERTA": 3,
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


def _wall_double_hatch(msp, geom: ProjectGeometry) -> None:
    arq = geom.bundle.arquitectura
    t = arq.espesor_muro_m
    huella = geom.huella
    msp.add_lwpolyline(
        list(huella.exterior.coords),
        dxfattribs={"layer": "MURO", "closed": True},
    )
    inner = huella.buffer(-t)
    if inner.is_empty:
        return
    _draw_polygon(msp, "MURO", list(inner.exterior.coords))
    try:
        hatch = msp.add_hatch(dxfattribs={"layer": "HATCH"})
        hatch.set_pattern_fill("ANSI31", scale=0.05)
        hatch.paths.add_polyline_path(list(huella.exterior.coords), is_closed=True)
    except Exception:
        pass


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
            for dx in (-w / 2, w / 2):
                msp.add_line((x + dx, y), (x + dx, y + 0.08), dxfattribs={"layer": "VENTANA"})


def _furniture(msp) -> None:
    """Símbolos básicos en dormitorio y cocina (m)."""
    msp.add_lwpolyline(
        [(2.5, 2.4), (5.5, 2.4), (5.5, 4.2), (2.5, 4.2)],
        dxfattribs={"layer": "MOBILIARIO", "closed": True},
    )
    msp.add_text(
        "CAMA",
        dxfattribs={"layer": "TEXTO", "height": 0.15},
    ).set_placement((3.2, 3.0), align=TextEntityAlignment.MIDDLE_CENTER)
    msp.add_lwpolyline(
        [(13.8, 2.2), (15.8, 2.2), (15.8, 3.8), (13.8, 3.8)],
        dxfattribs={"layer": "MOBILIARIO", "closed": True},
    )


def _dimensions(msp, geom: ProjectGeometry) -> None:
    xs = [0, 18]
    y = -0.8
    msp.add_line((xs[0], y), (xs[1], y), dxfattribs={"layer": "COTA"})
    msp.add_text(
        "18.00",
        dxfattribs={"layer": "COTA", "height": 0.2},
    ).set_placement((9, y - 0.25), align=TextEntityAlignment.TOP_CENTER)
    ys = [0, 8.5]
    x = -0.8
    msp.add_line((x, ys[0]), (x, ys[1]), dxfattribs={"layer": "COTA"})
    msp.add_text(
        "8.50",
        dxfattribs={"layer": "COTA", "height": 0.2},
    ).set_placement((x - 0.2, 4.25), align=TextEntityAlignment.MIDDLE_RIGHT)


def _north_arrow(msp) -> None:
    msp.add_line((17.2, 0.5), (17.2, 1.3), dxfattribs={"layer": "SIMBOLO"})
    msp.add_line((17.0, 1.1), (17.2, 1.3), dxfattribs={"layer": "SIMBOLO"})
    msp.add_line((17.4, 1.1), (17.2, 1.3), dxfattribs={"layer": "SIMBOLO"})
    msp.add_text("N", dxfattribs={"layer": "SIMBOLO", "height": 0.18}).set_placement(
        (17.2, 1.35), align=TextEntityAlignment.BOTTOM_CENTER
    )


def _title_block(msp, geom: ProjectGeometry) -> None:
    meta = geom.bundle.terreno.proyecto
    x0, y0 = 12.0, -3.5
    msp.add_lwpolyline(
        [(x0, y0), (x0 + 6, y0), (x0 + 6, y0 + 2), (x0, y0 + 2)],
        dxfattribs={"layer": "TEXTO", "closed": True},
    )
    lines = [
        "GAD MUNICIPAL DE PORTOVIEJO",
        meta.nombre.upper(),
        "PLANTA ARQUITECTÓNICA — ESC. 1:50",
        f"ÁREA LOTE: {geom.lote.area:.2f} m² | COS: {geom.cos:.3f}",
        "PROY: URBISNA HOUSE-AS-CODE",
    ]
    for i, line in enumerate(lines):
        msp.add_text(line, dxfattribs={"layer": "TEXTO", "height": 0.12}).set_placement(
            (x0 + 0.15, y0 + 1.7 - i * 0.35)
        )


def _area_table(msp, geom: ProjectGeometry) -> None:
    x0, y0 = 0.0, -3.8
    msp.add_text(
        "CUADRO DE ÁREAS (m²)",
        dxfattribs={"layer": "TEXTO", "height": 0.15},
    ).set_placement((x0, y0 + 0.5))
    for i, row in enumerate(geom.cuadro_areas):
        if row.tipo == "exterior":
            continue
        line = f"{row.nombre}: {row.area_m2:.2f}"
        msp.add_text(line, dxfattribs={"layer": "TEXTO", "height": 0.11}).set_placement(
            (x0, y0 - i * 0.22)
        )


def build_dxf(geom: ProjectGeometry, path: Path) -> None:
    doc = _setup_doc()
    msp = doc.modelspace()
    _draw_polygon(msp, "EJES", list(geom.lote.exterior.coords))
    for amb, poly in geom.ambientes_cubiertos:
        _draw_polygon(msp, "EJES", list(poly.exterior.coords))
        msp.add_text(
            amb.nombre,
            dxfattribs={"layer": "TEXTO", "height": 0.14},
        ).set_placement(poly.representative_point().coords[0], align=TextEntityAlignment.MIDDLE_CENTER)
    _wall_double_hatch(msp, geom)
    _draw_doors_windows(msp, geom)
    _furniture(msp)
    _dimensions(msp, geom)
    _north_arrow(msp)
    _title_block(msp, geom)
    _area_table(msp, geom)
    doc.saveas(path)


def _render_matplotlib(geom: ProjectGeometry, out_base: Path) -> None:
    fig, ax = plt.subplots(figsize=(14, 10), dpi=150)
    ax.set_aspect("equal")
    ax.add_patch(
        MplPolygon(
            list(geom.lote.exterior.coords),
            fill=False,
            edgecolor="#333",
            linewidth=1.5,
        )
    )
    t = geom.bundle.arquitectura.espesor_muro_m
    inner = geom.huella.buffer(-t)
    ax.add_patch(
        MplPolygon(list(geom.huella.exterior.coords), fill=False, edgecolor="#111", linewidth=2.5)
    )
    if not inner.is_empty:
        ax.add_patch(
            MplPolygon(list(inner.exterior.coords), fill=False, edgecolor="#111", linewidth=1.5)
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
        c = poly.representative_point()
        ax.text(c.x, c.y, amb.nombre, fontsize=7, ha="center", va="center")

    for vano in geom.bundle.arquitectura.vanos:
        x, y = vano.posicion_m
        w = vano.ancho_m
        if vano.tipo == "puerta":
            ax.plot([x, x + w], [y, y], color="#c45", linewidth=1.5)
            hinge_x = x if vano.giro == "izquierda" else x + w
            arc = Arc((hinge_x, y), w * 2, w * 2, angle=0, theta1=0, theta2=90, color="#c45", linewidth=0.8)
            ax.add_patch(arc)
        else:
            ax.plot([x - w / 2, x + w / 2], [y, y], color="#06c", linewidth=2)

    ax.annotate(
        "",
        xy=(17.2, 1.3),
        xytext=(17.2, 0.4),
        arrowprops=dict(arrowstyle="-|>", color="black"),
    )
    ax.text(17.2, 1.35, "N", ha="center", fontsize=9)

    ax.set_xlim(-2, 19)
    ax.set_ylim(-4.5, 9)
    ax.axis("off")
    ax.set_title(f"Planta arquitectónica — {geom.bundle.terreno.proyecto.nombre}", fontsize=11)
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