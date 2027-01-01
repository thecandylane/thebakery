// One array drives the windows, the shelf, the launcher and the terminal commands.
// id, title, color (palette name for the title bar), icon (key of ICONS), src, default frame, start state, allowed message types,
// guard (false, or a function of the state that is true while the window shows a decision button)
import { runNeeds, waits } from './types.ts';
import type { ModDef, ModInfo, State } from './types.ts';

export interface WinDef {
  id: string; title: string; color: string; icon: string; src: string;
  x: number; y: number; w: number; h: number;
  start: 'open' | 'min' | 'closed';
  can: string[];
  guard: false | ((s: State) => boolean);
  kind?: 'tile' | 'panel' | 'baker' | 'term';  // absent means a window; a tile, the panel and the Baker widget have a shell DOM body (src '', can [])
  mod?: string;   // set on a widget window: the mod whose widget frame is its body
  app?: string; page?: string;   // a window of an app (apps.ts): the app, and which of its pages is the body
  setup?: true;   // its bar has a [...] that sets it up (a widget of the owner's, widgets.ts)
  rock?: true;    // the creatures always pass behind it, not only while the owner works
  edge?: 'r' | 'b' | 'rb';  // the default frame keeps its gap to the right and/or bottom edge of the desk (see anchor in wm-core)
}

export const registry: WinDef[] = [
  // the space panel: the shell builds its body (space-panel.ts). Its frame is the default; the shell sizes it to the free desk on first open. Guarded while a decision of the open space waits.
  { id: 'space',    kind: 'panel', title: 'Space', color: 'blue', icon: 'space', src: '', x: 300, y: 40, w: 900, h: 640, start: 'closed', can: [], guard: (s) => { const sp = s.scope.space || s.threads.find((t) => t.id === s.current)?.space; return !!sp && (s.approvals.some((a) => s.threads.find((t) => t.id === a.thread)?.space === sp) || runNeeds(s).some((r) => r.space === sp)); } },
  { id: 'needs',    title: 'Needs You', color: 'red',     icon: 'needs',    src: 'windows/needs.html',    x: 1106, y: 26,  w: 300, h: 190, start: 'open', edge: 'r', can: ['approve', 'nav', 'run'], guard: (s) => waits(s) > 0 },
  // the owner's tickets: only on a desk whose server has them (live.ts)
  { id: 'today',    title: 'Today',     color: 'lcyan',   icon: 'today',    src: 'windows/today.html',    x: 300,  y: 90,  w: 470, h: 520, start: 'closed', can: ['nav', 'ticket.start'], guard: false, rock: true },
  { id: 'jobs',     title: 'Jobs',      color: 'green',   icon: 'jobs',     src: 'windows/jobs.html',     x: 320,  y: 60,  w: 1100, h: 720, start: 'closed', edge: 'r', can: [], guard: false },
  { id: 'toolkit',  title: 'Toolkit',   color: 'lblue',   icon: 'toolkit',  src: 'windows/toolkit.html',  x: 340,  y: 80,  w: 720, h: 520, start: 'closed', can: [], guard: false },
  // own keys: which projects use one and whether it works. The key itself is entered in a window of the app, never here (desk/key-app.mjs)
  { id: 'keys',     title: 'Keys',      color: 'yellow',  icon: 'keys',     src: 'windows/keys.html',     x: 360,  y: 100, w: 440, h: 420, start: 'closed', can: ['keys.app'], guard: false },
  { id: 'machines', title: 'Machines',  color: 'brown',   icon: 'machines', src: 'windows/machines.html', x: 1106, y: 244, w: 300, h: 176, start: 'open', edge: 'r', can: ['nav'], guard: false },
  { id: 'mods',     title: 'Mods',      color: 'magenta', icon: 'mods',     src: 'windows/mods.html',     x: 1106, y: 422, w: 300, h: 260, start: 'open', edge: 'r', can: ['mod.set', 'mod.grant', 'mod.add', 'mod.remove', 'apps', 'keys.app', 'made', 'preset'], guard: false },
  { id: 'map',      title: 'Map',       color: 'lcyan',   icon: 'map',      src: 'windows/map.html',      x: 300,  y: 90,  w: 760, h: 520, start: 'min',  can: ['nav'], guard: false },
  // every agent and what it holds. It shows the answer buttons of the one that is chosen, so it is guarded while any waits
  { id: 'agents',   title: 'Agents',    color: 'lcyan',   icon: 'threads',  src: 'windows/agents.html',   x: 60,   y: 60,  w: 1500, h: 760, start: 'closed', can: ['approve', 'nav', 'agent.tell', 'agent.stop', 'space.open'], guard: (s) => s.approvals.length > 0 },
  { id: 'terminal', title: 'Terminal',  color: 'black',   icon: 'terminal', src: 'windows/terminal.html', x: 360,  y: 380, w: 620, h: 300, start: 'min',  can: ['wm'], guard: false },
  { id: 'docs',     title: 'Docs',      color: 'blue',    icon: 'docs',     src: 'windows/docs.html',     x: 260,  y: 40,  w: 1000, h: 720, start: 'closed', can: ['doc.give', 'doc.move'], guard: false, rock: true },
  { id: 'sheets',   title: 'Sheets',    color: 'green',   icon: 'sheets',   src: 'windows/sheets.html',   x: 280,  y: 60,  w: 1000, h: 720, start: 'closed', can: ['sheet.give', 'sheet.move'], guard: false, rock: true },
  { id: 'data',     title: 'Data',      color: 'cyan',    icon: 'data',     src: 'windows/data.html',     x: 260,  y: 70,  w: 1040, h: 720, start: 'closed', can: ['data.give', 'data.move', 'data.sheet'], guard: false, rock: true },
  { id: 'boards',   title: 'Whiteboard', color: 'red',    icon: 'boards',   src: 'windows/boards.html',   x: 240,  y: 50,  w: 1080, h: 740, start: 'closed', can: ['board.give', 'board.move'], guard: false, rock: true },
  { id: 'slides',   title: 'Slides',    color: 'lmagenta', icon: 'slides',  src: 'windows/slides.html',   x: 220,  y: 40,  w: 1120, h: 740, start: 'closed', can: ['slide.give', 'slide.move'], guard: false, rock: true },
  { id: 'solids',   title: '3D',        color: 'brown',  icon: 'solids',  src: 'windows/solids.html',   x: 200,  y: 30,  w: 1160, h: 760, start: 'closed', can: ['model.give', 'model.move'], guard: false, rock: true },
  { id: 'designs',  title: 'Design',    color: 'magenta', icon: 'designs', src: 'windows/designs.html',  x: 180,  y: 30,  w: 1200, h: 780, start: 'closed', can: ['design.give', 'design.move'], guard: false, rock: true },
  { id: 'notepad',  title: 'Notepad',   color: 'lmagenta', icon: 'notepad',  src: 'windows/notepad.html',  x: 420,  y: 110, w: 720, h: 460, start: 'min',  can: ['note.out'], guard: false },
  // the Baker widget (baker-pane.ts): the shell builds its body. Its chip opens and shuts it where it sits now (docked, floating, or its own app window).
  { id: 'baker',    kind: 'baker', title: 'Baker', color: 'yellow', icon: 'baker', src: '', x: 600, y: 60, w: 420, h: 560, start: 'min', can: [], guard: false },
  // tiles: the body is built by the shell (tiles.ts), no page and no messages
  { id: 'sonar',    kind: 'tile', title: 'Sonar',    color: 'green',   icon: 'sonar',    src: '', x: 300,  y: 40,  w: 270, h: 112, start: 'open',   can: [], guard: false },
  { id: 'bomb',     kind: 'tile', title: 'Bomb',     color: 'black',   icon: 'bomb',     src: '', x: 326,  y: 690, w: 150, h: 176, start: 'open', edge: 'b',   can: [], guard: false },
  { id: 'scenes',   kind: 'tile', title: 'Scenes',   color: 'lblue',   icon: 'scenes',   src: '', x: 320,  y: 280, w: 684, h: 580, start: 'closed', edge: 'b', can: [], guard: false },
  { id: 'urchins',  kind: 'tile', title: 'Urchins',  color: 'magenta', icon: 'urchins',  src: '', x: 826,  y: 690, w: 250, h: 290, start: 'closed', edge: 'b', can: [], guard: false },
  { id: 'status',   kind: 'tile', title: 'Status',   color: 'green',   icon: 'status',   src: '', x: 1106, y: 700, w: 300, h: 170, start: 'closed', edge: 'rb', can: [], guard: false },
  { id: 'crawler',  kind: 'tile', title: 'Crawler',  color: 'lgreen',  icon: 'crawler',  src: '', x: 810,  y: 26,  w: 280, h: 220, start: 'closed', edge: 'r', can: [], guard: false },
];

