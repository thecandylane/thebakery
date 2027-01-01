// What strays.ts would stop on this machine, with its reason and its clock: node desk/engine/strays.look.ts   Not inside a fence: ps does not run there.
// With the word folders: the temp folders and work trees that belong to nobody any more (leftovers.ts), largest first, and what chats made outside a folder, from the last daily list (made.ts). That takes some minutes.
// It only looks: nothing stops, nothing is removed, no clock is written. Before the plugin has kept clocks each one begins now, so the times are the earliest it could be.
// It asks the engine of PASEO_HOME on PASEO_WS (6767), as the desk does.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ask } from '../paseo-link.ts';
import { paseoHome } from './server/fence.ts';
import { lastLeft, leftovers } from './server/leftovers.ts';
import { judge } from './server/strays.ts';

const home = paseoHome(), engine = () => { try { return Number(JSON.parse(readFileSync(join(home, 'paseo.pid'), 'utf8')).pid) || 0; } catch { return 0; } };
const paseo: any = { agents: { list: (o: object) => ask({ type: 'fetch_agents_request', ...o }, 20000) }, projects: { list: () => ask({ type: 'project.list.request' }, 20000) }, workspaces: { list: (o: object) => ask({ type: 'fetch_workspaces_request', ...o }, 20000) } };
const span = (ms: number) => { const m = Math.max(0, Math.round(ms / 60_000)); return m < 120 ? m + ' min' : Math.round(m / 6) / 10 + ' h'; };
try {
  if (process.argv[2] === 'folders') {
    const l = await leftovers(home, paseo); for (const x of l.list) console.log([`${x.mb} MB`, x.path, x.kind === 'tree' ? `a work tree, ${x.open === -1 ? 'git cannot say what is in it' : x.open + ' files not committed'}` : x.why === 'gone' ? `its space is gone: ${x.of}` : x.why ? `all chats archived for seven days: ${x.of}` : 'nobody knows its space'].join(' · '));
    console.log(`${l.list.length} folders with ${l.mb} MB. Nothing was removed.`);
    const last = lastLeft(home); for (const x of last?.made ?? []) console.log([`${x.mb} MB`, x.kind, x.name, x.project ?? 'project not known', `since ${new Date(x.since).toISOString().slice(0, 10)}`, x.goes ? `goes ${new Date(x.goes).toISOString().slice(0, 10)}` : 'no mark, stays'].join(' · '));
    if (last?.made) console.log(`${last.made.length} made outside a folder, as of ${new Date(last.at).toISOString().slice(0, 16)}.`); process.exit();
  }
  const seen = await judge({ home, engine, paseo, me: 0 });   // me: 0, or the chat that runs this would not see its own
  if (!seen) throw new Error('No answer: ps, lsof or the engine could not be seen, so nothing would stop');
  const now = seen.clocks.at, l = seen.strays.sort((a, b) => a.when - b.when || b.mb - a.mb);
  for (const s of l) console.log([s.stays ? `STAYS: ${s.stays}` : s.when === Infinity ? `STAYS: ${s.why}` : s.when <= now ? 'GOES NOW' : `goes in ${span(s.when - now)}`, s.name + s.ports.map((p) => ' :' + p).join(''), `pid ${s.root.pid}, ${s.group.length} process${s.group.length === 1 ? '' : 'es'}, ${s.mb} MB, since ${s.root.born}`,
    ...(s.stays || s.when === Infinity ? [] : [`${s.why}; last used ${span(now - s.used)} ago`]), s.cwd, `chat ${s.id}${s.chat ? ` “${s.chat.title ?? ''}”` : ', not known here'}`].join(' · '));
  const go = l.filter((s) => s.when !== Infinity); console.log(`${l.length} without a parent; ${go.length} would go, with ${go.reduce((n, s) => n + s.mb, 0)} MB. Nothing was stopped.`);
} catch (e) { console.error((e as Error).message); process.exitCode = 1; }
process.exit();
