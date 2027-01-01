// The model door: a program reaches a model with a key it never holds. It is given an address on this machine and a credential of its own (its launch's, or the sealed room's
// job pass); the door takes that credential off, puts the real key on, and goes to the one host of that model and nowhere else. What comes back has the key taken out, in its
// headers and its text, also when the host sends it back; a redirect is not passed on. Two users: the sealed room (relay, a listener of its job) and each launch's gate (/model/<slot>/).
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer, request as plain, type IncomingMessage, type ServerResponse } from 'node:http';
import { request as secure } from 'node:https';
import { pipeline, Transform } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { addressesOf, publicAddress } from './gate.ts';
import makers from './key-makers.json' with { type: 'json' };

// A slot: where one model's host is, how the key goes on, and what a program may ask for under that address: exact asks ('POST /v1/messages'), else whatever is under one of the paths.
// test: the free ask that names no model, for 'does the key work': its path on the host, from the root (testSend: when the key goes on another way there). plan: the hosts of the plan's own sign-in, which a chat on this slot may not reach (gate.ts).
export interface Slot { base: string; send: 'bearer' | 'x-api-key'; exact?: string[]; paths?: string[]; test?: string; testSend?: Slot['send']; plan?: string[]; prefix?: string; models?: { opus: string; sonnet: string; haiku: string } }
// prefix, models: how the host names what Claude Code asks for (named, below).
// Who makes each slot's model and which program uses it, and their words: one file, which the app and the page read too. A maker marked proposed has words the owner has not approved yet.
export interface Maker { maker: string; program: string; name: string; placeholder: string; proposed?: boolean; managed?: string; plan?: string; first?: boolean; docs?: string[]; door: Slot }
// Imported, not read next to this file: Paseo bundles the plugin, and in its bundle import.meta.dirname is undefined (bundle.check.ts).
// A new maker is an entry there and nothing here: door is its slot, docs the vendor's pages it was read from, first puts it on the Keys page before the search. makers.check.ts runs over every one.
export const MAKERS = makers as Record<string, Maker>;
// The plan hosts of openai: the ChatGPT sign-in and backends that codex 0.179 names: chatgpt.com and its subdomains (backend-api, gov., ab., codex-cloud-backend.), auth.openai.com, api.openai.com (gov.api., codex-portals.api.) and api.openai.org (auth.api., platform.api.). Docs hosts such as developers., platform. and help.openai.com stay open.
// Claude Code asks for POST /v1/messages and count_tokens (code.claude.com, llm-gateway-protocol); GET /v1/models only with gateway model discovery, which is off.
// Codex with our provider asks for POST responses and GET models (codex-rs/codex-api/src/endpoint); memories/trace_summarize and a websocket are refused.
export const SLOTS: Record<string, Slot> = Object.fromEntries(Object.entries(MAKERS).map(([slot, m]) => [slot, m.door]));

// ---- own keys. The key itself is only in this process's memory: the app puts it in (key-put, over the engine's owner socket) and takes it out. No file, no environment, no log here.
// Which projects use a slot is no secret: it is kept in bakery-fence/own-key.json, where no fence lets anybody, so a project on its own key knows so also when the key is not here.
const held = new Map<string, string>();
const OWN = (home: string) => join(home, 'bakery-fence', 'own-key.json');
// Only 'no such file' means no project is on its own key. A file that is there and cannot be read or understood throws: then nothing starts (NOT_OWN.broken), and it is not written over.
export function ownOf(home: string): Record<string, string[]> {
  let text: string; try { text = readFileSync(OWN(home), 'utf8'); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {}; throw new Error(NOT_OWN.broken); }
  try { const o = JSON.parse(text); if (!o || typeof o !== 'object' || Array.isArray(o)) throw 0; return Object.fromEntries(Object.entries(o).filter(([k, v]) => Object.hasOwn(SLOTS, k) && Array.isArray(v)).map(([k, v]) => [k, (v as unknown[]).filter((x): x is string => typeof x === 'string')])); } catch { throw new Error(NOT_OWN.broken); }
}
export function setOwn(home: string, slot: string, projects: string[]) {
  // a project is on one key at most: put on this one, it leaves any other
  const o = ownOf(home), now = new Set(projects); for (const k of Object.keys(o)) if (k !== slot) o[k] = o[k]!.filter((p) => !now.has(p)); o[slot] = [...now].sort();
  mkdirSync(join(home, 'bakery-fence'), { recursive: true, mode: 0o700 });
  writeFileSync(OWN(home) + '.new', JSON.stringify(o), { mode: 0o600 }); renameSync(OWN(home) + '.new', OWN(home));
}
// the slot a project uses its own key for, if any
export const ownSlot = (home: string, project: string) => Object.entries(ownOf(home)).find(([, ps]) => ps.includes(project))?.[0];
export const putKey = (slot: string, key: string) => { held.set(slot, key); };
export const dropKey = (slot: string) => { held.delete(slot); };
export const holds = (slot: string) => held.has(slot);
// The key for a project's chat, or none: the project must be set to that slot and the key be here.
export async function keyAt(home: string, project: string, slot: string): Promise<string | undefined> { try { return ownOf(home)[slot]?.includes(project) ? held.get(slot) : undefined; } catch { return undefined; } }

