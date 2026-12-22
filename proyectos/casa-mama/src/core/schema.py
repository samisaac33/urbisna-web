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


class ChaflanEsquina(BaseModel):
    vertice_id: int
    radio_m: float
    nota: str = ""


class IprusGad(BaseModel):
    clave_predial: str
    fecha_generacion: str
    uso_suelo_general: str
    lote_minimo_m2: float
    frente_minimo_m: float
    tipologia_ocupacion: str
    altura_max_pisos: int
    altura_basica_pisos: int
    utm_wgs84_zona: str
    utm_x: float
    utm_y: float
    riesgo_inundacion_nivel: int
    riesgo_inundacion_etiqueta: str
    riesgo_inundacion_pct: float
    condicion_riesgo: str
    microzona_sismica: str
    suelo_microzona: str
    vs30_rango_m_s: str
    estudio_suelo_requerido: bool = True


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
    chaflanes: list[ChaflanEsquina] = Field(default_factory=list)
    frente_desde_id: int | None = None
    frente_hasta_id: int | None = None
    frente2_desde_id: int | None = None
    frente2_hasta_id: int | None = None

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
    iprus: IprusGad | None = None


class Ambiente(BaseModel):
    id: str
    nombre: str
    tipo: Literal["habitacion", "social", "servicio", "exterior"]
    vertices_m: list[tuple[float, float]]
    cubierta: str | bool | None = None

    @field_validator("vertices_m", mode="before")
    @classmethod
    def _pairs(cls, v: list) -> list[tuple[float, float]]:
        return [tuple(float(x) for x in p) for p in v]


class Vano(BaseModel):
    id: str
    muro: str
    posicion_m: tuple[float, float]
    hasta_m: tuple[float, float] | None = None
    sentido_apertura_m: tuple[float, float] | None = None
    ancho_m: float
    tipo: Literal["puerta", "ventana", "paso"]
    subtipo: Literal["batiente", "corredizo", "peatonal", "ventana", "ventana_alta", "hueco"] | None = None
    giro: Literal["izquierda", "derecha"] | None = None

    @field_validator("posicion_m", mode="before")
    @classmethod
    def _pair(cls, v: list) -> tuple[float, float]:
        return tuple(float(x) for x in v)

    @field_validator("hasta_m", "sentido_apertura_m", mode="before")
    @classmethod
    def _opt_pair(cls, v: list | None) -> tuple[float, float] | None:
        if v is None:
            return None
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
    aguas: int = 1
    pendiente_pct: float
    direccion_caida: str = "posterior_4_3"
    lado_alto: str = "frente_2_1"
    altura_libre_cielo_m: float = 2.55
    altura_bajo_estructura_lado_bajo_m: float = 2.70
    altura_bajo_estructura_lado_alto_m: float = 3.47
    plenum_min_m: float = 0.15
    alero_frontal_m: float = 0.80
    alero_posterior_m: float = 0.45
    alero_lateral_oeste_m: float = 0.40
    alero_lateral_este_m: float = 0.15
    cielo_raso: str = "gypsum_toda_la_vivienda"
    cumbrera_eje_x_m: float | None = None
    nota: str = ""


class AcabadosSpec(BaseModel):
    nivel_constructivo: str = "optimizado_viabilidad"
    cielo_raso: str = (
        "Cielo raso horizontal de gypsum en toda la vivienda "
        "(sala-comedor, dormitorio máster, vestidor, cocina, baño máster y baño social) "
        "a h = 2.55 m"
    )
    cielo_raso_alcance: Literal["toda_la_vivienda", "solo_humedos"] = "toda_la_vivienda"
    pisos_interiores: str = "Cerámica económica formato medio (45×45 cm) con rodapiés"
    muros_humedos: str = "Cerámica hasta h = 2.20 m en zonas húmedas de ambos baños"
    muros_interiores: str = "Enlucido paleteado, empaste y pintura látex lavable"
    puertas_ventanas: str = (
        "Puertas interiores MDF/madera económica batientes; "
        "ventanas aluminio serie económica vidrio claro"
    )
    porton_vehicular: str = (
        "Portón metálico corredizo 5.40 m con motor eléctrico desde el inicio"
    )
    cerramiento_medianeras: str = (
        "Uso de los 2 cerramientos linderantes existentes (4→3 y 3→2): "
        "limpieza, resane, enlucido/impermeabilización y pintura (sin muro nuevo)"
    )
    cerramiento_frentes_calle: str = (
        "Cerramiento nuevo de bloque h = 2.20 m con pilares, enlucido y pintura "
        "en frentes viales (2→1 y 1→4)"
    )
    agua_residual: str = (
        "Desagüe domiciliario conectado a red municipal de alcantarillado "
        "(sin pozo séptico)"
    )
    nota: str = ""


class KickoffPrograma(BaseModel):
    habitaciones: int = 0
    banos: int = 0
    area_objetivo_m2: float | None = None
    implantados_habitaciones: int = 0
    implantados_banos: int = 0


class PlanoConfig(BaseModel):
    mostrar_edificacion: bool = True
    escala: str = "1:50"
    nota: str = ""


class ImplantacionConfig(BaseModel):
    fachada_principal: str
    anclaje: str | None = None
    fachada_ancho_m: float
    profundidad_edificio_m: float
    retiro_posterior_m: float | None = None
    retiro_oeste_m: float | None = None
    retiro_frontal_m: float | None = None
    retiro_este_m: float | None = None
    retiro_desde_esquina_p4_m: float | None = None
    retiro_desde_frente_largo_m: float | None = None
    retiro_desde_frente_corto_m: float | None = None
    offset_desde_v2_m: float | None = None
    offset_centrado_frente_m: float | None = None
    acceso_vehicular: str | None = None
    estacionamiento: str | None = None


class ArquitecturaConfig(BaseModel):
    plano: PlanoConfig = Field(default_factory=PlanoConfig)
    implantacion: ImplantacionConfig | None = None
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
    acabados: AcabadosSpec = Field(default_factory=AcabadosSpec)
    kickoff_programa: KickoffPrograma | None = None

    @property
    def huella_vertices_m(self) -> list[tuple[float, float]]:
        raw = self.edificacion["huella_vertices_m"]
        return [tuple(float(x) for x in p) for p in raw]


class ProjectBundle(BaseModel):
    terreno: TerrenoConfig
    arquitectura: ArquitecturaConfig

    @classmethod
    def load(cls, config_dir: Path | None = None) -> ProjectBundle:
        from core.project_paths import config_dir as default_config_dir

        base = config_dir or default_config_dir()
        with (base / "terreno.yaml").open(encoding="utf-8") as f:
            terreno = TerrenoConfig(**yaml.safe_load(f))
        with (base / "arquitectura.yaml").open(encoding="utf-8") as f:
            arq = ArquitecturaConfig(**yaml.safe_load(f))
        return cls(terreno=terreno, arquitectura=arq)