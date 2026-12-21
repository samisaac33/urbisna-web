# Desplegar motor Casa Mamá en VPS (Hetzner)

**DNS:** `studio.urbisna.com` → IP del VPS (registro A en Vercel Domains).

## 1. En el VPS (SSH como root)

```bash
apt-get update && apt-get install -y git docker.io docker-compose-plugin
systemctl enable --now docker
```

```bash
git clone https://github.com/samisaac33/urbisna-web.git
cd urbisna-web/proyectos/casa-mama/deploy
cp .env.example .env
nano .env   # STUDIO_API_SECRET + STUDIO_DOMAIN
```

Genera secreto (en tu PC o en el VPS):

```bash
openssl rand -hex 32
```

Pon el mismo valor en:

- VPS `.env` → `STUDIO_API_SECRET=...`
- Vercel → `CASA_MAMA_STUDIO_SECRET=...`

```bash
docker compose build
docker compose up -d
docker compose logs -f
```

Prueba:

```bash
curl -s https://studio.urbisna.com/health
```

## 2. En Vercel (proyecto urbisna-platform)

| Variable | Valor |
|----------|--------|
| `CASA_MAMA_STUDIO_API_URL` | `https://studio.urbisna.com` |
| `CASA_MAMA_STUDIO_SECRET` | mismo que `STUDIO_API_SECRET` |
| `GEMINI_API_KEY` | clave Google |

Redeploy **Production**.

## 3. Probar

`/admin/casa-mama` → Estudio IA → instrucción corta → no debe aparecer error de motor Python.

## Actualizar tras cambios en Git

```bash
cd urbisna-web && git pull
cd proyectos/casa-mama/deploy
docker compose build --no-cache studio
docker compose up -d
```