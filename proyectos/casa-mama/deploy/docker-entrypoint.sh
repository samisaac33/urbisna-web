#!/bin/sh
set -e
PUBLIC="${CASA_MAMA_PUBLIC_DIR:-/data/casa-mama/public}"
mkdir -p "$PUBLIC"
if [ -z "$(ls -A "$PUBLIC" 2>/dev/null)" ]; then
  echo "Sembrando artefactos iniciales en $PUBLIC"
  cp -a /app/public/casa-mama/. "$PUBLIC/" 2>/dev/null || true
fi
mkdir -p /data/casa-mama/snapshots
mkdir -p "${STUDIO_PROJECTS_DIR:-/data/projects}"
exec "$@"