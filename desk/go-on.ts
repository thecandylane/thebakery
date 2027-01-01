// One press: the chat writes what the next one must know, and a new chat goes on with it. The old one stays, renamed, and is not archived.
// Go on at <machine>: the same, and the new chat starts on another machine, in a work tree of its own (there below). The old one is only marked after the new one answered.
// The remember words are retire.ts's. The desk adds what it knows itself. A second press, or a desk that restarts, never makes two.
import { desksAlone, splitRules } from '../client/compact.ts';
import { redact } from '../node/redact.ts';
import { rememberLine, SAVE } from './retire.ts';
import type { Item } from './retire.ts';

const between = (turn: Item[], mark: string): string => {
  const text = turn.filter((it) => it.type === 'assistant_message').map((it) => String(it.text ?? '')).join('');
  const a = text.indexOf(mark), b = text.lastIndexOf(mark);
  return a >= 0 && b > a ? text.slice(a + mark.length, b).trim() : '';
};

export const HANDOVER = [
  'the task and what the owner wants from it',
  'done',
  'in progress',
  'what failed and why',
  'the order of what is left',
  "the owner's decisions, and what they asked for or refused, in their words",
  'what blocks',
] as const;

// The key sits beside SAVE, so an older save turn is not this request. The handover is always written, even when a brain tool is there.
export const goAsk = (project: string, key: string): string => `${SAVE} A new chat goes on from here after your answer. This chat is not archived.
${key}
${rememberLine(project)}
Then, always, write the handover in your answer between two lines that are exactly:
${key}
${HANDOVER.join('\n')}
${key}`;

export const OWN = 'Handover from the chat before this one. That chat wrote it, not the owner.';
const HEAD = /^From .+?, another chat, not the owner:/;   // at the start only: the owner may quote one in the middle of their own words
export const isReport = (text: string): boolean => HEAD.test(text);
// What another chat said in this one. The desk's plugin writes it as a user message with that first line; what comes by the engine's own way stands as a tool entry of the engine, with the sender beside it.
export function reportOf(it: Item): { id: string; text: string } | null {
  const e = it as Item & { messageId?: unknown; callId?: unknown; agentMessage?: { text?: unknown; sender?: { id?: unknown; title?: unknown } } }, own = String(it.text ?? '');
  if (it.type === 'user_message') return isReport(own) ? { id: String(e.messageId ?? '') || `report:${own.length}:${own.slice(0, 24)}`, text: own } : null;
  const id = String(e.callId ?? ''), who = e.agentMessage?.sender, said = String(e.agentMessage?.text ?? '');
  if (it.type !== 'tool_call' || !id.startsWith('paseo-') || !who?.id || !said) return null;
  const body = said.split('\n').map((l) => (HEAD.test(l) ? `> ${l}` : l)).join('\n');
  return { id, text: `From ${String(who.title ?? '').replace(/\s+/g, ' ').trim() || 'chat'} (${String(who.id)}), another chat, not the owner:\n${body}` };
}

// A message in the chat that somebody wrote: not another chat's report, and not the desk giving rules back.
const ownerSaid = (it: Item): boolean => it.type === 'user_message' && !isReport(String(it.text ?? '')) && !desksAlone(String(it.text ?? ''));

export interface Chat {
  id: string; title: string; project: string; cwd: string; host: string;
  runtime: string; model: string; effort: string; mode: string; read: boolean;
  workspace?: string; features?: Record<string, unknown>;
  working?: boolean; asks?: boolean; failed?: boolean; planOut?: boolean; baker?: boolean;
  lead?: string; leadServer?: string; run?: string; helper?: string; closed?: string; auto?: boolean;
}

