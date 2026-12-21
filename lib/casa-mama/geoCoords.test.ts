import { describe, expect, it } from 'vitest';
import { parseCoordLine, parseDmsAll, polygonAreaM2, toLocalMeters } from '@/lib/casa-mama/geoCoords';

describe('parseCoordLine', () => {
  it('parsea DMS Ecuador', () => {
    const p = parseCoordLine(`1°02'03.57"S 80°28'23.99"W`);
    expect(p).not.toBeNull();
    expect(p!.lat).toBeCloseTo(-(1 + 2 / 60 + 3.57 / 3600), 5);
    expect(p!.lon).toBeCloseTo(-(80 + 28 / 60 + 23.99 / 3600), 5);
  });

  it('parsea decimal', () => {
    const p = parseCoordLine('-1.034331, -80.473422');
    expect(p).toEqual({ lat: -1.034331, lon: -80.473422 });
  });
});

describe('toLocalMeters', () => {
  it('origen en el primer punto', () => {
    const xy = toLocalMeters([
      { lat: -1.03, lon: -80.47 },
      { lat: -1.03, lon: -80.469 },
    ]);
    expect(xy[0]).toEqual({ x: 0, y: 0 });
    expect(xy[1].x).toBeGreaterThan(50);
    expect(Math.abs(xy[1].y)).toBeLessThan(1);
  });
});

describe('polygonAreaM2', () => {
  it('rectángulo 20×12', () => {
    expect(
      polygonAreaM2([
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 12 },
        { x: 0, y: 12 },
      ]),
    ).toBeCloseTo(240, 5);
  });
});

describe('parseDmsAll', () => {
  it('varios pares en un bloque', () => {
    const pts = parseDmsAll(
      `1°02'03.57"S 80°28'23.99"W\n1°02'04.00"S 80°28'22.00"W`,
    );
    expect(pts.length).toBe(2);
  });
});
