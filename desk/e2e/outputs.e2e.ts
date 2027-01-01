// Two throwaway engines, one connected to the other, and a desk on the first, with a toy program on both: a chat hands over files through the Bakery's own tool. The card, the list, whole and in part,
// after both engines and the desk were started again, and gone with the chat. Engines on 48491 and 48492, desk on 48493. node desk/e2e/outputs.e2e.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setup } from '../engine/setup.ts';

const DIR = realpathSync(mkdtempSync(join(tmpdir(), 'desk-outputs-'))), PORT = 48493, B = `http://127.0.0.1:${PORT}`, HOSTS = [['here', 48491], ['there', 48492]] as const;
for (const p of [PORT, ...HOSTS.map((x) => x[1])]) if (await fetch(`http://127.0.0.1:${p}`).then(() => true, (e) => e.cause?.code !== 'ECONNREFUSED')) throw new Error(`Port in use ${p}`);
for (const k of Object.keys(process.env)) if (/^(PASEO|CLAUDE)/.test(k) && k !== 'PASEO_BIN' && k !== 'PASEO_AGENT_ID') delete process.env[k];
const env = (h: string) => ({ ...process.env, PASEO_HOME: join(DIR, h) }), nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(f: () => Promise<T>, what: string, s = 60): Promise<NonNullable<T>> { for (const end = Date.now() + s * 1000; Date.now() < end; await nap(250)) { const v = await f().catch(() => null); if (v) return v; } throw new Error(`Timed out waiting for ${what}`); }
const paseo = (h: string, cwd: string, ...a: string[]) => execFileSync('paseo', a, { cwd, env: env(h), timeout: 120000, encoding: 'utf8' });
const start = () => Promise.all(HOSTS.map(async ([h]) => paseo(h, DIR, 'daemon', 'start', '--home', join(DIR, h), '--timeout', '90'))), halt = () => { for (const [h] of HOSTS) try { paseo(h, DIR, 'daemon', 'stop', '--home', join(DIR, h)); } catch { /* it was not running */ } };
const get = async (p: string): Promise<any> => (await fetch(B + p)).json(), post = (p: string, b: object): Promise<any> => fetch(`${B}/live/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(b) }).then((r) => r.json());
let desk: ChildProcess | undefined;
const serve = async () => { desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: 'ignore', env: { ...env('here'), DESK_TEST: '1', DESK_TEST_FAR_HOME: join(DIR, 'there'), PORT: String(PORT), PASEO_WS: '48491', DESK_FILES: join(DIR, 'desk') } });
  await until(async () => { const s = await get('/live/state'); return s.machines.find((x: any) => x.title === 'Shed')?.online && ['toy', 'toy@Shed'].every((id) => s.projects.some((p: any) => p.id === id)); }, 'the desk with both machines', 90); };
// a program that calls a tool when it is told to, and says it did, as the real ones do
const TOY = `import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
const at = new Map(), send = (o) => console.log(JSON.stringify({ jsonrpc: '2.0', ...o }));
async function call(servers, name, args) {
  for (const s of servers) {
    if (!s.url) continue;
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...Object.fromEntries((s.headers ?? []).map((h) => [h.name, h.value])) };
    const rpc = async (method, params, id) => { const r = await fetch(s.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method, params, ...(id ? { id } : {}) }) }), sid = r.headers.get('mcp-session-id'); if (sid) headers['mcp-session-id'] = sid;
      const t = await r.text(); if (!id) return null; const line = t.trimStart().startsWith('{') ? t : t.split('\\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).find((l) => l.includes('"id"')); return JSON.parse(line).result; };
    await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'toy', version: '1' } }, 1); await rpc('notifications/initialized', {});
    const tool = (await rpc('tools/list', {}, 2)).tools.find((t) => t.name.endsWith(name)); if (!tool) continue;
    return (await rpc('tools/call', { name: tool.name, arguments: args }, 3)).content.map((c) => c.text ?? '').join('');
  }
  return 'NO TOOL';
}
createInterface({ input: process.stdin }).on('line', async (l) => { const m = JSON.parse(l), sessionId = m.params?.sessionId, up = (update) => send({ method: 'session/update', params: { sessionId, update } });
  let result = { stopReason: 'end_turn' };
  if (m.method === 'initialize') result = { protocolVersion: 1, agentCapabilities: { loadSession: true, mcpCapabilities: { http: true } } };
  else if (m.method === 'session/new' || m.method === 'session/load') { result = { sessionId: sessionId ?? randomUUID(), modes: { currentModeId: 'default', availableModes: [{ id: 'default', name: 'Ask' }] }, models: { currentModelId: 'm', availableModels: [{ modelId: 'm', name: 'M' }] } }; at.set(result.sessionId, m.params); }
  else if (m.method === 'session/prompt') {
    const text = m.params.prompt.map((p) => p.text ?? '').join(''), say = (t) => up({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: t } });
    if (text.startsWith('call ')) for (const args of JSON.parse(text.slice(5))) {
      const toolCallId = randomUUID(); up({ sessionUpdate: 'tool_call', toolCallId, title: 'bakery_output', kind: 'other', status: 'in_progress', rawInput: args });
      const said = await call(at.get(sessionId).mcpServers, 'bakery_output', args).catch((e) => 'FAILED ' + e.message);
      up({ sessionUpdate: 'tool_call_update', toolCallId, status: said.startsWith('out-') ? 'completed' : 'failed', rawOutput: said }); say('SAID ' + said + '\\n\\n');
    } else say('A page:\\n\\n\`\`\`html\\n<title>The plan</title><p>one\\n\`\`\`\\n');
  }
  if (m.id != null) send({ id: m.id, result }); });`;
const song = Buffer.concat([Buffer.from('ID3\x04'), Buffer.from(Array.from({ length: 300000 }, (_, i) => i % 251))]);
try {
  writeFileSync(join(DIR, 'toy.mjs'), TOY); mkdirSync(join(DIR, 'desk'));
  for (const [h, port] of HOSTS) {
    const toy = join(DIR, `${h}-files`, 'toy'); mkdirSync(join(toy, 'made'), { recursive: true }); mkdirSync(join(DIR, h));
    writeFileSync(join(DIR, h, 'config.json'), JSON.stringify({ daemon: { listen: `127.0.0.1:${port}`, relay: { enabled: false } }, agents: { providers: { toy: { extends: 'acp', label: 'Toy', command: [process.execPath, join(DIR, 'toy.mjs')] } } } }));
    writeFileSync(join(toy, 'made/a song.mp3'), song); writeFileSync(join(toy, 'made/page.html'), '<title>x</title><script>1</script>'); writeFileSync(join(DIR, `${h}-files`, 'private.txt'), 'private'); symlinkSync(join(DIR, `${h}-files`, 'private.txt'), join(toy, 'link.txt'));
    execFileSync('sh', ['-c', 'git init -q -b main && git add made && git -c user.name=t -c user.email=t@example.com commit -qm first'], { cwd: toy });
  }
  await start(); for (const [h] of HOSTS) paseo(h, join(DIR, `${h}-files`, 'toy'), 'project', 'create', '.');
  paseo('here', DIR, 'host', 'add', 'tcp://127.0.0.1:48492', '--label', 'Shed');
  for (const [h] of HOSTS) { process.env.PASEO_HOME = join(DIR, h); await setup({ home: join(DIR, h), desk: { port: PORT, data: join(DIR, 'desk') } }); } delete process.env.PASEO_HOME;   // what is there before the setup is an open space: a fence cannot start inside another one
  await serve();
  const rest = (id: string) => until(async () => { const c = await get(`/live/chat?id=${id}`); return !c.working && c.entries?.length ? c : null; }, `${id} to rest`), chats: Record<string, string> = {}, outs: Record<string, any[]> = {};
  for (const [h] of HOSTS) {
    const far = h === 'there', on = far ? 'toy@Shed' : 'toy';
    await until(async () => ((await get(`/live/kinds${far ? `?machine=${encodeURIComponent((await get('/live/state')).machines.find((x: any) => x.title === 'Shed').id)}` : ''}`)) as any[]).some((k) => k.runtime === 'toy'), `the toy program ${h}`);
    const made = await post('start', { project: on, space: `${on}-main`, runtime: 'toy', model: 'm', mode: 'default', title: 'Hands over', text: 'hello' }); assert.ok(made.ok, JSON.stringify(made)); const id = chats[h] = made.data.id as string;
    await until(async () => JSON.stringify(await get(`/live/chat?id=${id}`)).includes('The plan'), `the page ${h}`); await rest(id);
    await post('send', { id, text: `call ${JSON.stringify([{ file: 'made/a song.mp3', text: 'A song' }, { file: 'made/page.html', text: 'A page' }, { file: '../private.txt', text: 'no' }, { file: 'link.txt', text: 'no' }])}` });
    const c = await until(async () => { const v = await get(`/live/chat?id=${id}`); return !v.working && (JSON.stringify(v).match(/SAID/g) ?? []).length >= 4 ? v : null; }, `the hand-over ${h}`);
    assert.equal((JSON.stringify(c.entries).match(/That file is outside this space/g) ?? []).length >= 2, true, 'outside is refused');
    const cards = c.entries.map((e: any) => e.item.out).filter(Boolean); assert.deepEqual(cards.map((o: any) => [o.name, o.text, o.size]), [['a song.mp3', 'A song', song.length], ['page.html', 'A page', 34]], `the cards ${h}`);
    outs[h] = cards;
  }
  const look = async (when: string) => { for (const [h] of HOSTS) {
    const id = chats[h]!, l = await until(async () => { const v = await get(`/live/outputs?id=${id}`); return v.list?.length === 3 && !v.error ? v : null; }, `the list ${h} ${when}`); assert.equal(l.here, h === 'here'); assert.deepEqual(l.list.map((o: any) => o.name), ['page.html', 'a song.mp3', 'The plan.html']); assert.ok(l.list.every((o: any) => !('from' in o) && !('source' in o)));
    const [page, all, part, words] = [await fetch(B + outs[h]![1].src), await fetch(B + outs[h]![0].src), await fetch(B + outs[h]![0].src, { headers: { Range: 'bytes=1000-1009' } }), await fetch(`${B}/live/media?id=${id}&out=${l.list[2].id}`)];
    assert.equal(page.headers.get('content-type'), 'application/octet-stream', 'a page is bare bytes'); assert.match(page.headers.get('content-disposition')!, /^attachment/); assert.match(await page.text(), /<script>/); assert.equal(await words.text(), '<title>The plan</title><p>one');
    assert.equal(all.headers.get('content-type'), 'audio/mpeg'); assert.ok(Buffer.from(await all.arrayBuffer()).equals(song)); assert.equal(part.status, 206); assert.ok(Buffer.from(await part.arrayBuffer()).equals(song.subarray(1000, 1010)));
    for (const no of ['out-0123456789abcdef', '../book.json', 'book.json', '']) assert.equal((await fetch(`${B}/live/media?id=${id}&out=${encodeURIComponent(no)}`)).status, 404, no);
    // where a file lies is said of a picture of this chat alone, and to no other page
    for (const pic of [outs[h]![1].src, `/live/pic?id=${id}&path=%2Fetc%2Fhosts`, `/live/media?id=${id}&out=out-0123456789abcdef`, outs[h]![1].src.replace(id, 'x')]) assert.deepEqual(await post('reveal', { id, pic, say: true }), { ok: false, error: 'No file' }, pic);
    assert.equal((await fetch(`${B}/live/reveal`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:1' }, body: JSON.stringify({ id, pic: outs[h]![1].src, say: true }) })).status, 403);
    const r = await post('reveal', { id, out: l.list[1].id }); assert.equal(r.ok, h === 'here', JSON.stringify(r)); if (h === 'here') assert.equal((await post('reveal', { id, out: 'out-0123456789abcdef' })).ok, false);
  } };
  await look('at once');
  for (const [h] of HOSTS) rmSync(join(DIR, `${h}-files`, 'toy', 'made'), { recursive: true });
  desk!.kill(); halt(); await nap(500); await start(); await serve(); await look('after a restart, the files themselves gone'); console.log('it survives a restart');
  // A picture handed over, and the same one written in the answer: both in the chat's pictures, one wish for their pane, taken once, and none again when engine and desk start anew.
  const dot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), wants = async (id: string): Promise<any[]> => { await get(`/live/chat?id=${id}`); return ((await get('/live/state')).opens ?? []).filter((w: any) => w.chat === id && !w.more); };
  for (const [h] of HOSTS) {
    const id = chats[h]!; assert.deepEqual(await wants(id), []); writeFileSync(join(DIR, `${h}-files`, 'toy', 'dot.png'), dot);
    await post('send', { id, text: `call ${JSON.stringify([{ file: 'dot.png', text: '![A dot](dot.png)' }])}` });
    assert.equal((await until(async () => ((await get('/live/state')).opens ?? []).find((w: any) => w.chat === id), `the mark of a chat that nobody has open ${h}`)).pics, true);
    const l = await until(async () => { const v = await get(`/live/pictures?id=${id}`); return v.list?.length === 2 ? v.list : null; }, `the pictures ${h}`); assert.deepEqual(l.map((p: any) => p.name).sort(), ['A dot', 'dot.png']);
    for (const p of l) { const r = await fetch(B + p.src); assert.equal(r.headers.get('content-type'), 'image/png', `${h} ${p.src}`); assert.ok(Buffer.from(await r.arrayBuffer()).equals(dot));
      assert.deepEqual(await post('reveal', { id, pic: p.src, say: true }), { ok: true, data: { path: join(DIR, `${h}-files`, 'toy', 'dot.png'), here: h === 'here' } }, `${h} ${p.name}`); assert.equal((await post('reveal', { id, pic: p.src })).ok, h === 'here'); }
    const w = await until(async () => { const x = await wants(id); return x.length ? x : null; }, `the wish ${h}`); assert.equal(w.length, 1); assert.equal(w[0].pics, true); assert.equal((await post('opened', { id: w[0].id, at: 'screen' })).data, true); assert.equal((await post('opened', { id: w[0].id, at: 'screen' })).data, false);
    await rest(id); assert.deepEqual(await wants(id), [], 'one for the answer');
  }
  desk!.kill(); halt(); await nap(500); await start(); await serve(); for (const [h] of HOSTS) { await rest(chats[h]!); assert.deepEqual(await wants(chats[h]!), [], `old pictures ask for nothing ${h}`); assert.equal((await get(`/live/pictures?id=${chats[h]}`)).list.length, 2); } console.log('pictures');
  for (const [h] of HOSTS) {   // gone from where the chat made it: the one handed over has its copy, the one that only stood in the answer has nothing
    const id = chats[h]!, o = (await get(`/live/outputs?id=${id}`)).list.find((x: any) => x.name === 'dot.png').id, l = (await get(`/live/pictures?id=${id}`)).list; rmSync(join(DIR, `${h}-files`, 'toy', 'dot.png'));
    for (const p of l) { const r = await post('reveal', { id, pic: p.src, say: true }); if (p.src.includes(o)) { assert.ok(r.data.path.endsWith(`/${id}/${o}`), JSON.stringify(r)); assert.ok(existsSync(r.data.path)); } else assert.deepEqual(r, { ok: false, error: 'No file' }); }
  } console.log('where they lie');
  for (const [h] of HOSTS) { const at = join(DIR, h, 'bakery-fence/outputs', chats[h]!); assert.equal(readdirSync(at).length, 4); await post('archive', { id: chats[h] }); await until(async () => !existsSync(at), `the copies ${h} to go with the chat`); }
  console.log('OUTPUTS OK');
} finally { desk?.kill(); halt(); await nap(500); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