// The new chat keeps the lead the old one had. A workflow run has no row: its run is set.
export function labelsOf(a: Chat): Record<string, string> {
  const labels: Record<string, string> = {};
  if (a.lead) labels['paseo.parent-agent-id'] = a.lead;
  if (a.leadServer) labels['paseo.parent-server-id'] = a.leadServer;
  if (a.helper) labels['bakery.helper'] = a.helper;
  if (a.closed) labels['bakery.closed'] = a.closed;
  if (a.auto) labels['bakery.auto'] = '1';
  return labels;
}
export interface Queued { id: string; text: string; files: number }
export interface Helper { id: string; title: string; state: string; helper?: string; closed?: string }
export interface Rec {
  to?: To; place?: Spot; phase: 'ask' | 'make' | 'done' | 'fail'; at: number;   // host: the old chat's machine; the new one is there too, or at to.host
  key: string; newId: string; title: string; host: string;
  said: string; note: string; sent: boolean; queued: string[]; pending: { id: string; text: string }[]; taken?: boolean; renamed?: boolean;
}
export type Book = Record<string, Rec>;
export interface To { host: string; label: string; take: string[] }   // take: the new files the owner ticked
export interface Spot { cwd: string; tree: string; root: string; workspace: string; commit: string; unfinished: boolean; branch: string; stayed: string[]; baker?: true }   // baker: the Baker's folder there, no work tree
export interface Press { id?: string; said?: string; wait?: boolean }
export interface Desk {
  now(): number;
  nid(): string;
  chat(id: string): Promise<Chat | null>;
  items(id: string): Promise<Item[]>;
  queue(id: string): Promise<Queued[]>;
  helpers(id: string): Promise<Helper[]>;
  files(cwd: string, host: string): Promise<string[]>;
  stays?(cwd: string): string;   // why a chat of this folder may not go to another machine (its project uses an own key there), or ''
  commits(id: string): Promise<{ short: string; subject: string }[]>;
  send(id: string, text: string, host: string): Promise<void>;
  soFar(id: string): Promise<object>;
  begin(c: Chat, newId: string, key: string, text: string, file?: object): Promise<void>;
  rename(id: string, name: string, host: string): Promise<void>;
  lead(id: string, to: string, host: string, labels?: Record<string, string>): Promise<void>;
  enqueue(id: string, text: string, host: string, messageId: string): Promise<void>;
  drop(id: string, msg: string, host: string): Promise<void>;
  exists(id: string): Promise<boolean>;
  rules?(from: string, to: string): Promise<string>;   // the old chat's rules go to the new one; what to tell it at its start
  save(book: Book): Promise<void>;
  ready?(a: Chat, to: To): Promise<string>;   // why that machine cannot take it, '' when it can. Nothing is made
  place?(a: Chat, to: To): Promise<Spot>;     // its work goes there and a work tree opens at it; what fails leaves nothing open
  moved?(a: Chat, newId: string, host: string): Promise<void>;   // the new chat there answered. Fails: nothing changed, and it is tried again
  leave?(id: string, spot: Spot | undefined, host: string): Promise<void>;   // the new chat and its work tree go again
}

const line = (s: string) => redact(s).split('\n')[0]!.trim().slice(0, 160);
export function factsOf(o: { folder: string; files: string[]; commits: { short: string; subject: string }[]; helpers: Helper[]; id: string; title: string; read: boolean }): string {
  const files = o.files.length ? o.files.map(line).join(', ') : 'none';
  const commits = o.commits.length ? o.commits.map((c) => line(`${c.short} ${c.subject}`)).join('; ') : 'none';
  const helpers = o.helpers.length ? o.helpers.map((h) => line(`${h.title} (${h.state})`)).join('; ') : 'none';
  return [
    `Folder: ${line(o.folder)}`,
    `Uncommitted: ${files}`,
    `Commits of this chat: ${commits}`,
    `Helpers: ${helpers}`,
    `Before: ${line(o.id)} ${line(o.title)}`,
    ...(o.read ? ['Rights: look only'] : []),
  ].join('\n');
}

