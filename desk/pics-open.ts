// The pictures a chat gives the owner: shown with bakery_show, handed over with bakery_output, or written in an answer as ![name](path). They stand in the one pictures pane of that chat (client/pics-pane.ts).
// The first picture of an answer asks for that pane, through the list of docs-open.ts, and only once: closed, it stays closed for the rest of that answer. The later ones are told as `more`: they put the mark on the chat while its pane is out of sight. Nothing is read here but the chat itself;
// each picture keeps the address it has in the chat, so what may be seen is decided where it always was.
import { lexer, walkTokens } from '../client/vendor/render/marked.js';
import { sawPictures } from './attachments.ts';
import { withPics } from './paseo-link.ts';

export interface Pic { src: string; name: string; at: number; turn: string }   // turn: the answer it came with
const base = (f: unknown): string => String(f ?? '').split('/').pop()!.slice(0, 200), KIND = /\.(png|jpe?g|gif|webp|svg)$/i;
// The pictures written in a message, by the rules of client/rich.ts: none from the web (that one loads only after a press), and no sound, video or pdf.
export function written(chat: string, text: string): { src: string; name: string }[] {
  if (!text.includes('![')) return [];
  const out: { src: string; name: string }[] = [];
  try {
    walkTokens(lexer(text), (t: any) => {
      if (t.type !== 'image') return;
      let path = String(t.href).replace(/^file:\/\//i, '').replace(/[?#].*$/, ''); try { path = decodeURIComponent(path); } catch { /* as it is */ }
      if (KIND.test(path) && !/^[a-z][\w+.-]*:/i.test(path) && !path.startsWith('//')) out.push({ src: `/live/pic?id=${encodeURIComponent(chat)}&path=${encodeURIComponent(path)}`, name: String(t.text || '').slice(0, 200) || base(path) });
    });
  } catch { /* a text that cannot be cut has none */ }
  return out;
}
function given(chat: string, item: any): { src: string; name: string }[] {
  if (item?.type === 'assistant_message') return written(chat, String(item.text ?? ''));
  const input = item?.detail?.input;
  if (item?.type !== 'tool_call' || item.status !== 'completed' || !(/bakery_(show|output)/.test(String(item.name ?? '')) || (typeof input?.file === 'string' && typeof input?.text === 'string'))) return [];
  const got = withPics(item, chat), shown = got.pics?.find((p: { src: string }) => p.src.startsWith('/live/show?'));
  return shown ? [{ src: shown.src, name: base(input?.picture) || shown.name }] : got.out && KIND.test(got.out.name) ? [{ src: got.out.src, name: got.out.name }] : [];
}
// Newest answer first, and in an answer as they came. One that was given again stands once, at its last answer.
export function picturesIn(chat: string, entries: readonly any[], older: boolean): Pic[] {
  const all = new Map<string, Pic>(); let turn = '';
  for (const e of sawPictures(entries, older).keep) {
    if (e.item?.type === 'user_message') turn = `after ${e.timestamp ?? e.seqStart}`;
    const mine = String(e.turnId ?? turn);
    for (const p of given(chat, e.item)) { const had = all.get(p.src); if (had && had.turn !== mine) all.delete(p.src); all.set(p.src, { ...p, at: Date.parse(e.timestamp ?? '') || 0, turn: mine }); }
  }
  const answers = new Map<string, Pic[]>(); for (const p of all.values()) answers.set(p.turn, [...(answers.get(p.turn) ?? []), p]);
  return [...answers.values()].reverse().flat();
}

// What was asked for already, on the disk: of each chat its newest picture and that one's answer. since: the first start of this book. A chat from before it is new to the book with old pictures: they are taken as seen.
// An engine that starts anew may give a chat another epoch, other turns and other times; then a picture is new only when its address is.
interface Row { at: number; turn: string; epoch: string; known: string[] }
export interface Book { since: number; chats: Record<string, Row> }
export function picsBook(o: { saved: unknown; save(b: Book): void; want(chat: string, more: boolean): void }) {
  const old = o.saved as Book | null, ok = typeof old?.since === 'number' && !!old.chats && typeof old.chats === 'object', book: Book = { since: ok ? old!.since : Date.now(), chats: Object.assign(Object.create(null), ok ? old!.chats : {}) };
  if (!ok) o.save(book);
  return {
    look(chat: string, made: number, epoch: string, pics: readonly Pic[], began = Infinity): void {   // made: when the chat was; began: since when it was seen at work, so what came later is new in an old chat too
      const had = book.chats[chat], mine = !had && made >= book.since, l = [...pics].sort((a, b) => a.at - b.at);
      const fresh = had ? l.filter((p) => p.at > had.at && (had.epoch === epoch || !had.known.includes(p.src))) : l.filter((p) => p.at >= (mine ? made : began));
      if (had ? !fresh.length && had.epoch === epoch : mine && !l.length) return;
      const last = l.at(-1);
      book.chats[chat] = { at: Math.max(had?.at ?? 0, last?.at ?? 0), turn: last?.turn ?? had?.turn ?? '', epoch, known: [...new Set([...(had?.known ?? []), ...l.map((p) => p.src)])].slice(-60) };
      o.save(book); if (fresh.length) o.want(chat, !fresh.some((p) => p.turn !== had?.turn));
    },
  };
}
