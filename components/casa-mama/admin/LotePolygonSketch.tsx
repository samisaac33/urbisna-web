'use client';

import { edgeLengthsM } from '@/lib/casa-mama/geoCoords';
import {
  cardinal,
  edgeCardinal,
  polyPath,
  type LoteSketch,
  type Pt,
} from '@/lib/casa-mama/loteSketch';

export default function LotePolygonSketch({
  xy,
  frente,
  frente2,
  sketch,
  onSelectEdge,
}: {
  xy: Pt[];
  frente: number | null;
  frente2: number | null;
  sketch: LoteSketch;
  onSelectEdge: (i: number) => void;
}) {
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

  return (
    <svg
      viewBox={vb}
      className="h-80 w-full rounded-lg bg-slate-900"
      aria-label="Vista del lote. Clic en un lado para marcar el frente."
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
      {sketch.huella.length > 2 && (
        <path d={polyPath(sketch.huella)} fill="rgba(15,23,42,0.55)" stroke="#64748b" strokeWidth={sw * 0.6} />
      )}
      {sketch.rooms.map((r) => (
        <g key={r.id}>
          <path d={polyPath(r.points)} fill={r.fill} stroke="#0f172a" strokeWidth={sw * 0.4} />
          <text
            x={r.points.reduce((s, p) => s + p.x, 0) / r.points.length}
            y={-r.points.reduce((s, p) => s + p.y, 0) / r.points.length}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="#e2e8f0"
            fontSize={fs * 0.55}
            className="pointer-events-none select-none"
          >
            {r.label}
          </text>
        </g>
      ))}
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
          {frente2 != null ? ` · Calle 2 ${cardinal(xy[(frente2 + 1) % xy.length].x - xy[frente2].x, xy[(frente2 + 1) % xy.length].y - xy[frente2].y)}` : ''}
        </text>
      )}
    </svg>
  );
}
