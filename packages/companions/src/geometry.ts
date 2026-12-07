/**
 * Tiny path helpers. Everything here returns plain SVG path strings so the
 * same shapes render with DOM <svg> on web and react-native-svg on mobile.
 */
export type Point = readonly [number, number];

const r = (value: number) => Math.round(value * 100) / 100;

/** Closed smooth curve through every point (Catmull-Rom → cubic Bézier). */
export function smooth(points: readonly Point[], tension = 1): string {
  const n = points.length;
  if (n < 3) throw new Error("smooth() needs at least 3 points");
  const at = (i: number) => points[(i + n) % n];
  let d = `M${r(at(0)[0])} ${r(at(0)[1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1x = p1[0] + ((p2[0] - p0[0]) / 6) * tension;
    const c1y = p1[1] + ((p2[1] - p0[1]) / 6) * tension;
    const c2x = p2[0] - ((p3[0] - p1[0]) / 6) * tension;
    const c2y = p2[1] - ((p3[1] - p1[1]) / 6) * tension;
    d += ` C${r(c1x)} ${r(c1y)} ${r(c2x)} ${r(c2y)} ${r(p2[0])} ${r(p2[1])}`;
  }
  return `${d} Z`;
}

/** Open smooth curve (for strokes such as tails or stems). */
export function smoothOpen(points: readonly Point[], tension = 1): string {
  const n = points.length;
  const at = (i: number) => points[Math.max(0, Math.min(n - 1, i))];
  let d = `M${r(at(0)[0])} ${r(at(0)[1])}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1x = p1[0] + ((p2[0] - p0[0]) / 6) * tension;
    const c1y = p1[1] + ((p2[1] - p0[1]) / 6) * tension;
    const c2x = p2[0] - ((p3[0] - p1[0]) / 6) * tension;
    const c2y = p2[1] - ((p3[1] - p1[1]) / 6) * tension;
    d += ` C${r(c1x)} ${r(c1y)} ${r(c2x)} ${r(c2y)} ${r(p2[0])} ${r(p2[1])}`;
  }
  return d;
}

export function ellipse(cx: number, cy: number, rx: number, ry = rx): string {
  return `M${r(cx - rx)} ${r(cy)} A${r(rx)} ${r(ry)} 0 1 0 ${r(cx + rx)} ${r(cy)} A${r(rx)} ${r(ry)} 0 1 0 ${r(cx - rx)} ${r(cy)} Z`;
}

/** Points around an ellipse, starting at the top and going clockwise. */
export function ring(cx: number, cy: number, rx: number, ry: number, count: number, offset = 0): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const a = -Math.PI / 2 + offset + (i / count) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as const;
  });
}

/** Fluffy cloud / mochi outline made of outward scallops. */
export function cloud(cx: number, cy: number, rx: number, ry: number, bumps: number, puff = 0.62, offset = 0): string {
  const pts = ring(cx, cy, rx, ry, bumps, offset);
  let d = `M${r(pts[0][0])} ${r(pts[0][1])}`;
  for (let i = 0; i < bumps; i++) {
    const a = pts[i], b = pts[(i + 1) % bumps];
    const chord = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const radius = (chord / 2) / Math.max(0.2, Math.min(1, puff * 1.25));
    d += ` A${r(radius)} ${r(radius)} 0 0 1 ${r(b[0])} ${r(b[1])}`;
  }
  return `${d} Z`;
}

/** Soft, rounded star. */
export function star(cx: number, cy: number, outer: number, inner: number, points = 5, tension = 0.9, rotate = 0): string {
  const pts: Point[] = [];
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + rotate + (i / (points * 2)) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  return smooth(pts, tension);
}

/** Mirror points across a vertical axis (for symmetric parts). */
export function mirror(points: readonly Point[], axis = 64): Point[] {
  return points.map(([x, y]) => [axis * 2 - x, y] as const);
}

/** A leaf from base to tip, bulging to one side. */
export function leaf(base: Point, tip: Point, width: number): string {
  const [bx, by] = base, [tx, ty] = tip;
  const mx = (bx + tx) / 2, my = (by + ty) / 2;
  const len = Math.hypot(tx - bx, ty - by) || 1;
  const nx = -(ty - by) / len, ny = (tx - bx) / len;
  return `M${r(bx)} ${r(by)} Q${r(mx + nx * width)} ${r(my + ny * width)} ${r(tx)} ${r(ty)} Q${r(mx - nx * width * 0.35)} ${r(my - ny * width * 0.35)} ${r(bx)} ${r(by)} Z`;
}

/** Heart centred on (cx, cy). */
export function heart(cx: number, cy: number, size: number): string {
  const s = size / 2;
  return `M${r(cx)} ${r(cy + s * 0.9)} C${r(cx - s * 1.6)} ${r(cy - s * 0.1)} ${r(cx - s * 0.7)} ${r(cy - s * 1.3)} ${r(cx)} ${r(cy - s * 0.45)} C${r(cx + s * 0.7)} ${r(cy - s * 1.3)} ${r(cx + s * 1.6)} ${r(cy - s * 0.1)} ${r(cx)} ${r(cy + s * 0.9)} Z`;
}

/** Four-point sparkle. */
export function sparkle(cx: number, cy: number, size: number): string {
  const s = size / 2, k = s * 0.22;
  return `M${r(cx)} ${r(cy - s)} Q${r(cx + k)} ${r(cy - k)} ${r(cx + s)} ${r(cy)} Q${r(cx + k)} ${r(cy + k)} ${r(cx)} ${r(cy + s)} Q${r(cx - k)} ${r(cy + k)} ${r(cx - s)} ${r(cy)} Q${r(cx - k)} ${r(cy - k)} ${r(cx)} ${r(cy - s)} Z`;
}
