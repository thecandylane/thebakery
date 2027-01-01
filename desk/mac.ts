// This Mac and the Bakery on it: the numbers of GET /live/mac, and the few things POST /live/mac {do} may do. A fixed list: a page names an act, never a command.
import { execFile, spawn } from 'node:child_process';
import { statfs } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { cpus, freemem, loadavg, totalmem, uptime } from 'node:os';
import { join } from 'node:path';
import { awakeNow, setAwake } from './awake.ts';
import { fansNow, setFan, unlock } from './fans.ts';
import { control, CUR, made, PREV, source } from './control.ts';
import { engineRestart, MAC, SERVICE } from './engine/server/paths.ts';

// On a server the code belongs to root, so the desk cannot change it: what the owner types there instead (desk/linux/bakery.sh)
const BY_HAND = { update: 'On the server, run: sudo bakery update', back: 'On the server, run: sudo bakery back' };

const out = (cmd: string, args: string[], ms = 5000): Promise<string> => new Promise((done) => execFile(cmd, args, { timeout: ms, maxBuffer: 4e6 }, (e, o) => done(e ? '' : String(o))));
// One value kept for ms, so several pages that ask cost one look.
const kept = new Map<string, { at: number; v: Promise<any> }>();
const keep = <T>(k: string, ms: number, make: () => Promise<T>): Promise<T> => { const h = kept.get(k); if (h && Date.now() - h.at < ms) return h.v; const v = make(); kept.set(k, { at: Date.now(), v }); return v; };

// ---- the numbers, each parsed apart so it can be checked
export function memOf(vm: string): number {   // what Activity Monitor calls used: the apps' own, wired and compressed
  const page = Number(/page size of (\d+)/.exec(vm)?.[1] ?? 16384), n = (name: string) => Number(new RegExp(`${name}:\\s+(\\d+)`).exec(vm)?.[1] ?? 0);
  return Math.max(0, n('Anonymous pages') - n('Pages purgeable') + n('Pages wired down') + n('Pages occupied by compressor')) * page;
}
export function batteryOf(s: string): { pct: number; plugged: boolean; left: string } | null {
  const m = /(\d+)%;\s*([^;]+);\s*(\d+:\d+)?/.exec(s);
  return m ? { pct: Number(m[1]), plugged: /AC Power/.test(s), left: m[3] && m[3] !== '0:00' ? m[3] : '' } : null;
}
export const powerOf = (batt: string, g: string) => ({ battery: /'Battery Power'/.test(batt), low: /^\s*lowpowermode\s+1\b/m.test(g) });   // on battery; the Mac's own low power mode
export const power = async () => { const [b, g] = await Promise.all([keep('plug', 1500, () => out('pmset', ['-g', 'batt'])), keep('pmset', 1500, () => out('pmset', ['-g']))]); return powerOf(b, g); };
export interface Proc { pid: number; name: string; cpu: number; mem: number }
export const procsOf = (ps: string): Proc[] => ps.split('\n').map((l) => /^\s*(\d+)\s+([\d.]+)\s+(\d+)\s+(.+)$/.exec(l)).filter((m) => m !== null).map((m) => ({ pid: Number(m[1]), cpu: Number(m[2]), mem: Number(m[3]) * 1024, name: m[4]!.trim() }));

const ticks = () => cpus().reduce((n, c) => { const t = c.times, all = t.user + t.nice + t.sys + t.idle + t.irq; return { all: n.all + all, idle: n.idle + t.idle }; }, { all: 0, idle: 0 });
let last = ticks(), seen = 0, cpu = 0;
// Since the last look. A look older than 10 s would be an average of hours, so a short one is taken in its place. Ticks are ms of every core together.
export async function busy(): Promise<number> {
  if (Date.now() - seen > 10000) { last = ticks(); await new Promise((r) => setTimeout(r, 300)); }
  const now = ticks(), all = now.all - last.all;
  if (all > 200 * cpus().length) { cpu = Math.round((1 - (now.idle - last.idle) / all) * 100); last = now; seen = Date.now(); }
  return cpu;
}
// Free as macOS says it, with what it clears by itself when asked; statfs counts that as used.
const FREE = 'ObjC.import("Foundation"); var v = Ref(); $.NSURL.fileURLWithPath("/").getResourceValueForKeyError(v, $.NSURLVolumeAvailableCapacityForImportantUsageKey, null); String(ObjC.unwrap(v[0]))';
async function space() {
  const [fs, said] = await Promise.all([statfs('/System/Volumes/Data').catch(() => statfs('/')), out('osascript', ['-l', 'JavaScript', '-e', FREE])]);
  return { free: Number(said) || fs.bavail * fs.bsize, total: fs.blocks * fs.bsize };
}
const procs = () => keep('ps', 2500, async () => procsOf(await out('ps', ['-xrco', 'pid=,pcpu=,rss=,comm='])));   // the owner's own, busiest first

