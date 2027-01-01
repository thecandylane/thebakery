// How the drawn ones of these worlds are put together: a body and a head from rows of letters, and from them the frames of a walk, a run, a meal and a sleep. Nose to the right; the last row is where the feet stand.
export type Rows = string[];
export const pic = (s: string): Rows => { const a = s.split('\n').map((r) => r.trim()).filter(Boolean), n = Math.max(...a.map((r) => r.length)); return a.map((r) => r.padEnd(n, '.')); };
const clear = (w: number, h: number) => Array.from({ length: h }, () => Array<string>(w).fill('.'));
type Grid = string[][];
export const lay = (g: Grid, rows: Rows, x: number, y: number, flip = false) => { rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const ch = r[flip ? r.length - 1 - i : i]!, a = x + i, b = y + j; if (ch !== '.' && g[b] && a >= 0 && a < g[b]!.length) g[b]![a] = ch; } }); return g; };
export const text = (g: Grid): Rows => g.map((r) => r.join(''));
export function rim(rows: Rows, k = 'k'): Rows {   // a dark line round it, so it stands against any sky
  const h = rows.length, w = rows[0]!.length, at = (x: number, y: number) => (rows[y]?.[x] ?? '.') !== '.';
  return Array.from({ length: h + 2 }, (_, j) => Array.from({ length: w + 2 }, (_, i) => { const x = i - 1, y = j - 1; return at(x, y) ? rows[y]![x]! : at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) ? k : '.'; }).join(''));
}
const foot = (rows: Rows): Rows => rows.slice(0, -1);   // the line under the feet goes: they stand on the ground
export const shut = (rows: Rows, by: string, e = 'e') => rows.map((r) => r.replaceAll(e, by));   // eyes closed

// ---- four legs
export interface Four { body: string; head: string; up: [number, number]; down: [number, number]; lie: [number, number]; legs: [number, number, number, number]; len: number; leg: string; far: string; hoof?: string; thick?: number; tail?: string; tailAt?: [number, number]; stride?: number; lid: string; wide?: number; line?: string }   // up, down, lie: where the head sits when it looks, eats and sleeps, from the body's corner; legs: far hind, near hind, far front, near front
export function four(o: Four): Record<string, Rows[]> {
  const body = pic(o.body), head = pic(o.head), tail = o.tail ? pic(o.tail) : null, bw = body[0]!.length, bh = body.length, t = o.thick ?? 1, L = o.len, st = o.stride ?? Math.max(1, Math.round(L * 0.45));
  const xs = [0, o.up[0], o.down[0], o.lie[0], o.tailAt?.[0] ?? 0], ys = [0, o.up[1], o.tailAt?.[1] ?? 0], x0 = -Math.min(...xs) + st, y0 = -Math.min(...ys) + 1;
  const W = x0 + Math.max(bw, o.up[0] + head[0]!.length, o.down[0] + head[0]!.length, o.lie[0] + head[0]!.length) + st, H = y0 + bh + L;
  const make = (off: number[], lift: number[], at: [number, number], dy = 0, low = false, sleeps = false, wag = 0): Rows => {
    const g = clear(W, H), drop = low ? L - 1 : dy, leg = (i: number) => { if (low) return; const x = x0 + o.legs[i]!, top = y0 + bh - 1 + dy, n = L - dy - lift[i]!; for (let j = 0; j <= n; j++) for (let k = 0; k < t; k++) { const a = Math.round(x + off[i]! * (j / Math.max(1, n)) ** 1.2) + k, b = top + j; if (g[b] && g[b]![a] !== undefined) g[b]![a] = j === n && o.hoof ? o.hoof : i % 2 ? o.leg : o.far; } };
    leg(0); leg(2);
    if (tail) lay(g, tail, x0 + o.tailAt![0], y0 + o.tailAt![1] + drop + wag);
    lay(g, body, x0, y0 + drop); leg(1); leg(3);
    if (low) for (const i of [1, 3]) for (let k = 0; k < 3 + t; k++) { const c = g[H - 1]!, a = x0 + o.legs[i]! + k - (i === 1 ? 1 : 0); if (a >= 0 && a < W) c[a] = k === 2 + t && o.hoof ? o.hoof : o.leg; }
    lay(g, sleeps ? shut(head, o.lid) : head, x0 + at[0], y0 + at[1] + (low ? L - 1 : dy));
    return foot(rim(text(g), o.line ?? 'k'));
  }, z = [0, 0, 0, 0], a = st;
  return {
    '': [make([a, -a, -a, a], z, o.up), make([0, 0, 0, 0], [0, 1, 1, 0], o.up, 0, false, false, 0), make([-a, a, a, -a], z, o.up), make([0, 0, 0, 0], [1, 0, 0, 1], o.up)],
    run: [make([-a - 1, -a, a, a + 1], [1, 1, 1, 1], o.up), make([a, a + 1, -a - 1, -a], [0, 1, 1, 0], [o.up[0], o.up[1] + 1], 0)],
    still: [make(z, z, o.up)], eat: [make(z, z, o.down), make(z, z, [o.down[0], o.down[1] + 1])], sleep: [make(z, z, o.lie, 0, true, true)], sit: [make(z, z, o.lie, 0, true)],
  };
}

