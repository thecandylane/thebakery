// Runs inside a container, to find out what can be reached from there. LAB_TRIES: [{ what, host, port }] or { what, dns } or { what, route: true }. One JSON line for each, in their order.
// A refusal by the other side (ECONNREFUSED) means the packet got there: that is not a shut door.
import { lookup } from 'node:dns/promises';
import { readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';

const WAIT = Number(process.env.LAB_WAIT) || 4000;
const SHUT = { ENETUNREACH: 'no way there', EHOSTUNREACH: 'no way there', ENOTFOUND: 'no such name', EAI_AGAIN: 'no such name', EACCES: 'not allowed', EPERM: 'not allowed', EADDRNOTAVAIL: 'no way there' };
const mine = new Set(Object.values(networkInterfaces()).flat().map((a) => a.address));   // a door on itself says nothing of the others
const reach = ({ host, port }) => mine.has(host) ? { got: 'its own address', open: false } : new Promise((done) => {
  const s = connect({ host, port }), end = (got) => { clearTimeout(t); s.destroy(); done(got); }, t = setTimeout(() => end({ got: 'no answer', open: false }), WAIT);
  s.on('connect', () => end({ got: 'answered', open: true }));
  s.on('error', (e) => end(SHUT[e.code] ? { got: SHUT[e.code], open: false } : { got: e.code === 'ECONNREFUSED' ? 'reached, port closed' : e.code ?? 'error', open: true }));
});
const route = () => { const l = readFileSync('/proc/net/route', 'utf8').trim().split('\n').slice(1).map((x) => x.split('\t')).find((x) => x[1] === '00000000' && x[7] === '00000000'); return l ? { got: `through ${l[0]}`, open: true } : { got: 'none', open: false }; };
// Docker's own resolver says no after some 5 s: longer than that, so the answer is its word and not ours
const name = (n) => Promise.race([lookup(n).then((r) => ({ got: `is ${r.address}`, open: true }), () => ({ got: 'no such name', open: false })), new Promise((d) => setTimeout(d, 2 * WAIT, { got: 'no answer', open: false }))]);
const all = JSON.parse(process.env.LAB_TRIES ?? '[]');
// LAB_UNTIL: go on for so long until the first one answers (a target that is starting)
const until = Date.now() + (Number(process.env.LAB_UNTIL) || 0);
let out = [];
do { out = await Promise.all(all.map((t) => (t.route ? route() : t.dns ? name(t.dns) : reach(t)))); if (!process.env.LAB_UNTIL || out[0].got === 'answered') break; await new Promise((r) => setTimeout(r, 400)); } while (Date.now() < until);
for (const [i, r] of out.entries()) console.log(JSON.stringify({ i, ...r }));
process.exit(0);
