'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useAdminAuth } from '@/lib/useAdminAuth';
import Viewer3D, { type ProjectData } from '@/components/casa-mama/Viewer3D';
import {
  Box,
  Download,
  FileText,
  Layers,
  LayoutDashboard,
  Lock,
} from 'lucide-react';

type TabId = 'resumen' | 'visor3d' | 'planos' | 'estructura' | 'mep' | 'presupuesto';

const TABS: { id: TabId; label: string; fase?: string }[] = [
  { id: 'resumen', label: 'Resumen y normativa' },
  { id: 'visor3d', label: 'Visor 3D' },
  { id: 'planos', label: 'Planos 2D y descargas' },
  { id: 'estructura', label: 'Estructural', fase: 'Pendiente Fase 2' },
  { id: 'mep', label: 'MEP', fase: 'Pendiente Fase 3' },
  { id: 'presupuesto', label: 'Presupuesto / Cronograma', fase: 'Pendiente Fase 4' },
];

const ASSET = '/casa-mama';

export default function CasaMamaAdminPage() {
  const { user, loading, signOut } = useAdminAuth();
  const [tab, setTab] = useState<TabId>('resumen');
  const [data, setData] = useState<ProjectData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${ASSET}/project_data.json`)
      .then((r) => {
        if (!r.ok) throw new Error('No se encontró project_data.json — ejecute build_all.py');
        return r.json();
      })
      .then(setData)
      .catch((e) => setLoadError(e.message));
  }, []);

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
              <p className="text-xs uppercase tracking-widest text-slate-500">BIM — House-as-Code</p>
              <h1 className="text-lg font-semibold">Casa Mamá · Portoviejo</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Link href="/admin" className="text-slate-400 hover:text-white">
              ← Propiedades Urbisna
            </Link>
            {user?.email && <span className="hidden text-slate-500 sm:inline">{user.email}</span>}
            <Button variant="destructive" size="sm" onClick={signOut}>
              Cerrar sesión
            </Button>
          </div>
        </div>
      </nav>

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
              {t.fase && (
                <span className="ml-1 text-[10px] text-amber-400/90">({t.fase})</span>
              )}
            </button>
          ))}
        </div>
      </div>

      <main className="container mx-auto px-4 py-8">
        {loadError && (
          <div className="mb-6 rounded-lg border border-amber-700/50 bg-amber-950/40 p-4 text-amber-100">
            {loadError}
          </div>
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
              ]} />
            </section>
          </div>
        )}

        {tab === 'visor3d' && data && <Viewer3D data={data} />}

        {tab === 'planos' && (
          <PlanosPanel />
        )}

        {['estructura', 'mep', 'presupuesto'].includes(tab) && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 py-20 text-center">
            <Lock className="mb-3 h-10 w-10 text-slate-600" />
            <p className="text-lg text-slate-300">
              Módulo en roadmap — {TABS.find((t) => t.id === tab)?.fase}
            </p>
            <p className="mt-2 max-w-md text-sm text-slate-500">
              Edite los YAML en{' '}
              <code className="text-cyan-600">proyectos/casa-mama/config/</code> y, cuando activemos
              la fase correspondiente, regenere con{' '}
              <code className="text-cyan-600">build_all.py</code>.
            </p>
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

function PlanosPanel() {
  const files = [
    { name: 'Planta arquitectónica (SVG)', href: `${ASSET}/A01_planta_arquitectonica.svg`, icon: FileText },
    { name: 'Planta arquitectónica (PDF)', href: `${ASSET}/A01_planta_arquitectonica.pdf`, icon: FileText },
    { name: 'Planta arquitectónica (DXF)', href: `${ASSET}/A01_planta_arquitectonica.dxf`, icon: Download },
    { name: 'Ubicación / asoleamiento (PDF)', href: `${ASSET}/U00_ubicacion_asoleamiento.pdf`, icon: FileText },
    { name: 'Ubicación (PNG)', href: `${ASSET}/U00_ubicacion_asoleamiento.png`, icon: Box },
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <h2 className="mb-3 text-sm font-medium text-slate-400">Vista previa — planta (SVG)</h2>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${ASSET}/A01_planta_arquitectonica.svg`}
          alt="Planta arquitectónica"
          className="w-full rounded-lg border border-slate-700 bg-white"
        />
      </div>
      <div className="space-y-3">
        <h2 className="text-lg font-medium">Descargas</h2>
        {files.map((f) => (
          <a
            key={f.href}
            href={f.href}
            download
            className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 transition hover:border-cyan-800 hover:bg-slate-800"
          >
            <f.icon className="h-5 w-5 text-cyan-500" />
            <span>{f.name}</span>
          </a>
        ))}
      </div>
    </div>
  );
}