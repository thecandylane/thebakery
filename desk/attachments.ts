// Paseo's copies of the pictures an agent saw. Paseo writes each picture a tool gave back to <its home>/paseo-attachments/<sha256 of the bytes>.<ext>,
// one folder with nothing below it, and adds a message of only that picture's line to the chat (its provider-image-output). The desk may show
// those files and nothing else of Paseo's home: the rest of it holds keys and settings.
import { realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, normalize, posix } from 'node:path';

const NAME = /^[0-9a-f]{64}\.(?:png|jpe?g|gif|webp)$/;
export const attachmentsHere = (): string => join(process.env.PASEO_HOME || join(homedir(), '.paseo'), 'paseo-attachments');
// A file of this Mac: directly in that folder, by its name. It is still read through its real path, so a link that leads out is refused.
export const isAttachmentHere = (file: string): boolean => { const f = normalize(file); return dirname(f) === attachmentsHere() && NAME.test(basename(f)); };
// Its real file, or '': a link in the folder that leads anywhere out of it is refused, as is anything not directly in it.
export async function attachmentHere(file: string): Promise<string> {
  if (!isAttachmentHere(file)) return '';
  const [at, dir] = await Promise.all([realpath(file).catch(() => ''), realpath(attachmentsHere()).catch(() => '')]);
  return at && dir && dirname(at) === dir ? at : '';
}
// A file of another machine, as its chat names it: /Users/<name>/.paseo/paseo-attachments/<sha256>.<ext>, or /home/<name>/… there.
// DESK_TEST_FAR_HOME stands for that machine's Paseo home in a test, whose engine keeps it in a folder of its own.
const THERE = /^\/(?:Users|home)\/[^/]+\/\.paseo\/paseo-attachments\/[0-9a-f]{64}\.(?:png|jpe?g|gif|webp)$/;
export const isAttachmentThere = (file: string): boolean => {
  const f = posix.normalize(file), test = process.env.DESK_TEST ? process.env.DESK_TEST_FAR_HOME : '';
  return THERE.test(f) || (!!test && posix.dirname(f) === posix.join(test, 'paseo-attachments') && NAME.test(posix.basename(f)));
};

// The Read of a picture and Paseo's line of what it saw come in the same turn, in the same order: in real chats every line follows its Read
// within a second, with nothing of its own in it. The Read then shows Paseo's copy, which is what the agent saw even when the file changed or
// went since, and the line goes: each picture once. A turn that began before these entries has Reads that are not here: its lines go, unmatched.
const LINE = /^!\[[^\]]*\]\((file:\/\/[^)\s]+\/paseo-attachments\/[0-9a-f]{64}\.(?:png|jpe?g|gif|webp))\)$/i;
const isPicRead = (it: any): boolean => it?.type === 'tool_call' && it.detail?.type === 'read' && it.status !== 'failed' && it.status !== 'canceled' && /\.(png|jpe?g|gif|webp)$/i.test(String(it.detail?.filePath ?? ''));
const pathOf = (url: string): string => { try { return decodeURIComponent(new URL(url).pathname); } catch { return ''; } };
export function sawPictures<E extends { turnId?: string; item?: any }>(entries: readonly E[], older: boolean): { keep: E[]; saw: Map<unknown, string> } {
  const open = new Map<string | undefined, unknown[]>(), saw = new Map<unknown, string>(), first = entries[0]?.turnId;
  const keep = entries.filter((e) => {
    const it = e?.item;
    if (isPicRead(it)) { const l = open.get(e.turnId) ?? []; l.push(it); open.set(e.turnId, l); return true; }
    const m = it?.type === 'assistant_message' ? LINE.exec(String(it.text ?? '').trim()) : null;
    if (!m) return true;
    const read = open.get(e.turnId)?.shift();
    if (older && e.turnId === first) return false;
    if (!read) return true;   // a picture of Paseo's own, with no Read before it: it shows as it came
    const at = pathOf(m[1]!);
    if (at) saw.set(read, at);
    return false;
  });
  return { keep, saw };
}