// A project on its own key starts nothing on anything else: not on the plan, not on another sign-in, not on another program. The reason, or '' to start.
export const programSays = (slot: string) => `Not started: this project uses your own key. Only ${MAKERS[slot]?.name ?? 'its program'} works with it for now.`;
export const NOT_OWN = {
  program: programSays('anthropic'),
  managed: MAKERS.openai!.managed!,
  open: 'Not started: your own key needs the fence.',
  key: 'Not started: no key here. Open The Bakery app, or enter it in Keys.',
  machine: 'Not started: your own key works only on the machine it’s on.',
  broken: 'Not started: can’t read which projects use your key.',
};
export function ownRefusal(o: { slot?: string; kind: string; fenced: boolean; pass: boolean; held: boolean }): string {
  if (!o.slot) return '';
  if (o.kind !== MAKERS[o.slot]?.program) return programSays(o.slot);
  if (!o.fenced || !o.pass) return NOT_OWN.open;
  return o.held ? '' : NOT_OWN.key;
}

// What the app and the desk may ask of the engine about keys. Nothing gives a key back, and no error says what it was given: a key pasted in the wrong field must not come back in one.
export const KEY_SAYS = { slot: 'No such slot', key: 'That cannot be a key', failed: 'The key could not be changed' };
const fixed = <T>(why: string, f: () => T): T => { try { return f(); } catch { throw new Error(why); } };
export const keyCalls = (home: string) => ({
  put: (i: { slot: unknown; key: unknown }) => { const slot = String(i?.slot ?? ''), key = String(i?.key ?? ''); if (!Object.hasOwn(SLOTS, slot)) throw new Error(KEY_SAYS.slot); if (!/^[\x21-\x7e]{8,4096}$/.test(key)) throw new Error(KEY_SAYS.key); putKey(slot, key); return { ok: true }; },
  drop: (i: { slot: unknown }) => { const slot = String(i?.slot ?? ''); if (!Object.hasOwn(SLOTS, slot)) throw new Error(KEY_SAYS.slot); dropKey(slot); return { ok: true }; },
  projects: (i: { slot: unknown; projects: unknown }) => { const slot = String(i?.slot ?? ''); if (!Object.hasOwn(SLOTS, slot)) throw new Error(KEY_SAYS.slot); const ps = Array.isArray(i?.projects) ? i.projects.map(String).filter((p) => p && p.length <= 4096).slice(0, 2000) : []; fixed(KEY_SAYS.failed, () => setOwn(home, slot, ps)); return { ok: true }; },
  test: async (i: { slot: unknown }, slots?: Record<string, Slot>) => ({ said: await tryKey(String(i?.slot ?? ''), slots) }),
  state: () => { let own: Record<string, string[]> = {}; try { own = ownOf(home); } catch { /* the page says so: no projects listed */ } return { since: STARTED, slots: Object.keys(SLOTS).map((slot) => ({ slot, held: held.has(slot), projects: own[slot] ?? [], maker: MAKERS[slot]!.maker, name: MAKERS[slot]!.name, ...(MAKERS[slot]!.proposed ? { proposed: true } : {}), ...(MAKERS[slot]!.first ? { first: true } : {}), ...(SLOTS[slot]!.models ? { runs: [...new Set(Object.values(SLOTS[slot]!.models!))] } : {}) })) }; },
});
// Does the key here work? One free ask of the model's host that names no model: the list of models (GET /v1/models, platform.claude.com/docs/en/api/models/list). Only a word comes back: 'works', 'refused', 'none' or 'unreachable', never what the host said.
export async function tryKey(slot: string, slots: Record<string, Slot> = SLOTS): Promise<'works' | 'refused' | 'none' | 'unreachable'> {
  const s = Object.hasOwn(slots, slot) ? slots[slot] : undefined, key = held.get(slot);
  if (!s || !key) return 'none';
  const to = new URL(s.base), local = to.hostname === '127.0.0.1' || to.hostname === 'localhost', send = s.testSend ?? s.send;
  try {
    const address = local ? '127.0.0.1' : (await addressesOf(to.hostname, undefined, 300, 2)).find((a) => publicAddress(a.address))?.address;
    if (!address) return 'unreachable';
    const code = await new Promise<number>((ok) => {
      const q = (to.protocol === 'https:' ? secure : plain)({ host: address, servername: to.hostname, port: to.port || (to.protocol === 'https:' ? 443 : 80), path: s.test ?? '/v1/models', method: 'GET', agent: false, timeout: 10000,
        headers: { host: to.host, 'anthropic-version': '2023-06-01', [send === 'bearer' ? 'authorization' : 'x-api-key']: send === 'bearer' ? 'Bearer ' + key : key } }, (r) => { r.resume(); ok(r.statusCode ?? 0); });
      q.on('error', () => ok(0)); q.on('timeout', () => q.destroy()); q.end();
    });
    return code === 200 ? 'works' : code === 401 || code === 403 ? 'refused' : 'unreachable';
  } catch { return 'unreachable'; }
}
const STARTED = Date.now();   // the app puts its keys in again when this changed: a new plugin process holds none

