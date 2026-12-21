"""Fase 4 — Presupuesto preliminar de viabilidad (QTO paramétrico + APUs Manabí) y verificación de cubierta."""

from __future__ import annotations

import csv
import json
import math
import textwrap
from pathlib import Path
from typing import Any

import matplotlib
import yaml

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages
from matplotlib.patches import Rectangle

from core.geometry import ProjectGeometry
from core.implantacion import house_local_frame

ROADMAP = "Fase 4: activo — presupuesto preliminar de viabilidad (obra gris + acabados)"

NEC_ALTURA_HABITABLE_MIN_M = 2.40
PLENUM_MIN_RECOMENDADO_M = 0.12


def verificar_alturas_cubierta(geom: ProjectGeometry) -> dict[str, Any]:
    """Verifica alturas libres (cielo raso + bajo estructura) por ambiente para cubierta a 1 agua."""
    arq = geom.bundle.arquitectura
    cub = arq.cubierta
    retiros = geom.bundle.terreno.retiros
    npt = geom.bundle.terreno.proyecto.npt_sobre_rasante_m

    fr = house_local_frame(geom.bundle)
    origin = fr["origin"]
    n_vec = fr["n"]  # apunta desde posterior (y=0) hacia frente 2→1 (y=D)
    W = float(fr["W"])
    D = float(fr["D"])

    pend = cub.pendiente_pct / 100.0
    h_cielo = float(cub.altura_libre_cielo_m)
    h_bajo = float(cub.altura_bajo_estructura_lado_bajo_m)
    h_alto = round(h_bajo + pend * D, 3)

    ambientes_check: list[dict[str, Any]] = []
    todos_cumplen = True
    min_h_estructura_global = float("inf")
    min_plenum_global = float("inf")

    for amb, poly in geom.ambientes_cubiertos:
        ys = [
            (px - origin[0]) * n_vec[0] + (py - origin[1]) * n_vec[1]
            for px, py in list(poly.exterior.coords)[:-1]
        ]
        y_min = max(0.0, min(ys))
        y_max = min(D, max(ys))

        if cub.direccion_caida == "posterior_4_3":
            h_est_min = h_bajo + pend * y_min
            h_est_max = h_bajo + pend * y_max
        else:
            h_est_min = h_bajo + pend * (D - y_max)
            h_est_max = h_bajo + pend * (D - y_min)

        plenum_min = h_est_min - h_cielo
        plenum_max = h_est_max - h_cielo
        cumple = (
            h_cielo >= NEC_ALTURA_HABITABLE_MIN_M - 1e-6
            and h_est_min >= NEC_ALTURA_HABITABLE_MIN_M + PLENUM_MIN_RECOMENDADO_M - 1e-6
            and plenum_min >= PLENUM_MIN_RECOMENDADO_M - 1e-6
        )
        if not cumple:
            todos_cumplen = False
        min_h_estructura_global = min(min_h_estructura_global, h_est_min)
        min_plenum_global = min(min_plenum_global, plenum_min)

        ambientes_check.append(
            {
                "id": amb.id,
                "nombre": amb.nombre,
                "tipo": amb.tipo,
                "area_m2": round(poly.area, 2),
                "y_desde_posterior_min_m": round(y_min, 2),
                "y_desde_posterior_max_m": round(y_max, 2),
                "altura_cielo_raso_m": round(h_cielo, 2),
                "altura_bajo_estructura_min_m": round(h_est_min, 2),
                "altura_bajo_estructura_max_m": round(h_est_max, 2),
                "plenum_min_m": round(plenum_min, 2),
                "plenum_max_m": round(plenum_max, 2),
                "cumple_habitable": cumple,
            }
        )

    # Verificación de aleros dentro de retiros
    alero_post_m = float(cub.alero_posterior_m)
    alero_front_m = float(cub.alero_frontal_m)
    holgura_medianera_post_m = round(retiros.norte_posterior_m - alero_post_m, 2)
    holgura_frente_calle_m = round(retiros.sur_frente_m - alero_front_m, 2)
    h_alero_post_npt_m = round(h_bajo - pend * alero_post_m, 2)
    h_alero_post_rasante_m = round(h_alero_post_npt_m + npt, 2)
    h_alero_front_npt_m = round(h_alto + pend * alero_front_m, 2)
    h_alero_front_rasante_m = round(h_alero_front_npt_m + npt, 2)

    alero_post_ok = holgura_medianera_post_m >= 0.20 and h_alero_post_rasante_m > geom.bundle.terreno.cerramiento.altura_m
    alero_front_ok = holgura_frente_calle_m >= 0.20

    # Área inclinada real de cubierta con aleros
    ancho_cub_m = W + float(cub.alero_lateral_oeste_m) + float(cub.alero_lateral_este_m)
    prof_cub_m = D + alero_front_m + alero_post_m
    factor_pendiente = math.hypot(1.0, pend)
    area_inclinada_m2 = round(ancho_cub_m * prof_cub_m * factor_pendiente, 2)

    return {
        "tipo": cub.tipo,
        "aguas": cub.aguas,
        "pendiente_pct": cub.pendiente_pct,
        "direccion_caida": cub.direccion_caida,
        "lado_alto": cub.lado_alto,
        "cielo_raso": cub.cielo_raso,
        "altura_libre_cielo_m": round(h_cielo, 2),
        "altura_habitable_min_nec_m": NEC_ALTURA_HABITABLE_MIN_M,
        "altura_bajo_estructura_lado_bajo_m": round(h_bajo, 2),
        "altura_bajo_estructura_lado_alto_m": round(h_alto, 2),
        "desnivel_cubierta_m": round(pend * D, 2),
        "plenum_min_m": round(min_plenum_global, 2),
        "plenum_max_m": round(h_alto - h_cielo, 2),
        "alero_posterior_m": alero_post_m,
        "holgura_medianera_posterior_m": holgura_medianera_post_m,
        "altura_alero_posterior_npt_m": h_alero_post_npt_m,
        "altura_alero_posterior_rasante_m": h_alero_post_rasante_m,
        "alero_frontal_m": alero_front_m,
        "holgura_frente_calle_m": holgura_frente_calle_m,
        "altura_alero_frontal_npt_m": h_alero_front_npt_m,
        "altura_alero_frontal_rasante_m": h_alero_front_rasante_m,
        "ancho_cubierta_con_aleros_m": round(ancho_cub_m, 2),
        "profundidad_cubierta_con_aleros_m": round(prof_cub_m, 2),
        "factor_pendiente": round(factor_pendiente, 4),
        "area_inclinada_m2": area_inclinada_m2,
        "todos_ambientes_cumplen": todos_cumplen and alero_post_ok and alero_front_ok,
        "alero_posterior_ok": alero_post_ok,
        "alero_frontal_ok": alero_front_ok,
        "nota_sin_losa": (
            "Al ser vivienda de 1 planta sin proyección a 2.º piso, se prescinde de losa "
            f"de hormigón en cubierta: se usan vigas corona/amarre a h ≥ {h_bajo:.2f} m en lado bajo "
            f"posterior y estructura metálica liviana con cubierta al {cub.pendiente_pct:.0f} %. "
            f"El cielo raso horizontal de gypsum a h = {h_cielo:.2f} m garantiza ≥ 2.40 m habitables "
            f"en los 6 ambientes y crea una cámara de aire ventilada ({min_plenum_global:.2f} m atrás → {h_alto - h_cielo:.2f} m al frente)."
        ),
        "ambientes": ambientes_check,
    }


