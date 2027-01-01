// Pictures of the apps that share apps-one.mjs, empty and in use, on a desk and a phone, and one sheet of them for each app: BROWSER_ARGS=--disable-features=IsolateSandboxedIframes node desk/e2e/browser.mjs desk/e2e/apps-one-pics.mjs <folder>. PART=snake: only that one.
// The content is made up and friendly. What an app must withstand is in its check, not here.
import { rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { appDesk, partOne } from './apps-one.mjs';

const out = resolve(process.argv[3] ?? '.'), MIN = 60000, ZONE = 'Europe/Berlin';
export default async (hand) => {
  const { send, nap, js } = hand; await send('Emulation.setTimezoneOverride', { timezoneId: ZONE }); await send('Emulation.setLocaleOverride', { locale: 'en-GB' });
  // use: puts the content in and shows it, on the desk and then on the phone.
  const both = async (id, options, rights, names, use) => {
    const short = id.split('.')[1]; if (process.env.PART && !process.env.PART.split(' ').includes(short)) return; const app = await appDesk(hand, id, options);
    try {
      for (const phone of [false, true]) { if (phone) await app.phone(); app.forget(); for (const r of rights) await app.grant(r); await app.open(); await app.sound(`${short}, empty`); await app.pic('empty'); if (app.T && !phone) await app.pic('tile-empty', app.T); await use(app, phone); }
    } finally { app.end(); await send('Emulation.clearDeviceMetricsOverride'); }
    const all = names.map((n) => `<img src="${pathToFileURL(join(out, `${short}-${n}.png`)).href}"${n.startsWith('phone') ? ' width="390"' : ''}>`), page = join(out, `sheet-${short}.html`);
    writeFileSync(page, `<!doctype html><body style="margin:0;padding:16px;box-sizing:border-box;width:1692px;background:#222;display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">${all.join('')}`);
    await send('Page.navigate', { url: pathToFileURL(page).href }); await nap(1200); await send('Emulation.setDeviceMetricsOverride', { width: 1692, height: await js('document.documentElement.scrollHeight'), deviceScaleFactor: 1, mobile: false }); await nap(300);
    if (!await js(`[...document.images].every((i) => i.naturalWidth)`)) throw new Error(`a picture of ${short} is missing`); await hand.shot(`sheet-${short}`); await send('Emulation.clearDeviceMetricsOverride'); rmSync(page); console.log(`${short}: pictures taken`);
  };

  const today = Temporal.Now.plainDateISO(ZONE), day = (n) => today.add({ days: n }), at = (d, t) => `${d.toString().replaceAll('-', '')}T${t}00`;
  const theirs = (n, title, d, from, to, ...more) => ['BEGIN:VEVENT', `UID:${n}`, `SUMMARY:${title}`, `DTSTART;TZID=${ZONE}:${at(d, from)}`, `DTEND;TZID=${ZONE}:${at(d, to)}`, ...more, 'END:VEVENT'];
  const feed = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Family', ...theirs(1, 'Swimming', day(-21), '1600', '1700', 'RRULE:FREQ=WEEKLY'), ...theirs(2, 'Lunch with Mia', day(1), '1230', '1330'), ...theirs(3, 'Choir', day(-26), '1900', '2030', 'RRULE:FREQ=WEEKLY'), 'BEGIN:VEVENT', 'UID:4', 'SUMMARY:Visit from Grandma', `DTSTART;VALUE=DATE:${at(day(2), '').slice(0, 8)}`, `DTEND;VALUE=DATE:${at(day(4), '').slice(0, 8)}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  const mine = (title, d, time, endTime, repeat = '') => ({ id: title, title, allDay: false, day: d.toString(), time, endDay: d.toString(), endTime, zone: ZONE, repeat, until: '', skip: [] });
  await both('bakery.calendar', { size: [780, 600], net: async () => ({ status: 200, ok: true, headers: {}, body: feed }) }, ['storage', 'widgets'], ['empty', 'month', 'week', 'form', 'tile', 'phone-empty', 'phone-month', 'phone-day'], async (app, phone) => {
    await app.keep('events', [mine('Feed the sourdough', day(-20), '08:00', '08:30', 'FREQ=DAILY'), mine('Dentist', day(1), '10:15', '11:00'), mine('Bread class', day(-12), '15:00', '17:00', 'FREQ=WEEKLY'), mine('Walk with Sam', day(0), '13:00', '14:00'), mine('Market', day(-24), '09:30', '11:30', 'FREQ=WEEKLY')]);
    await app.book.press({ op: 'address', id: 'bakery.calendar', right: 'typed:calendar', address: 'https://calendar.example.com/family.ics' }); await app.grant('typed:calendar'); await app.open(); await app.has(/as of/); await app.pic('month');
    if (phone) { await app.tap('Day'); await app.tap('Forward'); await app.pic('day'); return; }
    await app.pic('tile', app.T); await app.tap('Week'); await app.pic('week'); await app.tap('New event'); await app.fill('#e-title', 'Pick up the flour'); await app.fill('#e-time', '16:30'); await app.pic('form'); await app.grant('typed:calendar', false);
  });

  await both('bakery.focus', { size: [380, 480] }, ['storage', 'widgets'], ['empty', 'work', 'break', 'tile-empty', 'tile', 'phone-empty', 'phone-work'], async (app, phone) => {
    const now = Date.now(), t = { kind: 'work', round: 2, over: null, task: 'Write the recipe', left: 25 * MIN, from: now - 7 * MIN, end: now + 18 * MIN, set: { work: 25, rest: 5, long: 15, rounds: 4, sound: false }, log: [[now - 67 * MIN, now - 42 * MIN, 'Plan the week', true], [now - 37 * MIN, now - 12 * MIN, 'Write the recipe', true]] };
    await app.keep('timer', t); await app.open(); await app.pic('work'); if (phone) return; await app.pic('tile', app.T);
    await app.keep('timer', { ...t, kind: 'rest', round: 3, from: now - MIN, end: now + 4 * MIN, log: [...t.log, [now - 27 * MIN, now - 2 * MIN, 'Write the recipe', true]].slice(1) }); await app.open(); await app.pic('break');
  });

  // Two frames of a fish: it goes up and down, and its bubble rises.
  const N = (hex) => 0x1000000 + parseInt(hex, 16), COLOUR = { '.': N('55ffff'), o: N('aa5500'), y: N('ffff55'), k: N('000000'), w: N('ffffff'), g: N('00aa00'), s: N('aa5500') };
  const fish = ['....ooooo.......', '..ooyyyyyoo..oo.', '.oyyyyyyyyyooyo.', 'oyykyyyyoyyyyyo.', 'oyyyyyyooyyyyyo.', '.oyyyyyyyyyooyo.', '..ooyyyyyoo..oo.', '....ooooo.......'];
  const frame = (top, bubble) => { const g = Array.from({ length: 16 }, () => [...'................']); fish.forEach((r, y) => { g[y + top] = [...r]; }); for (const [x, y] of bubble) g[y][x] = 'w'; for (const [x, h] of [[2, 3], [5, 2], [11, 4], [13, 2]]) for (let y = 0; y < h; y++) g[14 - y][x + y % 2] = 'g'; g[15] = [...'ssssssssssssssss']; return g.flat().flatMap((c) => [1, COLOUR[c]]); };
  await both('bakery.pixels', { size: [620, 660] }, ['storage'], ['empty', 'fish', 'phone-empty', 'phone-fish'], async (app) => { await app.keep('drawing', { size: 16, frames: [frame(3, [[1, 2]]), frame(2, [[1, 1], [2, 0]]), frame(3, [[0, 0]])] }); await app.open(); await app.tap('Yellow'); await app.pic('fish'); });

  const me = { name: 'Loaf & Crumb', address: '1 Oven Street\nBreadford', tax: 'LC 123', pay: 'By transfer to the account LC 00 11' }, mill = { id: 'c1', name: 'Early Mill', address: 'Mill Lane 3\nFlourton', tax: '' }, cafe = { id: 'c2', name: 'Harbour Cafe', address: 'Pier 7\nSaltby', tax: '' };
  const line = (id, words, amount, price, tax) => ({ id, words, amount, price, tax }), inv = (number, to, d, lines, more = {}) => ({ id: `i${number}`, number, day: day(d).toString(), due: day(d + 14).toString(), client: to.id, me, to, currency: 'EUR', lines, note: 'Thank you.', paid: null, void: false, ...more });
  await both('bakery.invoices', { size: [720, 640] }, ['storage'], ['empty', 'list', 'draft', 'page', 'phone-empty', 'phone-list', 'phone-draft', 'phone-page'], async (app) => {
    const bread = [line('1', 'Sourdough loaves', 24000, 420, 700), line('2', 'Delivery', 1000, 1500, 1900)], lesson = [line('1', 'Baking class, 2 hours', 2000, 6500, 1900), line('2', 'Rye flour, 25 kg', 3000, 1890, 700)];
    await app.keep('book', { me, currency: 'EUR', days: 14, last: 4, clients: [mill, cafe], list: [inv(1, cafe, -40, bread, { paid: day(-30).toString() }), inv(2, mill, -20, lesson), inv(3, cafe, -9, bread, { void: true }), inv(4, cafe, -3, bread), { ...inv(5, mill, 0, lesson), number: null, me: undefined, to: undefined }] });
    await app.open(); await app.pic('list'); await app.tap('.item'); await app.pic('draft'); await app.tap('Invoices'); await app.tap('.item:nth-of-type(2)'); await app.has(/Invoice 0004/); await app.pic('page');
  });

  // Minesweeper: a field half open, two flags on it. Then a field that is won.
  const mines = [3, 13, 20, 33, 46, 52, 59, 66, 71, 77], M = partOne('bakery.minesweeper', ['fresh', 'open', 'flag', 'count', 'packed']), field = () => { const g = M.fresh(9, 9, mines.length); for (const i of mines) g.mine[i] = 1; M.count(g); g.state = 'play'; return g; };
  await both('bakery.minesweeper', { size: [420, 520] }, ['storage'], ['empty', 'play', 'won', 'large', 'phone-empty', 'phone-play', 'phone-won'], async (app, phone) => {
    await app.keep('best', { small: 74000, medium: 312000 }); let g = field(); for (const i of [0, 8, 45, 36, 40]) M.open(g, i, Math.random); for (const i of [3, 13, 33]) M.flag(g, i); await app.keep('game', M.packed(g, 'small', 38000)); await app.open(); await app.pic('play');
    g = field(); for (let i = 0; i < 81; i++) if (!g.mine[i]) M.open(g, i, Math.random); await app.keep('game', M.packed(g, 'small', 74000)); await app.open(); await app.pic('won'); if (phone) return;
    app.size([980, 640]); await app.open(); await app.fill('#size', 'large'); await app.tap('#field button:nth-child(230)'); await app.pic('large'); app.size([420, 520]);
  });

  // Solitaire: one deal, played on by its own hints.
  const C = partOne('bakery.solitaire', ['deal', 'drawn', 'move', 'useful']);
  await both('bakery.solitaire', { size: [620, 600] }, ['storage'], ['empty', 'game', 'hint', 'phone-empty', 'phone-game'], async (app, phone) => {
    let seed = 21, s; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; do { s = C.deal(rnd, 1); for (let n = 0; n < 45; n++) { const h = C.useful(s); if (!h) { s = null; break; } s = h.draw ? C.drawn(s) : C.move(s, h.card, h.to); } } while (!s || !s.waste.length || !s.stock.length);
    await app.keep('game', { by: 'pictures', s, past: [] }); await app.open(); await app.pic('game'); if (phone) return; await app.tap('Hint'); await app.pic('hint');
  });

  // Snake: chance is taken out, and the keys lead the eel to a few shrimps.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'if (self !== top) Math.random = () => .5' });
  const E = partOne('bakery.snake', ['SIDE', 'fresh', 'turn', 'step']), KEY = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
  await both('bakery.snake', { size: [460, 580] }, ['storage'], ['empty', 'play', 'over', 'phone-empty', 'phone-play'], async (app, phone) => {
    await app.keep('best', { press: 23, normal: 17 }); await app.keep('pace', 'press'); await app.open(); await app.tap('#sea');
    let g = E.fresh(() => .5); const score = async () => Number(await app.inside(`document.getElementById('score').textContent`));
    for (let i = 0; i < 160 && g.score < 7; i++) { const far = (h) => Math.abs(h % E.SIDE - g.food % E.SIDE) + Math.abs(Math.floor(h / E.SIDE) - Math.floor(g.food / E.SIDE)), next = Object.keys(KEY).map((w) => { const t = w === g.way ? g : E.turn(g, w); return t === g && w !== g.way ? null : [w, E.step(t, () => .5)]; }).filter((x) => x && !['wall', 'bite'].includes(x[1].state)).sort((a, b) => far(a[1].eel[0]) - far(b[1].eel[0]))[0]; if (!next) break; await app.key(KEY[next[0]]); g = E.step(next[0] === g.way ? g : E.turn(g, next[0]), () => .5); }
    if (await score() !== g.score || !g.score) throw new Error('the eel is not where it should be'); await app.pic('play'); if (phone) return; for (let i = 0; i < 18 && !/New game/.test(await app.words()); i++) await app.key(KEY[g.way]); await app.pic('over');
  });

  await both('bakery.calculator', { size: [380, 660] }, ['storage'], ['empty', 'plain', 'programmer', 'phone-empty', 'phone-plain', 'phone-programmer'], async (app) => {
    const line = (line, text, exact = true) => ({ side: 'plain', line, text, exact }), code = (line, text) => ({ side: 'code', line, text, base: 16 });
    await app.keep('past', [line('0.1 + 0.2', '0.3'), line('24 * 4.20 + 15', '115.8'), line('115.8 + 7%', '123.906'), line('1000 / 7', '142.85714285714285714', false), line('12 * (3 + 4)', '84'), code('FF and 0F', 'F'), code('1 << 20', '100000000'), code('CAFE xor FF', 'CA01')]); await app.open(); await app.tap('#line'); await send('Input.insertText', { text: '450 / 12 * 1.5' }); await nap(200); await app.pic('plain');
    await app.tap('Programmer'); await app.tap('#line'); await send('Input.insertText', { text: 'BA4E << 8 | FF' }); await nap(200); await app.pic('programmer');
  });

  await both('bakery.clock', { size: [420, 560] }, ['storage', 'widgets'], ['empty', 'cities', 'watch', 'count', 'unix', 'tile-empty', 'tile', 'phone-empty', 'phone-cities', 'phone-watch', 'phone-count', 'phone-unix'], async (app, phone) => {
    const now = Date.now(); await app.keep('zones', [{ name: 'New York', zone: 'America/New_York' }, { name: 'Lisbon', zone: 'Europe/Lisbon' }, { name: 'Tokyo', zone: 'Asia/Tokyo' }]); await app.keep('watch', { from: null, ran: 754300, laps: [251200, 498900] }); await app.keep('count', { full: 45 * MIN, left: 45 * MIN, end: now + 32 * MIN, over: null, ring: true }); await app.open();
    await app.tap('Clock'); await app.pic('cities'); if (!phone) await app.pic('tile', app.T); await app.tap('Stopwatch'); await app.pic('watch'); await app.tap('Countdown'); await nap(300); await app.pic('count'); await app.tap('Unix time'); await app.fill('#u-in', '1800000000'); await app.pic('unix');
  });
};