// What a program is given for its door: the address on this machine and its launch's own credential, which ends with the chat. Claude Code takes the credential as a bearer.
export const doorEnv = (p: { port: number; token: string }, slot: string): Record<string, string> => (MAKERS[slot]?.program === 'codex' ? { [CODEX_PASS]: p.token } : { ANTHROPIC_BASE_URL: `http://127.0.0.1:${p.port}/model/${slot}`, ANTHROPIC_AUTH_TOKEN: p.token });
// Codex takes its provider only from its config: these -c settings, after the program's own words, as compact.ts does. Only the address and the name of the variable are here, never the credential:
// a command line is seen by every process. requires_openai_auth=false: no sign-in screen and no ChatGPT sign-in; a missing variable stops it (tried with codex 0.179.0).
export const CODEX_PASS = 'BAKERY_OWN_KEY', CODEX_ID = 'bakery-own-key';
export const codexFlags = (port: number, slot: string): string[] => [`model_provider="${CODEX_ID}"`, ...Object.entries({ name: 'The Bakery', base_url: `http://127.0.0.1:${port}/model/${slot}/v1`, env_key: CODEX_PASS, wire_api: 'responses', requires_openai_auth: false, supports_websockets: false })
  .map(([k, v]) => `model_providers.${CODEX_ID}.${k}=${JSON.stringify(v)}`)].flatMap((c) => ['-c', c]);
// [sh, …, codex, app-server, …] becomes `codex app-server … -c …`. No value holds a quote of the shell.
export const codexWrap = (port: number, slot: string): [string, ...string[]] => ['/bin/sh', '-c', 'exec "$@" ' + codexFlags(port, slot).map((a) => `'${a}'`).join(' '), 'sh'];
// A managed Codex setting comes before ours (codex: legacy_managed_config_file, legacy_managed_config_mdm, cloud managed config): one found means no start. Only whether one is there is looked at.
export function codexManaged(codexHome: string, user = process.env.USER ?? '', at = existsSync): string | undefined {
  return ['/etc/codex/managed_config.toml', join(codexHome, 'managed_config.toml'), '/Library/Managed Preferences/com.openai.codex.plist', ...(user ? [join('/Library/Managed Preferences', user, 'com.openai.codex.plist')] : [])].find((p) => at(p));
}

