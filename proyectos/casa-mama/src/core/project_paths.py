"""Raíz de datos del proyecto activo (plantilla o clon).

El código (src/scripts) vive siempre en el bundle git. Config, data y
artefactos salen de CASA_MAMA_PROJECT_ROOT cuando el VPS atiende un clon.
"""

from __future__ import annotations

import os
from pathlib import Path

CODE_ROOT = Path(__file__).resolve().parents[2]


def project_root() -> Path:
    env = os.environ.get("CASA_MAMA_PROJECT_ROOT", "").strip()
    if env:
        return Path(env)
    root = os.environ.get("CASA_MAMA_ROOT", "").strip()
    if root:
        return Path(root)
    return CODE_ROOT


def config_dir() -> Path:
    return project_root() / "config"


def data_dir() -> Path:
    env = os.environ.get("CASA_MAMA_DATA_DIR", "").strip()
    if env:
        return Path(env)
    return project_root() / "data"


def output_dir() -> Path:
    return project_root() / "output"


def public_dir() -> Path:
    env = os.environ.get("CASA_MAMA_PUBLIC_DIR", "").strip()
    if env:
        return Path(env)
    bundled = CODE_ROOT.parent.parent / "public" / "casa-mama"
    return bundled
