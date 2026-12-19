"""Shapely validation: linderos, retiros, ambientes, cuadro de áreas."""

from __future__ import annotations

from dataclasses import dataclass, field

from shapely.geometry import Polygon
from core.schema import Ambiente, ProjectBundle


@dataclass
class AreaRow:
    id: str
    nombre: str
    tipo: str
    area_m2: float


@dataclass
class ProjectGeometry:
    bundle: ProjectBundle
    lote: Polygon = field(init=False)
    zona_edificable: Polygon = field(init=False)
    huella: Polygon = field(init=False)
    ambientes_cubiertos: list[tuple[Ambiente, Polygon]] = field(default_factory=list)
    areas_exteriores: list[tuple[Ambiente, Polygon]] = field(default_factory=list)
    cuadro_areas: list[AreaRow] = field(default_factory=list)

    def __post_init__(self) -> None:
        self._build()

    def _build(self) -> None:
        t = self.bundle.terreno
        r = t.retiros
        verts = t.terreno.vertices_m
        self.lote = Polygon(verts)
        if not self.lote.is_valid:
            raise ValueError("Polígono de terreno inválido")

        area_lote = self.lote.area
        expected = t.terreno.area_esperada_m2
        if abs(area_lote - expected) > 0.05:
            raise ValueError(f"Área de terreno {area_lote:.2f} m² ≠ esperada {expected} m²")

        # Zona edificable: rectángulo interno por retiros (lote rectangular)
        x_min = r.oeste_frente_m
        x_max = t.terreno.vertices_m[1][0] - r.este_colindancia_m
        y_min = r.norte_posterior_m
        y_max = t.terreno.vertices_m[2][1] - r.sur_frente_m
        self.zona_edificable = Polygon(
            [(x_min, y_min), (x_max, y_min), (x_max, y_max), (x_min, y_max)]
        )

        arq = self.bundle.arquitectura
        self.huella = Polygon(arq.huella_vertices_m)
        if not self.huella.within(self.zona_edificable.buffer(1e-6)):
            raise ValueError("La huella edificada no cumple retiros / zona edificable")

        polys: list[Polygon] = []
        for amb in arq.ambientes:
            p = Polygon(amb.vertices_m)
            if not p.is_valid or p.area < 0.5:
                raise ValueError(f"Ambiente inválido: {amb.id}")
            if not p.within(self.huella.buffer(1e-6)):
                raise ValueError(f"Ambiente {amb.id} fuera de la huella")
            self.ambientes_cubiertos.append((amb, p))
            polys.append(p)

        ac = sum(p.area for p in polys)
        if not (65.0 <= ac <= 75.0):
            raise ValueError(f"Área cubierta por ambientes {ac:.2f} m² fuera de rango 65–75")

        for i, pi in enumerate(polys):
            for pj in polys[i + 1 :]:
                inter = pi.intersection(pj)
                if inter.area > 0.02:
                    raise ValueError(
                        f"Solapamiento entre ambientes ({inter.area:.2f} m²)"
                    )

        for amb in arq.areas_exteriores:
            p = Polygon(amb.vertices_m)
            if not p.within(self.lote.buffer(1e-6)):
                raise ValueError(f"Área exterior {amb.id} fuera del lote")
            self.areas_exteriores.append((amb, p))

        cubiertos = sum(p.area for _, p in self.ambientes_cubiertos)
        self.cuadro_areas = [
            AreaRow(a.id, a.nombre, a.tipo, round(p.area, 2))
            for a, p in self.ambientes_cubiertos
        ]
        self.cuadro_areas.append(
            AreaRow("total_cubierta", "Total área cubierta", "resumen", round(cubiertos, 2))
        )
        for a, p in self.areas_exteriores:
            self.cuadro_areas.append(
                AreaRow(a.id, a.nombre, a.tipo, round(p.area, 2))
            )

    @property
    def area_cubierta_m2(self) -> float:
        return sum(p.area for _, p in self.ambientes_cubiertos)

    @property
    def cos(self) -> float:
        return self.area_cubierta_m2 / self.lote.area

    def retiros_cumplidos(self) -> bool:
        return self.huella.within(self.zona_edificable.buffer(1e-6))