// Built-in mods. Widget windows are made from these at run time and never appear in `registry`.
export const mods: ModDef[] = [
  { id: 'creature', title: 'crawler', icon: 'spider', overlay: ['mods/lib/creature-core.ts', 'mods/creature/overlay.ts'], widget: ['mods/lib/creature-core.ts', 'mods/creature/widget.ts'], color: 'lgreen', w: 320, h: 360, wants: ['desk', 'storage'], on: false },
  { id: 'spider',   title: 'spider',  icon: 'spider', overlay: ['mods/spider.ts'], wants: [], on: false },
  { id: 'fish',     title: 'fish',    icon: 'fish',   overlay: ['mods/fish.ts'],   wants: ['feed'], on: false },
];

// The window of a mod that has a widget. n staggers the default frame.
export function widgetWin(info: Pick<ModInfo, 'id' | 'title' | 'icon'>, n: number): WinDef {
  const d = mods.find((m) => m.id === info.id);
  return {
    id: `w:${info.id}`, mod: info.id, title: info.title, color: d?.color ?? 'lmagenta', icon: info.icon, src: '',
    x: 640 + (n % 6) * 28, y: 90 + (n % 6) * 28, w: d?.w ?? 320, h: d?.h ?? 300,
    start: 'min', can: [], guard: false,
  };
}
