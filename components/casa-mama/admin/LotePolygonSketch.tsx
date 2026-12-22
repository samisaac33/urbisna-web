'use client';

import { useRef } from 'react';
import { edgeLengthsM } from '@/lib/casa-mama/geoCoords';
import {
  cardinal,
  edgeCardinal,
  polyPath,
  type EffectiveRetiros,
  type LoteSketch,
  type Pt,
} from '@/lib/casa-mama/loteSketch';

export default function LotePolygonSketch({
  xy,
  frente,
  frente2,
  sketch,
  onSelectEdge,
  onHuellaDrag,
  draggable,
  huellaInvalid,
}: {
  xy: Pt[];
  frente: number | null;
  frente2: number | null;
  sketch: LoteSketch;
  onSelectEdge: (i: number) => void;
  onHuellaDrag?: (dx: number, dy: number) => void;
  draggable?: boolean;
  huellaInvalid?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const pad = 8;
  const xs = xy.map((p) => p.x);
  const ys = xy.map((p) => p.y);
  const minX = Math.min(...xs, 0);
  const maxX = Math.max(...xs, 1);
  const minY = Math.min(...ys, 0);
  const maxY = Math.max(...ys, 1);
  const w = Math.max(maxX - minX, 1);
  const h = Math.max(maxY - minY, 1);
  const extra = Math.max(w, h) * 0.12;
  const vb = `${minX - pad - extra} ${-(maxY + pad + extra)} ${w + (pad + extra) * 2} ${h + (pad + extra) * 2}`;
  const sw = Math.max(w, h) / 90;
  const fs = Math.max(w, h) / 26;
  const edges = edgeLengthsM(xy);
  const loteD = polyPath(xy);
  const huellaEdges = edgeLengthsM(sketch.huella);

  const worldFromClient = (clientX: number, clientY: number): Pt | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: -p.y };
  };

  return (
    <svg
      ref={svgRef}
      viewBox={vb}
      className="h-80 w-full touch-none rounded-lg bg-slate-900"
      aria-label="Vista del lote. Clic en un lado para marcar el frente. Arrastre la construcción."
      onPointerMove={(e) => {
        if (!drag.current || !onHuellaDrag) return;
        const p = worldFromClient(e.clientX, e.clientY);
        if (!p) return;
        onHuellaDrag(p.x - drag.current.x, p.y - drag.current.y);
        drag.current = p;
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerLeave={() => {
        drag.current = null;
      }}
    >
      {sketch.streetBands.map((band, i) => (
        <path key={`st${i}`} d={polyPath(band)} fill="rgba(148,163,184,0.22)" stroke="none" />
      ))}
      {loteD && (
        <path d={loteD} fill="rgba(15,23,42,0.4)" stroke="#334155" strokeWidth={sw} />
      )}
      {sketch.zona.length > 2 && (
        <path
          d={polyPath(sketch.zona)}
          fill="rgba(34,211,238,0.08)"
          stroke="#22d3ee"
          strokeWidth={sw * 0.7}
          strokeDasharray={`${sw * 3} ${sw * 2}`}
        />
      )}
      {xy.map((p, i) => {
        const j = (i + 1) % xy.length;
        const isF = i === frente;
        const isF2 = i === frente2;
        return (
          <line
            key={`e${i}`}
            x1={p.x}
            y1={-p.y}
            x2={xy[j].x}
            y2={-xy[j].y}
            stroke={isF ? '#22d3ee' : isF2 ? '#38bdf8' : '#22d3ee'}
            strokeWidth={isF || isF2 ? sw * 2.2 : sw}
            className="pointer-events-none"
          />
        );
      })}
      {xy.map((p, i) => {
        const j = (i + 1) % xy.length;
        return (
          <line
            key={`hit${i}`}
            x1={p.x}
            y1={-p.y}
            x2={xy[j].x}
            y2={-xy[j].y}
            stroke="transparent"
            strokeWidth={sw * 8}
            className="cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              onSelectEdge(i);
            }}
          >
            <title>
              Lado {i + 1}→{j + 1} ({edges[i]?.toFixed(1)} m) — clic para frente
            </title>
          </line>
        );
      })}
      {sketch.huella.length > 2 && (
        <path
          d={polyPath(sketch.huella)}
          fill={huellaInvalid ? 'rgba(239,68,68,0.28)' : 'rgba(251,191,36,0.28)'}
          stroke={huellaInvalid ? '#ef4444' : '#fbbf24'}
          strokeWidth={sw * 1.1}
          className={draggable ? 'cursor-grab' : undefined}
          onPointerDown={(e) => {
            if (!draggable || !onHuellaDrag) return;
            e.stopPropagation();
            (e.target as SVGElement).setPointerCapture?.(e.pointerId);
            const p = worldFromClient(e.clientX, e.clientY);
            if (p) drag.current = p;
          }}
        />
      )}
      {sketch.garaje.length > 2 && (
        <>
          <defs>
            <pattern
              id="garajeHatch"
              width={sw * 4}
              height={sw * 4}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line x1="0" y1="0" x2="0" y2={sw * 4} stroke="#7dd3fc" strokeWidth={sw * 0.7} />
            </pattern>
          </defs>
          <path
            d={polyPath(sketch.garaje)}
            fill="url(#garajeHatch)"
            stroke="#38bdf8"
            strokeWidth={sw * 0.9}
            className="pointer-events-none"
          />
        </>
      )}
      {sketch.huella.map((p, i) => {
        const j = (i + 1) % sketch.huella.length;
        const mx = (p.x + sketch.huella[j].x) / 2;
        const my = (p.y + sketch.huella[j].y) / 2;
        return (
          <text
            key={`hl${i}`}
            x={mx}
            y={-my - fs * 0.08}
            textAnchor="middle"
            fill={huellaInvalid ? '#fca5a5' : '#fde68a'}
            fontSize={fs * 0.52}
            className="pointer-events-none select-none"
          >
            {huellaEdges[i]?.toFixed(1)} m
          </text>
        );
      })}
      {sketch.garaje.length > 2 && (
        <text
          x={sketch.garaje.reduce((s, p) => s + p.x, 0) / sketch.garaje.length}
          y={-(sketch.garaje.reduce((s, p) => s + p.y, 0) / sketch.garaje.length)}
          textAnchor="middle"
          fill="#7dd3fc"
          fontSize={fs * 0.55}
          className="pointer-events-none select-none"
        >
          garaje
        </text>
      )}
      {xy.map((p, i) => {
        const j = (i + 1) % xy.length;
        const mx = (p.x + xy[j].x) / 2;
        const my = (p.y + xy[j].y) / 2;
        const isF = i === frente;
        const isF2 = i === frente2;
        return (
          <text
            key={`el${i}`}
            x={mx}
            y={-my - fs * 0.15}
            textAnchor="middle"
            fill={isF || isF2 ? '#67e8f9' : '#94a3b8'}
            fontSize={fs * 0.62}
            className="pointer-events-none select-none"
          >
            {isF ? 'FRENTE · ' : isF2 ? 'CALLE 2 · ' : ''}
            {edges[i]?.toFixed(1)} m
          </text>
        );
      })}
      {xy.map((p, i) => (
        <g key={`v${i}`}>
          <circle cx={p.x} cy={-p.y} r={sw * 1.6} fill="#0ea5e9" className="pointer-events-none" />
          <text
            x={p.x}
            y={-p.y - fs * 0.55}
            textAnchor="middle"
            fill="#e2e8f0"
            fontSize={fs * 0.7}
            className="pointer-events-none select-none"
          >
            {i + 1}
          </text>
        </g>
      ))}
      <g
        transform={`translate(${maxX + extra * 0.15}, ${-(maxY + extra * 0.2)})`}
        className="pointer-events-none"
      >
        <line x1={0} y1={fs * 1.4} x2={0} y2={0} stroke="#f8fafc" strokeWidth={sw * 0.8} />
        <polygon points={`0,${-fs * 0.15} ${-fs * 0.22},${fs * 0.35} ${fs * 0.22},${fs * 0.35}`} fill="#f8fafc" />
        <text x={0} y={-fs * 0.35} textAnchor="middle" fill="#f8fafc" fontSize={fs * 0.7}>
          N
        </text>
      </g>
      {frente != null && (
        <text
          x={(minX + maxX) / 2}
          y={-(minY - extra * 0.55)}
          textAnchor="middle"
          fill="#67e8f9"
          fontSize={fs * 0.7}
          className="pointer-events-none"
        >
          Frente {frente + 1}→{(frente + 1) % xy.length + 1} {edgeCardinal(xy, frente)}
          {frente2 != null
            ? ` · Calle 2 ${cardinal(xy[(frente2 + 1) % xy.length].x - xy[frente2].x, xy[(frente2 + 1) % xy.length].y - xy[frente2].y)}`
            : ''}
        </text>
      )}
    </svg>
  );
}

