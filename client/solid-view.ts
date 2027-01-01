// A model on the screen: bodies with a light from the left, their edges, holes one looks through, and a grid in millimetres. WebGL and nothing else; what is chosen and pulled is solid-edit.ts, the phone takes this alone.
// How one looks: yaw and pitch (solid-core.ts, eye), the point in the middle, and how many pixels a millimetre has there. flat: without perspective, for the front, the side and from above.
import type { Drawn } from './solid-build.ts';
import { DIM, eye, LIGHT, matOf } from './solid-core.ts';
import type { Box, M3, V3 } from './solid-core.ts';

export interface Item { id: string; key: string; at: V3; turn: V3; color: string; ghost?: boolean; faint?: boolean; edge?: string }   // key: which body; ghost: a hole; edge: the colour of its edges
export interface Look { yaw: number; pitch: number; at: V3; zoom: number; flat: boolean }
export interface Hit { id: string; at: V3; far: number }

const HEAD = '#version 300 es\nprecision highp float;', WAY = 'uniform mat3 M; uniform vec3 T, R, U, F; uniform vec2 S, Z; uniform float I; vec4 go(vec3 p) { vec3 q = M * p + T; vec3 e = vec3(dot(R, q), dot(U, q), dot(F, q)); return vec4(e.xy * S, Z.x * e.z + Z.y, 1.0 + e.z * I); }';
const BODY = [`${HEAD}${WAY} in vec3 p; in vec3 n; out vec3 v; void main() { gl_Position = go(p); vec3 m = M * n; v = vec3(dot(R, m), dot(U, m), dot(F, m)); }`, `${HEAD} in vec3 v; uniform vec4 C; uniform vec3 L; uniform float D; out vec4 o; void main() { vec3 n = normalize(v); if (!gl_FrontFacing) n = -n; o = vec4(C.rgb * (D + (1.0 - D) * max(0.0, dot(n, L))) * C.a, C.a); }`], LINE = [`${HEAD}${WAY} in vec3 p; void main() { gl_Position = go(p); }`, `${HEAD} uniform vec4 C; out vec4 o; void main() { o = vec4(C.rgb * C.a, C.a); }`];
const FOV = 2 * Math.tan(15 * Math.PI / 180), NONE: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], rgb = (h: string): V3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as V3, dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
interface Buffers { tri: WebGLVertexArrayObject; edge: WebGLVertexArrayObject; own: WebGLBuffer[]; n: number; e: number }

