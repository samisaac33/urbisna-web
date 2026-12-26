'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useAdminAuth } from '@/lib/useAdminAuth';
import Viewer3D, { type PresupuestoData, type ProjectData } from '@/components/casa-mama/Viewer3D';
import CostTelemetryBar from '@/components/casa-mama/admin/CostTelemetryBar';
import EstudioIaPanel from '@/components/casa-mama/admin/EstudioIaPanel';
import LoteKickoffPanel from '@/components/casa-mama/admin/LoteKickoffPanel';
import {
  AdminStaticImage,
  casaMamaStaticUrl,
  downloadCasaMamaFile,
} from '@/components/casa-mama/admin/AdminStaticAsset';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';
import { setClientStudioProject } from '@/lib/casa-mama/studioProjectClient';
import type { StudioProjectMeta } from '@/lib/casa-mama/studioProjectShared';
import type { DisciplineId } from '@/lib/casa-mama/costTracker';
import {
  Box,
  Calculator,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  ImageIcon,
  Layers,
  LayoutDashboard,
} from 'lucide-react';

type TabId =
  | 'lote'
  | 'resumen'
  | 'arquitectonico'
  | 'estructural'
  | 'electrico'
  | 'hidrosanitario'
  | 'presupuesto'
  | 'renders_3d';

const TABS: { id: TabId; label: string }[] = [
  { id: 'lote', label: 'Lote' },
  { id: 'resumen', label: 'Resumen' },
  { id: 'arquitectonico', label: 'Arquitectónico' },
  { id: 'estructural', label: 'Estructural (NEC-15)' },
  { id: 'electrico', label: 'Eléctrico' },
  { id: 'hidrosanitario', label: 'Hidrosanitario' },
  { id: 'presupuesto', label: 'Presupuesto (APUs)' },
  { id: 'renders_3d', label: 'Renders & 3D' },
];

