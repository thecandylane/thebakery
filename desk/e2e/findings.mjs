// The Findings app as the owner sees it: see example-apps.mjs for how to run it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stage } from './example-apps.mjs';

// The scores by themselves, against the examples FIRST publishes: https://www.first.org/cvss/v3-1/examples and https://www.first.org/cvss/v4.0/examples (version 1.10)
const html = readFileSync(join(import.meta.dirname, '../../apps/bakery.findings/index.html'), 'utf8'), L = new Function(`${/<script id="logic">([\s\S]*?)<\/script>/.exec(html)[1]}; return { readVector, writeVector, scoreOf, kindOfScore, reportOf, grade };`)();
const scored = (v) => { const r = L.readVector(v); return L.scoreOf(r.version, r.values); };
const FIRSTS = `3.1 6.4 AV:N/AC:L/PR:L/UI:N/S:C/C:L/I:L/A:N
3.1 3.1 AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N
3.1 9.9 AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H
3.1 4.2 AV:L/AC:L/PR:H/UI:N/S:U/C:L/I:L/A:L
3.1 7.2 AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:H/A:H
3.1 7.8 AV:L/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:H
3.1 7.5 AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N
3.1 9.8 AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H
3.1 6.8 AV:N/AC:H/PR:N/UI:N/S:C/C:N/I:H/A:N
3.1 6.8 AV:P/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H
3.1 5.8 AV:N/AC:L/PR:N/UI:N/S:C/C:L/I:N/A:N
3.1 9.3 AV:A/AC:L/PR:N/UI:N/S:C/C:H/I:N/A:H
3.1 9.0 AV:N/AC:L/PR:L/UI:R/S:C/C:H/I:H/A:H
3.1 7.0 AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N/E:F/RL:O/RC:C
3.1 10 AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H
4.0 7.3 AV:L/AC:L/AT:P/PR:L/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N
4.0 7.7 AV:N/AC:L/AT:P/PR:N/UI:P/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N
4.0 5.2 AV:N/AC:L/AT:P/PR:N/UI:P/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N/E:U
4.0 8.3 AV:N/AC:L/AT:P/PR:N/UI:N/VC:H/VI:L/VA:L/SC:N/SI:N/SA:N
4.0 8.1 AV:N/AC:L/AT:P/PR:N/UI:N/VC:H/VI:L/VA:L/SC:N/SI:N/SA:N/CR:H/IR:L/AR:L/MAV:N/MAC:H/MVC:H/MVI:L/MVA:L
4.0 4.6 AV:L/AC:L/AT:N/PR:N/UI:A/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N
4.0 5.1 AV:N/AC:L/AT:N/PR:N/UI:A/VC:N/VI:N/VA:N/SC:L/SI:L/SA:N
4.0 6.9 AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:N/SC:L/SI:L/SA:N
4.0 5.9 AV:L/AC:L/AT:N/PR:H/UI:N/VC:N/VI:N/VA:N/SC:H/SI:N/SA:N
4.0 9.4 AV:L/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:H/SI:H/SA:H
4.0 9.3 AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:H/VA:N/SC:H/SI:H/SA:H
4.0 8.3 AV:P/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:H/SA:N/S:P/V:D
4.0 8.7 AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N/E:A
4.0 9.3 AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N/E:A
4.0 8.2 AV:N/AC:H/AT:P/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N/E:P
4.0 5.5 AV:N/AC:H/AT:P/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N/E:P/MAC:L/MAT:N/MVC:N/MVI:N/MVA:L
4.0 6.4 AV:A/AC:L/AT:N/PR:N/UI:N/VC:N/VI:L/VA:N/SC:H/SI:N/SA:H
4.0 8.4 AV:L/AC:L/AT:N/PR:H/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N/R:I
4.0 7.1 AV:L/AC:L/AT:P/PR:H/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N/R:I
4.0 7.0 AV:P/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N`.split('\n').map((l) => l.split(' '));
// One example is left out as FIRST prints it: "Immutable containers" gives 8.2 to the regreSSHion vector without its E:P. FIRST's own calculator gives 9.2 there, and 8.2 only with E:P, as its regreSSHion example says.
assert.equal(scored('CVSS:4.0/AV:N/AC:H/AT:P/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N'), 9.2);
for (const [version, want, rest] of FIRSTS) assert.equal(scored(`CVSS:${version}/${rest}`), Number(want), rest);
for (const [bad, why] of [['CVSS:3.0/AV:N', /starts with/], ['CVSS:3.1/AV:N', /Missing: AC/], ['CVSS:3.1/AV:N/AV:N', /Twice/], ['CVSS:4.0/AV:constructor', /Not known/], ['CVSS:3.1/__proto__:N', /Not known/], ['', /starts with/]]) assert.throws(() => L.readVector(bad), why);
{ const r = L.readVector(`CVSS:4.0/E:P/${FIRSTS[15][2]}/MAV:X`); assert.equal(L.writeVector('4.0', r.values), `CVSS:4.0/${FIRSTS[15][2]}/E:P`, 'in the order it has to be, without what is not said'); assert.equal(L.kindOfScore('4.0', r.values), 'CVSS-BT'); }
{ const t = L.reportOf({ title: 'A\n# B', state: 'ready', evidence: 'x\n```\n# not a heading\n````\n', cvss: {} }); assert.match(t, /^# A # B\n/); assert.match(t, /`````\nx\n```\n# not a heading\n````\n`````/); assert.match(t, /No scope is written down/); }

export default async (browser) => {
  const ID = 'bakery.findings', s = await stage(browser, ID, { w: 780, h: 620 }), store = (b) => s.book.call(ID, 'bakery.store', b, { kind: 'owner' }), get = (key) => store({ op: 'get', key });
  const box = (label) => `[...document.querySelectorAll('label.field')].find((l) => l.firstChild.textContent === ${JSON.stringify(label)}).lastChild`, write = async (label, words) => { await s.press(box(label)); await s.type(words); }, choose = (e, v) => s.inside(`(() => { const x = ${e}; x.value = ${JSON.stringify(v)}; x.dispatchEvent(new Event('change')); return true; })()`), metric = (v, m, x) => choose(`document.querySelector('[data-metric="${v} ${m}"]')`, x);
  try {
    assert.deepEqual(s.asks, ['storage']); await s.place(); await s.shows(/may not keep anything/); await s.grant('storage'); await s.place(); await s.shows(/Start with New programme/); await s.shows(/stays on this computer/); await s.pic('findings-empty');

    // A finding before any scope says so.
    await s.button('New finding'); await s.shows(/No scope is written down for this finding\. Choose its programme/); await write('Title', '<img src=x onerror="window.hit=1">'); await s.until(async () => { const b = await get('book'); return b?.findings?.length && (await get(`f.${b.findings[0]}`))?.title.includes('onerror'); }, 'it is kept'); await s.shows(/no scope/);
    await s.button('New programme'); await write('Name', 'Example Shop'); await s.shows(/No scope yet/); await write('In scope', 'shop.example.com\nThe iPhone app'); await write('Not in scope', 'mail.example.com'); await s.button('New finding here'); assert.ok(!/No scope is written/.test(await s.text()));

    // Filled in, scored in both versions. No metric is chosen for the owner.
    await write('Title', 'Order of another customer can be read'); await write('Where', 'shop.example.com/order'); await write('Steps', '1. Sign in as A\n2. Open the order number of B'); await write('Evidence', 'GET /order/17\n200 OK\n```'); await write('Impact', 'Names and addresses of customers'); await write('Fix', 'Check whose order it is'); await s.shows(/No score yet: 11 to choose/); await s.shows(/No score yet: 8 to choose/);
    for (const [m, v] of Object.entries({ AV: 'N', AC: 'L', AT: 'N', PR: 'L', UI: 'N', VC: 'H', VI: 'N', VA: 'N', SC: 'N', SI: 'N' })) await metric('4.0', m, v); await s.shows(/No score yet: 1 to choose/); await metric('4.0', 'SA', 'N'); await s.shows(/7\.1 High/); await s.shows(/CVSS-B/); await metric('4.0', 'E', 'P'); await s.shows(/CVSS-BT/);
    await s.press(`document.querySelector('[aria-label="Vector 3.1"]')`); await s.type('CVSS:3.1/AV:N/AC:L'); await s.key('Enter', 13, { text: '\r' }); await s.shows(/Missing: PR/); await s.inside(`(document.activeElement.select(), true)`); await s.type(`CVSS:3.1/${FIRSTS[13][2]}`); await s.key('Enter', 13, { text: '\r' }); await s.shows(/7\.0 High/); await s.shows(/Temporal score/); await choose(box('State'), 'ready'); await s.nap(700);
    await s.inside(`(document.getElementById('one').scrollTop = 0, true)`); await s.pic('findings-used'); await s.inside(`(document.querySelector('[data-score="4.0"]').scrollIntoView(), true)`); await s.pic('findings-score');
    await s.inside(`(document.getElementById('one').scrollTop = 0, true)`); await s.button('Report'); const t = await s.inside(`document.getElementById('report').value`); for (const like of [/^# Order of another customer can be read\n/, /- State: Ready to report/, /- CVSS 4\.0: \d\.\d \w+ \(CVSS-BT\), `CVSS:4\.0\/AV:N/, /````\nGET \/order\/17\n200 OK\n```\n````/, /## Scope\n\nshop\.example\.com\nThe iPhone app/, /## Out of scope\n\nmail/]) assert.match(t, like); await s.button('Select all'); await s.shows(/Now copy it/); assert.equal(await s.inside(`document.activeElement.selectionEnd`), t.length); await s.pic('findings-report');

    // All of it is there again after a new start, and nothing the owner wrote is html.
    await s.place(); await s.shows(/Order of another customer/); await s.shows(/onerror/); assert.equal(await s.inside(`document.querySelectorAll('img').length + (window.hit ?? 0)`), 0); await s.press(`document.querySelectorAll('#list .finding')[0]`); assert.match(await s.inside(`${box('Steps')}.value`), /Open the order number of B/);
    // Changed in another window: a plain change is taken over, one while typing asks.
    const id = (await get('book')).findings[1], theirs = await get(`f.${id}`); await write('Where', 'X'); await store({ op: 'set', key: `f.${id}`, value: { ...theirs, title: 'Theirs' } }); await s.shows(/changed in another window/); assert.equal((await get(`f.${id}`)).title, 'Theirs', 'not written over'); await s.button('Take the other'); await s.shows(/Theirs/); await s.press(`document.querySelector('#list [data-id="${id}"]')`); await write('Where', 'Y'); await s.until(async () => (await get(`f.${id}`)).where.includes('Y'), 'it keeps again');
    // Keys, and two presses to delete
    await s.press(box('Title')); await s.key('Tab', 9); assert.match(await s.ring(), /select|input/); await s.button('Delete'); await s.shows(/Press again to delete/); assert.equal((await get('book')).findings.length, 2); await s.button('Press again to delete'); await s.until(async () => (await get('book')).findings.length === 1 && await get(`f.${id}`) === null, 'it is gone');
    await s.phone(true); await s.shows(/Example Shop/); await s.fits(); await s.phonePic('findings-phone'); await s.inside(`(document.querySelector('#list .finding').click(), true)`); await s.shows(/No scope is written down/); await s.fits(); await s.phonePic('findings-phone-one'); await s.inside(`(document.getElementById('home').click(), true)`); await s.until(() => s.inside(`!document.body.classList.contains('open')`), 'back to the list'); await store({ op: 'set', key: 'book', value: { programmes: [], findings: [] } }); await s.phone(true); await s.shows(/Start with New programme|New programme/); await s.fits(); await s.phonePic('findings-phone-empty');
    console.log('ok');
  } finally { s.end(); }
};
