// The phone's page as files that were made before (phone-pack.ts): read into memory once, at the start, and served by name. Nothing is built and nothing else is ever served, so the front of the mini needs no builder.
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, gzipSync } from 'node:zlib';

export interface Asset { body: Buffer; zip: Buffer; br?: Buffer; type: string }
// Brotli makes the script and the styles an eighth smaller than gzip does. A large file (the drawings) would take it many seconds, so that one goes as gzip. It works beside the server.
const brotli = promisify(brotliCompress);
export const asset = async (body: Buffer | string, type: string): Promise<Asset> => ({ body: Buffer.from(body), zip: gzipSync(body), ...(body.length < 5e5 ? { br: await brotli(Buffer.from(body)) } : {}), type });
// keep: the name holds the file's own hash, so a browser may keep it for good.
export function give(req: IncomingMessage, res: ServerResponse, file: Asset, keep: boolean, headers: Record<string, string>): void {
  const takes = String(req.headers['accept-encoding'] ?? ''), way = file.br && /\bbr\b/.test(takes) ? 'br' : /\bgzip\b/.test(takes) ? 'gzip' : '', body = way === 'br' ? file.br! : way ? file.zip : file.body;
  res.writeHead(200, { ...headers, 'Content-Type': file.type, 'Content-Length': String(body.length), 'Cache-Control': keep ? 'private, max-age=31536000, immutable' : 'no-store', Vary: 'Accept-Encoding', ...(way ? { 'Content-Encoding': way } : {}) });
  res.end(body);
}
// What the door needs of a page. serve: false when it has no such file.
export interface Page { build(): Promise<void>; serve(req: IncomingMessage, res: ServerResponse, path: string, headers?: Record<string, string>): Promise<boolean>; version(): string }
export interface Listed { version: string; files: Record<string, { file: string; type: string; keep?: boolean }> }

export async function storedPage(dir: string): Promise<Page> {
  const list = JSON.parse(readFileSync(join(dir, 'page.json'), 'utf8')) as Listed, files = new Map(await Promise.all(Object.entries(list.files).map(async ([path, f]) => [path, { ...await asset(readFileSync(join(dir, f.file)), f.type), keep: f.keep === true }] as const)));
  if (!list.version || !files.has('/') || !files.has('/phone-sw.ts')) throw new Error('The phone page is not whole');
  return { build: async () => { /* it was made before */ }, version: () => list.version, serve: async (req, res, path, headers = {}) => { const f = files.get(path); if (f) give(req, res, f, f.keep, headers); return !!f; } };
}
