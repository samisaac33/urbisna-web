'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';
import type { DisciplineId } from '@/lib/casa-mama/costTracker';
import type { InstructionRefinePayload } from '@/lib/casa-mama/aiSchemas';
import {
  PLAN_SHEET_OPTIONS,
  defaultPlanSheetForDiscipline,
  type PlanSheetId,
} from '@/lib/casa-mama/planSheets';
import { Bot, ChevronDown, Loader2, RotateCcw, Wrench } from 'lucide-react';

type UiProfileKey = 'precision_neon_high' | 'tweak_neon_medium' | 'economy_hydrogen';

type Alerta = {
  disciplina?: string;
  nivel?: string;
  codigo?: string;
  mensaje?: string;
  elemento_id?: string;
};

type Snapshot = { id: string; timestamp: string; disciplina: string; label: string };

const PERFILES: { key: UiProfileKey; label: string }[] = [
  { key: 'precision_neon_high', label: 'Máxima Precisión (Neon High)' },
  { key: 'tweak_neon_medium', label: 'Ajuste Rápido (Neon Medium)' },
  { key: 'economy_hydrogen', label: 'Económico (Hydrogen)' },
];

export default function EstudioIaPanel({
  disciplina,
  onSuccess,
  alertasExternas,
}: {
  disciplina: DisciplineId;
  onSuccess?: () => void;
  alertasExternas?: Alerta[];
}) {
  const [instruccion, setInstruccion] = useState('');
  const [perfil, setPerfil] = useState<UiProfileKey>('economy_hydrogen');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [iaAlertas, setIaAlertas] = useState<Alerta[] | null>(null);
  const alertas = iaAlertas ?? alertasExternas ?? [];
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [lastSnapshot, setLastSnapshot] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [refineBeforeGenerate, setRefineBeforeGenerate] = useState(true);
  const [instruccionCompilada, setInstruccionCompilada] = useState<string | null>(null);
  const [refineAdvertencias, setRefineAdvertencias] = useState<string[]>([]);
  const [refinePeticiones, setRefinePeticiones] = useState<string[]>([]);
  const [refinePayload, setRefinePayload] = useState<InstructionRefinePayload | null>(null);
  const [planSheets, setPlanSheets] = useState<PlanSheetId[]>(() => [
    defaultPlanSheetForDiscipline(disciplina),
  ]);

  const togglePlanSheet = (id: PlanSheetId, checked: boolean) => {
    setPlanSheets((prev) => {
      if (id === 'all') {
        return checked ? ['all'] : [];
      }
      let next = prev.filter((x) => x !== 'all');
      if (checked) {
        if (!next.includes(id)) next = [...next, id];
      } else {
        next = next.filter((x) => x !== id);
      }
      if (!next.length) next = [defaultPlanSheetForDiscipline(disciplina)];
      return next;
    });
  };
  const [appliedJson, setAppliedJson] = useState<string | null>(null);
  const [showJson, setShowJson] = useState(false);

  const clearRefine = () => {
    setInstruccionCompilada(null);
    setRefineAdvertencias([]);
    setRefinePeticiones([]);
    setRefinePayload(null);
  };

  useEffect(() => {
    setPlanSheets([defaultPlanSheetForDiscipline(disciplina)]);
    clearRefine();
    setAppliedJson(null);
  }, [disciplina]);

  const loadSnapshots = useCallback(async () => {
    const r = await adminFetch('/api/admin/casa-mama/snapshots');
    if (r.ok) {
      const j = await r.json();
      setSnapshots((j.snapshots as Snapshot[]).filter((s) => s.disciplina === disciplina));
    }
  }, [disciplina]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const r = await adminFetch('/api/admin/casa-mama/snapshots');
      if (cancelled || !r.ok) return;
      const j = await r.json();
      setSnapshots((j.snapshots as Snapshot[]).filter((s) => s.disciplina === disciplina));
    })();
    return () => {
      cancelled = true;
    };
  }, [disciplina]);

  const runRefine = async (raw: string) => {
    const r = await adminFetch('/api/admin/casa-mama/ai/refine', {
      method: 'POST',
      body: JSON.stringify({ disciplina, instruccion: raw, perfil }),
    });
    const j = await r.json();
    if (!r.ok) {
      throw new Error(j.error ?? 'No se pudo refinar la instrucción');
    }
    const refined = j.refined as InstructionRefinePayload;
    setRefinePayload(refined);
    setInstruccionCompilada(refined.instruccion_compilada);
    setRefineAdvertencias(refined.advertencias ?? []);
    setRefinePeticiones(refined.peticiones ?? []);
  };

  const runIa = async (autoFix = false) => {
    setLoading(true);
    setError(null);
    const raw =
      autoFix && alertas.length
        ? `Corrige automáticamente estas alertas de ingeniería sin cambiar el programa general: ${JSON.stringify(alertas)}`
        : instruccion;

    try {
      if (
        refineBeforeGenerate &&
        !autoFix &&
        !instruccionCompilada?.trim() &&
        raw.trim()
      ) {
        await runRefine(raw);
        setLoading(false);
        return;
      }

      const text =
        !autoFix && instruccionCompilada?.trim() ? instruccionCompilada.trim() : raw;

      const r = await adminFetch('/api/admin/casa-mama/ai', {
        method: 'POST',
        body: JSON.stringify({
          disciplina,
          instruccion: text,
          perfil,
          forceNeonPrecision: disciplina === 'estructural' && autoFix,
          refinePayload: refinePayload,
          planSheets,
        }),
      });
      setLoading(false);
      const j = await r.json();
      if (!r.ok) {
        setError(j.error ?? 'Error en Estudio IA');
        return;
      }
      setIaAlertas(j.alertas ?? []);
      setLastSnapshot(j.snapshotId ? String(j.snapshotId) : null);
      setDraftNote(
        j.draft && j.draftReady
          ? 'Borrador A01 generado. El plano oficial no cambió hasta que pulses «Aplicar borrador» en la vista de planos.'
          : null,
      );
      if (j.json) {
        setAppliedJson(JSON.stringify(j.json, null, 2));
        setShowJson(true);
      }
      clearRefine();
      loadSnapshots();
      onSuccess?.();
    } catch (e) {
      setLoading(false);
      setError(e instanceof Error ? e.message : 'Error en Estudio IA');
    }
  };

  const rollback = async (id: string) => {
    setLoading(true);
    setError(null);
    const r = await adminFetch('/api/admin/casa-mama/rollback', {
      method: 'POST',
      body: JSON.stringify({ snapshotId: id }),
    });
    setLoading(false);
    if (r.ok) {
      onSuccess?.();
      loadSnapshots();
    } else {
      const j = await r.json();
      setError(j.error ?? 'No se pudo restaurar el snapshot');
    }
  };

  const errores = alertas.filter((a) => a.nivel === 'error');

  return (
    <aside className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 lg:sticky lg:top-4">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-cyan-300">
        <Bot className="h-4 w-4" />
        Estudio IA — {disciplina}
      </h3>

      <label className="mb-1 block text-[11px] uppercase tracking-wide text-slate-500">
        Instrucción (español)
      </label>
      <textarea
        className="mb-3 min-h-[88px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600"
        placeholder="Ej.: amplía el clóset 30 cm y desplaza la ventana del dormitorio…"
        value={instruccion}
        onChange={(e) => {
          setInstruccion(e.target.value);
          clearRefine();
        }}
      />

      <label className="mb-3 flex cursor-pointer items-start gap-2 text-xs text-slate-400">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={refineBeforeGenerate}
          onChange={(e) => {
            setRefineBeforeGenerate(e.target.checked);
            if (!e.target.checked) clearRefine();
          }}
        />
        <span>
          Refinar instrucción antes de generar (Hydrogen interpreta garaje, vestidor, IDs YAML)
        </span>
      </label>

      {instruccionCompilada && (
        <div className="mb-3 rounded-lg border border-violet-800/50 bg-violet-950/20 p-2">
          <p className="mb-1 text-[11px] font-semibold uppercase text-violet-300">
            Instrucción compilada (editable)
          </p>
          {refinePeticiones.length > 0 && (
            <ul className="mb-2 list-inside list-disc text-[10px] text-slate-400">
              {refinePeticiones.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <textarea
            className="mb-2 min-h-[72px] w-full rounded border border-violet-900/60 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
            value={instruccionCompilada}
            onChange={(e) => setInstruccionCompilada(e.target.value)}
          />
          {refineAdvertencias.length > 0 && (
            <ul className="mb-2 space-y-0.5 text-[10px] text-amber-200/90">
              {refineAdvertencias.map((a) => (
                <li key={a}>⚠ {a}</li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="text-[10px] text-slate-500 underline hover:text-slate-300"
            onClick={clearRefine}
          >
            Descartar refinamiento
          </button>
        </div>
      )}

      <p className="mb-1 text-[11px] uppercase tracking-wide text-slate-500">
        Planos a generar / regenerar
      </p>
      <ul className="mb-3 max-h-44 space-y-1 overflow-y-auto rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm">
        {PLAN_SHEET_OPTIONS.map((p) => {
          const checked = planSheets.includes(p.id);
          return (
            <li key={p.id}>
              <label className="flex cursor-pointer items-start gap-2 text-slate-200">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={checked}
                  onChange={(e) => togglePlanSheet(p.id, e.target.checked)}
                />
                <span className="leading-snug">{p.label}</span>
              </label>
            </li>
          );
        })}
      </ul>

      <label className="mb-1 block text-[11px] uppercase tracking-wide text-slate-500">
        Perfil de modelo
      </label>
      <select
        className="mb-3 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white"
        value={perfil}
        onChange={(e) => setPerfil(e.target.value as UiProfileKey)}
      >
        {PERFILES.map((p) => (
          <option key={p.key} value={p.key}>
            {p.label}
          </option>
        ))}
      </select>

      <Button
        type="button"
        className="mb-2 w-full bg-cyan-700 hover:bg-cyan-600"
        disabled={loading || (!instruccion.trim() && !instruccionCompilada?.trim())}
        onClick={() => runIa(false)}
      >
        {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        {instruccionCompilada
          ? 'Generar borrador con instrucción compilada'
          : refineBeforeGenerate
            ? 'Refinar y revisar'
            : 'Generar / Ajustar con Gemini'}
      </Button>

      {disciplina === 'estructural' && errores.length > 0 && (
        <Button
          type="button"
          variant="outline"
          className="mb-3 w-full border-amber-700 text-amber-200"
          disabled={loading}
          onClick={() => runIa(true)}
        >
          <Wrench className="mr-2 h-4 w-4" />
          Corregir automáticamente con Gemini Neon
        </Button>
      )}

      {error && (
        <p className="mb-3 rounded border border-red-900/50 bg-red-950/40 p-2 text-xs text-red-200">
          {error}
        </p>
      )}

      {draftNote && (
        <p className="mb-3 rounded border border-emerald-900/50 bg-emerald-950/30 p-2 text-xs text-emerald-100">
          {draftNote}
        </p>
      )}

      {appliedJson && (
        <div className="mb-3 rounded-lg border border-slate-700 bg-slate-950/60">
          <button
            type="button"
            className="flex w-full items-center justify-between px-2 py-2 text-left text-[11px] font-semibold uppercase text-slate-400"
            onClick={() => setShowJson((v) => !v)}
          >
            JSON aplicado al motor
            <ChevronDown
              className={`h-3 w-3 transition ${showJson ? 'rotate-180' : ''}`}
            />
          </button>
          {showJson && (
            <pre className="max-h-48 overflow-auto border-t border-slate-800 p-2 text-[10px] text-cyan-100/90">
              {appliedJson}
            </pre>
          )}
        </div>
      )}

      {alertas.length > 0 && (
        <div className="mb-3 rounded-lg border border-slate-700 bg-slate-950/60 p-2">
          <p className="mb-2 text-[11px] font-semibold uppercase text-slate-400">
            Alertas de verificación
          </p>
          <ul className="max-h-40 space-y-1 overflow-y-auto text-xs">
            {alertas.map((a, i) => (
              <li
                key={`${a.codigo}-${i}`}
                className={
                  a.nivel === 'error' ? 'text-red-300' : 'text-amber-200/90'
                }
              >
                [{a.codigo}] {a.mensaje}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <p className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase text-slate-500">
          <RotateCcw className="h-3 w-3" />
          Historial / Rollback
        </p>
        {lastSnapshot && (
          <p className="mb-1 text-[10px] text-slate-500">Último snapshot: {lastSnapshot}</p>
        )}
        <ul className="space-y-1 text-xs">
          {snapshots.slice(0, 5).map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2">
              <span className="truncate text-slate-400">
                {new Date(s.timestamp).toLocaleString('es-EC')}
              </span>
              <button
                type="button"
                className="shrink-0 text-cyan-400 hover:underline"
                onClick={() => rollback(s.id)}
              >
                Deshacer
              </button>
            </li>
          ))}
          {snapshots.length === 0 && (
            <li className="text-slate-600">Sin snapshots aún.</li>
          )}
        </ul>
      </div>
    </aside>
  );
}