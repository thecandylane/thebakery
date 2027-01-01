// What runs in a space: the scripts of its paseo.json, started and watched by the engine of the machine the space is on, and on this Mac its containers (containers.ts).
// Paseo keeps scripts by workspace, and a folder may have several: a script is running when it runs in any of them, and Stop stops it there.
// A service is a script with a port. Its command is typed into a shell, so when it ends by itself the shell stays and Paseo still says running: what tells is that nothing answers on its port.
//   services({ op: list | start | stop | restart | log | add | remove | db | address, ... }, where)
import { connect } from 'node:net';
import { actOn, addDatabase, addressOf, containersOf, dropDatabase, logOf } from './containers.ts';
import type { At, Run } from './containers.ts';
import { ask, readFile, tellHost, versionAt, workspaceAt, writeFile, projectsOf } from './paseo-link.ts';

export interface Where extends At { host: string; label: string; space: string }   // host: '' is this Mac; label: its machine's name; space: a name for the space's database
export interface Service { kind: 'script' | 'container'; id: string; name: string; state: Run; on: boolean; port: number; web: boolean; serves: boolean; note: string; what: string; own: boolean }   // on: it can be stopped (state alone does not say: one that failed may still run); serves: it keeps running; what: its command or image; own: the Bakery can take it out again

type Script = { scriptName: string; type: string; port: number | null; lifecycle: string; health: string | null; exitCode: number | null; terminalId: string | null };
export function stateOf(s: Script): { state: Run; note: string } {
  if (s.lifecycle === 'running') return s.type !== 'service' || s.health === 'healthy' ? { state: 'up', note: '' } : s.health === 'unhealthy' ? { state: 'bad', note: `Nothing answers on :${s.port}` } : { state: 'wait', note: '' };
  if (s.type === 'service') return { state: 'off', note: '' };   // its shell is gone, so somebody stopped it; the code is that of the shell
  return s.exitCode && ![130, 137, 143].includes(s.exitCode) ? { state: 'bad', note: `Ended with ${s.exitCode}` } : { state: 'off', note: '' };
}
// One script of a folder's several workspaces: the one that runs, else the one that ran.
export const best = <T extends { s: Script }>(l: T[]): T | undefined => l.find((x) => x.s.lifecycle === 'running') ?? l.find((x) => x.s.terminalId) ?? l[0];

const spacesOf = async (w: Where): Promise<{ id: string; scripts: Script[] }[]> => ((await ask({ type: 'fetch_workspaces_request', filter: { cwd: w.root }, page: { limit: 200 } }, 15000, w.host)).entries ?? [])
  .filter((x: any) => x.workspaceDirectory === w.root && !x.archivingAt).map((x: any) => ({ id: String(x.id), scripts: x.scripts ?? [] }));
type Config = { json: any; text: string; at: string; rev: string } | null;   // null: there is no such file
async function config(w: Where): Promise<Config> {
  let f: any; try { f = await readFile(w.root, 'paseo.json', undefined, w.host); } catch (e) { if (/ENOENT|no such file|not found/i.test((e as Error).message)) return null; throw e; }
  if (!f.text.trim()) return { json: {}, text: '', at: f.at, rev: f.rev };
  try { const json = JSON.parse(f.text); if (json && typeof json === 'object' && !Array.isArray(json)) return { json, text: f.text, at: f.at, rev: f.rev }; } catch { /* said below */ }
  throw new Error('paseo.json is not valid JSON');
}
const has = (c: Config): Record<string, any> => { const s = c?.json.scripts; return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; };

