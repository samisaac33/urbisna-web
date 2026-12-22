from __future__ import annotations

import shutil
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from core.geometry import ProjectGeometry  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules import draft_arquitectura  # noqa: E402
from modules.ai_apply import apply_operaciones  # noqa: E402


def _kickoff_like_arq() -> dict:
    with (ROOT / "template" / "arquitectura.yaml").open(encoding="utf-8") as f:
        arq = yaml.safe_load(f)
    arq["plano"]["mostrar_edificacion"] = True
    arq["implantacion"] = {
        "fachada_principal": "frente_marcado_kickoff",
        "anclaje": "kickoff_huella",
        "fachada_ancho_m": 8.8,
        "profundidad_edificio_m": 15.2,
        "estacionamiento": "1 vehículo abierto",
    }
    arq["edificacion"] = {
        "huella_vertices_m": [[0, 0], [8, 0], [8, 6], [0, 6]],
    }
    arq["ambientes"] = [
        {
            "id": "sala_comedor",
            "nombre": "Sala",
            "tipo": "social",
            "vertices_m": [[1, 1], [5, 1], [5, 4], [1, 4]],
        },
        {
            "id": "dormitorio_master",
            "nombre": "Máster",
            "tipo": "habitacion",
            "vertices_m": [[5, 1], [7.5, 1], [7.5, 4], [5, 4]],
        },
    ]
    arq["areas_exteriores"] = [
        {
            "id": "estacionamiento_suv",
            "nombre": "SUV",
            "tipo": "exterior",
            "vertices_m": [[0, 6], [3, 6], [3, 8], [0, 8]],
        },
        {
            "id": "estacionamiento_compacto",
            "nombre": "Compacto",
            "tipo": "exterior",
            "vertices_m": [[3, 6], [6, 6], [6, 8], [3, 8]],
        },
    ]
    arq["vanos"] = []
    return arq


def test_cubrir_sin_implantacion_completa_no_invalida() -> None:
    arq = _kickoff_like_arq()
    arq["implantacion"] = None
    apply_operaciones(
        arq,
        [{"tipo": "cubrir_exteriores", "ids": ["estacionamiento_suv", "estacionamiento_compacto"]}],
    )
    assert arq.get("implantacion") is None


def test_apply_draft_payload_mantiene_kickoff_con_cubrir(tmp_path, monkeypatch):
    monkeypatch.setenv("CASA_MAMA_PROJECT_ROOT", str(tmp_path))
    monkeypatch.setenv("CASA_MAMA_DATA_DIR", str(tmp_path / "data"))
    cfg = tmp_path / "config"
    cfg.mkdir()
    shutil.copy2(ROOT / "config" / "terreno.yaml", cfg / "terreno.yaml")
    shutil.copy2(ROOT / "template" / "arquitectura.yaml", cfg / "arquitectura.yaml")

    draft_cfg = tmp_path / "data" / "draft_arquitectura" / "config"
    draft_cfg.mkdir(parents=True)
    shutil.copy2(ROOT / "config" / "terreno.yaml", draft_cfg / "terreno.yaml")
    shutil.copy2(ROOT / "config" / "arquitectura.yaml", draft_cfg / "arquitectura.yaml")

    draft_arquitectura.apply_draft_payload(
        {
            "accion": "test",
            "operaciones": [
                {
                    "tipo": "cubrir_exteriores",
                    "ids": ["estacionamiento_suv", "estacionamiento_compacto"],
                }
            ],
        }
    )

    bundle = ProjectBundle.load(draft_cfg)
    assert bundle.arquitectura.implantacion is not None
    assert bundle.arquitectura.implantacion.fachada_principal
    assert bundle.arquitectura.implantacion.fachada_ancho_m > 0
    geom = ProjectGeometry(bundle)
    assert len(geom.ambientes_cubiertos) >= 2