def _compute_qto(geom: ProjectGeometry, verif_cub: dict[str, Any]) -> dict[str, tuple[float, str]]:
    """Calcula cantidades de obra (QTO) directamente desde la geometría CAD del proyecto."""
    t = geom.bundle.terreno
    arq = geom.bundle.arquitectura
    fr = house_local_frame(geom.bundle)
    W = float(fr["W"])
    D = float(fr["D"])

    area_lote = geom.lote.area
    area_cubierta = geom.area_cubierta_m2
    perim_casa = geom.huella.length  # ~30.00 m
    npt = t.proyecto.npt_sobre_rasante_m
    h_cerr = t.cerramiento.altura_m

    # Áreas exteriores exactas desde geometría
    ext_by_id = {amb.id: poly.area for amb, poly in geom.areas_exteriores}
    area_lav = ext_by_id.get("lavanderia", 4.4)
    area_est_suv = ext_by_id.get("estacionamiento_suv", 12.1)
    area_est_comp = ext_by_id.get("estacionamiento_compacto", 10.6)
    area_acceso = ext_by_id.get("acceso_peatonal", 2.8)
    area_pisos_ext = area_est_suv + area_est_comp + area_lav

    # Conteo y áreas exactas de vanos
    puertas_ext_casa = [
        v for v in arq.vanos if v.tipo == "puerta" and v.muro in ("frente_largo", "este_garaje", "posterior", "oeste")
    ]
    puertas_int_casa = [v for v in arq.vanos if v.tipo == "puerta" and v.muro == "interior"]
    puertas_peat_calle = [
        v for v in arq.vanos if v.tipo == "puerta" and v.muro == "frente_largo_cerramiento" and v.subtipo == "peatonal"
    ]
    portones_calle = [
        v for v in arq.vanos if v.tipo == "puerta" and v.muro == "frente_largo_cerramiento" and v.subtipo == "corredizo"
    ]
    ventanas = [v for v in arq.vanos if v.tipo == "ventana"]

    h_puerta = 2.10
    area_puertas_ext = sum(v.ancho_m * h_puerta for v in puertas_ext_casa)
    area_puertas_int = sum(v.ancho_m * h_puerta for v in puertas_int_casa)
    area_ventanas = sum(
        v.ancho_m * (0.60 if v.subtipo == "ventana_alta" else 1.20) for v in ventanas
    )
    ancho_vanos_cerr = sum(v.ancho_m for v in puertas_peat_calle) + sum(v.ancho_m for v in portones_calle)

    # Linderos medianeros vs frentes viales desde aristas de terreno.yaml
    ml_medianeras = sum(
        a.longitud_m for a in t.terreno.aristas if "medianera" in a.lindero.lower()
    )
    ml_frentes = sum(
        a.longitud_m for a in t.terreno.aristas if "frente" in a.lindero.lower()
    )
    ml_cerr_vial_neto = max(0.0, ml_frentes - ancho_vanos_cerr)
    area_cerr_vial = ml_cerr_vial_neto * h_cerr
    area_medianeras = ml_medianeras * h_cerr

    # Muros exteriores vivienda (con altura inclinada 1 agua: atrás h_bajo, frente h_alto)
    h_bajo = float(verif_cub["altura_bajo_estructura_lado_bajo_m"])
    h_alto = float(verif_cub["altura_bajo_estructura_lado_alto_m"])
    h_prom = (h_bajo + h_alto) / 2.0
    area_muro_ext_bruta = (W * h_bajo) + (W * h_alto) + (2.0 * D * h_prom)
    # Descuento de vanos y columnas (~6 %)
    area_muro_ext_neta = max(0.0, area_muro_ext_bruta - area_puertas_ext - area_ventanas) * 0.94

    # Particiones interiores exactas (aristas compartidas entre ambientes, descontando
    # abertura de cocina integrada hacia sala-comedor, coherente con A01)
    amb_list = geom.ambientes_cubiertos
    sum_perims = sum(p.length for _, p in amb_list)
    ml_shared_total = max(0.0, (sum_perims - perim_casa) / 2.0)
    ml_abierto_cocina = 0.0
    amb_by_id = {a.id: p for a, p in amb_list}
    if "sala_comedor" in amb_by_id and "cocina" in amb_by_id:
        band = amb_by_id["sala_comedor"].buffer(0.02).intersection(amb_by_id["cocina"].buffer(0.02))
        if not band.is_empty:
            ml_abierto_cocina = max(0.0, (band.length / 2.0) - 0.04)
    ml_particiones = max(0.0, ml_shared_total - ml_abierto_cocina)
    h_particion = h_bajo  # suben hasta cierre superior de cielo + 0.15 m
    area_muro_int_neta = max(0.0, ml_particiones * h_particion - area_puertas_int)

    # Cerámica en paredes húmedas: baño máster completo (h = 2.20 m) + zócalo húmedo medio baño social (sin ducha)
    bano_master_poly = amb_by_id.get("bano_master")
    perim_bano_master = bano_master_poly.length if bano_master_poly is not None else 8.40
    vanos_bano_master = (0.90 * h_puerta) + (0.90 * 0.60)
    area_cer_bano_master = max(0.0, perim_bano_master * 2.20 - vanos_bano_master)
    area_cer_medio_bano = 3.10  # zócalo/pared húmeda tras lavamanos e inodoro (sin ducha)
    area_ceramica_banos = area_cer_bano_master + area_cer_medio_bano

    # Enlucido y pintura vivienda: cara exterior completa + caras interiores SOLO hasta
    # cielo raso (h_cielo + 0.05 m), evitando presupuestar acabado fino en plenum oculto.
    h_cielo_acab = float(verif_cub["altura_libre_cielo_m"]) + 0.05
    area_muro_ext_cara_int = max(
        0.0, (perim_casa * h_cielo_acab) - area_puertas_ext - area_ventanas
    ) * 0.94
    area_muro_int_visible = max(0.0, ml_particiones * h_cielo_acab - area_puertas_int)
    area_enlucido_casa = area_muro_ext_neta + area_muro_ext_cara_int + (area_muro_int_visible * 2.0)
    area_pintura_casa = max(0.0, area_enlucido_casa - area_ceramica_banos)

    # Estructura 1 planta (12 columnas ejes 1–4 × A–C, zapatas + vigas riostra M4 sin solape)
    n_col = 12
    ml_vigas_est = perim_casa + (ml_particiones * 0.55)
    ml_tabiques_sec = ml_particiones * 0.45
    ml_vcim_neto = max(0.0, ml_vigas_est - n_col * 0.85)  # descuenta tramo dentro de plintos
    vol_plintos = n_col * (0.95 * 0.95 * 0.30)
    vol_vcim = ml_vcim_neto * (0.25 * 0.30) + ml_tabiques_sec * (0.15 * 0.20)
    vol_cim_total = vol_plintos + vol_vcim

    area_replantillo = n_col * (0.95 * 0.95) + ml_vcim_neto * 0.30
    vol_columnas = n_col * (0.25 * 0.25 * (h_prom + 0.55))
    vol_vigas_corona = perim_casa * (0.20 * 0.20) + (ml_particiones * 0.55) * (0.15 * 0.18)
    vol_est_sup = vol_columnas + vol_vigas_corona
    cuantia_acero = 90.0  # kg/m³ realista NEC 1 planta techo metálico liviano (suelo M4)
    acero_kg = (vol_cim_total + vol_est_sup) * cuantia_acero

    # Movimiento de tierras
    vol_exc_cim = n_col * (1.05 * 1.05 * 1.05) + ml_vcim_neto * (0.40 * 0.50)
    vol_exc_cerr = ml_cerr_vial_neto * (0.35 * 0.45)
    vol_exc_cisterna = (arq.cisterna.volumen_m3 / 1.55) * (arq.cisterna.profundidad_m + 0.25) * 1.4
    vol_exc_total = vol_exc_cim + vol_exc_cerr + vol_exc_cisterna
    vol_relleno_npt = (area_cubierta + area_acceso) * npt * 1.25

    # Cubierta: remates perimetrales + canaleta posterior + bajantes + lavandería neta
    ancho_cub = float(verif_cub["ancho_cubierta_con_aleros_m"])
    prof_cub = float(verif_cub["profundidad_cubierta_con_aleros_m"])
    f_pend = float(verif_cub["factor_pendiente"])
    area_cub_incl = float(verif_cub["area_inclinada_m2"])
    pend_pct = float(verif_cub["pendiente_pct"])
    ml_canaleta_post = ancho_cub
    ml_flashing = ancho_cub + (prof_cub * f_pend) * 2.0
    ml_bajantes = 6.0
    ml_canal_remates = ml_canaleta_post + ml_flashing + ml_bajantes

    # Descuenta traslape parcial del alero lateral oeste sobre pasillo lavandería
    alero_oeste_m = float(arq.cubierta.alero_lateral_oeste_m)
    area_cub_lav_neta = max(0.0, area_lav - alero_oeste_m * 3.40)

    # Medianeras existentes: tramo visible vs tramo posterior detrás de vivienda (W = 9.50 m)
    ml_med_oculta = min(ml_medianeras, W)
    ml_med_visible = max(0.0, ml_medianeras - ml_med_oculta)

    # Puntos MEP orientativos (1 baño completo + 1 medio baño sin ducha + cocina + lavandería + cisterna)
    ptos_agua = 15.0  # 2 inodoros, 2 lavamanos, 1 ducha, 1 fregadero, 2 lavandería, 2 exteriores, llaves paso/cisterna
    ptos_elec = 30.0  # iluminación + tomas en 6 ambientes + cocina + lavandería + exteriores/portón

    return {
        "PRE-01": (round(area_lote, 2), f"Área total del lote GPS = {area_lote:.2f} m²"),
        "PRE-02": (
            round(vol_exc_total, 2),
            f"Cimentación ({vol_exc_cim:.1f}) + cerramiento vial ({vol_exc_cerr:.1f}) + cisterna ({vol_exc_cisterna:.1f}) m³",
        ),
        "PRE-03": (
            round(vol_relleno_npt, 2),
            f"(Huella {area_cubierta:.2f} + acceso {area_acceso:.2f} m²) × NPT {npt:.2f} m × 1.25 compact.",
        ),
        "EST-01": (
            round(area_replantillo, 2),
            f"{n_col} plintos (0.95×0.95 m) + vigas cim. netas ({ml_vcim_neto:.1f} ml)",
        ),
        "EST-02": (
            round(vol_cim_total, 2),
            f"{n_col} plintos ({vol_plintos:.2f} m³) + {ml_vcim_neto:.1f} ml vigas cim. 25×30 netas ({vol_vcim:.2f} m³)",
        ),
        "EST-03": (
            round(vol_est_sup, 2),
            f"{n_col} col. 25×25 cm ({vol_columnas:.2f} m³) + vigas corona/amarre ({vol_vigas_corona:.2f} m³)",
        ),
        "EST-04": (
            round(acero_kg, 0),
            f"Cuantía NEC-SE-HM (1 planta techo liviano M4): {cuantia_acero:.0f} kg/m³ × {vol_cim_total + vol_est_sup:.2f} m³",
        ),
        "EST-05": (round(area_cubierta, 2), f"Área cubierta vivienda = {area_cubierta:.2f} m²"),
        "MAM-01": (
            round(area_muro_ext_neta, 2),
            f"Perímetro {perim_casa:.1f} m (h={h_bajo:.2f}→{h_alto:.2f} m) − vanos ({area_puertas_ext + area_ventanas:.1f} m²) − col.",
        ),
        "MAM-02": (
            round(area_muro_int_neta, 2),
            f"Particiones {ml_particiones:.2f} ml × h={h_particion:.2f} m − {len(puertas_int_casa)} puertas ({area_puertas_int:.1f} m²)",
        ),
        "MAM-03": (
            round(ml_cerr_vial_neto, 2),
            f"Frentes calle 2→1 y 1→4 ({ml_frentes:.2f} ml − vanos {ancho_vanos_cerr:.2f} ml) = {ml_cerr_vial_neto:.2f} ml (h={h_cerr:.2f} m → {area_cerr_vial:.1f} m²)",
        ),
        "MAM-04": (3.0, "2 pilares reforzados para portón motorizado 5.40 m + 1 para puerta peatonal"),
        "CUB-01": (
            round(area_cub_incl, 2),
            f"Área inclinada 1 agua {pend_pct:.0f} % ({ancho_cub:.2f}×{prof_cub:.2f} m × {f_pend:.4f})",
        ),
        "CUB-02": (
            round(area_cub_incl, 2),
            f"Galvalume + aislante con aleros (frontal {verif_cub['alero_frontal_m']:.2f} m, post. {verif_cub['alero_posterior_m']:.2f} m)",
        ),
        "CUB-03": (
            round(ml_canal_remates, 2),
            f"Canaleta post. ({ml_canaleta_post:.1f} ml) + flashing perim. ({ml_flashing:.1f} ml) + bajantes PVC ({ml_bajantes:.0f} ml)",
        ),
        "CUB-04": (
            round(area_cub_lav_neta, 2),
            f"Pasillo lavandería ({area_lav:.2f} m²) − traslape alero oeste ({alero_oeste_m:.2f} m) = {area_cub_lav_neta:.2f} m²",
        ),
        "MEP-G01": (
            1.0,
            f"Cisterna polietileno {arq.cisterna.volumen_m3:.1f} m³ ({int(arq.cisterna.volumen_m3 * 1000)} L, prof. {arq.cisterna.profundidad_m:.1f} m) con tapa",
        ),
        "MEP-G02": (ptos_agua, "Baño máster + medio baño social (sin ducha) + cocina + lavandería + ext./cisterna"),
        "MEP-G03": (1.0, "Desagüe completo de 2 baños, cocina y lavandería hasta red municipal frente 2→1"),
        "MEP-G04": (ptos_elec, "Puntos iluminación y tomas en 6 ambientes + exteriores + punto motor portón"),
        "ACA-01": (
            round(area_enlucido_casa, 2),
            f"Cara ext. ({area_muro_ext_neta:.1f}) + cara int. h≤{h_cielo_acab:.2f}m ({area_muro_ext_cara_int:.1f}) + 2 caras part. ({area_muro_int_visible * 2:.1f}) m²",
        ),
        "ACA-02": (
            round(area_pintura_casa, 2),
            f"Superficie enlucida visible ({area_enlucido_casa:.1f} m²) − cerámica baños ({area_ceramica_banos:.1f} m²)",
        ),
        "ACA-03": (
            round(area_medianeras, 2),
            f"2 medianeras ({ml_med_visible:.2f} ml visibles resane/pintura + {ml_med_oculta:.2f} ml atrás sellado) × h={h_cerr:.2f} m",
        ),
        "ACA-04": (
            round(area_cerr_vial, 2),
            f"Cerramiento vial {ml_cerr_vial_neto:.2f} ml × h={h_cerr:.2f} m (cara calle enlucido+pintura; cara int. bloque visto sellado)",
        ),
        "CIE-01": (
            round(area_cubierta, 2),
            f"Cielo raso gypsum TODA la vivienda (6 ambientes, h={verif_cub['altura_libre_cielo_m']:.2f} m) = {area_cubierta:.2f} m²",
        ),
        "PIS-01": (round(area_cubierta, 2), f"Área cubierta 6 ambientes = {area_cubierta:.2f} m²"),
        "PIS-02": (
            round(area_ceramica_banos, 2),
            f"Baño máster completo ({perim_bano_master:.1f} ml × 2.20 − vanos = {area_cer_bano_master:.1f}) + pared húmeda medio baño ({area_cer_medio_bano:.1f}) m²",
        ),
        "CAR-01": (float(len(puertas_ext_casa)), "Puerta principal (1.00 m) + puerta servicio cocina (0.90 m)"),
        "CAR-02": (
            float(len(puertas_int_casa)),
            "Dorm. máster (0.95) + baño máster (0.90) + vestidor (0.85) + baño social (0.85)",
        ),
        "CAR-03": (float(len(puertas_peat_calle)), "Puerta peatonal exterior 1.10 m en cerramiento 2→1"),
        "CAR-04": (
            round(area_ventanas, 2),
            f"{len(ventanas)} ventanas (3 normales h=1.20 m + 3 altas h=0.60 m) = {area_ventanas:.2f} m²",
        ),
        "CAR-05": (
            float(len(portones_calle)),
            "Portón corredizo 5.40 m con motor eléctrico desde el inicio (cerrajero local, frente 2→1)",
        ),
        "EQP-01": (1.0, "Baño máster completo (4.4 m²): inodoro, lavamanos, ducha y accesorios"),
        "EQP-01B": (1.0, "Medio baño social sin ducha (2.6 m²): inodoro, lavamanos y accesorios"),
        "EQP-02": (3.20, "Mesón lineal hormigón revestido + puertas melamina cocina integrada (~3.20 ml)"),
        "EQP-03": (1.0, "Lavadero + llaves lavadora en pasillo P1–P4"),
        "EQP-04": (1.0, f"Bomba/hidroneumático para cisterna {arq.cisterna.volumen_m3:.1f} m³"),
        "EQP-05": (1.0, "Tablero, breakers, tierra, placas, tomas y luminarias LED empotradas en gypsum"),
        "EXT-01": (round(area_acceso, 2), f"Polígono acceso peatonal (gradas + rampa NPT +0.45 m) = {area_acceso:.2f} m²"),
        "EXT-02": (
            round(area_pisos_ext, 2),
            f"Huellas hormigón + gravilla SUV ({area_est_suv:.1f}) + compacto ({area_est_comp:.1f}) + piso lav. ({area_lav:.1f}) m²",
        ),
    }


