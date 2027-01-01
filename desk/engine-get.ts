// Fetches the engine (Paseo's own packages) from npm onto this machine, each file by its checksum in our lock (linux/tools/package-lock.json). It is never in what we hand out: one of its packages allows nobody to pass it on.
// node engine-get.ts <package-lock.json> <folder> [bun]: the folder is there whole and tried, or not at all. The Mac app calls it through engine-own.ts, a Linux server through linux/bakery.sh, which reads this file alone: it imports nothing of ours.
// Why not npm: the lock names every file and its place already, so there is nothing to work out; no script of a package runs, no .npmrc of the person is read, and a fetch that broke off goes on where it was.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const NPM = 'https://registry.npmjs.org/', AT_ONCE = 8, QUIET = 30000, FORM = 1;   // FORM: one more when what is taken from the same lock changes
export interface Part { path: string; url: string; sum: string }
export interface System { os: string; cpu: string }
export class GetError extends Error { what: 'net' | 'sum' | 'other'; constructor(what: GetError['what'], text: string) { super(text); this.what = what; } }

// What is taken of the packages the lock calls optional. esbuild builds the fence, which is a plugin, so nothing works without it; sherpa-onnx writes down what is said (34 MB).
// Left out: the agent program of 340 MB (Paseo starts only the one on the person's PATH) and msgpackr's small helper, which has a stand-in in plain JavaScript.
const KEEP = /^node_modules\/(@esbuild\/|sherpa-onnx-)/, BUN = /^node_modules\/(bun$|@oven\/bun-)/;
export function partsOf(lock: string, { os, cpu }: System, bun = false): Part[] {
  const all = JSON.parse(lock).packages as Record<string, { resolved?: string; integrity?: string; optional?: boolean; os?: string[]; cpu?: string[]; libc?: string[] }>, out: Part[] = [];
  for (const [path, p] of Object.entries(all)) {
    if (!path || (BUN.test(path) ? !bun : p.optional && !KEEP.test(path)) || (p.os && !p.os.includes(os)) || (p.cpu && !p.cpu.includes(cpu)) || p.libc?.includes('musl')) continue;
    if (!/^node_modules\/[\w@./-]+$/.test(path) || path.split('/').includes('..') || !p.resolved?.startsWith(NPM) || !/^sha512-[\w+/]{86}==$/.test(p.integrity ?? '')) throw new GetError('other', `The lock names ${path} in a way that is not allowed`);
    out.push({ path, url: p.resolved, sum: p.integrity!.slice(7) });
  }
  return out;
}
export const versionOf = (lock: string): string => String(JSON.parse(lock).packages['node_modules/@getpaseo/cli'].version);
// The folder's name: another lock is another engine, also with the same version of Paseo
export const idOf = (lock: string): string => `${versionOf(lock)}-${createHash('sha256').update(`${FORM}\n${lock}`).digest('hex').slice(0, 12)}`;

