// A used-up plan is told from every other error; the order, a shared plan, the reset, all out, rights and no circle.
// node --test desk/limits.check.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOUR, firstReset, fitting, modeFor, nextOf, outOf, planOf, rightsOf, whenOf, wakes, zoneIn, ORDER, lostLine } from './limits.ts';

const now = new Date(2026, 11, 22, 21, 16).getTime(), DAY = 24 * HOUR;

test('each program says in its own words that its plan is used up', () => {
  const spent: [string, number][] = [
    ['Rate limited: Weekly usage limit reached. It resets in 3 days.: Buy credits to keep going now, or upgrade your plan for more weekly usage.', now + 3 * DAY],
    ['402 You have run out of credits or need a Grok subscription. Add credits at https://grok.com/?_s=usage or upgrade at https://grok.com/supergrok. (type=personal-team-blocked:spending-limit) (stopReason=error, model=xai-oauth/grok-4.7)', now + HOUR],
    ['You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/settings/usage to purchase more credits or try again at Dec 23rd, 2026 1:37 AM.', new Date(2026, 11, 23, 1, 37).getTime()],
    ["You've hit your usage limit. ... try again at 1:37 AM", new Date(2026, 11, 23, 1, 37).getTime()],
    ['You’ve hit your usage limit for GPT-6. Switch to another model now, or try again at 11:50 PM.', new Date(2026, 11, 22, 23, 50).getTime()],
    ['You hit your spend cap set in your workspace. Increase your spend cap to continue.', now + HOUR],
    ['Quota exceeded. Check your plan and billing details.', now + HOUR],
    ["You've hit your session limit · resets 3pm (America/New_York)", whenOf('resets 3pm', now, 'America/New_York')!],
    ["You've hit your weekly limit · resets Dec 25, 1pm", new Date(2026, 11, 25, 13, 0).getTime()],
    ["You've hit your limit · resets 11:30pm", new Date(2026, 11, 22, 23, 30).getTime()],
    ["You're out of extra usage · resets Jan 2, 9am", new Date(2027, 0, 2, 9, 0).getTime()],
    ['Claude AI usage limit reached|1798000000', 1798000000 * 1000],
    ['You have exhausted your daily quota on this model.', now + HOUR],
    ['You have exhausted your capacity on this model. Your quota will reset after 19h14m47s.', now + 19 * HOUR + 14 * 60000 + 47000],
    ['Individual quota reached. Resets in 4h32m.', now + 4 * HOUR + 32 * 60000],
  ];
  for (const [words, until] of spent) assert.equal(outOf(words, now), until, words);
  assert.equal(whenOf('try again in 2 hours and 5 minutes', now), now + 2 * HOUR + 5 * 60000);
});

test('an overload, a short rate limit, the network, a sign-in and a refusal are not', () => {
  for (const words of [
    'API Error: 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}',
    'API Error: 429 {"type":"error","error":{"type":"rate_limit_error","message":"Number of requests has exceeded your per-minute rate limit"}}',
    'You have exhausted your capacity on this model. Your quota will reset after 40s.',
    'stream disconnected before completion: ECONNRESET', 'Please run /login · API Error: 401 authentication_error', 'permission denied',
    'Policy-restricted capacity is unavailable. Please try again later.', 'You have reached your maximum number of turns', "You've reached your context window limit", '',
  ]) assert.equal(outOf(words, now), null, words);
});

test('a line that went away is told from a refusal and from a used-up plan', () => {
  for (const words of ['Internal error: Connection blocked by proxy: [unavailable] Proxy http://127.0.0.1:1 refused to tunnel to api.example.com:443: 403 Refused: getaddrinfo ENOTFOUND api.example.com',
    "API Error: Couldn't connect through your proxy (ERR_PROXY_TUNNEL) — the proxy refused the tunnel", 'stream disconnected before completion: ECONNRESET', 'TypeError: fetch failed']) assert.equal(lostLine(words), true, words);
  for (const words of ['Connection blocked by proxy: 403 Refused: The owner did not allow api.example.com for this project', "You've hit your session limit · resets 3pm", 'API Error: 529 overloaded_error', 'Please run /login · API Error: 401', '']) assert.equal(lostLine(words), false, words);
});

const efforts = { m: { list: [['high', 'High']], now: 'high' } };
const kind = (runtime: string, modes: string[], models = ['m']) => ({ runtime, model: models[0]!, models, modes, efforts });
const kinds = [
  kind('claude', ['plan', 'default', 'acceptEdits', 'auto', 'bypassPermissions']), kind('codex', ['auto', 'auto-review', 'full-access']),
  kind('omp', ['full', 'write', 'ask'], ['xai-oauth/grok', 'openrouter/x']), kind('antigravity', ['default', 'accept-edits', 'auto', 'plan', 'full-access']), kind('grok', ['default', 'plan', 'ask']),
];
const order = ORDER.map((runtime) => ({ runtime, on: true }));
const fit = (rights: number, more: object = {}) => fitting({ order, kinds, rights, ...more });
const names = (l: { runtime: string }[]) => l.map((t) => t.runtime);

