// The Smart home app as the owner sees it: see example-apps.mjs for how to run it. There is no real Home Assistant: a little server of this check stands for it, made after https://developers.home-assistant.io/docs/api/rest/
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { stage } from './example-apps.mjs';

export default async (browser) => {
  const ID = 'bakery.home', TOKEN = 'made-up-token-MARKED', s = await stage(browser, ID, { w: 420, h: 520, tile: { id: 'tile', w: 240, h: 220 } }), said = []; let mode = 'ok', slow = 0;
  const thing = (entity_id, state, attributes = {}) => ({ entity_id, state, attributes, last_changed: '2026-12-29T10:00:00+00:00', last_updated: '2026-12-29T10:00:00+00:00' });
  const home = [thing('light.kitchen', 'off', { friendly_name: 'Kitchen' }), thing('light.hall', 'unavailable', { friendly_name: 'Hall' }), thing('switch.kettle', 'on', { friendly_name: '<b>Kettle</b>' }), thing('sensor.outside', '-3.9', { friendly_name: 'Outside', unit_of_measurement: '°C', device_class: 'temperature' }), thing('sensor.sunrise', '2026-12-30T07:15:00', { friendly_name: 'Sunrise', device_class: 'timestamp' }), thing('sensor.odd', 'unknown', { friendly_name: 'Rain' }), thing('sun.sun', 'below_horizon'), thing('lock.door', 'locked', { friendly_name: 'Front door' }), ...Array.from({ length: 130 }, (_, i) => thing(`sensor.extra_${i}`, String(i)))];
  const near = createServer(async (q, a) => {
    let body = ''; for await (const c of q) body += c; const end = (code, v) => { a.writeHead(code, { 'Content-Type': 'application/json' }); a.end(JSON.stringify(v)); };
    if (mode === 'other') { a.end('<h1>A printer</h1>'); return; } if (q.headers.authorization !== `Bearer ${TOKEN}`) return end(401, { message: 'Unauthorized' }); if (mode === 'broken') return end(500, {});
    if (q.url === '/api/states' && q.method === 'GET') return end(200, home); const one = /^\/api\/states\/([\w.]+)$/.exec(q.url); if (one) { const t = home.find((x) => x.entity_id === one[1]); return t ? end(200, t) : end(404, { message: 'Entity not found.' }); }
    const call = /^\/api\/services\/(light|switch)\/turn_(on|off)$/.exec(q.url); if (!call || q.method !== 'POST') return end(404, {}); const { entity_id: id } = JSON.parse(body); said.push([q.url, id, q.headers['content-type']]); const t = home.find((x) => x.entity_id === id && id.startsWith(`${call[1]}.`)); if (!t) return end(400, {});
    if (mode !== 'stuck') setTimeout(() => { t.state = call[2]; }, slow); return end(200, slow ? [] : [t]);
  }); await new Promise((r) => near.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${near.address().port}`;
  const type = (address) => s.book.press({ op: 'address', id: ID, right: 'typed:home', address }), key = (k) => { const { slot } = s.book.list().apps.find((x) => x.id === ID).rights.find((r) => r.right === 'secret:token'); assert.ok(s.book.keys.call({ op: 'put', slot, key: k }).ok); };
  const is = (label, page) => s.inside(`document.querySelector('[role=switch][aria-label="${label}"]')?.getAttribute('aria-checked')`, page), flips = (label, want, page) => s.until(async () => await is(label, page) === want, `${label} is not ${want}`), flip = (label, page) => s.press(`document.querySelector('[role=switch][aria-label="${label}"]')`, page), tick = (id) => s.press(`[...document.querySelectorAll('label')].find((l) => l.innerText.includes(${JSON.stringify(id)}))`);
  try {
    // One step after another, and what is wrong at each.
    assert.deepEqual(s.asks, ['storage', 'typed:home', 'secret:token', 'widgets']); await s.place(); await s.shows(/may not connect to your Home Assistant/); await s.grant('typed:home'); await s.button('Look again'); await s.shows(/may not use your token|First step/); await s.grant('secret:token'); await s.button('Look again'); await s.shows(/First step/); await s.pic('home-empty');
    await type(base); await s.button('Look again'); await s.shows(/Next step/); key('a-wrong-token'); await s.button('Look again'); await s.shows(/does not accept this token/); key(TOKEN); mode = 'other'; await s.button('Look again'); await s.shows(/no Home Assistant at this address/); mode = 'broken'; await s.button('Look again'); await s.shows(/answers with an error \(500\)/); mode = 'ok'; await s.button('Look again'); await s.shows(/choose what to show/);

    // The choice, first without the right to keep it.
    await s.button('Choose'); await s.shows(/The first 100 of 136/); assert.ok(!/Front door|sun\.sun/.test(await s.text())); await tick('light.kitchen'); await s.button('Done'); await s.shows(/choice is not kept/); await s.grant('storage'); await s.grant('widgets'); await s.place(); await s.shows(/choose what to show/); await s.shows(/Open Smart home to choose/, 'tile');
    await s.button('Choose'); for (const id of ['light.kitchen', 'light.hall', 'switch.kettle', 'sensor.outside', 'sensor.sunrise', 'sensor.odd']) { await s.inside(`((f) => { f.value = ''; f.focus(); return true; })(document.getElementById('find'))`); await s.type(id); await s.nap(100); await tick(id); } await s.pic('home-choose'); await s.button('Done'); await s.shows(/-3\.9 °C/); await s.shows(/2026-12-30 07:15/); await s.shows(/Not reachable/); await s.shows(/Unknown/); await s.shows(/<b>Kettle<\/b>/); await s.shows(/-3\.9 °C/, 'tile'); assert.equal(await is('Hall'), undefined, 'one that is not reachable has no switch');

    // On and off, by a press and by the keyboard. A slow lamp, and one that does nothing: the switch says what is so.
    assert.equal(await is('Kitchen'), 'false'); await flip('Kitchen'); await flips('Kitchen', 'true'); assert.deepEqual(said.at(-1), ['/api/services/light/turn_on', 'light.kitchen', 'application/json']); await s.key('Tab', 9); assert.match(await s.ring(), /switch/); await s.key(' ', 32, { text: ' ', code: 'Space' }); await flips('<b>Kettle</b>', 'false'); assert.deepEqual(said.at(-1).slice(0, 2), ['/api/services/switch/turn_off', 'switch.kettle']); assert.match(await s.ring(), /switch\.kettle/, 'it keeps the keyboard'); await s.pic('home-used');
    slow = 900; await flip('Kitchen'); await flips('Kitchen', 'false'); slow = 0; mode = 'stuck'; await flip('Kitchen'); await s.nap(3200); assert.equal(await is('Kitchen'), 'false'); mode = 'ok'; await flip('Kitchen', 'tile'); await flips('Kitchen', 'true', 'tile'); await s.pic('home-tile', 'tile');
    // It looks again by itself, and says when there is no answer any more.
    home[0].state = 'off'; await flips('Kitchen', 'false'); mode = 'broken'; await s.shows(/error \(500\)[\s\S]*As of \d\d:\d\d/); const n = said.length; await flip('Kitchen'); await s.nap(300); assert.equal(said.length, n, 'no press goes out then'); await s.pic('home-lost'); mode = 'ok'; await s.button('Look again'); await s.until(async () => !/error/.test(await s.text()), 'it is back');
    home.splice(home.findIndex((t) => t.entity_id === 'sensor.odd'), 1); await s.shows(/sensor\.odd\s+Not there any more/);
    await s.media('reduce'); await s.until(() => s.inside(`getComputedStyle(document.querySelector('.switch i'), '::before').transitionDuration === '0s'`), 'still under Reduce motion'); await s.media('no-preference');

    // Neither the token nor the address is ever in the page.
    assert.ok(!JSON.stringify(s.calls).includes('MARKED') && !JSON.stringify(s.calls).includes('127.0.0.1'));
    await s.phone(true); await s.shows(/-3\.9 °C/); const wide = await s.fits(); assert.ok(wide > 340 && wide <= 390, `${wide}`); await s.phonePic('home-phone'); await s.button('Choose'); await s.fits(); await s.button('Done'); await type(''); await s.phone(true); await s.shows(/First step/); await s.fits(); await s.phonePic('home-phone-empty');
    console.log('ok');
  } finally { s.end(); near.close(); near.closeAllConnections(); }
};