export const bareTitle = (t: string): string => t.replace(/ \((before|moved to [^()]*)\)$/, '').slice(0, 150) || 'New agent';
export function movedFacts(a: Chat, to: To, spot: Spot, helpers: Helper[], commits: { short: string; subject: string }[]): string {
  if (spot.baker) return [
    `You are the Baker on ${to.label} now, where you live from here on: ${line(spot.cwd)}. The .md files of your old folder were brought there. The chat before you ran on another machine, and paths it names are of that one.`,
    ...(helpers.length ? [`Helpers of the chat before you. Look at them with bakery_look and their id; what they report does not reach you: ${helpers.map((h) => line(`${h.id} ${h.title} (${h.state})`)).join('; ')}`] : []),
    `Before: ${line(a.id)} ${line(a.title)}`,
  ].join('\n');
  return [
    `You run on ${to.label} now, in a work tree of your own: ${line(spot.cwd)}. The chat before you ran on another machine, and paths it names are of that one.`,
    ...(spot.branch ? [`Its branch was ${line(spot.branch)}. Yours is a new one, at the same commit.`] : []),
    ...(spot.unfinished ? [`The top commit ${spot.commit.slice(0, 9)}, "Unfinished work", is what was not committed yet. Take it apart (git reset --soft HEAD~1) before you commit or push.`] : []),
    `Not here, they stayed on the other machine: ${spot.stayed.length ? spot.stayed.slice(0, 40).map(line).join(', ') + (spot.stayed.length > 40 ? ` and ${spot.stayed.length - 40} more` : '') + ', and ' : ''}files git ignores.`,
    `Commits of this chat: ${commits.length ? commits.map((c) => line(`${c.short} ${c.subject}`)).join('; ') : 'none'}`,
    ...(helpers.length ? [`Helpers that stay with the old chat and do not hear you: ${helpers.map((h) => line(`${h.title} (${h.state})`)).join('; ')}`] : []),
    `Before: ${line(a.id)} ${line(a.title)}`,
    ...(a.read ? ['Rights: look only'] : []),
  ].join('\n');
}
const SILENT = 15 * 60_000;   // so long a new chat there may say nothing at all, or its machine not answer

