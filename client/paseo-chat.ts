// Pure: Paseo's chat, as the events a run is folded from (agent-run.ts). Paseo gives the whole end of the chat each time; this tells only what is new in it.
// Every string is the agent's own: it is passed on as text, and the pane draws it as text.
import { toldParts } from './told.ts';
import { compactions, splitRules } from './compact.ts';

export interface Entry { at: number; item: any }
export type Ev = { t: string; [k: string]: unknown };
export interface Feed { epoch: string; seen: Map<string, { n: number; done: boolean; sig: string }> }
export const newFeed = (): Feed => ({ epoch: '', seen: new Map() });

const line = (s: unknown): string => String(s ?? '').split('\n').find((l) => l.trim())?.trim().slice(0, 300) ?? '';
const str = (v: unknown): string => (v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v, null, 1) ?? '');
const near = (f: string, cwd: string): string => (cwd && f.startsWith(`${cwd}/`) ? f.slice(cwd.length + 1) : f);
const marked = (s: string, c: string): string => s.replace(/\n$/, '').split('\n').map((l) => c + l).join('\n');

interface Told { kind: string; title: string; input?: unknown; output: string; edit?: { file: string; diff: string } }
export function toolOf(item: any, cwd = '', names: Record<string, string> = {}): Told {
  const d = item.detail ?? {}, name = str(item.name);
  switch (d.type) {
    case 'shell': return { kind: 'run', title: line(d.command), input: { command: str(d.command) }, output: str(d.output) };
    case 'read': return { kind: 'read', title: near(str(d.filePath), cwd), output: str(d.content) };
    case 'edit': { const file = near(str(d.filePath), cwd); return { kind: 'edit', title: file, output: '', edit: { file, diff: d.unifiedDiff ? str(d.unifiedDiff) : [d.oldString ? marked(str(d.oldString), '-') : '', d.newString ? marked(str(d.newString), '+') : ''].filter(Boolean).join('\n') } }; }
    case 'write': { const file = near(str(d.filePath), cwd); return { kind: 'edit', title: file, output: '', ...(d.content ? { edit: { file, diff: marked(str(d.content), '+') } } : {}) }; }
    case 'search': return { kind: d.toolName === 'web_search' ? 'web' : 'search', title: line(d.query), output: str(d.content) || (d.filePaths ?? []).join('\n') || (d.webResults ?? []).map((w: any) => `${str(w.title)}\n${str(w.url)}`).join('\n') };
    case 'fetch': return { kind: 'web', title: line(d.url), ...(d.prompt ? { input: { prompt: d.prompt } } : {}), output: str(d.result) };
    case 'sub_agent': return { kind: 'agent', title: line(d.description) || str(d.subAgentType) || name, output: str(d.log) };
    case 'plain_text': return { kind: 'other', title: line(d.label) || name, output: str(d.text) };
    case 'plan': return { kind: 'other', title: 'Plan', output: str(d.text) };
    case 'worktree_setup': return { kind: 'run', title: str(d.branchName), output: str(d.log) };
    default: {
      const bakery = /(?:^|[._])bakery_(look|show|ask|start|tell|close|output)$/.exec(name)?.[1], inp: any = d.input && typeof d.input === 'object' ? d.input : {};
      if (bakery === 'tell' || bakery === 'close') return { kind: bakery, title: names[str(inp.id)] || /^Chat: (.+)$/m.exec(str(d.output))?.[1] || 'Helper', input: d.input && typeof d.input === 'object' ? d.input : undefined, output: str(d.output) };
      if (bakery) return { kind: bakery, title: bakery === 'look' ? (inp.id ? 'Helper' : 'Chats') : line(bakery === 'output' ? str(inp.file).split('/').pop() : bakery === 'show' ? str(inp.picture).split('/').pop() || inp.page : bakery === 'ask' ? inp.question : inp.title || inp.text) || 'Bakery', input: d.input && typeof d.input === 'object' ? d.input : undefined, output: str(d.output) };
      return { kind: 'other', title: name, input: d.input && typeof d.input === 'object' ? d.input : undefined, output: str(d.output) };
    }
  }
}

