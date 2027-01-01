// A public plugin ZIP is downloaded on request by the desk and kept by SHA-256 in the project's Lab data.
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile, mkdtemp, rm, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { PluginCopy } from '../client/lab-types.ts';
import { sha, projectKey } from './lab-store.ts';

const exec = promisify(execFile), SCRIPT = join(import.meta.dirname, 'lab-plugin.py');
const MAX = 80 * 1024 * 1024;
export function pluginVersion(slug: unknown, version: unknown): { slug: string; version: string } {
  if (typeof slug !== 'string' || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) throw new Error('Use a WordPress.org plugin slug');
  if (typeof version !== 'string' || !/^[0-9][a-zA-Z0-9._-]{0,39}$/.test(version) || version.includes('..')) throw new Error('Use a specific plugin version');
  return { slug, version };
}
const dir = (root: string, project: string) => join(root, projectKey(project), 'plugins');
function archive(at: string, p: PluginCopy): string {
  if (!/^[a-f0-9]{64}$/.test(p.sha256)) throw new Error('Invalid plugin hash');
  return join(at, `${p.sha256}.zip`);
}
async function checked(at: string, p: PluginCopy): Promise<string> {
  const path = archive(at, p);
  if (sha(await readFile(path)) !== p.sha256) throw new Error('The cached plugin changed');
  return path;
}
const importing = new Map<string, Promise<PluginCopy>>();
export async function getPlugin(root: string, project: string, slug: unknown, version: unknown): Promise<PluginCopy> {
  const v = pluginVersion(slug, version), at = dir(root, project), key = join(at, `${v.slug}.${v.version}.json`);
  const pending = importing.get(key); if (pending) return pending;
  const work = async () => {
    await mkdir(at, { recursive: true, mode: 0o700 });
    let saved: PluginCopy | undefined;
    try { saved = JSON.parse(await readFile(key, 'utf8')); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
    if (saved) { await checked(at, saved); return saved; }
    const url = `https://downloads.wordpress.org/plugin/${v.slug}.${v.version}.zip`;
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(120000) });
    if (!response.ok || !response.body) throw new Error(`WordPress.org returned ${response.status}`);
    if (Number(response.headers.get('content-length')) > MAX) throw new Error('Plugin ZIP exceeds 80 MB');
    const chunks: Buffer[] = []; let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) { size += chunk.length; if (size > MAX) throw new Error('Plugin ZIP exceeds 80 MB'); chunks.push(Buffer.from(chunk)); }
    const zip = Buffer.concat(chunks), p = { ...v, sha256: sha(zip) }, path = archive(at, p);
    const temp = await mkdtemp(join(at, 'import-'));
    try {
      const file = join(temp, 'plugin.zip'); await writeFile(file, zip, { mode: 0o600 });
      await exec('python3', [SCRIPT, 'validate', file, v.slug, v.version], { timeout: 120000 });
      await rename(file, path); await writeFile(join(temp, 'index.json'), JSON.stringify(p), { mode: 0o600 }); await rename(join(temp, 'index.json'), key);
      return p;
    } finally { await rm(temp, { recursive: true, force: true }); }
  };
  const promise = work(); importing.set(key, promise);
  try { return await promise; } finally { importing.delete(key); }
}

export async function withPlugin<T>(root: string, project: string, p: PluginCopy | undefined, run: (path: string | undefined) => Promise<T>): Promise<T> {
  if (!p) return run(undefined);
  pluginVersion(p.slug, p.version);
  const at = dir(root, project), path = await checked(at, p), temp = await mkdtemp(join(at, 'unpack-'));
  try {
    await exec('python3', [SCRIPT, 'extract', path, p.slug, p.version, temp], { timeout: 120000 });
    return await run(join(temp, p.slug));
  } finally { await rm(temp, { recursive: true, force: true }); }
}
export async function pluginEntries(root: string, project: string, p: PluginCopy): Promise<string> {
  const path = await checked(dir(root, project), p);
  return (await exec('python3', [SCRIPT, 'entries', path, p.slug, p.version], { timeout: 120000, maxBuffer: 8 * 1024 * 1024 })).stdout;
}
