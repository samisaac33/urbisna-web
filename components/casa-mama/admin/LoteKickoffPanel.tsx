'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';
import {
  edgeLengthsM,
  isValidPolygon,
  parseCoordLine,
  polygonAreaM2,
  toLocalMeters,
} from '@/lib/casa-mama/geoCoords';
import {
  DEFAULT_PROGRAM,
  applyRoomDrivenConstructionM2,
  mergeProgram,
  programSpatialSyncToken,
  proposalTargetArea,
  type LoteProgram,
} from '@/lib/casa-mama/loteProgram';
import {
  buildProposals,
  buildSketch,
  canonicalSilhouette,
  edgeCardinal,
  edgesAdjacent,
  garageSpec,
  lotOverlay,
  makeFrame,
  offsetFromHuella,
  placeSilhouette,
  polyInside,
  reshapeHuellaForProgram,
  SILHOUETTE_LABEL,
  translateClamped,
  type Pt,
  type SilhouetteId,
} from '@/lib/casa-mama/loteSketch';
import {
  decorateProposalHits,
  diagnoseHuella,
  fieldHasError,
  fieldHasWarn,
  SELECT_BLOCK_CODES,
  type RuleHit,
} from '@/lib/casa-mama/loteRules';
import KickoffDesignChat from '@/components/casa-mama/admin/KickoffDesignChat';
import VectorAssistPanel from '@/components/casa-mama/admin/VectorAssistPanel';
import { applyKickoffPatch, type LotBrief } from '@/lib/casa-mama/kickoffFeasibility';
import LotePolygonSketch, {
  MiniSilhouette,
  RetirosEfectivosLine,
} from '@/components/casa-mama/admin/LotePolygonSketch';
import { Bot, ChevronDown, Layers, MapPin, Plus, Trash2 } from 'lucide-react';

type Row = { raw: string };

