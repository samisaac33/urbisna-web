"""Coordinación luces NEC y cisterna al frente (cualquier lote)."""

from __future__ import annotations

import sys
from pathlib import Path

from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from core.geometry import ProjectGeometry  # noqa: E402
from core.kickoff_implant import map_program_from_kickoff, street_frame  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules.coordinacion import LUZ_MAX_M, _luz_libre_m, verify  # noqa: E402
from test_kickoff_implant import PROGRAM, _huella_rect, _seed_project  # noqa: E402


def test_luz_libre_detecta_vano_largo():
    assert _luz_libre_m(Polygon([(0, 0), (6.2, 0), (6.2, 3), (0, 3)])) > LUZ_MAX_M
    assert _luz_libre_m(Polygon([(0, 0), (3.5, 0), (3.5, 3), (0, 3)])) < LUZ_MAX_M


def test_cisterna_kickoff_hacia_frente(tmp_path, monkeypatch):
    _seed_project(tmp_path, monkeypatch)
    bundle = ProjectBundle.load(tmp_path / "config")
    huella = _huella_rect(bundle, 9.5, 6.5)
    mapped = map_program_from_kickoff(bundle, program=PROGRAM, huella=huella)
    cx, cy = mapped["cisterna_centro_m"]
    fr = street_frame(bundle)
    origin, t, n = fr["origin"], fr["T"], fr["N"]
    ns = [
        ((p[0] - origin[0]) * t[0] + (p[1] - origin[1]) * t[1],
         (p[0] - origin[0]) * n[0] + (p[1] - origin[1]) * n[1])
        for p in fr["lote"].exterior.coords
    ]
    n0, n1 = min(p[1] for p in ns), max(p[1] for p in ns)
    n_c = (cx - origin[0]) * n[0] + (cy - origin[1]) * n[1]
    frac = (n_c - n0) / max(n1 - n0, 0.5)
    assert frac <= 0.40, f"cisterna al {frac:.0%} de la profundidad (debe ir al frente)"


def test_verify_cisterna_fondo_alerta(tmp_path, monkeypatch):
    _seed_project(tmp_path, monkeypatch)
    bundle = ProjectBundle.load(tmp_path / "config")
    huella = _huella_rect(bundle, 9.5, 6.5)
    mapped = map_program_from_kickoff(bundle, program=PROGRAM, huella=huella)
    from core.kickoff_implant import apply_mapped_to_yaml

    apply_mapped_to_yaml(mapped, tmp_path / "config" / "arquitectura.yaml", PROGRAM)
    geom = ProjectGeometry(ProjectBundle.load(tmp_path / "config"))
    fr = street_frame(geom.bundle)
    origin, t, n = fr["origin"], fr["T"], fr["N"]
    ns = [
        ((p[0] - origin[0]) * n[0] + (p[1] - origin[1]) * n[1])
        for p in fr["lote"].exterior.coords
    ]
    n1 = max(ns)
    # Empujar cisterna al fondo del lote (eje N alto).
    geom.bundle.arquitectura.cisterna.centro_m = (
        origin[0] + n[0] * (n1 - 0.4),
        origin[1] + n[1] * (n1 - 0.4),
    )
    codes = {a["codigo"] for a in verify(geom)}
    assert "CISTERNA_FRENTE" in codes or "CISTERNA_FUERA_LOTE" in codes
