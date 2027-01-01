// Keeping this Mac awake, with Amphetamine when it is installed (its own script commands: sdef /Applications/Amphetamine.app), else with macOS's caffeinate, which knows no lid.
import { execFile, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DATA } from './host-link.ts';
import { lidOf } from './fan-hold.ts';
import { hhmm } from '../client/units.ts';

// DESK_TEST: a test must never end the owner's own session. AWAKE_OSA is the stand-in that writes down what it was asked.
const APP = process.env.DESK_TEST ? !!process.env.AWAKE_OSA : ['/Applications/Amphetamine.app', '/Applications/Setapp/Amphetamine.app'].some((f) => existsSync(f));
const osa = (...lines: string[]): Promise<string> => new Promise((done, fail) => execFile(process.env.AWAKE_OSA ? process.execPath : 'osascript', [...(process.env.AWAKE_OSA ? [process.env.AWAKE_OSA] : []), ...lines.flatMap((l) => ['-e', l])], { timeout: 60000 }, (e, out, err) => (e ? fail(new Error(/-1743/.test(String(err)) ? 'Allow it: Privacy, Automation' : /-1712|timed out/i.test(String(err)) || e.killed ? 'Amphetamine did not answer' : String(err).trim().slice(0, 120))) : done(String(out).trim()))));
export interface Awake { on: boolean; left: number; by: '' | 'agents' | 'trigger' | 'app'; sets: Record<string, boolean> | null; mine?: boolean; since?: string; error?: string }   // left: seconds, 0 without an end. sets: Amphetamine's own switches. since: HH:MM, only when Bakery knows it
const OWN = join(DATA, 'awake.json');
type Kept = { at: number; minutes: number; agents: boolean };
const kept = (): Kept | null => { try { const v = JSON.parse(readFileSync(OWN, 'utf8')); return v && typeof v.at === 'number' ? v : null; } catch { return null; } };
const keepOwn = async (v: Kept | null) => { if (!v) { try { await writeFile(OWN, ''); } catch { /* none */ } return; } await writeFile(OWN + '.new', JSON.stringify(v), { mode: 0o600 }); await rename(OWN + '.new', OWN); };
const fits = (a: Awake, o: Kept | null) => !!o && a.on && (o.agents || o.minutes === 0 ? a.left === 0 && a.by !== 'trigger' && a.by !== 'app' : a.left > 0 && a.left <= o.minutes * 60 + 45);
let seen: Awake | null = null, quiet = false;
const NAMES = ['display', 'saver', 'lid', 'triggers', 'drive'] as const;
const SET: Record<string, [string, string]> = {   // on, off
  display: ['allow display sleep', 'prevent display sleep'], saver: ['allow screen saver', 'prevent screen saver'], lid: ['enable closed display mode', 'disable closed display mode'],
  triggers: ['enable Triggers', 'disable Triggers'], drive: ['enable Drive Alive', 'disable Drive Alive'],
};
let agents = false, idle = 0;   // on until the agents are done
export function awakeOf(s: string): Awake {   // "true, 0, false, ...": active, time left, then the switches in NAMES' order
  const v = s.split(',').map((x) => x.trim()), left = Number(v[1]);
  return { on: v[0] === 'true', left: left > 0 ? left : 0, by: v[0] !== 'true' ? '' : left === -1 ? 'trigger' : left === -2 ? 'app' : '', sets: Object.fromEntries(NAMES.map((n, i) => [n, v[i + 2] === 'true'])) };
}

