import { connect, on, send, el } from './window.ts';

const log = el('div', { id: 'log', role: 'log', 'aria-live': 'polite' });
const input = el('input', { type: 'text', 'aria-label': 'Command', spellcheck: false, autocomplete: 'off' });
const add = (text: string, cls?: string) => {
  log.append(el('div', { class: cls }, text));
  log.scrollTop = log.scrollHeight;
};

on('wm.out', (m) => { for (const l of m.lines as unknown[]) add(String(l)); });

document.body.append(log, el('form', {
  class: 'pr',
  onsubmit: (e) => {
    e.preventDefault();
    const line = input.value;
    input.value = '';
    if (!line.trim()) return;
    add(`bakery> ${line}`, 'echo');
    send({ t: 'wm', line });
  },
}, el('span', null, 'bakery>'), input));
document.addEventListener('click', () => input.focus({ preventScroll: true }));

add('type help');
connect();
input.focus({ preventScroll: true });
