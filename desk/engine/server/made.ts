// What a chat made outside its folder goes when the chat is finished: containers, networks, images, volumes, machines, app builds. Every ten minutes, by what mark.ts noted. A helper is finished when it said it is done and its lead
// does not keep it, any chat when it is in the archive and none goes on in its place. Then its containers and networks go, the images it built, and those it brought here that nobody else uses; its machines stop.
// A volume or a machine may hold the only copy of something: it goes seven days after the archive, and stands in the daily list until then. An app build in Xcode's DerivedData goes when its folder is gone and nothing changed in it for seven days.
// Never what has no mark, or a mark that could be another's: that is only listed. Nothing is ever pruned, and no machine and no engine is started to look. Each thing is looked at anew right before it goes; what cannot be judged stays.
// Docker is asked over its socket, not by its command: every engine of this user that answers. ponytail: Apple's container by its command, whose words are from its documentation; a list that reads otherwise is no list.
import { execFile } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { request } from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { wrote } from './book.ts';
import { DONE, every, KEEP } from './done.ts';
import { HELPER } from './helpers.ts';
import { isGone, openNow, some, type Thing } from './leftovers.ts';
import { madeDir } from './mark.ts';
import { sweepTests } from './testmachine.ts';
import { asAgent, projectAt, type ToolAgent, type ToolsPaseo } from './tools.ts';

