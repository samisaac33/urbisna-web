"""API HTTP del motor Casa Mamá para VPS (Vercel → apply/verify/build)."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from paths_server import ROOT
from projects_server import (
    CreateProjectBody,
    ProjectPaths,
    clone_from_template,
    list_projects,
    resolve_project,
)
from snapshots_server import create_snapshot, list_snapshots, restore_snapshot

app = FastAPI(title="Casa Mamá Studio API", version="1.1.0")

STUDIO_SECRET = os.environ.get("STUDIO_API_SECRET", "")


def require_secret(x_studio_secret: str | None = Header(default=None, alias="X-Studio-Secret")) -> None:
    if not STUDIO_SECRET:
        raise HTTPException(503, "STUDIO_API_SECRET no configurado en el servidor")
    if not x_studio_secret or x_studio_secret != STUDIO_SECRET:
        raise HTTPException(401, "No autorizado")


def bind_project(
    x_studio_project: str | None = Header(default=None, alias="X-Studio-Project"),
) -> ProjectPaths:
    slug = (x_studio_project or "casa-mama").strip().lower() or "casa-mama"
    try:
        return resolve_project(slug)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    except FileNotFoundError:
        raise HTTPException(404, "Proyecto no encontrado") from None


def _cli(paths: ProjectPaths, *extra: str) -> dict:
    script = ROOT / "scripts" / "studio_cli.py"
    env = os.environ.copy()
    env["PYTHONPATH"] = str(ROOT / "src")
    env.update(paths.cli_env())
    proc = subprocess.run(
        [sys.executable, str(script), *extra],
        cwd=str(ROOT),
        env=env,
        capture_output=True,
        text=True,
        timeout=600,
    )
    if proc.returncode != 0 and proc.stdout.strip() == "":
        raise HTTPException(500, proc.stderr.strip() or f"CLI falló ({proc.returncode})")
    line = proc.stdout.strip().split("\n")[-1] if proc.stdout.strip() else "{}"
    try:
        return json.loads(line)
    except json.JSONDecodeError as e:
        raise HTTPException(500, f"Salida CLI inválida: {e}") from e


@app.get("/health")
def health() -> dict:
    return {"ok": True, "root": str(ROOT)}


@app.get("/v1/projects", dependencies=[Depends(require_secret)])
def projects_get() -> dict:
    return {"projects": list_projects()}


@app.post("/v1/projects", dependencies=[Depends(require_secret)])
def projects_post(body: CreateProjectBody) -> dict:
    try:
        return clone_from_template(body.name, body.slug)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    except FileExistsError:
        raise HTTPException(409, "Ya existe un proyecto con ese slug") from None


class LoteVertex(BaseModel):
    lat: float
    lon: float


class LoteBody(BaseModel):
    name: str = "Proyecto"
    vertices: list[LoteVertex]
    retiros: dict = Field(default_factory=dict)
    program: dict | None = None
    frente_edge: int | None = None
    frente2_edge: int | None = None
    huella: dict | None = None
    implant_draft: bool = False


@app.get("/v1/lote", dependencies=[Depends(require_secret)])
def lote_get(paths: ProjectPaths = Depends(bind_project)) -> dict:
    import yaml

    terreno_path = paths.root / "config" / "terreno.yaml"
    gps: list[dict] = []
    frente = None
    retiros_out = None
    if terreno_path.is_file():
        data = yaml.safe_load(terreno_path.read_text(encoding="utf-8")) or {}
        td = data.get("terreno") or {}
        gps = td.get("vertices_gps") or []
        if td.get("frente_desde_id"):
            frente = {
                "desde_id": td.get("frente_desde_id"),
                "hasta_id": td.get("frente_hasta_id"),
                "desde2_id": td.get("frente2_desde_id"),
                "hasta2_id": td.get("frente2_hasta_id"),
            }
        raw_r = data.get("retiros") or {}
        if raw_r:
            retiros_out = {
                "frontal_m": raw_r.get("sur_frente_m"),
                "lateral_m": raw_r.get("oeste_frente_m"),
                "posterior_m": raw_r.get("norte_posterior_m"),
            }
    program = None
    prog_path = paths.data / "programa.json"
    if prog_path.is_file():
        program = json.loads(prog_path.read_text(encoding="utf-8"))
    return {
        "vertices": gps,
        "program": program,
        "name": paths.name,
        "frente": frente,
        "retiros": retiros_out,
    }


@app.post("/v1/lote", dependencies=[Depends(require_secret)])
def lote_post(body: LoteBody, paths: ProjectPaths = Depends(bind_project)) -> dict:
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
        json.dump(body.model_dump(), f, ensure_ascii=False)
        path = f.name
    try:
        return _cli(paths, "lote", "--json", path)
    finally:
        Path(path).unlink(missing_ok=True)


@app.post("/v1/verify", dependencies=[Depends(require_secret)])
def verify(paths: ProjectPaths = Depends(bind_project)) -> dict:
    return _cli(paths, "verify")


class ApplyBody(BaseModel):
    discipline: str
    payload: dict = Field(default_factory=dict)


@app.post("/v1/apply", dependencies=[Depends(require_secret)])
def apply(body: ApplyBody, paths: ProjectPaths = Depends(bind_project)) -> dict:
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
        json.dump(body.payload, f, ensure_ascii=False)
        path = f.name
    try:
        return _cli(paths, "apply", "--discipline", body.discipline, "--json", path)
    finally:
        Path(path).unlink(missing_ok=True)


class BuildBody(BaseModel):
    scope: str = "all"


@app.post("/v1/build", dependencies=[Depends(require_secret)])
def build(body: BuildBody, paths: ProjectPaths = Depends(bind_project)) -> dict:
    return _cli(paths, "build", "--scope", body.scope)


class SnapshotCreate(BaseModel):
    discipline: str
    label: str | None = None


@app.get("/v1/snapshots", dependencies=[Depends(require_secret)])
def snapshots_list(paths: ProjectPaths = Depends(bind_project)) -> dict:
    return {"snapshots": list_snapshots(paths)}


@app.post("/v1/snapshots", dependencies=[Depends(require_secret)])
def snapshots_create(
    body: SnapshotCreate, paths: ProjectPaths = Depends(bind_project)
) -> dict:
    return create_snapshot(paths, body.discipline, body.label)


class SnapshotRestore(BaseModel):
    snapshot_id: str


@app.post("/v1/snapshots/restore", dependencies=[Depends(require_secret)])
def snapshots_restore(
    body: SnapshotRestore, paths: ProjectPaths = Depends(bind_project)
) -> dict:
    try:
        restore_snapshot(paths, body.snapshot_id)
    except FileNotFoundError as e:
        raise HTTPException(404, str(e)) from e
    return {"ok": True, "snapshotId": body.snapshot_id}


class DraftApplyBody(BaseModel):
    payload: dict = Field(default_factory=dict)


@app.get("/v1/draft/arquitectura/status", dependencies=[Depends(require_secret)])
def draft_arch_status(paths: ProjectPaths = Depends(bind_project)) -> dict:
    return _cli(paths, "draft-arch", "status")


@app.post("/v1/draft/arquitectura/apply", dependencies=[Depends(require_secret)])
def draft_arch_apply(
    body: DraftApplyBody, paths: ProjectPaths = Depends(bind_project)
) -> dict:
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
        json.dump(body.payload, f, ensure_ascii=False)
        path = f.name
    try:
        result = _cli(paths, "draft-arch", "apply", "--json", path)
    except HTTPException as e:
        if e.status_code == 500:
            raise HTTPException(400, e.detail) from e
        raise
    finally:
        Path(path).unlink(missing_ok=True)
    return result


@app.post("/v1/draft/arquitectura/build", dependencies=[Depends(require_secret)])
def draft_arch_build(paths: ProjectPaths = Depends(bind_project)) -> dict:
    result = _cli(paths, "draft-arch", "build")
    if not result.get("ok", True) and "error" in result:
        raise HTTPException(404, result["error"])
    return result


@app.post("/v1/draft/arquitectura/verify", dependencies=[Depends(require_secret)])
def draft_arch_verify(paths: ProjectPaths = Depends(bind_project)) -> dict:
    return _cli(paths, "draft-arch", "verify")


@app.post("/v1/draft/arquitectura/pack", dependencies=[Depends(require_secret)])
def draft_arch_pack(paths: ProjectPaths = Depends(bind_project)) -> dict:
    result = _cli(paths, "draft-arch", "pack")
    if result.get("ok") is False:
        raise HTTPException(400, result.get("error", "No se pudo empaquetar el kickoff"))
    return result


@app.post("/v1/draft/arquitectura/promote", dependencies=[Depends(require_secret)])
def draft_arch_promote(paths: ProjectPaths = Depends(bind_project)) -> dict:
    result = _cli(paths, "draft-arch", "promote")
    if result.get("ok") is False:
        raise HTTPException(404, result.get("error", "Borrador no encontrado"))
    _cli(paths, "build", "--scope", "all")
    return {"ok": True}


@app.delete("/v1/draft/arquitectura", dependencies=[Depends(require_secret)])
def draft_arch_discard(paths: ProjectPaths = Depends(bind_project)) -> dict:
    return _cli(paths, "draft-arch", "discard")


@app.get("/v1/artifacts/{file_path:path}", dependencies=[Depends(require_secret)])
def artifacts(file_path: str, paths: ProjectPaths = Depends(bind_project)):
    if ".." in file_path or file_path.startswith("/"):
        raise HTTPException(400, "Ruta no válida")
    if file_path.startswith("drafts/arquitectura/"):
        rel = file_path.removeprefix("drafts/arquitectura/")
        draft_file = paths.data / "draft_arquitectura" / "output" / rel
        if draft_file.is_file():
            return FileResponse(draft_file)
        raise HTTPException(404, "Archivo de borrador no encontrado")
    full = paths.public / file_path
    if not full.is_file() and paths.slug == "casa-mama":
        bundle = Path("/app/public/casa-mama") / file_path
        full = bundle if bundle.is_file() else full
    if not full.is_file():
        raise HTTPException(404, "Archivo no encontrado")
    return FileResponse(full)
