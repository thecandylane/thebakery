// The labs of a project and what their tests left behind, as files of the machine the lab is on. Never in the project's folder: an agent that works there has no business in the proof, and git never sees it.
//   <root>/<project key>/<lab id>/lab.json      the lab: its name, targets and findings, and the last run written (its number and seal)
//   <root>/<project key>/<lab id>/runs/<n>/     one run: its files and seal.json, all read only
//   <root>/<project key>/<lab id>/reports/      a report is derived from the runs, not evidence: it cites their hashes, and may be made again
// The seal holds the hash of every file and the hash of the seal before it, so a file changed, added or taken away shows, and so does a run that is gone.
// It shows a change; it does not stop one: whoever may write as this user could write all of it anew. For a client, the last seal is published or signed outside this account.
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Finding, Lab, LabTarget, Run, RunFile, RunHead, RunKind, RunMeta, Scope } from '../client/lab-types.ts';

const ID = /^[0-9a-f]{8}$/, FILE = /^[a-z][a-z0-9.-]{0,60}$/;
export const sha = (b: string | Buffer): string => createHash('sha256').update(b).digest('hex');
export const projectKey = (path: string): string => sha(path).slice(0, 16);
const isText = (b: Buffer): boolean => b.length <= 2e6 && !b.subarray(0, 8192).includes(0);

interface Saved extends Lab { last?: { n: number; seal: string } }
interface Seal { n: number; kind: RunKind; at: string; ok: boolean; title: string; before: string; files: RunFile[] }
export interface NewRun { kind: RunKind; at: string; ok: boolean; title: string; meta?: RunMeta }

