// Steps for browser.mjs: the Jobs window on a real desk of its own (47946) with made-up jobs. A card dragged and one moved by the keyboard, a field that saves itself, two hands on one field, Undo, a proposal, a new job, a search,
// and the window at its own size, at 420 wide and at a phone's width. node desk/e2e/browser.mjs desk/e2e/jobs.mjs <folder> [port]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 47946, B = `http://127.0.0.1:${PORT}`, DIR = mkdtempSync(join(tmpdir(), 'jobs-trial-')), RADAR = join(DIR, 'radar');
for (const [id, title, company, score] of [['aa11', 'Platform Engineer', 'Marrow Peak', 81], ['bb22', 'Data Engineer', 'Quillfeather', 74]]) { mkdirSync(join(RADAR, id), { recursive: true }); writeFileSync(join(RADAR, id, 'job.json'), JSON.stringify({ id, title, company, url: `https://jobs.example.com/${id}`, score, location: 'Remote' })); }
const day = (n) => { const d = new Date(Date.now() + n * 864e5), p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const ROLES = ['Backend Engineer', 'Software Engineer, New Grad', 'Frontend Engineer', 'Systems Engineer', 'Product Engineer', 'Site Reliability Engineer'], FIRMS = ['Tidewater Robotics', 'Fernhill Labs', 'Copper Lantern', 'Northwind Kites', 'Bluebottle Maps', 'Harbor & Pine', 'Oakmoss', 'Sundial Health', 'Paper Boat', 'Little Comet'], PLACES = ['Remote', 'Austin, TX', 'New York, NY', 'Hybrid, Denver'];
const HOW = ['found', 'found', 'found', 'preparing', 'preparing', 'ready', 'applied', 'applied', 'applied', 'interview', 'offer', 'closed'];
const LIST = Array.from({ length: 34 }, (_, i) => { const state = HOW[i % HOW.length]; return {
  title: ROLES[i % ROLES.length], company: FIRMS[(i * 7) % FIRMS.length], place: PLACES[i % 4], pay: i % 3 ? `$${110 + i}k to $${140 + i}k` : '', url: `https://careers.example.com/${1000 + i}`, via: ['A friend', 'Job board', 'Newsletter'][i % 3], state, ...(state === 'closed' ? { reason: 'Rejected' } : {}),
  ...(i % 4 === 1 || state === 'ready' ? { deadline: { date: day(i % 9 - 1), time: i % 2 ? '17:00' : '', zone: i % 2 ? 'America/New_York' : '' } } : {}), ...(['interview', 'applied', 'offer'].includes(state) && i % 2 ? { next: state === 'interview' ? 'Call with the team' : 'Ask how it stands', nextDay: { date: day(i % 11), time: '00:00', zone: '' } } : {}),
}; });
LIST[9] = { ...LIST[9], title: 'Software Engineer, Early Career', company: 'Lanternfish', why: 'Small team. The work is close to the queue I built at school.\nThey hire people straight from university.', watch: 'On call every fourth week.', contacts: 'Robin Vale, recruiter\nrobin@example.com', notes: 'First call was on Tuesday. They asked about testing.\nRead their post about storage before the next one.', next: 'Call with the team', nextDay: { date: day(2), time: '14:00', zone: '' }, deadline: { date: day(5), time: '17:00', zone: 'America/New_York' } };

// a small true PDF of so many pages
const pdf = (n) => { const c = (i) => `BT /F1 30 Tf 60 740 Td (Robin Vale, page ${i + 1}) Tj ET`, l = Array.from({ length: n }, (_, i) => i); return `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count ${n}/Kids[${l.map((i) => `${10 + i} 0 R`).join(' ')}]>>endobj\n3 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n${l.map((i) => `${10 + i} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${50 + i} 0 R>>endobj\n${50 + i} 0 obj<</Length ${c(i).length}>>stream\n${c(i)}\nendstream endobj\n`).join('')}trailer<</Root 1 0 R>>\n%%EOF`; };
writeFileSync(join(DIR, 'Backend resume.pdf'), pdf(2)); writeFileSync(join(DIR, 'Letter.pdf'), pdf(1)); writeFileSync(join(DIR, 'Not one.pdf'), '<script>1</script>');

const post = async (body) => (await fetch(`${B}/live/job`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: B }, body: JSON.stringify(body) })).json();
const book = async () => (await fetch(`${B}/live/jobs`)).json(), get = async (id) => (await fetch(`${B}/live/jobs?id=${id}`)).json();

