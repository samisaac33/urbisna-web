'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';
import { THEME_CATALOG } from '@/lib/marketing-b2c/editorialThemes';
import { FEED_DESIGN_STYLES } from '@/lib/marketing-b2c/feedDesignStyles';
import type {
  BrandingPolicy,
  ContentPillar,
  EditorialGoal,
  FeedDesignStyle,
  GeneratedPiece,
  IgPlacement,
  ProgramSlotBase,
} from '@/lib/marketing-b2c/types';

type PropertyRow = { id: number; title: string; location: string };

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      {children}
    </div>
  );
}

export default function ManualGenerationForm({
  properties,
  appliedSlot,
  onGenerated,
}: {
  properties: PropertyRow[];
  appliedSlot?: ProgramSlotBase | null;
  onGenerated?: (piece: GeneratedPiece, slot: ProgramSlotBase) => void;
}) {
  const [highlights, setHighlights] = useState<string[]>(['theme:propiedad_destacada']);
  const [count, setCount] = useState(1);
  const [placement, setPlacement] = useState<IgPlacement>('feed');
  const [feedStyle, setFeedStyle] = useState<FeedDesignStyle>('editorial_premium');
  const [pillar, setPillar] = useState<ContentPillar>('producto');
  const [goal, setGoal] = useState<EditorialGoal>('alcance');
  const [branding, setBranding] = useState<BrandingPolicy>('auto');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ slot: ProgramSlotBase; generated: GeneratedPiece } | null>(
    null,
  );

  useEffect(() => {
    if (!appliedSlot) return;
    setHighlights([appliedSlot.highlightTarget]);
    setPlacement(appliedSlot.kind === 'feed' ? 'feed' : appliedSlot.kind);
    if (appliedSlot.feedDesignStyle) setFeedStyle(appliedSlot.feedDesignStyle);
    setPillar(appliedSlot.pillar);
    setGoal(appliedSlot.editorialGoal);
  }, [appliedSlot]);

  const toggleHighlight = (value: string) => {
    setHighlights((prev) => {
      if (prev.includes(value)) return prev.filter((v) => v !== value);
      if (prev.length >= 3) return [...prev.slice(1), value];
      return [...prev, value];
    });
  };

  const runGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await adminFetch('/api/admin/marketing-b2c/generate', {
        method: 'POST',
        body: JSON.stringify({
          manual: {
            highlightTargets: highlights,
            imageCount: count,
            placement,
            feedDesignStyle: placement === 'feed' ? feedStyle : undefined,
            pillar,
            editorialGoal: goal,
            branding,
          },
          branding,
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? 'Error al generar');
      const first = j.pieces?.[0];
      if (first) {
        setPreview(first);
        onGenerated?.(first.generated, first.slot);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setLoading(false);
    }
  };

  const downloadImage = () => {
    if (!preview?.generated.imageBase64) return;
    const a = document.createElement('a');
    a.href = `data:${preview.generated.mimeType ?? 'image/png'};base64,${preview.generated.imageBase64}`;
    a.download = `ig-${preview.slot.id}.png`;
    a.click();
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-base font-semibold text-slate-900">Generación manual</h3>

      <Field label="Objetivo / highlight (máx. 3)">
        <div className="max-h-40 space-y-2 overflow-y-auto text-sm">
          <p className="font-medium text-slate-600">Temas editoriales</p>
          {THEME_CATALOG.slice(0, 12).map((t) => (
            <label key={t.id} className="flex gap-2">
              <input
                type="checkbox"
                checked={highlights.includes(`theme:${t.id}`)}
                onChange={() => toggleHighlight(`theme:${t.id}`)}
              />
              {t.label}
            </label>
          ))}
          {properties.length > 0 && (
            <>
              <p className="mt-2 font-medium text-slate-600">Catálogo</p>
              {properties.slice(0, 8).map((p) => (
                <label key={p.id} className="flex gap-2">
                  <input
                    type="checkbox"
                    checked={highlights.includes(`property:${p.id}`)}
                    onChange={() => toggleHighlight(`property:${p.id}`)}
                  />
                  #{p.id} {p.title}
                </label>
              ))}
            </>
          )}
        </div>
      </Field>

      <Field label="Cantidad (1–5)">
        <input
          type="number"
          min={1}
          max={5}
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
          className="w-20 rounded border px-2 py-1"
        />
      </Field>

      <Field label="Ubicación IG">
        <select
          value={placement}
          onChange={(e) => setPlacement(e.target.value as IgPlacement)}
          className="rounded border px-2 py-1"
        >
          <option value="feed">Feed (4:5)</option>
          <option value="story">Historia (9:16)</option>
          <option value="reel">Reel portada (9:16)</option>
        </select>
      </Field>

      {placement === 'feed' && (
        <Field label="Estilo feed">
          <select
            value={feedStyle}
            onChange={(e) => setFeedStyle(e.target.value as FeedDesignStyle)}
            className="w-full rounded border px-2 py-1 text-sm"
          >
            {(Object.keys(FEED_DESIGN_STYLES) as FeedDesignStyle[]).map((k) => (
              <option key={k} value={k}>
                {FEED_DESIGN_STYLES[k].label}
              </option>
            ))}
          </select>
        </Field>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Pilar">
          <select
            value={pillar}
            onChange={(e) => setPillar(e.target.value as ContentPillar)}
            className="w-full rounded border px-2 py-1"
          >
            <option value="educativo">Educativo</option>
            <option value="prueba_social">Prueba social</option>
            <option value="conversion">Conversión</option>
            <option value="temporada">Temporada</option>
            <option value="producto">Producto</option>
          </select>
        </Field>
        <Field label="Objetivo editorial">
          <select
            value={goal}
            onChange={(e) => setGoal(e.target.value as EditorialGoal)}
            className="w-full rounded border px-2 py-1"
          >
            <option value="alcance">Alcance</option>
            <option value="autoridad">Autoridad</option>
            <option value="conversion">Conversión</option>
            <option value="engagement">Engagement</option>
          </select>
        </Field>
      </div>

      <Field label="Branding">
        <select
          value={branding}
          onChange={(e) => setBranding(e.target.value as BrandingPolicy)}
          className="rounded border px-2 py-1"
        >
          <option value="auto">Auto (logo solo feed 1 programa)</option>
          <option value="with_logo">Con logo</option>
          <option value="no_logo">Sin logo</option>
        </select>
      </Field>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Button type="button" onClick={runGenerate} disabled={loading || highlights.length === 0}>
        {loading ? 'Generando…' : 'Generar pieza'}
      </Button>

      {preview && (
        <div className="space-y-2 border-t pt-4 text-sm">
          <p className="font-medium">{preview.generated.headline}</p>
          {preview.generated.imageBase64 && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              alt=""
              className="max-h-64 rounded border object-contain"
              src={`data:${preview.generated.mimeType ?? 'image/png'};base64,${preview.generated.imageBase64}`}
            />
          )}
          <textarea
            readOnly
            className="h-28 w-full rounded border p-2 text-xs"
            value={preview.generated.captionInstagram}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={downloadImage}>
              Descargar imagen
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigator.clipboard.writeText(preview.generated.captionInstagram)}
            >
              Copiar caption
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}