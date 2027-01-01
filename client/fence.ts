// The fence of a space, on screen (desk/fence.ts): the label in the bar of a chat and of a terminal that says how it runs, and the Fence pane of a space.
//   setFences(agents)         live.ts, each time the list comes
//   chatFence(id)             a chat's label; it repaints itself, and dispose() takes it off
//   shellFence(level)         a terminal's: how that shell was started, which never changes while it runs
//   fencePane(sp)             the pane: open or fenced, the doors, what it stops, the folders it may also write in
// A press on a label opens the pane ('desk-fence', space-panel.ts). Where the machine has no fence nothing is said in any bar.
import { h } from './el.ts';
import { bake } from './bake-icons.ts';
import { toggleBar } from './kit.ts';
import type { Piece } from './edit-pane.ts';
import type { Space } from './types.ts';
import { post } from './live-bridge.ts';
import { getState } from './store.ts';
import { appName } from './web-pane.ts';

export type Fence = 'in' | 'out' | 'open' | 'ready' | 'door' | 'down' | '';
const SAY: Record<Exclude<Fence, ''>, [string, string, string]> = {   // the label, its look, the tip
  in: ['Locked in', 'good', 'Runs in the fence: it cannot approve itself'], out: ['Not locked in', 'warn', 'The space is fenced; this one takes a restart'], open: ['Open', '', 'No fence: it can approve itself'],
  ready: ['Fenced', 'good', 'Starts in the fence'], door: ['Door open', 'bad', 'Not started: a door was open'], down: ['Fence down', 'bad', 'Not started: the fence does not run'],
};
const show = () => document.dispatchEvent(new CustomEvent('desk-fence'));
function fill(b: HTMLElement, f: Fence) {
  b.hidden = !f; if (!f) return;
  const [text, look, tip] = SAY[f], shut = f === 'in' || f === 'ready';
  b.className = `fn-l ${look}`; b.title = tip; b.setAttribute('aria-label', `${text}. Fence`); b.dataset.fence = f;
  b.replaceChildren(bake(shut ? 'lock' : 'open', 1.6), h('span', {}, text));
}
const label = (): HTMLElement => { const b = h('button', { class: 'fn-l', type: 'button', 'data-k': 'fence' }); b.addEventListener('click', show); return b; };

const now = new Map<string, Fence>(), all = new Set<() => void>();
export function setFences(agents: { id: string; fence?: string }[]): void {
  let moved = false;
  for (const a of agents) { const f = (a.fence ?? '') as Fence; if ((now.get(a.id) ?? '') !== f) { now.set(a.id, f); moved = true; } }
  if (moved) for (const f of all) f();
}
export function chatFence(id: string): { el: HTMLElement; dispose(): void } {
  const el = label(), paint = () => fill(el, now.get(id) ?? '');
  paint(); all.add(paint);
  return { el, dispose: () => { all.delete(paint); } };
}
export function shellFence(level: string): HTMLElement | null {
  if (level !== 'fenced' && level !== 'open') return null;
  const el = label(); fill(el, level === 'fenced' ? 'in' : 'open'); el.dataset.k = 'tp-fence'; return el;
}

