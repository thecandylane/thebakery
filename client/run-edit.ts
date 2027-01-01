// The editor of a project's workflow, inside the run pane. Add, remove and move steps; pick program, model and effort.
// Called by client/run-pane.ts form() when the owner presses Edit. No other file draws this editor.
// Reads RecipeStep[] { id, kind, name, who?, words?, command? } and KindInfo from /live/kinds.
// whyNot is the same rule as flows/recipe.ts: a list that cannot work is not saved. Builders side by side are not offered.
import { h } from './tiles.ts';
import { pill } from './kit.ts';
import { bake } from './bake-icons.ts';
import { runtimeName } from './store.ts';
import type { Kind, RecipeStep, Who } from '../flows/types.ts';
import { STEPS, whyNot } from './run-view.ts';
export { STEPS as SHIP, whyNot };

export interface KindInfo { runtime: string; label?: string; models?: string[]; names?: Record<string, string>; efforts?: Record<string, { list: [string, string][]; now?: string }> }

// Each kind: its word and its picture. You and Commit are always last, so their rows only say the word.
const KIND: Record<Kind, [string, string]> = { plan: ['Plan', 'file'], build: ['Build', 'box'], check: ['Check', 'term'], review: ['Review', 'find'], you: ['You', 'edit'], commit: ['Commit', 'branch'] };
const nid = (kind: Kind, list: RecipeStep[]): string => {
  const base = kind === 'check' ? 'test' : kind;
  if (!list.some((s) => s.id === base)) return base;
  for (let n = 2; n < 20; n++) { const id = `${base}${n}`; if (!list.some((s) => s.id === id)) return id; }
  return `${base}${Date.now().toString(36).slice(-4)}`;
};

