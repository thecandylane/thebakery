// The Lab pane: the labs of the space's project — a closed network with practice targets, the findings a tester means to prove, what each run kept, and the scopes an outside run would need.
//   labPane(sp, elsewhere, name, named) -> Piece      elsewhere: the name of the space's machine when it is not this one; name: the lab shown last; named: told when another one is shown
// It asks the desk every second while something is under way, every five while it only stands there, and never while it is not on screen.
import { h } from './tiles.ts';
import { bake } from './bake-icons.ts';
import { pill, toggleBar } from './kit.ts';
import { openMenu } from './menu.ts';
import { hhmm, openUntil } from './units.ts';
import { post } from './live-bridge.ts';
import type { Res } from './live-bridge.ts';
import type { Piece } from './edit-pane.ts';
import type { Space } from './types.ts';
import type { Finding, LabNow, LabState, PracticeAccount, PracticeKind, Run, RunHead, Scope, Sev, TargetNow } from './lab-types.ts';
import { HTTPS_SEES, OUTSIDE_WHY } from './lab-types.ts';

const WORD = { none: 'No copy', stopped: 'Stopped', running: 'Running' } as const;
const KIND = { fence: 'Fence', run: 'Run', replay: 'Replay', outside: 'Outside' } as const;
const SEV: Sev[] = ['info', 'low', 'med', 'high', 'crit'];
const SEVNAME: Record<Sev, string> = { info: 'Info', low: 'Low', med: 'Medium', high: 'High', crit: 'Critical' };
const PRACTICE: Record<PracticeKind, string> = { wordpress: 'WordPress', crapi: 'crAPI', vampi: 'VAmPI' };
export const when = (iso: string, now = new Date()): string => { const d = new Date(iso); if (Number.isNaN(d.getTime())) return ''; const t = hhmm(d.getTime()); return d.toDateString() === now.toDateString() ? t : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${t}`; };
// What the last test says of the fence. A test whose files are not as they were says nothing.
export function fenceWord(l: Pick<LabNow, 'runs'>): { text: string; cls: string } {
  const r = l.runs.find((x) => x.kind === 'fence');
  if (!r) return { text: 'Not tested', cls: '' };
  if (r.kept) return { text: 'Test changed', cls: 'bad' };
  return r.ok ? { text: 'Fence held', cls: 'good' } : { text: 'Test failed', cls: 'bad' };
}
// Where a finding stands. Reproduced only when the proof words were in what came back. A clean run without them only ran.
export function findWord(f: Finding): { text: string; cls: string } {
  if (!f.last) return { text: 'Not replayed', cls: '' };
  if (f.last.over) return { text: 'Over time', cls: 'bad' };
  if (!f.last.ok) return { text: 'Replay failed', cls: 'bad' };
  if (!f.last.proved) return { text: 'Ran', cls: '' };
  return f.last.differs ? { text: 'Differs', cls: 'bad' } : { text: 'Reproduced', cls: 'good' };
}

export function labPane(sp: Space, elsewhere: string, name: string, named: (name: string) => void): Piece {
  const el = h('div', { class: 'apane lab' });
  if (elsewhere) { el.append(h('div', { class: 'lab-none' }, `Labs are not on ${elsewhere} yet`)); return { el, head: [], focus() { /* nothing to press */ }, dispose() { /* nothing runs */ } }; }
  let s: LabState | null = null, sig = '', id = '', wrong = '', open = 0, file = '', gone = false, asking = false, timer: ReturnType<typeof setTimeout> | undefined, removed: { id: string; name: string } | null = null, adding = false, making = false, sure = '';
  let finding = false, editId = '', openF = '', running = false, scoping = false, outId = '', outMin: 15 | 60 | 120 = 60, report: { text: string; path: string; count: number; total: number } | null = null;
  let pluginFor = '', practiceView: { lab: string; target: string; title: string; instance?: string; text?: string; accounts?: PracticeAccount[] } | null = null;
  const runs = new Map<string, Run>(), files = new Map<string, string>();
  const call = (op: string, more: Record<string, unknown> = {}): Promise<Res> => post('lab', { ...more, id: sp.id, op });
  const lab = (): LabNow | undefined => s?.labs.find((l) => l.id === id);
  const busy = (): boolean => !!s && (s.labs.some((l) => l.doing) || (!s.engine.tools && s.engine.ok && !!s.engine.why));

  async function load(): Promise<void> {
    if (asking || gone) return;
    asking = true;
    const r = await call('list'); asking = false;
    if (gone) return;
    if (r.ok) { s = r.data as LabState; if (!lab()) show(s.labs.find((l) => l.name === name)?.id ?? s.labs[0]?.id ?? '', false); if (wrong === LOST) wrong = ''; } else wrong = LOST;
    draw();
  }
  const LOST = 'The desk server did not answer';
  const seen = () => el.isConnected && !document.hidden && el.getClientRects().length > 0;
  const tick = () => { if (gone) return; void (seen() ? load() : Promise.resolve()).then(() => { if (!gone) timer = setTimeout(tick, busy() ? 1000 : 5000); }); };
  const hurry = () => { clearTimeout(timer); tick(); };
  // an action: what went wrong is said where it was pressed, and the list is read again
  async function act(op: string, more: Record<string, unknown> = {}): Promise<Res> { wrong = ''; sure = ''; if (['start', 'stop', 'reset', 'cut', 'drop', 'replay', 'plugin'].includes(op)) practiceView = null; const r = await call(op, more); if (!r.ok) wrong = r.error ?? 'It did not work'; sig = ''; hurry(); return r; }
  function show(to: string, tell = true) { if (id === to) return; id = to; open = 0; file = ''; adding = false; finding = false; running = false; scoping = false; report = null; pluginFor = ''; practiceView = null; openF = ''; sig = ''; name = lab()?.name ?? ''; if (tell || name) named(name); }

  const btn = (k: string, label: string, run: () => void, cls = 'ghost sm') => { const b = h('button', { class: `k-btn ${cls}`, type: 'button', 'data-k': k }, label); b.addEventListener('click', run); return b; };
  const field = (k: string, label: string, hint: string, size = '') => h('input', { class: `k-find lab-in ${size}`, type: 'text', 'data-k': k, 'aria-label': label, placeholder: hint, spellcheck: 'false', autocomplete: 'off' });
  const redraw = () => { sig = ''; draw(); };
  const outCmd = field('lab-out-cmd', 'Command', 'Command');
  // the forms live on while the pane is drawn again, so what is typed stays
  const newName = field('lab-name', 'Name of the lab', 'Name'), makeForm = h('form', { class: 'lab-form' }, newName, h('button', { class: 'k-btn sm go', type: 'submit', 'data-k': 'lab-make' }, 'Make'));
  makeForm.addEventListener('submit', (e) => { e.preventDefault(); void act('make', { name: newName.value }).then(async (r) => { if (!r.ok) return; newName.value = ''; making = false; await load(); show(r.data.lab); draw(); }); });
  const tName = field('lab-t-name', 'Name of the target', 'Name', 's'), tFrom = field('lab-t-from', 'Image', 'Image, such as org/app:1.0'), tPort = field('lab-t-port', 'Port', 'Port', 'p');
  let from: 'image' | 'folder' = 'image';
  const seg = toggleBar('Made from', 'lab-', [['image', 'Image'], ['folder', 'Folder']] as const, from, (k) => { from = k; seg.set(k); tFrom.placeholder = k === 'image' ? 'Image, such as org/app:1.0' : 'Folder with a Dockerfile'; tFrom.setAttribute('aria-label', k === 'image' ? 'Image' : 'Folder'); });
  const addForm = h('form', { class: 'lab-form' }, tName, seg.el, tFrom, tPort, h('button', { class: 'k-btn sm go', type: 'submit', 'data-k': 'lab-t-add' }, 'Add'), btn('lab-t-no', 'Cancel', () => { adding = false; redraw(); }));
  addForm.addEventListener('submit', (e) => { e.preventDefault(); void act('add', { lab: id, target: { name: tName.value, [from]: tFrom.value, port: Number(tPort.value) } }).then((r) => { if (r.ok) { adding = false; for (const x of [tName, tFrom, tPort]) x.value = ''; redraw(); } }); });
  const choose = pill('lab-pick', 'Lab', (v) => { if (v === '+') { making = true; redraw(); newName.focus(); } else { making = false; show(v); redraw(); } });
  const pluginSlug = field('lab-plugin-slug', 'Plugin slug', 'Plugin slug'), pluginVer = field('lab-plugin-version', 'Plugin version', 'Version', 's');
  const pluginForm = h('form', { class: 'lab-form' }, pluginSlug, pluginVer, h('button', { type: 'submit', class: 'k-btn sm go', 'data-k': 'lab-plugin-get' }, 'Get plugin'), btn('lab-plugin-cancel', 'Cancel', () => { pluginFor = ''; redraw(); }));
  pluginForm.addEventListener('submit', (event) => { event.preventDefault(); void act('plugin', { lab: id, target: pluginFor, slug: pluginSlug.value, version: pluginVer.value }).then((r) => { if (r.ok) { pluginFor = ''; pluginSlug.value = ''; pluginVer.value = ''; redraw(); } }); });
  async function practiceInfo(l: LabNow, t: TargetNow, op: 'accounts' | 'plugin-entries'): Promise<void> {
    const r = await act(op, { lab: l.id, target: t.name });
    if (r.ok && id === l.id) { practiceView = { lab: l.id, target: t.name, title: op === 'accounts' ? 'Practice accounts' : 'Plugin entry points', instance: t.instance, ...r.data }; redraw(); }
  }

  // the find-a-fault form
  let fTarget = '', fLang: 'node' | 'bash' = 'node';
  const fTitle = field('lab-f-title', 'What the fault is', 'Title'), fAccount = field('lab-f-account', 'As which account on the target', 'Account (optional)', 's'), fProof = field('lab-f-proof', 'Words that must come back', 'Words that must come back');
  const fPoc = h('textarea', { class: 'lab-ta', 'data-k': 'lab-f-poc', 'aria-label': 'Steps: a script that talks to the target', placeholder: 'The steps: a node (or shell) script that talks to the target by name and prints what it sent and got back', spellcheck: 'false' });
  const fAccountsHint = h('span', { class: 'lab-q lab-note-in', hidden: '' }, 'WordPress roles · LAB_ACCOUNTS (JSON)');
  const showAccountsHint = () => { fAccountsHint.hidden = !lab()?.targets.some((t) => t.name === fTarget && t.practice === 'wordpress'); };
  const fTargetPill = pill('lab-f-target', 'Target', (v) => { fTarget = v; showAccountsHint(); }), fSevPill = pill('lab-f-sev', 'Severity', () => { /* read on save */ });
  const fLangSeg = toggleBar('Language', 'lab-lang-', [['node', 'node'], ['bash', 'shell']] as const, fLang, (k) => { fLang = k; fLangSeg.set(k); });
  const findForm = h('form', { class: 'lab-form big' }, fTitle, h('div', { class: 'lab-row2' }, fTargetPill.el, fSevPill.el, fLangSeg.el, fAccount), fAccountsHint, fPoc, fProof, h('div', { class: 'lab-row2' }, h('button', { class: 'k-btn sm go', type: 'submit', 'data-k': 'lab-f-save' }, 'Save'), btn('lab-f-no', 'Cancel', () => { finding = false; editId = ''; redraw(); })));
  const clearFind = () => { fTitle.value = ''; fAccount.value = ''; fProof.value = ''; fPoc.value = ''; fLang = 'node'; fLangSeg.set(fLang); editId = ''; };
  findForm.addEventListener('submit', (e) => {
    e.preventDefault();
    void act('finding', { lab: id, finding: { id: editId || undefined, title: fTitle.value, target: fTarget, sev: fSevPill.value(), lang: fLang, account: fAccount.value, proof: fProof.value, poc: fPoc.value } }).then((r) => { if (r.ok) { finding = false; clearFind(); redraw(); } });
  });
  function editFinding(f: Finding) { editId = f.id; fTitle.value = f.title; fAccount.value = f.account ?? ''; fProof.value = f.proof ?? ''; fPoc.value = f.poc; fTarget = f.target; fLang = f.lang; fLangSeg.set(fLang); finding = true; openF = ''; redraw(); setTimeout(() => fTitle.focus(), 0); }

  // the run-a-command form (the any-command adapter)
  const cmdIn = field('lab-cmd', 'A command to run in the fence', 'A command, run in the fence against the targets');
  const runForm = h('form', { class: 'lab-form' }, cmdIn, h('button', { class: 'k-btn sm go', type: 'submit', 'data-k': 'lab-run-go' }, 'Run'), btn('lab-run-no', 'Cancel', () => { running = false; redraw(); }));
  runForm.addEventListener('submit', (e) => { e.preventDefault(); void act('exec', { lab: id, cmd: cmdIn.value }).then((r) => { if (r.ok) { running = false; cmdIn.value = ''; redraw(); } }); });

  const scName = field('lab-s-name', 'Name of the scope', 'Name', 's'), scPerm = field('lab-s-perm', 'Permission', 'Permission URL or path'), scHosts = field('lab-s-hosts', 'Hosts', 'Hosts, exact names'), scForb = field('lab-s-forb', 'Forbidden', 'What is forbidden'), scRate = field('lab-s-rate', 'Rate', 'Rate /s', 'p'), scFrom = field('lab-s-from', 'First day', 'From', 's'), scTo = field('lab-s-to', 'Last day', 'To', 's');
  const scopeForm = h('form', { class: 'lab-form big' }, scName, scPerm, scHosts, scForb, h('div', { class: 'lab-row2' }, scRate, scFrom, scTo), h('div', { class: 'lab-row2' }, h('button', { class: 'k-btn sm go', type: 'submit', 'data-k': 'lab-s-save' }, 'Save'), btn('lab-s-no', 'Cancel', () => { scoping = false; redraw(); })));
  scopeForm.addEventListener('submit', (e) => { e.preventDefault(); void act('scope', { lab: id, scope: { name: scName.value, permission: scPerm.value, hosts: scHosts.value, forbidden: scForb.value, rate: Number(scRate.value), from: scFrom.value, to: scTo.value } }).then((r) => { if (r.ok) { scoping = false; for (const x of [scName, scPerm, scHosts, scForb, scRate, scFrom, scTo]) x.value = ''; redraw(); } }); });

  function targetRow(l: LabNow, t: TargetNow): HTMLElement {
    const at = l.doing?.target === t.name ? l.doing : null, off = !!l.doing, k = (x: string) => `lab-${x}-${t.name}`, go = (op: string) => () => void act(op, { lab: l.id, target: t.name });
    const more = h('button', { class: 'cb-i sm', type: 'button', 'data-k': k('more'), 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `More of ${t.name}`, title: 'More' }, '\u22EF');
    more.addEventListener('click', () => { openMenu(more, t.name, [...(t.copy ? [{ id: 'again', label: t.image || t.practice ? 'Get again' : 'Build again', icon: bake('reload'), run: go('get') }] : []),
      { id: 'cut', label: 'Remove', icon: bake('archive'), run: (row: HTMLElement) => { if (sure !== k('cut')) { sure = k('cut'); row.querySelector('.k-lb')!.textContent = 'Remove?'; return false; } go('cut')(); return true; } }]); sure = ''; });
    const acts = at ? [] : t.state === 'none' ? [btn(k('get'), t.image || t.practice ? 'Get' : 'Build', go('get'))] : t.state === 'running' ? [btn(k('reset'), 'Reset', go('reset')), btn(k('stop'), 'Stop', go('stop'))] : [btn(k('start'), 'Start', go('start'))];
    if (t.practice === 'wordpress' && !at) {
      if (t.state === 'running') acts.push(btn(k('accounts'), 'Accounts', () => void practiceInfo(l, t, 'accounts')));
      else acts.push(btn(k('plugin'), t.plugin ? 'Change plugin' : 'Add plugin', () => { pluginFor = t.name; redraw(); pluginSlug.focus(); }));
      if (t.plugin) acts.push(btn(k('entries'), 'Entry points', () => void practiceInfo(l, t, 'plugin-entries')));
    }
    if (off) for (const b of [...acts, more]) b.setAttribute('disabled', '');
    const details = t.images ? Object.entries(t.images).map(([name, part]) => `${name}: ${part.digest}`).join('\n') : t.copy ? `Copy ${t.copy}` : '';
    return h('div', { class: `lab-row ${at ? 'busy' : t.state}`, title: details }, h('b', {}, t.practice ? PRACTICE[t.practice] : t.name), h('span', { class: 'lab-q' }, `${t.practice === 'wordpress' ? 'MariaDB' : t.practice ? t.name : t.image ?? t.folder} :${t.port}`),
      h('span', { class: `lab-st${t.state === 'running' && !at ? ' good' : ''}` }, at ? at.what : WORD[t.state]), ...(t.practice ? [h('div', { class: 'lab-line lab-row2' }, ...acts, more)] : [...acts, more]), ...(t.plugin ? [h('span', { class: 'lab-line', title: `SHA-256 ${t.plugin.sha256}` }, `${t.plugin.slug} ${t.plugin.version} · ${t.plugin.sha256.slice(0, 12)}`)] : []), ...(at?.line ? [h('span', { class: 'lab-line' }, at.line)] : t.ended && !at ? [h('span', { class: 'lab-line' }, t.ended)] : []));
  }

  function findingRow(l: LabNow, f: Finding): HTMLElement {
    const on = openF === f.id, off = !!l.doing, w = findWord(f), k = (x: string) => `lab-${x}-${f.id}`;
    const row = h('button', { class: `lab-row lab-find s-${f.sev}`, type: 'button', 'data-k': k('open'), 'aria-expanded': String(on) },
      h('span', { class: `lab-sev s-${f.sev}`, title: SEVNAME[f.sev] }, f.sev.toUpperCase().slice(0, 4)), h('b', {}, f.title), h('span', { class: 'lab-q' }, f.target), h('span', { class: `lab-st ${w.cls}` }, w.text));
    row.addEventListener('click', () => { openF = on ? '' : f.id; redraw(); });
    const replay = btn(k('replay'), 'Replay', () => void act('replay', { lab: l.id, finding: f.id })), edit = btn(k('edit'), 'Edit', () => editFinding(f)), cut = btn(k('cut'), sure === k('cut') ? 'Remove?' : 'Remove', () => { if (sure !== k('cut')) { sure = k('cut'); redraw(); return; } void act('unfind', { lab: l.id, id: f.id }); });
    if (off) for (const b of [replay, edit, cut]) b.setAttribute('disabled', '');
    const body = on ? [h('div', { class: 'lab-open' }, h('div', { class: 'lab-row2' }, replay, edit, cut), h('div', { class: 'lab-q lab-note-in' }, f.proof ? `Proof: ${f.proof}` : 'No proof words'), h('pre', { class: 'lab-pre', tabindex: '0', 'aria-label': 'Steps' }, f.poc), ...(f.note ? [h('div', { class: 'lab-q lab-note-in' }, f.note)] : []),
      ...(f.last ? [h('div', { class: 'lab-q' }, `Last replay: ${when(f.last.at)} — ${w.text}${f.last.differs ? ', what came back changed' : ''}. Open run ${f.last.n} below.`)] : []))] : [];
    return h('div', {}, row, ...body);
  }

  function scopeRow(l: LabNow, sc: Scope, day: string): HTMLElement {
    const w = day < sc.from ? { text: 'Not yet', cls: '' } : day > sc.to ? { text: 'Ended', cls: 'bad' } : { text: 'In dates', cls: 'good' };
    const cut = btn(`lab-s-cut-${sc.id}`, sure === `s-${sc.id}` ? 'Remove?' : 'Remove', () => { if (sure !== `s-${sc.id}`) { sure = `s-${sc.id}`; redraw(); return; } void act('unscope', { lab: l.id, id: sc.id }); });
    if (l.doing) cut.setAttribute('disabled', '');
    const out = s?.outside, inDates = w.text === 'In dates', hold = out?.holds?.find((h) => h.id === sc.id), asking = out?.ask?.id === sc.id ? out.ask.what : '', running = out?.run?.scope === sc.id ? out.run : null;
    const start = inDates && out?.on && !running && outId !== sc.id ? btn(`lab-s-go-${sc.id}`, 'Start', () => { outId = sc.id; redraw(); }) : false;
    const row = h('div', { class: 'lab-row' }, h('b', {}, sc.name), h('span', { class: 'lab-q' }, `${sc.hosts.join(', ')}  ${sc.rate}/s  ${sc.from}–${sc.to}`), h('span', { class: `lab-st ${w.cls}` }, w.text), ...(hold ? [h('span', { class: 'lab-q lab-all', 'data-k': 'lab-s-until' }, openUntil(hold.until)), btn('lab-s-close', 'Close', () => void act('close', { lab: l.id, scope: sc.id }))] : []), ...(start ? [start] : []), cut);
    const bits: HTMLElement[] = [row];
    if (outId === sc.id && out?.on && !running) {
      const long = toggleBar('How long', 'lab-out-', [['15', '15 min'], ['60', '1 h'], ['120', '2 h']] as const, String(outMin), (n) => { outMin = Number(n) as typeof outMin; redraw(); });
      const form = h('form', { class: 'lab-form' }, outCmd, long.el, h('span', { class: 'lab-q lab-all', 'data-k': 'lab-out-terms' }, `${sc.hosts.join(', ')}, ${sc.rate}/s, last day ${sc.to}`), h('button', { class: 'k-btn sm go', type: 'submit', 'data-k': 'lab-out-go' }, 'Start'), btn('lab-out-no', 'Cancel', () => { outId = ''; redraw(); }));
      form.addEventListener('submit', (e) => { e.preventDefault(); void act('out', { lab: l.id, scope: sc.id, cmd: outCmd.value, min: outMin }).then((r) => { if (r.ok) outId = ''; }); });
      bits.push(form);
    }
    if (asking === 'waiting') bits.push(h('div', { class: 'lab-note', 'data-k': 'lab-out-wait' }, h('span', {}, 'Touch ID — the prompt names this scope')));
    if (asking === 'quiet') bits.push(h('div', { class: 'lab-note bad', 'data-k': 'lab-out-refused' }, h('span', {}, 'Not you. Ask again in 30 s')));
    if (running) bits.push(h('div', { class: 'lab-row', 'data-k': 'lab-out-run' }, h('span', { class: 'lab-out-mark' }, 'Outside'), h('span', { class: 'lab-q', 'data-k': 'lab-out-left' }, running.left), btn('lab-out-stop', 'Stop', () => void act('stop', { lab: l.id })), ...(running.line || running.refused ? [h('pre', { class: 'lab-pre', tabindex: '0', 'data-k': 'lab-out-lines' }, [running.line, running.refused].filter(Boolean).join('\n'))] : [])));
    return h('div', {}, ...bits);
  }

  function runRow(l: LabNow, r: RunHead): HTMLElement {
    const on = open === r.n, fail = r.kept || !r.ok, out = r.kind === 'outside';
    const b = h('button', { class: `lab-row lab-run ${out ? 'out' : ''} ${fail ? 'fail' : 'running'}`, type: 'button', 'data-k': `lab-run-${r.n}`, 'aria-expanded': String(on) },
      ...(out ? [h('span', { class: 'lab-out-mark' }, 'Outside'), h('span', { class: 'lab-q', 'data-k': 'lab-https-sees' }, HTTPS_SEES)] : []),
      h('b', {}, `${KIND[r.kind]} ${r.n}`), ...(r.title && r.kind !== 'fence' ? [h('span', { class: 'lab-q' }, r.title)] : []), h('span', { class: 'lab-at' }, when(r.at)), h('span', { class: `lab-st ${fail ? 'bad' : 'good'}` }, r.kept || (r.ok ? (r.kind === 'fence' ? 'Held' : 'Done') : r.kind === 'fence' ? 'Open' : 'Failed')));
    b.addEventListener('click', () => { open = on ? 0 : r.n; file = ''; if (open) void read(l.id, r); redraw(); });
    return b;
  }
  const read = async (l: string, r: RunHead) => { const x = await call('run', { lab: l, n: r.n }); if (x.ok) runs.set(`${l} ${r.n}`, x.data as Run); else wrong = x.error ?? ''; redraw(); };
  function runOpen(l: LabNow, r: RunHead): HTMLElement {
    const x = runs.get(`${l.id} ${r.n}`), key = `${l.id} ${r.n} ${file}`, m = x?.meta;
    const meta = m ? [h('div', { class: 'lab-q lab-meta' }, [`by ${m.by}`, m.cmd ? `$ ${m.cmd}` : '', m.account ? `as ${m.account}` : '', m.exit !== undefined ? `ended ${m.exit}` : '', m.ms !== undefined ? `${m.ms} ms` : ''].filter(Boolean).join('   '))] : [];
    const doors = (x?.tries ?? []).map((t) => h('div', { class: 'lab-try' }, h('b', {}, t.what), h('span', { class: 'lab-q' }, t.at), h('span', { class: t.ok ? 'good' : 'bad' }, t.got)));
    const list = r.files.map((f) => { const b = h('button', { class: 'lab-file', type: 'button', 'data-k': `lab-file-${r.n}-${f.name}`, 'aria-expanded': String(file === f.name), title: `SHA-256 ${f.sha256.match(/.{1,16}/g)!.join(' ')}` }, h('span', {}, f.name), h('span', { class: 'lab-q' }, f.sha256.slice(0, 12)));
      b.addEventListener('click', () => { file = file === f.name ? '' : f.name; if (file) void call('file', { lab: l.id, n: r.n, name: f.name }).then((a) => { if (a.ok) files.set(`${l.id} ${r.n} ${f.name}`, a.data.text); else wrong = a.error ?? ''; redraw(); }); redraw(); }); return b; });
    return h('div', { class: 'lab-open' }, ...meta, h('div', { class: 'lab-tries' }, ...doors), h('div', { class: 'lab-files' }, ...list), ...(file && files.has(key) ? [h('pre', { class: 'lab-pre', tabindex: '0', 'aria-label': file }, files.get(key)!)] : []));
  }

  const cap = (label: string, ...more: (HTMLElement | false)[]) => h('div', { class: 'lab-cap' }, h('span', {}, label), ...more.filter(Boolean) as HTMLElement[]);

  function draw() {
    const next = JSON.stringify([s, id, wrong, open, file, adding, making, removed, finding, editId, openF, running, scoping, outId, outMin, report && report.path, runs.size, pluginFor, practiceView?.title]); if (next === sig) return;
    sig = next;
    const active = document.activeElement as HTMLElement | null, k = active && el.contains(active) ? active.dataset.k : undefined, top = el.querySelector('.lab-in-all')?.scrollTop ?? 0, l = lab(), kids: HTMLElement[] = [];
    if (!s) { el.replaceChildren(h('div', { class: 'lab-none' }, wrong || 'Looking')); return; }
    const e = s.engine, off = !!l?.doing;
    if (s.labs.length) {
      choose.set([...s.labs.map((x) => [x.id, x.name] as const), ['+', 'New lab']], making ? '+' : id);
      const f = l && fenceWord(l), more = h('button', { class: 'cb-i sm', type: 'button', 'data-k': 'lab-more', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'More of this lab', title: 'More' }, '\u22EF');
      more.addEventListener('click', () => { sure = ''; openMenu(more, l!.name, [{ id: 'drop', label: 'Remove lab', icon: bake('archive'), run: (row) => { if (sure !== 'drop') { sure = 'drop'; row.querySelector('.k-lb')!.textContent = 'Stop and remove?'; return false; } const was = { id: l!.id, name: l!.name }; void act('drop', { lab: was.id }).then((r) => { if (r.ok) { removed = was; redraw(); } }); } }]); });
      const test = btn('lab-test', 'Test fence', () => void act('test', { lab: id }), 'sm'); if (!e.ok || !e.tools || off) test.setAttribute('disabled', '');
      const rep = btn('lab-report', 'Report', () => void act('report', { lab: id }).then((r) => { if (r.ok) { report = r.data as typeof report; redraw(); } }), 'sm'); if (off || !l?.findings.length) rep.setAttribute('disabled', '');
      kids.push(h('div', { class: 'lab-top' }, choose.el, ...(l && !making ? [h('span', { class: `lab-fence ${f!.cls}` }, l.doing?.what === 'Testing' ? 'Testing' : f!.text, ...(l.runs.some((r) => r.kind === 'fence') && !l.doing ? [h('span', { class: 'lab-at' }, ` ${when(l.runs.find((r) => r.kind === 'fence')!.at)}`)] : [])), h('span', { class: 'grow' }), rep, test, more] : [])));
    }
    if (removed) { const was = removed; kids.push(h('div', { class: 'lab-note' }, h('span', {}, `Removed ${was.name}`), btn('lab-back', 'Undo', () => void act('back', { lab: was.id }).then((r) => { if (r.ok) { removed = null; show(was.id); redraw(); } })), btn('lab-ok', 'Close', () => { removed = null; redraw(); }))); }
    if (!e.ok) kids.push(h('div', { class: 'lab-note bad' }, h('span', {}, e.why), btn('lab-try', 'Try again', () => { sig = ''; hurry(); })));
    else if (!e.tools) kids.push(h('div', { class: 'lab-note' }, h('span', {}, 'Test tools'), h('span', { class: 'lab-q' }, e.why || s.tools), btn('lab-tools', 'Get', () => void act('tools'))));
    if (wrong || l?.error) kids.push(h('div', { class: 'lab-note bad', role: 'alert' }, h('span', {}, wrong || l!.error)));
    if (report) { const rp = report; kids.push(h('div', { class: 'lab-report-box' }, h('div', { class: 'lab-cap' }, h('span', {}, `Report — ${rp.count} of ${rp.total} reproduced`), btn('lab-rep-x', 'Close', () => { report = null; redraw(); })), h('div', { class: 'lab-q' }, `Saved to ${rp.path}`), h('pre', { class: 'lab-pre tall', tabindex: '0', 'aria-label': 'Report' }, rp.text))); }
    if (!s.labs.length || making) kids.push(cap(s.labs.length ? 'New lab' : 'No labs'), makeForm);
    else if (l) {
      const names = l.targets.map((t) => t.name), day = s.today || new Date().toISOString().slice(0, 10), scopes = l.scopes ?? [];
      if (!s.outside?.on) kids.push(h('div', { class: 'lab-out', 'data-k': 'lab-outside' }, h('span', { class: 'lab-out-mark' }, 'Outside'), h('span', { class: 'lab-out-why', 'data-k': 'lab-outside-why' }, s.outside?.why || OUTSIDE_WHY)));
      const newS = btn('lab-new-s', 'New scope', () => { scoping = true; redraw(); setTimeout(() => scName.focus(), 0); }); if (off) newS.setAttribute('disabled', '');
      kids.push(cap('Scopes', !scoping && newS), ...(scoping ? [scopeForm] : []), ...(scopes.length ? scopes.map((sc) => scopeRow(l, sc, day)) : scoping ? [] : [h('div', { class: 'lab-q lab-pad' }, 'No scopes')]));
      // targets
      const add = btn('lab-add', 'Add', () => { adding = true; redraw(); tName.focus(); }); if (off) add.setAttribute('disabled', '');
      const picks = Object.entries(PRACTICE).filter(([kind]) => !names.includes(kind)).map(([kind, label]) => btn(`lab-practice-${kind}`, label, () => void act('practice', { lab: id, kind })));
      if (off) for (const b of picks) b.disabled = true;
      if (practiceView) {
        const current = l.targets.find((t) => t.name === practiceView?.target);
        if (!current || l.doing || (practiceView.accounts && (current.state !== 'running' || current.instance !== practiceView.instance))) practiceView = null;
      }
      kids.push(cap('Targets', !adding && add), ...(picks.length ? [h('div', { class: 'lab-row2' }, ...picks)] : []), ...(adding ? [addForm] : []), ...(l.targets.length ? l.targets.flatMap((t) => [targetRow(l, t), ...(pluginFor === t.name ? [pluginForm] : [])]) : adding ? [] : [h('div', { class: 'lab-q lab-pad' }, 'No targets')]));
      if (practiceView) {
        const view = practiceView;
        kids.push(h('div', { class: 'lab-report-box' }, h('div', { class: 'lab-cap' }, h('span', {}, view.title), btn('lab-practice-close', 'Close', () => { practiceView = null; redraw(); })),
          ...(view.accounts ? [h('div', { class: 'lab-q lab-note-in' }, 'http://wordpress/wp-login.php · inside Lab'), ...view.accounts.map((a) => h('div', { class: 'lab-row2 lab-note-in' }, h('b', {}, a.role), h('span', {}, a.user), h('code', { class: 'lab-line' }, a.password)))] : [h('pre', { class: 'lab-pre tall', tabindex: '0', 'aria-label': view.title }, view.text ?? '')])));
      }
      // findings
      const newF = btn('lab-new-f', 'New finding', () => { clearFind(); fTarget = names[0] ?? ''; finding = true; openF = ''; redraw(); setTimeout(() => fTitle.focus(), 0); }); if (off || !names.length) newF.setAttribute('disabled', '');
      if (finding) { fTargetPill.set(names.map((n) => [n, n] as const), names.includes(fTarget) ? fTarget : names[0] ?? ''); fSevPill.set(SEV.map((v) => [v, SEVNAME[v]] as const), fSevPill.value() || 'med'); showAccountsHint(); }
      kids.push(cap('Findings', !finding && newF), ...(finding ? [findForm] : []), ...(l.findings.length ? l.findings.map((f) => findingRow(l, f)) : finding ? [] : [h('div', { class: 'lab-q lab-pad' }, 'No findings')]));
      // runs
      const run = btn('lab-run-new', 'Run command', () => { running = true; redraw(); setTimeout(() => cmdIn.focus(), 0); }); if (off || !e.tools) run.setAttribute('disabled', '');
      kids.push(cap('Runs', !running && run), ...(running ? [runForm] : []), ...(l.runs.length ? l.runs.flatMap((r) => [runRow(l, r), ...(open === r.n ? [runOpen(l, r)] : [])]) : running ? [] : [h('div', { class: 'lab-q lab-pad' }, 'No runs')]));
    }
    el.replaceChildren(h('div', { class: 'lab-in-all' }, ...kids));
    el.firstElementChild!.scrollTop = top;
    if (k) [...el.querySelectorAll<HTMLElement>('[data-k]')].find((x) => x.dataset.k === k)?.focus({ preventScroll: true });
  }
  draw(); tick();
  return { el, head: [], focus: () => el.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true }), dispose() { gone = true; clearTimeout(timer); } };
}
