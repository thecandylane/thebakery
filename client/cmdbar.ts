// The ⌘K bar: a centred glass bar over the desk or a project window. Typing narrows the action list by title words; Enter runs an action, or opens
// its arguments in the bar first (kit pills for picks, a field for words). The last row, Ask Baker, hands the typed words to the Baker widget.
// ⇧⌘ plus the letter of an action that has one runs it from anywhere. Every run goes through actions.ts, so it is logged once.
import { actions, find, keycap, match, run } from './actions.ts';
import type { Action, Args, Arg, Opt } from './actions.ts';
import { pill } from './kit.ts';
import type { Pill } from './kit.ts';
import { h } from './tiles.ts';
import { pixelIcon } from './icons.ts';
import { glyph } from './baker-pane.ts';

// keys: the same ⌘K and ⇧⌘ handling for a keydown the document never hears (a desk window's page)
export interface Bar { open(id?: string, preset?: Args): void;   // preset: answers filled in before the person sees the form
  close(): void; isOpen(): boolean; keys(e: KeyboardEvent): void }
export interface BarDeps { ask?(text: string): void }   // absent: no Ask Baker row (nothing to hand the words to)

export function createBar(deps: BarDeps = {}): Bar {
  const input = h('input', { class: 'cb-input', type: 'text', 'aria-label': 'Find an action', spellcheck: 'false', autocomplete: 'off', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'cb-rows' });
  const title = h('b', { class: 'cb-title', hidden: '' });
  const top = h('div', { class: 'cb-in' }, pixelIcon('baker', 2), input, title, h('span', { class: 'cb-kbd' }, '⌘K'));
  const rows = h('div', { class: 'cb-rows', id: 'cb-rows', role: 'listbox', 'aria-label': 'Actions' });
  const form = h('div', { class: 'cb-form', hidden: '' });
  const box = h('div', { class: 'cb-box', role: 'dialog', 'aria-label': 'Actions' }, top, rows, form);
  const root = h('div', { class: 'cb', hidden: '' }, box);
  document.body.append(root);

  let shown = false, sel = 0, list: Action[] = [], back: HTMLElement | null = null, current: Action | null = null, vals: Args = {}, token = 0;
  const askable = () => !!deps.ask;
  const ask = (text: string) => { close(); deps.ask?.(text.trim()); };

  function paint() {
    list = match(actions(), input.value);
    sel = Math.min(sel, Math.max(0, list.length - (askable() ? 0 : 1)));
    const row = (key: string, text: string, g: SVGSVGElement, cap: string, i: number, act: () => void) => {
      const b = h('button', { class: 'cb-row', type: 'button', role: 'option', id: `cb-o${i}`, 'data-key': key, 'aria-selected': String(i === sel), tabindex: '-1' }, g, h('span', { class: 'cb-t' }, text), h('span', { class: 'cb-kbd' }, cap));
      b.addEventListener('click', act);
      return b;
    };
    rows.replaceChildren(
      ...list.map((a, i) => row(a.id, a.title, glyph(a.id), a.key ? keycap(a.key) : '', i, () => choose(a))),
      ...(askable() ? [row('ask', 'Ask Baker', pixelIcon('baker', 2), '⏎', list.length, () => ask(input.value))] : []),
    );
    input.setAttribute('aria-activedescendant', rows.children.length ? `cb-o${sel}` : '');
  }

  function choose(a: Action, preset: Args = {}) {
    if (a.args.length) { void edit(a, preset); return; }
    close();
    void run(a.id, {}, 'you');
  }

  // The arguments, inline: a pill for each pick, a field for each text. A pick's options may depend on the ones before it, so they are asked again as it changes.
  async function edit(a: Action, preset: Args = {}) {
    const mine = ++token;
    current = a; vals = { ...preset };
    rows.hidden = true; form.hidden = false; input.hidden = true; title.hidden = false;
    title.textContent = a.title;
    const go = h('button', { class: 'k-btn go sm', type: 'button', 'data-key': 'run' }, 'Run ⏎');
    const ready = () => a.args.every((x) => !x.required || !(x.if?.(vals) ?? true) || !!vals[x.name]?.trim());
    const check = () => { (go as HTMLButtonElement).disabled = !ready(); };
    const fire = () => { if (!ready()) return; const id = a.id, v = Object.fromEntries(Object.entries(vals).filter(([, x]) => x)); close(); void run(id, v, 'you'); };   // an answer left empty, or hidden, is not sent
    const controls: { arg: Arg; pill?: Pill; field?: HTMLInputElement; line?: HTMLElement }[] = a.args.map((arg) => ({ arg }));
    const fill = async (from: number) => {
      for (let i = from; i < controls.length; i++) {
        const c = controls[i]!, on = c.arg.if?.(vals) ?? true;
        if (c.line) c.line.hidden = !on;
        if (!on) { vals[c.arg.name] = ''; if (c.field) c.field.value = ''; continue; }
        if (!c.pill) continue;
        const opts: Opt[] = (await c.arg.options?.(vals)) ?? [];
        if (mine !== token) return;
        const want = from === 0 ? preset[c.arg.name] : undefined;
        const one = want && opts.some((o) => o.value === want) ? want : opts.length === 1 || (c.arg.pre && opts.length) ? opts[0]!.value : '';
        vals[c.arg.name] = one;
        c.pill.set(opts.map((o) => [o.value, o.label] as const), one, 'Choose');
      }
      check();
    };
    const lines = controls.map((c, i) => {
      if (c.arg.kind === 'pick') {
        c.pill = pill(`cb-${c.arg.name}`, c.arg.label, (v) => { vals[c.arg.name] = v; void fill(i + 1); check(); });
      } else {
        c.field = h('input', { class: 'cb-field', type: 'text', 'aria-label': c.arg.label, spellcheck: 'false', autocomplete: 'off', 'data-arg': c.arg.name });
        c.field.value = preset[c.arg.name] ?? '';
        c.field.addEventListener('input', () => { vals[c.arg.name] = c.field!.value; check(); });
        c.field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fire(); } });
      }
      c.line = h('div', { class: 'cb-f' }, h('span', { class: 'cb-l' }, c.arg.label), (c.pill?.el ?? c.field)!);
      return c.line;
    });
    go.addEventListener('click', fire);
    form.replaceChildren(...lines, h('div', { class: 'cb-ft' }, go));
    check();
    await fill(0);
    if (mine !== token) return;
    const next = controls.find((c) => !c.line?.hidden && (c.field || !vals[c.arg.name]));   // the first field, or the first pick still to choose
    (next?.field ?? next?.pill?.el ?? go).focus({ preventScroll: true });
  }

  function open(id?: string, preset?: Args) {
    if (shown) return;
    shown = true;
    back = document.activeElement as HTMLElement | null;
    root.hidden = false;
    input.value = ''; sel = 0; token++;
    rows.hidden = false; form.hidden = true; input.hidden = false; title.hidden = true;
    paint();
    const a = id ? find(id) : undefined;
    if (a && actions().includes(a)) { choose(a, preset); return; }   // an action with arguments is its form; one without runs and closes
    input.focus({ preventScroll: true });
  }
  function close() {
    if (!shown) return;
    shown = false; token++; current = null;
    root.hidden = true;
    const b = back; back = null;
    if (b?.isConnected) b.focus({ preventScroll: true });
  }

  input.addEventListener('input', () => { sel = 0; paint(); });
  root.addEventListener('pointerdown', (e) => { if (e.target === root) close(); });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (current) return;
    const n = list.length + (askable() ? 1 : 0);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n) { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; paint(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.metaKey && askable()) ask(input.value);
      else if (sel < list.length) choose(list[sel]!);
      else if (askable()) ask(input.value);
    }
  });

  // ⌘K opens and shuts; ⇧⌘ and a letter runs an action that has one
  const keys = (e: KeyboardEvent) => {
    if (!e.metaKey || e.altKey) return;
    const k = e.key.length === 1 ? e.key.toUpperCase() : '';
    if (k === 'K' && !e.shiftKey) { e.preventDefault(); if (shown) close(); else open(); return; }
    if (!e.shiftKey || shown) return;
    const a = actions().find((x) => x.key === k);
    if (a) { e.preventDefault(); open(a.id); }
  };
  document.addEventListener('keydown', keys, true);

  return { open, close, isOpen: () => shown, keys };
}
