// What the agent programs of one machine have, told by the programs' own list commands. It runs ON that machine (desk/toolkit.ts sends it there) and is one plain script without imports of the Bakery's.
// `claude mcp list` and `codex mcp list` print addresses, arguments and environments, and those hold keys. So nothing of what a program says leaves this script but a name, a version, on or off, and one
// word for how it is. An error is told as one word too, never in the program's own words.
const { spawn } = require('node:child_process'), { realpathSync } = require('node:fs'), { homedir } = require('node:os');
const LIMIT = 25000, MAX = 300;
const clean = (v, n = 80) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const real = (p) => { try { return realpathSync(p); } catch { return p; } };

// One program's answer. how: '' it answered, 'none' it is not on this machine, 'slow', 'failed'. feed: lines for its stdin, and `enough` says when it has said all that is wanted.
function run(cmd, args, cwd, feed, enough) {
  return new Promise((done) => {
    let out = '', over = false;
    const c = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'ignore'], detached: true, env: { ...process.env, NO_COLOR: '1', CI: '1' } });
    const end = (how) => { if (over) return; over = true; clearTimeout(t); try { process.kill(-c.pid, 'SIGTERM'); } catch { /* it is gone */ } done({ how, out }); };
    const t = setTimeout(() => end('slow'), LIMIT);
    c.on('error', (e) => end(e.code === 'ENOENT' ? 'none' : 'failed'));
    c.on('close', (code) => end(code === 0 ? '' : 'failed'));
    c.stdin.on('error', () => { /* it did not wait for all of it */ });
    c.stdout.on('data', (d) => { out += d; if (out.length > 8e6) end('failed'); else if (enough && enough(out)) end(''); });
    if (feed) c.stdin.write(feed); else c.stdin.end();
  });
}
const json = (s) => { try { return JSON.parse(s); } catch { return null; } };

// ---- pure: what each program said -> items { kind, name, by, state, version? }
const SAID = [[/Pending approval/i, 'waits'], [/Needs? authentication/i, 'sign in'], [/Failed to connect/i, 'failed'], [/Not checked/i, 'not checked'], [/Disabled/i, 'off'], [/Connected\s*$/i, 'ready']];
// A line is `name: address or command - how it is`. The name is what stands before the first ": "; of the rest only which known words it ends in is looked at.
function claudeMcp(out) {
  const items = [];
  for (const line of String(out).split('\n')) {
    const a = line.indexOf(': '), b = line.search(/ - [^\w\s"'/]{1,3} ?[A-Z]/u); if (a < 1 || b < a) continue;
    items.push({ kind: 'connector', name: clean(line.slice(0, a)), by: 'claude', state: (SAID.find(([re]) => re.test(line.slice(b))) ?? [0, 'unknown'])[1] });
  }
  return items;
}
// built: it comes with the program itself (@builtin).
// A plugin put into one project is listed in every folder: only the one of this folder counts.
function claudePlugins(out, cwd) {
  const l = json(out); if (!Array.isArray(l)) return null;
  return l.filter((p) => p && typeof p.id === 'string' && (!p.projectPath || real(p.projectPath) === cwd)).map((p) => ({ kind: 'plugin', name: clean(p.displayName || p.id.split('@')[0]), by: 'claude', state: p.enabled ? 'on' : 'off', ...(p.id.endsWith('@builtin') ? { built: true } : { version: clean(p.version, 20) }) }));
}
function codexMcp(out) {
  const l = json(out); if (!Array.isArray(l)) return null;
  return l.filter((s) => s && typeof s.name === 'string').map((s) => ({ kind: 'connector', name: clean(s.name), by: 'codex', state: !s.enabled ? 'off' : s.auth_status === 'not_logged_in' ? 'sign in' : 'on' }));
}
function codexPlugins(out) {
  const r = String(out).split('\n').map(json).find((m) => m?.id === 2)?.result; if (!Array.isArray(r?.marketplaces)) return null;
  return r.marketplaces.flatMap((m) => m.plugins ?? []).filter((p) => p?.installed).map((p) => ({ kind: 'plugin', name: clean(p.interface?.displayName || p.name), by: 'codex', state: p.enabled ? 'on' : 'off', version: clean(p.localVersion ?? p.version, 20) }));
}
function ompPlugins(out) {
  const l = json(out); if (!l || typeof l !== 'object') return null;
  return [...(l.npm ?? []), ...(l.marketplace ?? [])].filter((p) => typeof (p?.name ?? p?.id) === 'string').map((p) => ({ kind: 'plugin', name: clean(p.name ?? p.id), by: 'omp', state: p.enabled === false ? 'off' : 'on', version: clean(p.version, 20) }));
}

async function look(cwd) {
  const at = real(cwd || homedir()), hello = [{ id: 1, method: 'initialize', params: { clientInfo: { name: 'bakery', version: '1' } } }, { method: 'initialized' }, { id: 2, method: 'plugin/installed', params: { cwds: [at] } }].map((m) => JSON.stringify(m) + '\n').join('');
  const asks = [
    ['claude', 'connector', ['mcp', 'list'], claudeMcp], ['claude', 'plugin', ['plugin', 'list', '--json'], claudePlugins], ['codex', 'connector', ['mcp', 'list', '--json'], codexMcp],
    ['codex', 'plugin', ['app-server', '--listen', 'stdio://'], codexPlugins, hello, (o) => /^\{"id":2[,}]/m.test(o) && o.endsWith('\n')], ['omp', 'plugin', ['plugin', 'list', '--json'], ompPlugins],
  ];
  const items = [], gaps = [], programs = new Set();
  await Promise.all(asks.map(async ([by, kind, args, read, feed, enough]) => {
    const r = await run(by, args, at, feed, enough); if (r.how === 'none') return;
    programs.add(by);
    const l = r.how ? null : read(r.out, at);
    if (l) items.push(...l.slice(0, MAX)); else gaps.push({ by, kind, why: r.how || 'failed' });
  }));
  if (programs.has('omp')) gaps.push({ by: 'omp', kind: 'connector', why: 'no list' });   // it has no command that names them
  return { home: homedir(), items, gaps };
}
module.exports = { claudeMcp, claudePlugins, codexMcp, codexPlugins, ompPlugins, look };
