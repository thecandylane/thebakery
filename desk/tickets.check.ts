// The tickets, with made-up ones: the shapes of Jira's answers, and the one way the owner's tool is called.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { firstWords, onTicket, prsOf, ticket, ticketOf, tickets, words } from './tickets.ts';

const issue = (key: string, name: string, cat: string) => ({ id: key.split('-')[1], key, self: `https://jira.example/rest/api/3/issue/${key}`, fields: { summary: `About ${key}`, status: { name, statusCategory: { key: cat } } } });
const pr = (id: string, status: string, more: object = {}) => ({ id, status, url: `https://git.example/pull/${id.slice(1)}`, commentCount: 0, reviewers: [], ...more });

test('a ticket stands in one of three groups and opens in Jira', () => {
  assert.deepEqual(['To Do/new', 'In Progress/indeterminate', 'Code Review/indeterminate', 'Blocked/indeterminate'].map((s) => ticketOf(issue('APP-1', ...(s.split('/') as [string, string]))).group), ['todo', 'doing', 'review', 'doing']);
  assert.equal(ticketOf(issue('APP-412', 'To Do', 'new')).url, 'https://jira.example/browse/APP-412');
});

test('its pull requests: the one to look at first, declined ones gone, no odd links', () => {
  const l = prsOf({ detail: [{ pullRequests: [pr('#3', 'MERGED'), pr('#4', 'DRAFT'), pr('#5', 'OPEN', { commentCount: 2 }), pr('#6', 'DECLINED'), pr('#7', 'OPEN', { reviewers: [{ approved: true }] }), pr('#8', 'OPEN', { url: 'javascript:alert(1)' })] }, {}] });
  assert.deepEqual(l.map((p) => `${p.n} ${p.state} ${p.comments}`), ['7 approved 0', '5 open 2', '4 draft 0', '3 merged 0']);
  assert.deepEqual(prsOf(null), []);
});

test('the first message holds the ticket: key, link and description as plain words', () => {
  const p = (...content: any[]) => ({ type: 'paragraph', content }), t = (text: string, marks?: any[]) => ({ type: 'text', text, marks });
  const doc = { type: 'doc', content: [{ type: 'heading', attrs: { level: 2 }, content: [t('Goal')] }, p(t('Show the '), t('cart', [{ type: 'link', attrs: { href: 'https://shop.example' } }])), { type: 'orderedList', content: [{ type: 'listItem', content: [p(t('one'))] }, { type: 'listItem', content: [p(t('two'))] }] }, { type: 'codeBlock', content: [t('ls')] }] };
  assert.equal(words(doc), '## Goal\n\nShow the cart (https://shop.example)\n\n1. one\n2. two\n\n```\nls\n```\n\n');
  const i: any = issue('APP-9', 'To Do', 'new'); i.fields.description = doc;
  assert.ok(firstWords(i).startsWith('APP-9: About APP-9\n\nhttps://jira.example/browse/APP-9\n\n## Goal'));
  i.fields.description = null; assert.equal(firstWords(i), 'APP-9: About APP-9\n\nhttps://jira.example/browse/APP-9');
});

test('an agent is on a ticket when its name has the whole key', () => {
  assert.ok(onTicket('APP-41 Cart', 'APP-41') && onTicket('Look at APP-41: cart', 'APP-41'));
  assert.ok(!onTicket('APP-412 Cart', 'APP-41') && !onTicket('MYAPP-41', 'APP-41'));
});

test('the tool is only ever asked to get, and what it says when it fails stays private', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tickets-')), tool = join(dir, 'tool.py'), log = join(dir, 'log');
  try {
    writeFileSync(tool, readFileSync(join(import.meta.dirname, 'e2e/tickets.py'), 'utf8').replace("LOG = ''", `LOG = ${JSON.stringify(log)}`));
    const l = await tickets(tool);
    assert.deepEqual(l.map((t) => [t.key, t.group, t.prs.length]), [['APP-412', 'doing', 1], ['APP-398', 'doing', 0], ['APP-405', 'review', 2], ['APP-420', 'todo', 0], ['APP-421', 'todo', 0]]);
    assert.match(firstWords(await ticket(tool, 'APP-420')), /Say ready/);
    assert.ok(readFileSync(log, 'utf8').trim().split('\n').every((x) => x.startsWith('get /rest/')), 'only get');
    assert.throws(() => ticket(tool, '../../myself'), /no such ticket/);
    await assert.rejects(ticket(tool, 'APP-999'), (e: Error) => e.message === 'Jira did not answer');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
