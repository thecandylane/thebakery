import { registry } from './registry.ts';
import { POWER_MODES } from './still.ts';
import type { PowerMode } from './still.ts';

// Saved settings of the desk: how windows look, how the sea runs, the scenes the Baker made, the sidebar and the tray.
export interface Side {
  w: number;                           // width of the open sidebar, SIDE_MIN..SIDE_MAX px
  fold: 'open' | 'rail' | 'bar';       // open, folded to the rail of marks, or folded into the Spaces chip of the task bar
  group: 'machine' | 'project';        // the agents: one card for each machine, or by project
}
export interface Settings {
  win: 'glass' | 'paper'; rate: 60 | 30; sound: boolean; calm: boolean;
  fish: boolean;                            // projects and chats as animals in the sea (world/schools.ts)
  time: 'now' | 'day' | 'dusk' | 'night';   // the sky: 'now' follows the clock
  scene: string;      // id of the scene in the water
  made: string[];     // the words of scenes the Baker made, newest last
  stock: Record<string, Record<string, number>>;   // how many of each kind the owner wants, by world ('sea' for the three seas); a kind that is not named keeps its own number
  marks: 'bakery' | 'christmas';            // the theme of the state marks
  ground: 'solid' | 'glass';                // behind what is read and written (chat, editor, diff): a still colour, or the sea through glass
  text: 'plain' | 'pixel';                  // the letters of everything that is read; the drawn world stays pixels in both
  power: PowerMode;                         // low power: auto follows this Mac (battery, or its own low power mode); on; off (still.ts)
  side: Side;
  tray: string[];     // ids of the control center modules shown in the task bar, in their saved order, clock included (each one of TRAY)
  pins: string[];          // ids of the windows kept in the task bar, in bar order (a registry id, w:<mod> for a widget window, a:<app>:<window> for one of an app)
  pinProjects: string[];   // ids of the projects kept in the task bar of the home window
}

export const SETTINGS_KEY = 'bakery.settings.v1';
export const MAX_MADE = 12, MAX_STOCK = 99;
export const SIDE_W = 264, SIDE_MIN = 200, SIDE_MAX = 420, RAIL_W = 56;
// The control center's modules, by id. The tray shows the ones in `tray`.
export const TRAY: readonly string[] = ['sound', 'calm', 'fish', 'glass', 'rate', 'marks', 'solid', 'pixel', 'power', 'demo', 'clock', 'counts', 'load'];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const defaults = (): Settings => ({
  win: 'glass', rate: 60, sound: true, calm: false, fish: false, time: 'now', scene: 'reef', made: [], stock: {},
  marks: 'bakery', ground: 'solid', text: 'plain', power: 'auto', side: { w: SIDE_W, fold: 'open', group: 'machine' }, tray: ['sound', 'clock'],
  pins: ['machines', 'map', 'terminal', 'baker'], pinProjects: [],
});

// Pure. Tolerant of any saved shape: a bad field falls back to its default, a number out of range is pulled into it.
export function mergeSettings(saved: unknown): Settings {
  const s = isObj(saved) ? saved : {};
  const d = defaults();
  const pick = <T>(v: unknown, ok: readonly T[], def: T): T => (ok.includes(v as T) ? (v as T) : def);
  const flag = (v: unknown, def: boolean): boolean => (typeof v === 'boolean' ? v : def);
  const num = (v: unknown, lo: number, hi: number, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : def);
  const made: string[] = [];
  if (Array.isArray(s.made)) {
    for (const w of s.made) {
      const t = typeof w === 'string' ? w.trim().slice(0, 60) : '';
      if (t && !made.some((m) => m.toLowerCase() === t.toLowerCase())) made.push(t);
    }
  }
  const table = <T>(v: unknown, take: (v: unknown) => T | null): Record<string, T> => Object.fromEntries(Object.entries(isObj(v) ? v : {}).flatMap(([k, q]) => { const t = /^[\w-]{1,24}$/.test(k) && k !== '__proto__' ? take(q) : null; return t === null ? [] : [[k, t]]; }));
  const side = isObj(s.side) ? s.side : {};
  const names = (v: unknown, ok: (t: string) => boolean, def: string[]): string[] => (Array.isArray(v) ? [...new Set(v.filter((t): t is string => typeof t === 'string' && ok(t)))] : def);
  return {
    win: pick(s.win, ['glass', 'paper'], d.win),
    rate: pick(s.rate, [60, 30], d.rate),
    sound: flag(s.sound, d.sound),
    calm: flag(s.calm, d.calm),
    fish: flag(s.fish, d.fish),
    time: pick(s.time, ['now', 'day', 'dusk', 'night'], d.time),
    scene: typeof s.scene === 'string' && /^[\w-]{1,24}$/.test(s.scene) ? s.scene : d.scene,
    made: made.slice(-MAX_MADE),
    stock: table(s.stock, (v) => { const t = table(v, (n) => (typeof n === 'number' && Number.isFinite(n) ? num(n, 0, MAX_STOCK, 0) : null)); return Object.keys(t).length ? t : null; }),
    marks: pick(s.marks, ['bakery', 'christmas'], d.marks),
    ground: pick(s.ground, ['solid', 'glass'], d.ground),
    text: pick(s.text, ['plain', 'pixel'], d.text),
    power: pick(s.power, POWER_MODES, d.power),
    side: {
      w: num(side.w, SIDE_MIN, SIDE_MAX, d.side.w),
      fold: pick(side.fold, ['open', 'rail', 'bar'], d.side.fold),
      group: pick(side.group, ['machine', 'project'], d.side.group),
    },
    tray: Array.isArray(s.tray) ? [...new Set(s.tray.filter((t): t is string => TRAY.includes(t as string)))] : d.tray,
    pins: names(Array.isArray(s.pins) ? s.pins.map((t) => (t === 'a:bakery.notepad:main' ? 'notepad' : t)) : s.pins, (t) => t.startsWith('w:') || t.startsWith('a:') || registry.some((r) => r.id === t), d.pins),
    pinProjects: names(s.pinProjects, (t) => t !== '', d.pinProjects),
  };
}

// ---- the Baker widget: where it sits, and how wide the dock is (its own key, saved by the desk)
export type Place = 'dock' | 'float' | 'pop';
export interface Prefs { place: Place; w: number; up: boolean }   // up: its own window was open when the app last stopped (reopened at launch)
export const BAKER_KEY = 'bakery.baker.v1';
export const DOCK_W = 420, DOCK_MIN = 320, DOCK_MAX = 640;
const PLACES: readonly string[] = ['dock', 'float', 'pop'];

// Pure. Tolerant of any saved shape.
export function mergePrefs(saved: unknown): Prefs {
  const s = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
  const w = typeof s.w === 'number' && Number.isFinite(s.w) ? Math.min(DOCK_MAX, Math.max(DOCK_MIN, Math.round(s.w))) : DOCK_W;
  return { place: PLACES.includes(s.place as string) ? (s.place as Place) : 'dock', w, up: s.up === true };
}
