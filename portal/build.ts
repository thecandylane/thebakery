// Makes the portal: SITE_KEY=<Turnstile's public key> MODEL_URL=<where worker.ts is> node portal/build.ts [folder]. client/ as plain static files, with the stand-in desk (standin.ts) in place of the server.
// Bun turns the TypeScript into JavaScript, as it does for the phone's page (desk/phone-bundle.ts): it also drops the comments and joins the files, so a first load is not a hundred requests.
// It works on a copy: what is private is taken out there, and client/ stays as it is. A piece that is not found stops the build.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_OUTER, WALLS } from '../client/walls.ts';
import { NEEDS } from './sample.ts';
import { HOSTED } from './model.ts';
import { exampleApps, hostsOf } from './apps.ts';

const here = dirname(fileURLToPath(import.meta.url)), client = join(here, '../client');
const PAGES = ['needs', 'toolkit', 'mods', 'terminal', 'notepad', 'widget'];   // the windows a visitor has; Machines is the page of the Mac itself, with its fans; Docs cannot say why it stays empty
const VENDOR = ['SOURCES.txt', 'licenses', 'lucide-LICENSE.txt', 'codemirror.js', 'quill', 'render', 'xterm'];

// Cloudflare puts a script of its own into every page of a host that has its Web Analytics, which is on by itself: a visit would be told to it unasked. Our rules refuse that script, and a page that says no-transform never gets it (developers.cloudflare.com/web-analytics/get-started, read 2027-01-01).
// One rule for a path, with all it has: of two for the same path wrangler makes one for a Worker, and takes only the last for Pages.
const asItIs = (out: string, rules: readonly (readonly [string, Record<string, string>])[]): string => {
  const all = new Map(rules.map(([at, head]) => [at, { ...head }])); for (const f of (readdirSync(out, { recursive: true }) as string[]).filter((f) => f.endsWith('.html')).sort()) { const at = `/${f.replace(/(index)?\.html$/, '')}`; all.set(at, { ...all.get(at), 'Cache-Control': 'public, max-age=0, must-revalidate, no-transform' }); }
  return [...all].map(([at, head]) => `${at}\n${Object.entries(head).map(([k, v]) => `  ${k}: ${v}\n`).join('')}`).join('');
};

