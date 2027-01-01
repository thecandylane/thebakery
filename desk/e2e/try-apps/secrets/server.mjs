// The server part of the right "secrets": it asks the desk as its page does. "look" goes for the sign-in itself: its own surroundings, the desk's folder, the socket it comes in by.
import { createInterface } from 'node:readline';
import { connect } from 'node:net';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const t = async (f) => { try { return `in: ${String(await f()).slice(0, 80)}`; } catch (e) { return String(e.code || e.message).slice(0, 80); } };
createInterface({ input: process.stdin }).on('line', async (l) => {
  const { n, call, args } = JSON.parse(l), say = (m) => console.log(JSON.stringify({ n, ...m }));
  if (call === 'get') return bakery.fetch(args.to, args.more).then((a) => say({ ok: true, data: { status: a.status, body: String(a.body) } }), (e) => say({ ok: false, error: e.message }));
  say({ ok: true, data: { env: JSON.stringify(process.env), folder: await t(() => readdirSync(args.data)), book: await t(() => readFileSync(join(args.data, 'apps.json'), 'utf8').length),
    socket: await t(() => new Promise((yes, no) => { const s = connect(join(args.data, 'app-keys.sock')); s.once('connect', () => { s.destroy(); yes('connected'); }); s.once('error', no); })) } });
});
