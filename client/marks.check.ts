// The state marks: the art is whole and keeps its colour family, one function draws it, and the marks run on one shared clock
// that stops while the tab is hidden and under reduced motion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './smoke/dom.ts';
import { COLORS } from './icons.ts';
import type { MarkState } from './marks.ts';

const dom = installDom({ html: '<html><body></body></html>', width: 400, height: 300 });
const { ART, WORDS, drawIcon, drawMark, iconEl, markEl, setMark, redrawMarks } = await import('./marks.ts');
const { hasBake } = await import('./bake-icons.ts');
const STATES = Object.keys(WORDS) as MarkState[];
const THEMES = ['bakery', 'christmas'] as const;
// what a mark may be made of, by state: needs red, working yellow or brown, done green, idle gray
const FAMILY: Record<MarkState, string> = { needs: '4C', working: '6E', done: '2A', idle: '78', stopped: '78' };

// a context that records what a mark draws: the fill colours and rectangles since the last clear
function recorder() {
  const log: string[] = [];
  let style = '';
  return {
    log,
    c: {
      clearRect: (...a: number[]) => { log.length = 0; log.push(`clear ${a}`); },
      fillRect: (...a: number[]) => { log.push(`${style} ${a}`); },
      set fillStyle(v: string) { style = v; },
      get fillStyle() { return style; },
    } as unknown as CanvasRenderingContext2D,
  };
}

test('every theme has art for every state, 8 x 8, in the palette', () => {
  for (const t of THEMES) for (const s of STATES) {
    const frames = ART[t][s];
    assert.ok(frames.length >= 1 && frames.length <= 6, `${t} ${s}: ${frames.length} frames`);
    for (const f of frames) {
      assert.equal(f.length, 8, `${t} ${s}: 8 rows`);
      for (const row of f) assert.match(row, /^[.0-9A-F]{8}$/, `${t} ${s}: ${row}`);
      assert.ok(f.join('').replace(/\./g, '').length >= 8, `${t} ${s}: a frame is not empty`);
    }
  }
});

test('a state keeps its colour family in every theme and every frame', () => {
  for (const t of THEMES) for (const s of STATES) for (const [i, f] of ART[t][s].entries()) {
    const px = f.join('').replace(/\./g, '');
    const own = [...px].filter((ch) => FAMILY[s].includes(ch)).length;
    assert.ok(own / px.length >= 0.5, `${t} ${s} frame ${i}: ${own} of ${px.length} pixels are in the family`);
  }
});

test('a theme gives each animated state more than one frame, and the two themes differ', () => {
  for (const t of THEMES) for (const s of ['working', 'needs'] as const) assert.ok(ART[t][s].length > 1, `${t} ${s} moves`);
  for (const s of STATES) assert.notDeepEqual(ART.bakery[s], ART.christmas[s], `${s} differs by theme`);
});

test('stopped has its own mark: the word, a still oven, a candle of two slow frames', () => {
  assert.equal(WORDS.stopped, 'stopped');
  assert.equal(ART.bakery.stopped.length, 1);
  assert.ok(ART.christmas.stopped.length <= 2, 'at most two frames');
  for (const t of THEMES) assert.notDeepEqual(ART[t].stopped, ART[t].idle, `${t}: stopped is not idle`);
  const el = markEl('stopped', 'lock fix');
  assert.equal(el.dataset.state, 'stopped');
  assert.equal(el.getAttribute('aria-label'), 'lock fix, stopped');
});

test('drawMark clears first, stays inside 16 x 16 and uses palette colours', () => {
  for (const t of THEMES) for (const s of STATES) for (let f = 0; f < 9; f++) {
    const { c, log } = recorder();
    drawMark(c, s, t, f);
    assert.equal(log[0], 'clear 0,0,16,16');
    assert.ok(log.length > 1, `${t} ${s} ${f} drew something`);
    for (const l of log.slice(1)) {
      const [style, rect] = l.split(' ') as [string, string];
      assert.ok(COLORS.includes(style), `${style} is in the palette`);
      const [x, y, w, h] = rect.split(',').map(Number) as [number, number, number, number];
      assert.ok(x >= 0 && y >= 0 && x + w <= 16 && y + h <= 16 && w > 0 && h > 0, `${l} is inside the mark`);
    }
  }
});

