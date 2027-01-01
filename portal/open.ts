// To look at the portal on this machine: node portal/open.ts [port]. It builds into a new folder and serves it to this machine only.
// The free model answers the page at its own address only, so a stand-in answers here, and each answer says that it is one. The robot check is left out.
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { contentType } from '../serve.ts';
import { build } from './build.ts';

export const STAND_IN = 'This is a stand-in on this machine, not the model. Online, the free model answers here.';
export const NO_CHECK = '<script>globalThis.turnstile = { render: (at, o) => { setTimeout(() => o.callback("here"), 50); return "w"; }, remove() {} };</script>';   // in the place of Turnstile's own script
export interface Got { path: string; bytes: number }
// The headers of _headers by their path, /* first. One that two rules give is joined, and "! Name" takes away what a wider rule gave, as the host does.
export function headersOf(text: string): (path: string) => Record<string, string> {
  const rules = text.split(/^(?=\/)/m).filter(Boolean).map((r) => { const [at = '', ...l] = r.trimEnd().split('\n'); return [at, l.map((x) => { if (x.trim().startsWith('! ')) return [x.trim().slice(2), null] as const; const i = x.indexOf(':'); return [x.slice(0, i).trim(), x.slice(i + 1).trim()] as const; })] as const; });
  return (path) => { const all: Record<string, string> = {}; for (const [at, l] of rules) if (at.endsWith('*') ? path.startsWith(at.slice(0, -1)) : path === at) for (const [k, v] of l) if (v === null) delete all[k]; else all[k] = all[k] ? `${all[k]}, ${v}` : v; return all; };
}
// As the host does: / is index.html, x is x.html, text is packed. said: what the stand-in answers, or a reason it does not.
export function serve(out: string, said: (text: string) => { text?: string; why?: string }, got: Got[] = []): Server {
  const head = headersOf(readFileSync(join(out, '_headers'), 'utf8'));
  return createServer(async (req, res) => {
    let path = ''; try { path = decodeURIComponent(new URL(req.url!, 'http://x').pathname); } catch { res.writeHead(400); res.end(); return; }
    if (path === '/try/chat' && req.method === 'POST') {
      let body = ''; for await (const d of req) body += d; let words = ''; try { words = String(JSON.parse(body).said); } catch { res.writeHead(400); res.end(); return; }
      const a = said(words); await new Promise((r) => setTimeout(r, 500));
      res.writeHead(a.text ? 200 : 503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(a)); return;
    }
    if (path.endsWith('.html')) { res.writeHead(307, { Location: path.slice(0, -5) }); res.end(); return; }
    const f = join(out, path === '/' ? 'index.html' : extname(path) ? path : `${path}.html`);
    if (!f.startsWith(out + sep) || !existsSync(f) || path === '/_headers') { got.push({ path: `404 ${path}`, bytes: 0 }); res.writeHead(404); res.end(); return; }
    let raw = readFileSync(f); if (f.endsWith('.html') && !raw.includes('http-equiv="Content-Security-Policy"')) raw = Buffer.from(raw.toString().replace('</head>', () => `${NO_CHECK}</head>`));
    const body = f.endsWith('.woff2') ? raw : gzipSync(raw); got.push({ path, bytes: body.length });
    res.writeHead(200, { ...head(path), 'Content-Type': contentType(f), ...(body === raw ? {} : { 'Content-Encoding': 'gzip' }), 'Content-Length': body.length }); res.end(body);
  });
}
if (import.meta.main) {
  const port = Number(process.argv[2]) || 4180, out = join(mkdtempSync(join(tmpdir(), 'portal-open-')), 'dist');
  build(out, { key: '1x00000000000000000000AA', model: `http://127.0.0.1:${port}` });
  serve(out, () => ({ text: STAND_IN })).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
}