const sumOf = (b: Buffer) => createHash('sha512').update(b).digest('base64');
const run = (file: string, args: string[], env = process.env): Promise<string> => new Promise((ok, no) => execFile(file, args, { env, timeout: 120000, maxBuffer: 1e7 }, (e, out, err) => (e ? no(new Error(String(err).trim().split('\n').at(file === 'tar' ? 0 : -1) || e.message)) : ok(out))));   // tar names the cause first, a program of Node last
async function each<T>(list: T[], go: (x: T) => Promise<void>): Promise<void> {
  const left = [...list]; let bad = false;   // after a failure nothing new begins, and what is under way comes to its end first: nobody writes in the folder any more when this returns
  const all = await Promise.allSettled(Array.from({ length: AT_ONCE }, async () => { for (let x; !bad && (x = left.shift()) !== undefined;) try { await go(x); } catch (e) { bad = true; throw e; } }));
  const no = all.find((r) => r.status === 'rejected'); if (no) throw (no as PromiseRejectedResult).reason;
}
// One file, whole or not at all. Its place on the disk is its checksum, so what is there already is looked at again and not fetched again.
async function load(p: Part, box: string, from: string): Promise<void> {
  const file = join(box, `${createHash('sha256').update(p.sum).digest('hex')}.tgz`); if (existsSync(file) && sumOf(readFileSync(file)) === p.sum) return;
  const url = from + p.url.slice(NPM.length); let parts: Uint8Array[] = [];
  for (let tries = 3; ; tries--) {   // a line that breaks is tried again, after 0.4 and 1 second; one that only goes quiet is not: that took its half minute already
    const stop = new AbortController(); let size = 0, t: NodeJS.Timeout | undefined; const quiet = () => { clearTimeout(t); t = setTimeout(() => stop.abort(), QUIET); }; parts = [];
    try {
      quiet(); const r = await fetch(url, { signal: stop.signal }); if (!r.ok || !r.body) { await r.body?.cancel(); throw new GetError(r.status >= 500 ? 'net' : 'other', `npm did not give ${p.path.slice(13)} (${r.status})`); }
      for await (const b of r.body as unknown as AsyncIterable<Uint8Array>) { quiet(); size += b.length; if (size > 3e8) throw new GetError('sum', `${p.path.slice(13)} is not the file it should be`); parts.push(b); }
      break;
    } catch (e) {
      const silent = stop.signal.aborted, it = e instanceof GetError ? e : new GetError('net', `No answer from npm: ${(e as Error).message}`); stop.abort();
      if (it.what !== 'net' || silent || tries === 1) throw it; await new Promise((r) => setTimeout(r, 4000 / tries ** 2));
    } finally { clearTimeout(t); }
  }
  const b = Buffer.concat(parts); if (sumOf(b) !== p.sum) throw new GetError('sum', `${p.path.slice(13)} is not the file it should be`);
  writeFileSync(`${file}.new`, b); renameSync(`${file}.new`, file);
}
export interface Get { lock: string; to: string; system?: System; bun?: boolean; from?: string; node?: string; step?(of: number): void }
// from: another place with npm's files, for a check or a company's own copy. The checksums stay ours. step: how far it is, from 0 to 1.
export async function getEngine({ lock, to, system = { os: process.platform, cpu: process.arch }, bun = false, from = NPM, node = process.execPath, step = () => {} }: Get): Promise<void> {
  if (existsSync(to)) return;
  const parts = partsOf(lock, system, bun), box = `${to}.part`, fresh = `${to}.new`, src = from.endsWith('/') ? from : `${from}/`; let n = 0; const one = () => step(++n / (parts.length * 2 + 1));
  if (!parts.some((p) => p.path.startsWith('node_modules/@esbuild/'))) throw new GetError('other', `Paseo has no build for ${system.os} ${system.cpu}`);
  mkdirSync(box, { recursive: true, mode: 0o700 });
  await each(parts, async (p) => { await load(p, box, src); one(); });
  rmSync(fresh, { recursive: true, force: true });
  await each(parts, async (p) => {   // tar as npm unpacks: without the outer folder, and without a word on whose the files were
    const at = join(fresh, p.path); mkdirSync(at, { recursive: true });
    await run('tar', ['-xzf', join(box, `${createHash('sha256').update(p.sum).digest('hex')}.tgz`), '-C', at, '--strip-components=1', '--no-same-owner', ...(process.platform === 'linux' ? ['--delay-directory-restore'] : [])]); one();   // some packages hold folders nobody may enter; Linux's tar would shut them before the last file is in
  });
  await run('chmod', ['-R', 'u+rwX,go+rX', fresh]);
  // The command, also when a person links it into a folder of their PATH. BAKERY_NODE is the Node the app brings: the person's own may be too old for Paseo.
  const bin = join(fresh, 'bin'); mkdirSync(bin);
  writeFileSync(join(bin, 'paseo'), '#!/bin/sh\nhere=$(cd "$(dirname "$(readlink -f "$0" 2>/dev/null || echo "$0")")" && pwd -P)\nexec "${BAKERY_NODE:-node}" --disable-warning=DEP0040 "$here/../node_modules/@getpaseo/cli/bin/paseo" "$@"\n'); chmodSync(join(bin, 'paseo'), 0o755);
  if (bun) { const its = parts.find((p) => p.path.startsWith('node_modules/@oven/bun-')); if (!its) throw new GetError('other', `Bun has no build for ${system.os} ${system.cpu}`); for (const name of ['bun', 'bunx']) { writeFileSync(join(bin, name), `#!/bin/sh\nexec "$(cd "$(dirname "$0")" && pwd -P)/../${its.path}/bin/bun"${name === 'bunx' ? ' x' : ''} "$@"\n`); chmodSync(join(bin, name), 0o755); } }
  const said = (await run(join(bin, 'paseo'), ['--version'], { ...process.env, BAKERY_NODE: node, NODE_NO_WARNINGS: '1' })).trim(); if (said !== versionOf(lock)) throw new GetError('other', `Paseo says it is ${said.slice(0, 40)}`);
  renameSync(fresh, to); rmSync(box, { recursive: true, force: true }); step(1);
}
if (import.meta.main) {
  const [lock, to, bun] = process.argv.slice(2); if (!lock || !to) { console.error('node engine-get.ts <package-lock.json> <folder> [bun]'); process.exit(2); }
  let told = 0; const t0 = Date.now();
  try { mkdirSync(dirname(resolve(to)), { recursive: true }); await getEngine({ lock: readFileSync(lock, 'utf8'), to: resolve(to), bun: bun === 'bun', step: (of) => { if (of >= told + 0.1) { told = of; console.log(`${Math.round(of * 100)}%`); } } }); console.log(`Paseo ${versionOf(readFileSync(lock, 'utf8'))} is in ${to}, ${((Date.now() - t0) / 1000).toFixed(1)} s`); statSync(to); }
  catch (e) { console.error(`error: ${(e as Error).message}`); process.exitCode = 1; }
}