test('drawMark wraps the frame and survives a bad one', () => {
  const n = ART.christmas.needs.length;
  const a = recorder(), b = recorder(), z = recorder();
  drawMark(a.c, 'needs', 'christmas', 1); drawMark(b.c, 'needs', 'christmas', 1 + n * 3); drawMark(z.c, 'needs', 'christmas', NaN);
  assert.deepEqual(a.log, b.log);
  assert.ok(z.log.length > 1, 'NaN draws frame 0');
});

test('a mark is a labelled image with the state word, and changes state', () => {
  for (const s of STATES) {
    const el = markEl(s);
    assert.equal(el.getAttribute('role'), 'img');
    assert.equal(el.className, 'mark');
    assert.equal(el.width, 16);
    assert.equal(el.dataset.state, s);
    assert.equal(el.getAttribute('aria-label'), WORDS[s]);
    const named = markEl(s, 'review-inbox');
    assert.equal(named.getAttribute('aria-label'), `review-inbox, ${WORDS[s]}`);
  }
  const el = markEl('idle', 'Spaces');
  setMark(el, 'needs');
  assert.equal(el.dataset.state, 'needs');
  assert.equal(el.getAttribute('aria-label'), 'Spaces, needs you', 'the label stays when only the state changes');
  setMark(el, 'done', '');
  assert.equal(el.getAttribute('aria-label'), 'done');
});

// ---- the clock: marks are painted through a recording context so a frame can be told from another
function watched(status: MarkState) {
  const el = markEl(status);
  const rec = recorder(), sigs: string[] = [];
  const draw = rec.c.fillRect as (...a: number[]) => void;
  (el as any).getContext = () => new Proxy(rec.c, { get: (o, k) => (k === 'fillRect' ? (...a: number[]) => { sigs.push(String(a)); draw(...a); } : (o as any)[k]), set: (o, k, v) => { (o as any)[k] = v; return true; } });
  dom.doc.body.append(el);
  return { el, count: () => sigs.length, sig: () => rec.log.join('|') };
}

test('marks run on one shared clock, stop while the tab is hidden and are still under reduced motion', () => {
  dom.run(1);
  const f0 = dom.frames(), t0 = dom.timers.size;
  const marks = Array.from({ length: 40 }, (_, i) => watched(STATES[i % 4]!));
  dom.run(2);
  assert.ok(dom.frames() - f0 <= 12, `one clock for 40 marks, and a frame only for a new picture: ${dom.frames() - f0} frames in two seconds`);
  assert.ok(dom.timers.size <= t0 + 1, 'and no timer per mark');
  const w = marks[0]!;   // working: it moves
  const seen = new Set<string>();
  for (let i = 0; i < 24; i++) { dom.run(0.25); seen.add(w.sig()); }
  assert.ok(seen.size > 1, 'a working mark moves');

  dom.hide(true); dom.run(0.1);
  const n = marks.map((m) => m.count());
  dom.run(2);
  assert.deepEqual(marks.map((m) => m.count()), n, 'nothing is drawn while the tab is hidden');
  dom.hide(false); dom.run(1);
  assert.ok(marks[0]!.count() > n[0]!, 'and it runs again');

  dom.setReduced(true); dom.run(0.1);
  const still = marks.map((m) => m.count()), shown = w.sig();
  dom.run(2);
  assert.deepEqual(marks.map((m) => m.count()), still, 'nothing is drawn under reduced motion');
  assert.equal(w.sig(), shown);
  dom.setReduced(false); dom.run(1);
  assert.ok(marks[0]!.count() > still[0]!, 'and moves again when the preference changes');
});

