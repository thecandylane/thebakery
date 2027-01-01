// A chat without a project that nobody wrote to yet: a message box and nothing to choose. The first message starts it (live.ts, chat); words not sent outlive the page.
import { bake } from './bake-icons.ts';
import { h, onPhone } from './el.ts';
import { unsent } from './unsent.ts';

const words = unsent('new');
interface Said { ok: boolean; data?: { id: string }; error?: string }
// key: where the words are kept. began: it is there; not called when the owner closed this meanwhile (it stands in Recents). start: what sends the words, when that is not a chat without a project.
export function newChat(key: string, began: (id: string) => void, start: (text: string) => Promise<Said> = (text) => (globalThis as any).bakery.agents.chat(text)) {
  const phone = onPhone(), ta = h('textarea', { class: 'ta', rows: '1', maxlength: '100000', 'aria-label': 'Message', placeholder: 'Message', 'data-k': 'message' }) as HTMLTextAreaElement, err = h('div', { class: 'cerr', role: 'alert', hidden: '' });
  const go = h('button', { class: 'cb-i go', type: 'button', 'data-k': 'send', title: 'Send', 'aria-label': 'Send' }, bake('send'));
  const el = h('div', { class: 'apane fresh' }, h('div', { class: 'alog' }), h('div', { class: 'comp live' }, ta, err, h('div', { class: 'crow' }, h('span', { class: 'grow' }), go)));
  let busy = false, gone = false;
  const ready = () => { go.toggleAttribute('disabled', busy || !ta.value.trim()); ta.toggleAttribute('readonly', busy); };
  const say = (why: string) => { err.hidden = !why; err.textContent = why; };
  const send = async () => {
    const text = ta.value.trim();
    if (busy || !text) return;
    busy = true; say(''); ready();
    const r = await start(text).catch((): Said => ({ ok: false }));
    busy = false; ready();
    if (!r.ok || !r.data) { say(r.error ?? 'It did not start'); return; }
    if (words.get(key)?.trim() === text) words.delete(key);
    if (!gone) began(r.data.id);
  };
  ta.value = words.get(key) ?? ''; ready();
  ta.addEventListener('input', () => { words.set(key, ta.value); say(''); ready(); });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !phone) { e.preventDefault(); void send(); } });   // a phone's return is a new line
  go.addEventListener('click', () => { void send(); });
  return { el, head: [] as Node[], focus: () => ta.focus({ preventScroll: true }), dispose: () => { gone = true; } };
}