export function editor(o: {
  list: RecipeStep[];
  kinds: KindInfo[];
  who: { build: string; review: string };
  save(list: RecipeStep[]): void;
  ship(): void;
  cancel(): void;
}): HTMLElement {
  let list = o.list.map((s) => ({ ...s, ...(s.who ? { who: { ...s.who } } : {}) }));
  const box = h('div', { class: 'fl-ed' });
  const why = h('div', { class: 'fl-why bad', hidden: '' });
  const rows = h('div', { class: 'fl-eds' });
  const paintWhy = () => { const bad = whyNot(list); why.hidden = !bad; why.textContent = bad; save.toggleAttribute('disabled', !!bad); };
  const paint = () => { paintWhy(); rows.replaceChildren(...list.map((s, i) => row(s, i))); };
  const whoOf = (s: RecipeStep): Who => s.who ?? { runtime: s.kind === 'review' ? o.who.review : o.who.build, model: '', mode: '', effort: '' };
  const btn = (k: string, label: string, act: () => void) => { const b = h('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': k }, label); b.addEventListener('click', act); return b; };
  const icon = (k: string, label: string, art: string, cls: string, act: () => void) => { const b = h('button', { class: cls, type: 'button', title: label, 'aria-label': label, 'data-k': k }, art ? bake(art, 1) : '×'); b.addEventListener('click', act); return b; };
  const row = (s: RecipeStep, i: number): HTMLElement => {
    const [word, art] = KIND[s.kind], bits: (Node | string)[] = [h('span', { class: 'fl-k', role: 'img', title: word, 'aria-label': word }, bake(art))];
    if (s.kind === 'you' || s.kind === 'commit') return h('div', { class: 'fl-er' }, ...bits, h('span', { class: 'fl-fix' }, word));
    const name = h('input', { class: 'k-find sm fl-nm', value: s.name, maxlength: '40', 'aria-label': 'Name', 'data-k': `ed-name-${s.id}` }) as HTMLInputElement;
    name.addEventListener('input', () => { s.name = name.value; paintWhy(); });
    bits.push(name);
    if (s.kind !== 'check') {
      const w = whoOf(s); s.who = w;
      const prog = pill(`ed-rt-${s.id}`, 'Program', (v) => { w.runtime = v; w.model = ''; w.effort = ''; paint(); });
      const model = pill(`ed-md-${s.id}`, 'Model', (v) => { w.model = v; w.effort = ''; paint(); });
      const effort = pill(`ed-ef-${s.id}`, 'Effort', (v) => { w.effort = v; });
      const k = o.kinds.find((x) => x.runtime === w.runtime);
      prog.set(o.kinds.map((x) => [x.runtime, runtimeName(x.runtime)] as const), w.runtime, 'None');
      model.set((k?.models ?? []).map((m) => [m, k?.names?.[m] ?? m] as const), w.model, 'Any');
      effort.set(k?.efforts?.[w.model]?.list ?? [], w.effort, 'Any');
      bits.push(prog.el, model.el, effort.el);
    } else {
      const cmd = h('input', { class: 'k-find sm fl-cmd', value: s.command ?? '', maxlength: '2000', 'aria-label': 'Command', placeholder: 'Command', 'data-k': `ed-cmd-${s.id}` }) as HTMLInputElement;
      cmd.addEventListener('input', () => { s.command = cmd.value; paintWhy(); });
      bits.push(cmd);
    }
    const up = icon(`ed-up-${s.id}`, 'Up', 'back', 'k-btn ghost sm fl-up', () => { [list[i - 1], list[i]] = [list[i]!, list[i - 1]!]; paint(); });
    const down = icon(`ed-dn-${s.id}`, 'Down', 'back', 'k-btn ghost sm fl-dn', () => { [list[i + 1], list[i]] = [list[i]!, list[i + 1]!]; paint(); });
    const rm = icon(`ed-rm-${s.id}`, 'Remove', '', 'k-x', () => { list = list.filter((x) => x.id !== s.id); paint(); });
    up.toggleAttribute('disabled', i === 0);
    down.toggleAttribute('disabled', list[i + 1]?.kind === 'you' || i === list.length - 1);
    if (s.kind === 'build') rm.style.visibility = 'hidden';   // one builder, always: its place stays so the arrows line up
    return h('div', { class: 'fl-er' }, ...bits, h('span', { class: 'fl-mv' }, up, down, rm));
  };
  const save = h('button', { class: 'k-btn go sm', type: 'button', 'data-k': 'ed-save' }, 'Save');
  save.addEventListener('click', () => { const bad = whyNot(list); if (bad) { why.hidden = false; why.textContent = bad; return; } o.save(list); });
  const ship = h('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': 'ed-ship' }, 'Ship');
  ship.addEventListener('click', () => o.ship());
  const cancel = h('button', { class: 'k-btn ghost sm', type: 'button', 'data-k': 'ed-no' }, 'Cancel');
  cancel.addEventListener('click', () => o.cancel());
  const add = (kind: Kind) => {
    const at = list.findIndex((s) => s.kind === 'you');
    const step: RecipeStep = { id: nid(kind, list), kind, name: kind === 'plan' ? 'Plan' : kind === 'check' ? 'Test' : 'Review', ...(kind === 'check' ? { command: '' } : { who: { runtime: kind === 'review' ? o.who.review : o.who.build, model: '', mode: '', effort: '' } }) };
    list.splice(at < 0 ? list.length : at, 0, step); paint();
  };
  box.append(h('div', { class: 'fl-hd' }, 'Steps', h('span', { class: 'grow' }), ...(['plan', 'check', 'review'] as const).map((k) => { const b = btn(`ed-add-${k}`, KIND[k][0], () => add(k)); b.prepend(bake('plus', 1)); return b; })), rows, why, h('div', { class: 'fl-end' }, ship, cancel, save));
  paint();
  return box;
}

export const copyOf = (list: RecipeStep[] | undefined): RecipeStep[] => (list?.length ? list : STEPS).map((s) => ({ ...s, ...(s.who ? { who: { ...s.who } } : {}) }));
