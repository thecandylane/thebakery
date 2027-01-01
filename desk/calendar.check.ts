// The calendar file, with made-up events: repeats, moved and dropped ones, hours in other zones, and the address that never shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { between, parse, read } from './calendar.ts';

const file = (...evs: string[][]) => ['BEGIN:VCALENDAR', 'X-WR-TIMEZONE:America/Chicago', ...evs.flatMap((e, i) => ['BEGIN:VEVENT', ...(e.some((l) => l.startsWith('UID')) ? [] : [`UID:e${i}`]), ...e, 'BEGIN:VALARM', 'DESCRIPTION:not the title', 'SUMMARY:nor this', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
const utc = (s: string) => Date.parse(`${s}Z`), on = (ics: string, day: string, days = 1) => between(parse(ics, 'me@shop.example'), utc(`${day}T06:00`), utc(`${day}T06:00`) + days * 864e5);   // a Chicago day in winter
const starts = (ics: string, day: string, days: number) => on(ics, day, days).map((e) => new Date(e.at).toISOString().slice(5, 16));
const rule = (start: string, r: string, ...more: string[]) => file([`DTSTART;TZID=America/Chicago:${start}`, 'DURATION:PT30M', `RRULE:${r}`, 'SUMMARY:x', ...more]);

test('one event: its words, its time, its link', () => {
  const [e] = on(file(['DTSTART:20261221T160000Z', 'DTEND:20261221T170000Z', 'SUMMARY:Design\\, and a very', '  long name', 'DESCRIPTION:See <a href="https://shop.example">x</a>\\nhttps://meet.google.com/abc-defg-hij\\nmore']), '2026-12-21');
  assert.deepEqual([e!.title, e!.at, e!.end, e!.join, e!.allDay], ['Design, and a very long name', utc('2026-12-21T16:00'), utc('2026-12-21T17:00'), 'https://meet.google.com/abc-defg-hij', false]);
  assert.equal(on(file(['DTSTART:20261221T160000Z', 'LOCATION:https://meet.google.com.evil.example/x']), '2026-12-21')[0]!.join, '', 'only the meeting sites');
  assert.equal(on(file(['DTSTART:20261221T160000Z']), '2026-12-22').length, 0);
});

test('repeats: weeks, months, counts and ends', () => {
  assert.deepEqual(starts(rule('20261201T090000', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH'), '2026-12-01', 21), ['12-01T15:00', '12-03T15:00', '12-15T15:00', '12-17T15:00']);
  assert.deepEqual(starts(rule('20261201T090000', 'FREQ=DAILY;COUNT=3'), '2026-12-01', 21), ['12-01T15:00', '12-02T15:00', '12-03T15:00']);
  assert.deepEqual(starts(rule('20261201T090000', 'FREQ=DAILY;UNTIL=20261202T150000Z'), '2026-12-01', 21), ['12-01T15:00', '12-02T15:00']);
  assert.deepEqual(starts(rule('20260127T090000', 'FREQ=MONTHLY;BYDAY=-1TU'), '2026-12-01', 31), ['12-29T15:00']);
  assert.deepEqual(starts(rule('20260102T090000', 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1'), '2026-12-01', 31), ['12-31T15:00']);
  assert.deepEqual(starts(rule('20201221T090000', 'FREQ=YEARLY'), '2026-12-01', 31), ['12-21T15:00']);
  assert.deepEqual(starts(rule('20260131T090000', 'FREQ=MONTHLY'), '2026-11-01', 61), ['12-31T15:00'], 'no 31st, no meeting');
});

test('the hour on the clock stays when the clocks change', () => {
  assert.deepEqual(starts(rule('20260302T090000', 'FREQ=WEEKLY'), '2026-03-02', 14), ['03-02T15:00', '03-09T14:00']);
});

test('one of a series that was moved, dropped or refused', () => {
  const m = ['UID:s', 'SUMMARY:Standup', 'DTSTART;TZID=America/Chicago:20261221T090000', 'DTEND;TZID=America/Chicago:20261221T091500', 'RRULE:FREQ=DAILY', 'EXDATE;TZID=America/Chicago:20261222T090000'];
  const ics = file(m, ['UID:s', 'SUMMARY:Standup late', 'RECURRENCE-ID;TZID=America/Chicago:20261223T090000', 'DTSTART;TZID=America/Chicago:20261223T110000'],
    ['UID:s', 'STATUS:CANCELLED', 'RECURRENCE-ID:20261224T150000Z', 'DTSTART:20261224T150000Z'], ['UID:s', 'RECURRENCE-ID:20261225T150000Z', 'DTSTART:20261225T150000Z', 'ATTENDEE;CN=Me;PARTSTAT=DECLINED:mailto:me@shop.example']);
  assert.deepEqual(starts(ics, '2026-12-21', 6), ['12-21T15:00', '12-23T17:00', '12-26T15:00']);
});

test('whole days stand on their own dates, in this Mac\'s own zone', () => {
  const day = (d: number) => new Date(2026, 11, d).getTime(), l = parse(file(['DTSTART;VALUE=DATE:20261221', 'DTEND;VALUE=DATE:20261223', 'SUMMARY:Away']));
  assert.deepEqual([20, 21, 22, 23].map((d) => between(l, day(d), day(d + 1)).length), [0, 1, 1, 0]);
  assert.ok(between(l, day(21), day(22))[0]!.allDay);
});

test('only a secret address is read, and what goes wrong never holds it', async () => {
  delete process.env.DESK_TEST;   // a test desk takes an address on this Mac too; the owner's does not
  for (const no of ['https://calendar.google.com/calendar/ical/a%40b.example/public/basic.ics', 'https://evil.example/calendar/ical/a/private-1/basic.ics', 'http://127.0.0.1:1/x/basic.ics', 'file:///etc/hosts']) await assert.rejects(read(no), { message: 'Not a secret iCal address' });
  const was = globalThis.fetch, link = 'https://calendar.google.com/calendar/ical/me%40shop.example/private-made-up/basic.ics';
  const answers = async (f: () => Promise<Response>) => { globalThis.fetch = f as typeof fetch; try { return await read(link); } finally { globalThis.fetch = was; } };
  await assert.rejects(answers(async () => { throw new Error(`no route to ${link}`); }), (e: Error) => e.message === 'Google did not answer' && !e.cause);
  await assert.rejects(answers(async () => new Response('', { status: 404 })), { message: 'Google does not know this address' });
  await assert.rejects(answers(async () => new Response('<html>')), { message: 'Google did not answer' });
  assert.equal((await answers(async () => new Response(file(['DTSTART:20261221T160000Z'])))).length, 1);
});
