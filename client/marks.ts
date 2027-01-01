// State marks: a small pixel animation on a canvas, one per agent or space state, in two themes.
// One function draws a mark (`drawMark`); `markEl` makes the canvas the sidebar, the tab row, the pane headers, the Spaces chip
// and the Needs You page put on screen. Every live mark animates from one shared clock (no timer per mark), which stops
// while the tab is hidden and never runs under reduced motion (a mark is then one still frame).
// The theme is the `data-marks` attribute of the page's <html> (the shell sets it on itself and on every page it holds).
//
// Interface (ART is also exported, for marks.check.ts):
//   type MarkTheme = 'bakery' | 'christmas'
//   WORDS: Record<MarkState, string>                                the state word every mark carries in its aria-label
//   drawMark(c, status, theme, frame): void                         one frame onto a 16 x 16 context, cleared first
//   markEl(status, label?): HTMLCanvasElement                       a new <canvas class="mark" role="img"> (16 x 16), drawn and on the clock
//   setMark(el, status, label?): void                               change its state (and label); drawn now
//   redrawMarks(): void                                             every live mark again now (the theme changed)
//   iconEl(program, status, label?): HTMLCanvasElement              a chat's one icon (26 x 24), on the same clock; setMark changes it
//   drawIcon(c, program, status, frame, calm?): void                one frame of it; calm: nothing moves
// 'stopped' is the fifth mark: an agent the owner stopped, resting but not at ease (gray family, like idle).
// The colour family of a state never changes with the theme: needs red, working yellow or brown, done green, idle gray.
import { COLORS } from './icons.ts';
import { artOf } from './bake-icons.ts';
import type { Status } from './types.ts';
import { stillQuery } from './still.ts';

export type MarkTheme = 'bakery' | 'christmas';
export type MarkState = Status | 'stopped';
export const WORDS: Record<MarkState, string> = { needs: 'needs you', working: 'working', done: 'done', idle: 'idle', stopped: 'stopped' };

