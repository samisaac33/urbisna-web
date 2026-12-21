"""Listado y clonación de proyectos de estudio (plantilla Casa Mamá)."""

from __future__ import annotations

import json
import os
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path

import yaml
from pydantic import BaseModel, Field

_DEFAULT_TEMPLATE = Path(__file__).resolve().parents[1]


def template_root() -> Path:
    return Path(os.environ.get("CASA_MAMA_ROOT", str(_DEFAULT_TEMPLATE)))


def projects_dir() -> Path:
    return Path(os.environ.get("STUDIO_PROJECTS_DIR", "/data/projects"))


def bundle_public() -> Path:
    return Path(os.environ.get("CASA_MAMA_BUNDLE_PUBLIC", "/app/public/casa-mama"))

SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
RESERVED = frozenset({"casa-mama", "estudio", "new", "api", "admin"})

CASA_MAMA_NAME = "Casa Mamá"


class ProjectPaths:
    __slots__ = ("slug", "name", "root", "data", "public")

    def __init__(self, slug: str, name: str, root: Path, data: Path, public: Path) -> None:
        self.slug = slug
        self.name = name
        self.root = root
        self.data = data
        self.public = public

    def cli_env(self) -> dict[str, str]:
        return {
            "CASA_MAMA_PROJECT_ROOT": str(self.root),
            "CASA_MAMA_DATA_DIR": str(self.data),
            "CASA_MAMA_PUBLIC_DIR": str(self.public),
        }


class CreateProjectBody(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    slug: str | None = Field(default=None, max_length=64)


def slugify(name: str) -> str:
    import unicodedata

    nfkd = unicodedata.normalize("NFKD", name)
    ascii_ = "".join(c for c in nfkd if not unicodedata.combining(c))
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_.lower()).strip("-")
    return (slug[:48] or "proyecto").strip("-")


def validate_slug(slug: str) -> str:
    s = slug.strip().lower()
    if not SLUG_RE.match(s) or s in RESERVED:
        raise ValueError("Slug no válido")
    return s


def casa_mama_paths() -> ProjectPaths:
    data = Path(os.environ.get("CASA_MAMA_DATA_DIR", "/data/casa-mama"))
    public = Path(os.environ.get("CASA_MAMA_PUBLIC_DIR", str(data / "public")))
    return ProjectPaths("casa-mama", CASA_MAMA_NAME, template_root(), data, public)


def _meta_of(folder: Path, slug: str) -> dict:
    meta_path = folder / "meta.json"
    if meta_path.is_file():
        try:
            return json.loads(meta_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            pass
    return {"slug": slug, "name": slug, "createdAt": None, "template": "casa-mama"}


def resolve_project(slug: str) -> ProjectPaths:
    s = (slug or "casa-mama").strip().lower() or "casa-mama"
    if s == "casa-mama":
        return casa_mama_paths()
    if not SLUG_RE.match(s):
        raise ValueError("Slug no válido")
    root = projects_dir() / s
    if not (root / "config" / "arquitectura.yaml").is_file():
        raise FileNotFoundError(s)
    meta = _meta_of(root, s)
    return ProjectPaths(
        s,
        str(meta.get("name") or s),
        root,
        root / "data",
        root / "public",
    )


def _cover_exists(public: Path) -> bool:
    return (public / "A01_planta_arquitectonica.png").is_file() or (
        public / "A01_planta_arquitectonica.svg"
    ).is_file()


def list_projects() -> list[dict]:
    cm = casa_mama_paths()
    items = [
        {
            "slug": "casa-mama",
            "name": CASA_MAMA_NAME,
            "createdAt": None,
            "template": True,
            "hasCover": _cover_exists(cm.public),
        }
    ]
    root_projects = projects_dir()
    if root_projects.is_dir():
        for d in sorted(root_projects.iterdir()):
            if not d.is_dir() or not (d / "config" / "arquitectura.yaml").is_file():
                continue
            meta = _meta_of(d, d.name)
            items.append(
                {
                    "slug": d.name,
                    "name": meta.get("name") or d.name,
                    "createdAt": meta.get("createdAt"),
                    "template": False,
                    "hasCover": _cover_exists(d / "public"),
                }
            )
    return items


def clone_from_template(name: str, slug: str | None) -> dict:
    clean_name = name.strip()
    if not clean_name:
        raise ValueError("Nombre vacío")
    s = validate_slug(slug.strip().lower() if slug else slugify(clean_name))
    dest = projects_dir() / s
    if dest.exists():
        raise FileExistsError(s)
    projects_dir().mkdir(parents=True, exist_ok=True)
    dest.mkdir()
    tpl = template_root()
    generic = tpl / "template"
    try:
        dest_cfg = dest / "config"
        dest_cfg.mkdir()
        for name in (
            "ai_pricing.json",
            "ai_system_prefix.md",
            "ai_instruction_refine_prefix.md",
            "apus_manabi.yaml",
            "estructura.yaml",
            "mep.yaml",
        ):
            src = tpl / "config" / name
            if src.is_file():
                shutil.copy2(src, dest_cfg / name)
        for yml in ("terreno.yaml", "arquitectura.yaml"):
            g = generic / yml
            src = g if g.is_file() else tpl / "config" / yml
            shutil.copy2(src, dest_cfg / yml)
        terreno_path = dest_cfg / "terreno.yaml"
        try:
            data = yaml.safe_load(terreno_path.read_text(encoding="utf-8")) or {}
            data.setdefault("proyecto", {})["nombre"] = clean_name
            terreno_path.write_text(
                yaml.dump(data, allow_unicode=True, sort_keys=False), encoding="utf-8"
            )
        except Exception:
            pass
        (dest / "data").mkdir()
        (dest / "public").mkdir()
        (dest / "output").mkdir()
        meta = {
            "slug": s,
            "name": clean_name,
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "template": "generic",
            "kickoff": True,
        }
        (dest / "meta.json").write_text(
            json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    except Exception:
        shutil.rmtree(dest, ignore_errors=True)
        raise
    return {**meta, "template": False, "kickoff": True, "hasCover": False}
