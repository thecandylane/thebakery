// The fans and temperatures of this Mac (smc.c). Anyone may read them; to set a fan takes root, so the owner lets one small program in, once, with their own password:
// a copy of smc owned by root, and a sudo rule for `run` of that copy alone. It holds a speed only while this server talks to it: when the server ends, the fans are macOS's again.
import { execFile, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { appendFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { cpus, userInfo } from 'node:os';
import { join } from 'node:path';
import { DATA } from './host-link.ts';
import { holderOf, lidOf, type Holder } from './fan-hold.ts';

export interface Rule { mode: 'auto' | 'rpm' | 'sensor' | 'max'; rpm?: number; sensor?: string; from?: number; to?: number }   // sensor: the least speed at `from` degrees, the most at `to`
export interface Fan { rpm: number; min: number; max: number; target: number; mode: number }
const SRC = join(import.meta.dirname, 'smc.c'), BIN = join(DATA, 'bin/smc'), ROOT = '/Library/PrivilegedHelperTools/bakery-fan', SUDO = '/etc/sudoers.d/bakery-fan', FILE = join(DATA, 'fans.json');
const run = (cmd: string, args: string[], ms: number): Promise<string> => new Promise((done, fail) => execFile(cmd, args, { timeout: ms, maxBuffer: 4e6 }, (e, out, err) => (e ? fail(new Error(String(err).trim().split('\n').pop() || e.message)) : done(String(out)))));
const sha = (f: string): string => { try { return createHash('sha256').update(readFileSync(f)).digest('hex'); } catch { return ''; } };

let built: Promise<boolean> | null = null;
const build = (): Promise<boolean> => (built ??= (async () => {   // again only when its source changed
  const of = sha(SRC), next = join(DATA, 'bin/new');
  if (existsSync(BIN) && await readFile(`${BIN}.of`, 'utf8').catch(() => '') === of) return true;
  await mkdir(next, { recursive: true, mode: 0o700 });
  await run('cc', ['-O2', '-framework', 'IOKit', '-framework', 'CoreFoundation', SRC, '-o', join(next, 'smc')], 60000);
  await rename(join(next, 'smc'), BIN); await writeFile(`${BIN}.of`, of);
  return true;
})().catch(() => false));

// ---- the numbers, by the names one knows them by. The chip has some 40 spots beside its cores, up to 20 degrees hotter: which keys are the cores differs by chip
// (the lists of exelban/stats, as fastfetch's smc_temps.c has them). CPU and GPU are the average of those, the numbers Macs Fan Control shows as average; a chip not listed shows its hottest spot.
const CORES: Record<string, [cpu: string, gpu: string]> = {
  M1: ['Tp09 Tp0T Tp01 Tp05 Tp0D Tp0H Tp0L Tp0P Tp0X Tp0b', 'Tg05 Tg0D Tg0L Tg0T'],
  M2: ['Tp1h Tp1t Tp1p Tp1l Tp01 Tp05 Tp09 Tp0D Tp0X Tp0b Tp0f Tp0j', 'Tg0f Tg0j'],
  M3: ['Te05 Te0L Te0P Te0S Tf04 Tf09 Tf0A Tf0B Tf0D Tf0E Tf44 Tf49 Tf4A Tf4B Tf4D Tf4E', 'Tf14 Tf18 Tf19 Tf1A Tf24 Tf28 Tf29 Tf2A'],
  M4: ['Te05 Te0S Te09 Te0H Tp01 Tp05 Tp09 Tp0D Tp0V Tp0Y Tp0b Tp0e', 'Tg0G Tg0H Tg1U Tg1k Tg0K Tg0L Tg0d Tg0e Tg0j Tg0k'],
  M5: ['Tp00 Tp04 Tp08 Tp0C Tp0G Tp0K Tp0O Tp0R Tp0U Tp0X Tp0a Tp0d Tp0g Tp0j Tp0m Tp0p Tp0u Tp0y', 'Tg0U Tg0X Tg0d Tg0g Tg0j Tg1Y Tg1c Tg1g'],
};
const PARTS: [string, RegExp][] = [['CPU', /^T[pe]0/], ['GPU', /^Tg0/], ['Memory', /^Tm0[2689p]/], ['SSD', /^TH\d/], ['Battery', /^TB\dT/], ['Palm rest', /^Ts\dP/], ['Air left', /^TaLP/], ['Air right', /^TaRF/], ['Wi-Fi', /^TW0P/]];
export const tempsOf = (all: Record<string, number>, chip = cpus()[0]?.model ?? ''): [string, number][] => {
  const own = CORES[/Apple (M\d+)/.exec(chip)?.[1] ?? ''];
  return PARTS.flatMap(([name, re], i): [string, number][] => {
    const cores = own && i < 2 ? own[i]!.split(' ').flatMap((k) => (k in all ? [all[k]!] : [])) : [];
    if (cores.length) return [[name, Math.round(cores.reduce((a, b) => a + b, 0) / cores.length)]];
    const l = Object.entries(all).filter(([k]) => re.test(k)).map(([, v]) => v); return l.length ? [[name, Math.round(Math.max(...l))]] : [];
  });
};
// A chip's heat jumps by ten degrees within a second; a fan that follows it starts and stops. It follows the last ten seconds or so, in steps one does not hear.
export const ease = (was: number | undefined, t: number): number => (was === undefined ? t : was + (t - was) * 0.12);
export const stepOf = (was: number, v: number, f: Fan): number => (was && v !== f.min && v !== f.max && Math.abs(v - was) < 150 ? was : v);
export const speedOf = (r: Rule, f: Fan, temps: [string, number][]): number => {   // 0: macOS's own
  if (r.mode === 'max') return f.max;
  if (r.mode === 'rpm') return Math.max(f.min, Math.min(f.max, r.rpm ?? f.min));
  if (r.mode !== 'sensor') return 0;
  const t = temps.find(([n]) => n === r.sensor)?.[1];
  if (t === undefined) return f.max;   // a sensor that went away must not leave a fan slow
  return Math.round(f.min + Math.max(0, Math.min(1, (t - r.from!) / (r.to! - r.from!))) * (f.max - f.min));
};
export function ruleOf(b: any, f: Fan, temps: [string, number][]): Rule {
  if (b?.mode === 'auto' || b?.mode === 'max') return { mode: b.mode };
  const n = (v: unknown, lo: number, hi: number, what: string) => { if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw new Error(`${what} ${lo} to ${hi}`); return Math.round(v); };
  if (b?.mode === 'rpm') return { mode: 'rpm', rpm: n(b.rpm, f.min, f.max, 'RPM') };
  if (b?.mode !== 'sensor' || !temps.some(([x]) => x === b.sensor)) throw new Error('No such sensor');
  const from = n(b.from, 20, 94, 'From'); return { mode: 'sensor', sensor: b.sensor, from, to: n(b.to, from + 1, 95, 'To') };
}

let last: { at: number; v: Promise<{ fans: Fan[]; temps: [string, number][] } | null> } | null = null;
const fake = (): { fans: Fan[]; temps: [string, number][] } => ({ fans: [{ rpm: 2000, min: 1200, max: 5000, target: 2000, mode: 0 }, { rpm: 2100, min: 1200, max: 5000, target: 2100, mode: 0 }], temps: [['CPU', 50]] });
const look = () => { if (process.env.DESK_TEST) return Promise.resolve(fake()); if (last && Date.now() - last.at < 2000) return last.v; const v = build().then(async (ok) => { if (!ok) return null; const r = JSON.parse(await run(BIN, ['read'], 5000)); return { fans: r.fans as Fan[], temps: tempsOf(r.temps) }; }).catch(() => null); last = { at: Date.now(), v }; return v; };
let rules: Rule[] = (() => { try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { return []; } })();
let ok: boolean | null = null;
const allowed = async (): Promise<boolean> => (process.env.DESK_TEST && process.env.FAN_HELPER ? true : (ok ??= await build() && existsSync(SUDO) && !!sha(BIN) && sha(ROOT) === sha(BIN)));   // a newer smc.c asks again
const held = () => rules.some((r) => r && r.mode !== 'auto');
const batteryNow = async (): Promise<boolean> => {
  if (process.env.DESK_TEST) return process.env.FAN_BATT !== '0';
  const s = await run('pmset', ['-g', 'batt'], 3000).catch(() => '');
  return /'Battery Power'/.test(s);
};
const lidNow = async () => {
  if (process.env.DESK_TEST) return (process.env.FAN_LID as 'open' | 'shut' | 'unknown') || 'open';
  return lidOf(await run('ioreg', ['-r', '-k', 'AppleClamshellState', '-d', '4'], 3000).catch(() => ''));
};
const otherPid = async (): Promise<number> => {
  if (process.env.DESK_TEST) return process.env.FAN_OTHER === '1' ? 1 : 0;
  return Number((await run('pgrep', ['-x', 'Macs Fan Control'], 3000).catch(() => '')).split('\n')[0]) || 0;
};
let tick = 0, seenLid: Awaited<ReturnType<typeof lidNow>> = 'open', seenBatt = false, seenOther = 0;
async function sample(): Promise<void> {
  seenLid = await lidNow();
  if (tick++ % 3 === 0) { seenBatt = await batteryNow(); seenOther = await otherPid(); }
}
export async function holderNow(): Promise<Holder> {
  if (process.env.DESK_TEST) {
    const [lid, battery, other] = await Promise.all([lidNow(), batteryNow(), otherPid()]);
    return holderOf({ lid, battery, other: other > 0, held: held() });
  }
  await sample();
  return holderOf({ lid: seenLid, battery: seenBatt, other: seenOther > 0, held: held() });
}

export async function fansNow() {
  const hold = await holderNow();
  const [now, may] = await Promise.all([look(), allowed()]);
  const other = process.env.DESK_TEST ? await otherPid() : seenOther;
  return now && { temps: now.temps, may, other, hold, list: now.fans.map((f, i) => ({ ...f, name: now.fans.length === 2 ? ['Left', 'Right'][i]! : `Fan ${i + 1}`, rule: may ? rules[i] ?? { mode: 'auto' } : { mode: 'auto' } })) };   // other: Macs Fan Control's pid, or 0
}

// ---- setting them
let hand: ChildProcess | null = null, told: number[] = [], lost = '';
const calm = new Map<string, number>(), LOG = join(DATA, 'fans.log');
const note = (what: string) => { if (what === lost) return; lost = what; void stat(LOG).then((f) => f.size > 1e5, () => false).then((big) => (big ? writeFile : appendFile)(LOG, `${new Date().toISOString()} ${what}\n`, { mode: 0o600 })).catch(() => { /* no log */ }); };   // who had the fans, and when that changed
const say = (line: string) => {
  if (process.env.DESK_TEST && !process.env.FAN_HELPER) return;
  if (!hand) {
    const p = process.env.FAN_HELPER ? spawn(process.execPath, [process.env.FAN_HELPER], { stdio: ['pipe', 'pipe', 'ignore'] }) : spawn('sudo', ['-n', ROOT, 'run'], { stdio: ['pipe', 'pipe', 'ignore'] });
    hand = p; const gone = () => { if (hand === p) { hand = null; ok = null; note('the helper ended by itself'); } }; p.on('error', gone); p.on('exit', gone); p.stdin!.on('error', gone);
    p.stdout!.on('data', () => { lost = ''; note('something else had taken a fan back'); });
  }
  hand.stdin!.write(line + '\n');
};
const letGo = () => {
  if (!hand) return;
  rules.forEach((_r, i) => say(`${i} auto`));
  hand?.stdin!.end();
  hand = null; told = [];
};
const free = async (which: number[]) => {   // "auto" also frees a fan another program left at a speed (smc.c)
  if (await holderNow() === 'other' || !await allowed()) return;
  for (const i of which) say(`${i} auto`);
  if (!held()) { hand?.stdin!.end(); hand = null; told = []; }
};
const drive = async () => {
  if (!await allowed()) return;
  const who = await holderNow();
  if (who !== 'bakery') { if (held()) { note(`let go: ${who}, lid ${seenLid}, ${seenBatt ? 'battery' : 'power'}`); letGo(); } return; }
  if (!held()) return;
  const now = await look(); if (!now) return;
  for (const [n, t] of now.temps) calm.set(n, ease(calm.get(n), t));
  const temps = now.temps.map(([n]): [string, number] => [n, calm.get(n)!]);
  note(`holds ${rules.map((r) => r.mode).join(' ')}`);
  now.fans.forEach((f, i) => { const r = rules[i], v = r ? speedOf(r, f, temps) : 0; if (v) say(`${i} ${told[i] = r!.mode === 'sensor' ? stepOf(told[i] ?? 0, Math.round(v), f) : Math.round(v)}`); else if (r?.mode === 'auto') say(`${i} auto`); });
};
export const pulse = drive;   // one look: hold, or let go. The check calls this; the desk calls it on its own.
let on = false;   // one look at a time: a busy Mac may take longer than a second over it
if (!process.env.DESK_TEST) setInterval(() => { if (on) return; on = true; void drive().catch((e) => note(`failed: ${e.message}`)).finally(() => { on = false; }); }, 1000).unref();
export async function setFan(b: any): Promise<string> {
  const now = await look(); if (!now) throw new Error('No fans');
  if (!await allowed()) throw new Error('Unlock first');
  const which = b?.fan === 'all' ? now.fans.map((_f, i) => i) : [Number(b?.fan)];
  if (which.some((i) => !now.fans[i])) throw new Error('No such fan');
  for (const i of which) { rules[i] = ruleOf(b, now.fans[i]!, now.temps); }
  rules = Array.from({ length: now.fans.length }, (_, i) => rules[i] ?? { mode: 'auto' });
  await writeFile(FILE + '.new', JSON.stringify(rules), { mode: 0o600 }); await rename(FILE + '.new', FILE);
  const autos = which.filter((i) => rules[i]?.mode === 'auto');
  if (autos.length) await free(autos);
  if (held()) await drive();
  last = null;
  return 'Set';
}
// macOS asks for the password itself; nothing of it is seen here. The rule is checked before it is put in place, since a broken one would stop sudo.
export async function unlock(): Promise<string> {
  const user = userInfo().username;
  if (!await build() || !/^[\w.-]+$/.test(user)) throw new Error('Not on this Mac');
  const script = `set -e; install -d -o root -g wheel -m 1755 /Library/PrivilegedHelperTools; install -o root -g wheel -m 0755 "$1" ${ROOT}; T=$(mktemp); printf '%s ALL=(root) NOPASSWD: ${ROOT} run\\n' "$2" > "$T"; visudo -cqf "$T"; install -o root -g wheel -m 0440 "$T" ${SUDO}; rm -f "$T"`;
  await run('osascript', ['-e', 'on run a', '-e', 'do shell script "/bin/sh -c " & quoted form of item 1 of a & " x " & quoted form of item 2 of a & " " & quoted form of item 3 of a with prompt "Bakery fan control" with administrator privileges', '-e', 'end run', script, BIN, user], 180000).catch((e) => { throw new Error(/-128|cancel/i.test(e.message) ? 'Cancelled' : e.message.slice(0, 120)); });
  ok = null; return await allowed() ? 'Unlocked' : 'Not unlocked';
}
