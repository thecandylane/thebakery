// The owner's tickets, read through a Jira tool of their own that holds its own sign-in: `python3 -I <tool> get <rest path>` prints one GET as JSON. Nothing else of the tool is ever called,
// so nothing here can move, comment on or merge anything. Where the tool is, and which project of the desk its tickets belong to, stands in DATA/desk.json: "tickets": {"tool", "project"}.
import { execFile } from 'node:child_process';

export interface Pr { n: string; state: 'open' | 'draft' | 'approved' | 'merged'; url: string; comments: number }
export interface Ticket { key: string; title: string; url: string; group: 'doing' | 'review' | 'todo'; prs: Pr[] }
export const KEY = /^[A-Z][A-Z0-9_]*-\d+$/;
export const onTicket = (title: string, key: string): boolean => title.split(/[^A-Za-z0-9_-]+/).includes(key);   // an agent is on a ticket when its name has the key; today.ts says the same
const web = (u: unknown): string => (/^https:\/\//i.test(String(u)) ? String(u) : ''), RANK = { approved: 0, open: 1, draft: 2, merged: 3 };

// Pure. The pull requests of one ticket, the one to look at first in front. One that was closed unmerged is history.
export const prsOf = (detail: any): Pr[] => (detail?.detail ?? []).flatMap((d: any) => d.pullRequests ?? []).filter((p: any) => /^(OPEN|DRAFT|MERGED)$/.test(p.status) && web(p.url)).map((p: any): Pr => ({
  n: String(p.id ?? '').replace(/\D/g, '') || web(p.url).split('/').pop()!, url: web(p.url), comments: Number(p.commentCount) || 0,
  state: p.status === 'OPEN' ? (p.reviewers?.some((r: any) => r.approved === true) ? 'approved' : 'open') : p.status === 'DRAFT' ? 'draft' : 'merged',
})).sort((a: Pr, b: Pr) => RANK[a.state] - RANK[b.state]);
export const ticketOf = (i: any, prs: Pr[] = []): Ticket => {
  const s = i.fields?.status ?? {};
  return { key: String(i.key), title: String(i.fields?.summary ?? ''), url: web(i.self) ? `${new URL(i.self).origin}/browse/${i.key}` : '', group: s.statusCategory?.key === 'new' ? 'todo' : /review/i.test(String(s.name)) ? 'review' : 'doing', prs };
};
// Pure. Jira's document format as plain words.
export function words(n: any): string {
  if (typeof n === 'string') return n;
  if (!n || typeof n !== 'object') return '';
  const kids = (Array.isArray(n.content) ? n.content : []).map(words) as string[], all = kids.join('');
  switch (n.type) {
    case 'text': { const to = n.marks?.find((m: any) => m.type === 'link')?.attrs?.href; return String(n.text ?? '') + (to && to !== n.text ? ` (${to})` : ''); }
    case 'hardBreak': return '\n';
    case 'mention': case 'emoji': case 'status': return String(n.attrs?.text ?? n.attrs?.shortName ?? '');
    case 'inlineCard': case 'blockCard': case 'embedCard': return String(n.attrs?.url ?? '');
    case 'media': return '[picture]';
    case 'heading': return `${'#'.repeat(n.attrs?.level ?? 2)} ${all}\n\n`;
    case 'codeBlock': return `\`\`\`${n.attrs?.language ?? ''}\n${all}\n\`\`\`\n\n`;
    case 'rule': return '---\n\n';
    case 'paragraph': case 'mediaSingle': case 'mediaGroup': case 'tableRow': return `${all}\n\n`;
    case 'bulletList': case 'orderedList': case 'taskList': return kids.map((k, i) => `${n.type === 'orderedList' ? `${i + 1}.` : '-'} ${k.trim().replace(/\n+/g, '\n  ')}\n`).join('') + '\n';
    case 'tableCell': case 'tableHeader': return `${all.trim()} | `;
    default: return all;
  }
}
// The first message of the agent that takes a ticket: the ticket itself.
export const firstWords = (i: any): string => { const t = ticketOf(i); return [`${t.key}: ${t.title}`, t.url, words(i.fields?.description).replace(/\n{3,}/g, '\n\n').trim()].filter(Boolean).join('\n\n').slice(0, 90000); };

const get = (tool: string, path: string): Promise<any> => new Promise((done, fail) => {
  execFile('python3', ['-I', tool, 'get', path], { timeout: 30000, maxBuffer: 20e6 }, (e, out) => { try { if (e) throw e; done(JSON.parse(out)); } catch { fail(new Error('Jira did not answer')); } });   // what the tool said may hold private words
});
const MINE = 'assignee = currentUser() AND statusCategory != Done AND issuetype != Epic', find = (tool: string, more: string) => get(tool, `/rest/api/3/search/jql?${new URLSearchParams({ jql: `${MINE}${more} ORDER BY Rank ASC`, fields: 'summary,status', maxResults: '100' })}`);
// The panel's own address in Jira's pages (the tool's `drift` asks it too): Atlassian does not document it, so a ticket whose answer is odd shows without its pull requests.
const prs = async (tool: string, id: string): Promise<Pr[]> => {
  const at = `/rest/dev-status/latest/issue/`, q = new URLSearchParams({ issueId: id }), from = (await get(tool, `${at}summary?${q}`)).summary?.pullrequest?.byInstanceType ?? {};
  return (await Promise.all(Object.keys(from).map((applicationType) => get(tool, `${at}detail?${new URLSearchParams({ issueId: id, applicationType, dataType: 'pullrequest' })}`)))).flatMap(prsOf);
};
// ponytail: the first 100 of the open sprint, or of all when no sprint is open; pages when someone has more
export async function tickets(tool: string): Promise<Ticket[]> {
  let l: any[] = (await find(tool, ' AND sprint in openSprints()')).issues ?? []; if (!l.length) l = (await find(tool, '')).issues ?? [];
  const out: Ticket[] = [], left = l.map((i, n) => [i, n] as const);
  await Promise.all(Array.from({ length: 6 }, async () => { for (let x = left.shift(); x; x = left.shift()) out[x[1]] = ticketOf(x[0], await prs(tool, String(x[0].id)).catch(() => [])); }));   // six at a time
  return out;
}
export const ticket = (tool: string, key: string): Promise<any> => { if (!KEY.test(key)) throw new Error('no such ticket'); return get(tool, `/rest/api/3/issue/${key}?fields=summary,status,description`); };