def compute_presupuesto(geom: ProjectGeometry, apus_path: Path | None = None) -> dict[str, Any]:
    """Construye el presupuesto completo (Obra Gris + Acabados + verificación de cubierta)."""
    from core.project_paths import config_dir

    cfg_path = apus_path or (config_dir() / "apus_manabi.yaml")
    with cfg_path.open(encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    verif_cub = verificar_alturas_cubierta(geom)
    qto = _compute_qto(geom, verif_cub)

    partidas: list[dict[str, Any]] = []
    sub_gris = 0.0
    sub_acabados = 0.0
    sub_vivienda = 0.0
    sub_exteriores = 0.0
    caps_totals: dict[str, dict[str, Any]] = {}

    for codigo, spec in cfg["precios_unitarios"].items():
        if codigo not in qto:
            continue
        cant, formula = qto[codigo]
        pu = float(spec["precio_unitario"])
        subtotal = round(cant * pu, 2)
        etapa = spec["etapa"]
        cap = spec["capitulo"]
        es_ext = bool(spec.get("es_exterior", False))

        row = {
            "codigo": codigo,
            "etapa": etapa,
            "capitulo": cap,
            "rubro": spec["rubro"],
            "unidad": spec["unidad"],
            "cantidad": cant,
            "precio_unitario_usd": pu,
            "subtotal_usd": subtotal,
            "es_exterior": es_ext,
            "formula": formula,
        }
        partidas.append(row)

        if etapa == "obra_gris":
            sub_gris += subtotal
        else:
            sub_acabados += subtotal

        if es_ext:
            sub_exteriores += subtotal
        else:
            sub_vivienda += subtotal

        if cap not in caps_totals:
            caps_totals[cap] = {"capitulo": cap, "etapa": etapa, "subtotal_usd": 0.0, "items": 0}
        caps_totals[cap]["subtotal_usd"] = round(caps_totals[cap]["subtotal_usd"] + subtotal, 2)
        caps_totals[cap]["items"] += 1

    sub_gris = round(sub_gris, 2)
    sub_acabados = round(sub_acabados, 2)
    costo_directo = round(sub_gris + sub_acabados, 2)
    sub_vivienda = round(sub_vivienda, 2)
    sub_exteriores = round(sub_exteriores, 2)

    imprevistos_pct = float(cfg["parametros_financieros"]["imprevistos_pct"])
    imprevistos_usd = round(costo_directo * (imprevistos_pct / 100.0), 2)
    total_viabilidad = round(costo_directo + imprevistos_usd, 2)

    ac = geom.area_cubierta_m2
    return {
        "fase": 4,
        "estado": cfg.get("estado", "activo"),
        "moneda": cfg.get("moneda", "USD"),
        "proposito": cfg.get("proposito", ""),
        "alcance": cfg.get("alcance", ""),
        "nivel_constructivo": cfg.get("nivel_constructivo", ""),
        "referencia_precios": cfg.get("referencia_precios", ""),
        "area_cubierta_m2": round(ac, 2),
        "area_lote_m2": round(geom.lote.area, 2),
        "resumen": {
            "obra_gris_usd": sub_gris,
            "obra_gris_pct": round((sub_gris / costo_directo) * 100.0, 1) if costo_directo else 0.0,
            "acabados_usd": sub_acabados,
            "acabados_pct": round((sub_acabados / costo_directo) * 100.0, 1) if costo_directo else 0.0,
            "costo_directo_usd": costo_directo,
            "solo_edificacion_usd": sub_vivienda,
            "obras_exteriores_y_cerramiento_usd": sub_exteriores,
            "imprevistos_pct": imprevistos_pct,
            "imprevistos_usd": imprevistos_usd,
            "total_viabilidad_usd": total_viabilidad,
            "costo_m2_edificacion_usd": round(sub_vivienda / ac, 2) if ac else 0.0,
            "costo_m2_directo_total_usd": round(costo_directo / ac, 2) if ac else 0.0,
            "costo_m2_con_imprevistos_usd": round(total_viabilidad / ac, 2) if ac else 0.0,
        },
        "parametros_financieros": cfg["parametros_financieros"],
        "criterios_alcance": cfg["criterios_alcance"],
        "exclusiones": cfg["exclusiones"],
        "verificacion_cubierta": verif_cub,
        "capitulos": list(caps_totals.values()),
        "partidas": partidas,
    }


def _export_csv(pres: dict[str, Any], csv_path: Path) -> None:
    """Exporta presupuesto en CSV UTF-8 con BOM (compatible directo con Excel)."""
    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(
            [
                "Código",
                "Etapa",
                "Capítulo",
                "Rubro",
                "Unidad",
                "Cantidad",
                "Precio Unitario (USD)",
                "Subtotal (USD)",
                "Clasificación",
                "Base de cálculo (QTO)",
            ]
        )
        for p in pres["partidas"]:
            w.writerow(
                [
                    p["codigo"],
                    "Obra Gris" if p["etapa"] == "obra_gris" else "Acabados",
                    p["capitulo"],
                    p["rubro"],
                    p["unidad"],
                    f"{p['cantidad']:.2f}",
                    f"{p['precio_unitario_usd']:.2f}",
                    f"{p['subtotal_usd']:.2f}",
                    "Exteriores / Cerramiento" if p["es_exterior"] else "Edificación",
                    p["formula"],
                ]
            )
        r = pres["resumen"]
        w.writerow([])
        w.writerow(["", "", "", "SUBTOTAL OBRA GRIS", "", "", "", f"{r['obra_gris_usd']:.2f}", "", ""])
        w.writerow(["", "", "", "SUBTOTAL ACABADOS", "", "", "", f"{r['acabados_usd']:.2f}", "", ""])
        w.writerow(["", "", "", "COSTO DIRECTO TOTAL (GRIS + ACABADOS)", "", "", "", f"{r['costo_directo_usd']:.2f}", "", ""])
        w.writerow(
            ["", "", "", f"IMPREVISTOS ({r['imprevistos_pct']:.0f} %)", "", "", "", f"{r['imprevistos_usd']:.2f}", "", ""]
        )
        w.writerow(["", "", "", "TOTAL REFERENCIAL DE VIABILIDAD (USD)", "", "", "", f"{r['total_viabilidad_usd']:.2f}", "", ""])


def _export_pdf(geom: ProjectGeometry, pres: dict[str, Any], pdf_path: Path) -> None:
    """Genera documento PDF A4 profesional listo para licitar con maestro de obra."""
    meta = geom.bundle.terreno.proyecto
    r = pres["resumen"]
    vc = pres["verificacion_cubierta"]

    with PdfPages(pdf_path) as pdf:
        # ---- PÁGINA 1: RESUMEN EJECUTIVO + VERIFICACIÓN DE CUBIERTA 1 AGUA + ALCANCE ----
        fig = plt.figure(figsize=(8.27, 11.69), dpi=180, facecolor="white")
        ax = fig.add_axes([0.0, 0.0, 1.0, 1.0])
        ax.set_xlim(0, 210)
        ax.set_ylim(0, 297)
        ax.axis("off")

        # Encabezado
        ax.add_patch(Rectangle((12, 267), 186, 18, facecolor="#0f172a", edgecolor="none"))
        ax.text(18, 279, "PRESUPUESTO PRELIMINAR DE VIABILIDAD — FASE 4", fontsize=11.5, fontweight="bold", color="white")
        ax.text(
            18,
            272,
            f"{meta.nombre} · {meta.ubicacion} · Lote {pres['area_lote_m2']:.2f} m² · Vivienda {pres['area_cubierta_m2']:.2f} m²",
            fontsize=7.8,
            color="#cbd5e1",
        )
        ax.text(192, 275.5, "LÁMINA P01", fontsize=8.5, fontweight="bold", color="#38bdf8", ha="right")

        # Tarjetas KPI
        kpis = [
            ("OBRA GRIS", f"$ {r['obra_gris_usd']:,.2f}", f"{r['obra_gris_pct']:.1f} % del directo", "#e0f2fe", "#0369a1"),
            ("ACABADOS", f"$ {r['acabados_usd']:,.2f}", f"{r['acabados_pct']:.1f} % del directo", "#fef3c7", "#b45309"),
            ("COSTO DIRECTO", f"$ {r['costo_directo_usd']:,.2f}", f"$ {r['costo_m2_directo_total_usd']:,.0f}/m² total", "#f1f5f9", "#0f172a"),
            (f"TOTAL (+{r['imprevistos_pct']:.0f}% IMP.)", f"$ {r['total_viabilidad_usd']:,.2f}", f"Edif. $ {r['costo_m2_edificacion_usd']:,.0f}/m²", "#dcfce7", "#15803d"),
        ]
        kx = 12.0
        kw = 44.5
        for title, val, sub, bg, fg in kpis:
            ax.add_patch(Rectangle((kx, 241), kw, 21, facecolor=bg, edgecolor=fg, linewidth=0.9))
            ax.text(kx + 3, 256.5, title, fontsize=6.6, fontweight="bold", color=fg)
            ax.text(kx + 3, 248.8, val, fontsize=10.5, fontweight="bold", color="#0f172a")
            ax.text(kx + 3, 243.5, sub, fontsize=6.3, color="#475569")
            kx += kw + 2.66

        # Resumen por capítulos
        ax.text(12, 233, "1. RESUMEN POR CAPÍTULOS (USD — REFERENCIA MANABÍ)", fontsize=8.8, fontweight="bold", color="#0f172a")
        ax.plot([12, 198], [230.5, 230.5], color="#0f172a", linewidth=0.8)
        y = 225.5
        ax.text(14, y, "CAPÍTULO", fontsize=7.0, fontweight="bold", color="#334155")
        ax.text(132, y, "ETAPA", fontsize=7.0, fontweight="bold", color="#334155")
        ax.text(165, y, "PART.", fontsize=7.0, fontweight="bold", color="#334155", ha="right")
        ax.text(196, y, "SUBTOTAL USD", fontsize=7.0, fontweight="bold", color="#334155", ha="right")
        y -= 4.2
        ax.plot([12, 198], [y + 2.2, y + 2.2], color="#cbd5e1", linewidth=0.5)

        for cap in pres["capitulos"]:
            etapa_lbl = "Obra Gris" if cap["etapa"] == "obra_gris" else "Acabados"
            etapa_col = "#0369a1" if cap["etapa"] == "obra_gris" else "#b45309"
            ax.text(14, y, cap["capitulo"][:66], fontsize=6.9, color="#0f172a")
            ax.text(132, y, etapa_lbl, fontsize=6.8, fontweight="bold", color=etapa_col)
            ax.text(165, y, str(cap["items"]), fontsize=6.9, color="#475569", ha="right")
            ax.text(196, y, f"$ {cap['subtotal_usd']:,.2f}", fontsize=7.0, fontweight="bold", color="#0f172a", ha="right")
            y -= 5.1

        ax.plot([12, 198], [y + 2.8, y + 2.8], color="#0f172a", linewidth=0.8)
        y -= 1.5
        ax.text(14, y, "Desglose funcional:", fontsize=6.8, fontweight="bold", color="#334155")
        ax.text(
            48,
            y,
            f"Solo edificación: $ {r['solo_edificacion_usd']:,.2f} ($ {r['costo_m2_edificacion_usd']:,.2f}/m²)  ·  "
            f"Exteriores, cisterna, cerramiento y portón: $ {r['obras_exteriores_y_cerramiento_usd']:,.2f}",
            fontsize=6.7,
            color="#334155",
        )

        # Sección 2: Verificación de Cubierta 1 agua + Altura libre habitable
        y -= 9.5
        status_txt = "CUMPLE HABITABILIDAD EN TODOS LOS AMBIENTES (≥ 2.40 m)" if vc["todos_ambientes_cumplen"] else "REVISAR ALTURAS"
        status_col = "#15803d" if vc["todos_ambientes_cumplen"] else "#b91c1c"
        ax.text(12, y, f"2. VERIFICACIÓN CUBIERTA 1 AGUA ({vc['pendiente_pct']:.0f} % → POSTERIOR 4→3) Y ALTURA LIBRE HABITABLE", fontsize=8.5, fontweight="bold", color="#0f172a")
        ax.plot([12, 198], [y - 2.3, y - 2.3], color="#0f172a", linewidth=0.8)
        y -= 6.5
        ax.text(14, y, f"Estado: {status_txt}", fontsize=7.3, fontweight="bold", color=status_col)
        y -= 4.8
        ax.text(
            14,
            y,
            f"Cielo raso gypsum (toda la casa): h = {vc['altura_libre_cielo_m']:.2f} m  |  "
            f"Bajo estructura: {vc['altura_bajo_estructura_lado_bajo_m']:.2f} m (post. 4→3) → {vc['altura_bajo_estructura_lado_alto_m']:.2f} m (frente 2→1)  |  "
            f"Área incl.: {vc['area_inclinada_m2']:.2f} m²",
            fontsize=6.5,
            color="#334155",
        )
        y -= 4.5
        ax.text(
            14,
            y,
            f"Alero posterior: {vc['alero_posterior_m']:.2f} m (holgura medianera {vc['holgura_medianera_posterior_m']:.2f} m, h={vc['altura_alero_posterior_rasante_m']:.2f} m s/rasante)  |  "
            f"Alero frontal: {vc['alero_frontal_m']:.2f} m (holgura calle {vc['holgura_frente_calle_m']:.2f} m)",
            fontsize=6.5,
            color="#334155",
        )

        # Tabla por ambiente
        y -= 6.5
        ax.text(14, y, "AMBIENTE", fontsize=6.6, fontweight="bold", color="#334155")
        ax.text(68, y, "m²", fontsize=6.6, fontweight="bold", color="#334155", ha="right")
        ax.text(98, y, "CIELO RASO", fontsize=6.6, fontweight="bold", color="#334155", ha="right")
        ax.text(136, y, "BAJO ESTRUCTURA", fontsize=6.6, fontweight="bold", color="#334155", ha="right")
        ax.text(170, y, "PLENUM", fontsize=6.6, fontweight="bold", color="#334155", ha="right")
        ax.text(196, y, "NEC ≥2.40", fontsize=6.6, fontweight="bold", color="#334155", ha="right")
        y -= 3.5
        ax.plot([12, 198], [y + 1.8, y + 1.8], color="#cbd5e1", linewidth=0.5)
        for amb in vc["ambientes"]:
            ax.text(14, y, amb["nombre"], fontsize=6.6, color="#0f172a")
            ax.text(68, y, f"{amb['area_m2']:.2f}", fontsize=6.6, color="#334155", ha="right")
            ax.text(98, y, f"{amb['altura_cielo_raso_m']:.2f} m", fontsize=6.6, fontweight="bold", color="#0f172a", ha="right")
            ax.text(
                136,
                y,
                f"{amb['altura_bajo_estructura_min_m']:.2f} → {amb['altura_bajo_estructura_max_m']:.2f} m",
                fontsize=6.6,
                color="#334155",
                ha="right",
            )
            ax.text(
                170,
                y,
                f"{amb['plenum_min_m']:.2f} → {amb['plenum_max_m']:.2f} m",
                fontsize=6.6,
                color="#334155",
                ha="right",
            )
            ax.text(
                196,
                y,
                "CUMPLE" if amb["cumple_habitable"] else "REVISAR",
                fontsize=6.6,
                fontweight="bold",
                color="#15803d" if amb["cumple_habitable"] else "#b91c1c",
                ha="right",
            )
            y -= 4.5

        # Sección 3: Criterios de alcance y Exclusiones
        y -= 6.5
        ax.text(12, y, "3. CRITERIOS DE ALCANCE Y EXCLUSIONES (LICITACIÓN MAESTRO DE OBRA)", fontsize=8.5, fontweight="bold", color="#0f172a")
        ax.plot([12, 198], [y - 2.3, y - 2.3], color="#0f172a", linewidth=0.8)
        y -= 6.2
        for k, v in pres["criterios_alcance"].items():
            if k == "proyeccion_segundo_piso":
                continue
            label = k.replace("_", " ").capitalize()
            wrapped = textwrap.wrap(f"• {label}: {v}", width=118)
            for idx_w, line_txt in enumerate(wrapped):
                ax.text(14 if idx_w == 0 else 16.5, y, line_txt, fontsize=6.0, color="#1e293b")
                y -= 3.35

        y -= 1.2
        ax.text(14, y, "Exclusiones explícitas:", fontsize=6.6, fontweight="bold", color="#991b1b")
        y -= 3.4
        for exc in pres["exclusiones"]:
            for idx_w, line_txt in enumerate(textwrap.wrap(f"– {exc}", width=118)):
                ax.text(16 if idx_w == 0 else 18.5, y, line_txt, fontsize=5.9, color="#475569")
                y -= 3.15

        ax.text(
            12,
            10,
            f"Casa Mamá · Presupuesto preliminar de viabilidad ({pres['moneda']}) · {pres['referencia_precios']} · Pág. 1/3",
            fontsize=6.2,
            color="#64748b",
        )
        pdf.savefig(fig)
        plt.close(fig)

        # ---- PÁGINAS 2 Y 3: DETALLE DE PARTIDAS OBRA GRIS Y ACABADOS ----
        for page_num, (etapa_key, etapa_titulo, accent) in enumerate(
            [
                ("obra_gris", "DETALLE DE PARTIDAS — A. OBRA GRIS", "#0369a1"),
                ("acabados", "DETALLE DE PARTIDAS — B. ACABADOS", "#b45309"),
            ],
            start=2,
        ):
            fig = plt.figure(figsize=(8.27, 11.69), dpi=180, facecolor="white")
            ax = fig.add_axes([0.0, 0.0, 1.0, 1.0])
            ax.set_xlim(0, 210)
            ax.set_ylim(0, 297)
            ax.axis("off")

            ax.add_patch(Rectangle((12, 273), 186, 12, facecolor=accent, edgecolor="none"))
            ax.text(16, 278.5, etapa_titulo, fontsize=10.5, fontweight="bold", color="white", va="center")
            ax.text(194, 278.5, f"{meta.nombre} · USD", fontsize=7.8, color="#e2e8f0", ha="right", va="center")

            y = 264.0
            ax.text(13, y, "CÓD.", fontsize=6.7, fontweight="bold", color="#334155")
            ax.text(29, y, "RUBRO / BASE DE CÁLCULO", fontsize=6.7, fontweight="bold", color="#334155")
            ax.text(138, y, "UND.", fontsize=6.7, fontweight="bold", color="#334155", ha="center")
            ax.text(156, y, "CANT.", fontsize=6.7, fontweight="bold", color="#334155", ha="right")
            ax.text(175, y, "P.U. USD", fontsize=6.7, fontweight="bold", color="#334155", ha="right")
            ax.text(196, y, "SUBTOTAL", fontsize=6.7, fontweight="bold", color="#334155", ha="right")
            y -= 3.2
            ax.plot([12, 198], [y + 1.5, y + 1.5], color="#0f172a", linewidth=0.8)

            items = [p for p in pres["partidas"] if p["etapa"] == etapa_key]
            cur_cap = None
            etapa_sum = 0.0

            for p in items:
                if p["capitulo"] != cur_cap:
                    cur_cap = p["capitulo"]
                    y -= 2.2
                    ax.add_patch(Rectangle((12, y - 3.6), 186, 5.2, facecolor="#f1f5f9", edgecolor="none"))
                    ax.text(14, y - 1.8, cur_cap, fontsize=6.9, fontweight="bold", color=accent)
                    y -= 6.5

                rubro_txt = p["rubro"]
                if len(rubro_txt) > 68:
                    rubro_txt = rubro_txt[:67] + "…"
                form_txt = p["formula"]
                if len(form_txt) > 78:
                    form_txt = form_txt[:77] + "…"

                ax.text(13, y, p["codigo"], fontsize=6.5, fontweight="bold", color="#0f172a")
                ax.text(29, y, rubro_txt, fontsize=6.5, color="#0f172a")
                ax.text(138, y, p["unidad"], fontsize=6.5, color="#475569", ha="center")
                ax.text(156, y, f"{p['cantidad']:,.2f}", fontsize=6.5, color="#0f172a", ha="right")
                ax.text(175, y, f"{p['precio_unitario_usd']:,.2f}", fontsize=6.5, color="#334155", ha="right")
                ax.text(196, y, f"$ {p['subtotal_usd']:,.2f}", fontsize=6.6, fontweight="bold", color="#0f172a", ha="right")
                ax.text(29, y - 3.2, f"QTO: {form_txt}", fontsize=5.6, color="#64748b")
                ax.plot([12, 198], [y - 4.7, y - 4.7], color="#e2e8f0", linewidth=0.4)
                y -= 8.4
                etapa_sum += p["subtotal_usd"]

            y -= 2.5
            ax.add_patch(Rectangle((12, y - 4.5), 186, 8.0, facecolor="#0f172a", edgecolor="none"))
            lbl = "SUBTOTAL A. OBRA GRIS" if etapa_key == "obra_gris" else "SUBTOTAL B. ACABADOS"
            ax.text(16, y - 1.5, lbl, fontsize=8.2, fontweight="bold", color="white")
            ax.text(194, y - 1.5, f"$ {etapa_sum:,.2f} USD", fontsize=8.8, fontweight="bold", color="#38bdf8", ha="right")

            if etapa_key == "acabados":
                y -= 13.0
                ax.add_patch(Rectangle((104, y - 14.0), 94, 21.0, facecolor="#f8fafc", edgecolor="#0f172a", linewidth=0.9))
                ax.text(108, y + 2.5, "COSTO DIRECTO TOTAL:", fontsize=7.5, fontweight="bold", color="#334155")
                ax.text(194, y + 2.5, f"$ {r['costo_directo_usd']:,.2f}", fontsize=8.0, fontweight="bold", color="#0f172a", ha="right")
                ax.text(108, y - 3.5, f"IMPREVISTOS ({r['imprevistos_pct']:.0f} %):", fontsize=7.3, color="#475569")
                ax.text(194, y - 3.5, f"$ {r['imprevistos_usd']:,.2f}", fontsize=7.6, color="#334155", ha="right")
                ax.plot([108, 194], [y - 6.5, y - 6.5], color="#0f172a", linewidth=0.7)
                ax.text(108, y - 11.0, "TOTAL VIABILIDAD (USD):", fontsize=8.3, fontweight="bold", color="#15803d")
                ax.text(194, y - 11.0, f"$ {r['total_viabilidad_usd']:,.2f}", fontsize=9.2, fontweight="bold", color="#15803d", ha="right")

            ax.text(
                12,
                10,
                f"Casa Mamá · Precios referenciales Manabí editables en config/apus_manabi.yaml · Pág. {page_num}/3",
                fontsize=6.2,
                color="#64748b",
            )
            pdf.savefig(fig)
            plt.close(fig)


def generate(geom: ProjectGeometry, out_dir: Path, apus_path: Path | None = None) -> dict[str, Any]:
    """Genera JSON, CSV y PDF del presupuesto preliminar Fase 4."""
    out_dir.mkdir(parents=True, exist_ok=True)
    pres = compute_presupuesto(geom, apus_path=apus_path)

    json_path = out_dir / "P01_presupuesto_viabilidad.json"
    csv_path = out_dir / "P01_presupuesto_viabilidad.csv"
    pdf_path = out_dir / "P01_presupuesto_viabilidad.pdf"

    json_path.write_text(json.dumps(pres, ensure_ascii=False, indent=2), encoding="utf-8")
    _export_csv(pres, csv_path)
    _export_pdf(geom, pres, pdf_path)

    return {
        "json": str(json_path),
        "csv": str(csv_path),
        "pdf": str(pdf_path),
        "data": pres,
    }
