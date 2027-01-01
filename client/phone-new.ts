// A new chat on the phone: a message box. It has no project unless the owner picks one; then the program can be picked too.
import { h } from './el.ts';
import { bakerId } from './live.ts';
import { newChat } from './new-chat.ts';
import { byMachine } from './phone-order.ts';
import type { Screen, Ui } from './phone-parts.ts';
import { getState } from './store.ts';
import { HOME } from './types.ts';
import type { State } from './types.ts';

interface Said { ok: boolean; data?: any; error?: string }
const agents = (): { runtimes(machine?: string): Promise<Said>; create(o: { project: string; runtime: string; text: string }): Promise<Said>; chat(text: string): Promise<Said> } => (globalThis as any).bakery.agents;
// asked: the project it was opened from, '' for none. began: it is there.
export function newScreen(ui: Ui, asked: string, began: (id: string) => void): Screen {
  const project = h('select', { class: 'k-find ph-in', 'data-k': 'project' }) as HTMLSelectElement, program = h('select', { class: 'k-find ph-in', 'data-k': 'program' }) as HTMLSelectElement, by = h('label', { hidden: '' }, 'Program', program);
  const chat = newChat('phone', began, async (text) => {
    if (!project.value) return agents().chat(text);
    return program.value ? agents().create({ project: project.value, runtime: program.value, text }) : { ok: false, error: getState().machines.find((m) => m.id === machine())?.online === false ? 'That machine is away' : 'No agent program answered' };
  });
  const el = h('div', { class: 'ph-page deep' }, ui.head('New chat', ''), h('div', { class: 'ph-form ph-body' }, h('label', {}, 'Project', project), by), h('div', { class: 'ph-box ph-new' }, chat.el));
  const machine = () => getState().projects.find((x) => x.id === project.value)?.machine ?? HOME;
  let listed = '', turn = 0;
  // the programs of the machine the project is on
  async function programs() {
    const mine = ++turn, of = project.value;
    program.replaceChildren(); by.hidden = !of;
    if (!of) return;
    const r = await agents().runtimes(machine()).catch((): Said => ({ ok: false })), l = Array.isArray(r.data) ? r.data as { runtime: string; label?: string }[] : [];
    if (mine !== turn) return;
    program.replaceChildren(...l.map((k) => h('option', { value: k.runtime }, k.label ?? k.runtime)));
    if (l.some((k) => k.runtime === 'claude')) program.value = 'claude';
  }
  project.addEventListener('change', () => { void programs(); });
  function draw(s: State) {
    const l = byMachine(s, [], bakerId()).flatMap((m) => m.projects.map((p) => ({ id: p.id, name: `${p.title} · ${m.title}` }))), sig = JSON.stringify(l);
    if (sig === listed) return;
    const had = listed ? project.value : asked;
    listed = sig; project.replaceChildren(...[{ id: '', name: 'No project' }, ...l].map((p) => h('option', { value: p.id }, p.name)));
    project.value = l.some((p) => p.id === had) ? had : ''; void programs();
  }
  return { el, draw, dispose: chat.dispose };
}