export default function EstudioProyectoPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug || 'casa-mama';
  setClientStudioProject(slug);
  const { user, loading, signOut } = useAdminAuth();
  const [projectName, setProjectName] = useState(
    slug === 'casa-mama' ? 'Casa Mamá · Portoviejo' : slug,
  );
  const [tab, setTab] = useState<TabId>(() =>
    slug === 'casa-mama' ? 'resumen' : 'lote',
  );
  const [data, setData] = useState<ProjectData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [costRefresh, setCostRefresh] = useState(0);
  const [assetRevision, setAssetRevision] = useState(0);
  const [renderFile, setRenderFile] = useState<string | null>(null);
  const [renderBusy, setRenderBusy] = useState(false);

  const bumpAssetRevision = () => setAssetRevision((n) => n + 1);

  const reloadProject = () => {
    adminFetch(casaMamaStaticUrl('project_data.json'))
      .then((r) => {
        if (!r.ok) throw new Error('No se encontró project_data.json — ejecute build_all.py');
        return r.json();
      })
      .then(setData)
      .catch((e) => setLoadError(e.message));
    setCostRefresh((k) => k + 1);
    bumpAssetRevision();
  };

  useEffect(() => {
    setClientStudioProject(slug);
    void adminFetch('/api/admin/estudio/projects').then(async (r) => {
      if (!r.ok) return;
      const j = (await r.json()) as { projects?: StudioProjectMeta[] };
      const found = j.projects?.find((p) => p.slug === slug);
      if (found) setProjectName(found.name);
    });
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    adminFetch(casaMamaStaticUrl('project_data.json'))
      .then((r) => {
        if (!r.ok) throw new Error('No se encontró project_data.json — ejecute build_all.py');
        return r.json();
      })
      .then((json) => {
        if (cancelled) return;
        setData(json);
        setCostRefresh((k) => k + 1);
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setLoadError(e.message);
          setData(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        Verificando sesión…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <nav className="border-b border-slate-800 bg-black/80 px-4 py-3 backdrop-blur">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Layers className="h-6 w-6 text-cyan-400" />
            <div>
              <p className="text-xs uppercase tracking-widest text-slate-500">
                Estudio de Arquitectura e Ingeniería IA
              </p>
              <h1 className="text-lg font-semibold">{projectName}</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Link href="/admin/estudio" className="text-slate-400 hover:text-white">
              ← Estudio
            </Link>
            <Link href="/admin" className="text-slate-500 hover:text-white">
              Propiedades
            </Link>
            {user?.email && <span className="hidden text-slate-500 sm:inline">{user.email}</span>}
            <Button variant="destructive" size="sm" onClick={signOut}>
              Cerrar sesión
            </Button>
          </div>
        </div>
      </nav>

      <CostTelemetryBar refreshKey={costRefresh} />

      <div className="border-b border-slate-800 bg-slate-900/50">
        <div className="container mx-auto flex gap-1 overflow-x-auto px-2 py-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm transition ${
                tab === t.id
                  ? 'bg-cyan-900/80 text-cyan-100'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <main className="container mx-auto px-4 py-8">
        {loadError && tab !== 'lote' && (
          <div className="mb-6 rounded-lg border border-amber-700/50 bg-amber-950/40 p-4 text-amber-100">
            {loadError}
          </div>
        )}

        {tab === 'lote' && (
          <LoteKickoffPanel
            projectName={projectName}
            projectSlug={slug}
            onAfterGenerate={() => {
              setTab('arquitectonico');
              reloadProject();
            }}
          />
        )}

        {tab === 'resumen' && data && (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Área lote', value: `${data.terreno.area_m2} m²` },
                { label: 'Área cubierta', value: `${data.edificacion.area_cubierta_m2} m²` },
                { label: 'COS', value: data.edificacion.cos.toFixed(3) },
                { label: 'NPT', value: `+0,45 m` },
              ].map((k) => (
                <div
                  key={k.label}
                  className="rounded-xl border border-slate-800 bg-slate-900/80 p-4"
                >
                  <p className="text-xs text-slate-500">{k.label}</p>
                  <p className="text-2xl font-semibold text-cyan-300">{k.value}</p>
                </div>
              ))}
            </div>

            <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
              <h2 className="mb-4 flex items-center gap-2 text-lg font-medium">
                <LayoutDashboard className="h-5 w-5 text-cyan-500" />
                Cuadro de áreas (ambientes cubiertos)
              </h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700 text-left text-slate-500">
                    <th className="py-2">Ambiente</th>
                    <th className="py-2 text-right">m²</th>
                  </tr>
                </thead>
                <tbody>
                  {(data as unknown as { cuadro_areas: { nombre: string; area_m2: number; tipo: string }[] })
                    .cuadro_areas.filter((r) => r.tipo !== 'exterior' && r.tipo !== 'resumen')
                    .map((r) => (
                      <tr key={r.nombre} className="border-b border-slate-800/80">
                        <td className="py-2">{r.nombre}</td>
                        <td className="py-2 text-right font-mono">{r.area_m2.toFixed(2)}</td>
                      </tr>
                    ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="pt-3 font-semibold">Total área cubierta</td>
                    <td className="pt-3 text-right font-mono font-semibold text-cyan-300">
                      {data.edificacion.area_cubierta_m2.toFixed(2)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </section>

            <section className="grid gap-6 lg:grid-cols-2">
              <Checklist title="IPRUS GAD Portoviejo" items={iprusChecklist(data)} />
              <Checklist title="Checklist técnico proyecto" items={[
                'Sismo NEC-SE-DS — Zona VI, Z = 0,50 g',
                'Microzona M4 (suelo blando) — estudio de suelo de implantación',
                'Riesgo inundación nivel 2 (medio) — obras de mitigación antes de edificar',
                'Cargas NEC-SE-CG · Hormigón NEC-SE-HM / ACI 318',
                'Eléctrico NEC-SB-IE · CNEL EP',
                'Chaflán esquina vial R=2 m en vértice 1 (gráfico predial)',
                `Cubierta metálica 1 agua (${data.cubierta?.pendiente_pct ?? 14} % → posterior 4→3, alero frontal ${data.cubierta?.alero_frontal_m ?? 0.8} m), cielo raso gypsum en toda la vivienda (h = ${data.cubierta?.altura_libre_cielo_m ?? 2.55} m)`,
              ]} />
            </section>
          </div>
        )}

        {tab === 'arquitectonico' && (
          <DisciplineLayout
            disciplina="arquitectonico"
            onIaSuccess={reloadProject}
            main={
              <PlanosPanel
                assetRevision={assetRevision}
                onDraftChange={reloadProject}
              />
            }
          />
        )}

        {tab === 'estructural' && (
          <DisciplineLayout
            disciplina="estructural"
            onIaSuccess={reloadProject}
            main={
              <DisciplineDownloads
                title="Estructural NEC-15 (Zona VI · Z = 0,50 g)"
                files={[
                  { name: 'E01 Cimentación (SVG)', file: 'E01_cimentacion.svg' },
                  { name: 'E01 Cimentación (PDF)', file: 'E01_cimentacion.pdf' },
                  { name: 'E01 Cimentación (DXF)', file: 'E01_cimentacion.dxf' },
                  { name: 'E02 Estructura cubierta (SVG)', file: 'E02_estructura_cubierta.svg' },
                  { name: 'E02 Estructura cubierta (PDF)', file: 'E02_estructura_cubierta.pdf' },
                  { name: 'E02 Estructura cubierta (DXF)', file: 'E02_estructura_cubierta.dxf' },
                  { name: 'Planilla hierros (XLSX/CSV)', file: 'planilla_hierros.xlsx' },
                ]}
                previewFile="E02_estructura_cubierta.svg"
                assetRevision={assetRevision}
              />
            }
          />
        )}

        {tab === 'electrico' && (
          <DisciplineLayout
            disciplina="electrico"
            onIaSuccess={reloadProject}
            main={
              <DisciplineDownloads
                title="Eléctrico NEC-SB-IE / CNEL EP"
                files={[
                  { name: 'EL01 Planta eléctrica (SVG)', file: 'EL01_electrico.svg' },
                  { name: 'EL01 Planta eléctrica (PDF)', file: 'EL01_electrico.pdf' },
                  { name: 'EL01 Planta eléctrica (DXF)', file: 'EL01_electrico.dxf' },
                ]}
                previewFile="EL01_electrico.svg"
                assetRevision={assetRevision}
              />
            }
          />
        )}

        {tab === 'hidrosanitario' && (
          <DisciplineLayout
            disciplina="hidrosanitario"
            onIaSuccess={reloadProject}
            main={
              <DisciplineDownloads
                title="Hidrosanitario Portoviejo"
                files={[
                  { name: 'HS01 Planta hidrosanitaria (SVG)', file: 'HS01_hidrosanitario.svg' },
                  { name: 'HS01 Planta hidrosanitaria (PDF)', file: 'HS01_hidrosanitario.pdf' },
                  { name: 'HS01 Planta hidrosanitaria (DXF)', file: 'HS01_hidrosanitario.dxf' },
                ]}
                previewFile="HS01_hidrosanitario.svg"
                assetRevision={assetRevision}
              />
            }
          />
        )}

        {tab === 'presupuesto' && data?.presupuesto && (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <PresupuestoPanel presupuesto={data.presupuesto} />
            <EstudioIaPanel disciplina="presupuesto" onSuccess={reloadProject} />
          </div>
        )}

        {tab === 'renders_3d' && data && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
              <Viewer3D key="completo" data={data} mode="completo" />
              <aside className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-cyan-300">
                  <ImageIcon className="h-4 w-4" />
                  Render fotorrealista (API imágenes)
                </h3>
                <RenderIaBox
                  busy={renderBusy}
                  setBusy={setRenderBusy}
                  onDone={(url) => {
                    const name = url.split('/static/')[1];
                    if (name) setRenderFile(name);
                    setCostRefresh((k) => k + 1);
                  }}
                />
                {renderFile && (
                  <AdminStaticImage
                    file={renderFile}
                    alt="Render IA"
                    className="mt-3 w-full rounded-lg border border-slate-700"
                  />
                )}
              </aside>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function iprusChecklist(data: ProjectData): string[] {
  const iprus = (data as unknown as { normativa?: { iprus?: Record<string, unknown> } })
    .normativa?.iprus;
  if (!iprus) {
    return ['Cargar IPRUS en config/terreno.yaml y regenerar build'];
  }
  return [
    `Clave predial ${String(iprus.clave_predial ?? '—')}`,
    `Uso: ${String(iprus.uso_suelo_general ?? '—')} · ${String(iprus.tipologia_ocupacion ?? '')}`,
    `Lote mínimo IPRUS ${iprus.lote_minimo_m2} m² · frente mín. ${iprus.frente_minimo_m} m`,
    `Riesgo inundación ${iprus.riesgo_inundacion_etiqueta} (nivel ${iprus.riesgo_inundacion_nivel})`,
    `Microzona sísmica ${iprus.microzona_sismica} — ${iprus.suelo_microzona}`,
  ];
}

function Checklist({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
        {title}
      </h3>
      <ul className="space-y-2 text-sm text-slate-300">
        {items.map((it) => (
          <li key={it} className="flex gap-2">
            <span className="text-emerald-500">✓</span>
            {it}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlanosPanel({
  assetRevision,
  onDraftChange,
}: {
  assetRevision: number;
  onDraftChange: () => void;
}) {
  const [draftActive, setDraftActive] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  const refreshDraftStatus = () => {
    void adminFetch('/api/admin/casa-mama/draft/arquitectura').then(async (r) => {
      if (!r.ok) return;
      const j = (await r.json()) as { active?: boolean };
      setDraftActive(Boolean(j.active));
    });
  };

  useEffect(() => {
    refreshDraftStatus();
  }, [assetRevision]);

  const promoteDraft = async () => {
    setDraftBusy(true);
    setDraftError(null);
    const r = await adminFetch('/api/admin/casa-mama/draft/arquitectura', {
      method: 'POST',
      body: JSON.stringify({ action: 'promote' }),
    });
    setDraftBusy(false);
    if (r.ok) {
      setDraftActive(false);
      onDraftChange();
      refreshDraftStatus();
    } else {
      const j = await r.json();
      setDraftError(j.error ?? 'No se pudo aplicar el borrador');
    }
  };

  const discardDraft = async () => {
    setDraftBusy(true);
    setDraftError(null);
    const r = await adminFetch('/api/admin/casa-mama/draft/arquitectura', {
      method: 'POST',
      body: JSON.stringify({ action: 'discard' }),
    });
    setDraftBusy(false);
    if (r.ok) {
      setDraftActive(false);
      onDraftChange();
    }
  };

  const files = [
    { name: 'Planta arquitectónica (SVG)', file: 'A01_planta_arquitectonica.svg', icon: FileText },
    { name: 'Planta arquitectónica (PDF)', file: 'A01_planta_arquitectonica.pdf', icon: FileText },
    { name: 'Planta arquitectónica (DXF)', file: 'A01_planta_arquitectonica.dxf', icon: Download },
    { name: 'Presupuesto viabilidad Fase 4 (PDF)', file: 'P01_presupuesto_viabilidad.pdf', icon: Calculator },
    { name: 'Presupuesto viabilidad Fase 4 (CSV Excel)', file: 'P01_presupuesto_viabilidad.csv', icon: FileSpreadsheet },
    { name: 'Ubicación / asoleamiento (PDF)', file: 'U00_ubicacion_asoleamiento.pdf', icon: FileText },
    { name: 'Ubicación (PNG)', file: 'U00_ubicacion_asoleamiento.png', icon: Box },
  ];

  const draftSvg = 'drafts/arquitectura/A01_planta_arquitectonica.svg';

  return (
    <div className="space-y-8">
      {draftActive && (
        <div className="rounded-xl border border-amber-800/60 bg-amber-950/20 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-amber-200">Borrador A01 (IA)</h2>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                className="bg-cyan-700 hover:bg-cyan-600"
                disabled={draftBusy}
                onClick={() => void promoteDraft()}
              >
                Aplicar borrador al oficial
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-amber-700 text-amber-100"
                disabled={draftBusy}
                onClick={() =>
                  void downloadCasaMamaFile(
                    draftSvg,
                    'A01_borrador_planta_arquitectonica.svg',
                  ).catch(() => setDraftError('No se pudo descargar el SVG del borrador'))
                }
              >
                Descargar SVG
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-slate-600"
                disabled={draftBusy}
                onClick={() => void discardDraft()}
              >
                Descartar borrador
              </Button>
            </div>
          </div>
          {draftError && (
            <p className="mb-2 text-xs text-red-300">{draftError}</p>
          )}
          <AdminStaticImage
            file={draftSvg}
            alt="Planta borrador"
            revision={assetRevision}
            className="w-full rounded-lg border border-amber-700/50 bg-white"
          />
          <p className="mt-2 text-xs text-amber-200/80">
            El plano oficial abajo no cambia hasta aplicar el borrador.
          </p>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <h2 className="mb-3 text-sm font-medium text-slate-400">
          Oficial — planta arquitectónica (SVG)
        </h2>
        <AdminStaticImage
          file="A01_planta_arquitectonica.svg"
          alt="Planta arquitectónica"
          revision={assetRevision}
          className="w-full rounded-lg border border-slate-700 bg-white"
        />
      </div>
      <div className="space-y-3">
        <h2 className="text-lg font-medium">Descargas</h2>
        {files.map((f) => (
          <button
            key={f.file}
            type="button"
            onClick={() => downloadCasaMamaFile(f.file)}
            className="flex w-full items-center gap-3 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 text-left transition hover:border-cyan-800 hover:bg-slate-800"
          >
            <f.icon className="h-5 w-5 text-cyan-500" />
            <span>{f.name}</span>
          </button>
        ))}
      </div>
      </div>
    </div>
  );
}

function fmtUsd(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function DisciplineLayout({
  disciplina,
  main,
  onIaSuccess,
}: {
  disciplina: DisciplineId;
  main: ReactNode;
  onIaSuccess: () => void;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div>{main}</div>
      <EstudioIaPanel disciplina={disciplina} onSuccess={onIaSuccess} />
    </div>
  );
}

function DisciplineDownloads({
  title,
  files,
  previewFile,
  assetRevision = 0,
}: {
  title: string;
  files: { name: string; file: string }[];
  previewFile?: string;
  assetRevision?: number;
}) {
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      {previewFile && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <h2 className="mb-3 text-sm font-medium text-slate-400">Vista previa</h2>
          <AdminStaticImage
            file={previewFile}
            alt={title}
            revision={assetRevision}
            className="w-full rounded-lg border border-slate-700 bg-white"
          />
          <p className="mt-2 text-xs text-slate-500">
            Si el plano no aparece, ejecute{' '}
            <code className="text-cyan-600">npm run casa-mama:build</code> o use Estudio IA para
            regenerar.
          </p>
        </div>
      )}
      <div className="space-y-3">
        <h2 className="text-lg font-medium">{title}</h2>
        {files.map((f) => (
          <button
            key={f.file}
            type="button"
            onClick={() => downloadCasaMamaFile(f.file)}
            className="flex w-full items-center gap-3 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 text-left transition hover:border-cyan-800 hover:bg-slate-800"
          >
            <Download className="h-5 w-5 text-cyan-500" />
            <span>{f.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function RenderIaBox({
  busy,
  setBusy,
  onDone,
}: {
  busy: boolean;
  setBusy: (v: boolean) => void;
  onDone: (url: string) => void;
}) {
  const [prompt, setPrompt] = useState('');
  return (
    <>
      <textarea
        className="mb-2 min-h-[72px] w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white"
        placeholder="Vista fachada 2→1 al atardecer, vivienda unifamiliar Portoviejo…"
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
      />
      <button
        type="button"
        disabled={busy || !prompt.trim()}
        className="w-full rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
        onClick={async () => {
          setBusy(true);
          const r = await adminFetch('/api/admin/casa-mama/render', {
            method: 'POST',
            body: JSON.stringify({ prompt }),
          });
          setBusy(false);
          if (r.ok) {
            const j = await r.json();
            onDone(j.url as string);
          }
        }}
      >
        {busy ? 'Generando…' : 'Generar render (API imágenes)'}
      </button>
    </>
  );
}

function PresupuestoPanel({ presupuesto }: { presupuesto: PresupuestoData }) {
  const [etapaFilter, setEtapaFilter] = useState<'todas' | 'obra_gris' | 'acabados'>('todas');
  const r = presupuesto.resumen;
  const vc = presupuesto.verificacion_cubierta;

  const filteredPartidas =
    etapaFilter === 'todas'
      ? presupuesto.partidas
      : presupuesto.partidas.filter((p) => p.etapa === etapaFilter);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-cyan-400">
            Fase 4 · {presupuesto.referencia_precios}
          </p>
          <h2 className="text-xl font-semibold text-white">
            Presupuesto preliminar de viabilidad (Obra Gris + Acabados)
          </h2>
          <p className="text-sm text-slate-400">{presupuesto.alcance}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            className="inline-flex items-center gap-2 bg-cyan-700 hover:bg-cyan-600"
            onClick={() => downloadCasaMamaFile('P01_presupuesto_viabilidad.pdf')}
          >
            <FileText className="h-4 w-4" />
            Descargar PDF (P01)
          </Button>
          <Button
            type="button"
            variant="outline"
            className="inline-flex items-center gap-2 border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-700 hover:bg-slate-800"
            onClick={() => downloadCasaMamaFile('P01_presupuesto_viabilidad.csv')}
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
            Descargar CSV (Excel)
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-cyan-900/60 bg-slate-900/80 p-4">
          <p className="text-xs text-slate-400">A. Obra Gris ({r.obra_gris_pct.toFixed(1)} %)</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-cyan-300">
            {fmtUsd(r.obra_gris_usd)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Estructura 1 planta, muros, cubierta, cisterna</p>
        </div>
        <div className="rounded-xl border border-amber-900/60 bg-slate-900/80 p-4">
          <p className="text-xs text-slate-400">B. Acabados ({r.acabados_pct.toFixed(1)} %)</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-amber-300">
            {fmtUsd(r.acabados_usd)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Cielo gypsum total, pisos, medianeras, portón motor</p>
        </div>
        <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
          <p className="text-xs text-slate-400">Costo Directo Total</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-white">
            {fmtUsd(r.costo_directo_usd)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Edif. {fmtUsd(r.costo_m2_edificacion_usd)}/m² · Ext. {fmtUsd(r.obras_exteriores_y_cerramiento_usd)}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-800/70 bg-emerald-950/30 p-4">
          <p className="text-xs text-emerald-300">
            Total Referencial (+{r.imprevistos_pct.toFixed(0)} % imprevistos)
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-300">
            {fmtUsd(r.total_viabilidad_usd)}
          </p>
          <p className="mt-1 text-xs text-emerald-400/80">
            Imprevistos: {fmtUsd(r.imprevistos_usd)}
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-white">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              Verificación Cubierta 1 Agua ({vc.pendiente_pct}% → posterior 4→3) y Altura Libre Habitable
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Cielo raso horizontal de gypsum en toda la vivienda a h = {vc.altura_libre_cielo_m.toFixed(2)} m ·
              Bajo estructura: {vc.altura_bajo_estructura_lado_bajo_m.toFixed(2)} m (atrás) →{' '}
              {vc.altura_bajo_estructura_lado_alto_m.toFixed(2)} m (frente 2→1) · Área inclinada:{' '}
              {vc.area_inclinada_m2.toFixed(2)} m²
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              vc.todos_ambientes_cumplen
                ? 'bg-emerald-950 text-emerald-300 ring-1 ring-emerald-700'
                : 'bg-red-950 text-red-300 ring-1 ring-red-700'
            }`}
          >
            {vc.todos_ambientes_cumplen ? 'CUMPLE NEC ≥ 2,40 m EN TODOS LOS AMBIENTES' : 'REVISAR ALTURAS'}
          </span>
        </div>

        <p className="mb-4 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
          {vc.nota_sin_losa} Alero posterior: {vc.alero_posterior_m.toFixed(2)} m (holgura a medianera:{' '}
          {vc.holgura_medianera_posterior_m.toFixed(2)} m, borde a {vc.altura_alero_posterior_rasante_m.toFixed(2)} m s/rasante).
          Alero frontal: {vc.alero_frontal_m.toFixed(2)} m (holgura a calle: {vc.holgura_frente_calle_m.toFixed(2)} m).
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 text-left text-xs uppercase text-slate-400">
                <th className="py-2">Ambiente</th>
                <th className="py-2 text-right">Área</th>
                <th className="py-2 text-right">Cielo raso gypsum</th>
                <th className="py-2 text-right">Bajo estructura</th>
                <th className="py-2 text-right">Plenum (cámara aire)</th>
                <th className="py-2 text-right">NEC ≥ 2,40 m</th>
              </tr>
            </thead>
            <tbody>
              {vc.ambientes.map((a) => (
                <tr key={a.id} className="border-b border-slate-800/70">
                  <td className="py-2 font-medium text-slate-200">{a.nombre}</td>
                  <td className="py-2 text-right font-mono text-slate-300">{a.area_m2.toFixed(2)} m²</td>
                  <td className="py-2 text-right font-mono font-semibold text-cyan-300">
                    {a.altura_cielo_raso_m.toFixed(2)} m
                  </td>
                  <td className="py-2 text-right font-mono text-slate-300">
                    {a.altura_bajo_estructura_min_m.toFixed(2)} → {a.altura_bajo_estructura_max_m.toFixed(2)} m
                  </td>
                  <td className="py-2 text-right font-mono text-slate-400">
                    {a.plenum_min_m.toFixed(2)} → {a.plenum_max_m.toFixed(2)} m
                  </td>
                  <td className="py-2 text-right">
                    <span className="rounded bg-emerald-950/80 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                      {a.cumple_habitable ? 'CUMPLE' : 'REVISAR'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-white">
            Detalle de partidas ({filteredPartidas.length}) — editable en{' '}
            <code className="text-xs text-cyan-400">config/apus_manabi.yaml</code>
          </h3>
          <div className="flex gap-1 rounded-lg bg-slate-950 p-1 text-xs">
            {(
              [
                ['todas', 'Todas'],
                ['obra_gris', 'A. Obra Gris'],
                ['acabados', 'B. Acabados'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setEtapaFilter(k)}
                className={`rounded-md px-3 py-1.5 font-medium transition ${
                  etapaFilter === k
                    ? 'bg-cyan-800 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 text-left text-xs uppercase text-slate-400">
                <th className="py-2 pr-2">Cód.</th>
                <th className="py-2 pr-2">Rubro y base QTO</th>
                <th className="py-2 px-2 text-center">Und.</th>
                <th className="py-2 px-2 text-right">Cant.</th>
                <th className="py-2 px-2 text-right">P.U.</th>
                <th className="py-2 pl-2 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {filteredPartidas.map((p) => (
                <tr key={p.codigo} className="border-b border-slate-800/70 align-top">
                  <td className="py-2.5 pr-2 font-mono text-xs text-slate-400">
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 font-semibold ${
                        p.etapa === 'obra_gris'
                          ? 'bg-cyan-950 text-cyan-300'
                          : 'bg-amber-950 text-amber-300'
                      }`}
                    >
                      {p.codigo}
                    </span>
                  </td>
                  <td className="py-2.5 pr-2">
                    <p className="text-slate-200">{p.rubro}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {p.capitulo} · QTO: {p.formula}
                    </p>
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono text-xs text-slate-400">
                    {p.unidad}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-slate-300">
                    {p.cantidad.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-slate-400">
                    {fmtUsd(p.precio_unitario_usd)}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono font-semibold text-white">
                    {fmtUsd(p.subtotal_usd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Checklist
          title="Criterios de alcance incluidos"
          items={Object.entries(presupuesto.criterios_alcance)
            .filter(([k]) => k !== 'proyeccion_segundo_piso')
            .map(([k, v]) => `${k.replaceAll('_', ' ')}: ${String(v)}`)}
        />
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-400">
            Exclusiones y notas financieras
          </h3>
          <ul className="space-y-2 text-sm text-slate-300">
            {presupuesto.exclusiones.map((ex) => (
              <li key={ex} className="flex gap-2">
                <span className="text-amber-500">–</span>
                <span>{ex}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-slate-800 pt-3 text-xs text-slate-400">
            {presupuesto.parametros_financieros.nota_iva}
          </p>
        </div>
      </section>
    </div>
  );
}