async function scripts(w: Where): Promise<Service[]> {
  const [all, c] = await Promise.all([spacesOf(w), config(w)]), conf = has(c), names = new Set([...Object.keys(conf), ...all.flatMap((x) => x.scripts.map((s) => s.scriptName))]);
  return [...names].map((name): Service => {
    const s = best(all.flatMap((x) => x.scripts.filter((y) => y.scriptName === name).map((y) => ({ s: y }))))?.s, port = Number(s?.port ?? conf[name]?.port) || 0, serves = (s?.type ?? conf[name]?.type) === 'service';
    return { kind: 'script', id: name, name, ...(s && !(s.lifecycle !== 'running' && halted.has(key(w, name))) ? stateOf(s) : { state: 'off' as const, note: '' }), on: s?.lifecycle === 'running', port: serves ? port : 0, web: true, serves, what: String(conf[name]?.command ?? ''), own: Object.hasOwn(conf, name) };
  }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
const boxes = async (w: Where) => { if (w.host) return { list: [], why: '' }; try { const r = await containersOf(w); return { why: r.why, list: r.list.map((c): Service => ({ kind: 'container', id: c.id, name: c.name, state: c.state, on: c.on, port: c.port, web: c.web, serves: true, note: c.note, what: c.image, own: c.own })) }; } catch (e) { return { list: [], why: (e as Error).message }; } };

// ---- start, stop
const busy = new Set<string>(), halted = new Set<string>(), logs = new Map<string, string[]>();   // halted: scripts stopped here, whose code says nothing; logs: the last lines of a script, kept when its shell goes with Stop
const keepLog = (k: string, l: string[]) => { logs.delete(k); logs.set(k, l); if (logs.size > 60) logs.delete(logs.keys().next().value!); };
const key = (w: Where, name: string) => `${w.host}\0${w.root}\0${name}`;
const once = async <T>(k: string, f: () => Promise<T>): Promise<T> => { if (busy.has(k)) throw new Error('It is on its way'); busy.add(k); try { return await f(); } finally { busy.delete(k); } };
async function readLog(w: Where, name: string): Promise<string[]> {
  const s = best((await spacesOf(w)).flatMap((x) => x.scripts.filter((y) => y.scriptName === name).map((y) => ({ s: y }))))?.s;
  if (s?.terminalId) {
    try { const l: string[] = (await ask({ type: 'capture_terminal_request', terminalId: s.terminalId, start: -400, stripAnsi: true }, 15000, w.host)).lines ?? []; while (l.length && !l.at(-1)) l.pop(); if (l.length) keepLog(key(w, name), l); } catch { /* its shell is gone: what was kept is all there is */ }
  }
  return logs.get(key(w, name)) ?? [];
}
const taken = (port: number) => new Promise<boolean>((done) => { const s = connect({ host: 'localhost', port, autoSelectFamily: true }); s.setTimeout(1000, () => { s.destroy(); done(false); }); s.once('connect', () => { s.destroy(); done(true); }); s.once('error', () => done(false)); });
async function stop(w: Where, name: string): Promise<void> {
  const on = (await spacesOf(w)).filter((x) => x.scripts.some((s) => s.scriptName === name && s.lifecycle === 'running'));
  if (!on.length) return;
  await readLog(w, name); halted.add(key(w, name));
  for (const x of on) await ask({ type: 'workspace.script.stop.request', workspaceId: x.id, scriptName: name }, 30000, w.host);
}
// A repository can name a program that picks its ports. Paseo before 0.22.4 starts that one with no hook, so outside the fence, and a chat in the fence can write the file.
export const loose = (json: any, version: string): boolean => { const [a = 0, b = 0, c = 0] = version.split('.').map((n) => parseInt(n, 10) || 0); return !!json?.worktree?.servicePorts?.portScript && a === 0 && (b < 22 || (b === 22 && c < 4)); };
async function start(w: Where, name: string): Promise<void> {
  const [all, c] = await Promise.all([spacesOf(w), config(w)]), s = Object.hasOwn(has(c), name) ? has(c)[name] : null; if (!s) throw new Error(`${name} is not in paseo.json`);
  if (loose(c?.json, versionAt(w.host))) throw new Error('Not started: this Paseo runs the port script of paseo.json outside the fence. Paseo 0.22.4 does not');
  if (all.some((x) => x.scripts.some((y) => y.scriptName === name && y.lifecycle === 'running'))) throw new Error('It runs already');
  // a port of its own that somebody has already: the page there would be someone else's, and this one would look well
  if (s.type === 'service' && Number(s.port) > 0) {
    const others = ((await ask({ type: 'fetch_workspaces_request', page: { limit: 200 } }, 15000, w.host)).entries ?? []).filter((x: any) => x.scripts?.some((y: any) => y.lifecycle === 'running' && y.port === Number(s.port)));
    if (others.length) throw new Error(`:${s.port} is taken by ${others[0].name}`);
    if (!w.host && await taken(Number(s.port))) throw new Error(`:${s.port} is taken`);
  }
  let id = (best(all.flatMap((x) => x.scripts.filter((y) => y.scriptName === name).map((y) => ({ s: y, id: x.id }))))?.id) ?? all[0]?.id;
  if (!id) { const p = (await projectsOf(w.host)).find((x) => x.path === w.project); if (!p) throw new Error('Paseo does not know this project'); id = await workspaceAt(w.root, p.id, w.host); }
  logs.delete(key(w, name)); halted.delete(key(w, name));
  const tid = (await ask({ type: 'workspace.script.start.request', workspaceId: id, scriptName: name }, 30000, w.host)).script?.terminalId;
  if (tid) await tellHost({ type: 'terminal_input', terminalId: tid, message: { type: 'resize', rows: 40, cols: 200 } }, w.host);   // its log is read off this screen: 80 columns would break its lines
}

// ---- paseo.json: only `scripts` changes; the rest, and how it is indented, stays
export const written = (text: string, json: any): string => `${JSON.stringify(json, null, /^([ \t]+)"/m.exec(text)?.[1] ?? 2)}\n`;
async function change(w: Where, f: (scripts: Record<string, any>) => Record<string, any>): Promise<void> {
  let c = await config(w); const next = { ...c?.json, scripts: f({ ...has(c) }) };
  if (!c) { await ask({ type: 'fs.entry.create.request', cwd: w.root, parentPath: '.', name: 'paseo.json', kind: 'file' }, 15000, w.host); c = await config(w); }
  if (!c) throw new Error('paseo.json was not made');
  if ((await writeFile(w.root, 'paseo.json', written(c.text, next), c.at, c.rev, w.host)).conflict) throw new Error('paseo.json changed, try again');
}
const NAME = /^[A-Za-z0-9][\w .:-]{0,39}$/;
async function add(w: Where, b: any): Promise<void> {
  const name = String(b.name ?? '').trim(), command = String(b.command ?? '').trim(), serves = b.serves === true, port = b.port ? Number(b.port) : 0;
  if (!NAME.test(name)) throw new Error('Give it a name'); if (!command || command.length > 2000 || /[\u0000-\u001f\u007f]/.test(command)) throw new Error('One line, please');
  if (serves && port && !(Number.isInteger(port) && port > 0 && port < 65536)) throw new Error('No such port');
  await change(w, (s) => { if (Object.hasOwn(s, name)) throw new Error('That name is taken'); return { ...s, [name]: { ...(serves ? { type: 'service' } : {}), command, ...(serves && port ? { port } : {}) } }; });
}
async function remove(w: Where, name: string): Promise<void> { await stop(w, name); await change(w, (s) => { delete s[name]; return s; }); logs.delete(key(w, name)); }

export async function services(b: any, w: Where): Promise<unknown> {
  const id = typeof b?.item === 'string' ? b.item.slice(0, 200) : '', box = b?.kind === 'container', here = () => { if (w.host) throw new Error('Containers are read on this Mac only'); };
  if (b?.op === 'list') { const [s, c] = await Promise.all([scripts(w), boxes(w)]); return { list: [...s, ...c.list], why: c.why, far: w.host ? w.label : '' }; }
  if (b?.op === 'add') return add(w, b);
  if (b?.op === 'db') { here(); return addDatabase(w); }
  if (b?.op === 'address') { here(); return { url: await addressOf(w, w.space) }; }
  if (b?.op === 'remove' && box) { here(); return once(`db ${w.project}`, () => dropDatabase(w, id)); }
  if (!id) throw new Error('Which one?');
  if (box) { here(); if (b.op === 'log') return { lines: await logOf(w, id) }; if (['start', 'stop', 'restart'].includes(b.op)) return once(id, () => actOn(w, id, b.op)); }
  else if (b?.op === 'log') return { lines: await readLog(w, id) };
  else if (b?.op === 'start') return once(key(w, id), () => start(w, id));
  else if (b?.op === 'stop') return once(key(w, id), () => stop(w, id));
  else if (b?.op === 'restart') return once(key(w, id), async () => { await stop(w, id); await start(w, id); });
  else if (b?.op === 'remove') return once(key(w, id), () => remove(w, id));
  throw new Error('unknown');
}