const say = (res: ServerResponse, code: number, why = '') => { if (res.headersSent) { res.destroy(); return; } res.writeHead(code, { Connection: 'close', 'Content-Type': 'text/plain' }); res.end(why); };
export const SAYS = {
  path: 'That path is not open',
  redirect: 'The model’s host sent a redirect: refused',
  packed: 'The model’s answer could not be read',
  host: 'The model’s host does not answer',
  body: 'The request could not be read',
};

// The key's bytes, wherever they come in a stream, become stars of the same length (a length the host gave stays right). Only a tail that may be the key's beginning waits for more.
export function unkey(key: string): Transform {
  const k = Buffer.from(key), stars = Buffer.alloc(k.length, '*');
  let held = Buffer.alloc(0);
  const clean = (b: Buffer) => { for (let i = b.indexOf(k); i >= 0; i = b.indexOf(k, i + k.length)) stars.copy(b, i); return b; };
  const tail = (b: Buffer) => { for (let n = Math.min(k.length - 1, b.length); n > 0; n--) if (b.subarray(b.length - n).equals(k.subarray(0, n))) return n; return 0; };
  return new Transform({
    transform(chunk: Buffer, _e, done) { const b = clean(Buffer.concat([held, chunk])), n = tail(b); held = Buffer.from(b.subarray(b.length - n)); done(null, b.subarray(0, b.length - n)); },
    flush(done) { done(null, held); },
  });
}
const keyless = (v: string | string[] | undefined, key: string): string | string[] | undefined => Array.isArray(v) ? v.map((x) => x.replaceAll(key, '*'.repeat(key.length))) : v?.replaceAll(key, '*'.repeat(key.length));

// The model Claude Code asks for, as the slot's host names it. Done here and not by a setting: ANTHROPIC_DEFAULT_*_MODEL changes only the words opus, sonnet and haiku, not the full name
// Paseo starts a chat with, and a second --settings (modelOverrides) takes the place of Paseo's own (tried with 2.1.354). A name that is not Claude's stays: the person set it.
export function named(slot: Slot, model: string): string {
  if (!model.startsWith('claude-')) return model;
  if (slot.models) return slot.models[model.includes('haiku') ? 'haiku' : model.includes('sonnet') ? 'sonnet' : 'opus'];
  return slot.prefix ? slot.prefix + model.replace(/\[1m\]$/, '').replace(/-\d{8}$/, '').replace(/-(\d+)-(\d+)$/, '-$1.$2') : model;
}
const BIG = 64 * 1024 * 1024;   // twice what Anthropic takes (32 MB)
async function renamed(req: IncomingMessage, slot: Slot): Promise<Buffer | undefined> {
  const parts: Buffer[] = []; let n = 0;
  for await (const c of req as AsyncIterable<Buffer>) { if ((n += c.length) > BIG) return undefined; parts.push(c); }
  try { const o = JSON.parse(Buffer.concat(parts).toString('utf8')); if (typeof o?.model !== 'string') return undefined; o.model = named(slot, o.model); return Buffer.from(JSON.stringify(o)); } catch { return undefined; }
}

