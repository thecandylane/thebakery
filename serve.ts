// Dev server for client/: node serve.ts. Read-only, loopback only, no dependencies.
import { createServer } from 'node:http';
import type { ServerResponse } from 'node:http';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PART, phoneBundle } from './desk/phone-bundle.ts';
import { APP_OUTER, WALLS } from './client/walls.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.ts': 'text/javascript; charset=utf-8', // served with its types stripped
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export const contentType = (file: string): string => TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';

// urlPath is the path part of a request URL, still percent-encoded. It is decoded exactly once.
// Returns an absolute path inside root, or null.
export function resolvePath(root: string, urlPath: string): string | null {
  let decoded: string;
  try { decoded = decodeURIComponent(urlPath); } catch { return null; }
  if (decoded.includes('\0')) return null;
  const base = resolve(root);
  const path = resolve(base, '.' + (decoded.startsWith('/') ? decoded : '/' + decoded));
  return path === base || path.startsWith(base + sep) ? path : null;
}

const stripped = new Map<string, { mtimeMs: number; code: string }>();

function send(res: ServerResponse, status: number, type: string, body: string | Buffer, head: boolean, file = ''): void {
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    // sandboxed widget frames have an opaque origin and load the font cross-origin
    ...(file.includes(`${sep}fonts${sep}`) && { 'Access-Control-Allow-Origin': '*' }),
    ...(file.endsWith(`${sep}app-outer.html`) && APP_OUTER),
  });
  res.end(head ? undefined : body);
}

export function createDevServer(root: string) {
  const real = realpathSync(root);
  const bundle = phoneBundle(root);
  return createServer((req, res) => {
    const head = req.method === 'HEAD';
    if (req.method !== 'GET' && !head) {
      res.setHeader('Allow', 'GET, HEAD');
      return send(res, 405, TYPES['.txt']!, 'method not allowed', false);
    }
    const url = new URL(req.url ?? '/', 'http://localhost'), path = url.pathname;
    if (!head && (path === '/phone.html' || PART.test(path) || path === '/phone-sw.ts' || (path === '/' && url.searchParams.has('shell')))) { bundle.serve(req, res, path).catch((e) => send(res, 500, TYPES['.txt']!, (e as Error).message, false)); return; }
    const wall = Object.hasOwn(WALLS, path) ? WALLS[path] : undefined;
    if (wall) { for (const [k, v] of Object.entries(wall.headers)) res.setHeader(k, v); return send(res, wall.status, wall.type, wall.body, head); }
    let file = resolvePath(root, path);
    try {
      if (file && statSync(file).isDirectory()) file = join(file, 'index.html');
      // A symlink inside root must not lead out of it.
      if (!file || !realpathSync(file).startsWith(real + sep)) return send(res, 404, TYPES['.txt']!, 'not found', head);
      const { mtimeMs } = statSync(file);
      if (extname(file) !== '.ts') return send(res, 200, contentType(file), readFileSync(file), head, file);
      let hit = stripped.get(file);
      if (!hit || hit.mtimeMs !== mtimeMs) {
        hit = { mtimeMs, code: stripTypeScriptTypes(readFileSync(file, 'utf8')) };
        stripped.set(file, hit);
      }
      send(res, 200, contentType(file), hit.code, head);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return send(res, 404, TYPES['.txt']!, 'not found', head);
      const message = err instanceof Error ? err.message : String(err);
      console.error(`${req.url}: ${message}`);
      send(res, 500, TYPES['.txt']!, message, head);
    }
  });
}

if (import.meta.main) {
  const port = Number(process.env.PORT) || 4173;
  createDevServer(join(dirname(fileURLToPath(import.meta.url)), 'client')).listen(port, '127.0.0.1', () => {
    console.log(`http://127.0.0.1:${port}/`);
  });
}