test('the theme is the page\'s data-marks and redrawMarks applies it', () => {
  const m = watched('needs');
  document.documentElement.dataset.marks = 'bakery'; redrawMarks();
  const a = m.sig();
  document.documentElement.dataset.marks = 'christmas'; redrawMarks();
  const b = m.sig();
  assert.notEqual(a, b, 'the christmas bell is not the bakery bell');
  document.documentElement.dataset.marks = 'bakery'; redrawMarks();
  assert.equal(m.sig(), a);
});

const PROGRAMS = ['claude', 'codex', 'grok', 'omp', 'antigravity', 'gemini', 'agent'];
const shot = (program: string, s: MarkState, frame: number, calm = false) => { const { c, log } = recorder(); drawIcon(c, program, s, frame, calm); return log.join('|'); };

test('one icon: every program in every state draws something different, moving or still, inside its canvas', () => {
  for (const p of PROGRAMS) assert.ok(hasBake(p), `${p} has art`);
  for (const calm of [false, true]) for (const p of PROGRAMS) assert.equal(new Set(STATES.map((s) => shot(p, s, 0, calm))).size, STATES.length, `${p}${calm ? ' still' : ''}: five states, five pictures`);
  for (const s of STATES) assert.equal(new Set(['claude', 'codex', 'grok', 'omp', 'gemini', 'agent'].map((p) => shot(p, s, 0))).size, 6, `${s}: the program is told apart`);
  assert.equal(shot('antigravity', 'done', 0), shot('gemini', 'done', 0));
  assert.equal(shot('no-such-program', 'idle', 0), shot('agent', 'idle', 0));
  for (const p of PROGRAMS) for (const s of STATES) for (let f = 0; f < 8; f++) for (const l of shot(p, s, f, f === 0).split('|').slice(1)) {
    const [x, y, w, h] = l.split(' ')[1]!.split(',').map(Number) as [number, number, number, number];
    assert.ok(x >= 0 && y >= 0 && x + w <= 26 && y + h <= 24, `${p} ${s} ${f}: ${l} is inside`);
  }
});

test('a state reads without colour: the shapes differ too', () => {
  const shape = (s: MarkState) => shot('codex', s, 0, true).split('|').map((l) => l.split(' ')[1]).join('|');
  assert.equal(new Set((['working', 'needs', 'done', 'idle', 'stopped'] as const).map(shape)).size, 5);
});

test('working goes round in eight frames, needs shakes, the rest stand still, and under still nothing moves', () => {
  const frames = (s: MarkState) => new Set(Array.from({ length: 16 }, (_, f) => shot('codex', s, f))).size;
  assert.equal(frames('working'), 8); assert.equal(frames('needs'), 3);
  for (const s of ['done', 'idle', 'stopped'] as const) assert.equal(frames(s), 1, s);
  const el = iconEl('codex', 'working', 'lock fix'), rec = recorder();
  assert.equal(el.className, 'mark icon'); assert.equal(el.width, 26); assert.equal(el.height, 24);
  assert.equal(el.getAttribute('aria-label'), 'lock fix, working');
  (el as any).getContext = () => rec.c;
  dom.doc.body.append(el);
  dom.setReduced(true); dom.run(0.1);
  const first = rec.log.join('|');
  assert.equal(first, shot('codex', 'working', 0, true), 'frame 0');
  dom.run(2);
  assert.equal(rec.log.join('|'), first);
  dom.setReduced(false); dom.run(1);
  assert.notEqual(rec.log.join('|'), first);
});

// The light is what says "working": it must stand out from what it goes over, in every program's art. White art (Codex, Grok) once swallowed it.
const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i]!, 0);
test('the working light stands out on every program, moving or still', () => {
  const light = COLORS[14]!;
  for (const p of PROGRAMS) for (let f = 0; f < 8; f++) {
    const drawn = shot(p, 'working', f).split('|').slice(1).map((l) => l.split(' ')[0]!);
    assert.ok(drawn.includes(light), `${p} ${f}: the light is there`);
    for (const c of new Set(drawn)) if (c !== light) assert.ok((lum(light) + 0.05) / (lum(c) + 0.05) >= 2, `${p} ${f}: ${c} is too near the light`);
  }
});

test('the app made no noise', () => assert.deepEqual(dom.noise, []));