export function goOn(desk: Desk, book: Book = {}) {
  const held = new Set<string>();
  const say = (r: Rec, s: string) => { r.said = r.said ? `${r.said} ${s}` : s; };

  const mid = (it: Item) => String((it as { messageId?: string }).messageId ?? '');
  // By its id only: the same words may have been said before, and the engine itself takes one id once.
  async function already(id: string, messageId: string): Promise<boolean> {
    const [q, items] = await Promise.all([desk.queue(id), desk.items(id)]);
    return q.some((m) => m.id === messageId) || items.some((it) => mid(it) === messageId);
  }
  async function landed(id: string): Promise<boolean> {
    return (await desk.items(id)).some((it) => String(it.text ?? '').includes(OWN));
  }

  const not = (rec: Rec) => (rec.to ? `Not moved to ${rec.to.label}` : 'Go on fresh did not happen');

  // The new chat there. The old one keeps its name, its helpers and its words until the new one answered; what goes wrong before that takes the new one away again.
  async function there(a: Chat, rec: Rec, to: To, note: string) {
    if (rec.phase !== 'make') { rec.phase = 'make'; rec.at = desk.now(); }
    if (note) rec.note = note;
    await desk.save(book);
    const undo = async (why: string) => {
      let more = '';
      try { await desk.leave!(rec.newId, rec.place, to.host); } catch { more = `. What was made there may still be on ${to.label}`; }
      delete rec.place;
      await fail(a.id, rec, `${not(rec)}: ${why}${more}`);
    };
    const late = () => desk.now() - rec.at > SILENT;
    if (!rec.place) {
      try { rec.place = await desk.place!(a, to); } catch (e) { await fail(a.id, rec, `${not(rec)}: ${line((e as Error).message)}`); return; }
      rec.at = desk.now();
      await desk.save(book);
    }
    const spot = rec.place;
    try {
      if (!rec.sent) {
        const helpers = await desk.helpers(a.id), given = await desk.rules?.(a.id, rec.newId);
        const text = `${given ? `${given}\n\n` : ''}${OWN}\n\n${rec.note}\n\nFrom the desk:\n${movedFacts(a, to, spot, helpers, await desk.commits(a.id))}`;
        // its lead and its helpers are on the old machine, so it has neither
        try { await desk.begin({ ...a, host: to.host, cwd: spot.cwd, workspace: spot.workspace, lead: '', leadServer: '', helper: '', closed: '' }, rec.newId, rec.key, text, spot.baker ? await desk.soFar(a.id) : undefined); }   // the Baker takes its whole past along
        catch (e) { if (!(await desk.exists(rec.newId))) { await undo(line((e as Error).message)); return; } }
        if (!(await landed(rec.newId))) { if (late()) await undo('the new chat there did not get the handover'); return; }
        rec.sent = true;
        await desk.save(book);
      }
      const b = await desk.chat(rec.newId);
      if (!b) { await undo('the new chat there is gone'); return; }
      if (b.failed || b.planOut) { await undo(b.planOut ? 'its plan is used up there' : 'the new chat there failed at its start'); return; }
      const items = await desk.items(rec.newId), worked = items.some((it) => it.type === 'tool_call');
      // a program that is not signed in says so in words, and ends or fails: words alone count when their turn ended well
      if (!items.some((it) => it.type === 'assistant_message' && String(it.text ?? '').trim()) || (b.working && !worked)) { if (!worked && !b.asks && late()) await undo('the new chat there gave no answer'); return; }
    } catch (e) { if (late()) await undo(line((e as Error).message)); return; }
    if (!rec.renamed) {
      try { await desk.moved?.(a, rec.newId, to.host); } catch (e) { if (late()) await undo(line((e as Error).message)); return; }
      await desk.rename(a.id, `${bareTitle(a.title)} (moved to ${to.label.replace(/[()]/g, '')})`, a.host); rec.renamed = true;
      if (spot.stayed.length) say(rec, `Stayed here: ${spot.stayed.slice(0, 5).map(line).join(', ')}${spot.stayed.length > 5 ? ` and ${spot.stayed.length - 5} more` : ''}`);
      await desk.save(book);
    }
    await finish(a.id, rec);
  }

  async function make(a: Chat, rec: Rec, note: string, file?: object) {
    if (rec.to) return there(a, rec, rec.to, note);
    if (note) rec.note = note;
    rec.phase = 'make';
    await desk.save(book);
    const body = rec.note || note;
    let helpers: Helper[];
    try { helpers = await desk.helpers(a.id); }
    catch { if (!rec.said.includes('could not be read')) say(rec, 'The helpers could not be read'); await desk.save(book); return; }
    const facts = factsOf({ folder: a.cwd, files: await desk.files(a.cwd, a.host), commits: await desk.commits(a.id), helpers, id: a.id, title: a.title, read: a.read });
    const text = `${OWN}\n\n${body}\n\nFrom the desk:\n${facts}`;
    const attached = file ?? (rec.taken && !rec.sent ? await desk.soFar(a.id) : undefined);
    if (!rec.sent) {
      const given = await desk.rules?.(a.id, rec.newId);
      try { await desk.begin(a, rec.newId, rec.key, given ? `${given}\n\n${text}` : text, attached); }
      catch (e) {
        const there = await desk.exists(rec.newId);
        if (!there) { await fail(idOf(a), rec, not(rec)); return; }
        if (!(await landed(rec.newId))) throw e;
      }
      if (!(await landed(rec.newId))) return;
      rec.sent = true;
      await desk.save(book);
    }
    if (rec.phase === 'fail') return;
    if (!rec.renamed) { await desk.rename(a.id, `${bareTitle(a.title)} (before)`, a.host); rec.renamed = true; await desk.save(book); }
    const stayed: string[] = [];
    for (const h of helpers) {
      const labels: Record<string, string> = {};
      if (h.helper) labels['bakery.helper'] = h.helper;
      if (h.closed === a.id) labels['bakery.closed'] = rec.newId;
      try { await desk.lead(h.id, rec.newId, a.host, labels); }
      catch { stayed.push(h.title); }
    }
    if (stayed.length) say(rec, `${stayed.map(line).join(', ')} stayed with the old chat`);
    await finish(a.id, rec);
  }

  async function finish(id: string, rec: Rec) {
    await carry(id, rec);
    await passReports(id, rec);
    if (rec.pending.length) { await desk.save(book); return; }
    rec.phase = 'done';
    rec.note = '';
    rec.pending = [];
    await desk.save(book);
  }

  // In their order: the first one that cannot go now stops the ones behind it, and the next look goes on there.
  async function carry(oldId: string, rec: Rec) {
    while (rec.pending.length) {
      const m = rec.pending[0]!;
      if (!rec.queued.includes(m.id)) {
        try {
          const holds = async () => (await desk.queue(oldId)).some((x) => x.id === m.id);
          if (await holds()) { await desk.drop(oldId, m.id, rec.host); if (await holds()) return; }
          // one that could not be taken out in time went to the old chat: it is not said a second time
          if (!(await already(oldId, m.id)) && !(await already(rec.newId, m.id))) await desk.enqueue(rec.newId, m.text, rec.to?.host ?? rec.host, m.id);
        } catch { return; }
        rec.queued.push(m.id);
      }
      rec.pending = rec.pending.slice(1);
      await desk.save(book);
    }
  }

  async function giveBack(id: string, rec: Rec) {
    rec.pending = rec.pending.filter((m) => !rec.queued.includes(m.id));
    while (rec.pending.length) {
      const m = rec.pending[0]!;
      try { if (!(await already(id, m.id))) await desk.enqueue(id, m.text, rec.host, m.id); } catch { return; }
      rec.pending = rec.pending.slice(1);
    }
  }

  async function takeOff(id: string, rec: Rec) {
    const keep: Rec['pending'] = [];
    for (const m of rec.pending) {
      try { await desk.drop(id, m.id, rec.host); keep.push(m); }
      catch {
        let q: Queued[] | null = null;
        try { q = await desk.queue(id); } catch { keep.push(m); continue; }
        if (q.some((x) => x.id === m.id)) keep.push(m);
      }
    }
    rec.pending = keep;
    await desk.save(book);
  }

  async function stranded(id: string, rec: Rec) {
    if (rec.pending.length && rec.newId && await desk.exists(rec.newId)) await carry(id, rec);
    if (rec.pending.length) {
      const words = rec.pending.map((m) => line(m.text)).join('; ');
      if (!rec.said.includes(words)) say(rec, `Waiting: ${words}`);
      await desk.save(book);
      return;
    }
    delete book[id];
    await desk.save(book);
  }

  async function fail(id: string, rec: Rec, why: string) {
    if (rec.phase === 'fail') return;
    rec.phase = 'fail';
    say(rec, why);
    await giveBack(id, rec);
    rec.note = '';
    await desk.save(book);
  }

  const idOf = (a: Chat) => a.id;

  async function take(a: Chat, rec: Rec, why: string) {
    if (rec.to) return fail(a.id, rec, `${not(rec)}: the chat wrote no handover`);   // the chat so far is a file of this machine, and none goes there
    rec.taken = true;
    say(rec, why);
    const file = await desk.soFar(a.id);
    await make(a, rec, why, file);
  }

  async function step(id: string) {
    const rec = book[id]; if (!rec || held.has(id)) return;
    held.add(id);
    try {
      const a = await desk.chat(id); if (!a) { await stranded(id, rec); return; }
      if (rec.phase === 'done') { rec.note = ''; if (!rec.pending.length) return; await giveBack(id, rec); await desk.save(book); return; }
      if (rec.phase === 'fail') { if (rec.pending.length) { await giveBack(id, rec); await desk.save(book); } return; }
      if (rec.phase === 'ask') {
        if (a.working || a.asks) return;
        const items = await desk.items(id), turn = handoverTurn(items, rec.key);
        const asked = items.findLastIndex((it) => it.type === 'user_message' && String(it.text ?? '').includes(rec.key));
        if (asked < 0) { if (!a.working && desk.now() - rec.at > 60000) await fail(id, rec, not(rec)); return; }
        if (items.slice(asked + 1).some(ownerSaid)) { await fail(id, rec, not(rec)); return; }
        const why = a.planOut ? 'Its plan is used up, so the chat so far went with it.' : a.failed ? 'The last turn did not end, so the chat so far went with it.' : 'The turn did not write a handover, so the chat so far went with it.';
        if (a.failed || a.planOut || !turn?.length) return take(a, rec, why);
        const note = redact(between(turn, rec.key));
        if (!note) return take(a, rec, why);
        return make(a, rec, note);
      }
      await make(a, rec, rec.note);
    } finally { held.delete(id); }
  }

  function handoverTurn(items: Item[], key: string): Item[] | null {
    const at = items.findLastIndex((it) => it.type === 'user_message' && String(it.text ?? '').includes(key));
    if (at < 0) return null;
    const rest = items.slice(at + 1), end = rest.findIndex(ownerSaid);
    return end < 0 ? rest : rest.slice(0, end);
  }

  async function passReports(oldId: string, rec: Rec) {
    const items = await desk.items(oldId);
    const asked = items.findLastIndex((it) => it.type === 'user_message' && String(it.text ?? '').includes(rec.key));
    if (asked < 0) return;
    for (const it of items.slice(asked + 1)) {
      const r = reportOf(it); if (!r || rec.queued.includes(r.id)) continue;
      const { id, text } = r;
      if (!(await already(rec.newId, id))) await desk.enqueue(rec.newId, text, rec.to?.host ?? rec.host, id);
      rec.queued.push(id);
      await desk.save(book);
    }
  }

  // The page goes over to the new chat: on another machine only once that one answered.
  const goes = (r: Rec): { id?: string } => (r.sent && (!r.to || r.renamed) ? { id: r.newId } : {});
  const steps = (r: Rec) => (!r.to ? '' : r.phase === 'ask' ? `Writes its handover for ${r.to.label}` : r.place ? `Waits for the first answer at ${r.to.label}` : `Sends its work to ${r.to.label}`);

  async function press(id: string, to?: To): Promise<Press> {
    if (held.has(id)) return { wait: true };
    const open = book[id];
    if (open && open.phase !== 'fail' && open.phase !== 'done') return { ...goes(open), ...(open.said ? { said: open.said } : {}), wait: !open.sent };
    held.add(id);
    try { return await pressing(id, open, to); }
    finally { held.delete(id); }
  }

  async function pressing(id: string, open: Rec | undefined, to?: To): Promise<Press> {
    if (open?.phase === 'done' && open.newId && await desk.exists(open.newId)) return { id: open.newId, ...(open.said ? { said: open.said } : {}) };
    const a = await desk.chat(id); if (!a) return { said: 'That chat is gone' };
    if (a.baker && !to) return { said: 'Not for the Baker' };
    const stays = to?.host ? desk.stays?.(a.cwd) : ''; if (stays) return { said: stays };
    if (a.run) return { said: 'A workflow run has no Go on fresh' };
    if (a.working || a.asks) return { wait: true };
    const q = await desk.queue(id), bad = q.find((m) => m.files > 0);
    if (bad) return { said: `Queued "${line(bad.text) || 'Attachment'}" has a file, so nothing started` };
    if (to && (a.failed || a.planOut)) return { said: 'Its last turn did not end, so it can write no handover' };
    const why = to ? await desk.ready!(a, to) : '';
    if (why) return { said: `${not({ to } as Rec)}: ${why}` };
    const reuse = !!(open?.newId && open.to?.host === to?.host && await desk.exists(open.newId));
    const newId = reuse ? open!.newId : desk.nid();
    const key = reuse ? open!.key : `fresh:${id}:${newId}`;
    const rec: Rec = reuse
      ? { ...open!, ...(to ? { to } : {}), phase: 'ask', at: desk.now(), key, newId, said: '', host: a.host, title: a.title }
      : { ...(to ? { to } : {}), phase: 'ask', at: desk.now(), key, newId, title: a.title, host: a.host, said: '', note: '', sent: false, queued: [], pending: [] };
    const heldQ = new Set(rec.queued);
    const earlier = (open?.pending ?? []).filter((m) => !heldQ.has(m.id));
    const seen = new Set(earlier.map((m) => m.id));
    rec.pending = [...earlier, ...q.filter((m) => !m.files && !seen.has(m.id) && !heldQ.has(m.id)).map((m) => ({ id: m.id, text: m.text }))];
    book[id] = rec;
    await desk.save(book);
    await takeOff(id, rec);
    if (reuse && (rec.sent || rec.note || rec.taken)) {
      await make(a, rec, rec.note);
      return rec.phase === 'fail' ? { said: rec.said } : { ...(rec.to ? goes(rec) : { id: rec.newId }), said: rec.said };
    }
    if (a.failed || a.planOut) {
      await take(a, rec, a.planOut ? 'Its plan is used up, so the chat so far went with it.' : 'The last turn did not end, so the chat so far went with it.');
      return rec.phase === 'fail' ? { said: rec.said } : { ...(rec.to ? goes(rec) : { id: rec.newId }), said: rec.said };
    }
    try { await desk.send(id, goAsk(a.project, rec.key), a.host); }
    catch { await fail(id, rec, not(rec)); return { said: rec.said }; }
    return { said: rec.said };
  }

  return {
    press, book,
    once: async () => { for (const id of Object.keys(book)) await step(id).catch(() => { /* the next look tries again; a fail is already written */ }); },
    view: (id: string) => { const r = book[id]; if (!r) return null; if (r.phase === 'fail') return r.to && desk.now() - r.at < 3600_000 ? { on: false, said: r.said } : null; const on = r.phase === 'ask' || r.phase === 'make'; return { on, said: r.said || (on ? steps(r) : ''), ...goes(r) }; },
  };
}
