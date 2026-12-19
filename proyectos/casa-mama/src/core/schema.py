"""Pydantic schemas — single source of truth loaders for casa-mama YAML."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel, Field, field_validator


class ProyectoMeta(BaseModel):
    nombre: str
    ubicacion: str
    latitud: float
    longitud: float
    npt_sobre_rasante_m: float


class VerticeGps(BaseModel):
    id: int
    lat: float
    lon: float
    etiqueta: str = ""


class AristaLindero(BaseModel):
    desde_id: int
    hasta_id: int
    longitud_m: float
    lindero: str


class TerrenoPoligono(BaseModel):
    vertices_m: list[tuple[float, float]]
    area_esperada_m2: float
    frente_corto_m: float
    frente_largo_m: float
    orientacion_frente_corto: str
    orientacion_frente_largo: str
    vertices_gps: list[VerticeGps] = Field(default_factory=list)
    aristas: list[AristaLindero] = Field(default_factory=list)
    area_medida_gps_m2: float | None = None
    area_escritura_m2: float | None = None

    @field_validator("vertices_m", mode="before")
    @classmethod
    def _pairs(cls, v: list) -> list[tuple[float, float]]:
        return [tuple(float(x) for x in p) for p in v]


class Retiros(BaseModel):
    oeste_frente_m: float
    sur_frente_m: float
    este_colindancia_m: float
    norte_posterior_m: float
    observacion: str = ""


class Cerramiento(BaseModel):
    perimetro_ml: float
    frentes_esquineros_ml: float
    altura_m: float


class Sismo(BaseModel):
    norma: str
    zona: str
    aceleracion_z_g: float
    tipo_suelo: str


class TerrenoConfig(BaseModel):
    proyecto: ProyectoMeta
    terreno: TerrenoPoligono
    retiros: Retiros
    cerramiento: Cerramiento
    sismo: Sismo


class Ambiente(BaseModel):
    id: str
    nombre: str
    tipo: Literal["habitacion", "social", "servicio", "exterior"]
    vertices_m: list[tuple[float, float]]

    @field_validator("vertices_m", mode="before")
    @classmethod
    def _pairs(cls, v: list) -> list[tuple[float, float]]:
        return [tuple(float(x) for x in p) for p in v]


class Vano(BaseModel):
    id: str
    muro: str
    posicion_m: tuple[float, float]
    ancho_m: float
    tipo: Literal["puerta", "ventana"]
    giro: Literal["izquierda", "derecha"] | None = None

    @field_validator("posicion_m", mode="before")
    @classmethod
    def _pair(cls, v: list) -> tuple[float, float]:
        return tuple(float(x) for x in v)


class Cisterna(BaseModel):
    volumen_m3: float
    centro_m: tuple[float, float]
    profundidad_m: float

    @field_validator("centro_m", mode="before")
    @classmethod
    def _pair(cls, v: list) -> tuple[float, float]:
        return tuple(float(x) for x in v)


class Cubierta(BaseModel):
    tipo: str
    pendiente_pct: float
    cumbrera_eje_x_m: float


class PlanoConfig(BaseModel):
    mostrar_edificacion: bool = True
    escala: str = "1:50"
    nota: str = ""


class ArquitecturaConfig(BaseModel):
    plano: PlanoConfig = Field(default_factory=PlanoConfig)
    proyeccion_segundo_piso: bool = False
    altura_entrepiso_m: float
    espesor_muro_m: float
    alero_proteccion_so_m: float
    edificacion: dict
    ambientes: list[Ambiente]
    areas_exteriores: list[Ambiente]
    cisterna: Cisterna
    vanos: list[Vano]
    cubierta: Cubierta

    @property
    def huella_vertices_m(self) -> list[tuple[float, float]]:
        raw = self.edificacion["huella_vertices_m"]
        return [tuple(float(x) for x in p) for p in raw]


class ProjectBundle(BaseModel):
    terreno: TerrenoConfig
    arquitectura: ArquitecturaConfig

    @classmethod
    def load(cls, config_dir: Path | None = None) -> ProjectBundle:
        base = config_dir or Path(__file__).resolve().parents[2] / "config"
        with (base / "terreno.yaml").open(encoding="utf-8") as f:
            terreno = TerrenoConfig(**yaml.safe_load(f))
        with (base / "arquitectura.yaml").open(encoding="utf-8") as f:
            arq = ArquitecturaConfig(**yaml.safe_load(f))
        return cls(terreno=terreno, arquitectura=arq)