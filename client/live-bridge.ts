// The calls of the page to the server behind it (desk.ts), in the shape of the app's preload: terminals and git of v2's node host.
export type Res = { ok: boolean; data?: any; error?: string };
export const post = async (what: string, body: Record<string, unknown>): Promise<Res> => {
  try {
    const r = await fetch('/live/' + what, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json();
    return typeof d.ok === 'boolean' ? d : { ok: false, error: String(d.error ?? r.status) };
  } catch { return { ok: false, error: 'The desk server did not answer' }; }
};

// A file goes up as its own bytes: the browser reads them from the disk as they go, so the page never holds it. far: how much of it is there, from 0 to 1. On a phone it goes to the door of that chat's machine (phone-doors.ts).
export function putUp(f: File, name: string, agent: string, far: (part: number) => void): { done: Promise<Res>; stop(): void } {
  const x = new XMLHttpRequest(), to = (globalThis as { phoneDoorOf?: (agent: string) => { origin: string; key: string; error: string } | undefined }).phoneDoorOf?.(agent);
  const done = new Promise<Res>((ok) => {
    if (to?.error) { ok({ ok: false, error: to.error }); return; }
    x.upload.onprogress = (e) => far(e.total ? e.loaded / e.total : 1);
    x.onload = () => { try { ok({ ok: false, ...JSON.parse(x.responseText) }); } catch { ok({ ok: false, error: `${x.status}` }); } };
    x.onerror = x.onabort = () => ok({ ok: false, error: 'the upload was cut off' });
    x.open('POST', `${to?.origin ?? ''}/live/upload?${new URLSearchParams({ name, type: f.type })}`);
    x.setRequestHeader('Content-Type', 'application/octet-stream'); if (to?.key) x.setRequestHeader('Authorization', `Bearer ${to.key}`);
    x.send(f);
  });
  return { done, stop: () => x.abort() };
}

// Input goes out in the order it was typed. The output and the replay of what was kept come in on one stream, so they keep their order too.
// One stream for every terminal of the page: this Mac's, and those of a space on another machine (space: its id), which run there and never here. Each backend sends in its own order,
// so a machine that is slow to answer holds up only its own terminals. away: what the page shows while a terminal's machine does not answer, '' once it is back.
const outs = new Set<(id: string, d: string) => void>(), exits = new Set<(id: string, code: number) => void>(), aways = new Set<(id: string, why: string) => void>(), waits = new Map<string, (d: string) => void>();
let up: Promise<void> | null = null, n = 0;
const listen = () => (up ??= new Promise((ready) => {
  const es = new EventSource('/live/term');
  es.onopen = () => ready();
  es.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.rid) { waits.get(m.rid)?.(m.d); waits.delete(m.rid); return; }
    if (typeof m.away === 'string') { for (const f of [...aways]) f(m.id, m.away); return; }
    if (m.code === undefined) { for (const f of [...outs]) f(m.id, m.d); return; }
    for (const f of [...exits]) f(m.id, m.code);
  };
}));
export function terminals(space = '') {
  let last: Promise<unknown> = Promise.resolve();
  const call = (body: Record<string, unknown>): Promise<Res> => { const p = last.then(listen).then(() => post('term', space ? { ...body, space } : body)); last = p; return p; };
  return {
    open: async (id: string, o: Record<string, unknown>) => { const r = await call({ ...o, op: 'open', id }); return r.ok ? { ok: true, ...(r.data?.machine ? { machine: String(r.data.machine) } : {}), ...(r.data?.fence ? { fence: String(r.data.fence) } : {}) } : { error: r.error }; },
    write: (id: string, d: string) => { void call({ op: 'in', id, d }); },
    resize: (id: string, cols: number, rows: number) => { void call({ op: 'size', id, cols, rows }); },
    kill: (id: string) => { void call({ op: 'kill', id }); },
    ...(space ? {} : { name: (id: string, name: string) => { void call({ op: 'name', id, name }); } }),
    replay: (id: string) => new Promise<string>((done) => {
      const rid = `${Date.now()}-${++n}-${Math.random()}`;
      waits.set(rid, done);
      void call({ op: 'replay', id, rid }).then((r) => { if (!r.ok) { waits.delete(rid); done(''); } });
    }),
    onData: (f: (id: string, d: string) => void) => { outs.add(f); void listen(); },
    onExit: (f: (id: string, code: number) => void) => { exits.add(f); void listen(); },
    ...(space ? { onAway: (f: (id: string, why: string) => void) => { aways.add(f); void listen(); } } : {}),
  };
}

const OPS = ['worktrees', 'branches', 'worktreeAdd', 'worktreeRemove', 'files', 'dir', 'status', 'diff', 'stage', 'unstage', 'discard', 'restore', 'commit', 'push', 'fetch', 'trash', 'trashBack', 'trashEmpty', 'ignored'];
export const git = Object.fromEntries(OPS.map((op) => [op, (id: string, ...args: unknown[]) => post('git', { op, id, args })]));

// The desk page's line to its server, in the shape of the app's `baker` bridge: the Baker's tools read this page's list of actions, run their calls here, and show their cards here.
export function deskLine() {
  const subs: ((t: string, v: unknown) => void)[] = [];
  let up = false;
  return {
    send: (t: string, v?: unknown) => { if (['catalog', 'result', 'answer'].includes(t)) void post('desk', { t, v }); },   // the log and the pop-out are the old app's
    on: (f: (t: string, v: unknown) => void) => {
      subs.push(f);
      if (up) return;
      up = true;
      new EventSource('/live/desk').onmessage = (e) => { const m = JSON.parse(e.data); for (const s of subs) s(m.t, m.v); };
    },
    history: async () => [],
  };
}
