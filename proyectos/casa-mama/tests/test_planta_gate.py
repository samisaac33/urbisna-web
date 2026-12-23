"""La puerta de programa rechaza plantas incompletas."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from core.geometry import ProjectGeometry  # noqa: E402
from core.kickoff_implant import apply_mapped_to_yaml, map_program_from_kickoff  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules.planta_gate import verify  # noqa: E402
from test_kickoff_implant import PROGRAM_4, _huella_rect, _seed_project  # noqa: E402


def test_gate_acepta_packing_cuatro_dorm(tmp_path, monkeypatch):
    _seed_project(tmp_path, monkeypatch, program=PROGRAM_4)
    bundle = ProjectBundle.load(tmp_path / "config")
    huella = _huella_rect(bundle, 8.8, 15.2)
    mapped = map_program_from_kickoff(bundle, program=PROGRAM_4, huella=huella)
    apply_mapped_to_yaml(mapped, tmp_path / "config" / "arquitectura.yaml", PROGRAM_4)
    geom = ProjectGeometry(ProjectBundle.load(tmp_path / "config"))
    codes = {a["codigo"] for a in verify(geom)}
    assert "PROGRAMA_DORMITORIOS" not in codes
    assert "PROGRAMA_BANOS" not in codes
    assert "PROGRAMA_HUELLA" not in codes
    ids = {a.id for a, _ in geom.ambientes_cubiertos}
    assert {"dormitorio_master", "dormitorio_2", "dormitorio_3", "dormitorio_4"} <= ids


def test_gate_rechaza_un_solo_dormitorio(tmp_path, monkeypatch):
    _seed_project(tmp_path, monkeypatch, program=PROGRAM_4)
    bundle = ProjectBundle.load(tmp_path / "config")
    huella = _huella_rect(bundle, 8.8, 15.2)
    mapped = map_program_from_kickoff(bundle, program=PROGRAM_4, huella=huella)
    mapped["ambientes"] = [
        a
        for a in mapped["ambientes"]
        if a["id"] in {"sala_comedor", "cocina", "pasillo", "dormitorio_master", "bano_social"}
    ]
    apply_mapped_to_yaml(mapped, tmp_path / "config" / "arquitectura.yaml", PROGRAM_4)
    geom = ProjectGeometry(ProjectBundle.load(tmp_path / "config"))
    codes = {a["codigo"] for a in verify(geom)}
    assert "PROGRAMA_DORMITORIOS" in codes
    assert "PROGRAMA_BANOS" in codes
    assert "PROGRAMA_HUELLA" in codes