const HOUR = 3_600_000, DAY = 24 * HOUR, WEEK = 7 * DAY, OLD = 14 * DAY, MINE = 'bakery.chat', PROJECT = 'com.docker.compose.project', DIR = 'com.docker.compose.project.working_dir';
const read = (f: string): any => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const mbOf = (bytes: unknown) => Math.max(0, Math.round((Number(bytes) || 0) / 1e6));
const PATHS = () => [...(process.env.PATH ?? '').split(':').filter((d) => d && !d.endsWith('/bakery-fence/outside')), join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin'].join(':');
const run = (cmd: string, args: string[], env: Record<string, string> = {}, ms = 120_000) => new Promise<{ ok: boolean; out: string }>((done) => { execFile(cmd, args, { timeout: ms, maxBuffer: 1 << 28, env: { PATH: PATHS(), HOME: homedir(), LC_ALL: 'C', ...env } }, (e, out) => done({ ok: !e, out: String(out ?? '') })); });
const du = async (...at: string[]) => { const l = at.filter((p) => existsSync(p)); return l.length ? Math.round(Number.parseInt((await run('/usr/bin/du', ['-skc', ...l])).out.trim().split('\n').at(-1)!, 10) / 1024) || 0 : 0; };

// ---- what was noted
interface Mark { file: string; at: number; chat: string; tool: string; on: string; kind: string; name: string; was: number }
function marksOf(home: string): { marks: Mark[]; built: Map<string, { chat: string; file: string }[]> } {
  const dir = madeDir(home), marks: Mark[] = [], built = new Map<string, { chat: string; file: string }[]>(); let names: string[] = []; try { names = readdirSync(dir); } catch { /* no chat made anything */ }
  for (const n of names) {
    const file = join(dir, n), chat = /^(.+)\.\d+\.\d+\.iid$/.exec(n)?.[1];
    if (chat) { const id = (() => { try { return readFileSync(file, 'utf8').trim(); } catch { return ''; } })(); if (/^sha256:[0-9a-f]{64}$/.test(id)) built.set(id, [...built.get(id) ?? [], { chat, file }]); }
    else if (n.endsWith('.json')) { const m = read(file); if (m && [m.chat, m.tool, m.on, m.kind, m.name].every((x) => typeof x === 'string') && Number.isFinite(m.at)) marks.push({ ...m, file }); }
  }
  return { marks, built };
}
// theirs: what stood here with no mark, or was used by somebody without one. It is nobody's to remove, whatever carries that name later. pins: which image a noted name meant. anon: volumes without a name, by the container that made them.
interface Book { theirs: string[]; pins: Record<string, { at: number; id: string }>; anon: Record<string, string>; seen: Record<string, number>; stopped: Record<string, number> }
const bookFile = (home: string) => join(home, 'bakery-fence', 'made.json');
const bookOf = (home: string): Book => ({ theirs: [], pins: {}, anon: {}, seen: {}, stopped: {}, ...read(bookFile(home)) });
const keep = (home: string, b: Book) => { mkdirSync(join(home, 'bakery-fence'), { recursive: true, mode: 0o700 }); writeFileSync(bookFile(home) + '.new', JSON.stringify(b), { mode: 0o600 }); renameSync(bookFile(home) + '.new', bookFile(home)); };

// ---- the engines
interface Item { id: string; name: string; labels: Record<string, string>; at: number; mb: number; tags: string[]; image: string; vols: string[]; on: boolean; anon: boolean }
type Kind = 'container' | 'image' | 'volume' | 'network';
interface Engine { tool: 'docker' | 'container'; at: string; list(k: Kind): Promise<Item[]>; drop(k: Kind, i: Item): Promise<boolean>; last(k: Kind, i: Item): Promise<number>; sizes(): Promise<{ vols: Map<string, number>; cache: { mb: number; at: number } }>; size(i: Item): Promise<number> }
const item = (o: Partial<Item>): Item => ({ id: '', name: '', labels: {}, at: 0, mb: 0, tags: [], image: '', vols: [], on: false, anon: false, ...o });
const time = (v: unknown) => { const t = typeof v === 'number' ? v * 1000 : Date.parse(String(v ?? '')); return t > 0 ? t : 0; };   // Docker's "never" is the year 1
function docker(at: string): Engine {
  const call = (method: string, path: string, ms = 60_000) => new Promise<{ code: number; body: any }>((ok, no) => {
    const r = request({ socketPath: at, method, path, headers: { Host: 'docker' }, timeout: ms }, (s) => { let t = ''; s.setEncoding('utf8').on('data', (d) => { t += d; }).on('error', no).on('end', () => { let body: any = null; try { body = JSON.parse(t); } catch { /* it said nothing */ } ok({ code: s.statusCode ?? 0, body }); }); });
    r.on('timeout', () => r.destroy(new Error('no answer'))).on('error', no).end();
  });
  const get = async (path: string) => { const r = await call('GET', path); if (r.code !== 200 || !r.body) throw new Error(`Docker said ${r.code}`); return r.body; };
  const PATH = { container: 'containers', image: 'images', volume: 'volumes', network: 'networks' };
  return {
    tool: 'docker', at,
    async list(k) {
      if (k === 'container') return (await get('/containers/json?all=1')).map((c: any) => item({ id: c.Id, name: String(c.Names?.[0] ?? c.Id.slice(0, 12)).replace(/^\//, ''), labels: c.Labels ?? {}, at: time(c.Created), image: c.ImageID, on: !['exited', 'created', 'dead'].includes(c.State), vols: (c.Mounts ?? []).filter((m: any) => m.Type === 'volume').map((m: any) => m.Name) }));
      if (k === 'image') return (await get('/images/json')).map((i: any) => { const tags = (i.RepoTags ?? []).filter((t: string) => t !== '<none>:<none>'); return item({ id: i.Id, name: tags[0] ?? i.Id.slice(7, 19), labels: i.Labels ?? {}, at: time(i.Created), mb: mbOf(i.Size), tags }); });
      if (k === 'volume') return ((await get('/volumes')).Volumes ?? []).map((v: any) => item({ id: v.Name, name: v.Name, labels: v.Labels ?? {}, at: time(v.CreatedAt), anon: 'com.docker.volume.anonymous' in (v.Labels ?? {}) }));
      return (await get('/networks')).map((n: any) => item({ id: n.Id, name: n.Name, labels: n.Labels ?? {}, at: time(n.Created) }));
    },
    async drop(k, i) {
      if (k === 'container' && i.on) await call('POST', `/containers/${i.id}/stop?t=5`);
      // An image by each of its names, which are all the chat's, and never what it was made from.
      for (const n of k === 'image' && i.tags.length ? i.tags : [i.id]) { const { code } = await call('DELETE', `/${PATH[k]}/${encodeURIComponent(n).replaceAll('%2F', '/')}?${k === 'container' ? 'force=1' : k === 'image' ? 'noprune=1' : ''}`); if (code >= 300) return false; }
      return true;
    },
    async last(k, i) { const x = await get(`/${PATH[k]}/${encodeURIComponent(i.id)}/json`); return Math.max(i.at, k === 'container' ? time(x.State?.FinishedAt) : time(x.Metadata?.LastTagTime)); },
    async sizes() { const d = await get('/system/df?type=volume&type=build-cache'), cache = d.BuildCache ?? d.BuildCacheUsage?.Items ?? []; return { vols: new Map((d.Volumes ?? d.VolumeUsage?.Items ?? []).map((v: any) => [v.Name, mbOf(v.UsageData?.Size)])), cache: { mb: mbOf(cache.reduce((n: number, c: any) => n + (c.Shared ? 0 : c.Size), 0)), at: Math.max(0, ...cache.map((c: any) => time(c.LastUsedAt) || time(c.CreatedAt))) } }; },
    async size(i) { return mbOf((await get(`/containers/${i.id}/json?size=1`)).SizeRw); },
  };
}
// Apple's: it answers only while its service runs, and asking does not start it.
function apple(): Engine {
  const list = async (k: Kind): Promise<Item[]> => {
    const r = await run('container', [...(k === 'container' ? ['ls', '--all'] : [k, 'ls']), '--format', 'json']); if (!r.ok) throw new Error('container does not answer');
    return (JSON.parse(r.out) as any[]).map((x) => {
      const c = x.configuration ?? x, ref = c.name ?? x.reference, id = String(k === 'image' ? ref ?? '' : c.id ?? c.name ?? x.id ?? ''); if (!id) throw new Error('that list reads otherwise');
      return item({ id, name: id, labels: c.labels ?? {}, at: time(c.creationDate ?? x.creationDate), tags: k === 'image' ? [id] : [], image: String(c.image?.reference ?? ''), on: (x.status?.state ?? x.status) === 'running', vols: (c.mounts ?? []).map((m: any) => m.type?.volume?.name).filter(Boolean), anon: 'com.apple.container.resource.anonymous' in (c.labels ?? {}) });
    });
  };
  return {
    tool: 'container', at: '', list, last: async (_k, i) => i.at, sizes: async () => ({ vols: new Map(), cache: { mb: 0, at: 0 } }), size: async () => 0,
    async drop(k, i) { if (k === 'container' && i.on) await run('container', ['stop', i.id]); return (await run('container', [...(k === 'container' ? [] : [k]), 'delete', i.id])).ok; },
  };
}
// Every socket of this user where an engine could answer: the usual places, each Colima machine's, and those the marks name.
function socksOf(user: string, marks: Mark[]): string[] {
  const colima = (() => { try { return readdirSync(join(user, '.colima')).map((n) => join(user, '.colima', n, 'docker.sock')); } catch { return []; } })();
  return [...new Set(['/var/run/docker.sock', join(user, '.docker/run/docker.sock'), join(user, '.orbstack/run/docker.sock'), ...colima, ...marks.filter((m) => m.tool === 'docker').map((m) => m.on)].flatMap((p) => { try { const at = realpathSync(p), s = statSync(at); return s.isSocket() && s.uid === process.getuid!() ? [at] : []; } catch { return []; } }))];
}

// ---- the machines: a folder in Lima's or Colima's home
interface Machine { tool: 'lima' | 'colima'; on: string; name: string; dir: string; born: number; running: boolean; state: string; parts: string[] }
async function machinesOf(user: string, marks: Mark[]): Promise<Machine[]> {
  const homes = new Map<string, 'lima' | 'colima'>(); for (const [p, tool] of [[join(user, '.lima'), 'lima'], [join(user, '.colima'), 'colima'], ...marks.filter((m) => m.kind === 'machine').map((m) => [m.on, m.tool])] as [string, 'lima' | 'colima'][]) try { homes.set(realpathSync(p), tool); } catch { /* it is gone. Colima would take the user's own instead */ }
  const out: Machine[] = [];
  for (const [on, tool] of homes) {
    const r = tool === 'lima' ? await run('limactl', ['list', '--format', 'json'], { LIMA_HOME: on }) : await run('colima', ['list', '--json'], { COLIMA_HOME: on }); if (!r.ok) continue;
    for (const l of r.out.split('\n')) {
      let x: any; try { x = JSON.parse(l); } catch { continue; } if (typeof x?.name !== 'string' || !/^[\w.-]+$/.test(x.name)) continue;
      const dir = join(on, x.name), vm = tool === 'colima' ? 'colima' + (x.name === 'default' ? '' : '-' + x.name) : ''; try { if (!lstatSync(dir).isDirectory()) continue; } catch { continue; }
      out.push({ tool, on, name: x.name, dir, born: statSync(dir).birthtimeMs, running: x.status === 'Running', state: String(x.status), parts: vm ? [dir, join(on, '_lima', vm), join(on, '_lima/_disks', vm)] : [dir] });
    }
  }
  return out;
}
const touched = (dirs: string[]) => Math.max(0, ...dirs.flatMap((d) => { try { return readdirSync(d).map((n) => { try { return lstatSync(join(d, n)).mtimeMs; } catch { return 0; } }); } catch { return []; } }));
const machine = (m: Machine, ...args: string[]) => (m.tool === 'lima' ? run('limactl', ['--tty=false', ...args, m.name], { LIMA_HOME: m.on }) : run('colima', [...args, '--profile', m.name], { COLIMA_HOME: m.on }));

// ---- the look
export interface Given { home: string; paseo: ToolsPaseo; user?: string; now?: number; day?: boolean; opened?: () => Promise<string[]>; socks?: string[] }   // day: also the daily list, and the app builds. user: the home folder. socks: these engines and no others
const tagOf = (r: string) => { const n = r.replace(/^(?:docker\.io|index\.docker\.io)\/(?:library\/)?/, ''); return /:[^/]*$/.test(n) ? n : n + ':latest'; };
let busy = false;
// Gives what is only listed; null when another look is under way.
export async function made(o: Given): Promise<Thing[] | null> {
  if (busy || process.platform !== 'darwin') return null; busy = true;
  try { return await look(o); } finally { busy = false; }
}
async function look({ home, paseo, user = homedir(), now = Date.now(), day = false, opened = openNow, socks }: Given): Promise<Thing[]> {
  const chats = new Map<string, ToolAgent>((await every((x) => paseo.agents.list({ ...x, filter: { includeArchived: true, includeInternal: true, includeBackground: true } }), 'entries', 'agents')).map(asAgent).map((a) => [a.id, a]));
  const next = new Map([...chats.values()].flatMap((a) => (a.labels?.['bakery.fresh'] ? [[a.labels['bakery.fresh'], a.id]] : [])));
  // Since when a chat is finished; 0 while it is not, or when nobody here knows it. sure: only the archive counts.
  const end = (id: string, sure = false, deep = 0): number => {
    const a = chats.get(id); if (!a || a.activeTurn || deep > 50) return 0; const done = !sure && !!a.metadata?.[HELPER] && !!a.metadata?.[DONE] && !a.metadata?.[KEEP], at = a.archivedAt ? Date.parse(a.archivedAt) || 0 : done ? now : 0;
    if (!at || !next.has(id)) return at; const then = end(next.get(id)!, sure, deep + 1); return then && Math.max(at, then);
  };
  const over = (ids: string[], sure = false) => { const l = ids.map((i) => end(i, sure)); return l.length && l.every(Boolean) ? Math.max(...l) : 0; };
  const { marks, built } = marksOf(home), book = bookOf(home), theirs = new Set(book.theirs), list: Thing[] = [], went = new Map<string, { names: string[]; mb: number }>(), spent = new Set<string>();
  const gone = (chat: string, name: string, mb: number) => { const w = went.get(chat) ?? { names: [], mb: 0 }; w.names.push(name); w.mb += mb; went.set(chat, w); };
  const where = (labels: Record<string, string>) => labels[DIR] || labels[PROJECT] || undefined, nameOf = (chat: string) => { const c = chats.get(chat); return c && projectAt(c.cwd, home); };

  const engines = [...(socks ?? socksOf(user, marks)).map(docker), ...(marks.some((m) => m.tool === 'container') || (await run('/bin/sh', ['-c', 'command -v container'])).ok ? [apple()] : [])];
  for (const e of engines) try {
    const on = `${e.tool} ${e.at}`, mine = marks.filter((m) => m.tool === e.tool && (e.tool === 'container' || m.on === e.at)), named = (kind: string, name: string) => mine.filter((m) => m.kind === kind && (kind === 'image' ? tagOf(m.name) === tagOf(name) : m.name === name));
    const all = async () => { const [boxes, imgs, vols, nets] = await Promise.all([e.list('container'), e.list('image'), e.list('volume'), e.list('network')]); return { boxes, imgs, vols, nets }; };
    let at = await all();
    // Whose it is: the chats that hold it, the one that made it first. [] when that is not proven. An image keeps the labels of a container it was saved from, and hands them on: then the label says nothing.
    const holders = (l: Mark[], i: Item) => { const first = l.find((m) => !m.was); return first && i.at >= first.at - 1000 && (!i.at || !end(first.chat) || i.at <= end(first.chat)) ? [first.chat, ...l.filter((m) => m !== first).map((m) => m.chat)] : []; };
    const project = (i: Item) => (i.labels[PROJECT] ? holders(named('project', i.labels[PROJECT]), i) : []);
    const fromImage = (i: Item) => { const g = at.imgs.find((x) => x.id === i.image || (e.tool === 'container' && x.id === i.image)); return g?.labels[MINE] === i.labels[MINE]; };
    const whose = {
      container: (i: Item) => (i.labels[MINE] ? (fromImage(i) ? [] : [i.labels[MINE]]) : project(i)),
      network: (i: Item) => (i.labels[MINE] ? [i.labels[MINE]] : project(i)),
      volume: (i: Item) => { if (theirs.has(`${on} volume ${i.id}`) || i.name.startsWith('brain-')) return []; const h = i.labels[MINE] ? [i.labels[MINE]] : book.anon[`${on} ${i.id}`] ? [book.anon[`${on} ${i.id}`]!] : project(i).length ? project(i) : holders(named('volume', i.name), i); return h.length ? [...h, ...named('volume', i.name).map((m) => m.chat)] : []; },
      // All its names are the chat's own, each not here before and still the image it was at the first look after; one without a name was built by it.
      image: (i: Item) => {
        const out = i.tags.map((t) => { const l = named('image', t), first = l.find((m) => !m.was); return first && !theirs.has(`${on} image ${i.id}`) && book.pins[basename(first.file)]?.id === i.id ? [first.chat, ...l.map((m) => m.chat)] : []; });
        return i.tags.length ? (out.every((l) => l.length) ? out.flat() : []) : built.has(i.id) && !theirs.has(`${on} image ${i.id}`) ? built.get(i.id)!.map((b) => b.chat) : [];
      },
    };
    const learn = () => {
      for (const m of mine) if (m.kind === 'image' && !m.was) {
        const f = basename(m.file), i = at.imgs.find((x) => x.tags.some((t) => tagOf(t) === tagOf(m.name))), pin = book.pins[f];
        if (i && (!pin || pin.at < m.at)) book.pins[f] = { at: m.at, id: now - m.at < HOUR || built.get(i.id)?.some((b) => b.chat === m.chat) ? i.id : '' };
      }
      for (const b of at.boxes) {
        const w = whose.container(b); book.seen[`${on} ${b.image}`] = now;
        for (const v of b.vols) { const vol = at.vols.find((x) => x.id === v); if (!w.length) theirs.add(`${on} volume ${v}`); else if (vol?.anon && !vol.labels[MINE] && vol.at >= b.at - 1000) book.anon[`${on} ${v}`] ??= w[0]!; }
        if (!w.length) for (const i of at.imgs) if (i.id === b.image) theirs.add(`${on} image ${i.id}`);
      }
    };
    learn(); keep(home, { ...book, theirs: [...theirs] });
    // Looked at once more right before: still there, still the chat's, and used by nobody.
    const drop = async (k: Kind, i: Item, mb: number, free = (_i: Item) => true) => {
      at = await all(); learn(); const l = ({ container: 'boxes', image: 'imgs', volume: 'vols', network: 'nets' } as const)[k], x = at[l].find((y) => y.id === i.id), w = x ? whose[k](x) : []; if (!x || !over(w, k === 'volume') || !free(x)) return;
      if (await e.drop(k, x)) { at[l] = at[l].filter((y) => y !== x); gone(w[0]!, `${k} ${x.name}`, mb); }
    };
    for (const b of at.boxes) if (over(whose.container(b))) await drop('container', b, await e.size(b).catch(() => 0));
    for (const n of at.nets) if (over(whose.network(n))) await drop('network', n, 0);
    const idle = (i: Item) => !at.boxes.some((b) => b.image === i.id || (e.tool === 'container' && i.tags.some((t) => tagOf(t) === tagOf(b.image))));
    for (const i of at.imgs) if (over(whose.image(i)) && idle(i)) await drop('image', i, i.mb, idle);
    const loose = (v: Item) => !at.boxes.some((b) => b.vols.includes(v.id)), late = at.vols.filter((v) => { const t = over(whose.volume(v), true); return t && t + WEEK <= now && loose(v); });
    const sizes = late.length || day ? await e.sizes().catch(() => null) : null;
    for (const v of late) await drop('volume', v, sizes?.vols.get(v.id) ?? 0, loose);

    if (day) {
      const put = (kind: string, i: Item, mb: number, since: number, more: Partial<Thing> = {}) => list.push({ kind, name: i.name, on: e.at || e.tool, mb, since, project: where(i.labels), ...more });
      for (const b of at.boxes) if (!b.on && !whose.container(b).length) { const t = await e.last('container', b).catch(() => now); if (now - t > OLD) put('container', b, await e.size(b).catch(() => 0), t); }
      for (const i of at.imgs) if (idle(i) && !whose.image(i).length) { const t = Math.max(book.seen[`${on} ${i.id}`] ?? 0, await e.last('image', i).catch(() => now)); if (now - t > OLD) put('image', i, i.mb, t); }
      for (const v of at.vols) if (loose(v)) { const w = whose.volume(v), t = over(w, true); if (!w.length || t) put('volume', v, sizes?.vols.get(v.id) ?? 0, v.at, t ? { goes: t + WEEK, project: nameOf(w[0]!) ?? where(v.labels) } : {}); }
      if (sizes && sizes.cache.mb && now - sizes.cache.at > OLD) put('build cache', item({ name: 'all of it' }), sizes.cache.mb, sizes.cache.at);
    }
    // A note whose chat is finished and whose thing is gone, or was another's and is a week old, has nothing more to say.
    for (const m of mine) { const t = end(m.chat, true); if (t && (m.was ? t + WEEK < now : !(m.kind === 'image' ? at.imgs.some((i) => i.tags.some((x) => tagOf(x) === tagOf(m.name))) : m.kind === 'volume' ? at.vols.some((v) => v.id === m.name) : [...at.boxes, ...at.vols, ...at.nets].some((i) => i.labels[PROJECT] === m.name)))) spent.add(m.file); }
    for (const k of Object.keys(book.anon)) if (k.startsWith(on + ' ') && !at.vols.some((v) => `${on} ${v.id}` === k)) delete book.anon[k];
    for (const k of Object.keys(book.seen)) if (k.startsWith(on + ' ') && !at.imgs.some((i) => `${on} ${i.id}` === k)) delete book.seen[k];
  } catch (x) { if (!/ECONNREFUSED|ENOENT|ECONNRESET|EPIPE|does not answer/.test((x as Error).message)) console.error('made:', e.at || e.tool, (x as Error).message); }   // it does not run: then nothing of it is judged

  // Test machines (testmachine.ts) are in no mark: they end with their chat or their space, at once and with all that is in them. The clean ones they are copies of stay.
  for (const t of await sweepTests(home, (chat) => !!end(chat))) if (t.chat) gone(t.chat, 'test machine', 0);

  // A machine is the chat's when its folder was made just after the chat's command, and none of that name stood here without a mark.
  const all = await machinesOf(user, marks), keyOf = (m: Machine) => `${m.tool} ${m.on} ${m.name}`, notes = (m: Machine) => marks.filter((x) => x.kind === 'machine' && x.tool === m.tool && x.on === m.on && x.name === m.name);
  const makers = (m: Machine) => { const l = notes(m), first = l.find((x) => !x.was && m.born >= x.at - 2000 && m.born <= x.at + HOUR); return first && !theirs.has(keyOf(m)) ? [first.chat, ...l.map((x) => x.chat)] : []; };
  for (const m of all) if (!makers(m).length) theirs.add(keyOf(m));
  const fresh = async (m: Machine) => (await machinesOf(user, marks)).find((x) => keyOf(x) === keyOf(m) && x.born === m.born && over(makers(x)));
  for (const m of all) {
    const k = keyOf(m), w = makers(m); if (!over(w)) { delete book.stopped[k]; if (!w.length && day && !m.running && now - touched(m.parts) > OLD) list.push({ kind: 'machine', name: m.name, on: m.on, mb: await du(...m.parts), since: touched(m.parts) }); continue; }
    if (m.running && book.stopped[k]) { theirs.add(k); continue; }   // somebody without a mark has started it again
    if (m.running) { const x = await fresh(m); if (x?.running && (await machine(x, 'stop')).ok) { book.stopped[k] = now; gone(w[0]!, `machine ${m.name} (only stopped)`, 0); } }
    const t = over(w, true); if (!t || m.state === 'Broken') continue;
    if (t + WEEK > now) { if (day) list.push({ kind: 'machine', name: m.name, on: m.on, mb: await du(...m.parts), since: touched(m.parts), project: nameOf(w[0]!), goes: t + WEEK }); continue; }
    const x = await fresh(m), mb = await du(...m.parts); if (!x || x.running) continue;
    await machine(x, 'delete', ...(m.tool === 'colima' ? ['--force', '--data'] : [])); if (!existsSync(m.dir)) { gone(w[0]!, `machine ${m.name}`, mb); delete book.stopped[k]; }
  }
  for (const m of marks) if (m.kind === 'machine' && end(m.chat, true) && !existsSync(join(m.on, m.name))) spent.add(m.file);
  // Disks that Colima left when their machine went.
  if (day) for (const on of new Set([join(user, '.colima'), ...all.filter((m) => m.tool === 'colima').map((m) => m.on)])) for (const n of (() => { try { return readdirSync(join(on, '_lima/_disks')); } catch { return []; } })()) { const d = join(on, '_lima/_disks', n), t = touched([d]); if (/^colima/.test(n) && !existsSync(join(on, '_lima', n)) && now - t > OLD) list.push({ kind: 'disk without a machine', name: n, on, mb: await du(d), since: t }); }

  // An iid file whose image is nowhere, once its chat is finished; and any note of an engine that is not here any more.
  for (const { chat, file } of [...built.values()].flat()) if ((end(chat, true) || now) + WEEK < now) spent.add(file);
  for (const m of marks) if ((end(m.chat, true) || now) + 30 * DAY < now) { if (m.kind !== 'machine' && !existsSync(m.on) && m.tool === 'docker') spent.add(m.file); }
  for (const f of spent) { rmSync(f, { force: true }); delete book.pins[basename(f)]; }
  keep(home, { ...book, theirs: [...theirs] });

  if (day) for (const b of await builds(user, now, opened)) { await rm(b.path, { recursive: true, force: true }).catch(() => { /* then it stays */ }); if (!existsSync(b.path)) wrote('cleaned', { project: b.of, how: 'made', mb: b.mb, names: `app build ${basename(b.path)}` }); }
  for (const [chat, w] of went) { wrote('cleaned', { id: chat, title: chats.get(chat)?.title ?? undefined, project: nameOf(chat), how: 'made', mb: w.mb, names: w.names.join(', ') }); console.log('removed', w.names.length, 'made by chat', chat); }
  return list.sort((a, b) => b.mb - a.mb || a.name.localeCompare(b.name));
}

// ---- Xcode's builds of folders that are gone
export async function builds(user: string, now: number, opened: () => Promise<string[]>): Promise<{ path: string; of: string; mb: number }[]> {
  const top = join(user, 'Library/Developer/Xcode/DerivedData'), out: { path: string; of: string; mb: number }[] = []; let open: string[] | null = null;
  for (const d of (() => { try { return readdirSync(top, { withFileTypes: true }); } catch { return []; } })()) {
    const path = join(top, d.name), plist = join(path, 'info.plist'); if (!d.isDirectory() || !existsSync(plist)) continue;
    const field = async (k: string) => { const r = await run('/usr/bin/plutil', ['-extract', k, 'raw', '-o', '-', plist]); return r.ok ? r.out.trim() : ''; }, of = await field('WorkspacePath');
    if (!of.startsWith('/') || !isGone(of) || now - (Date.parse(await field('LastAccessedDate')) || now) < WEEK || await some(path, '-mtime', '-7')) continue;
    open ??= await opened(); if (open.some((p) => p === path || p.startsWith(realpathSync(path) + '/'))) continue;
    out.push({ path, of: dirname(of), mb: await du(path) });
  }
  return out;
}
