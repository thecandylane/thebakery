// This Mac and the Bakery on it, live: numbers, keep awake, fans, what is busy, and what runs of the Bakery itself. desk/mac.ts measures and acts; this draws and asks.
// Words are labels here, never sentences (the owner's rule). What ends something is pressed twice: the first press turns the button into its question.
import { el } from './window.ts';
import type { Child } from './window.ts';
import { size } from '../units.ts';

interface Rule { mode: 'auto' | 'rpm' | 'sensor' | 'max'; rpm?: number; sensor?: string; from?: number; to?: number }
interface Fan { name: string; rpm: number; min: number; max: number; mode: number; rule: Rule }
interface Mac {
  pid: number; up: number; cpu: number; load: number; cores: number; mem: { used: number; total: number; level: number }; disk: { free: number; total: number };
  battery: { pct: number; plugged: boolean; left: string } | null; heat: number; working: number; top: { pid: number; name: string; cpu: number; mem: number }[];
  awake: { on: boolean; left: number; by: string; sets: Record<string, boolean> | null; mine?: boolean; since?: string; error?: string }; fans: { may: boolean; other: number; hold?: 'bakery' | 'macos' | 'other'; temps: [string, number][]; list: Fan[] } | null;
  desk: { deployed: boolean; app?: boolean; at: string; subject: string; behind: number; dirty: number; back: string };
  control: { verb: string; step: string; at: number; done?: boolean; ok?: boolean; text?: string } | null;
}
export const span = (s: number): string => (s >= 3600 ? `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60) ? ` ${Math.floor((s % 3600) / 60)}m` : ''}` : s >= 60 ? `${Math.floor(s / 60)}m` : `${s}s`);
const HEAT = ['Cool', 'Warm', 'Hot', 'Too hot'], TIMES: [string, number][] = [['15m', 15], ['30m', 30], ['1h', 60], ['2h', 120], ['4h', 240], ['8h', 480], ['∞', 0]];
// Amphetamine's own switches: its name for each, the label, the hover word, and whether the button means the opposite of the switch.
const SETS: [string, string, string, boolean][] = [['display', 'Display', 'Display stays on', true], ['saver', 'Saver', 'Allow screen saver', false], ['lid', 'Lid', 'Awake with lid shut', false], ['triggers', 'Triggers', 'Amphetamine triggers', false], ['drive', 'Drives', 'Drives stay awake', false]];

// Pure. How bad each number is: 0 fine, 1 warn, 2 bad (v1's lines: disk under 15 and 10 percent, processor 85 and 95, memory by macOS's own word).
export const levels = (m: Pick<Mac, 'cpu' | 'mem' | 'disk' | 'battery' | 'heat'>) => {
  const free = m.disk.free / m.disk.total;
  return { cpu: m.cpu >= 95 ? 2 : m.cpu >= 85 ? 1 : 0, mem: m.mem.level >= 4 ? 2 : m.mem.level >= 2 ? 1 : 0, disk: free < 0.1 ? 2 : free < 0.15 ? 1 : 0, battery: m.battery && !m.battery.plugged ? (m.battery.pct <= 10 ? 2 : m.battery.pct <= 20 ? 1 : 0) : 0, heat: Math.min(2, m.heat) };
};