export function openStore(root: string, project: string) {
  const base = join(root, projectKey(project)), home = (id: string) => { if (!ID.test(id)) throw new Error('No such lab'); return join(base, id); };
  const put = (file: string, v: unknown) => { const t = `${file}.new`; writeFileSync(t, JSON.stringify(v, null, 1), { mode: 0o600 }); renameSync(t, file); };
  const load = (id: string): Saved => { try { const l = JSON.parse(readFileSync(join(home(id), 'lab.json'), 'utf8')); l.findings ??= []; l.scopes ??= []; return l; } catch { throw new Error('No such lab'); } };
  const plain = ({ last: _, ...l }: Saved): Lab => l;

  function seal(id: string, n: number): { v: Seal; hash: string } | null {
    try { const b = readFileSync(join(home(id), 'runs', String(n), 'seal.json')); return { v: JSON.parse(b.toString()), hash: sha(b) }; } catch { return null; }
  }
  // '' when the run is as it was written; else what is wrong, in a few words
  function wrong(id: string, n: number, s: Seal): string {
    const dir = join(home(id), 'runs', String(n)), names = readdirSync(dir).filter((f) => f !== 'seal.json').sort();
    for (const f of s.files) { let b: Buffer; try { if (!lstatSync(join(dir, f.name)).isFile()) throw 0; b = readFileSync(join(dir, f.name)); } catch { return `${f.name} is gone`; } if (sha(b) !== f.sha256) return `${f.name} was changed`; }
    const more = names.find((x) => !s.files.some((f) => f.name === x)); if (more) return `${more} was added`;
    if (n > 1) { const b = seal(id, n - 1); if (!b) return `Run ${n - 1} is gone`; if (b.hash !== s.before) return `Run ${n - 1} was changed`; }
    const last = load(id).last; if (last?.n === n && seal(id, n)!.hash !== last.seal) return 'Its seal was changed';
    return '';
  }
  const head = (id: string, n: number): RunHead => {
    const s = seal(id, n);
    return s ? { n, kind: s.v.kind, at: s.v.at, ok: s.v.ok, title: s.v.title ?? '', files: s.v.files, kept: wrong(id, n, s.v) } : { n, kind: 'fence', at: '', ok: false, title: '', files: [], kept: 'It is gone' };
  };
  const read = (id: string, n: number, name: string): Buffer => readFileSync(join(home(id), 'runs', String(n), name));
  const setFindings = (id: string, list: Finding[]) => put(join(home(id), 'lab.json'), { ...load(id), findings: list });

  return {
    labs: (): Lab[] => { try { return readdirSync(base).filter((d) => ID.test(d) && existsSync(join(base, d, 'lab.json'))).map((d) => plain(load(d))).sort((a, b) => a.made.localeCompare(b.made)); } catch { return []; } },
    lab: (id: string): Lab => plain(load(id)),
    make(name: string): Lab {
      const l: Lab = { id: randomBytes(4).toString('hex'), name, made: new Date().toISOString(), targets: [], findings: [], scopes: [] };
      mkdirSync(join(home(l.id), 'runs'), { recursive: true, mode: 0o700 }); put(join(home(l.id), 'lab.json'), l);
      return l;
    },
    targets(id: string, list: LabTarget[]) { put(join(home(id), 'lab.json'), { ...load(id), targets: list }); },
    findings: (id: string): Finding[] => load(id).findings,
    // One finding, by id: a new one, or the same one again with its last replay kept
    finding(id: string, f: Finding) { const list = load(id).findings, i = list.findIndex((x) => x.id === f.id); setFindings(id, i < 0 ? [...list, f] : list.map((x) => (x.id === f.id ? f : x))); },
    unfind(id: string, fid: string) { setFindings(id, load(id).findings.filter((x) => x.id !== fid)); },
    scopes: (id: string): Scope[] => load(id).scopes,
    scope(id: string, sc: Scope) { const list = load(id).scopes, i = list.findIndex((x) => x.id === sc.id); put(join(home(id), 'lab.json'), { ...load(id), scopes: i < 0 ? [...list, sc] : list.map((x) => (x.id === sc.id ? sc : x)) }); },
    unscope(id: string, sid: string) { put(join(home(id), 'lab.json'), { ...load(id), scopes: load(id).scopes.filter((x) => x.id !== sid) }); },
    // Nothing a test left is deleted with its lab: the folder steps aside, and back brings it again.
    drop(id: string) { load(id); const to = join(base, 'removed'); mkdirSync(to, { recursive: true, mode: 0o700 }); renameSync(home(id), join(to, id)); },
    back(id: string) { const from = join(base, 'removed', home(id).slice(-8)); if (!existsSync(from) || existsSync(home(id))) throw new Error('It cannot come back'); renameSync(from, home(id)); },
    write(id: string, r: NewRun, files: Record<string, string>): RunHead {
      const l = load(id), n = (l.last?.n ?? 0) + 1, dir = join(home(id), 'runs', String(n)), tmp = `${dir}.new`;
      const all = { ...files, ...(r.meta ? { 'meta.json': JSON.stringify(r.meta, null, 1) } : {}) };
      rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true, mode: 0o700 });
      const list = Object.entries(all).map(([name, text]): RunFile => { if (!FILE.test(name) || name === 'seal.json') throw new Error('bad file name'); writeFileSync(join(tmp, name), text, { mode: 0o400 }); return { name, size: Buffer.byteLength(text), sha256: sha(text) }; });
      const text = JSON.stringify({ n, kind: r.kind, at: r.at, ok: r.ok, title: r.title, before: l.last?.seal ?? '', files: list } satisfies Seal, null, 1);
      writeFileSync(join(tmp, 'seal.json'), text, { mode: 0o400 });
      renameSync(tmp, dir); chmodSync(dir, 0o500);
      put(join(home(id), 'lab.json'), { ...l, last: { n, seal: sha(text) } });
      return head(id, n);
    },
    // newest first; a run that lab.json knows of and that is not there is told, not left out
    runs: (id: string): RunHead[] => Array.from({ length: load(id).last?.n ?? 0 }, (_, i) => head(id, i + 1)).reverse(),
    run(id: string, n: number): Run {
      const x = head(id, n); let tries: Run['tries'] = [], meta: RunMeta | null = null; const texts: Record<string, string> = {};
      for (const f of x.files) { try { const b = read(id, n, f.name); if (f.name === 'meta.json') meta = JSON.parse(b.toString()); else if (f.name === 'results.json') tries = JSON.parse(b.toString()); else if (isText(b)) texts[f.name] = b.toString('utf8'); } catch { /* kept says so */ } }
      return { ...x, tries, meta, texts };
    },
    file(id: string, n: number, name: string): string { if (!Number.isInteger(n) || !FILE.test(name)) throw new Error('No such file'); try { return read(id, n, name).toString('utf8'); } catch { throw new Error('No such file'); } },
    // the digest of the newest run: the one number a client checks the whole chain against
    seal: (id: string): { n: number; seal: string } | null => load(id).last ?? null,
    report(id: string, text: string): { path: string; at: string } {
      const at = new Date().toISOString(), dir = join(home(id), 'reports'); mkdirSync(dir, { recursive: true, mode: 0o700 });
      const path = join(dir, `report-${at.replace(/[:.]/g, '-')}.md`); writeFileSync(path, text, { mode: 0o600 });
      return { path, at };
    },
  };
}
export type Store = ReturnType<typeof openStore>;
