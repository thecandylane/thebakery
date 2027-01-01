// A code for a phone on the mini, whose Bakery has no screen. As the account of the phone's front, since it goes through a socket in that account's folder:
//   sudo -u _bakeryphone /Library/Bakery/phone/bin/node /Library/Bakery/phone/front/desk/phone-code.ts
// `list` shows the phones, `remove <id>` takes one out. On a desk with a screen the Phone tile does this.
import { request } from 'node:http';
import { join } from 'node:path';
import { HOME, SOCK } from './phone-front.ts';

const [op = 'add', id] = process.argv.slice(2);
try {
  const r = await new Promise<any>((done, fail) => {
    const q = request({ socketPath: join(process.env.BAKERY_PHONE_DATA ?? HOME, SOCK), method: 'POST', path: '/' }, (m) => { let b = ''; m.on('data', (c) => { b += c; }); m.on('end', () => { try { done(JSON.parse(b)); } catch (e) { fail(e as Error); } }); });
    q.on('error', fail); q.end(JSON.stringify({ op, id }));
  });
  if (!r.ok) throw new Error(r.error);
  if (r.data.code) console.log(`${r.data.url}\nCode: ${r.data.code.slice(0, 4)}-${r.data.code.slice(4)} (good for five minutes, once)`);
  else console.log(r.data.phones.map((p: { id: string; name: string; seen: number }) => `${p.id}  ${p.name}  ${new Date(p.seen).toLocaleString('en-GB')}`).join('\n') || 'No phones');
  process.exit(0);
} catch (e) { const c = (e as NodeJS.ErrnoException).code; console.error(c === 'EACCES' || c === 'EPERM' ? 'This is not the account of the phone\'s front' : c ? 'The phone\'s front does not run' : (e as Error).message); process.exit(1); }