// 8 x 8 sprites, one char per pixel: '.' is empty, a hex digit indexes COLORS. Frames play in turn, four a second; frame 0 is
// the still one under reduced motion. Marks sit on dark glass and on the white Spaces chip, so no sprite leans on white or black.
type Sprite = string[][];
export const ART: Record<MarkTheme, Record<MarkState, Sprite>> = {
  bakery: {
    working: [   // a loaf rising and settling, steam over it
      ['...7..7.', '..7..7..', '........', '..EEEE..', '.EEEEEE.', 'EE6666EE', '66666666', '66666666'],
      ['..7..7..', '.7..7...', '..EEEE..', '.EEEEEE.', 'EEEEEEEE', 'EE6666EE', '66666666', '66666666'],
      ['...7..7.', '..7..7..', '........', '..EEEE..', '.EEEEEE.', 'EE6666EE', '66666666', '66666666'],
      ['.7..7...', '..7..7..', '........', '........', '..EEEE..', '.EE66EE.', '66666666', '.666666.'],
    ],
    needs: [     // the oven bell ringing
      ['...44...', '..4CC4..', '.4CCCC4.', '.4CCCC4.', '4CCCCCC4', '44444444', '...66...', '........'],
      ['...44...', 'C.4CC4.C', '.4CCCC4.', 'C4CCCC4C', '4CCCCCC4', '44444444', '..66....', '........'],
      ['...44...', '..4CC4..', '.4CCCC4.', '.4CCCC4.', '4CCCCCC4', '44444444', '...66...', '........'],
      ['...44...', 'C.4CC4.C', '.4CCCC4.', 'C4CCCC4C', '4CCCCCC4', '44444444', '....66..', '........'],
    ],
    done: [      // a golden loaf on a green board, one sparkle
      ['......A.', '.....AAA', '..EEEEA.', '.E6EE6E.', 'EEEEEEEE', '22222222', 'AAAAAAAA', '.222222.'],
      ['........', '......A.', '..EEEE..', '.E6EE6E.', 'EEEEEEEE', '22222222', 'AAAAAAAA', '.222222.'],
      ['........', '........', '..EEEE..', '.E6EE6E.', 'EEEEEEEE', '22222222', 'AAAAAAAA', '.222222.'],
    ],
    idle: [      // a ball of dough at rest
      ['........', '........', '..7777..', '.777777.', '77777777', '77777788', '.788888.', '..8888..'],
    ],
    stopped: [   // the oven switched off: dark door, no glow
      ['.7.77.7.', '77777777', '78888887', '78888887', '78888887', '77777777', '.8....8.', '........'],
    ],
  },
  christmas: {
    working: [   // a string of lights twinkling: lit yellow, dim gray, on a brown wire
      ['........', '66....66', 'E66..668', '.8.66.E.', '...E8...', '........', '........', '........'],
      ['........', '66....66', '866..66E', '.E.66.8.', '...8E...', '........', '........', '........'],
    ],
    needs: [     // a bell swinging
      ['...EE...', '..4CC4..', '.4CCCC4.', '.4CCCC4.', '4CCCCCC4', '44444444', '...66...', '........'],
      ['....EE..', '...4CC4.', '..4CCCC4', '..4CCCC4', '.4CCCCC4', '.4444444', '....66..', '........'],
      ['...EE...', '..4CC4..', '.4CCCC4.', '.4CCCC4.', '4CCCCCC4', '44444444', '...66...', '........'],
      ['..EE....', '.4CC4...', '4CCCC4..', '4CCCC4..', '4CCCCC4.', '4444444.', '..66....', '........'],
    ],
    done: [      // a wrapped gift
      ['..E.E...', '...E....', '22AEA222', '22AEA222', 'AAAEAAAA', '22AEA222', '22AEA222', '22AEA222'],
      ['.E...E..', '...E....', '22AEA222', '22AEA222', 'AAAEAAAA', '22AEA222', '22AEA222', '22AEA222'],
    ],
    idle: [      // a candle with a slow flame
      ['....E...', '...E6...', '....8...', '...777..', '...777..', '...777..', '...777..', '..88888.'],
      ['....E...', '....E...', '....8...', '...777..', '...777..', '...777..', '...777..', '..88888.'],
      ['....E...', '....E6..', '....8...', '...777..', '...777..', '...777..', '...777..', '..88888.'],
      ['....E...', '....E...', '....8...', '...777..', '...777..', '...777..', '...777..', '..88888.'],
    ],
    stopped: [   // a snuffed candle, a wisp of smoke rising slowly
      ['....8...', '...8....', '....8...', '...777..', '...777..', '...777..', '...777..', '..88888.'],
      ['...8....', '....8...', '....8...', '...777..', '...777..', '...777..', '...777..', '..88888.'],
    ],
  },
};

const themeNow = (): MarkTheme => (document.documentElement.dataset.marks === 'christmas' ? 'christmas' : 'bakery');
const still = () => stillQuery.matches;   // Reduce motion, or low power (still.ts)

export function drawMark(c: CanvasRenderingContext2D, status: MarkState, theme: MarkTheme, frame: number): void {
  const frames = ART[theme][status], grid = frames[Math.abs(Math.floor(frame) || 0) % frames.length]!;
  c.clearRect(0, 0, 16, 16);
  grid.forEach((row, y) => {
    for (const run of row.matchAll(/([0-9A-F])\1*/g)) {
      c.fillStyle = COLORS[parseInt(run[1]!, 16)]!;
      c.fillRect(run.index * 2, y * 2, run[0].length * 2, 2);
    }
  });
}

