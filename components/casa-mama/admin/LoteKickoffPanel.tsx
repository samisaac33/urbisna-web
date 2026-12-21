'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';
import {
  edgeLengthsM,
  isValidPolygon,
  parseCoordLine,
  polygonAreaM2,
  toLocalMeters,
} from '@/lib/casa-mama/geoCoords';
import { DEFAULT_PROGRAM, type LoteProgram } from '@/lib/casa-mama/loteProgram';
import { MapPin, Plus, Trash2 } from 'lucide-react';

type Row = { raw: string };

export default function LoteKickoffPanel({
  projectName,
  onAfterGenerate,
}: {
  projectName: string;
  onAfterGenerate: () => void;
}) {
  const [rows, setRows] = useState<Row[]>([{ raw: '' }, { raw: '' }, { raw: '' }, { raw: '' }]);
  const [program, setProgram] = useState<LoteProgram>(DEFAULT_PROGRAM);
  const [frontal, setFrontal] = useState(1.8);
  const [lateral, setLateral] = useState(1.5);
  const [posterior, setPosterior] = useState(3);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    void adminFetch('/api/admin/casa-mama/lote').then(async (r) => {
      if (!r.ok) return;
      const j = (await r.json()) as {
        vertices?: { lat: number; lon: number }[];
        program?: { program?: LoteProgram };
      };
      if (j.vertices?.length) {
        setRows(j.vertices.map((v) => ({ raw: `${v.lat.toFixed(7)}, ${v.lon.toFixed(7)}` })));
      }
      if (j.program?.program) setProgram({ ...DEFAULT_PROGRAM, ...j.program.program });
    });
  }, []);

  const parsed = useMemo(
    () => rows.map((row) => parseCoordLine(row.raw)).filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [rows],
  );
  const xy = useMemo(() => toLocalMeters(parsed), [parsed]);
  const area = polygonAreaM2(xy);
  const edges = edgeLengthsM(xy);
  const okPoly = isValidPolygon(xy);

  const setRow = (i: number, raw: string) => {
    setRows((prev) => prev.map((r, k) => (k === i ? { raw } : r)));
  };

  const save = async (generateDraft: boolean) => {
    if (!okPoly) return;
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
        generateDraft,
      }),
    });
    setBusy(false);
    if (!r.ok) {
      const j = (await r.json()) as { error?: string };
      setErr(j.error ?? 'No se pudo guardar');
      return;
    }
    setMsg(generateDraft ? 'Primer borrador en curso — revise Arquitectónico.' : 'Lote guardado.');
    if (generateDraft) onAfterGenerate();
  };

  const pad = 12;
  const xs = xy.map((p) => p.x);
  const ys = xy.map((p) => p.y);
  const minX = Math.min(...xs, 0);
  const maxX = Math.max(...xs, 1);
  const minY = Math.min(...ys, 0);
  const maxY = Math.max(...ys, 1);
  const w = Math.max(maxX - minX, 1);
  const h = Math.max(maxY - minY, 1);
  const vb = `${minX - pad} ${-(maxY + pad)} ${w + pad * 2} ${h + pad * 2}`;
  const d = xy.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${-p.y}`).join(' ') + (xy.length > 2 ? ' Z' : '');

  return (
    <div className="grid gap-6 lg:grid-cols-2">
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
        <h3 className="mb-3 text-sm uppercase tracking-wide text-slate-500">Polígono</h3>
        <svg viewBox={vb} className="h-64 w-full rounded-lg bg-slate-900" aria-label="Vista del lote">
          {d && (
            <path d={d} fill="rgba(34,211,238,0.15)" stroke="#22d3ee" strokeWidth={Math.max(w, h) / 80} />
          )}
        </svg>
        {okPoly && (
          <ul className="mt-3 space-y-1 text-xs text-slate-400">
            {edges.map((len, i) => (
              <li key={i}>
                Lado {i + 1}→{(i + 1) % edges.length + 1}: {len.toFixed(2)} m
              </li>
            ))}
          </ul>
        )}
      </section>

      {okPoly && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-2">
          <h2 className="mb-4 text-lg font-medium">Programa arquitectónico</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Select
              label="Estructura"
              value={program.estructura}
              onChange={(v) => setProgram((p) => ({ ...p, estructura: v as LoteProgram['estructura'] }))}
              options={[
                ['hormigon', 'Hormigón armado'],
                ['metalica', 'Metálica'],
              ]}
            />
            <Select
              label="Pisos"
              value={String(program.pisos)}
              onChange={(v) => setProgram((p) => ({ ...p, pisos: Number(v) }))}
              options={['1', '2', '3', '4'].map((n) => [n, n])}
            />
            <Select
              label="Habitaciones"
              value={String(program.habitaciones)}
              onChange={(v) => setProgram((p) => ({ ...p, habitaciones: Number(v) }))}
              options={['1', '2', '3', '4', '5', '6'].map((n) => [n, n])}
            />
            <Select
              label="Baños"
              value={String(program.banos)}
              onChange={(v) => setProgram((p) => ({ ...p, banos: Number(v) }))}
              options={['1', '2', '3', '4'].map((n) => [n, n])}
            />
            <label className="block text-sm">
              <span className="mb-1 block text-[11px] uppercase text-slate-500">m² construcción</span>
              <input
                type="number"
                min={30}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                value={program.areaConstruccionM2}
                onChange={(e) =>
                  setProgram((p) => ({ ...p, areaConstruccionM2: Number(e.target.value) || 0 }))
                }
              />
            </label>
            <Select
              label="Garaje"
              value={program.garaje}
              onChange={(v) => setProgram((p) => ({ ...p, garaje: v as LoteProgram['garaje'] }))}
              options={[
                ['no', 'No'],
                ['1', '1 vehículo'],
                ['2', '2 vehículos'],
              ]}
            />
            <Select
              label="Cubierta"
              value={program.cubierta}
              onChange={(v) => setProgram((p) => ({ ...p, cubierta: v as LoteProgram['cubierta'] }))}
              options={[
                ['metalica', 'Metálica'],
                ['teja', 'Teja'],
                ['losa', 'Losa hormigón'],
              ]}
            />
            <Select
              label="Uso"
              value={program.uso}
              onChange={(v) => setProgram((p) => ({ ...p, uso: v as LoteProgram['uso'] }))}
              options={[
                ['vivienda', 'Vivienda unifamiliar'],
                ['mixto', 'Mixto'],
              ]}
            />
            <Select
              label="Acceso"
              value={program.acceso}
              onChange={(v) => setProgram((p) => ({ ...p, acceso: v as LoteProgram['acceso'] }))}
              options={[
                ['una_calle', 'Un frente'],
                ['esquinero', 'Esquinero'],
              ]}
            />
            <Select
              label="Estilo"
              value={program.estilo}
              onChange={(v) => setProgram((p) => ({ ...p, estilo: v as LoteProgram['estilo'] }))}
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
                onChange={(e) => setProgram((p) => ({ ...p, ciudad: e.target.value }))}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[11px] uppercase text-slate-500">Retiro frontal m</span>
              <input
                type="number"
                step="0.1"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                value={frontal}
                onChange={(e) => setFrontal(Number(e.target.value))}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[11px] uppercase text-slate-500">Retiro lateral m</span>
              <input
                type="number"
                step="0.1"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                value={lateral}
                onChange={(e) => setLateral(Number(e.target.value))}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[11px] uppercase text-slate-500">Retiro posterior m</span>
              <input
                type="number"
                step="0.1"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                value={posterior}
                onChange={(e) => setPosterior(Number(e.target.value))}
              />
            </label>
          </div>
          <label className="mt-4 block text-sm">
            <span className="mb-1 block text-[11px] uppercase text-slate-500">
              Indicaciones extra (opcional)
            </span>
            <textarea
              className="h-24 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              placeholder="Ej. patio posterior, cocina abierta, accesibilidad…"
              value={program.notas}
              onChange={(e) => setProgram((p) => ({ ...p, notas: e.target.value }))}
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => void save(false)}>
              Guardar lote
            </Button>
            <Button
              type="button"
              className="bg-cyan-700 hover:bg-cyan-600"
              disabled={busy}
              onClick={() => void save(true)}
            >
              {busy ? 'Generando…' : 'Generar primer borrador'}
            </Button>
          </div>
          {err && <p className="mt-3 text-sm text-amber-300">{err}</p>}
          {msg && <p className="mt-3 text-sm text-emerald-400">{msg}</p>}
        </section>
      )}
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][] | string[][];
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-[11px] uppercase text-slate-500">{label}</span>
      <select
        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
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