export function solidView(host: HTMLElement) {
  const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); host.prepend(canvas); const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: true, powerPreference: 'low-power' });
  const bodies = new Map<string, Drawn & { r: number }>(), on = new Map<string, Buffers>(); let items: Item[] = [], look: Look = { yaw: 32, pitch: 28, at: [0, 0, 0], zoom: 2, flat: false }, W = 1, H = 1, dpr = 1, reach = 200, soon = 0, lost = false, progs: { body: Prog; line: Prog } | null = null, grid: { key: string; buf: WebGLBuffer; vao: WebGLVertexArrayObject; n: number; bold: number } | null = null; const after: (() => void)[] = [];
  interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
  const G = gl!, make = ([v, f]: string[]): Prog => { const p = G.createProgram()!; for (const [k, s] of [[G.VERTEX_SHADER, v], [G.FRAGMENT_SHADER, f]] as const) { const x = G.createShader(k)!; G.shaderSource(x, s!); G.compileShader(x); G.attachShader(p, x); } G.bindAttribLocation(p, 0, 'p'); G.bindAttribLocation(p, 1, 'n'); G.linkProgram(p); if (!G.getProgramParameter(p, G.LINK_STATUS)) throw new Error('3D cannot be drawn here'); return { p, u: Object.fromEntries(['M', 'T', 'R', 'U', 'F', 'S', 'Z', 'I', 'C', 'L', 'D'].map((k) => [k, G.getUniformLocation(p, k)])) }; };
  const begin = () => { on.clear(); grid = null; progs = { body: make(BODY), line: make(LINE) }; G.enable(G.DEPTH_TEST); G.depthFunc(G.LEQUAL); G.blendFunc(G.ONE, G.ONE_MINUS_SRC_ALPHA); G.clearColor(1, 1, 1, 1); }; let ok = !!gl; if (gl) try { begin(); } catch { ok = false; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }); canvas.addEventListener('webglcontextrestored', () => { lost = false; try { begin(); redraw(); } catch { ok = false; } });
  const buffers = (key: string): Buffers | null => {
    const had = on.get(key), g = bodies.get(key); if (had || !g) return had ?? null; const own: WebGLBuffer[] = [], put = (a: Float32Array, at: number) => { const b = G.createBuffer()!; own.push(b); G.bindBuffer(G.ARRAY_BUFFER, b); G.bufferData(G.ARRAY_BUFFER, a, G.STATIC_DRAW); G.enableVertexAttribArray(at); G.vertexAttribPointer(at, 3, G.FLOAT, false, 0, 0); };
    const tri = G.createVertexArray()!; G.bindVertexArray(tri); put(g.pos, 0); put(g.nor, 1); const edge = G.createVertexArray()!; G.bindVertexArray(edge); put(g.edge, 0); G.bindVertexArray(null); const r = { tri, edge, own, n: g.pos.length / 3, e: g.edge.length / 3 }; on.set(key, r); return r;
  };

  // ---- the way from millimetres to the screen, for the drawing, for what is laid over it, and back
  const inv = (h = H) => (look.flat ? 0 : FOV * look.zoom / h);
  const toScreen = (p: V3): [number, number, number] => { const { r, u, f } = eye(look.yaw, look.pitch), q: V3 = [p[0] - look.at[0], p[1] - look.at[1], p[2] - look.at[2]], z = dot(f, q), w = Math.max(1e-3, 1 + z * inv()); return [W / 2 + dot(r, q) * look.zoom / w, H / 2 - dot(u, q) * look.zoom / w, z]; };
  const ray = (x: number, y: number): { from: V3; way: V3 } => { const { r, u, f } = eye(look.yaw, look.pitch), X = (x - W / 2) / look.zoom, Y = (H / 2 - y) / look.zoom, i = inv(), z = i ? -0.999 / i : -1e5, w = 1 + z * i, way = f.map((v, j) => v + (r[j]! * X + u[j]! * Y) * i) as V3; return { from: look.at.map((v, j) => v + (r[j]! * X + u[j]! * Y) * w + f[j]! * z) as V3, way }; };
  function pick(x: number, y: number, only?: (id: string) => boolean): Hit | null {
    const { from, way } = ray(x, y); let best: Hit | null = null;
    for (const it of items) {
      const g = bodies.get(it.key); if (!g || it.faint || (only && !only(it.id))) continue; const c: V3 = [it.at[0] - from[0], it.at[1] - from[1], it.at[2] - from[2]], l2 = dot(way, way), t0 = dot(c, way) / l2, d2 = dot(c, c) - t0 * t0 * l2; if (d2 > g.r * g.r * 1.001) continue;
      const m = matOf(it.turn), b = (v: V3): V3 => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]], o = b([-c[0], -c[1], -c[2]]), [dx, dy, dz] = b(way), P = g.pos;
      for (let i = 0; i < P.length; i += 9) {
        const ax = P[i]!, ay = P[i + 1]!, az = P[i + 2]!, ex = P[i + 3]! - ax, ey = P[i + 4]! - ay, ez = P[i + 5]! - az, gx = P[i + 6]! - ax, gy = P[i + 7]! - ay, gz = P[i + 8]! - az, px = dy * gz - dz * gy, py = dz * gx - dx * gz, pz = dx * gy - dy * gx, det = ex * px + ey * py + ez * pz; if (Math.abs(det) < 1e-12) continue;
        const tx = o[0] - ax, ty = o[1] - ay, tz = o[2] - az, u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue; const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue; const t = (gx * qx + gy * qy + gz * qz) / det - (it.ghost ? 0.02 : 0);   // a hole before the wall it made
        if (t > 0 && (!best || t < best.far)) best = { id: it.id, at: from.map((q, j) => q + way[j]! * t) as V3, far: t };
      }
    } return best;
  }
  // How fine the grid is: a step has eight pixels at the least.
  const step = (): number => { for (const s of [0.1, 1, 10, 100, 1000]) if (s * look.zoom >= 7) return s; return 10000; };
  function lines(): void {
    const s = step(), flat = look.flat && look.pitch % 180 === 0 ? (look.yaw % 180 === 0 ? 1 : 0) : 2, a = flat === 0 ? 1 : 0, b = flat === 2 ? 1 : 2, half = Math.min(100, Math.ceil((look.flat ? Math.max(W, H) * 0.75 / look.zoom : Math.max(reach * 1.4, Math.min(W, H) * 0.5 / look.zoom)) / s)), mid = [look.at[a]!, look.at[b]!].map((v) => Math.round(v / s / 10) * 10 * s) as [number, number], key = [s, flat, half, ...mid].join(); if (grid?.key === key) return;
    if (grid) { G.deleteBuffer(grid.buf); G.deleteVertexArray(grid.vao); } const thin: number[] = [], bold: number[] = [], pt = (l: number[], u: number, v: number) => { const p = [0, 0, 0]; p[a] = u; p[b] = v; l.push(...p); }; for (let i = -half; i <= half; i++) for (const w of [0, 1] as const) { const n = Math.round(mid[w]! / s) + i, l = n % 10 === 0 ? bold : thin, at = n * s, e = mid[1 - w]!; for (const q of [e - half * s, e + half * s]) if (w) pt(l, q, at); else pt(l, at, q); }
    const vao = G.createVertexArray()!, buf = G.createBuffer()!; G.bindVertexArray(vao); G.bindBuffer(G.ARRAY_BUFFER, buf); G.bufferData(G.ARRAY_BUFFER, new Float32Array([...thin, ...bold]), G.STATIC_DRAW); G.enableVertexAttribArray(0); G.vertexAttribPointer(0, 3, G.FLOAT, false, 0, 0); G.bindVertexArray(null); grid = { key, buf, vao, n: thin.length / 3, bold: bold.length / 3 };
  }
  function paint(bare = false, h = H, w_ = W): void {
    if (!ok || lost || !progs) return; G.viewport(0, 0, canvas.width, canvas.height); G.clear(G.COLOR_BUFFER_BIT | G.DEPTH_BUFFER_BIT); const { r, u, f } = eye(look.yaw, look.pitch), i = inv(h);
    let far = reach; for (const it of items) { const g = bodies.get(it.key); if (g) far = Math.max(far, Math.hypot(...it.at.map((v, j) => v - look.at[j]!)) + g.r); } far = Math.max(far, Math.hypot(w_, h) / look.zoom) * 1.6; const n = i ? Math.max(-far, -0.985 / i) : -far, wn = 1 + n * i, wf = 1 + far * i, a = (wf + wn) / (far - n), b = -wn - a * n;
    const use = (p: Prog) => { G.useProgram(p.p); G.uniform3fv(p.u.R!, r); G.uniform3fv(p.u.U!, u); G.uniform3fv(p.u.F!, f); G.uniform2f(p.u.S!, 2 * look.zoom / w_, 2 * look.zoom / h); G.uniform2f(p.u.Z!, a, b); G.uniform1f(p.u.I!, i); }, place = (p: Prog, it: { at: V3; turn: V3 } | null) => { G.uniformMatrix3fv(p.u.M!, true, it ? matOf(it.turn) : NONE); G.uniform3f(p.u.T!, ...(it?.at ?? [0, 0, 0]).map((v, j) => v - look.at[j]!) as V3); }, ink = (p: Prog, c: string, al = 1) => { G.uniform4f(p.u.C!, ...rgb(c), al); };
    const { body, line } = progs, solid = items.filter((x) => !x.ghost && !x.faint), soft = items.filter((x) => x.ghost || x.faint);
    if (!bare) { lines(); use(line); place(line, null); G.disable(G.DEPTH_TEST); G.enable(G.BLEND); G.bindVertexArray(grid!.vao); ink(line, '#dfe3e8'); G.drawArrays(G.LINES, 0, grid!.n); ink(line, '#b9c0c9'); G.drawArrays(G.LINES, grid!.n, grid!.bold); G.disable(G.BLEND); G.enable(G.DEPTH_TEST); }
    use(body); G.uniform3fv(body.u.L!, LIGHT); G.uniform1f(body.u.D!, DIM); G.enable(G.POLYGON_OFFSET_FILL); G.polygonOffset(1, 1.5); for (const it of solid) { const g = buffers(it.key); if (!g) continue; place(body, it); ink(body, it.color); G.bindVertexArray(g.tri); G.drawArrays(G.TRIANGLES, 0, g.n); } G.disable(G.POLYGON_OFFSET_FILL);
    use(line); for (const it of solid) { const g = buffers(it.key); if (!g?.e) continue; place(line, it); ink(line, it.edge ?? '#202124'); G.bindVertexArray(g.edge); G.drawArrays(G.LINES, 0, g.e); }
    if (!bare && soft.length) { G.enable(G.BLEND); G.depthMask(false); use(body); G.uniform3fv(body.u.L!, LIGHT); G.uniform1f(body.u.D!, 0.8); for (const it of soft) { const g = buffers(it.key); if (!g) continue; place(body, it); ink(body, it.faint ? it.color : '#e8710a', it.faint ? 0.5 : 0.22); G.bindVertexArray(g.tri); G.drawArrays(G.TRIANGLES, 0, g.n); } G.disable(G.DEPTH_TEST); use(line); for (const it of soft) { const g = buffers(it.key); if (!g?.e) continue; place(line, it); ink(line, it.edge ?? '#e8710a', it.edge ? 1 : 0.7); G.bindVertexArray(g.edge); G.drawArrays(G.LINES, 0, g.e); } G.enable(G.DEPTH_TEST); G.depthMask(true); G.disable(G.BLEND); }
    G.bindVertexArray(null);
  }
  function draw(): void { cancelAnimationFrame(soon); soon = 0; paint(); for (const f of after) f(); }
  const redraw = () => { soon ||= requestAnimationFrame(draw); };
  let asked: (() => void) | null = null;   // all of it was asked for before the window had a size
  const sized = () => { const r = host.getBoundingClientRect(); if (!r.width || !r.height) return; W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1); const w = Math.round(W * dpr), h = Math.round(H * dpr); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } const f = asked; asked = null; f?.(); draw(); }; new ResizeObserver(sized).observe(host);
  const api = {
    get ok() { return ok; }, canvas, get size() { return { w: W, h: H }; }, look: (): Look => ({ ...look }), toScreen, ray, pick, step, redraw, after: (f: () => void) => { after.push(f); }, has: () => [...bodies.keys()],
    see(l: Partial<Look>): void { look = { ...look, ...l }; look.pitch = Math.max(-90, Math.min(90, look.pitch)); look.zoom = Math.max(0.002, Math.min(400, look.zoom)); redraw(); },
    add(l: readonly [string, Drawn][]): void { for (const [k, g] of l) { let r = 0; for (let i = 0; i < g.pos.length; i += 3) r = Math.max(r, g.pos[i]! ** 2 + g.pos[i + 1]! ** 2 + g.pos[i + 2]! ** 2); bodies.set(k, { ...g, r: Math.sqrt(r) }); } redraw(); },
    // What nobody shows any more goes. The keys that stay.
    keep(keys: ReadonlySet<string>): string[] { for (const k of [...bodies.keys()]) if (!keys.has(k)) { bodies.delete(k); const b = on.get(k); if (b) { for (const x of b.own) G.deleteBuffer(x); G.deleteVertexArray(b.tri); G.deleteVertexArray(b.edge); on.delete(k); } } return [...bodies.keys()]; },
    show(l: Item[]): void { items = l; redraw(); },
    // All of a box in the picture. share: how much of the window it may take.
    fit(box: Box | null, share = 0.8): void { if (W === 1) sized(); if (W === 1) { asked = () => { api.fit(box, share); }; return; } const at = box ? box.min.map((v, i) => (v + box.max[i]!) / 2) as V3 : [0, 0, 20] as V3; reach = box ? Math.max(40, Math.hypot(...box.max.map((v, i) => v - box.min[i]!)) / 2) : 60; look = { ...look, at, zoom: look.zoom || 1 }; const half = box ? box.max.map((v, i) => Math.max(0.5, (v - box.min[i]!) / 2)) : [50, 50, 20], corners = Array.from({ length: 8 }, (_, q) => at.map((v, i) => v + (q >> i & 1 ? half[i]! : -half[i]!)) as V3); for (let n = 0; n < 12; n++) { let k = 0; for (const c of corners) { const [x, y] = toScreen(c); k = Math.max(k, Math.abs(x - W / 2) / (W * share / 2), Math.abs(y - H / 2) / (H * share / 2)); } look.zoom = Math.max(0.002, Math.min(400, look.zoom / (k || 1))); if (Math.abs(k - 1) < 0.005) break; } redraw(); },
    // The model alone, as one looks at it now, without grid and holes. Twice as fine as the window.
    png(): Promise<Blob> { return new Promise((yes, no) => { if (!ok || lost) { no(new Error('3D cannot be drawn here')); return; } const w = canvas.width, h = canvas.height, k = Math.min(2, 4096 / w, 4096 / h); canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); paint(true); canvas.toBlob((b) => { if (b) yes(b); else no(new Error('No picture could be made of it')); }, 'image/png'); canvas.width = w; canvas.height = h; draw(); }); },
  }; return api;
}
export type SolidView = ReturnType<typeof solidView>;