// ---- one chat's icon: its program's own art (bake-icons.ts), which carries the state. 13 x 12 squares of 2 x 2 pixels.
const BADGE: Partial<Record<MarkState, string>> = {
  needs: '.CCC./CCFCC/CCFCC/CCCCC/.CFC.', done: '....A/...AA/A.AA./AAA../.A...', stopped: '...../.777./.777./.777./.....',
  working: '...../...../...../E.E.E/.....',   // only when still: the light says it while it goes round, and still it must not be colour alone
};
export function drawIcon(c: CanvasRenderingContext2D, program: string, status: MarkState, frame: number, calm = false): void {
  const f = Math.abs(Math.floor(frame) || 0), rest = status === 'idle' || status === 'stopped', mid = program === 'claude' ? 4 : 4.5;   // claude's star is 9 x 9, the others 10 x 10
  const px = (x: number, y: number, col: string) => { c.fillStyle = col; c.fillRect(x * 2, y * 2, 2, 2); };
  const each = (art: string, put: (ch: string, x: number, y: number) => void) => art.split('/').forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') put(ch, x, y); }));
  c.clearRect(0, 0, 26, 24);
  const dx = status === 'needs' ? 1 + [0, 1, 0, -1][f % 4]! : 1;   // shaking
  each(artOf(program), (ch, x, y) => {
    // while it works, white and cyan art takes its darker shade: the yellow of the light does not show on them
    let col = COLORS[rest ? 7 : parseInt(ch, 16) - (status === 'working' && (ch === 'F' || ch === 'B') ? 8 : 0)]!;
    if (status === 'working') {   // a yellow light goes round, an eighth of the way each frame
      const a = (Math.atan2(y - mid, x - mid) / (Math.PI * 2) * 8 + 16) % 8, d = Math.min((a - f % 8 + 8) % 8, (f % 8 - a + 8) % 8);
      if (d <= 0.9 && Math.hypot(x - mid, y - mid) > 1) col = COLORS[14]!;
    }
    px(x + dx, y + 1, col);
  });
  const badge = status === 'working' && !calm ? undefined : BADGE[status];
  if (!badge) return;
  const oy = status === 'working' ? 7 : 6;
  each(badge, (_ch, x, y) => { for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) px(7 + x + i, oy + y + j, '#0A1E3C'); });   // a dark rim parts it from the art
  each(badge, (ch, x, y) => px(7 + x, oy + y, COLORS[parseInt(ch, 16)]!));
}

// ---- the shared clock
const live = new Set<HTMLCanvasElement>();
let raf = 0, shown = -1, wired = false;
const at = () => (still() ? 0 : Math.floor(performance.now() / 250));
const paint = (el: HTMLCanvasElement, f: number) => {
  const c = el.getContext('2d')!, state = el.dataset.state as MarkState, program = el.dataset.program;
  if (program === undefined) drawMark(c, state, themeNow(), f); else drawIcon(c, program, state, f, still());
};
function loop(ms: number) {
  raf = 0;
  if (still()) return;   // redrawMarks drew them at rest
  const f = Math.floor(ms / 250);
  if (f !== shown) {
    shown = f;
    for (const el of live) if (!el.isConnected) live.delete(el); else if (el.checkVisibility?.() !== false) paint(el, f);   // none for a window that is minimized or hidden
  }
  kick(251 - (ms % 250));
}
// A frame of the page is asked for only when the next picture is due: one that draws nothing costs a phone nearly as much as one that does.
function kick(wait = 0) {
  if (raf || !live.size || document.hidden || still()) return;
  const ask = () => { raf = requestAnimationFrame(loop); };
  if (wait) { raf = -1; setTimeout(ask, wait); } else ask();
}

export function redrawMarks(): void {
  for (const el of live) if (el.isConnected) paint(el, at()); else live.delete(el);
}

export function setMark(el: HTMLCanvasElement, status: MarkState, label = el.dataset.label ?? ''): void {
  el.dataset.state = status;
  el.dataset.label = label;
  el.setAttribute('aria-label', label ? `${label}, ${WORDS[status]}` : WORDS[status]);
  paint(el, at());
  live.add(el);
  kick();
}

export const markEl = (status: MarkState, label = ''): HTMLCanvasElement => make(document.createElement('canvas'), 16, 16, 'mark', status, label);
// Where a chat's state and its program would stand side by side: the one icon. Also a `.mark`, so what reads a chat's state reads this too.
export function iconEl(program: string, status: MarkState, label = ''): HTMLCanvasElement {
  const el = document.createElement('canvas');
  el.dataset.program = program;
  return make(el, 26, 24, 'mark icon', status, label);
}
function make(el: HTMLCanvasElement, width: number, height: number, cls: string, status: MarkState, label: string): HTMLCanvasElement {
  if (!wired) {
    wired = true;
    document.addEventListener('visibilitychange', () => kick());
    stillQuery.addEventListener('change', () => { redrawMarks(); kick(); });   // still or moving at once, as the sea does
  }
  // marks come and go with every redraw of a list; under reduced motion no frame runs to drop the gone ones
  if (live.size > 256) for (const el of live) if (!el.isConnected) live.delete(el);
  el.width = width; el.height = height;
  el.className = cls;
  el.setAttribute('role', 'img');
  setMark(el, status, label);
  return el;
}