const inPage = () => {
  const real = globalThis.fetch, say = async (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } });
  globalThis.fetch = (u, o) => { u = String(u);
    if (u.startsWith('/live/state')) return say({ pid: 1, baker: '', tickets: true, load: 30, machines: [{ id: 'laptop', title: 'Laptop', kind: 'laptop', online: true }], projects: [{ id: 'shop', title: 'shop', path: '/work/shop', color: 'yellow', machine: 'laptop' }], agents: [] });
    if (u.startsWith('/live/tickets')) return say({ project: 'shop', list: [{ key: 'APP-1', title: 'Fix the cart', url: 'https://tickets.example.com/1', group: 'doing', prs: [] }] });
    if (u.startsWith('/live/') && !/^\/live\/(jobs?|mac)\b/.test(u)) return say({ ok: true, data: [] });
    return real(u, o); };
};

export default async ({ go, js, shot, click, drop, key, nap, send, seen }) => {
  const desk = spawn(process.execPath, [join(import.meta.dirname, '../server.ts')], { cwd: DIR, stdio: ['ignore', 'ignore', 'inherit'], env: { PASEO_AGENT_ID: process.env.PASEO_AGENT_ID, PATH: process.env.PATH, HOME: DIR, TMPDIR: process.env.TMPDIR ?? tmpdir(), NODE_NO_WARNINGS: '1', DESK_TEST: '1', DESK_FILES: join(DIR, 'data'), DESK_JOBS: RADAR, PASEO_HOME: join(DIR, 'engine'), PASEO_BIN: '/usr/bin/false', PASEO_WS: '2', PORT: String(PORT) } });
  const until = async (what, code) => { for (let i = 0; i < 50; i++) { if (typeof code === 'string' ? await js(code) : await code()) return; await nap(150); } throw new Error(`not in time: ${what}: ${await js('document.body.innerText.slice(0, 500)')}`); };
  const size = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  const view = (v) => click(`.jb-bar [data-k="v-${v}"]`), card = (id) => `.jb-c > [data-k="j-${id}"]`, said = () => js('document.querySelector(".jb-say").innerText'), wide = () => js('document.documentElement.scrollWidth <= innerWidth');
  const enter = async () => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) }); };   // a button is pressed only by an Enter that brings its text
  const type = async (sel, text) => { await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.focus(); e.select(); })()`); await send('Input.insertText', { text }); };
  try {
    for (let i = 0; ; i++) { if (await fetch(`${B}/live/jobs`).then((r) => r.ok, () => false)) break; if (i > 100) throw new Error('the desk did not start'); await nap(200); }
    const made = await post({ op: 'add', list: LIST }); assert.ok(made.ok, made.error); assert.equal(made.data.filter((x) => x.id).length, LIST.length); const id = made.data[9].id;
    await size(1100, 700); await go(`${B}/windows/jobs.html`); await until('the jobs', '!!document.querySelector(".jb-r")');
    assert.equal(await js('document.querySelector(".jb-g").innerText.startsWith("Overdue")'), true, 'overdue stands first'); await shot('jobs-due');

    // ---- the board: every job of the book and of the queue, in the column of its state
    await view('board'); await until('the board', 'document.querySelectorAll(".jb-col").length === 7');
    assert.equal(await js('document.querySelectorAll(".jb-c").length'), LIST.length + 2); assert.ok(await wide(), 'the page itself does not scroll sideways'); await shot('jobs-board');

    // ---- a card dragged from Found to Preparing, with the pointer
    const from = (await book()).jobs.find((j) => j.state === 'found').id, spot = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + 30, r.y + 12]; })()`);
    const p = await spot(card(from)), to = await spot('.jb-col:nth-child(2) .l'), at = (type, [x, y], buttons) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
    await send('Input.setInterceptDrags', { enabled: true }); await at('mousePressed', p, 1); await at('mouseMoved', [p[0] + 6, p[1] + 6], 1); await at('mouseMoved', [p[0] + 30, p[1] + 20], 1);
    await until('the drag', async () => seen.has('Input.dragIntercepted')); const { data } = seen.get('Input.dragIntercepted');
    for (const type of ['dragEnter', 'dragOver', 'drop']) await send('Input.dispatchDragEvent', { type, x: to[0], y: to[1], data }); await at('mouseReleased', to, 0); await send('Input.setInterceptDrags', { enabled: false });
    await until('the move', async () => (await get(from)).state === 'preparing'); await until('its card', `!!document.querySelector('.jb-col:nth-child(2) [data-k="j-${from}"]')`);
    await js('[...document.querySelectorAll(".jb-say button")].find((b) => b.innerText === "Undo").click()'); await until('the way back', async () => (await get(from)).state === 'found'); console.log('drag and undo: ok');

    // ---- the same with keys alone: M, down to Ready, Enter; then the arrows
    await until('the card back', `!!document.querySelector('.jb-col:nth-child(1) [data-k="j-${from}"]')`); await js(`document.querySelector('${card(from)}').focus()`); await key('m', 77); await until('the menu', '!!document.querySelector("[role^=menuitem]")'); await shot('jobs-menu');
    for (let i = 0; i < 9 && !/^Ready/.test(await js('document.activeElement.innerText')); i++) await key('ArrowDown', 40);
    assert.match(await js('document.activeElement.innerText'), /^Ready/); await enter(); await until('the move by keys', async () => (await get(from)).state === 'ready');
    await until('the focus back on the card', `document.activeElement.dataset.k === 'j-${from}'`); await key('ArrowRight', 39); assert.equal(await js('[...document.querySelectorAll(".jb-col")].indexOf(document.activeElement.closest(".jb-col"))'), 3); console.log('keys: ok');

    // ---- one job, large beside the board; a field saves itself
    await click(card(id)); await until('the job', `document.querySelector('[data-f=title] input')?.value === 'Software Engineer, Early Career'`); assert.ok(await wide());
    await js('document.querySelector("[data-k=rest]").open = true'); await type('[data-f=pay] input', '$150k and shares'); await until('the pay', async () => (await get(id)).pay === '$150k and shares'); await nap(2500); await js('document.activeElement.blur()'); await shot('jobs-one');
    // half a time says nothing; a whole one is written with two digits
    await type('[data-f=nextDay] .h', '9:5'); await js('document.activeElement.blur()'); await until('the time', async () => (await get(id)).nextDay.time === '09:05'); await until('two digits', 'document.querySelector("[data-f=nextDay] .h").value === "09:05"');

    // ---- another hand on the same field: nothing is lost, the owner picks. On another field: both stay.
    await type('[data-f=notes] textarea', 'Mine'); assert.ok((await post({ op: 'set', id, set: { notes: 'Theirs' } })).ok); assert.ok((await post({ op: 'set', id, set: { place: 'Lisbon' } })).ok);
    await until('both texts', '!!document.querySelector("[data-f=notes] .jb-cf:not([hidden])")'); assert.equal((await get(id)).notes, 'Theirs'); assert.equal(await js('document.querySelector("[data-f=notes] textarea").value'), 'Mine'); await shot('jobs-both');
    await js('document.querySelector("[data-f=notes] .jb-cf button").click()'); await until('mine', async () => (await get(id)).notes === 'Mine'); await until('the other field', 'document.querySelector("[data-f=place] input").value === "Lisbon"'); console.log('two hands: ok');
    // a link that is not https is not taken
    await type('[data-f=url] input', 'javascript:alert(1)'); await js('document.activeElement.blur()'); await until('the refusal', 'document.querySelector("[data-f=url] .s").innerText.includes("https")'); assert.match((await get(id)).url, /^https:/);

    // ---- the list: search and sort
    await click('.jb-hd .k-btn:last-child'); await view('list'); await until('the list', '!!document.querySelector(".jb-tb")'); await shot('jobs-list'); await click('.jb-tb [data-k=s-company]'); const names = await js('[...document.querySelectorAll(".jb-tb .c-company")].slice(1).map((x) => x.innerText)'); assert.deepEqual(names, [...names].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0)));
    await type('.k-find', 'lanternfish'); await until('one found', 'document.querySelectorAll(".jb-tb tbody tr").length === 1'); await type('.k-find', ' '); await js('(() => { const f = document.querySelector(".k-find"); f.value = ""; f.dispatchEvent(new Event("input")); })()');

    // the list by keys alone: / to the search, down to the rows, Enter opens, Escape closes and the focus is back on the row; up from the first row is the search again
    await js('document.activeElement.blur()'); await key('/', 191); assert.equal(await js('document.activeElement.className'), 'k-find'); await key('ArrowDown', 40); await key('ArrowDown', 40); const row = await js('document.activeElement.dataset.k');
    assert.equal(await js('[...document.querySelectorAll(".jb-tb .open")].indexOf(document.activeElement)'), 1); await enter(); await until('the job by Enter', 'document.querySelector("[data-f=title] input")?.value'); await key('Escape', 27); await until('it shut', 'document.querySelector(".jb-one").hidden');
    assert.equal(await js('document.activeElement.dataset.k'), row); await key('ArrowUp', 38); await key('ArrowUp', 38); assert.equal(await js('document.activeElement.className'), 'k-find'); console.log('list by keys: ok');

    // ---- a new job; the same link again opens the one that is there
    for (const again of [false, true]) {
      await js('[...document.querySelectorAll(".jb-bar .k-btn")].find((b) => b.innerText === "Add").click()'); await type('.jb-one input[aria-label=Link]', `https://new.example.com/7${again ? '?utm_source=x' : ''}`); await type('.jb-one input[aria-label=Role]', again ? 'Other' : 'Tools Engineer'); await js('document.querySelector(".jb-one form").requestSubmit()');
      await until('the new job', 'document.querySelector("[data-f=title] input")?.value === "Tools Engineer"');
    }
    assert.equal((await book()).jobs.filter((j) => j.url.includes('new.example.com')).length, 1); console.log('add and duplicate: ok');

    // ---- resumes: one dropped on the list, a letter dropped on a job; what is not a PDF is refused; the PDF opens; its name is edited in place
    const pick = (label) => js(`[...document.querySelectorAll('.k-menu .k-mi')].find((b) => b.innerText.trim() === ${JSON.stringify(label)}).click()`), side = (label) => js(`[...document.querySelectorAll('.jb-one .k-btn')].find((b) => b.innerText === ${JSON.stringify(label)}).click()`);
    await side('Close'); await view('papers'); await drop('.jb-main', [join(DIR, 'Backend resume.pdf')]); await pick('Resume'); await until('the resume', 'document.querySelector("[data-f=name] input")?.value === "Backend resume"');
    await type('[data-f=for] input', 'Server work at small firms'); await until('what it is for', async () => (await book()).papers[0]?.for === 'Server work at small firms');
    const res = (await book()).papers[0]; assert.equal(res.size, statSync(join(DIR, 'Backend resume.pdf')).size); assert.equal((await fetch(`${B}/live/media?paper=${res.id}`)).headers.get('content-type'), 'application/pdf');
    await side('Open PDF'); await until('two pages', 'document.querySelectorAll(".mv-pg").length === 2 && !!document.querySelector(".mv-pg img")'); await nap(500); await shot('jobs-pdf'); await js('document.querySelector("[data-k=media-close]").click()');
    await drop('.jb-main', [join(DIR, 'Not one.pdf')]); await pick('Other'); await until('the refusal of a false PDF', 'document.querySelector(".jb-say").innerText.includes("Not a PDF")'); assert.equal((await book()).papers.length, 1);
    await view('board'); await js(`document.querySelector(${JSON.stringify(card(id))}).click()`); await until('the job again', `document.querySelector('[data-f=title] input')?.value === 'Software Engineer, Early Career'`);
    await drop('.jb-one', [join(DIR, 'Letter.pdf')]); await pick('Letter'); await until('the letter on the job', async () => (await get(id)).papers.length === 1);
    await js('document.querySelector("[data-k=paper-add]").click()'); await pick('Backend resume'); await until('the resume on the job', async () => (await get(id)).papers.length === 2); await until('both on the page', 'document.querySelectorAll(".jb-pp").length === 2');
    await js('document.querySelector(".jb-pp").scrollIntoView({ block: "center" })'); await shot('jobs-papers-of-one'); await js('document.querySelector(".jb-pp .lk").click()'); await until('who uses it', 'document.querySelector(".jb-us")?.innerText.includes("Lanternfish")'); await view('papers'); await shot('jobs-papers');
    // removed with one press, and Undo brings the PDF and its jobs back
    await js(`document.querySelector('[data-k="p-${res.id}"]').click()`); await until('the resume again', 'document.querySelector("[data-f=name] input")?.value === "Backend resume"'); const undo = () => js('[...document.querySelectorAll(".jb-say button")].find((b) => b.innerText === "Undo").click()'); await side('Remove'); await until('it to be gone', async () => !(await book()).papers.some((p) => p.id === res.id)); assert.equal((await fetch(`${B}/live/media?paper=${res.id}`)).ok, false);
    await until('Undo', '[...document.querySelectorAll(".jb-say button")].some((b) => b.innerText === "Undo")'); await undo(); await until('it back on its job', async () => (await get(id)).papers.includes(res.id)); assert.equal((await (await fetch(`${B}/live/media?paper=${res.id}`)).arrayBuffer()).byteLength, res.size);
    await until('its row', `!!document.querySelector('[data-k="p-${res.id}"]')`); await js(`document.querySelector('[data-k="p-${res.id}"]').click()`); await until('who uses it again', 'document.querySelector(".jb-us")?.innerText.includes("Lanternfish")');
    await js('document.querySelector(".jb-us .lk").click()'); await until('the job from its paper', '!!document.querySelector("[data-f=title]")'); console.log('papers: ok');

    // ---- closed, with why; a proposal of a chat waits for a yes
    await js('document.querySelector(".jb-one [data-k=state]").click()'); await js('[...document.querySelectorAll(".k-menu .k-mi")].find((b) => b.dataset.value === "closed")?.click()'); await until('the reasons', '[...document.querySelectorAll(".k-menu .k-mi")].some((b) => b.dataset.value === "Withdrawn")'); await js('document.querySelector(".k-menu [data-value=Withdrawn]").click()');
    await until('closed', async () => { const j = await get(id); return j.state === 'closed' && j.reason === 'Withdrawn'; }); await js('[...document.querySelectorAll(".jb-say button")].find((b) => b.innerText === "Undo").click()'); await until('open again', async () => (await get(id)).state === 'interview'); await side('Close'); console.log('closed and back: ok');

    // ---- what a chat proposes: Yes and No on a row, Yes on the open job, Yes to all
    const wants = (await post({ op: 'add', baker: true, list: [['Yes', 'applied'], ['No', 'offer'], ['Open', 'closed'], ['One', 'applied'], ['Two', 'applied']].map(([n, state]) => ({ title: `Proposed ${n}`, company: 'Little Comet', state, reason: state === 'closed' ? 'Expired' : '' })) })).data.map((x) => x.id), at_ = async (i) => { const j = await get(wants[i]); return `${j.state} ${j.reason} ${j.ask ? 'asked' : ''}`.trim(); };
    assert.equal(await at_(0), 'found  asked'); await view('due'); await js('dispatchEvent(new MessageEvent("message", { origin: location.origin, data: { t: "reread" } }))'); await until('the proposals', 'document.querySelector(".jb-g").innerText.startsWith("Proposed 5")'); await shot('jobs-proposed');
    const say = (label) => js(`document.querySelector('.jb-r button[aria-label^="${label}"]').click()`);
    await say('Yes, Proposed Yes'); await until('a yes', async () => (await at_(0)) === 'applied'); await until('four left', 'document.querySelector(".jb-g").innerText.startsWith("Proposed 4")'); await say('No, Proposed No'); await until('a no', async () => (await at_(1)) === 'found');
    await js(`document.querySelector('[data-k="j-${wants[2]}"]').click()`); await until('it on the open job', 'document.querySelector(".jb-ask")?.innerText.includes("Baker: Closed, Expired?")'); await js('[...document.querySelectorAll(".jb-ask button")].find((b) => b.innerText === "Yes").click()'); await until('a yes on the job', async () => (await at_(2)) === 'closed Expired'); await until('the question to go', '!document.querySelector(".jb-ask")'); await side('Close');
    await until('two left', 'document.querySelector(".jb-g").innerText.startsWith("Proposed 2")'); await js('document.querySelector("[data-k=yes-all]").click()'); await until('all', async () => (await at_(3)) === 'applied' && (await at_(4)) === 'applied'); await until('none left', '!document.querySelector(".jb-g").innerText.startsWith("Proposed")'); console.log('yes and no: ok');

    // ---- whose chats may use it. The list of projects is an engine's, and none runs here: it is played, the switch is the real one.
    await js(`(() => { const real = globalThis.fetch; globalThis.fetch = (u, o) => (String(u) === '/live/jobs?projects' ? Promise.resolve(new Response(JSON.stringify([{ path: '/work/bakery', name: 'bakery', on: false }, { path: '/work/shop', name: 'shop', on: false }]))) : real(u, o)); })()`);
    await js('document.querySelector("[data-k=more]").click()'); await js('document.querySelector(".k-menu [data-value=chats]").click()'); await until('the projects', 'document.querySelectorAll(".k-menu .k-mi").length === 2'); await pick('shop'); await until('it on', async () => (await book()).on.join() === '/work/shop'); await until('its mark', 'document.querySelector(".k-menu [data-value=\\"/work/shop\\"]").getAttribute("aria-checked") === "true"'); await shot('jobs-chats');
    await pick('shop'); await until('it off', async () => !(await book()).on.length); await js('document.querySelector("[data-k=more]").click()'); console.log('chats: ok');

    // ---- 420 wide, and a phone's width
    await js(`document.querySelector(${JSON.stringify(card(id))})?.click()`); await size(420, 640); await nap(500); assert.ok(await wide(), '420: no sideways scroll'); await shot('jobs-420-one'); await view('board'); assert.ok(await wide()); await shot('jobs-420-board'); await view('due'); assert.ok(await wide()); await shot('jobs-420-due');
    await size(390, 844, true); await nap(400); await shot('jobs-390-due'); await js(`document.querySelector('.jb-r > .open').click()`); await until('one on the phone', '!!document.querySelector("[data-f=title] input")?.value'); assert.ok(await wide()); await shot('jobs-390-one');
    // ---- in the desk itself, in both looks: the desk is played, the jobs are the real ones
    await size(1500, 860); await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` }); await go(`${B}/`);
    for (const win of ['glass', 'paper']) {
      const shut = Object.fromEntries(['space', 'needs', 'today', 'machines', 'mods', 'map', 'terminal', 'baker', 'sonar', 'bomb'].map((k) => [k, { x: 9, y: 9, w: 300, h: 200, state: 'closed' }]));
      await js(`localStorage.setItem('bakery.settings.v1', ${JSON.stringify(JSON.stringify({ side: { w: 264 }, win }))}); localStorage.setItem('bakery.layout.v1', ${JSON.stringify(JSON.stringify({ wins: { ...shut, jobs: { x: 320, y: 50, w: 1100, h: 720, state: 'open' } }, order: ['jobs'] }))})`);
      await go(`${B}/`); const D = `document.querySelector('.win[data-id="jobs"] iframe')?.contentDocument`; await until('what is due in the desk', `!!${D}?.querySelector('.jb-r')`); await nap(600); await shot(`desk-due-${win}`);
      await js(`${D}.querySelector('[data-k="v-list"]').click()`); await until('the list in the desk', `!!${D}.querySelector('.jb-tb')`);
      await js(`${D}.querySelector('[data-k="j-${id}"]').click()`); await until('the job in the desk', `!!${D}.querySelector('[data-f=title] input')?.value`); await nap(600); await shot(`desk-one-${win}`);
    }
    // ---- Today: what is due, and a press opens that job in a Jobs window that was shut
    await js(`(() => { const l = JSON.parse(localStorage.getItem('bakery.layout.v1')); l.wins.today = { x: 320, y: 50, w: 470, h: 520, state: 'open' }; l.wins.jobs.state = 'closed'; l.order = ['today']; localStorage.setItem('bakery.layout.v1', JSON.stringify(l)); })()`); await go(`${B}/`);
    const T = `document.querySelector('.win[data-id="today"] iframe')?.contentDocument`; await until('what is due', `!!${T}?.querySelector('.jd')`); await shot('desk-today');
    const due = await js(`${T}.querySelectorAll('.jd')[1].dataset.job`); await js(`${T}.querySelectorAll('.jd')[1].click()`); const want = (await get(due)).title, J = `document.querySelector('.win[data-id="jobs"] iframe')?.contentDocument`;
    await until('the job from Today', `${J}?.querySelector('[data-f=title] input')?.value === ${JSON.stringify(want)}`); console.log('today: ok');
    console.log('jobs: ok');
  } catch (e) { await shot('jobs-broken').catch(() => {}); throw e; } finally { desk.kill(); await nap(300); rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
};
