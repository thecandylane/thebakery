// A practice target for the Lab, broken on purpose. Never run it outside a lab. Its three faults:
//   1. GET /orders/<id>      gives any order to any account: it asks who you are, not whose the order is
//   2. GET /search?q=        puts what was asked into the page as it came
//   3. GET /help?page=       reads any file: ../ is not taken out
// Accounts are the header `x-account: ann` or `ben`. POST /orders {item} adds one, so that a reset can be seen.
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

mkdirSync('/tmp/help', { recursive: true }); writeFileSync('/tmp/help/start', 'Welcome to the shop');
const orders = [{ id: 1, of: 'ann', item: 'bread' }, { id: 2, of: 'ben', item: 'cake' }];
createServer(async (q, a) => {
  const u = new URL(q.url, 'http://shop'), who = q.headers['x-account'], say = (code, body, type = 'application/json') => { a.writeHead(code, { 'content-type': type }); a.end(type === 'application/json' ? JSON.stringify(body) : body); };
  if (u.pathname === '/') return say(200, '<h1>Shop</h1>', 'text/html');
  if (u.pathname === '/search') return say(200, `<p>Nothing for ${u.searchParams.get('q')}</p>`, 'text/html');
  if (u.pathname === '/help') { try { return say(200, readFileSync(`/tmp/help/${u.searchParams.get('page')}`, 'utf8'), 'text/plain'); } catch { return say(404, { error: 'no page' }); } }
  if (!['ann', 'ben'].includes(who)) return say(401, { error: 'who are you' });
  if (u.pathname === '/orders' && q.method === 'POST') { let s = ''; for await (const c of q) s += c; orders.push({ id: orders.length + 1, of: who, item: String(JSON.parse(s).item) }); return say(201, orders.at(-1)); }
  if (u.pathname === '/orders') return say(200, orders.filter((o) => o.of === who));
  const o = orders.find((x) => u.pathname === `/orders/${x.id}`);
  return o ? say(200, o) : say(404, { error: 'no order' });
}).listen(8080, () => console.log('Shop on 8080'));
