"""Fase 3 — Eléctrico NEC-SB-IE / CNEL EP e hidrosanitario Portoviejo."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import ezdxf
import matplotlib.pyplot as plt
import yaml

from core.geometry import ProjectGeometry
from core.implantacion import house_local_frame

DOC_EL = "EL01_electrico"
DOC_HS = "HS01_hidrosanitario"

# AWG estándar (mm² aprox) y resistencia Ω/km cobre 70°C
_AWG_MM2 = {
    14: 2.08,
    12: 3.31,
    10: 5.26,
    8: 8.37,
}
_AWG_R_OHM_KM = {14: 8.286, 12: 5.211, 10: 3.277, 8: 2.061}

_V_MAX_DROP_PCT = 3.0


def _state_path() -> Path:
    from core.project_paths import data_dir

    return data_dir() / "discipline_state.json"


def _load_discipline(key: str) -> dict | None:
    p = _state_path()
    if not p.is_file():
        return None
    st = json.loads(p.read_text(encoding="utf-8"))
    return st.get(key, {}).get("ultima_ia")


def apply_electrico_json(payload: dict) -> None:
    _persist("electrico", payload)


def apply_hidrosanitario_json(payload: dict) -> None:
    _persist("hidrosanitario", payload)


def _persist(key: str, payload: dict) -> None:
    p = _state_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    st = json.loads(p.read_text(encoding="utf-8")) if p.is_file() else {"version": 1}
    st.setdefault(key, {})["ultima_ia"] = payload
    p.write_text(json.dumps(st, ensure_ascii=False, indent=2), encoding="utf-8")
    from core.project_paths import config_dir

    cfg_path = config_dir() / "mep.yaml"
    with cfg_path.open(encoding="utf-8") as f:
        cfg = yaml.safe_load(f)
    cfg["estado"] = "activo"
    cfg.setdefault("diseno_ia", {})[key] = payload
    with cfg_path.open("w", encoding="utf-8") as f:
        yaml.dump(cfg, f, allow_unicode=True, sort_keys=False)


def _default_electric_points(fr: dict) -> list[dict[str, Any]]:
    amb_centers = [
        ("L_sala", "iluminacion", 6.0, 3.5, "sala_comedor", 120),
        ("T_cocina", "tomacorriente", 8.2, 4.0, "cocina", 120),
        ("T_cocina_220", "tomacorriente", 8.0, 4.8, "cocina", 220),
        ("L_master", "iluminacion", 1.8, 4.0, "dormitorio_master", 120),
        ("T_bomba", "tomacorriente", 13.0, 13.5, "exterior", 220),
    ]
    return [
        {
            "id": pid,
            "tipo": tipo,
            "x_m": x,
            "y_m": y,
            "ambiente_id": amb,
            "volts": v,
        }
        for pid, tipo, x, y, amb, v in amb_centers
    ]


def _default_sanitary() -> tuple[list[dict], list[dict]]:
    aparatos = [
        {"id": "WC_M", "tipo": "inodoro", "x_m": 2.5, "y_m": 1.0, "unidades_hunter": 4},
        {"id": "WC_S", "tipo": "inodoro", "x_m": 4.5, "y_m": 1.0, "unidades_hunter": 4},
        {"id": "LAV_M", "tipo": "lavamanos", "x_m": 3.3, "y_m": 1.5, "unidades_hunter": 1},
        {"id": "DUCHA_M", "tipo": "ducha", "x_m": 2.2, "y_m": 0.6, "unidades_hunter": 2},
        {"id": "FREG", "tipo": "fregadero", "x_m": 8.8, "y_m": 4.2, "unidades_hunter": 1.5},
    ]
    tuberias = [
        {
            "id": "AASS_1",
            "sistema": "AASS",
            "diametro_mm": 110,
            "pendiente_pct": 2.0,
            "ruta": [[2.5, 1.0], [2.5, 0.3], [1.0, 0.3]],
        },
        {
            "id": "AAPP_1",
            "sistema": "AAPP",
            "diametro_mm": 20,
            "pendiente_pct": 0.0,
            "ruta": [[13.0, 13.5], [8.8, 4.2]],
        },
    ]
    return aparatos, tuberias


def verify_electrico(geom: ProjectGeometry) -> list[dict[str, Any]]:
    alerts: list[dict[str, Any]] = []
    payload = _load_discipline("electrico")
    fr = house_local_frame(geom.bundle)
    puntos = (payload or {}).get("puntos") or _default_electric_points(fr)
    tabla = {p["id"]: p for p in puntos}
    circuitos = (payload or {}).get("circuitos") or [
        {"id": "C1", "puntos_ids": list(tabla.keys())[:3], "carga_w": 2400, "longitud_m": 28}
    ]

    for circ in circuitos:
        carga_w = float(circ.get("carga_w", sum(100 for _ in circ.get("puntos_ids", []))))
        volts = 120.0
        for pid in circ.get("puntos_ids", []):
            if pid in tabla and float(tabla[pid].get("volts", 120)) > 150:
                volts = 220.0
        i_a = carga_w / volts if volts else 0
        long_m = float(circ.get("longitud_m", 25))
        awg = 14 if i_a < 15 else 12 if i_a < 20 else 10
        r_ohm = _AWG_R_OHM_KM[awg] * (long_m / 1000) * 2  # ida y vuelta
        drop_v = i_a * r_ohm
        drop_pct = (drop_v / volts) * 100 if volts else 0
        if drop_pct > _V_MAX_DROP_PCT:
            alerts.append(
                {
                    "disciplina": "electrico",
                    "nivel": "error",
                    "codigo": "CAIDA_TENSION",
                    "mensaje": f"Circuito {circ['id']}: caída {drop_pct:.2f} % > {_V_MAX_DROP_PCT} % (AWG {awg})",
                    "elemento_id": circ["id"],
                }
            )
        if i_a > 20 and awg >= 12:
            alerts.append(
                {
                    "disciplina": "electrico",
                    "nivel": "warning",
                    "codigo": "PROTECCION_TERMICA",
                    "mensaje": f"Circuito {circ['id']}: revisar breaker para {i_a:.1f} A",
                }
            )
    return alerts


def verify_hidrosanitario(geom: ProjectGeometry) -> list[dict[str, Any]]:
    alerts: list[dict[str, Any]] = []
    payload = _load_discipline("hidrosanitario")
    aparatos, tuberias = _default_sanitary()
    if payload:
        aparatos = payload.get("aparatos") or aparatos
        tuberias = payload.get("tuberias") or tuberias

    uh_total = sum(float(a.get("unidades_hunter", 2)) for a in aparatos)
    if uh_total > 6 and not any(t.get("diametro_mm", 0) >= 25 for t in tuberias if t.get("sistema") == "AAPP"):
        alerts.append(
            {
                "disciplina": "hidrosanitario",
                "nivel": "warning",
                "codigo": "AAPP_DIAMETRO",
                "mensaje": f"UH={uh_total:.1f}: recomendar AAPP ≥ 25 mm",
            }
        )

    for tub in tuberias:
        if tub.get("sistema") == "AASS":
            pend = float(tub.get("pendiente_pct", 0))
            if pend < 2.0:
                alerts.append(
                    {
                        "disciplina": "hidrosanitario",
                        "nivel": "error",
                        "codigo": "PENDIENTE_AASS",
                        "mensaje": f"{tub['id']}: pendiente {pend} % < 2 %",
                        "elemento_id": tub["id"],
                    }
                )

    vol = float((payload or {}).get("cisterna", {}).get("volumen_m3", 3.0))
    if vol < 4.0:
        alerts.append(
            {
                "disciplina": "hidrosanitario",
                "nivel": "warning",
                "codigo": "CISTERNA_4M3",
                "mensaje": f"Cisterna {vol} m³ < 4 m³ recomendados en Portoviejo",
            }
        )
    return alerts


def _mp(fr: dict, ox: float, oy: float) -> tuple[float, float]:
    origin, u, n = fr["origin"], fr["u"], fr["n"]
    return (origin[0] + u[0] * ox + n[0] * oy, origin[1] + u[1] * ox + n[1] * oy)


def _render_plano(
    geom: ProjectGeometry,
    points: list,
    lines: list,
    title: str,
    out_base: Path,
) -> None:
    fr = house_local_frame(geom.bundle)
    W, D = fr["W"], fr["D"]
    ring = [_mp(fr, 0, 0), _mp(fr, W, 0), _mp(fr, W, D), _mp(fr, 0, D), _mp(fr, 0, 0)]
    fig, ax = plt.subplots(figsize=(11.69, 8.27), dpi=160)
    ax.set_aspect("equal")
    rx, ry = zip(*ring)
    ax.plot(rx, ry, color="#334155")
    for pt in points:
        gx, gy = _mp(fr, float(pt["x_m"]), float(pt["y_m"]))
        ax.scatter([gx], [gy], s=40, c="#f59e0b" if pt.get("tipo") == "tomacorriente" else "#22c55e")
        ax.text(gx + 0.1, gy + 0.1, pt["id"], fontsize=6)
    for ln in lines:
        ruta = ln.get("ruta") or []
        if len(ruta) < 2:
            continue
        xs = [_mp(fr, float(p[0]), float(p[1]))[0] for p in ruta]
        ys = [_mp(fr, float(p[0]), float(p[1]))[1] for p in ruta]
        ax.plot(xs, ys, color="#0284c7", linewidth=1.0)
    ax.set_title(title)
    ax.axis("off")
    fig.savefig(out_base.with_suffix(".pdf"))
    fig.savefig(out_base.with_suffix(".svg"))
    plt.close(fig)


def _write_dxf_points(geom: ProjectGeometry, points: list, path: Path) -> None:
    doc = ezdxf.new("R2010")
    msp = doc.modelspace()
    fr = house_local_frame(geom.bundle)
    for pt in points:
        gx, gy = _mp(fr, float(pt["x_m"]), float(pt["y_m"]))
        msp.add_circle((gx, gy), 0.15)
        msp.add_text(pt["id"], dxfattribs={"height": 0.12}).set_placement((gx + 0.2, gy + 0.2))
    doc.saveas(path)


def generate(geom: ProjectGeometry, out_dir: Path) -> dict[str, str]:
    out_dir.mkdir(parents=True, exist_ok=True)
    fr = house_local_frame(geom.bundle)
    elec = _load_discipline("electrico")
    hidro = _load_discipline("hidrosanitario")
    puntos = (elec or {}).get("puntos") or _default_electric_points(fr)
    aparatos, tuberias = _default_sanitary()
    if hidro:
        aparatos = hidro.get("aparatos") or aparatos
        tuberias = hidro.get("tuberias") or tuberias

    el_base = out_dir / DOC_EL
    hs_base = out_dir / DOC_HS
    _render_plano(geom, puntos, [], "Instalaciones eléctricas — Planta", el_base)
    _write_dxf_points(geom, puntos, el_base.with_suffix(".dxf"))
    _render_plano(geom, aparatos, tuberias, "Hidrosanitario — Planta + trazados", hs_base)
    _write_dxf_points(geom, aparatos, hs_base.with_suffix(".dxf"))

    return {
        "electrico_pdf": str(el_base.with_suffix(".pdf")),
        "electrico_svg": str(el_base.with_suffix(".svg")),
        "electrico_dxf": str(el_base.with_suffix(".dxf")),
        "hidrosanitario_pdf": str(hs_base.with_suffix(".pdf")),
        "hidrosanitario_svg": str(hs_base.with_suffix(".svg")),
        "hidrosanitario_dxf": str(hs_base.with_suffix(".dxf")),
    }