// What the new end of the chat adds to what was told before. working: the agent's turn runs, so its last words may still grow.
export function chatEvents(f: Feed, entries: readonly Entry[], working: boolean, cwd = '', names: Record<string, string> = {}): Ev[] {
  const out: Ev[] = [], shorter = compactions(entries, working).of;
  entries.forEach(({ at, item }, i) => {
    if (!item || typeof item !== 'object') return;
    // a compaction's start, end and failure are one row (compact.ts)
    const c = shorter.get(i);
    if (c) {
      const mark = `z${c.from}`, sig = JSON.stringify(c);
      if (f.seen.get(mark)?.sig !== sig) { out.push({ t: 'agent.compact', ...c }); f.seen.set(mark, { n: 0, done: true, sig }); }
      return;
    }
    const last = i === entries.length - 1, key = item.type === 'tool_call' ? `c${item.callId}` : item.type === 'todo' ? 'todo' : item.type === 'turn_changes' ? `x${item.turn}` : item.type === 'answered' ? `q${item.id}` : `s${at}`, had = f.seen.get(key);
    const note = (t: string) => { if (!had) { out.push({ t: 'agent.text', msg: key, text: t, done: true }); f.seen.set(key, { n: 0, done: true, sig: '' }); } };
    switch (item.type) {
      case 'user_message': if (!had) {
        // the desk's rules may stand ahead of the owner's words, or alone: a quiet row, then what the owner wrote
        const given = splitRules(str(item.text)), text = given ? given.rest : str(item.text), told = toldParts(text);
        if (given) out.push({ t: 'agent.rules', n: given.rules.length });
        if (told.length) out.push({ t: 'agent.told', turn: true, parts: told.map(({ id, title, ended, text }) => ({ id, title, ended, text })) });
        else if (!given || text || item.images?.length) out.push({ t: 'agent.you', mid: str(item.messageId), text, pics: (item.images ?? []).map((x: any) => ({ src: str(x.src), name: str(x.fileName) || 'image' })) });
        f.seen.set(key, { n: 0, done: true, sig: '' });
      } break;
      case 'assistant_message': case 'reasoning': {
        const t = str(item.text), n = had?.n ?? 0, done = !(last && working), sig = done && item.tokens > 0 ? String(item.tokens) : '';   // the last count may come after the last words
        if (t.length <= n && had?.done === done && had.sig === sig) break;
        if (!t.trim() && done && !had) break;
        out.push({ t: item.type === 'reasoning' ? 'agent.think' : 'agent.text', msg: key, mid: str(item.messageId), text: t.slice(n), done, ...(done && item.ms > 0 ? { ms: item.ms } : {}), ...(sig ? { tokens: item.tokens } : {}) });
        f.seen.set(key, { n: Math.max(n, t.length), done, sig });
        break;
      }
      case 'tool_call': {
        const from = item.agentMessage;   // the engine keeps a message of another chat as a tool entry with its sender: drawn as a step it was lost among the agent's own work
        if (from?.event === 'message' && from.sender?.id) {
          if (!had) { out.push({ t: 'agent.told', parts: [{ id: str(from.sender.id), title: str(from.sender.title), ended: '', text: str(from.text) }] }); f.seen.set(key, { n: 0, done: true, sig: '' }); }
          break;
        }
        const w =toolOf(item, cwd, names), sig = JSON.stringify([w.title, w.input]), over = item.status !== 'running';
        if (!had || had.sig !== sig) out.push({ t: 'agent.tool', call: item.callId, name: str(item.name), kind: w.kind, title: w.title || str(item.name), input: w.input });
        if (over && !had?.done) {
          if (w.edit && item.status === 'completed') out.push({ t: 'agent.edit', call: item.callId, ...w.edit });
          out.push({ t: 'agent.result', call: item.callId, ok: item.status === 'completed', pics: item.pics, ...(typeof item.page === 'string' && item.page ? { page: item.page } : {}), out: item.out, output: [w.output, item.status === 'failed' ? str(item.error?.message ?? item.error) : item.status === 'canceled' ? 'Stopped' : ''].filter(Boolean).join('\n') });
        }
        f.seen.set(key, { n: 0, done: over, sig });
        break;
      }
      case 'todo': {
        const items = (item.items ?? []).map((x: any) => ({ text: str(x.text), done: x.completed === true || x.status === 'completed' })), sig = JSON.stringify(items);
        if (items.length && had?.sig !== sig) { out.push({ t: 'agent.plan', items }); f.seen.set(key, { n: 0, done: true, sig }); }
        break;
      }
      case 'error': if (!last) note(`**Error:** ${str(item.message)}`); else if (!had) { out.push({ t: 'agent.error', where: 'agent', message: str(item.message) }); f.seen.set(key, { n: 0, done: true, sig: '' }); } break;   // an old error is a line of the chat; only one at the end is the agent's state
      case 'turn_changes': if (!had) { out.push({ t: 'agent.changes', turn: str(item.turn), shared: item.shared === true, files: item.files, commits: item.commits }); f.seen.set(key, { n: 0, done: true, sig: '' }); } break;   // what a turn changed beside its edit tools (desk/turns.ts)
      case 'answered': if (!had) { out.push({ t: 'agent.answered', ask: str(item.id), line: str(item.line), by: str(item.by), name: str(item.name) }); f.seen.set(key, { n: 0, done: true, sig: '' }); } break;   // another chat answered (desk/answered.ts)
      case 'notification': note(str(item.message)); break;
      case 'compaction': break;   // told above
      case 'provider_switch': note(`*${[item.fromModel || item.fromProvider, item.toModel || item.toProvider].map(str).join(' to ')}*`); break;
      default:   // a kind this does not know yet still shows, as it came
        if (item.type && !had) { out.push({ t: 'agent.tool', call: key, name: str(item.type), kind: 'other', title: [item.pluginId, item.kind ?? item.type].filter(Boolean).map(str).join(' '), input: item.data && typeof item.data === 'object' ? item.data : item }, { t: 'agent.result', call: key, ok: true, output: '' }); f.seen.set(key, { n: 0, done: true, sig: '' }); }
    }
  });
  return out;
}

// An older page, to stand before what the chat shows. Nothing in it grows any more, its last row is not the chat's last, and a compaction it ends
// in the middle of is told by the page after it.
export function olderEvents(entries: readonly Entry[], cwd = '', names: Record<string, string> = {}): Ev[] {
  return chatEvents(newFeed(), [...entries, { at: 0, item: null }], true, cwd, names).filter((e) => !(e.t === 'agent.compact' && e.state === 'running'));
}