export async function macView(app: HTMLElement): Promise<boolean> {
  // the last values it had are drawn at once (what was under way is not: it may be over), then the live ones replace them
  const LAST = 'bakery.mac.last';   // the desktop keeps what its own ask got there too
  const last = (): Mac | null => { try { const v = JSON.parse(localStorage.getItem(LAST) ?? 'null'); return v && typeof v === 'object' && typeof v.cpu === 'number' && v.mem && v.disk && v.awake && v.desk ? { ...v, control: null } : null; } catch { return null; } };
  const get = (): Promise<Mac | null> => fetch('/live/mac').then((r) => (r.ok ? r.json() : null), () => null).then((v: Mac | null) => { if (v) try { localStorage.setItem(LAST, JSON.stringify(v)); } catch { /* none kept */ } return v; });
  let m = last() ?? await get(), said = '', asked = '', timer: ReturnType<typeof setTimeout> | undefined, seen = 0, acts = 0;
  if (!m) return false;
  const act = async (body: Record<string, unknown>) => {
    acts++;
    const r = await fetch('/live/mac', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json(), () => ({ ok: false, error: 'No answer' }));
    acts++; said = r.ok ? '' : String(r.error); seen = 0; void tick();
  };
  const btn = (key: string, text: string, run: () => void, on?: boolean, tip?: string) => el('button', { class: 'k-btn sm', 'data-k': key, title: tip, 'aria-pressed': on === undefined ? null : on ? 'true' : 'false', onclick: () => { asked = ''; run(); } }, text);
  const sure = (key: string, text: string, ask: string, run: () => void, tip?: string, on?: boolean) => (asked === key
    ? el('button', { class: 'k-btn stop sm', 'data-k': key, onclick: () => { asked = ''; run(); draw(); } }, ask)
    : el('button', { class: 'k-btn sm', 'data-k': key, title: tip, 'aria-pressed': on === undefined ? null : on ? 'true' : 'false', onclick: () => { asked = key; draw(); setTimeout(() => { if (asked === key) { asked = ''; draw(); } }, 5000); } }, text));
  const bar = (name: string, pct: number, level: number, text: string) => el('div', { class: `mrow meter l${level}` }, el('span', { class: 'mname' }, name), el('span', { class: 'load', role: 'img', 'aria-label': `${name} ${Math.round(pct)}%` }, el('i', { style: `width:${Math.max(0, Math.min(100, pct))}%` })), el('span', { class: 'x one' }, text));
  const part = (name: string, now: Child, ...kids: Child[]) => el('section', { class: 'grp' }, el('h2', { class: 'mh' }, name, now ? el('span', { class: 'mnow' }, now) : null), ...kids);
  // A number typed or stepped counts at Enter or when the field is left.
  const num = (key: string, label: string, v: number, lo: number, hi: number, step: number, run: (n: number) => void) => el('input', { class: 'k-find sm mnum', type: 'number', 'data-k': key, 'aria-label': label, title: label, value: v, min: lo, max: hi, step, onchange: (e) => { const t = e.target as HTMLInputElement, n = Math.round(Number(t.value)); t.blur(); if (t.value && Number.isFinite(n)) run(Math.max(lo, Math.min(hi, n))); } });

  function awake(a: Mac['awake']): HTMLElement {
    const start = (o: object) => { void act({ do: 'awake', on: true, ...o }); };
    const theirs = a.on && a.mine !== true;
    const order = (key: string, text: string, body: Record<string, unknown>, on?: boolean) => theirs ? sure(key, text, 'End theirs?', () => { void act({ ...body, sure: true }); }, undefined, on) : btn(key, text, () => { void act(body); }, on);
    return part('Awake', !a.on ? 'off' : a.left ? span(a.left) : a.since ? `on ∞ ${a.since}` : a.by || 'on ∞',
      el('div', { class: 'mact' }, order('aw-off', 'Off', { do: 'awake', on: false }, !a.on), ...TIMES.map(([t, n]) => order(`aw-${n}`, t, { do: 'awake', on: true, minutes: n }, !n && a.on && !a.left && !a.by)),
        btn('aw-agents', 'Agents', () => start({ until: 'agents' }), a.by === 'agents', 'Until agents finish'), num('aw-min', 'Minutes', a.left ? Math.max(1, Math.round(a.left / 60)) : 90, 1, 10080, 1, (n) => start({ minutes: n, sure: !theirs })), el('span', { class: 'munit' }, 'min')),
      a.sets ? el('div', { class: 'mact' }, ...SETS.map(([k, t, tip, flip]) => { const now = a.sets![k] === true; return btn(`set-${k}`, t, () => { void act({ do: 'awake', set: k, on: !now }); }, now !== flip, tip); })) : null,
      a.error ? el('div', { class: 'item mbad' }, a.error) : null);
  }
  function fanRow(f: Fan, i: number, temps: [string, number][], may: boolean): HTMLElement {
    const r = f.rule, set = (o: Rule) => { f.rule = o; void act({ do: 'fan', fan: i, ...o }); draw(); }, now = Math.max(f.min, Math.min(f.max, Math.round(f.rpm / 50) * 50));
    const rpm = r.rpm ?? now, sensor = r.sensor ?? 'CPU', from = r.from ?? 45, to = r.to ?? 80, rule = (o: Partial<Rule>) => set({ sensor, from, to, ...f.rule, ...o, mode: 'sensor' });   // on top of what was just asked, not of what was last drawn
    return el('div', { class: 'mfan' }, bar(f.name, ((f.rpm - f.min) / (f.max - f.min)) * 100, 0, `${f.rpm} rpm`),
      may ? el('div', { class: 'mact' }, btn(`f${i}-auto`, 'Auto', () => set({ mode: 'auto' }), r.mode === 'auto'), btn(`f${i}-rpm`, 'RPM', () => set({ mode: 'rpm', rpm: now }), r.mode === 'rpm'), btn(`f${i}-sensor`, 'Sensor', () => rule({}), r.mode === 'sensor'), btn(`f${i}-max`, 'Max', () => set({ mode: 'max' }), r.mode === 'max')) : null,
      may && r.mode === 'rpm' ? el('div', { class: 'mact' }, el('input', { class: 'mslide', type: 'range', 'data-k': `f${i}-slide`, 'aria-label': `${f.name} rpm`, min: f.min, max: f.max, step: 1, value: rpm,
        oninput: (e) => { const n = app.querySelector<HTMLInputElement>(`[data-k="f${i}-num"]`); if (n) n.value = (e.target as HTMLInputElement).value; }, onchange: (e) => { const t = e.target as HTMLInputElement; t.blur(); set({ mode: 'rpm', rpm: Number(t.value) }); } }),
        num(`f${i}-num`, 'RPM', rpm, f.min, f.max, 1, (n) => set({ mode: 'rpm', rpm: n }))) : null,
      may && r.mode === 'sensor' ? el('div', { class: 'mact' }, el('select', { class: 'k-sel mpick', 'data-k': `f${i}-pick`, 'aria-label': 'Sensor', onchange: (e) => { const t = e.target as HTMLSelectElement; t.blur(); rule({ sensor: t.value }); } }, ...temps.map(([n]) => el('option', { value: n, selected: n === sensor ? '' : null }, n))),
        num(`f${i}-from`, 'Slowest at', from, 20, to - 1, 1, (n) => rule({ from: n })), el('span', { class: 'munit' }, 'to'), num(`f${i}-to`, 'Fastest at', to, from + 1, 95, 1, (n) => rule({ to: n })), el('span', { class: 'munit' }, '°C')) : null);
  }

  function draw() {
    if (!m || app.querySelector('input:focus, select:focus')) return;   // never under the owner's hand
    const v = levels(m), d = m.desk, c = m.control, run = c && !c.done, had = (document.activeElement as HTMLElement | null)?.dataset.k, fans = m.fans;
    const cut = m.working ? ` ${m.working} working` : '';
    app.replaceChildren(...[
      part('Mac', HEAT[m.heat], bar('CPU', m.cpu, v.cpu, `${m.cpu}%`), bar('Memory', (m.mem.used / m.mem.total) * 100, v.mem, `${size(m.mem.used, 1024)} / ${size(m.mem.total, 1024)}`), bar('Disk', (1 - m.disk.free / m.disk.total) * 100, v.disk, `${size(m.disk.free)} free`),
        m.battery ? bar('Battery', m.battery.pct, v.battery, `${m.battery.pct}%${m.battery.plugged ? ' ⚡' : m.battery.left ? ` ${m.battery.left}` : ''}`) : null,
        el('div', { class: 'mact' }, btn('screen', 'Screen off', () => { void act({ do: 'screen' }); }), sure('sleep', 'Sleep', `Sleep?${cut}`, () => { void act({ do: 'sleep' }); }))),
      awake(m.awake),
      fans ? part('Fans', fans.hold === 'other' || fans.hold === 'macos' ? (fans.hold === 'other' ? 'Fan Control' : 'macOS') : null, ...fans.list.map((f, i) => fanRow(f, i, fans.temps, fans.may && fans.hold !== 'macos' && fans.hold !== 'other')),
        el('div', { class: 'mact' }, fans.may && fans.hold !== 'macos' && fans.hold !== 'other' ? [btn('fans-auto', 'All auto', () => { void act({ do: 'fan', fan: 'all', mode: 'auto' }); }), btn('fans-max', 'All max', () => { void act({ do: 'fan', fan: 'all', mode: 'max' }); })] : fans.may ? null : btn('unlock', 'Unlock', () => { void act({ do: 'unlock' }); }, undefined, 'Password, once'),
          fans.other ? sure('mfc', 'Quit Macs Fan Control', 'Quit?', () => { void act({ do: 'quit', pid: fans.other, name: 'Macs Fan Control' }); }) : null),
        el('div', { class: 'mtemps' }, ...fans.temps.map(([n, t]) => el('span', {}, n, el('b', { class: t >= 95 ? 'mbad' : null }, `${t}°`))))) : null,
      part('Busiest', null, m.top.map((p) => el('div', { class: 'mrow' }, el('span', { class: 'x one', title: p.name }, p.name), el('span', { class: 'cnt' }, `${Math.round(p.cpu)}%`), el('span', { class: 'cnt' }, size(p.mem, 1024)), sure(`quit-${p.pid}`, 'Quit', 'Quit?', () => { void act({ do: 'quit', pid: p.pid, name: p.name }); }))),
        el('div', { class: 'mact' }, btn('monitor', 'All', () => { void act({ do: 'monitor' }); }, undefined, 'Activity Monitor'))),
      part('Bakery', run ? `${c.verb} ${c.step.toLowerCase()} ${Math.round((Date.now() - c.at) / 1000)}s` : d.deployed ? (d.behind ? `${d.behind} behind` : 'current') : 'checkout',
        el('div', { class: 'item sub one', title: d.subject }, d.subject),
        run ? null : el('div', { class: 'mact' }, btn('reload', 'Reload', () => { parent.location.reload(); }), sure('restart', 'Restart', `Restart?`, () => { void act({ do: 'restart' }); }), d.app ? null : sure('deploy', 'Deploy', `Deploy?`, () => { void act({ do: 'deploy' }); }),
          d.back ? sure('rollback', 'Roll back', `Roll back?`, () => { void act({ do: 'rollback' }); }, d.back) : null, sure('engine', 'Restart Paseo', `Restart?${cut}`, () => { void act({ do: 'engine' }); })),
        c?.done && !c.ok && c.text && Date.now() - c.at < 600000 ? el('div', { class: 'item mbad', role: 'status' }, c.text) : null),
      said ? el('div', { class: 'item mbad', role: 'status' }, said) : null,
    ].filter((x) => x !== null));
    if (had) app.querySelector<HTMLElement>(`[data-k="${had}"]`)?.focus({ preventScroll: true });
  }
  async function tick() {
    clearTimeout(timer);
    const away = document.hidden || !!(frameElement as HTMLElement | null)?.closest?.('[hidden]');   // a page in the background, or the control center shut
    const of = acts, next = away && m?.control?.done !== false ? null : await get();
    if (next && of === acts) { m = next; if (!asked) draw(); }   // an answer asked for before a press tells what was before it; a question on a button waits for its answer
    if (said && ++seen > 3) said = '';
    timer = setTimeout(tick, m?.control && !m.control.done ? 1000 : 3000);
  }
  draw(); void tick();
  addEventListener('bakery:look', () => { void tick(); });   // the control center opened again
  return true;
}
