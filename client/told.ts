// What another chat said in this one: bakery_tell and the reports of helpers (desk/engine/server/tell.ts). One message may hold several, each under a first line of its own.
// Pure: the page draws the parts, and desk/answered.ts reads who they are from. The program gets the message as it is.
export interface Told { id: string; title: string; body: string; ended: string; text: string }   // body: its words as they came. ended: Done, Failed or Stopped (Finished in older chats), for a report. text: the words without that
// The last line of what a helper says to its lead (desk/engine/server/tell.ts has the same one): for the program alone, never drawn and never quoted.
export const NOTED = 'If the owner need not know or decide anything here, end your turn with only: Noted';
const LINE = /\s*If the owner need not know [^\n]*: Noted$/;   // the same, by its two ends: the phone loads this file first of all
export const saidNoted = (text: unknown): boolean => /^\s*Noted\.?\s*$/.test(text as string);
const HEAD = /^From (.+) \(([^()\s]+)\), another chat, not the owner:$/;   // no other line of a message looks like this: tell.ts breaks one that does

export function toldParts(message: string): Told[] {
  const parts: { id: string; title: string; lines: string[] }[] = [];
  for (const line of message.split('\n')) {
    const head = HEAD.exec(line);
    if (head) parts.push({ id: head[2]!, title: head[1]!, lines: [] });
    else if (!parts.length) return [];
    else parts.at(-1)!.lines.push(line);
  }
  return parts.map(({ id, title, lines }) => {
    const all = lines.join('\n').trimEnd(), body = all.replace(LINE, ''), end = /^(?:(Done|Finished|Stopped)\.(?=\n|$)|(Failed): )/.exec(body);
    return { id, title, body, ended: end?.[1] ?? end?.[2] ?? '', text: end ? body.slice(end[0].length).trim() : body };
  });
}
