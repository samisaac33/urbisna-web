"""API HTTP del motor Casa Mamá para VPS (Vercel → apply/verify/build)."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field

from paths_server import PUBLIC, ROOT
from snapshots_server import create_snapshot, list_snapshots, restore_snapshot

sys.path.insert(0, str(ROOT / "src"))
from modules import draft_arquitectura  # noqa: E402

app = FastAPI(title="Casa Mamá Studio API", version="1.0.0")

STUDIO_SECRET = os.environ.get("STUDIO_API_SECRET", "")


def require_secret(x_studio_secret: str | None = Header(default=None, alias="X-Studio-Secret")) -> None:
    if not STUDIO_SECRET:
        raise HTTPException(503, "STUDIO_API_SECRET no configurado en el servidor")
    if not x_studio_secret or x_studio_secret != STUDIO_SECRET:
        raise HTTPException(401, "No autorizado")


def _cli(*extra: str) -> dict:
    script = ROOT / "scripts" / "studio_cli.py"
    env = os.environ.copy()
    env["PYTHONPATH"] = str(ROOT / "src")
    env["CASA_MAMA_PUBLIC_DIR"] = str(PUBLIC)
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


@app.post("/v1/verify", dependencies=[Depends(require_secret)])
def verify() -> dict:
    return _cli("verify")


class ApplyBody(BaseModel):
    discipline: str
    payload: dict = Field(default_factory=dict)


@app.post("/v1/apply", dependencies=[Depends(require_secret)])
def apply(body: ApplyBody) -> dict:
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
        json.dump(body.payload, f, ensure_ascii=False)
        path = f.name
    try:
        return _cli("apply", "--discipline", body.discipline, "--json", path)
    finally:
        Path(path).unlink(missing_ok=True)


class BuildBody(BaseModel):
    scope: str = "all"


@app.post("/v1/build", dependencies=[Depends(require_secret)])
def build(body: BuildBody) -> dict:
    return _cli("build", "--scope", body.scope)


class SnapshotCreate(BaseModel):
    discipline: str
    label: str | None = None


@app.get("/v1/snapshots", dependencies=[Depends(require_secret)])
def snapshots_list() -> dict:
    return {"snapshots": list_snapshots()}


@app.post("/v1/snapshots", dependencies=[Depends(require_secret)])
def snapshots_create(body: SnapshotCreate) -> dict:
    return create_snapshot(body.discipline, body.label)


class SnapshotRestore(BaseModel):
    snapshot_id: str


@app.post("/v1/snapshots/restore", dependencies=[Depends(require_secret)])
def snapshots_restore(body: SnapshotRestore) -> dict:
    try:
        restore_snapshot(body.snapshot_id)
    except FileNotFoundError as e:
        raise HTTPException(404, str(e)) from e
    return {"ok": True, "snapshotId": body.snapshot_id}


class DraftApplyBody(BaseModel):
    payload: dict = Field(default_factory=dict)


@app.get("/v1/draft/arquitectura/status", dependencies=[Depends(require_secret)])
def draft_arch_status() -> dict:
    return draft_arquitectura.draft_status()


@app.post("/v1/draft/arquitectura/apply", dependencies=[Depends(require_secret)])
def draft_arch_apply(body: DraftApplyBody) -> dict:
    try:
        draft_arquitectura.apply_draft_payload(body.payload)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    return {"ok": True}


@app.post("/v1/draft/arquitectura/build", dependencies=[Depends(require_secret)])
def draft_arch_build() -> dict:
    try:
        return draft_arquitectura.build_draft_a01()
    except FileNotFoundError as e:
        raise HTTPException(404, str(e)) from e


@app.post("/v1/draft/arquitectura/verify", dependencies=[Depends(require_secret)])
def draft_arch_verify() -> dict:
    return draft_arquitectura.verify_draft()


@app.post("/v1/draft/arquitectura/promote", dependencies=[Depends(require_secret)])
def draft_arch_promote() -> dict:
    try:
        draft_arquitectura.promote_draft_to_official()
    except FileNotFoundError as e:
        raise HTTPException(404, str(e)) from e
    _cli("build", "--scope", "all")
    return {"ok": True}


@app.delete("/v1/draft/arquitectura", dependencies=[Depends(require_secret)])
def draft_arch_discard() -> dict:
    draft_arquitectura.discard_draft()
    return {"ok": True}


@app.get("/v1/artifacts/{file_path:path}", dependencies=[Depends(require_secret)])
def artifacts(file_path: str):
    if ".." in file_path or file_path.startswith("/"):
        raise HTTPException(400, "Ruta no válida")
    if file_path.startswith("drafts/arquitectura/"):
        rel = file_path.removeprefix("drafts/arquitectura/")
        draft_file = draft_arquitectura.DRAFT_OUT / rel
        if draft_file.is_file():
            return FileResponse(draft_file)
        raise HTTPException(404, "Archivo de borrador no encontrado")
    full = PUBLIC / file_path
    if not full.is_file():
        bundle = Path("/app/public/casa-mama") / file_path
        full = bundle if bundle.is_file() else full
    if not full.is_file():
        raise HTTPException(404, "Archivo no encontrado")
    return FileResponse(full)