// ---- two wings
export interface Wing { span: number; chord: number; sweep: number; main: string; tip: string; far: string; point?: boolean }   // span and chord in cells, sweep: how far the tip lies back; point: a narrow tip, as a falcon's; else fingers
export interface Bird { body: string; wing: Wing; at: [number, number]; sit: string; eat?: string; legs?: [number, number, number]; leg?: string; line?: boolean; lid?: string }   // at: the shoulder on the body; sit: folded; legs: two columns and their length
const wing = (o: Wing, up: number, far = false): [number, number, string][] => {   // up from 1, straight up, to -1
  const out: [number, number, string][] = [], n = Math.max(1, Math.round(o.span * Math.abs(up)));
  for (let i = 0; i <= n; i++) { const u = i / n, x0 = -o.sweep * u * (0.6 + 0.4 * Math.abs(up)), c = o.point ? o.chord * (1 - u) + 1.2 : o.chord * (1 - u ** 3 * 0.75) + (u > 0.65 ? 0.6 : 0); for (let k = 0; k < c; k++) { if (!o.point && u > 0.72 && k % 2 && n > 5) continue; out.push([Math.round(x0 - k * (0.8 + 0.2 * u)), -Math.sign(up) * i, far ? o.far : u > 0.6 || k > c * 0.62 && k > 1 ? o.tip : o.main]); } }
  return out;
};
export function bird(o: Bird): Record<string, Rows[]> {
  const body = pic(o.body), k = o.line === false ? null : 'k', S = o.wing.span + 1, W = Math.max(body[0]!.length, o.at[0] + 4) + 2, x0 = Math.max(0, o.wing.sweep + o.wing.chord - o.at[0]) + 1, top = Math.max(1, S - o.at[1]), H = top + Math.max(body.length, o.at[1] + S) + 1;
  const flap = (up: number): Rows => {
    const g = clear(W + x0, H), plot = (cells: [number, number, string][], dx: number) => { const q = clear(W + x0, H); for (const [x, y, c] of cells) { const a = x0 + o.at[0] + dx + x, b = top + o.at[1] + y; if (q[b] && q[b]![a] !== undefined) q[b]![a] = c; } const r = text(q); lay(g, k ? rim(r).slice(1, -1).map((s) => s.slice(1, -1)) : r, 0, 0); };
    plot(wing(o.wing, up, true), 2); lay(g, k ? rim(body) : body, x0 - (k ? 1 : 0), top - (k ? 1 : 0)); plot(wing(o.wing, up), 0); return text(g);
  };
  const sit = pic(o.sit), [a, b, n] = o.legs ?? [0, 0, 0], stand = (rows: Rows, f: number): Rows => { if (!n) return k ? foot(rim(rows)) : rows; const g = clear(rows[0]!.length, rows.length + n); lay(g, rows, 0, 0); for (let j = 0; j < n; j++) { const u = j === n - 1 ? 1 : 0; g[rows.length + j]![a + (f === 1 ? u : f === 3 ? -u : 0)] = o.leg ?? 'o'; g[rows.length + j]![b + (f === 1 ? -u : f === 3 ? u : 0)] = o.leg ?? 'o'; } return k ? foot(rim(text(g))) : text(g); };
  const eat = o.eat ? pic(o.eat) : sit;
  return { '': [flap(0.95), flap(0.45), flap(-0.75), flap(-0.3)], glide: [flap(0.28)], sit: [stand(sit, 0)], walk: [0, 1, 2, 3].map((f) => stand(sit, f)), eat: [stand(eat, 0), stand(sit, 0)], sleep: [stand(shut(sit, o.lid ?? 'b'), 0)] };
}
// Who sits, stands or sleeps still breathes and blinks: .n breathed out, the upper half one row lower; .b the eyes shut. The shell of the brains (islands-mind.ts) says when.
const out = (r: Rows): Rows => { const m = Math.ceil(r.length * 0.5); return r.map((row, j) => (j === 0 ? '.'.repeat(row.length) : j <= m ? r[j - 1]! : row)); }, blink = (r: Rows): Rows => r.map((row) => row.replace(/(.)e/g, (_, q) => (q === 'k' || q === '.' ? q + 'k' : q + q)));
export const RESTS = ['sit', 'still', 'sleep'];
export const flat = (name: string, f: Record<string, Rows[]>): Record<string, Rows[]> => Object.fromEntries(Object.entries(f).flatMap(([k, v]) => [[k ? `${name}.${k}` : name, v] as [string, Rows[]], ...(RESTS.includes(k) && v.length === 1 && v[0]!.length > 5 ? [[`${name}.${k}.n`, [out(v[0]!)]], [`${name}.${k}.b`, [k === 'sleep' ? v[0]! : blink(v[0]!)]]] as [string, Rows[]][] : [])]));   // goat, goat.run, goat.eat

export const bob = (rows: Rows, by: (x: number) => number): Rows => { const h = rows.length, w = rows[0]!.length, a = 2; return Array.from({ length: h + a * 2 }, (_, j) => Array.from({ length: w }, (_, i) => rows[j - a - Math.round(by(i))]?.[i] ?? '.').join('')); };
export const wave = (s: string | Rows, amp: number, long: number, to: number, line = true, n = 4): Rows[] => { const p = typeof s === 'string' ? pic(s) : s; return Array.from({ length: n }, (_, f) => { const r = bob(p, (x) => (x >= to ? 0 : Math.sin((x / long + f / n) * Math.PI * 2) * amp * Math.min(1, (to - x) / 6))); return line ? rim(r) : r; }); };
