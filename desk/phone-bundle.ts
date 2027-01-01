// The phone door serves its own small page. Keep generated assets in memory, so a build
// never writes into the checkout, and a request can only name a bundle we built.
// What a screen needs only once it is opened stands behind an import() in the client; the bundler makes a file of its own of it, a later chunk. The first load is what the shell names.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { promisify } from 'node:util';
import { asset, give } from './phone-page.ts';
import type { Asset } from './phone-page.ts';

const sheets = ['temple', 'agent-pane', 'fence', 'kit', 'baker', 'phone'];
const hash = (b: Buffer | string) => createHash('sha256').update(b).digest('hex').slice(0, 20);

export const PART = /^\/phone-(?:boot-)?[a-z0-9]{8,20}\.(?:js|css)$/;   // the name of a made file: it holds the hash of what is in it
const KEPT = 4;   // versions of the page whose files stay: a page that is open still asks for its own later chunks after a rebuild
interface Made { outputs: Record<string, { entryPoint?: string; imports: { path: string; kind: string }[] }> }
const run = promisify(execFile);
// The server goes on while a build runs: one at a time, each with a time limit. One that failed is not tried again until a file changes; the last good page stays.
export function phoneBundle(root: string, bun = process.env.BAKERY_BUN || 'bun', limit = 60000) {
  let seen = '', version = '', why: Error | undefined, building: Promise<void> | undefined, shell: Asset, worker: Asset;
  const assets = new Map<string, Asset>(), kept: string[][] = [];   // kept: the files of each version, the newest last
  const files = () => readdirSync(root).filter((f) => /\.(ts|css)$/.test(f)).concat('vendor/render/marked.js').map((f) => `${f}:${statSync(join(root, f)).mtimeMs}`).join('|');
  const make = async () => {
    const dir = mkdtempSync(join(tmpdir(), 'phone-page-'));
    try { await makeIn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const makeIn = async (dir: string) => {
    const out = join(dir, 'out'), meta = join(dir, 'made.json');
    await run(bun, ['--no-env-file', 'build', '--target=browser', '--minify', '--splitting', '--no-module-preload', '--outdir', out, '--entry-naming=phone-boot-[hash].js', '--chunk-naming=phone-[hash].js', `--metafile=${meta}`, '--external=*codemirror.js', '--external=*katex.js', '--external=./vendor/xterm/*', join(root, 'phone-boot.ts')], { maxBuffer: 4e6, timeout: limit, killSignal: 'SIGKILL' }).catch((e) => {
      if (e.code === 'ENOENT') throw new Error('Bun is not on the PATH of the Bakery server on this machine, so it cannot make the phone page.');
      console.error('phone page:', e.killed ? `the build took more than ${limit / 1000} s` : String(e.stderr || e.message).slice(0, 2000)); throw new Error('The phone page did not build on this machine. The server log says why.');
    });
    // The first load: the start, the page it imports once it is live, and all that these two import at their top.
    const parts = new Map(Object.entries((JSON.parse(readFileSync(meta, 'utf8')) as Made).outputs).map(([file, o]) => [`/${basename(file)}`, o])), first = new Set<string>();
    const load = (file: string) => { if (first.has(file)) return; first.add(file); for (const i of parts.get(file)!.imports) if (i.kind === 'import-statement' && parts.has(`/${basename(i.path)}`)) load(`/${basename(i.path)}`); };
    const from = (source: string) => [...parts].find(([, o]) => o.entryPoint && basename(o.entryPoint) === source)?.[0], j = from('phone-boot.ts'), main = from('phone.ts');
    if (!j) throw new Error('The phone page has no start.'); load(j); if (main) load(main);
    const css = sheets.map((f) => readFileSync(join(root, `${f}.css`), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*([{};])\s*/g, '$1').replaceAll(';}', '}').replace(/([:,])\s+|\s+(>)\s+/g, '$1$2');   // no string of these sheets holds a comment sign, a brace, a semicolon, a colon or comma before a space, or a > between two
    const sw = stripTypeScriptTypes(readFileSync(join(root, 'phone-sw.ts'), 'utf8'));
    const c = `/phone-${hash(css)}.css`;
    const html = (v: string) => `<!doctype html><html lang="en" class="ph" data-win="glass" data-text="plain"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="bakery-shell" content="${v}"><title>Bakery</title><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon.png"><link rel="stylesheet" href="${c}">${[...first].filter((f) => f !== j).map((f) => `<link rel="modulepreload" href="${f}">`).join('')}</head><body><p id="phone-loading" role="status">Opening Bakery…</p><script type="module" src="${j}"></script></body></html>`;
    const scripts = [...parts.keys()], all = [...scripts, c], odd = all.find((f) => !PART.test(f)); if (odd) throw new Error(`The phone page has a file with a name that is not served: ${odd}`);
    const next = hash(html('') + sw + all.join()), script = 'text/javascript; charset=utf-8';
    const [b, page, sw_, ...js] = await Promise.all([asset(css, 'text/css; charset=utf-8'), asset(html(next), 'text/html; charset=utf-8'), asset(`const SHELL = ${JSON.stringify({ version: next, files: all })};\n${sw}`, script), ...scripts.map((f) => asset(readFileSync(join(out, f)), script))]);
    scripts.forEach((f, i) => assets.set(f, js[i]!)); assets.set(c, b); version = next; shell = page; worker = sw_;   // all at once: a page never names what is not there
    kept.push(all); if (kept.length > KEPT) kept.shift();
    for (const f of assets.keys()) if (!kept.some((v) => v.includes(f))) assets.delete(f);
  };
  const build = async (): Promise<void> => {
    if (building) return building;
    try { const now = files(); if (now === seen) return; seen = now; } catch (e) { why = e as Error; return; }
    return building = make().then(() => { why = undefined; }, (e) => { why = e as Error; }).finally(() => { building = undefined; });
  };
  // Until there is a page: the last good one, or why none could be made.
  const ready = async () => { await build(); if (!version) throw why ?? new Error('The phone page did not build on this machine.'); };
  const serve = async (req: IncomingMessage, res: ServerResponse, path: string, headers: Record<string, string> = {}): Promise<boolean> => {
    if (path !== '/' && path !== '/phone.html' && path !== '/phone-sw.ts' && !PART.test(path)) return false;
    if (!version) await ready(); else if (!assets.has(path)) await Promise.race([build(), new Promise((r) => { setTimeout(r, 3000).unref(); })]);   // a page that is there does not wait long for the next one
    const immutable = assets.has(path), file = path === '/phone-sw.ts' ? worker : immutable ? assets.get(path) : path === '/' || path === '/phone.html' ? shell : undefined;
    if (!file) { res.writeHead(404, headers); res.end(); return true; }
    give(req, res, file, immutable, headers); return true;
  };
  // The page as files, for a machine that builds nothing (phone-pack.ts).
  const made = async (): Promise<{ version: string; files: [string, Asset, boolean][] }> => { await ready(); if (why) throw why; return { version, files: [['/', shell, false], ['/phone-sw.ts', worker, false], ...kept.at(-1)!.map((path): [string, Asset, boolean] => [path, assets.get(path)!, true])] }; };
  return { build, ready, serve, made, version: () => { void build(); return version; } };   // version: the page there is now, '' when none; it starts a build when a file changed
}
