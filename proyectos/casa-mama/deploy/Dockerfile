FROM python:3.12-bookworm

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    gdal-bin \
    libgeos-dev \
    libproj-dev \
    && rm -rf /var/lib/apt/lists/*

COPY proyectos/casa-mama/requirements.txt /tmp/casa-mama-reqs.txt
COPY proyectos/casa-mama/studio_server/requirements.txt /tmp/studio-reqs.txt
RUN pip install --no-cache-dir -r /tmp/casa-mama-reqs.txt -r /tmp/studio-reqs.txt

COPY proyectos/casa-mama /app/proyectos/casa-mama
COPY public/casa-mama /app/public/casa-mama

ENV CASA_MAMA_ROOT=/app/proyectos/casa-mama
ENV CASA_MAMA_DATA_DIR=/data/casa-mama
ENV CASA_MAMA_PUBLIC_DIR=/data/casa-mama/public
ENV STUDIO_PROJECTS_DIR=/data/projects
ENV PYTHONUNBUFFERED=1

COPY proyectos/casa-mama/deploy/docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

EXPOSE 8080

ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8080", "--app-dir", "/app/proyectos/casa-mama/studio_server"]