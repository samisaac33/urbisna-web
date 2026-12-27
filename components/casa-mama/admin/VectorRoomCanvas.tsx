'use client';

import { useMemo, useState } from 'react';
import type { VectorRoom } from '@/lib/casa-mama/vectorAssist';

const COLORS = [
  '#0e7490',
  '#7c3aed',
  '#b45309',
  '#15803d',
  '#be185d',
  '#4338ca',
  '#0f766e',
  '#a16207',
];

function ringArea(verts: [number, number][]): number {
  if (verts.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < verts.length; i++) {
    const [x1, y1] = verts[i];
    const [x2, y2] = verts[(i + 1) % verts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

export default function VectorRoomCanvas({
  W,
  D,
  rooms,
  selectedId,
  onSelect,
}: {
  W: number;
  D: number;
  rooms: VectorRoom[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const pad = 0.35;
  const viewW = W + pad * 2;
  const viewH = D + pad * 2;

  const sorted = useMemo(
    () => [...rooms].sort((a, b) => ringArea(b.vertices_local_m) - ringArea(a.vertices_local_m)),
    [rooms],
  );

  return (
    <svg
      viewBox={`${-pad} ${-pad} ${viewW} ${viewH}`}
      className="h-48 w-full rounded border border-slate-700 bg-white"
      role="img"
      aria-label="Recintos propuestos"
    >
      <rect x={0} y={0} width={W} height={D} fill="#f8fafc" stroke="#334155" strokeWidth={0.08} />
      {sorted.map((room, i) => {
        const pts = room.vertices_local_m.map(([x, y]) => `${x},${D - y}`).join(' ');
        const color = COLORS[i % COLORS.length];
        const active = room.id === selectedId || room.id === hover;
        const cx =
          room.vertices_local_m.reduce((s, p) => s + p[0], 0) / room.vertices_local_m.length;
        const cy =
          room.vertices_local_m.reduce((s, p) => s + p[1], 0) / room.vertices_local_m.length;
        return (
          <g key={room.id}>
            <polygon
              points={pts}
              fill={color}
              fillOpacity={active ? 0.45 : 0.28}
              stroke={active ? '#0f172a' : '#475569'}
              strokeWidth={active ? 0.12 : 0.06}
              className="cursor-pointer"
              onClick={() => onSelect(room.id === selectedId ? null : room.id)}
              onMouseEnter={() => setHover(room.id)}
              onMouseLeave={() => setHover(null)}
            />
            <text
              x={cx}
              y={D - cy}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={Math.min(W, D) * 0.09}
              fill="#0f172a"
              pointerEvents="none"
            >
              {room.nombre.length > 14 ? `${room.nombre.slice(0, 12)}…` : room.nombre}
            </text>
          </g>
        );
      })}
    </svg>
  );
}