export default function LoteKickoffPanel({
  projectName,
  projectSlug,
  onAfterGenerate,
}: {
  projectName: string;
  projectSlug: string;
  onAfterGenerate: () => void;
}) {
  const [rows, setRows] = useState<Row[]>([{ raw: '' }, { raw: '' }, { raw: '' }, { raw: '' }]);
  const [program, setProgram] = useState<LoteProgram>(DEFAULT_PROGRAM);
  const [frontal, setFrontal] = useState(1.8);
  const [lateral, setLateral] = useState(1.5);
  const [posterior, setPosterior] = useState(3);
  const [frente, setFrente] = useState<number | null>(null);
  const [frente2, setFrente2] = useState<number | null>(null);
  const [silhouette, setSilhouette] = useState<SilhouetteId | null>(null);
  const [huella, setHuella] = useState<Pt[]>([]);
  const [ancho, setAncho] = useState(0);
  const [fondo, setFondo] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [assistOpen, setAssistOpen] = useState(false);
  const [vectorOpen, setVectorOpen] = useState(false);
  const openedAssist = useRef(false);

  const loadLote = useCallback(() => {
    void adminFetch('/api/admin/casa-mama/lote').then(async (r) => {
      if (!r.ok) return;
      const j = (await r.json()) as {
        vertices?: { lat: number; lon: number }[];
        program?: {
          program?: Partial<LoteProgram>;
          huella?: {
            tipo?: SilhouetteId;
            vertices?: Pt[];
            ancho_m?: number;
            fondo_m?: number;
          };
        } | null;
        frente?: { desde_id?: number; hasta_id?: number; desde2_id?: number };
        retiros?: { frontal_m?: number; lateral_m?: number; posterior_m?: number };
      };
      if (j.vertices?.length) {
        setRows(j.vertices.map((v) => ({ raw: `${v.lat.toFixed(7)}, ${v.lon.toFixed(7)}` })));
      }
      if (j.program?.program) setProgram(mergeProgram(j.program.program));
      if (j.frente?.desde_id) setFrente(j.frente.desde_id - 1);
      if (j.frente?.desde2_id) setFrente2(j.frente.desde2_id - 1);
      if (j.retiros?.frontal_m != null) setFrontal(j.retiros.frontal_m);
      if (j.retiros?.lateral_m != null) setLateral(j.retiros.lateral_m);
      if (j.retiros?.posterior_m != null) setPosterior(j.retiros.posterior_m);
      const h = j.program?.huella;
      if (h?.vertices?.length) {
        setHuella(h.vertices);
        if (h.tipo) setSilhouette(canonicalSilhouette(h.tipo));
        if (h.ancho_m) setAncho(h.ancho_m);
        if (h.fondo_m) setFondo(h.fondo_m);
      }
    });
  }, []);

  useEffect(() => {
    loadLote();
  }, [loadLote, projectSlug]);

  const parsed = useMemo(
    () => rows.map((row) => parseCoordLine(row.raw)).filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [rows],
  );
  const xy = useMemo(() => toLocalMeters(parsed), [parsed]);
  const area = polygonAreaM2(xy);
  const edges = edgeLengthsM(xy);
  const okPoly = isValidPolygon(xy);

  const frente2Eff = program.acceso === 'esquinero' ? frente2 : null;
  const targetFoot = proposalTargetArea(program);
  const programSync = programSpatialSyncToken(program);
  const programRef = useRef(program);
  programRef.current = program;
  const huellaRef = useRef(huella);
  const anchoRef = useRef(ancho);
  const fondoRef = useRef(fondo);
  huellaRef.current = huella;
  anchoRef.current = ancho;
  fondoRef.current = fondo;

  const overlay = useMemo(
    () =>
      lotOverlay({
        xy,
        frente: okPoly ? frente : null,
        frente2: okPoly ? frente2Eff : null,
        frontal,
        lateral,
        posterior,
      }),
    [xy, frente, frente2Eff, frontal, lateral, posterior, okPoly],
  );

  const proposals = useMemo(() => {
    if (frente == null || overlay.zona.length < 3) return [];
    return buildProposals({
      xy,
      zona: overlay.zona,
      frente,
      targetArea: targetFoot,
      program,
    });
  }, [xy, overlay.zona, frente, targetFoot, program]);

  const frame = useMemo(
    () => (frente != null && overlay.zona.length >= 3 ? makeFrame(xy, overlay.zona, frente) : null),
    [xy, overlay.zona, frente],
  );

  const sketch = useMemo(
    () =>
      buildSketch({
        xy,
        frente: okPoly ? frente : null,
        frente2: okPoly ? frente2Eff : null,
        frontal,
        lateral,
        posterior,
        program,
        loteArea: area,
        huella,
        silhouette,
      }),
    [xy, frente, frente2Eff, frontal, lateral, posterior, program, area, okPoly, huella, silhouette],
  );

  const gSpec = garageSpec(program);

  const diagnosis = useMemo(() => {
    if (huella.length < 3) return { errors: [] as RuleHit[], warnings: [] as RuleHit[] };
    return diagnoseHuella({
      xy,
      zona: overlay.zona,
      huella,
      loteArea: area,
      zonaArea: overlay.zonaArea,
      anchoM: sketch.anchoM || ancho,
      fondoM: sketch.fondoM || fondo,
      tipo: silhouette,
      program,
      efectivos: sketch.efectivos,
      minRetiros: { frontal, lateral, posterior },
      garaje: sketch.garaje,
    });
  }, [
    xy,
    overlay.zona,
    overlay.zonaArea,
    huella,
    area,
    sketch.anchoM,
    sketch.fondoM,
    sketch.efectivos,
    ancho,
    fondo,
    silhouette,
    program,
    frontal,
    lateral,
    posterior,
  ]);

  const proposalHits = useMemo(() => {
    return decorateProposalHits(
      proposals.map((p) =>
        diagnoseHuella({
          xy,
          zona: overlay.zona,
          huella: p.points,
          loteArea: area,
          zonaArea: overlay.zonaArea,
          anchoM: p.anchoM,
          fondoM: p.fondoM,
          tipo: p.id,
          program,
          efectivos: null,
          minRetiros: { frontal, lateral, posterior },
          garaje: p.garaje,
        }),
      ),
    );
  }, [proposals, xy, overlay.zona, overlay.zonaArea, area, program, frontal, lateral, posterior]);

  const lotBrief: LotBrief = useMemo(() => {
    const frenteM = frente != null && edges[frente] ? edges[frente] : 0;
    const fondoM = edges.length
      ? Math.max(...edges.filter((_, i) => i !== frente && i !== frente2Eff), 0)
      : 0;
    return { loteArea: area, zonaArea: overlay.zonaArea, frenteM, fondoM };
  }, [area, overlay.zonaArea, edges, frente, frente2Eff]);

  const generateBlockers = useMemo(
    () =>
      diagnosis.errors.filter(
        (e) => SELECT_BLOCK_CODES.has(e.code) || e.code === 'fuera_zona' || e.code === 'gt_zona' || e.code === 'garaje_lote',
      ),
    [diagnosis.errors],
  );

  useEffect(() => {
    if (frente != null && okPoly && !openedAssist.current) {
      openedAssist.current = true;
      setAssistOpen(true);
    }
  }, [frente, okPoly]);

  useEffect(() => {
    setHuella((prev) => {
      if (!prev.length || overlay.zona.length < 3) return prev;
      if (polyInside(prev, overlay.zona)) return prev;
      if (frame && silhouette) {
        return placeSilhouette(
          silhouette,
          ancho || 8,
          fondo || 8,
          frame,
          overlay.zona,
          offsetFromHuella(prev, frame, ancho || 8, fondo || 8),
          gSpec,
        );
      }
      return translateClamped(prev, 0, 0, overlay.zona);
    });
    // zona / retiros: reencoger o mover la huella para respetar mínimos
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlay.zonaArea, frontal, lateral, posterior, frente]);

  useLayoutEffect(() => {
    if (
      silhouette &&
      frame &&
      overlay.zona.length >= 3 &&
      huella.length >= 3 &&
      !polyInside(huella, overlay.zona)
    ) {
      const reset = reshapeHuellaForProgram({
        silhouette,
        targetArea: targetFoot,
        frame,
        zona: overlay.zona,
        program: programRef.current,
      });
      setHuella(reset.points);
      setAncho(+reset.anchoM.toFixed(1));
      setFondo(+reset.fondoM.toFixed(1));
      return;
    }
    const tipo = silhouette;
    if (!tipo || !frame || overlay.zona.length < 3) return;
    const next = reshapeHuellaForProgram({
      silhouette: tipo,
      targetArea: targetFoot,
      frame,
      zona: overlay.zona,
      program: programRef.current,
      previousHuella: huellaRef.current,
      previousAncho: anchoRef.current,
      previousFondo: fondoRef.current,
    });
    setHuella(next.points);
    setAncho(+next.anchoM.toFixed(1));
    setFondo(+next.fondoM.toFixed(1));
  }, [programSync, targetFoot, silhouette, frame, overlay.zona]);

  const setRow = (i: number, raw: string) => {
    setRows((prev) => prev.map((r, k) => (k === i ? { raw } : r)));
  };

  const selectEdge = (i: number) => {
    if (!okPoly) return;
    if (frente === i) {
      setFrente(null);
      setFrente2(null);
      return;
    }
    if (frente2 === i) {
      setFrente2(null);
      return;
    }
    if (program.acceso === 'esquinero' && frente != null && edgesAdjacent(xy.length, frente, i)) {
      setFrente2(i);
      return;
    }
    setFrente(i);
    setFrente2(null);
  };

  const applySize = (w: number, d: number) => {
    setAncho(w);
    setFondo(d);
    if (!frame || !silhouette || overlay.zona.length < 3) return;
    const off = huella.length
      ? offsetFromHuella(huella, frame, sketch.anchoM || w, sketch.fondoM || d)
      : { dt: 0, dn: 0 };
    setHuella(placeSilhouette(silhouette, w, d, frame, overlay.zona, off, gSpec));
  };

  const postLote = async (generateDraft: boolean, draftMode?: 'full' | 'python_only') => {
    if (!okPoly) return false;
    if (generateDraft && frente == null) {
      setErr('Marque el frente del lote (clic en un lado del polígono).');
      return false;
    }
    if (generateDraft && (!silhouette || huella.length < 3)) {
      setErr('Elija una silueta (Compacta, L, Patio/U, C o Barra).');
      return false;
    }
    if (generateDraft && generateBlockers.length) {
      setErr(generateBlockers[0].msg);
      return false;
    }
    setBusy(true);
    setErr(null);
    setMsg(null);
    const r = await adminFetch('/api/admin/casa-mama/lote', {
      method: 'POST',
      body: JSON.stringify({
        name: projectName,
        vertices: parsed,
        retiros: { frontal_m: frontal, lateral_m: lateral, posterior_m: posterior },
        program,
        frente_edge: frente,
        frente2_edge: frente2Eff,
        huella:
          silhouette && huella.length
            ? {
                tipo: silhouette,
                vertices: huella.map((p) => ({ x: +p.x.toFixed(3), y: +p.y.toFixed(3) })),
                ancho_m: sketch.anchoM,
                fondo_m: sketch.fondoM,
                area_m2: sketch.huellaArea,
                garaje:
                  gSpec && sketch.garaje.length >= 3
                    ? {
                        cubierto: gSpec.cubierto,
                        vehiculos: gSpec.vehiculos,
                        vertices: sketch.garaje.map((p) => ({ x: +p.x.toFixed(3), y: +p.y.toFixed(3) })),
                        ancho_m: gSpec.w,
                        fondo_m: gSpec.d,
                      }
                    : null,
              }
            : null,
        generateDraft,
        draftMode: generateDraft ? draftMode ?? 'full' : undefined,
      }),
    });
    setBusy(false);
    const j = (await r.json()) as { error?: string; draft?: { autor?: string } };
    if (!r.ok) {
      setErr(j.error ?? 'No se pudo guardar');
      return false;
    }
    if (!generateDraft) {
      setMsg('Lote guardado.');
    } else if (j.draft?.autor === 'neon') {
      setMsg('Primer borrador dibujado por Neon (visión de la silueta). Revise Arquitectónico.');
    } else if (j.draft?.autor === 'python_fallback') {
      setMsg(
        'Neon no cerró la planta; se usó el motor Python. Revise Arquitectónico.',
      );
    } else if (j.draft?.autor === 'python_only') {
      setMsg('Imagen base de planta lista para vectorización asistida.');
    } else {
      setMsg('Primer borrador listo — revise Arquitectónico.');
    }
    if (generateDraft && j.draft?.autor !== 'python_only') onAfterGenerate();
    return true;
  };

  const save = async (generateDraft: boolean) => {
    if (!okPoly) return;
    if (generateDraft && frente == null) {
      setErr('Marque el frente del lote (clic en un lado del polígono).');
      return;
    }
    if (generateDraft && (!silhouette || huella.length < 3)) {
      setErr('Elija una silueta (Compacta, L, Patio/U, C o Barra).');
      return;
    }
    if (generateDraft && generateBlockers.length) {
      setErr(generateBlockers[0].msg);
      return;
    }
    setBusy(true);
    setErr(null);
    setMsg(null);
    await postLote(generateDraft, 'full');
  };

  const prepareVectorImage = async (): Promise<boolean> => {
    if (!okPoly || frente == null || !silhouette || huella.length < 3 || generateBlockers.length) {
      setErr('Complete frente, silueta y huella sin errores duros.');
      return false;
    }
    setErr(null);
    return postLote(true, 'python_only');
  };

  const setP = <K extends keyof LoteProgram>(k: K, v: LoteProgram[K]) => {
    setProgram((p) => {
      const merged = { ...p, [k]: v };
      return applyRoomDrivenConstructionM2(p, merged);
    });
  };

  const applyProgramPatch = (patch: Partial<LoteProgram>) => {
    setProgram((p) => applyRoomDrivenConstructionM2(p, applyKickoffPatch(p, patch)));
  };

  return (
    <div
      className={`grid gap-6 lg:grid-cols-2 ${assistOpen || vectorOpen ? 'lg:pr-[28rem]' : ''}`}
    >
      <KickoffDesignChat
        open={assistOpen}
        onOpenChange={setAssistOpen}
        program={program}
        brief={lotBrief}
        ready={okPoly && frente != null}
        onApplyPatch={applyProgramPatch}
      />
      <VectorAssistPanel
        open={vectorOpen}
        onOpenChange={setVectorOpen}
        program={program}
        frame={
          sketch.anchoM > 0 && sketch.fondoM > 0
            ? { W: sketch.anchoM, D: sketch.fondoM }
            : null
        }
        projectSlug={projectSlug}
        canPrepare={frente != null && Boolean(silhouette) && huella.length >= 3 && generateBlockers.length === 0}
        onPrepareLote={prepareVectorImage}
        onConfirmed={() => {
          setVectorOpen(false);
          onAfterGenerate();
        }}
      />
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="mb-1 flex items-center gap-2 text-lg font-medium">
          <MapPin className="h-5 w-5 text-cyan-500" />
          Vértices del lote
        </h2>
        <p className="mb-4 text-xs text-slate-500">
          Un punto por fila. Acepta{' '}
          <code className="text-cyan-400">1°02&apos;03.57&quot;S 80°28&apos;23.99&quot;W</code> o decimal
          <code className="ml-1 text-cyan-400">-1.0343, -80.4734</code>. Mínimo 3; puede añadir más.
        </p>
        <ol className="space-y-2">
          {rows.map((row, i) => (
            <li key={i} className="flex gap-2">
              <span className="w-6 pt-2 text-xs text-slate-500">{i + 1}</span>
              <input
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white"
                value={row.raw}
                placeholder={`Vértice ${i + 1}`}
                onChange={(e) => setRow(i, e.target.value)}
              />
              {rows.length > 3 && (
                <button
                  type="button"
                  className="text-slate-500 hover:text-red-400"
                  onClick={() => setRows((p) => p.filter((_, k) => k !== i))}
                  aria-label="Quitar vértice"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ol>
        <Button
          type="button"
          variant="outline"
          className="mt-3 border-slate-700"
          onClick={() => setRows((p) => [...p, { raw: '' }])}
        >
          <Plus className="mr-1 h-4 w-4" /> Añadir vértice
        </Button>
        {okPoly && (
          <p className="mt-3 text-sm text-cyan-300">
            {area.toFixed(1)} m² · perímetro {edges.reduce((a, b) => a + b, 0).toFixed(1)} m
          </p>
        )}
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-950 p-5">
        <h3 className="mb-1 text-sm uppercase tracking-wide text-slate-500">Polígono</h3>
        <p className="mb-3 text-xs text-slate-500">
          Clic en un lado para marcar el <span className="text-cyan-400">frente</span>
          {program.acceso === 'esquinero' ? ' (segundo clic en el lado contiguo = calle 2)' : ''}.
          {huella.length > 2 ? ' Arrastre la construcción (ámbar) dentro de la zona.' : ''}
        </p>
        {okPoly ? (
          <LotePolygonSketch
            xy={xy}
            frente={frente}
            frente2={frente2Eff}
            sketch={sketch}
            onSelectEdge={selectEdge}
            draggable={huella.length > 2}
            onHuellaDrag={(dx, dy) => {
              if (overlay.zona.length < 3) return;
              setHuella((prev) => translateClamped(prev, dx, dy, overlay.zona));
            }}
            huellaInvalid={diagnosis.errors.length > 0}
          />
        ) : (
          <div className="flex h-80 items-center justify-center rounded-lg bg-slate-900 text-sm text-slate-500">
            Ingrese al menos 3 vértices válidos
          </div>
        )}
        {okPoly && (
          <>
            <ul className="mt-3 space-y-1 text-xs text-slate-400">
              {edges.map((len, i) => (
                <li key={i} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="frente"
                    checked={frente === i}
                    onChange={() => {
                      setFrente(i);
                      setFrente2(null);
                    }}
                    aria-label={`Frente lado ${i + 1}`}
                  />
                  <span className={frente === i ? 'text-cyan-300' : frente2Eff === i ? 'text-sky-300' : ''}>
                    Lado {i + 1}→{(i + 1) % edges.length + 1}: {len.toFixed(2)} m · {edgeCardinal(xy, i)}
                    {frente === i ? ' · FRENTE' : frente2Eff === i ? ' · CALLE 2' : ''}
                  </span>
                </li>
              ))}
            </ul>
            {frente != null && (
              <p className="mt-2 text-xs text-slate-400">
                Zona edificable {overlay.zonaArea.toFixed(0)} m²
                {sketch.huellaArea > 0 ? ` · construcción ${sketch.huellaArea.toFixed(0)} m²` : ''}
                {sketch.anchoM > 0
                  ? ` · ${sketch.anchoM.toFixed(1)} × ${sketch.fondoM.toFixed(1)} m`
                  : ''}
                {gSpec && sketch.garaje.length > 2
                  ? ` · garaje ${gSpec.cubierto ? 'cubierto' : 'abierto'} ${gSpec.w}×${gSpec.d} m`
                  : ''}
              </p>
            )}
            <RetirosEfectivosLine
              efectivos={sketch.efectivos}
              mins={{ frontal, lateral, posterior }}
            />
            {frente == null && (
              <p className="mt-2 text-xs text-amber-300">Marque el frente para ver retiros y la zona edificable.</p>
            )}
            {frente != null && proposals.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">
                  6 siluetas — elija una (ámbar = avisos; rojo = no cabe en el lote)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {proposals.map((p, i) => {
                    const hits = proposalHits[i];
                    const invalid = hits ? !hits.selectable : true;
                    return (
                      <MiniSilhouette
                        key={`${p.id}-${p.anchoM.toFixed(2)}-${p.fondoM.toFixed(2)}-${programSync.slice(0, 48)}`}
                        xy={xy}
                        zona={overlay.zona}
                        huella={p.points}
                        garaje={p.garaje}
                        selected={silhouette === p.id}
                        invalid={invalid}
                        warn={!invalid && (hits?.warnings.length ?? 0) > 0}
                        label={`${p.label} · ${p.anchoM.toFixed(1)}×${p.fondoM.toFixed(1)} m`}
                        onClick={() => {
                          if (invalid) return;
                          setSilhouette(p.id);
                          setHuella(p.points);
                          setAncho(+p.anchoM.toFixed(1));
                          setFondo(+p.fondoM.toFixed(1));
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
            {diagnosis.errors.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs text-red-300">
                {diagnosis.errors.map((h) => (
                  <li key={h.code}>⚠ {h.msg}</li>
                ))}
              </ul>
            )}
            {diagnosis.warnings.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs text-amber-300">
                {diagnosis.warnings.map((h) => (
                  <li key={h.code}>{h.msg}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      {okPoly && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-medium">Programa arquitectónico básico</h2>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                className="border-cyan-800 text-cyan-100"
                onClick={() => setAssistOpen(true)}
              >
                <Bot className="mr-1.5 h-4 w-4" />
                Asistente de diseño
              </Button>
              <Button
                type="button"
                variant="outline"
                className="border-violet-800 text-violet-100"
                onClick={() => setVectorOpen(true)}
              >
                <Layers className="mr-1.5 h-4 w-4" />
                Vectorización asistida
              </Button>
            </div>
          </div>
          {frente != null && (
            <KickoffLiveFootprintStrip
              sketch={sketch}
              targetFoot={targetFoot}
              silhouette={silhouette}
              proposalCount={proposals.length}
              gSpec={gSpec}
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Select
              label="Estructura"
              value={program.estructura}
              onChange={(v) => setP('estructura', v as LoteProgram['estructura'])}
              options={[
                ['hormigon', 'Hormigón armado'],
                ['metalica', 'Metálica'],
              ]}
            />
            <Select
              label="Pisos"
              value={String(program.pisos)}
              onChange={(v) => setP('pisos', Number(v))}
              options={['1', '2', '3', '4'].map((n) => [n, n])}
            />
            <Select
              label="Habitaciones"
              value={String(program.habitaciones)}
              onChange={(v) => setP('habitaciones', Number(v))}
              options={['1', '2', '3', '4', '5', '6'].map((n) => [n, n])}
            />
            <Select
              label="Baños"
              value={String(program.banos)}
              onChange={(v) => setP('banos', Number(v))}
              options={['1', '2', '3', '4'].map((n) => [n, n])}
            />
            <Num
              label="m² construcción"
              value={program.areaConstruccionM2}
              min={30}
              invalid={fieldHasError(diagnosis.errors, 'm2')}
              warn={fieldHasWarn(diagnosis.warnings, 'm2')}
              onChange={(v) => setP('areaConstruccionM2', v)}
            />
            <Select
              label="Garaje"
              value={program.garaje}
              invalid={fieldHasError(diagnosis.errors, 'garaje')}
              onChange={(v) => setP('garaje', v as LoteProgram['garaje'])}
              options={[
                ['no', 'No'],
                ['1', '1 vehículo'],
                ['2', '2 vehículos'],
              ]}
            />
            <Select
              label="Tipo de garaje"
              value={program.garajeTipo}
              onChange={(v) => setP('garajeTipo', v as LoteProgram['garajeTipo'])}
              options={[
                ['cubierto', 'Cubierto'],
                ['abierto', 'Abierto'],
                ['ninguno', 'Ninguno'],
              ]}
            />
            <Select
              label="Cubierta"
              value={program.cubierta}
              onChange={(v) => setP('cubierta', v as LoteProgram['cubierta'])}
              options={[
                ['metalica', 'Metálica'],
                ['teja', 'Teja'],
                ['losa', 'Losa hormigón'],
              ]}
            />
            <Select
              label="Uso"
              value={program.uso}
              onChange={(v) => setP('uso', v as LoteProgram['uso'])}
              options={[
                ['vivienda', 'Vivienda unifamiliar'],
                ['mixto', 'Mixto'],
              ]}
            />
            <Select
              label="Acceso"
              value={program.acceso}
              onChange={(v) => setP('acceso', v as LoteProgram['acceso'])}
              options={[
                ['una_calle', 'Un frente'],
                ['esquinero', 'Esquinero'],
              ]}
            />
            <Select
              label="Pendiente del terreno"
              value={program.pendiente}
              onChange={(v) => setP('pendiente', v as LoteProgram['pendiente'])}
              options={[
                ['plano', 'Plano'],
                ['suave', 'Suave'],
                ['fuerte', 'Fuerte'],
              ]}
            />
            <Select
              label="Estilo"
              value={program.estilo}
              onChange={(v) => setP('estilo', v as LoteProgram['estilo'])}
              options={[
                ['contemporaneo', 'Contemporáneo'],
                ['costa', 'Costa / tropical'],
                ['minimalista', 'Minimalista'],
              ]}
            />
            <label className="block text-sm">
              <span className="mb-1 block text-[11px] uppercase text-slate-500">Ciudad</span>
              <input
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                value={program.ciudad}
                onChange={(e) => setP('ciudad', e.target.value)}
              />
            </label>
            <Num
              label="Retiro frontal mín. m"
              value={frontal}
              step={0.1}
              invalid={fieldHasError(diagnosis.errors, 'retiros')}
              onChange={setFrontal}
            />
            <Num
              label="Retiro lateral mín. m"
              value={lateral}
              step={0.1}
              invalid={fieldHasError(diagnosis.errors, 'retiros')}
              onChange={setLateral}
            />
            <Num
              label="Retiro posterior mín. m"
              value={posterior}
              step={0.1}
              invalid={fieldHasError(diagnosis.errors, 'retiros')}
              onChange={setPosterior}
            />
            <Num
              label="Ancho construcción m"
              value={ancho}
              step={0.1}
              min={4}
              invalid={fieldHasError(diagnosis.errors, 'ancho')}
              warn={fieldHasWarn(diagnosis.warnings, 'ancho')}
              onChange={(v) => applySize(v, fondo || v * 0.65)}
            />
            <Num
              label="Fondo construcción m"
              value={fondo}
              step={0.1}
              min={4}
              invalid={fieldHasError(diagnosis.errors, 'fondo')}
              warn={fieldHasWarn(diagnosis.warnings, 'fondo')}
              onChange={(v) => applySize(ancho || v * 1.55, v)}
            />
          </div>

          <details className="mt-6 rounded-lg border border-slate-800 bg-slate-950/60 p-4">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-slate-200">
              <ChevronDown className="h-4 w-4 text-slate-500" />
              Programa arquitectónico avanzado
            </summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Select
                label="Cocina"
                value={program.cocina}
                onChange={(v) => setP('cocina', v as LoteProgram['cocina'])}
                options={[
                  ['abierta', 'Abierta'],
                  ['cerrada', 'Cerrada'],
                ]}
              />
              <Select
                label="Sala / comedor"
                value={program.salaComedorUnidos ? 'si' : 'no'}
                onChange={(v) => setP('salaComedorUnidos', v === 'si')}
                options={[
                  ['si', 'Integrados'],
                  ['no', 'Separados'],
                ]}
              />
              <Select
                label="Dorm. principal con baño"
                value={program.dormPrincipalEnsuite ? 'si' : 'no'}
                onChange={(v) => setP('dormPrincipalEnsuite', v === 'si')}
                options={[
                  ['si', 'Sí'],
                  ['no', 'No'],
                ]}
              />
              <Select
                label="Estudio / oficina"
                value={program.estudio ? 'si' : 'no'}
                onChange={(v) => setP('estudio', v === 'si')}
                options={[
                  ['si', 'Sí'],
                  ['no', 'No'],
                ]}
              />
              <Select
                label="Lavandería"
                value={program.lavanderia ? 'si' : 'no'}
                onChange={(v) => setP('lavanderia', v === 'si')}
                options={[
                  ['si', 'Sí'],
                  ['no', 'No'],
                ]}
              />
              <Select
                label="Patio de servicio"
                value={program.patioServicio ? 'si' : 'no'}
                onChange={(v) => setP('patioServicio', v === 'si')}
                options={[
                  ['si', 'Sí'],
                  ['no', 'No'],
                ]}
              />
              <Select
                label="Terraza"
                value={program.terraza ? 'si' : 'no'}
                onChange={(v) => setP('terraza', v === 'si')}
                options={[
                  ['si', 'Sí'],
                  ['no', 'No'],
                ]}
              />
              <Select
                label="Piscina"
                value={program.piscina ? 'si' : 'no'}
                onChange={(v) => setP('piscina', v === 'si')}
                options={[
                  ['si', 'Sí'],
                  ['no', 'No'],
                ]}
              />
              <Select
                label="Escalera"
                value={program.escalera}
                onChange={(v) => setP('escalera', v as LoteProgram['escalera'])}
                options={[
                  ['na', 'N/A (1 piso)'],
                  ['recta', 'Recta'],
                  ['L', 'En L'],
                  ['caracol', 'Caracol'],
                ]}
              />
              <Select
                label="Accesos peatonales / vehiculares"
                value={program.accesoSeparado ? 'si' : 'no'}
                onChange={(v) => setP('accesoSeparado', v === 'si')}
                options={[
                  ['no', 'Compartido'],
                  ['si', 'Separados'],
                ]}
              />
              <Select
                label="Orientación dormitorios"
                value={program.dormitoriosOrientacion}
                onChange={(v) => setP('dormitoriosOrientacion', v as LoteProgram['dormitoriosOrientacion'])}
                options={[
                  ['indiferente', 'Indiferente'],
                  ['E', 'Este'],
                  ['N', 'Norte'],
                ]}
              />
              <Select
                label="Ventilación cruzada"
                value={program.ventilacionCruzada ? 'si' : 'no'}
                onChange={(v) => setP('ventilacionCruzada', v === 'si')}
                options={[
                  ['si', 'Sí'],
                  ['no', 'No'],
                ]}
              />
              <Num
                label="Altura libre m"
                value={program.alturaLibreM}
                step={0.05}
                onChange={(v) => setP('alturaLibreM', v)}
              />
              <Select
                label="Cisterna"
                value={program.cisterna ? 'si' : 'no'}
                onChange={(v) => setP('cisterna', v === 'si')}
                options={[
                  ['si', 'Sí'],
                  ['no', 'No'],
                ]}
              />
              <Select
                label="Tanque elevado"
                value={program.tanqueElevado ? 'si' : 'no'}
                onChange={(v) => setP('tanqueElevado', v === 'si')}
                options={[
                  ['si', 'Sí'],
                  ['no', 'No'],
                ]}
              />
              <Select
                label="Cerramiento al frente"
                value={program.cerramientoFrente}
                onChange={(v) => setP('cerramientoFrente', v as LoteProgram['cerramientoFrente'])}
                options={[
                  ['reja', 'Reja'],
                  ['muro', 'Muro'],
                  ['mixto', 'Mixto'],
                ]}
              />
              <Num
                label="COS municipal máx. %"
                value={program.cosMaxPct ?? 0}
                min={0}
                onChange={(v) => setP('cosMaxPct', v > 0 ? v : null)}
              />
              <Num
                label="CUS municipal máx."
                value={program.cusMax ?? 0}
                min={0}
                step={0.1}
                onChange={(v) => setP('cusMax', v > 0 ? v : null)}
              />
              <Num
                label="Altura máx. pisos"
                value={program.alturaMaxPisos ?? 0}
                min={0}
                onChange={(v) => setP('alturaMaxPisos', v > 0 ? v : null)}
              />
              <label className="block text-sm sm:col-span-2 lg:col-span-3">
                <span className="mb-1 block text-[11px] uppercase text-slate-500">Colindantes</span>
                <input
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                  placeholder="Ej. norte casa de 1 piso, este lote vacío, oeste vía…"
                  value={program.colindantes}
                  onChange={(e) => setP('colindantes', e.target.value)}
                />
              </label>
            </div>
          </details>

          <label className="mt-4 block text-sm">
            <span className="mb-1 block text-[11px] uppercase text-slate-500">
              Indicaciones extra (opcional)
            </span>
            <textarea
              className="h-24 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              placeholder="Ej. patio posterior, cocina abierta, accesibilidad…"
              value={program.notas}
              onChange={(e) => setP('notas', e.target.value)}
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => void save(false)}>
              Guardar lote
            </Button>
            <Button
              type="button"
              className="bg-cyan-700 hover:bg-cyan-600"
              disabled={busy || frente == null || !silhouette || huella.length < 3 || generateBlockers.length > 0}
              onClick={() => void save(true)}
            >
              {busy ? 'Generando…' : 'Generar primer borrador'}
            </Button>
            {frente != null && !silhouette && (
              <p className="w-full text-xs text-amber-300">Elija una silueta antes de generar.</p>
            )}
            {generateBlockers.length > 0 && (
              <p className="w-full text-xs text-red-300">
                La huella debe quedar dentro del lote y la zona edificable. Use el asistente o otra silueta.
              </p>
            )}
          </div>
          {err && <p className="mt-3 text-sm text-amber-300">{err}</p>}
          {msg && <p className="mt-3 text-sm text-emerald-400">{msg}</p>}
        </section>
      )}
    </div>
  );
}

function KickoffLiveFootprintStrip({
  sketch,
  targetFoot,
  silhouette,
  proposalCount,
  gSpec,
}: {
  sketch: ReturnType<typeof buildSketch>;
  targetFoot: number;
  silhouette: SilhouetteId | null;
  proposalCount: number;
  gSpec: ReturnType<typeof garageSpec>;
}) {
  const hasHuella = sketch.huella.length > 2;
  return (
    <div
      className="mb-4 rounded-lg border border-cyan-800/60 bg-cyan-950/25 px-3 py-2.5"
      aria-live="polite"
      aria-atomic="true"
    >
      <p className="text-[11px] font-medium uppercase tracking-wide text-cyan-400/90">
        Geometría según programa (se actualiza al editar)
      </p>
      <p className="mt-1 text-sm text-cyan-50/95">
        {hasHuella ? (
          <>
            Huella <span className="font-mono text-cyan-200">{sketch.huellaArea.toFixed(0)} m²</span>
            {' · '}
            <span className="font-mono text-cyan-200">
              {sketch.anchoM.toFixed(1)}×{sketch.fondoM.toFixed(1)} m
            </span>
            {silhouette ? ` · ${SILHOUETTE_LABEL[silhouette]}` : ''}
          </>
        ) : proposalCount > 0 ? (
          <span className="text-amber-100/90">Elija una silueta en el panel del polígono (arriba).</span>
        ) : (
          <span className="text-slate-400">Marque el frente del lote para ver siluetas.</span>
        )}
        {' · '}
        Objetivo/planta{' '}
        <span className="font-mono text-cyan-200">{targetFoot.toFixed(0)} m²</span>
        {gSpec && sketch.garaje.length > 2 ? (
          <>
            {' · '}
            Garaje {gSpec.cubierto ? 'cubierto' : 'abierto'}{' '}
            <span className="font-mono text-sky-200">
              {gSpec.w}×{gSpec.d} m
            </span>
          </>
        ) : null}
      </p>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][] | string[][];
  invalid?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className={`mb-1 block text-[11px] uppercase ${invalid ? 'text-red-400' : 'text-slate-500'}`}>
        {label}
      </span>
      <select
        className={`w-full rounded-lg border px-3 py-2 ${
          invalid ? 'border-red-500 bg-red-950/50 text-red-100' : 'border-slate-700 bg-slate-950'
        }`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map(([id, lab]) => (
          <option key={id} value={id}>
            {lab}
          </option>
        ))}
      </select>
    </label>
  );
}

function Num({
  label,
  value,
  onChange,
  min,
  step,
  invalid,
  warn,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  step?: number;
  invalid?: boolean;
  warn?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span
        className={`mb-1 block text-[11px] uppercase ${
          invalid ? 'text-red-400' : warn ? 'text-amber-400' : 'text-slate-500'
        }`}
      >
        {label}
      </span>
      <input
        type="number"
        min={min}
        step={step}
        className={`w-full rounded-lg border px-3 py-2 ${
          invalid
            ? 'border-red-500 bg-red-950/50 text-red-100'
            : warn
              ? 'border-amber-500 bg-amber-950/30'
              : 'border-slate-700 bg-slate-950'
        }`}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