const APP = !!process.env.BAKERY_APP;   // the installed app (desk/mac): its code changes only with the app
let used = 0;   // the last good look: on a very busy Mac vm_stat does not answer in time
export async function mac(agents: () => Promise<number>) {
  const [vm, press, batt, disk, heat, top, awake, fans, working, desk, cpu] = await Promise.all([
    keep('vm', 2500, () => out('vm_stat', [])), keep('press', 2500, () => out('sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'])), keep('batt', 20000, () => out('pmset', ['-g', 'batt'])),
    keep('disk', 20000, space),
    keep('heat', 30000, () => out('osascript', ['-l', 'JavaScript', '-e', 'ObjC.import("Foundation"); $.NSProcessInfo.processInfo.thermalState'])), procs(), awakeNow(), fansNow(), Promise.race([agents().catch(() => 0), new Promise<number>((r) => setTimeout(r, 1500, 0).unref())]), keep('desk', 5000, bakery), busy(),   // an engine that is down must not hold up the numbers: control.ts judges a new server by them
  ]);
  return {
    pid: process.pid, up: Math.round(uptime()), cpu, load: Math.round(loadavg()[0]! * 10) / 10, cores: cpus().length, mem: { used: used = (MAC ? memOf(vm) : totalmem() - freemem()) || used, total: totalmem(), level: Number(press) || 1 },
    disk, battery: batteryOf(batt), heat: Number(heat) || 0, awake, fans, top: top.slice(0, 5), working, desk, control: control(),
  };
}
// What runs, and what is newer in the checkout.
async function bakery() {
  if (APP) { const m = made(join(import.meta.dirname, '..')); return { deployed: true, app: true, at: m?.at ?? '', subject: m?.subject ?? '', behind: 0, dirty: 0, back: '' }; }   // no checkout; and on a Mac without git, to ask for it opens a window of Apple's
  // status never goes into a submodule: a fenced chat in this checkout can put one of its own there, whose config git would obey
  const root = join(import.meta.dirname, '..'), m = made(root), from = source(), git = async (...a: string[]) => (await out('git', ['-C', from, ...a])).trim();
  const [subject, behind, dirty] = await Promise.all([m ? m.subject : git('log', '-1', '--format=%s'), m ? git('rev-list', '--count', `${m.commit}..HEAD`) : '0', git('status', '--porcelain', '--ignore-submodules=all')]);
  return { deployed: !!m, at: m?.at ?? '', subject, behind: Number(behind) || 0, dirty: dirty ? dirty.split('\n').length : 0, back: existsSync(PREV) && existsSync(CUR) ? made(PREV)?.subject ?? 'the one before' : '' };
}

export async function macDo(b: any): Promise<string> {
  const act = String(b?.do ?? '');
  if (act === 'awake') return setAwake(b);
  if (act === 'fan') return setFan(b);
  if (act === 'unlock') return unlock();
  if (act === 'screen') { await out('pmset', ['displaysleepnow']); return 'Screen off'; }
  if (act === 'sleep') { setTimeout(() => { void out('pmset', ['sleepnow']); }, 800); return 'Sleep'; }
  if (act === 'monitor') { await out('open', ['-a', 'Activity Monitor']); return 'Open'; }
  if (act === 'quit') {   // asked to end, never forced; the name must still be that process's, and never the desk or its engine
    const p = (await keep('ps', 0, async () => procsOf(await out('ps', ['-xrco', 'pid=,pcpu=,rss=,comm='])))).find((x) => x.pid === b.pid && x.name === b.name);
    if (!p) throw new Error('Gone');
    if (p.pid === process.pid || p.pid === process.ppid || /^(Paseo|Bakery OS|The Bakery|loginwindow|WindowServer|Finder|launchd)/.test(p.name)) throw new Error('Not that one');
    process.kill(p.pid, 'SIGTERM'); kept.delete('ps'); return `${p.name} quit`;
  }
  if (act === 'engine') { void out(...engineRestart(), 90000); return 'Restarting'; }
  if (SERVICE && act === 'restart') { setTimeout(() => process.exit(0), 300); return 'Restarting'; }   // systemd starts it again
  if (SERVICE && (act === 'deploy' || act === 'rollback')) throw new Error(act === 'deploy' ? BY_HAND.update : BY_HAND.back);
  if (APP && (act === 'deploy' || act === 'rollback')) throw new Error('unknown');
  if (act === 'restart' || act === 'deploy' || act === 'rollback') {
    const c = control(); if (c && !c.done) throw new Error(`${c.verb} runs already`);
    spawn(process.env.BAKERY_NODE || 'node', [join(import.meta.dirname, 'control.ts'), act], { detached: true, stdio: 'ignore', env: { ...process.env, OLD: String(process.pid), NODE_NO_WARNINGS: '1' } }).unref();
    kept.delete('desk'); return act === 'deploy' ? 'Deploying' : 'Restarting';
  }
  throw new Error('unknown');
}
