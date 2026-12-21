"""Pruebas módulo estructural NEC-15."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
sys.path.insert(0, str(SRC))

from core.geometry import ProjectGeometry  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules import estructura  # noqa: E402


@pytest.fixture
def geom() -> ProjectGeometry:
    return ProjectGeometry(ProjectBundle.load(ROOT / "config"))


def test_genera_artefactos_estructura(geom: ProjectGeometry, tmp_path: Path) -> None:
    out = estructura.generate(geom, tmp_path)
    assert Path(out["cimentacion_pdf"]).is_file()
    assert Path(out["estructura_dxf"]).is_file()


def test_verificacion_estructural_sin_alertas_criticas_grilla_default(geom: ProjectGeometry) -> None:
    alerts = estructura.verify(geom)
    errores = [a for a in alerts if a["nivel"] == "error"]
    assert len(errores) == 0