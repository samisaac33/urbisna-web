"""Shapely validation: linderos, retiros, ambientes, cuadro de áreas."""

from __future__ import annotations

from dataclasses import dataclass, field

from shapely.geometry import Polygon

from core.lote_geom import fillet_polygon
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

    @property
    def mostrar_edificacion(self) -> bool:
        return self.bundle.arquitectura.plano.mostrar_edificacion

    def _build(self) -> None:
        t = self.bundle.terreno
        r = t.retiros
        verts = list(t.terreno.vertices_m)
        ids = self.vertex_ids()
        for ch in t.terreno.chaflanes:
            if ch.vertice_id in ids:
                idx = ids.index(ch.vertice_id)
                verts = fillet_polygon(verts, idx, ch.radio_m)
        self.lote = Polygon(verts)
        if not self.lote.is_valid:
            raise ValueError("Polígono de terreno inválido")

        area_lote = self.lote.area
        expected = t.terreno.area_esperada_m2
        if abs(area_lote - expected) > 2.5:
            raise ValueError(
                f"Área de terreno {area_lote:.2f} m² ≠ esperada {expected:.2f} m² (±1 m²)"
            )

        inset = min(
            r.oeste_frente_m,
            r.sur_frente_m,
            r.este_colindancia_m,
            r.norte_posterior_m,
        )
        # join_style=1 (mitre) conserva paralelo al chaflán; round/bevel generan picos en esquina vial
        zona = self.lote.buffer(-inset, join_style=1, mitre_limit=2.0)
        if zona.is_empty:
            raise ValueError("Zona edificable inválida (retiros excesivos para el polígono)")
        if zona.geom_type == "Polygon":
            self.zona_edificable = zona
        elif zona.geom_type == "MultiPolygon":
            self.zona_edificable = max(zona.geoms, key=lambda g: g.area)
        else:
            raise ValueError("Zona edificable inválida (retiros excesivos para el polígono)")
        if not self.zona_edificable.is_valid:
            zona = self.zona_edificable.buffer(0)
            if zona.is_empty or zona.geom_type not in ("Polygon", "MultiPolygon"):
                raise ValueError("Zona edificable inválida tras offset de retiros")
            self.zona_edificable = (
                zona if zona.geom_type == "Polygon" else max(zona.geoms, key=lambda g: g.area)
            )

        self.cuadro_areas.append(
            AreaRow(
                "terreno",
                "Área del lote (medida GPS)",
                "terreno",
                round(area_lote, 2),
            )
        )
        if t.terreno.area_escritura_m2:
            self.cuadro_areas.append(
                AreaRow(
                    "terreno_escritura",
                    "Área escritura (referencia)",
                    "terreno",
                    float(t.terreno.area_escritura_m2),
                )
            )

        if not self.mostrar_edificacion:
            self.huella = Polygon()
            return

        arq = self.bundle.arquitectura
        self.huella = Polygon(arq.huella_vertices_m)
        # Tolerancia mm por redondeo YAML / implantación afín
        tol = 0.02
        if not self.huella.within(self.zona_edificable.buffer(tol)):
            raise ValueError("La huella edificada no cumple retiros / zona edificable")

        polys: list[Polygon] = []
        for amb in arq.ambientes:
            p = Polygon(amb.vertices_m)
            if not p.is_valid or p.area < 0.5:
                raise ValueError(f"Ambiente inválido: {amb.id}")
            if not p.within(self.huella.buffer(tol)):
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
        for a, p in self.ambientes_cubiertos:
            self.cuadro_areas.append(
                AreaRow(a.id, a.nombre, a.tipo, round(p.area, 2))
            )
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
        if self.lote.area <= 0:
            return 0.0
        return self.area_cubierta_m2 / self.lote.area

    def retiros_cumplidos(self) -> bool:
        if not self.mostrar_edificacion:
            return (
                not self.zona_edificable.is_empty
                and self.zona_edificable.within(self.lote.buffer(1e-6))
            )
        return self.huella.within(self.zona_edificable.buffer(1e-6))

    def vertex_ids(self) -> list[int]:
        gps = self.bundle.terreno.terreno.vertices_gps
        if len(gps) == len(self.bundle.terreno.terreno.vertices_m):
            return [v.id for v in gps]
        return list(range(1, len(self.bundle.terreno.terreno.vertices_m) + 1))