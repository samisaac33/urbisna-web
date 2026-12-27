'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import type { VectorRoom } from '@/lib/casa-mama/vectorAssist';
import { VECTOR_GRID_M } from '@/lib/casa-mama/vectorGeometry';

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

function svgToLocal(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
  D: number,
): [number, number] {
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return [0, 0];
  const p = pt.matrixTransform(ctm.inverse());
  return [p.x, D - p.y];
}

export default function VectorRoomCanvas({
  W,
  D,
  rooms,
  selectedId,
  onSelect,
  onVertexMove,
  onVertexDragEnd,
  showGrid = true,
}: {
  W: number;
  D: number;
  rooms: VectorRoom[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onVertexMove: (roomId: string, vertexIndex: number, x: number, y: number) => void;
  onVertexDragEnd?: () => void;
  showGrid?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ roomId: string; vi: number } | null>(null);

  const pad = 0.35;
  const viewW = W + pad * 2;
  const viewH = D + pad * 2;

  const sorted = useMemo(
    () => [...rooms].sort((a, b) => ringArea(b.vertices_local_m) - ringArea(a.vertices_local_m)),
    [rooms],
  );

  const selectedRoom = rooms.find((r) => r.id === selectedId) ?? null;

  const gridLines = useMemo(() => {
    if (!showGrid || VECTOR_GRID_M <= 0) return null;
    const els: React.ReactElement[] = [];
    for (let x = 0; x <= W + 0.001; x += VECTOR_GRID_M) {
      els.push(
        <line
          key={`gx-${x}`}
          x1={x}
          y1={0}
          x2={x}
          y2={D}
          stroke="#e2e8f0"
          strokeWidth={0.03}
        />,
      );
    }
    for (let y = 0; y <= D + 0.001; y += VECTOR_GRID_M) {
      const sy = D - y;
      els.push(
        <line
          key={`gy-${y}`}
          x1={0}
          y1={sy}
          x2={W}
          y2={sy}
          stroke="#e2e8f0"
          strokeWidth={0.03}
        />,
      );
    }
    return <g pointerEvents="none">{els}</g>;
  }, [D, W, showGrid]);

  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      if (!drag || !svgRef.current) return;
      const [x, y] = svgToLocal(svgRef.current, e.clientX, e.clientY, D);
      onVertexMove(drag.roomId, drag.vi, x, y);
    },
    [D, drag, onVertexMove],
  );

  const endDrag = useCallback(() => {
    setDrag(null);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', endDrag);
    onVertexDragEnd?.();
  }, [onPointerMove, onVertexDragEnd]);

  const startDrag = (roomId: string, vi: number, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDrag({ roomId, vi });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endDrag);
  };

  return (
    <svg
      ref={svgRef}
      viewBox={`${-pad} ${-pad} ${viewW} ${viewH}`}
      className="h-56 w-full touch-none rounded border border-slate-700 bg-white"
      role="img"
      aria-label="Recintos; arrastre vértices (snap 5 cm, esquinas enlazadas)"
    >
      <rect x={0} y={0} width={W} height={D} fill="#f8fafc" stroke="#334155" strokeWidth={0.08} />
      {gridLines}
      {sorted.map((room, i) => {
        const pts = room.vertices_local_m.map(([x, y]) => `${x},${D - y}`).join(' ');
        const color = COLORS[i % COLORS.length];
        const active = room.id === selectedId || room.id === hover;
        const cx =
          room.vertices_local_m.reduce((s, p) => s + p[0], 0) / room.vertices_local_m.length;
        const cy =
          room.vertices_local_m.reduce((s, p) => s + p[1], 0) / room.vertices_local_m.length;
        const isSelected = room.id === selectedId;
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
            {isSelected &&
              room.vertices_local_m.map(([x, y], vi) => (
                <circle
                  key={`${room.id}-v${vi}`}
                  cx={x}
                  cy={D - y}
                  r={0.22}
                  fill="#fbbf24"
                  stroke="#0f172a"
                  strokeWidth={0.05}
                  className="cursor-grab"
                  onPointerDown={(e) => startDrag(room.id, vi, e)}
                />
              ))}
          </g>
        );
      })}
      {selectedRoom && drag && (
        <text x={0.2} y={D - 0.25} fontSize={0.28} fill="#475569" pointerEvents="none">
          Vértice {drag.vi + 1}/{selectedRoom.vertices_local_m.length} · grilla {VECTOR_GRID_M} m
        </text>
      )}
    </svg>
  );
}