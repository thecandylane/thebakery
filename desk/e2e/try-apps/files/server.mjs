// The server part of the right "files": it asks the desk as its page does. "look" goes for the folder by itself, by its path.
import { createInterface } from 'node:readline';
import { readdirSync, readFileSync, writeFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
const t = (f) => { try { return `in: ${String(f()).slice(0, 80)}`; } catch (e) { return String(e.code || e.message).slice(0, 80); } };
createInterface({ input: process.stdin }).on('line', async (l) => {
  const { n, call, args } = JSON.parse(l), say = (m) => console.log(JSON.stringify({ n, ...m }));
  if (call === 'read') return bakery.files.read(args.in, args.path).then((a) => say({ ok: true, data: a.body }), (e) => say({ ok: false, error: e.message }));
  say({ ok: true, data: { list: t(() => readdirSync(args.at)), read: t(() => readFileSync(join(args.at, 'words.txt'), 'utf8')), write: t(() => writeFileSync(join(args.at, 'by-itself.txt'), 'x')), link: t(() => symlinkSync('/etc', join(args.at, 'by-itself'))) } });
});
