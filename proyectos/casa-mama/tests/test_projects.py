import json
import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "studio_server"))

from projects_server import clone_from_template, list_projects, resolve_project, slugify  # noqa: E402


def test_slugify_acentos():
    assert slugify("Casa Mamá Norte") == "casa-mama-norte"


def test_clone_copies_yaml(tmp_path, monkeypatch):
    monkeypatch.setenv("CASA_MAMA_ROOT", str(ROOT))
    monkeypatch.setenv("STUDIO_PROJECTS_DIR", str(tmp_path / "projects"))
    monkeypatch.setenv("CASA_MAMA_BUNDLE_PUBLIC", str(tmp_path / "empty-public"))
    (tmp_path / "empty-public").mkdir()

    meta = clone_from_template("Lote El Sol", "lote-el-sol")
    assert meta["slug"] == "lote-el-sol"
    dest = tmp_path / "projects" / "lote-el-sol"
    assert (dest / "config" / "arquitectura.yaml").is_file()
    assert (dest / "config" / "terreno.yaml").is_file()
    assert json.loads((dest / "meta.json").read_text())["name"] == "Lote El Sol"

    paths = resolve_project("lote-el-sol")
    assert paths.root == dest
    slugs = {p["slug"] for p in list_projects()}
    assert slugs >= {"casa-mama", "lote-el-sol"}

    with pytest.raises(FileExistsError):
        clone_from_template("Otra", "lote-el-sol")