let own: ChildProcess | null = null, until = 0, last: { at: number; v: Promise<Awake> } | null = null;
const lidQuiet = async (): Promise<boolean> => {
  const lid = process.env.DESK_TEST ? (process.env.AWAKE_LID || 'open') : lidOf(await new Promise<string>((done) => execFile('ioreg', ['-r', '-k', 'AppleClamshellState', '-d', '4'], { timeout: 3000 }, (_e, out) => done(String(out || '')))));
  const batt = process.env.DESK_TEST ? process.env.AWAKE_BATT !== '0' : /'Battery Power'/.test(await new Promise<string>((done) => execFile('pmset', ['-g', 'batt'], { timeout: 3000 }, (_e, out) => done(String(out || '')))));
  const shut = lid === 'shut' || (lid !== 'open' && batt);
  return shut && batt && seen?.sets?.lid === false;   // Lid off: sleep allowed. Ask Amphetamine nothing.
};
export function awakeNow(): Promise<Awake> {
  if (!APP) return Promise.resolve({ on: !!own, left: own && until ? Math.max(0, Math.round((until - Date.now()) / 1000)) : 0, by: own && agents ? 'agents' : '', sets: null });
  if (last && Date.now() - last.at < 2500 && !quiet) return last.v;
  const v = lidQuiet().then(async (hush) => {
    quiet = hush;
    if (hush) return seen ?? { on: false, left: 0, by: '', sets: null };
    const s = await osa('if application "Amphetamine" is not running then return "false, -3, false, false, false, false, false"', 'tell application "Amphetamine" to return {session is active, session time remaining, display sleep allowed, screen saver allowed, closed display mode enabled, Triggers are enabled, Drive Alive is enabled}');
    const a = awakeOf(s), o = kept();
    if (!a.on) { agents = false; if (o) await keepOwn(null); }
    const mine = fits(a, o);
    const out: Awake = { ...a, mine, ...(mine && o && a.left === 0 && !a.by ? { since: hhmm(o.at) } : {}), ...(a.on && agents && mine ? { by: 'agents' as const } : {}) };
    seen = out; return out;
  }).catch((e): Awake => ({ on: false, left: 0, by: '', sets: null, error: e.message }));
  last = { at: Date.now(), v }; return v;
}
export async function setAwake(b: any): Promise<string> {
  last = null;
  if (typeof b?.set === 'string') {
    if (!APP || !Object.hasOwn(SET, b.set)) throw new Error('Needs Amphetamine');
    if (await lidQuiet()) return 'Lid shut';
    await osa(`tell application "Amphetamine" to ${SET[b.set]![b.on === true ? 0 : 1]}`); last = null; seen = null; return 'Set';
  }
  const minutes = b?.minutes ?? 0;
  if (b?.on === true && (!Number.isInteger(minutes) || minutes < 0 || minutes > 10080)) throw new Error('1 to 10080 minutes');
  if (APP) {
    if (await lidQuiet()) return 'Lid shut';
    const now = await awakeNow();
    if (b?.on === true && b.until === 'agents' && now.on) { last = null; return 'Awake'; }   // already on, whoever started it
    if (now.on && !now.mine && b?.sure !== true) throw new Error('Ask first');
    agents = b?.on === true && b.until === 'agents'; idle = 0;
    if (b?.on !== true) { await osa('tell application "Amphetamine" to end session'); await keepOwn(null); }
    else {
      await osa(`tell application "Amphetamine" to start new session with options {duration:${minutes}, interval:${minutes ? 'minutes' : '0'}}`);
      await keepOwn({ at: Date.now(), minutes, agents });
    }
    last = null; seen = null; return b?.on === true ? 'Awake' : 'Off';
  }
  agents = b?.on === true && b.until === 'agents'; idle = 0;
  own?.kill(); own = null; until = minutes ? Date.now() + minutes * 60000 : 0;
  if (b?.on === true) { const p = spawn('caffeinate', [b.display === true ? '-i' : '-di', ...(minutes ? ['-t', String(minutes * 60)] : []), '-w', String(process.pid)], { stdio: 'ignore' }); own = p; const off = () => { if (own === p) own = null; }; p.on('error', off); p.on('exit', off); }
  return b?.on === true ? 'Awake' : 'Off';
}
// Three quiet looks, a minute, and the session made for the agents ends.
export function watchAgents(working: () => Promise<number>): void {
  setInterval(() => { if (!agents) return; void lidQuiet().then(async (hush) => { if (hush) { idle = 0; return; } if (quiet) idle = 0; quiet = false; const n = await working(); idle = n ? 0 : idle + 1; if (idle >= 3 && agents) { const a = await awakeNow(); if (a.mine) await setAwake({ on: false, sure: true }); else agents = false; } }).catch(() => { /* Paseo is down: it stays awake */ }); }, 20000).unref();
}
