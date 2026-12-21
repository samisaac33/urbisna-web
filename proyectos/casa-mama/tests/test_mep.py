"""Pruebas MEP eléctrico e hidrosanitario."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
sys.path.insert(0, str(SRC))

from core.geometry import ProjectGeometry  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules import mep  # noqa: E402


@pytest.fixture
def geom() -> ProjectGeometry:
    return ProjectGeometry(ProjectBundle.load(ROOT / "config"))


def test_genera_planos_mep(geom: ProjectGeometry, tmp_path: Path) -> None:
    out = mep.generate(geom, tmp_path)
    assert Path(out["electrico_pdf"]).is_file()
    assert Path(out["hidrosanitario_svg"]).is_file()


def test_caida_tension_bajo_limite_circuito_default(geom: ProjectGeometry) -> None:
    alerts = mep.verify_electrico(geom)
    caida = [a for a in alerts if a.get("codigo") == "CAIDA_TENSION"]
    assert len(caida) == 0