// One request that already showed its credential: to the slot's host, under its address, with the key on. `rest` is the path after the door's own part, with its query.
// answered: the host gave an answer of any kind; a host that is down or never reached does not call it
export async function through(req: IncomingMessage, res: ServerResponse, slot: Slot, key: string, rest: string, answered?: () => void): Promise<void> {
  const to = new URL(slot.base), local = to.hostname === '127.0.0.1' || to.hostname === 'localhost', base = to.pathname.replace(/\/+$/, '');
  if (to.protocol !== 'https:' && !(local && to.protocol === 'http:')) return say(res, 502, SAYS.host);
  const path = base + rest, asked = path.split('?')[0]!;
  if (!['GET', 'POST'].includes(req.method ?? '') || !rest.startsWith('/') || new URL(path, 'http://door').pathname !== asked || /%2e|%2f|%5c|\\/i.test(asked)) return say(res, 403, SAYS.path);
  if (slot.exact ? !slot.exact.includes(req.method + ' ' + asked.slice(base.length)) : !(slot.paths ?? ['/']).some((p) => (base + p).endsWith('/') ? asked.startsWith(base + p) : asked === base + p || asked.startsWith(base + p + '/'))) return say(res, 403, SAYS.path);
  const address = local ? '127.0.0.1' : (await addressesOf(to.hostname)).find((a) => publicAddress(a.address))?.address;
  if (!address) return say(res, 502, SAYS.host);
  const headers: Record<string, string | string[] | undefined> = { ...req.headers, host: to.host, connection: 'close', 'accept-encoding': 'gzip, deflate, br' };
  for (const h of ['authorization', 'x-api-key', 'proxy-authorization', 'proxy-connection', 'cookie', 'upgrade', 'keep-alive', 'te', 'trailer', 'transfer-encoding']) delete headers[h];
  let body: Buffer | undefined;
  if ((slot.models || slot.prefix) && req.method === 'POST') {
    body = await renamed(req, slot).catch(() => undefined); if (!body) return say(res, 400, SAYS.body);
    headers['content-length'] = String(body.length);
  }
  if (key) headers[slot.send === 'bearer' ? 'authorization' : 'x-api-key'] = slot.send === 'bearer' ? 'Bearer ' + key : key;
  const up = (to.protocol === 'https:' ? secure : plain)({ host: address, servername: to.hostname, port: to.port || (to.protocol === 'https:' ? 443 : 80), path, method: req.method, headers, agent: false }, (r) => {
    answered?.();
    const code = r.statusCode ?? 502;
    if (code >= 300 && code < 400) { r.destroy(); return say(res, 502, SAYS.redirect); }
    const packed = String(r.headers['content-encoding'] ?? 'identity').toLowerCase().trim(), open = { gzip: createGunzip, 'x-gzip': createGunzip, deflate: createInflate, br: createBrotliDecompress, identity: null }[packed];
    if (open === undefined) { r.destroy(); return say(res, 502, SAYS.packed); }
    const out: Record<string, string | string[] | undefined> = {};
    for (const [h, v] of Object.entries(r.headers)) if (!['connection', 'keep-alive', 'transfer-encoding', 'set-cookie', ...(open ? ['content-encoding', 'content-length'] : [])].includes(h)) out[h] = key ? keyless(v, key) : v;
    res.writeHead(code, out);
    // one line from the host to the program: a host that breaks off, a bad packing or a program that goes ends all of it, and the program's answer is cut, not left open
    pipeline([r, ...(open ? [open()] : []), ...(key ? [unkey(key)] : []), res] as unknown as [NodeJS.ReadableStream, NodeJS.WritableStream], (e) => { if (e) { r.destroy(); res.destroy(); } });
  });
  up.on('error', () => say(res, 502, SAYS.host));
  res.on('close', () => up.destroy());
  if (body) up.end(body); else req.pipe(up);
}

// The sealed room's door: a listener of one job, its pass as a bearer, the reseller's address as its one slot.
export async function relay(base: string, key: string): Promise<{ port: number; pass: string; path: string; close(): void }> {
  const to = new URL(base), local = to.hostname === '127.0.0.1' || to.hostname === 'localhost', pass = randomBytes(24).toString('hex'), path = to.pathname.replace(/\/+$/, '');
  if (to.protocol !== 'https:' && !(local && to.protocol === 'http:')) throw new Error('A reseller is reached by https');
  const want = Buffer.from('Bearer ' + pass), slot: Slot = { base: to.origin, send: 'bearer', paths: [path || '/'] };
  const server = createServer((req, res) => {
    const got = Buffer.from(req.headers.authorization ?? '');
    if (got.length !== want.length || !timingSafeEqual(got, want)) return say(res, 401);
    through(req, res, slot, key, req.url ?? '').catch(() => res.destroy());
  });
  await new Promise<void>((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
  server.unref();
  return { port: (server.address() as { port: number }).port, pass, path, close: () => { server.closeAllConnections(); server.close(); } };
}