export function RetirosEfectivosLine({
  efectivos,
  mins,
}: {
  efectivos: EffectiveRetiros | null;
  mins: { frontal: number; lateral: number; posterior: number };
}) {
  if (!efectivos) return null;
  return (
    <p className="mt-2 text-xs text-slate-400">
      Retiros efectivos: frente {efectivos.frontal.toFixed(1)} m · laterales {efectivos.lateralA.toFixed(1)} /{' '}
      {efectivos.lateralB.toFixed(1)} m · posterior {efectivos.posterior.toFixed(1)} m
      <span className="text-slate-500">
        {' '}
        (mín. {mins.frontal} / {mins.lateral} / {mins.posterior})
      </span>
    </p>
  );
}

export function MiniSilhouette({
  xy,
  zona,
  huella,
  garaje,
  selected,
  label,
  onClick,
  invalid,
  warn,
}: {
  xy: Pt[];
  zona: Pt[];
  huella: Pt[];
  garaje?: Pt[];
  selected: boolean;
  label: string;
  onClick: () => void;
  invalid?: boolean;
  warn?: boolean;
}) {
  const all = [...xy, ...huella, ...(garaje ?? [])];
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const pad = Math.max(maxX - minX, maxY - minY) * 0.08 || 1;
  const vb = `${minX - pad} ${-(maxY + pad)} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`;
  return (
    <button
      type="button"
      onClick={invalid ? undefined : onClick}
      disabled={invalid}
      className={`rounded-lg border p-2 text-left ${
        invalid
          ? 'cursor-not-allowed border-red-500 bg-red-950/40 opacity-80'
          : selected
            ? 'border-amber-400 bg-slate-900'
            : warn
              ? 'border-amber-500/80 bg-slate-950 hover:border-amber-400'
              : 'border-slate-800 bg-slate-950 hover:border-slate-600'
      }`}
    >
      <svg viewBox={vb} className="h-24 w-full">
        <path d={polyPath(xy)} fill="rgba(15,23,42,0.5)" stroke="#475569" strokeWidth={0.35} />
        {zona.length > 2 && (
          <path d={polyPath(zona)} fill="none" stroke="#22d3ee" strokeWidth={0.25} strokeDasharray="0.8 0.5" />
        )}
        <path
          d={polyPath(huella)}
          fill={invalid ? 'rgba(239,68,68,0.35)' : 'rgba(251,191,36,0.35)'}
          stroke={invalid ? '#ef4444' : '#fbbf24'}
          strokeWidth={0.4}
        />
        {garaje && garaje.length > 2 && (
          <path d={polyPath(garaje)} fill="rgba(56,189,248,0.4)" stroke="#38bdf8" strokeWidth={0.35} />
        )}
      </svg>
      <span
        className={`mt-1 block text-xs ${
          invalid ? 'text-red-300' : selected ? 'text-amber-300' : warn ? 'text-amber-200' : 'text-slate-400'
        }`}
      >
        {label}
      </span>
    </button>
  );
}
