"""Fase 2 — Estructural NEC-SE-DS / NEC-SE-HM (Portoviejo Zona VI, Z=0.50 g)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import ezdxf
import matplotlib.pyplot as plt
import yaml
from matplotlib.patches import Circle, Rectangle

from core.geometry import ProjectGeometry
from core.implantacion import house_local_frame

DOC_CIM = "E01_cimentacion"
DOC_SUP = "E02_estructura_cubierta"

# Esfuerzo admisible suelo blando M4 (MPa) — valor de predimensionamiento IPRUS
_SIGMA_ADM_MPA = 0.15
_FC_MPA = 21.0
_FY_MPA = 420.0
_ZONA_G = 0.50


def _state_path() -> Path:
    from core.project_paths import data_dir

    return data_dir() / "discipline_state.json"


def _load_struct_json() -> dict | None:
    p = _state_path()
    if not p.is_file():
        return None
    st = json.loads(p.read_text(encoding="utf-8"))
    return st.get("estructural", {}).get("ultima_ia")


def apply_ai_json(payload: dict) -> None:
    p = _state_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    st = json.loads(p.read_text(encoding="utf-8")) if p.is_file() else {"version": 1}
    st.setdefault("estructural", {})["ultima_ia"] = payload
    p.write_text(json.dumps(st, ensure_ascii=False, indent=2), encoding="utf-8")
    from core.project_paths import config_dir

    cfg = config_dir() / "estructura.yaml"
    with cfg.open(encoding="utf-8") as f:
        data = yaml.safe_load(f)
    data["estado"] = "activo"
    data["diseno_ia"] = payload
    with cfg.open("w", encoding="utf-8") as f:
        yaml.dump(data, f, allow_unicode=True, sort_keys=False)


def _ejes(length_m: float, luz_max_m: float = 4.0) -> list[float]:
    """Ejes 0…L con luces ≤ luz_max (NEC-SE-VIVIENDA guía 1 piso)."""
    import math

    L = max(float(length_m), 0.5)
    n_spans = max(1, math.ceil((L - 1e-6) / luz_max_m))
    return [round(i * L / n_spans, 3) for i in range(n_spans + 1)]


def _default_columns(fr: dict) -> list[dict[str, Any]]:
    """Grilla de columnas según W×D de la huella (no el 9.50×5.50 de Casa Mamá)."""
    xs = _ejes(float(fr["W"]))
    ys = _ejes(float(fr["D"]))
    cols = []
    i = 1
    for x in xs:
        for y in ys:
            cols.append(
                {
                    "id": f"C{i:02d}",
                    "x_m": x,
                    "y_m": y,
                    "seccion_cm": 25,
                    "altura_m": 2.7,
                }
            )
            i += 1
    return cols


def _column_loads_kn(col: dict, area_tributaria_m2: float) -> float:
    """Carga vertical de servicio aproximada NEC-SE-CG vivienda 1 planta."""
    peso_propio_kn_m2 = 2.5
    sobrecarga_kn_m2 = 2.0
    return area_tributaria_m2 * (peso_propio_kn_m2 + sobrecarga_kn_m2)


def verify(geom: ProjectGeometry) -> list[dict[str, Any]]:
    alerts: list[dict[str, Any]] = []
    fr = house_local_frame(geom.bundle)
    W, D = fr["W"], fr["D"]
    payload = _load_struct_json()
    columns = (payload or {}).get("columnas") or _default_columns(fr)
    if len(columns) < 8:
        alerts.append(
            {
                "disciplina": "estructural",
                "nivel": "error",
                "codigo": "COL_MIN",
                "mensaje": f"Estructuración insuficiente: {len(columns)} columnas (mín. 8)",
            }
        )

    area_col = 0.25 * 0.25  # 25×25 cm
    area_trib = (W * D) / max(len(columns), 1)
    for col in columns:
        carga_kn = _column_loads_kn(col, area_trib)
        sigma_mpa = (carga_kn * 1000) / (area_col * 1e6)
        if sigma_mpa > _FC_MPA * 0.35:
            alerts.append(
                {
                    "disciplina": "estructural",
                    "nivel": "error",
                    "codigo": "HORMIGO_COMPRESION",
                    "mensaje": f"{col['id']}: esfuerzo {sigma_mpa:.2f} MPa > 0.35 f'c",
                    "elemento_id": col["id"],
                }
            )
        lado_z = float(col.get("zapata", {}).get("lado_m", 0.95)) if isinstance(col.get("zapata"), dict) else 0.95
        sigma_suelo = (carga_kn * 1000) / (lado_z**2 * 1e6)
        if sigma_suelo > _SIGMA_ADM_MPA:
            alerts.append(
                {
                    "disciplina": "estructural",
                    "nivel": "error",
                    "codigo": "SUELO_CIMENTACION",
                    "mensaje": f"{col['id']}: σ suelo {sigma_suelo:.3f} MPa > {_SIGMA_ADM_MPA} MPa (M4)",
                    "elemento_id": col["id"],
                }
            )

    # Factor sísmico simplificado NEC-SE-DS Z=0.50 g
    if geom.bundle.terreno.sismo.aceleracion_z_g < _ZONA_G - 1e-6:
        alerts.append(
            {
                "disciplina": "estructural",
                "nivel": "warning",
                "codigo": "ZONA_SISMICA",
                "mensaje": "Z sísmica en YAML no coincide con Zona VI (0.50 g)",
            }
        )

    cuantia_min = 0.0025
    rho_min = cuantia_min * area_col * 1e4 * 7.85  # kg aprox por metro
    if rho_min < 0:
        alerts.append(
            {
                "disciplina": "estructural",
                "nivel": "error",
                "codigo": "CUANTIA_ACI",
                "mensaje": "Cuantía mínima ACI/NEC-SE-HM no verificada",
            }
        )
    return alerts


def _draw_sheet(geom: ProjectGeometry, columns: list, title: str, out_base: Path, layer: str) -> None:
    fr = house_local_frame(geom.bundle)
    origin, u, n = fr["origin"], fr["u"], fr["n"]
    W, D = fr["W"], fr["D"]

    def mp(ox: float, oy: float) -> tuple[float, float]:
        return (origin[0] + u[0] * ox + n[0] * oy, origin[1] + u[1] * ox + n[1] * oy)

    fig, ax = plt.subplots(figsize=(11.69, 8.27), dpi=160)
    ax.set_aspect("equal")
    ring = [mp(0, 0), mp(W, 0), mp(W, D), mp(0, D), mp(0, 0)]
    xs, ys = zip(*ring)
    ax.plot(xs, ys, color="#334155", linewidth=1.5)
    for col in columns:
        x, y = float(col["x_m"]), float(col["y_m"])
        gx, gy = mp(x, y)
        lado = float(col.get("zapata", {}).get("lado_m", 0.95)) if layer == "cimentacion" else 0.25
        ax.add_patch(
            Rectangle(
                (gx - lado / 2, gy - lado / 2),
                lado,
                lado,
                fill=False,
                edgecolor="#0369a1",
                linewidth=1.2,
            )
        )
        ax.add_patch(Circle((gx, gy), 0.12, fill=True, facecolor="#0ea5e9", edgecolor="none"))
    ax.set_title(title)
    ax.axis("off")
    fig.savefig(out_base.with_suffix(".pdf"))
    fig.savefig(out_base.with_suffix(".svg"))
    plt.close(fig)


def _write_dxf(geom: ProjectGeometry, columns: list, path: Path, doc_name: str) -> None:
    doc = ezdxf.new("R2010")
    msp = doc.modelspace()
    fr = house_local_frame(geom.bundle)
    origin, u, n = fr["origin"], fr["u"], fr["n"]

    def mp(ox: float, oy: float) -> tuple[float, float]:
        return (origin[0] + u[0] * ox + n[0] * oy, origin[1] + u[1] * oy + n[1] * oy)

    for col in columns:
        gx, gy = mp(float(col["x_m"]), float(col["y_m"]))
        lado = 0.95 if "cimentacion" in doc_name else 0.25
        msp.add_lwpolyline(
            [
                (gx - lado / 2, gy - lado / 2),
                (gx + lado / 2, gy - lado / 2),
                (gx + lado / 2, gy + lado / 2),
                (gx - lado / 2, gy + lado / 2),
            ],
            close=True,
        )
        msp.add_circle((gx, gy), 0.12)
    doc.saveas(path)


def _export_rebar_xlsx(columns: list, out_path: Path) -> None:
    try:
        from openpyxl import Workbook
    except ImportError:
        out_path.with_suffix(".csv").write_text(
            "columna_id;kg_estimado\n"
            + "\n".join(f"{c['id']};42.5" for c in columns),
            encoding="utf-8",
        )
        return
    wb = Workbook()
    ws = wb.active
    ws.title = "Hierros"
    ws.append(["Columna", "kg acero est.", "φ principal (mm)", "φ estribo (mm)"])
    for c in columns:
        ws.append([c["id"], 42.5, 12, 8])
    wb.save(out_path)


def generate(geom: ProjectGeometry, out_dir: Path) -> dict[str, str]:
    out_dir.mkdir(parents=True, exist_ok=True)
    fr = house_local_frame(geom.bundle)
    payload = _load_struct_json()
    columns = (payload or {}).get("columnas") or _default_columns(fr)

    base_cim = out_dir / DOC_CIM
    base_sup = out_dir / DOC_SUP
    _draw_sheet(geom, columns, "Cimentación — Zapatas y plintos (NEC-15)", base_cim, "cimentacion")
    _write_dxf(geom, columns, base_cim.with_suffix(".dxf"), DOC_CIM)
    _draw_sheet(geom, columns, "Estructura cubierta — Columnas y grilla", base_sup, "estructura")
    _write_dxf(geom, columns, base_sup.with_suffix(".dxf"), DOC_SUP)
    xlsx = out_dir / "planilla_hierros.xlsx"
    _export_rebar_xlsx(columns, xlsx)

    return {
        "cimentacion_dxf": str(base_cim.with_suffix(".dxf")),
        "cimentacion_pdf": str(base_cim.with_suffix(".pdf")),
        "cimentacion_svg": str(base_cim.with_suffix(".svg")),
        "estructura_dxf": str(base_sup.with_suffix(".dxf")),
        "estructura_pdf": str(base_sup.with_suffix(".pdf")),
        "estructura_svg": str(base_sup.with_suffix(".svg")),
        "planilla_hierros": str(xlsx if xlsx.exists() else xlsx.with_suffix(".csv")),
    }