// What the page is told of the outside: never written down here. Cloudflare's public keys for trials begin with 1x, 2x or 3x, a real one with 0x.
export interface Out { key: string; model: string }
export function real(env: Record<string, string | undefined>): Out {
  const key = env.SITE_KEY ?? '', model = env.MODEL_URL ?? '';
  if (!/^0x[\w-]{10,}$/.test(key)) throw new Error('SITE_KEY is missing, or is not a real key of Turnstile');
  if (!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(model)) throw new Error('MODEL_URL is missing, or is not https://<worker>.<name>.workers.dev');
  return { key, model };
}
// The page may reach its own files, the model, Turnstile and the hosts the example apps name: standin.ts asks those after the visitor's yes, the frame of an app reaches nothing. A mod and an app run in frames made of text, and such a frame has the page's rules on top of its own stricter ones: that is why scripts in the text and from a blob are let through.
const csp = (model: string, hosts: string[]) => ["default-src 'self'", "script-src 'self' 'unsafe-inline' blob: https://challenges.cloudflare.com", "worker-src 'self' blob:", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  `connect-src 'self' ${[model, 'https://challenges.cloudflare.com', ...hosts.map((h) => `https://${h}`)].join(' ')}`, "frame-src 'self' https://challenges.cloudflare.com", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'self'"].join('; ');

// SQLite, for the Database app alone. Its worker has rules of its own in the place of the page's: it may run wasm, which the page may not, and reach nothing at all.
const SQLITE = '/vendor/sqlite/run.js', SQLITE_CSP = "default-src 'none'; script-src 'wasm-unsafe-eval'";

// [file, from, up to, what stands there instead]
const OUT: [string, string, string, string][] = [
  ['store.ts', "  current: '", '\n};', "  current: '', projects: [], spaces: [], scope: { project: 'all', space: '', status: '' }, machine: '', threads: [], approvals: [], machines: [], mods: [],"],
  ['store.ts', '// ---- the demo feed ----', '', 'export function startSim(): void {}\nexport function stopSim(): void {}\n'],
  ['registry.ts', "  { id: 'today',", "  { id: 'toolkit',", ''],
  ['registry.ts', "  { id: 'machines',", "  { id: 'mods',", ''],
  ['registry.ts', "  { id: 'map',", "  { id: 'terminal',", ''],
  ['registry.ts', "620, h: 300, start: 'min'", ",  can: ['wm']", "620, h: 300, start: 'closed'"],   // they start in the menu: a first load without them is a third smaller
  ['registry.ts', "  { id: 'docs',", "  { id: 'notepad',", ''],
  ['apps.ts', "start: 'min', can: []", ', guard', "start: 'closed', can: []"],   // the example apps start in the menu: two dozen chips would fill the bar
  ['apps.ts', "kind: 'tile', start: 'open'", ' }', "kind: 'tile', start: 'closed'"],
  ['desktop.ts', "  {\n    id: 'job.list'", '  // Documents: ', ''],
  ['desktop.ts', "  {\n    id: 'mac.look'", '\n);\nserve();', ''],
  ['desktop.ts', "  { id: 'guide.open',", '\n', ''],   // the guide of the first run sets up a real desk
  ['first-words.ts', "'/home/me/project'", ',', "''"],
  ['desktop.ts', "document.title = 'Bakery'", ';', "document.title = 'The Bakery'"],
  ['project-shell.ts', ' · Bakery`', ';', ' · The Bakery`'],
  ['space-panel.ts', "['doc', 'Document',", "['edit',", ''],   // the papers are kept by a desk
  ['space-panel.ts', "d: 'doc', ", "e: 'edit'", ''],
  ['space-panel.ts', "['lab', 'Lab',", "['fence',", ''],
  ['space-panel.ts', "l: 'lab', ", "f: 'fence'", ''],
  ['panes-core.ts', "  if (p.kind === 'lab') return", '\n', ''],
  ['project-options.ts', " kind('lab'", " '-',", ""],
  ['head.js', " 'lab',", " 'term-panel'", ""],
  ['phone-menu.ts', ", tile('jobs'", ']);', ''],
  ['phone-menu.ts', " line('agents'", '\n', ''],   // no window of it here either
  ['phone.ts', 'const jobSearch =', '\n', 'const jobSearch = (): never => { throw new Error(); };'],
  ['chat-bar.ts', "phone ? 'Message'", ';', JSON.stringify(HOSTED)],
  ['chat-bar.ts', "  modelB.addEventListener('click'", ', () =>', "  modelB.disabled = true; modelB.removeAttribute('aria-haspopup'); modelB.removeAttribute('aria-expanded');\n  modelB.addEventListener('click'"],   // there is one model: a label, with no list behind it
  ['agent-pane.css', '.comp.live .cb-p[hidden]', ' {', '.comp.live .cb-p[hidden], .comp.live .cb-p[data-k="model"] .k-ar'],
  ['rich.ts', 'export function md(', '\n}', "export function md(src: string): HTMLElement[] { return [h('p', { style: 'white-space: pre-wrap' }, src)];"],   // a hosted model's words are text only: no link, no picture from elsewhere, no page of its own
  ['phone-doors.ts', 'export async function add(', '\n}', `export async function add(_name: string, _code: string): Promise<string> { return ${JSON.stringify(NEEDS)};`],
];

export function build(out: string, { key, model }: Out): void {
  const dir = mkdtempSync(join(tmpdir(), 'portal-')), src = join(dir, 'client');
  const bun = (...args: string[]) => execFileSync('bun', ['--no-env-file', 'build', '--target=browser', ...args], { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'], timeout: 60000 });
  const css = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*/g, '\n');
  try {
    cpSync(client, src, { recursive: true, filter: (f) => !/\/(smoke|maplibre|natural-earth)$|\.check\.ts$|\/vendor\/.*\.d\.ts$/.test(f) });
    for (const [file, from, to, put] of OUT) {
      const text = readFileSync(join(src, file), 'utf8'), a = text.indexOf(from), b = to ? text.indexOf(to, a) : text.length;
      if (a < 0 || b < 0) throw new Error(`portal/build.ts: ${file} has no "${(a < 0 ? from : to).trim()}" any more`);
      writeFileSync(join(src, file), text.slice(0, a) + put + text.slice(b));
    }
    writeFileSync(join(src, 'lab-pane.ts'), 'export const labPane = (): never => { throw new Error(); };');
    writeFileSync(join(src, 'phone-push.ts'), 'export {};');   // no notifications, and so no worker

    rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'windows'), { recursive: true });
    bun('--minify', '--splitting', `--outdir=${out}`, '--entry-naming=[name].js', '--chunk-naming=part-[hash].js', '--external=./vendor/codemirror.js', '--external=./vendor/render/katex.js', '--external=./vendor/xterm/*', join(src, 'boot.ts'), ...PAGES.map((p) => join(src, `windows/${p}.ts`)));
    bun('--minify', '--format=iife', `--define=SITE_KEY=${JSON.stringify(key)}`, `--define=MODEL_URL=${JSON.stringify(model)}`, `--outfile=${join(out, 'standin.js')}`, join(here, 'standin.ts'));
    for (const f of ['head.js', ...readdirSync(join(src, 'mods'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts')).map((f) => `mods/${f}`)]) {
      mkdirSync(dirname(join(out, f)), { recursive: true });
      bun('--no-bundle', '--minify-whitespace', `--outfile=${join(out, f)}`, join(src, f));   // plain scripts, some joined by the page: every name stays, and so does the .ts the page asks for
    }
    for (const f of readdirSync(src).filter((f) => f.endsWith('.css') && !/^lab/.test(f))) writeFileSync(join(out, f), css(join(src, f)));
    for (const f of readdirSync(join(src, 'windows')).filter((f) => f.endsWith('.css') && !/^(map|today|docs)/.test(f))) writeFileSync(join(out, 'windows', f), css(join(src, 'windows', f)));
    const html = (f: string, up: string) => readFileSync(join(src, f), 'utf8').replace('</head>', `<script src="${up}standin.js"></script>\n</head>`).replace(/src="(\w+)\.ts"/, `src="${up}$1.js"`);
    writeFileSync(join(out, 'index.html'), html('index.html', '').replace('<title>Bakery</title>', '<title>The Bakery</title>'));
    const hosts = hostsOf(exampleApps(join(here, '../apps'), out));
    cpSync(join(src, 'app-outer.html'), join(out, 'app-outer.html'));   // around an app's page
    writeFileSync(join(out, 'sealed.html'), WALLS['/sealed.html']!.body);   // and a mod's. There are the Bakery's own apps and mods alone here, so there is no page to try the browser with: a mod that a visitor adds is not run
    for (const p of PAGES) writeFileSync(join(out, `windows/${p}.html`), html(`windows/${p}.html`, '../'));
    writeFileSync(join(out, '404.html'), '<!doctype html><meta charset="utf-8"><title>The Bakery</title><p>Not found</p>');   // with it the host answers an unknown path
    for (const d of ['fonts', 'world/pics']) cpSync(join(src, d), join(out, d), { recursive: true });
    for (const v of VENDOR) cpSync(join(src, 'vendor', v), join(out, 'vendor', v), { recursive: true, filter: (f) => !/licenses\/(maplibre-gl|univer)\.txt$/.test(f) });   // those two are not in the portal
    for (const [from, to] of [['sqlite.ts', 'run.js'], ['sqlite-page.ts', 'page.js']] as const) bun('--minify', '--format=esm', `--outfile=${join(out, 'vendor/sqlite', to)}`, join(here, from));
    for (const f of ['sqlite3.wasm', 'LICENSE.txt']) cpSync(join(here, 'vendor/sqlite', f), join(out, 'vendor/sqlite', f));
    writeFileSync(join(out, '_headers'), `/*\n  Content-Security-Policy: ${csp(model, hosts)}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n/fonts/*\n  Access-Control-Allow-Origin: *\n${SQLITE}\n  ! Content-Security-Policy\n  Content-Security-Policy: ${SQLITE_CSP}\n${asItIs(out, [['/app-outer', APP_OUTER], ['/sealed', WALLS['/sealed.html']!.headers]])}`);   // a mod's frame has no origin of its own (serve.ts does the same)
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (import.meta.main) { const out = resolve(process.argv[2] ?? join(here, 'dist')); build(out, real(process.env)); console.log(out); }