test("the owner's order, with a switch off and a program the fence cannot hold passed over", () => {
  assert.deepEqual(names(fit(4)), ['claude', 'grok', 'omp', 'codex', 'antigravity']);
  assert.equal(nextOf(fit(4), {}, ['claude'], now)?.runtime, 'grok');
  assert.equal(nextOf(fit(4, { order: order.map((s) => ({ ...s, on: s.runtime !== 'claude' })) }), {}, [], now)?.runtime, 'grok');
  assert.equal(nextOf(fit(4, { fence: (r: string) => r !== 'claude' }), {}, [], now)?.runtime, 'grok');
});

test('Oh My Pi with a Grok sign-in is out when Grok is; with another model it is not', () => {
  assert.equal(planOf('omp', 'xai-oauth/grok'), 'grok'); assert.equal(planOf('omp', 'openrouter/x-ai/grok'), 'omp');
  const out = { claude: now + HOUR, grok: now + HOUR };
  assert.equal(nextOf(fit(4), out, [], now)?.runtime, 'codex');
  const other = order.map((s) => (s.runtime === 'omp' ? { ...s, model: 'openrouter/x' } : s));
  assert.equal(nextOf(fit(4, { order: other }), out, [], now)?.runtime, 'omp');
});

test('never more rights than before, and plan stays plan', () => {
  assert.deepEqual(names(fit(1)), ['claude', 'grok', 'omp', 'antigravity'], 'Codex has no mode that asks before it edits');
  assert.deepEqual(fit(1).map((t) => t.mode), ['default', 'default', 'ask', 'default']);
  assert.deepEqual(names(fit(0)), ['claude', 'grok', 'antigravity']);
  assert.deepEqual(fit(0).map((t) => t.mode), ['plan', 'plan', 'plan']);
  assert.deepEqual(fit(rightsOf('claude', 'auto')).map((t) => t.mode), ['auto', 'default', 'write', 'auto-review', 'auto']);
  assert.equal(rightsOf('grok', 'ask'), 0); assert.equal(rightsOf('new', 'yolo'), 1, 'a mode nobody knows counts as one that asks');
  assert.equal(modeFor(4, 'new', ['wild']), null, 'and is never gone into');
  assert.equal(modeFor(0, 'toy', []), null);
});

test('one switch per program for a request, then it waits for the first reset, never in circles', () => {
  const out: Record<string, number> = {}, tried: string[] = [], l = fit(4);
  let at = 'claude';
  for (let i = 1; ; i++) {
    out[l.find((t) => t.runtime === at)!.plan] = now + i * HOUR; tried.push(at);
    const next = nextOf(l, out, tried, now); if (!next) break;
    at = next.runtime;
  }
  assert.deepEqual(tried, ['claude', 'grok', 'codex', 'antigravity'], 'omp shares Grok, so it is never asked');
  assert.equal(firstReset(l.map((t) => t.plan), out, now), now + HOUR);
  assert.equal(nextOf(l, out, [], now + HOUR + 1)?.runtime, 'claude');
});

test('only a chat that stopped as this desk ran, or minutes before, is woken', () => {
  assert.ok(wakes(now + HOUR, now)); assert.ok(wakes(now - 4 * 60000, now));
  assert.ok(!wakes(now - 6 * 60000, now)); assert.ok(!wakes(now - 3 * DAY, now));
});

test('a clock time is read in the machine\'s zone; a zone named in the words wins', () => {
  const said = Date.parse('2026-12-23T00:30:00Z');   // 1:30 AM in Berlin, 6:30 PM the day before in Chicago
  const berlin = whenOf('try again at 8:37 AM', said, 'Europe/Berlin');
  const chicago = whenOf('try again at 1:37 AM', said, 'America/Chicago');
  assert.equal(berlin, Date.parse('2026-12-23T07:37:00Z'));
  assert.equal(chicago, berlin, 'the same plan on two machines is the same moment');
  assert.notEqual(whenOf('try again at 8:37 AM', said, 'America/Chicago'), berlin, 'read in this Mac\'s zone it is hours late');
  assert.equal(zoneIn("You've hit your session limit · resets 3pm (America/New_York)"), 'America/New_York');
  assert.equal(whenOf('resets 3pm (America/New_York)', now, 'America/Chicago'), whenOf('resets 3pm', now, 'America/New_York'));
  assert.equal(whenOf('resets 3pm (America/New_York)', now, 'America/Chicago'), Date.parse('2026-12-23T20:00:00Z'));
});

test('a clock time stays right across a daylight-saving change', () => {
  const before = Date.parse('2026-03-29T00:30:00Z');   // 1:30 AM in Berlin, before the clocks go forward
  assert.equal(whenOf('try again at 3:30 AM', before, 'Europe/Berlin'), Date.parse('2026-03-29T01:30:00Z'));
  const fall = Date.parse('2026-10-25T00:30:00Z');   // 2:30 AM CEST, before the clocks go back
  assert.equal(whenOf('try again at 3:30 AM', fall, 'Europe/Berlin'), Date.parse('2026-10-25T02:30:00Z'));
});
