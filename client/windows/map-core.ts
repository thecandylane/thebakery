// Pure logic of the Estate map: no DOM, no MapLibre.
import type { Machine } from '../types.ts';

export type At = NonNullable<Machine['at']>;
export type Placed = Machine & { at: At };
export type LngLat = [number, number];
export interface Box { west: number; south: number; east: number; north: number }
export interface LinkFeature { type: 'Feature'; properties: { a: string; b: string }; geometry: { type: 'MultiLineString'; coordinates: LngLat[][] } }
export interface LinkCollection { type: 'FeatureCollection'; features: LinkFeature[] }

export const placed = (ms: readonly Machine[]): Placed[] => ms.filter((m): m is Placed => !!m.at);

// ponytail: a plain min/max box. Machines on both sides of the antimeridian give a box that
// runs the long way round; homeView then shows the whole earth, which is what that case wants.
export function bounds(ms: readonly Machine[]): Box | null {
  const p = placed(ms);
  if (!p.length) return null;
  return {
    west: Math.min(...p.map((m) => m.at.lon)), east: Math.max(...p.map((m) => m.at.lon)),
    south: Math.min(...p.map((m) => m.at.lat)), north: Math.max(...p.map((m) => m.at.lat)),
  };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

// Zoom at which the globe fills most of a w by h pane (512 px tiles, so the globe is 512 * 2^z / PI wide).
export const farZoom = (w: number, h: number): number => clamp(Math.log2((Math.max(1, Math.min(w, h)) * 0.85 * Math.PI) / 512), 0, 3);

// Where the map rests: the middle of the box, the whole earth when the machines are far apart, closer when they are not.
export function homeView(ms: readonly Machine[], w: number, h: number): { center: LngLat; zoom: number } {
  const b = bounds(ms);
  if (!b) return { center: [0, 20], zoom: farZoom(w, h) };
  const span = Math.max(b.east - b.west, b.north - b.south);
  return {
    center: [(b.west + b.east) / 2, (b.south + b.north) / 2],
    zoom: farZoom(w, h) + clamp(Math.log2(180 / Math.max(span, 20)), 0, 3),
  };
}

// Great circle between two points, cut where it crosses the antimeridian so no segment spans the map.
export function arc(a: At, b: At): LngLat[][] {
  const rad = Math.PI / 180;
  const vec = (p: At): [number, number, number] => [Math.cos(p.lat * rad) * Math.cos(p.lon * rad), Math.cos(p.lat * rad) * Math.sin(p.lon * rad), Math.sin(p.lat * rad)];
  const [u, v] = [vec(a), vec(b)];
  const omega = Math.acos(clamp(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1));
  const n = Math.max(2, Math.ceil(omega / rad / 4));
  const pts: LngLat[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // ponytail: antipodal points have no single great circle, so they get a straight line
    const [s, e] = omega < 1e-6 || Math.PI - omega < 1e-6 ? [1 - t, t] : [Math.sin((1 - t) * omega) / Math.sin(omega), Math.sin(t * omega) / Math.sin(omega)];
    const x = s * u[0] + e * v[0], y = s * u[1] + e * v[1], z = s * u[2] + e * v[2];
    pts.push([Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad]);
  }
  pts[0] = [a.lon, a.lat];
  pts[n] = [b.lon, b.lat];
  const out: LngLat[][] = [[pts[0]!]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!;
    if (Math.abs(x1 - x0) > 180) {
      const edge = x0 > 0 ? 180 : -180;
      const y = y0 + ((y1 - y0) * (edge - x0)) / (x1 + (x0 > 0 ? 360 : -360) - x0);
      out.at(-1)!.push([edge, y]);
      out.push([[-edge, y]]);
    }
    out.at(-1)!.push([x1, y1]);
  }
  return out;
}

// One feature per linked pair, whichever side names the link. Unknown, unplaced and self links are skipped.
export function linkLines(ms: readonly Machine[]): LinkCollection {
  const by = new Map(placed(ms).map((m) => [m.id, m]));
  const seen = new Set<string>();
  const features: LinkFeature[] = [];
  for (const m of by.values()) {
    for (const id of m.links ?? []) {
      const other = by.get(id);
      const key = [m.id, id].sort().join('\0');
      if (!other || other === m || seen.has(key)) continue;
      seen.add(key);
      features.push({ type: 'Feature', properties: { a: m.id, b: id }, geometry: { type: 'MultiLineString', coordinates: arc(m.at, other.at) } });
    }
  }
  return { type: 'FeatureCollection', features };
}

// Ids of the machines linked to one, from either side, in list order. Unknown ids are left out.
export function neighbors(ms: readonly Machine[], id: string): string[] {
  const me = ms.find((m) => m.id === id);
  return ms.filter((m) => m.id !== id && (me?.links?.includes(m.id) || m.links?.includes(id))).map((m) => m.id);
}

// Palette name of a machine's marker: a node by load, a client by kind.
export type Tone = 'lgreen' | 'yellow' | 'lred' | 'lcyan' | 'gray';
export function markerColor(m: Pick<Machine, 'kind' | 'load'>): Tone {
  if (m.kind === 'client') return 'lcyan';
  if (typeof m.load !== 'number') return 'gray';
  return m.load >= 85 ? 'lred' : m.load >= 60 ? 'yellow' : 'lgreen';
}

// Frames of a marching dash: the same dash and gap, shifted a step further each frame.
export function dashFrames(dash: number, gap: number, steps: number): number[][] {
  return Array.from({ length: steps }, (_, i) => {
    const s = (i * (dash + gap)) / steps;
    return s < gap ? [0, s, dash, gap - s] : [s - gap, gap, dash - (s - gap), 0];
  });
}

// The shell handles asks in order and echoes each one that changes state.machine. Drop `id` and every ask before it from
// `sent`; true = this state is stale: an ask is still on its way, so the shell ends on that ask whatever this state says
// (a state sent before an ask arrived, an earlier echo, or a choice of the shell's own made before it). Nothing pending: false.
export function takeEcho(sent: string[], id: string): boolean {
  sent.splice(0, sent.indexOf(id) + 1);
  return sent.length > 0;
}
