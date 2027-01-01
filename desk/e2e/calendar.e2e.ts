// A calendar: the address of a made-up one is checked, kept in a file only the owner can read, and never comes back out; its events do. A test desk takes an address on this Mac.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { finish } from './e2e.ts';

const D = new Date(), from = new Date(D.getFullYear(), D.getMonth(), D.getDate()).getTime(), z = (h: number) => new Date(from + h * 36e5).toISOString().replace(/[-:]|\.\d+/g, '');
const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:1', `DTSTART:${z(10)}`, `DTEND:${z(11)}`, 'SUMMARY:Design review', 'X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij', 'END:VEVENT', 'BEGIN:VEVENT', 'UID:2', `DTSTART:${z(-24 * 7 + 15)}`, `DTEND:${z(-24 * 7 + 16)}`, 'RRULE:FREQ=WEEKLY', 'SUMMARY:Sprint planning', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
const s = createServer((q, r) => { if (q.url === '/me%40shop.example/basic.ics') r.end(ics); else { r.statusCode = 404; r.end(); } }); await new Promise<void>((done) => { s.listen(0, '127.0.0.1', done); });
const base = `http://127.0.0.1:${(s.address() as { port: number }).port}`, link = `${base}/me%40shop.example/basic.ics`, file = join(process.cwd(), 'files/calendar.json');
const set = async (which: string, to: string) => (await fetch('/live/calendar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ which, link: to }) })).json();
const day = async () => (await fetch(`/live/calendar?from=${from}&to=${from + 864e5}`)).json();

await set('work', ''); await set('personal', '');
assert.deepEqual(await day(), { on: [], list: [] });
assert.equal((await set('work', 'https://shop.example/basic.ics')).error, 'Not a secret iCal address');
assert.equal((await set('work', `${base}/other/basic.ics`)).error, 'Google does not know this address');
assert.equal((await set('home', link)).ok, false); assert.deepEqual((await day()).on, [], 'nothing wrong is kept');
assert.deepEqual(await set('personal', link), { ok: true });
const d = await day(); assert.deepEqual([d.on, d.list.map((e: any) => [e.title, e.which, e.at - from, e.join])], [['personal'], [['Design review', 'personal', 36e6, 'https://meet.google.com/abc-defg-hij'], ['Sprint planning', 'personal', 54e6, '']]]);
assert.ok(!JSON.stringify(d).includes('basic.ics'), 'the address never comes back');
assert.equal(statSync(file).mode & 0o777, 0o600, 'only the owner can read it'); assert.ok(existsSync(file) && JSON.parse(readFileSync(file, 'utf8')).personal === link);
assert.deepEqual(await set('personal', ''), { ok: true }); assert.deepEqual(await day(), { on: [], list: [] }); assert.ok(!readFileSync(file, 'utf8').includes('basic.ics'), 'Remove takes it off the disk');
console.log('CALENDAR OK'); s.close();
finish();