interface Door { id: string; what: string; shut: boolean; why: string }
interface State { can: boolean; set: boolean; down: boolean; far: boolean; machine: string; update?: boolean; bare?: string[]; reopen?: boolean; level?: 'open' | 'fenced'; root?: string; write?: string[]; idle: number; busy: number; at?: number; doors?: Door[]; error?: string; failed?: string;
  network?: { up: boolean; doors?: string[]; hosts?: { host: string; answer: string; everywhere?: boolean }[]; reached?: { chat: string; host: string; count: number; at: number; refused: boolean }[] };
  questions?: { id: string; chat: string; host: string }[];
}
const STOPS: [string, boolean][] = [['Write outside', true], ['Your keys', true], ['Approve itself', true], ['Read outside', false], ['Direct internet', true], ['Private network', true], ['Own sign-in', false], ['Allowed hosts', false], ['macOS faults', false]];   // Allowed hosts: what a program sends to a host the owner allowed (GitHub, npm, its model) is not looked at
const EVERY = 5000, seen = (el: HTMLElement) => el.isConnected && !document.hidden && (el.checkVisibility?.() ?? true);
const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function fencePane(sp: Space): Piece {
  const body = h('div', { class: 'fn' }), said = h('div', { class: 'fn-err', role: 'alert', hidden: '' });
  const again = h('button', { class: 'cb-i', type: 'button', 'data-k': 'fence-check', title: 'Try the doors', 'aria-label': 'Try the doors' }, bake('reload'));
  let s: State | null = null, busy = '', door = '', defaults = false, gone = false, sig = '', typed = '';
  const wrong = (t: string) => { said.hidden = !t; said.textContent = t; };
  const ask = async (op: string, more: object = {}) => {
    if (busy) return; busy = op; if (op !== 'get') { wrong(''); paint(); }
    const r = await post('fence', { id: sp.id, op, ...more }); if (gone) return;
    busy = ''; if (r.ok) { s = r.data; if (op === 'write') typed = ''; wrong(s!.failed ? `A chat did not restart: ${s!.failed}` : ''); } else wrong(r.error ?? 'It did not work');
    paint();
  };
  const btn = (k: string, text: string, look: string, f: () => void) => { const b = h('button', { class: `k-btn sm ${look}`, type: 'button', 'data-k': k, ...(busy ? { disabled: '' } : {}) }, text); b.addEventListener('click', f); return b; };
  const row = (text: string, ...kids: Node[]) => h('div', { class: 'fn-row' }, h('span', { class: 'n' }, text), ...kids);
  const head = (text: string, ...kids: Node[]) => h('div', { class: 'fn-hd' }, h('span', {}, text), ...kids);
  const pick = (host: NonNullable<NonNullable<State['network']>['hosts']>[number]) => {
    const local = host.answer === 'allow' || host.answer === 'refuse';
    const select = h('select', { class: 'k-sel', 'aria-label': host.host, 'data-k': 'gate-host-' + host.host, ...(busy ? { disabled: '' } : {}) },
      ...[['default', host.everywhere ? 'Everywhere' : host.answer === 'default-refuse' ? 'Refused by default' : 'Default'], ['allow', 'Allow'], ['refuse', 'Refuse']].map(([v, label]) => h('option', { value: v!, ...((local ? host.answer : 'default') === v ? { selected: '' } : {}) }, label!)));
    select.addEventListener('change', () => void ask('gate-set', { host: host.host, answer: select.value === 'default' ? 'forget' : select.value }));
    return row(host.host, ...(host.everywhere && local ? [h('span', { class: 'mut' }, 'Everywhere')] : []), select,
      ...(host.everywhere ? [btn('gate-forget-' + host.host, 'Forget', '', () => void ask('gate-set', { host: host.host, answer: 'forget-everywhere' }))] : []));
  };
  const many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
  function paint() {
    const next = JSON.stringify([s, busy, door, defaults]); if (next === sig) return; sig = next;
    const at = document.activeElement as HTMLElement | null, had = body.contains(at) ? at!.dataset.k : '';
    again.hidden = !s || s.level !== 'fenced' || s.down; again.toggleAttribute('disabled', !!busy);
    const out: Node[] = [];
    if (!s) out.push(row('Looking'));
    else if (!s.can && s.set) out.push(row(`No fence for ${s.machine}'s system yet`));
    else if (!s.set) out.push(row(s.can ? `No fence on ${s.machine}` : `No fence on ${s.machine} yet`, ...(s.can && !s.far ? [btn('fence-setup', busy === 'setup' ? 'Setting up' : 'Set up', 'go', () => void ask('setup'))] : [])));
    else {
      const off: Record<string, string> = busy || s.down ? { disabled: '' } : {};
      out.push(toggleBar('Fence', 'fence-', [['open', [bake('open', 1.6), 'Open'], off], ['fenced', [bake('lock', 1.6), 'Fenced'], off]] as const, s.level ?? '', (level) => { if (s!.level !== level) void ask('set', { level }); }).el);
      if (s.down) out.push(h('div', { class: 'fn-row bad' }, h('span', { class: 'n' }, 'The fence does not run'), ...(s.far ? [] : [btn('fence-setup', busy === 'setup' ? 'Setting up' : 'Set up', 'go', () => void ask('setup'))])));
      else if (s.bare?.length && s.far) out.push(row(`New: ${s.bare.join(', ')}`, h('span', { class: 'mut' }, `update on ${s.machine}`)));
      else if (s.update) out.push(row(s.bare?.length ? `New: ${s.bare.join(', ')}` : 'New version', btn('fence-setup', busy === 'setup' ? 'Updating' : 'Update', 'go', () => void ask('setup'))));
      if (s.reopen) out.push(row(`Reopen ${appName()} once`, h('span', { class: 'mut' }, 'locks the desk')));
      if (s.idle) out.push(row(`${many(s.idle, 'chat')} to restart`, btn('fence-restart', busy === 'restart' ? 'Restarting' : 'Restart', 'warn', () => void ask('restart'))));
      if (s.busy) out.push(row(`${many(s.busy, 'chat')} at work`, btn('fence-restart-busy', busy === 'restart' ? 'Restarting' : 'Stop and restart', 'stop', () => void ask('restart', { busy: true }))));
      if (s.level === 'fenced') {
        out.push(head('Network', h('b', { class: s.network?.up ? 'good' : 'bad' }, s.network?.up ? 'Gated' : 'Gate down')));
        for (const q of s.questions ?? []) out.push(row(q.host, h('div', { class: 'fn-answers' }, ...(['allow', 'everywhere', 'once', 'refuse'] as const).map((answer) => {
          const b = btn('gate-' + q.id + '-' + answer, answer[0]!.toUpperCase() + answer.slice(1), answer === 'refuse' ? 'stop' : 'go', () => void ask('gate-answer', { chat: q.chat, ask: q.id, answer }));
          if (answer === 'everywhere') b.title = 'Allow in every project on this machine';
          return b;
        }))));
        if (s.network?.hosts) {
          // what was asked, allowed or refused; the untouched defaults folded into one row
          const quiet = s.network.hosts.filter((x) => x.answer === 'default'), said = s.network.hosts.filter((x) => x.answer !== 'default');
          out.push(head('Hosts'));
          if (!said.length) out.push(row('No host asked yet'));
          const fold = h('button', { class: 'k-btn ghost fn-door', type: 'button', 'data-k': 'gate-defaults', 'aria-expanded': String(defaults) }, bake(defaults ? 'open' : 'lock', 1.6), h('span', { class: 'n' }, `Defaults ${quiet.length}`), h('b', { class: 'mut' }, defaults ? 'open' : 'shut'));
          fold.addEventListener('click', () => { defaults = !defaults; paint(); });
          out.push(...(s.network.doors ?? []).map((d) => row(d, h('span', { class: 'mut' }, 'omp model'))), ...said.map(pick), fold, ...(defaults ? quiet.map(pick) : []));   // omp's model door: open to omp alone
          out.push(head('Reached'));
          if (!s.network.reached?.length) out.push(row('No hosts reached'));
          else {
            const rows = [...s.network.reached].sort((a, b) => b.at - a.at), chats = [...new Set(rows.map((r) => r.chat))];
            for (const c of chats) {
              out.push(h('div', { class: 'fn-row mut' }, h('span', { class: 'n' }, getState().threads.find((t) => t.id === c)?.title ?? (c.length > 20 ? 'Ended chat' : c))));
              for (const r of rows.filter((x) => x.chat === c)) {
                const day = new Date(r.at).toDateString() === new Date().toDateString() ? time(r.at) : new Date(r.at).toLocaleDateString([], { month: 'short', day: 'numeric' });
                out.push(row(r.host, h('span', { class: 'mut' }, `${day} · ${r.count}×`), h('b', { class: r.refused ? 'bad' : 'good' }, r.refused ? 'no' : 'yes')));
              }
            }
          }
        }
        const trying = busy === 'check' || busy === 'set';
        if (s.error) out.push(h('div', { class: 'fn-row bad' }, h('span', { class: 'n' }, s.error)));
        if (s.doors) out.push(head('Doors', h('span', { class: 'mut' }, trying ? 'trying' : s.at ? time(s.at) : '')), h('div', { class: 'fn-doors' }, ...s.doors.map((d) => {
          const b = h('button', { class: 'k-btn ghost fn-door', type: 'button', 'data-k': `door-${d.id}`, 'aria-pressed': String(door === d.id) }, bake(d.shut ? 'lock' : 'open', 1.6), h('span', { class: 'n' }, d.id), h('b', { class: d.shut ? 'good' : 'bad' }, d.shut ? 'shut' : 'open'));
          b.addEventListener('click', () => { door = door === d.id ? '' : d.id; paint(); }); return b;
        })), ...s.doors.filter((d) => d.id === door).map((d) => h('div', { class: 'fn-row mut' }, `${d.what} · ${d.why}`)));
      } else out.push(row('Network', h('span', { class: 'mut' }, 'Open')), ...(s.network?.hosts ?? []).filter((host) => host.everywhere).map(pick));
      out.push(head('Stops'), h('div', { class: 'fn-stops' }, ...STOPS.map(([n, y]) => { const yes = y && s!.level === 'fenced'; return h('span', {}, h('span', { class: 'n' }, n), h('b', { class: yes ? 'good' : 'bad' }, yes ? 'yes' : 'no')); })));
      if (s.level === 'fenced') {
        const add = h('input', { class: 'k-find', type: 'text', placeholder: 'Add a folder', 'aria-label': 'Add a folder', 'data-k': 'fence-add', spellcheck: 'false', autocomplete: 'off' }) as HTMLInputElement; add.value = typed;
        add.addEventListener('input', () => { typed = add.value; }); add.addEventListener('keydown', (e) => { if (e.key === 'Enter' && add.value.trim()) { e.preventDefault(); void ask('write', { add: add.value }); } });
        out.push(head('May write'), row(s.root ?? ''), ...(s.write ?? []).map((p) => { const x = h('button', { class: 'k-x', type: 'button', 'aria-label': `Take ${p} back`, title: 'Take back', 'data-k': `fence-drop-${p}` }, '×'); x.addEventListener('click', () => void ask('write', { drop: p })); return row(p, x); }), add);
      }
    }
    body.replaceChildren(...out);
    if (had) (([...body.querySelectorAll('[data-k]')] as HTMLElement[]).find((e) => e.dataset.k === had))?.focus({ preventScroll: true });
  }
  again.addEventListener('click', () => void ask('check'));
  paint(); void ask('get');
  const beat = setInterval(() => { if (seen(body) && !busy) void ask('get'); }, EVERY);
  return { el: h('div', { class: 'fn-box' }, said, body), head: [again], focus: () => body.querySelector<HTMLElement>('[aria-checked="true"], button')?.focus({ preventScroll: true }), dispose() { gone = true; clearInterval(beat); } };
}
