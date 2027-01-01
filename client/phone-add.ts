// Another machine in this list: its own Bakery lets this phone in, with a code from its screen. The machine this app comes from learns its name, never the key.
import { h } from './el.ts';
import { add, others, waiting } from './phone-doors.ts';

export function addScreen({ head, back }: { head(title: string, sub: string): HTMLElement; back(): void }, tag: string, push?: { added?(tag: string): Promise<string> }) {
  const next = waiting(), name = h('input', { class: 'k-find ph-in', 'data-k': 'door-name', placeholder: 'Name in Tailscale', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false' }), code = h('input', { class: 'k-find ph-in', 'data-k': 'door-code', maxlength: '9', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  const err = h('div', { class: 'cerr', role: 'alert', hidden: '' }), b = h('button', { class: 'k-btn go ph-go', type: 'submit', 'data-k': 'door-add' }, 'Add');
  const form = h('form', { class: 'ph-body ph-form' }, h('label', {}, 'Machine', name), h('label', {}, 'Code', code), err, b), el = h('div', { class: 'ph-page' }, head('Add machine', ''), form);
  name.value = next ? new URL(next.origin).hostname.split('.')[0]! : tag; code.value = next?.code ?? '';
  let busy = false, gone = false;
  const ready = () => { b.toggleAttribute('disabled', busy || !name.value.trim() || code.value.replace(/[^A-Za-z0-9]/g, '').length !== 8); b.textContent = busy ? 'Adding' : 'Add'; };
  const send = () => {
    busy = true; err.hidden = true; ready();
    const before = new Set(others().map((o) => o.tag));
    void add(name.value, code.value).then((why) => {
      busy = false; ready();
      if (why) { err.hidden = false; err.textContent = why; code.value = ''; ready(); return; }
      const fresh = others().find((o) => !before.has(o.tag))?.tag ?? tag; if (fresh) void push?.added?.(fresh);
      if (!gone) back();
    });
  };
  for (const f of [name, code]) f.addEventListener('input', ready);
  form.addEventListener('submit', (e) => { e.preventDefault(); if (!b.hasAttribute('disabled')) send(); });
  ready(); if (next) send();   // the page was loaded anew in the middle of it
  return { el, draw() {}, dispose() { gone = true; } };
}
