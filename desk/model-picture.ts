// A model as a picture, for a chat that wants to see what it made and for the card of a file: drawn by hand into a field of points, each with how far away it is. It runs in the worker of model-work.ts; the letters are put on afterwards (board-picture.ts).
import { crc32, deflateSync } from 'node:zlib';
import { drawn } from '../client/solid-build.ts';
import type { Mesh } from '../client/solid-build.ts';
import { DIM, eye, LIGHT, matOf } from '../client/solid-core.ts';
import type { Solid, V3 } from '../client/solid-core.ts';

const chunk = (k: string, d: Buffer): Buffer => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(k, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
export function png(rgb: Uint8Array, w: number, h: number): Buffer { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1); const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8); return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]); }

export interface Shot { yaw: number; pitch: number }
const GROUND = [255, 255, 255], ROOM = 0.86, FINE = 2, HEAD = 56;   // HEAD: the two lines of words at the top of each shot, nothing is drawn under them
// Each shot is w by h, beside and under one another in two columns when there are more than one. All have one scale, so that they can be compared.
export function shoot(l: { s: Solid; mesh: Mesh }[], box: { min: V3; max: V3 }, shots: Shot[], w: number, h: number): { png: Buffer; w: number; h: number; scale: number } {
  const cols = shots.length > 1 ? 2 : 1, rows = Math.ceil(shots.length / cols), W = w * cols, H = h * rows, out = new Uint8Array(W * H * 3).fill(255), mid = box.min.map((v, i) => (v + box.max[i]!) / 2) as V3, half = box.max.map((v, i) => Math.max(0.01, v - box.min[i]!) / 2) as V3;
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], ways = shots.map((s) => eye(s.yaw, s.pitch)), reach = (u: V3) => half[0] * Math.abs(u[0]) + half[1] * Math.abs(u[1]) + half[2] * Math.abs(u[2]), scale = Math.min(...ways.map((e) => Math.min(w * ROOM / 2 / reach(e.r), (h - HEAD) * 0.94 / 2 / reach(e.u))));
  const ready = l.map(({ s, mesh }) => ({ g: drawn(mesh), m: matOf(s.turn), at: [s.x, s.y, s.z] as V3, c: [1, 3, 5].map((i) => parseInt(s.color.slice(i, i + 2), 16)) })), fw = w * FINE, fh = h * FINE, mh = (h + HEAD) / 2 * FINE, k = scale * FINE;
  shots.forEach((_, n) => {
    const { r, u, f } = ways[n]!, far = new Float32Array(fw * fh).fill(Infinity), rgb = new Uint8Array(fw * fh * 3); for (let i = 0; i < rgb.length; i++) rgb[i] = GROUND[i % 3]!;
    for (const { g, m, at, c } of ready) {
      const back = (v: V3): V3 => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]], R = back(r), U = back(u), F = back(f), o = at.map((v, i) => v - mid[i]!) as V3, ox = fw / 2 + dot(o, r) * k, oy = mh - dot(o, u) * k, oz = dot(o, f), L = [0, 1, 2].map((i) => LIGHT[0] * R[i]! + LIGHT[1] * U[i]! + LIGHT[2] * F[i]!) as V3;
      const P = g.pos, N = g.nor, n3 = P.length / 3, X = new Float32Array(n3), Y = new Float32Array(n3), Z = new Float32Array(n3), S = new Float32Array(n3); for (let i = 0; i < n3; i++) { const a = P[i * 3]!, b = P[i * 3 + 1]!, d = P[i * 3 + 2]!; X[i] = ox + (R[0] * a + R[1] * b + R[2] * d) * k; Y[i] = oy - (U[0] * a + U[1] * b + U[2] * d) * k; Z[i] = oz + F[0] * a + F[1] * b + F[2] * d; S[i] = DIM + (1 - DIM) * Math.max(0, N[i * 3]! * L[0] + N[i * 3 + 1]! * L[1] + N[i * 3 + 2]! * L[2]); }
      for (let t = 0; t < n3; t += 3) {
        const x0 = X[t]!, y0 = Y[t]!, x1 = X[t + 1]!, y1 = Y[t + 1]!, x2 = X[t + 2]!, y2 = Y[t + 2]!, area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(area) < 1e-9) continue;
        const ya = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), yb = Math.min(fh - 1, Math.floor(Math.max(y0, y1, y2) - 0.5)), xa = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), xb = Math.min(fw - 1, Math.floor(Math.max(x0, x1, x2) - 0.5));
        for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const px = x + 0.5, py = y + 0.5, b1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / area, b2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / area, b0 = 1 - b1 - b2; if (b0 < -1e-6 || b1 < -1e-6 || b2 < -1e-6) continue; const z = b0 * Z[t]! + b1 * Z[t + 1]! + b2 * Z[t + 2]!, i = y * fw + x; if (z >= far[i]!) continue; far[i] = z; const q = b0 * S[t]! + b1 * S[t + 1]! + b2 * S[t + 2]!; rgb[i * 3] = c[0]! * q; rgb[i * 3 + 1] = c[1]! * q; rgb[i * 3 + 2] = c[2]! * q; }
      }
    }
    // The edges, where nothing stands before them.
    const near = Math.hypot(...half) * 0.002; for (const { g, m, at } of ready) { const E = g.edge, to = (i: number): V3 => { const a = E[i]!, b = E[i + 1]!, d = E[i + 2]!, p: V3 = [m[0] * a + m[1] * b + m[2] * d + at[0] - mid[0], m[3] * a + m[4] * b + m[5] * d + at[1] - mid[1], m[6] * a + m[7] * b + m[8] * d + at[2] - mid[2]]; return [fw / 2 + dot(p, r) * k, mh - dot(p, u) * k, dot(p, f)]; }; for (let i = 0; i < E.length; i += 6) { const a = to(i), b = to(i + 3), n = Math.ceil(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), 1)); for (let q = 0; q <= n; q++) { const x = Math.round(a[0] + (b[0] - a[0]) * q / n - 0.5), y = Math.round(a[1] + (b[1] - a[1]) * q / n - 0.5), z = a[2] + (b[2] - a[2]) * q / n; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]] as const) { const j = (y + dy) * fw + x + dx; if (x + dx < 0 || x + dx >= fw || y + dy < 0 || y + dy >= fh || z > far[j]! + near) continue; rgb[j * 3] = rgb[j * 3]! * 0.35; rgb[j * 3 + 1] = rgb[j * 3 + 1]! * 0.35; rgb[j * 3 + 2] = rgb[j * 3 + 2]! * 0.35; } } } }
    const X0 = (n % cols) * w, Y0 = Math.floor(n / cols) * h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let j = 0; j < 3; j++) { let v = 0; for (let b = 0; b < FINE; b++) for (let a = 0; a < FINE; a++) v += rgb[((y * FINE + b) * fw + x * FINE + a) * 3 + j]!; out[((Y0 + y) * W + X0 + x) * 3 + j] = v / FINE / FINE; }
  });
  return { png: png(out, W, H), w: W, h: H, scale };
}
