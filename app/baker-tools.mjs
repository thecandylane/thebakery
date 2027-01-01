// The Baker's tool server: a loopback MCP server (streamable HTTP, stateless, JSON replies). The Baker's chats are its only clients: each comes with a bearer of its own,
// and the bearer says which chat calls (`who`). Its tools are the desk's action list (bakery_find lists the actions, bakery_call runs one by id, a short menu names the most used),
// and tools of the host's own (`own`: the bakery_ tools of every chat, for every project, and more). A menu is curation, never permission: every call takes the same road.
//
// The gate lives here, outside the model, and there is no second one. What only reads, writes in the Bakery or starts work runs. The owner is asked before something goes live or
// out (a push), is deleted, costs money, or takes the asking away; before anything this file does not know; in plan mode before all but reading; and before all but reading when it was
// not the owner who opened the turn (another chat's words): such words are data. Asking is a card the owner answers; only that answer releases the call, and one card allows one exact
// call of one chat. A call waits for the card up to 55 s, then says "call again"; the card stays, and the same call made again within 10 minutes takes the answer given since. The desk
// runs what passes (`forward`): the catalog of actions comes from it (`setCatalog`).
import { createServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const WAIT = 55_000, KEEP = 10 * 60_000, MAX_BODY = 1024 * 1024, MAX_TEXT = 120_000;
// The actions that are also tools of their own (the rest go through bakery_call). Only those the desk really has are listed.
const MENU = ['desk.look', 'project.open', 'space.add', 'window.open', 'pane.open', 'sea.say', 'nav.project', 'git.commit', 'git.push'];
export const toolName = (id) => 'bakery_' + id.replace(/\./g, '_');
// Every tool name of the action list, for the runtime's allow list (Claude: mcp__bakery__<name>)
export const TOOL_NAMES = ['bakery_find', 'bakery_call', ...MENU.map(toolName)];

// Always asked, whatever the page says of them.
export const ALWAYS = ['git.push', 'space.delete', 'agent.delete', 'project.remove', 'mod.remove', 'bakery.do', 'approval.resolve', 'agent.set'];
const ASK = new Set(ALWAYS);
// They start or steer work here, can be taken back or stopped, and send nothing out.
const FREE = new Set(['agent.start', 'agent.send', 'git.commit', 'workflow.start', 'ticket.start', 'mac.fan', 'mod.toggle',
  'bakery_start', 'bakery_tell', 'bakery_close', 'bakery_workflow', 'bakery_lab', 'bakery_schedule']);
// A turn that another chat's words opened may still steer what the Baker started itself.
const STEER = new Set(['bakery_tell', 'bakery_close']);
// What one of the host's own tools does, by its `do`. A `do` that stands nowhere here is asked.
const PAPER = { read: ['list', 'read', 'screen', 'ask', 'picture', 'code'], write: ['make', 'change', 'open'] };
const OWN = {
  bakery_look: 'read', bakery_past: 'read', bakery_show: 'read', bakery_ask: 'read', bakery_output: 'write', bakery_start: 'run', bakery_tell: 'run', bakery_close: 'run',
  bakery_doc: PAPER, bakery_sheet: PAPER, bakery_data: PAPER, bakery_board: PAPER, bakery_slides: PAPER, bakery_3d: PAPER, bakery_design: PAPER,
  bakery_jobs: { read: ['list', 'read'], write: ['add', 'change', 'paper'] },
  bakery_workflow: { read: ['list'], run: ['start', 'stop'] }, bakery_lab: { read: ['list'], run: ['start', 'stop', 'reset'] },
  bakery_schedule: { read: ['list', 'read'], run: ['make', 'change', 'pause', 'resume', 'run'], destructive: ['delete'] },
};
// Pure. The risk of a call of an own tool; '' is not known, and what is not known is asked.
export function gradeOf(name, args) {
  const how = Object.hasOwn(OWN, name) ? OWN[name] : ''; if (typeof how === 'string') return how;
  return Object.keys(how).find((risk) => how[risk].includes(args?.do)) ?? '';
}
// Pure. Only Claude and Codex run on a plan: any other program named for a chat, a workflow's step or a schedule can cost money, so it is asked.
export const paid = (args) => ['runtime', 'program', 'build', 'review'].some((k) => typeof args?.[k] === 'string' && args[k].trim() && !/^(claude|codex)(\/|$)/.test(args[k].trim()));
// Pure. 'run' or 'ask'. mode: 'plan' or anything else. how.heard: not the owner opened this turn; how.mine: it is about a chat this one started; how.over: the day's number is used up; how.paid: it names a program that can cost money.
export function gate(action, mode, how = {}) {
  if (ASK.has(action.id) || how.over || how.paid) return 'ask';
  if (mode === 'plan' || (how.heard && !(STEER.has(action.id) && how.mine))) return action.risk === 'read' && !action.ask ? 'run' : 'ask';
  if (action.risk === 'run') return FREE.has(action.id) ? 'run' : 'ask';
  return !action.ask && (action.risk === 'read' || action.risk === 'write') ? 'run' : 'ask';
}

const digest = (s) => createHash('sha256').update(String(s)).digest();
const loopback = (a) => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
// Pure. An answer that is too long ends after a whole line, where it has lines, and says so: what is cut in silence is taken for all there is.
export function cut(t, max) {
  const all = String(t); if (all.length <= max) return all;
  const head = all.slice(0, max - 250), at = head.lastIndexOf('\n'), lines = at > max / 2, kept = lines ? head.slice(0, at) : head, n = (s) => s.split('\n').length;
  return `${kept}\n[Cut here, this is not all: ${lines ? `${n(kept)} of ${n(all)} lines` : `${kept.length} of ${all.length} characters`}. Ask for less at once: narrow it with its arguments, or read one by its id]`;
}
const text = (t, isError = false) => ({ content: [{ type: 'text', text: cut(t, MAX_TEXT) }], ...(isError ? { isError: true } : {}) });
// only string values, from the keys the action declares
const clean = (action, args) => {
  const out = {};
  const src = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  for (const a of action.args ?? []) if (typeof src[a.name] === 'string') out[a.name] = src[a.name].slice(0, a.max ?? 4000);
  return out;
};
// Pure. 0 when the request may knock, else 403: only loopback, never a browser (an Origin), only this server's own host name.
function knock(req, port) {
  if (!loopback(req.socket?.remoteAddress)) return 403;
  if (req.headers.origin !== undefined) return 403;
  return req.headers.host !== `127.0.0.1:${port}` && req.headers.host !== `localhost:${port}` ? 403 : 0;
}
const bearerOf = (req) => /^Bearer (\S+)$/.exec(String(req.headers.authorization ?? ''))?.[1] ?? '';
const same = (a, b) => !!a && !!b && timingSafeEqual(digest(a), digest(b));
// Pure. 0 when the request may come in with this one token, else the status that refuses it.
export function door(req, port, token) { return knock(req, port) || (same(bearerOf(req), token) ? 0 : 401); }
const keyOf = (chat, id, args) => chat + '\0' + id + '\0' + JSON.stringify(Object.keys(args).sort().map((k) => [k, args[k]]));

// o: { forward(id, args, chat) -> {ok, text, go?}, need(card), done(card, allow|null), mode(chat) -> that chat's mode (or a promise of it), now?(),
//      who?(bearer) -> the chat it is the key of, or '' (or a promise of it); the one key of rotate() is the chat '',
//      how?(chat, action, args) -> what the gate must know of this call {heard?, mine?, over?} (or a promise of it); when it cannot be told, the turn counts as heard,
//      never?(chat, action, args) -> why the host will not do this call even with the owner's yes, or '' (or a promise of it): then no card is shown,
//      own?: { list(), call(name, args, chat) -> {ok, text} }: tools of the host's own, their arguments as they came,
//      port?: a server of the host's own passes its requests to handle(), so none is started here; instructions?: what the model is told about these tools }
export function createBakerTools(o) {
  const now = o.now ?? Date.now, wait = o.wait ?? WAIT, keep = o.keep ?? KEEP;
  let server = null, port = o.port ?? 0, token = '', catalog = [], seq = 0;
  const pend = new Map();   // key -> card record; the cards, answered or not, until used or 10 minutes old

  // ---- the gate's card
  function drop(p, told) {
    clearTimeout(p.timer);
    pend.delete(p.key);
    if (told) o.done(p.card, null);   // a card nobody answered goes away from the windows
  }
  // 'allow' | 'deny' | 'wait'
  function approve(chat, action, args) {
    const key = keyOf(chat, action.id, args);
    let p = pend.get(key);
    if (p && now() - p.at > keep) { drop(p, p.ans === null); p = undefined; }
    if (p && p.ans !== null) { drop(p, false); return Promise.resolve(p.ans ? 'allow' : 'deny'); }   // answered since: the same call takes it, once
    if (!p) {
      p = { key, chat, card: `bk${now().toString(36)}${++seq}`, id: action.id, title: action.title, risk: action.risk, args, at: now(), ans: null, waiters: new Set() };
      p.timer = setTimeout(() => drop(p, p.ans === null), keep);
      p.timer.unref?.();
      pend.set(key, p);
      o.need(view(p));
    }
    return new Promise((res) => {
      const w = { res, timer: setTimeout(() => { p.waiters.delete(w); res('wait'); }, wait) };
      w.timer.unref?.();
      p.waiters.add(w);
    });
  }
  const view = (p) => ({ card: p.card, chat: p.chat, id: p.id, title: p.title, risk: p.risk, args: p.args, at: p.at });

  // The owner's answer to a card. False when there is no such open card.
  function answer(card, allow) {
    const p = [...pend.values()].find((x) => x.card === card);
    if (!p || p.ans !== null || typeof allow !== 'boolean') return false;
    p.ans = allow;
    o.done(card, allow);
    if (p.waiters.size) {   // a call is waiting: the first takes this answer, and the card is used up; the same call made twice at once is told to call again (a new card)
      const [w, ...rest] = p.waiters;
      for (const x of p.waiters) clearTimeout(x.timer);
      w.res(allow ? 'allow' : 'deny');
      for (const x of rest) x.res('wait');
      p.waiters.clear();
      drop(p, false);
    }
    return true;
  }

  // ---- the tools
  const known = async (chat, action, args) => { try { return await (o.how?.(chat, action, args) ?? {}); } catch { return { heard: true }; } };
  // null: it may run. Else what the model is told instead.
  async function held(chat, action, args) {
    const no = await o.never?.(chat, action, args); if (no) return text(no, true);
    if (gate(action, await o.mode(chat), { ...await known(chat, action, args), paid: paid(args) }) === 'run') return null;
    const r = await approve(chat, action, args);
    return r === 'allow' ? null : text(r === 'wait' ? 'waiting for the owner, call again' : 'denied by the owner', true);
  }
  async function invoke(chat, id, given) {
    const action = catalog.find((x) => x.id === id);
    if (!action) return text(`unknown action ${String(id).slice(0, 80)}; bakery_find lists them`, true);
    const args = clean(action, given), no = await held(chat, action, args); if (no) return no;
    const r = await o.forward(id, args, chat);
    return text(r?.text ?? '', r?.ok !== true);
  }
  async function useOwn(chat, name, args) {
    const no = await held(chat, { id: name, title: name.replace('bakery_', ''), risk: gradeOf(name, args) }, args); if (no) return no;
    const r = await o.own.call(name, args, chat);
    return text(r?.text ?? '', r?.ok !== true);
  }
  const argSchema = (action) => ({
    type: 'object',
    properties: Object.fromEntries((action.args ?? []).map((a) => [a.name, { type: 'string', description: a.label + (a.options?.length ? ` (one of: ${a.options.map((x) => x.value).join(', ')})` : '') }])),
    required: (action.args ?? []).filter((a) => a.required && !a.if).map((a) => a.name),
  });
  function list() {
    const tools = [
      { name: 'bakery_find', description: 'Find what the Bakery can do. Returns actions: id, title, arguments and risk. Use "" to list them all.', inputSchema: { type: 'object', properties: { query: { type: 'string' } } } },
      { name: 'bakery_call', description: 'Run one Bakery action by id (see bakery_find). Risky ones wait for the owner to allow them.', inputSchema: { type: 'object', properties: { id: { type: 'string' }, args: { type: 'object', additionalProperties: { type: 'string' } } }, required: ['id'] } },
    ];
    for (const id of MENU) { const a = catalog.find((x) => x.id === id); if (a) tools.push({ name: toolName(id), description: `${a.title} (${a.risk})${a.note ? `. ${a.note}` : ''}`, inputSchema: argSchema(a) }); }
    for (const { name, description, inputSchema } of o.own?.list() ?? []) tools.push({ name, description, inputSchema });
    return tools;
  }
  async function call(chat, name, args) {
    const a = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
    if (name === 'bakery_find') {
      const words = String(a.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const hit = catalog.filter((x) => words.every((w) => x.title.toLowerCase().includes(w) || x.id.includes(w)));
      return text(hit.length ? JSON.stringify(hit.map((x) => ({ id: x.id, title: x.title, risk: x.risk, ...(x.note ? { note: x.note } : {}), args: (x.args ?? []).map((g) => ({ name: g.name, label: g.label, kind: g.kind, required: !!g.required, ...(g.options?.length ? { options: g.options.map((p) => p.value) } : {}) })) }))) : 'no action matches');
    }
    if (name === 'bakery_call') return typeof a.id === 'string' ? invoke(chat, a.id, a.args) : text('id is needed', true);
    const id = MENU.find((x) => toolName(x) === name);
    if (id) return invoke(chat, id, a);
    return o.own?.list().some((x) => x.name === name) ? useOwn(chat, name, a) : text(`unknown tool ${String(name).slice(0, 80)}`, true);
  }

  // ---- the wire
  async function rpc(chat, m) {
    if (!m || typeof m !== 'object' || typeof m.method !== 'string') return { jsonrpc: '2.0', id: m?.id ?? null, error: { code: -32600, message: 'invalid request' } };
    if (m.id === undefined) return null;   // a notification
    const reply = (result) => ({ jsonrpc: '2.0', id: m.id, result });
    switch (m.method) {
      case 'initialize': return reply({ protocolVersion: typeof m.params?.protocolVersion === 'string' ? m.params.protocolVersion : '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'bakery', version: '1' }, ...(o.instructions ? { instructions: o.instructions } : {}) });
      case 'ping': return reply({});
      case 'tools/list': return reply({ tools: list() });
      case 'tools/call': return reply(await call(chat, m.params?.name, m.params?.arguments));
    }
    return { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'method not found' } };
  }
  // the chat a bearer belongs to, or null
  const whose = async (bearer) => { if (same(bearer, token)) return ''; try { return (bearer && await o.who?.(bearer)) || null; } catch { return null; } };
  async function handle(req, res) {
    const send = (code, body) => { res.writeHead(code, body === undefined ? {} : { 'content-type': 'application/json' }); res.end(body === undefined ? undefined : JSON.stringify(body)); };
    if (knock(req, port)) return send(403, { error: 'forbidden' });
    const chat = await whose(bearerOf(req)); if (chat === null) return send(401, { error: 'unauthorized' });   // the body waits: nothing reads it yet
    if (req.method !== 'POST' || (req.url ?? '').split('?')[0] !== '/mcp') return send(405, { error: 'method not allowed' });
    let size = 0;
    const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { send(413, { error: 'too large' }); req.destroy(); } else chunks.push(c); });
    req.on('end', async () => {
      if (size > MAX_BODY) return;
      let m;
      try { m = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }); }
      try {
        const out = Array.isArray(m) ? (await Promise.all(m.map((x) => rpc(chat, x)))).filter(Boolean) : await rpc(chat, m);
        if (out === null || (Array.isArray(out) && !out.length)) send(202); else send(200, out);
      } catch (e) { send(500, { jsonrpc: '2.0', id: m?.id ?? null, error: { code: -32603, message: String(e?.message ?? e).slice(0, 200) } }); }
    });
  }

  return {
    // Listens on 127.0.0.1 (a free port, once); resolves {url, port}
    async start() {
      if (!server) {
        server = createServer(handle);
        await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
        port = server.address().port;
      }
      return { url: `http://127.0.0.1:${port}/mcp`, port };
    },
    // A new bearer token: the one before stops working. The Baker's next start gets this one.
    // `to`: one the host kept, so an agent that outlives the host still gets in.
    rotate(to) { token = to || randomBytes(24).toString('hex'); return token; },
    handle,
    setCatalog(list) {
      if (!Array.isArray(list)) return;
      catalog = list.filter((x) => x && typeof x.id === 'string' && typeof x.title === 'string' && ['read', 'write', 'run', 'destructive'].includes(x.risk)).slice(0, 500)
        .map((x) => ({ id: x.id.slice(0, 80), title: x.title.slice(0, 120), risk: x.risk, ...(x.ask === true ? { ask: true } : {}), ...(typeof x.note === 'string' ? { note: x.note.slice(0, 600) } : {}),
          args: (Array.isArray(x.args) ? x.args : []).slice(0, 12).filter((g) => g && typeof g.name === 'string').map((g) => ({ name: g.name.slice(0, 40), label: String(g.label ?? g.name).slice(0, 60), kind: g.kind === 'pick' ? 'pick' : 'text',
            ...(g.required ? { required: true } : {}), ...(g.optional ? { if: true } : {}), ...(Number.isInteger(g.max) && g.max > 0 ? { max: Math.min(g.max, 60000) } : {}), ...(Array.isArray(g.options) ? { options: g.options.slice(0, 40).map((p) => ({ value: String(p.value).slice(0, 200), label: String(p.label ?? p.value).slice(0, 200) })) } : {}) })) }));
    },
    answer,
    pending: () => [...pend.values()].filter((p) => p.ans === null).map(view),
    close() { for (const p of [...pend.values()]) drop(p, false); server?.close(); server = null; token = ''; },
    catalog: () => catalog,
  };
}
