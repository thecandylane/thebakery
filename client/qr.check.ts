// node --test client/qr.check.ts: the code is read back by a reader that is not ours, macOS's own (Core Image), for each size there is.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { qr } from './qr.ts';

// a BMP of one byte a pixel: the least a picture can be
function bmp(m: boolean[][], px = 6): Buffer {
  const n = (m.length + 8) * px, wide = Math.ceil(n / 4) * 4, head = Buffer.alloc(54 + 1024), body = Buffer.alloc(wide * n, 255);
  head.write('BM'); head.writeUInt32LE(head.length + body.length, 2); head.writeUInt32LE(head.length, 10); head.writeUInt32LE(40, 14); head.writeInt32LE(n, 18); head.writeInt32LE(-n, 22); head.writeUInt16LE(1, 26); head.writeUInt16LE(8, 28); head.writeUInt32LE(body.length, 34); head.writeUInt32LE(256, 46);
  for (let i = 0; i < 256; i++) head.fill(i, 54 + i * 4, 57 + i * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[Math.floor(y / px) - 4]?.[Math.floor(x / px) - 4]) body[y * wide + x] = 0;
  return Buffer.concat([head, body]);
}
const texts = [1, 17, 18, 32, 33, 53, 54, 78, 79, 106, 107, 134].map((n) => 'https://mac.tail1234.ts.net:47912/abcdefghijklmnopqrstuvwxyz0123456789-'.repeat(3).slice(0, n)).concat('https://macbook-pro.tail1a2b3c.ts.net:47912/', 'Grüße 1');

test('a reader reads what was written, at every size', { skip: process.platform !== 'darwin' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'qr-'));
  try {
    texts.forEach((t, i) => writeFileSync(join(dir, `${i}.bmp`), bmp(qr(t))));
    const js = `ObjC.import('CoreImage'); ObjC.import('Foundation'); const d = $.CIDetector.detectorOfTypeContextOptions('CIDetectorTypeQRCode', $(), $({ CIDetectorAccuracy: 'CIDetectorAccuracyHigh' }));
      JSON.stringify([...Array(${texts.length}).keys()].map((i) => { const f = d.featuresInImage($.CIImage.imageWithContentsOfURL($.NSURL.fileURLWithPath('${dir}/' + i + '.bmp'))); return f.count ? ObjC.unwrap(f.objectAtIndex(0).messageString) : ''; }))`;
    assert.deepEqual(JSON.parse(execFileSync('osascript', ['-l', 'JavaScript', '-e', js], { encoding: 'utf8', timeout: 30000 })), texts);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('one that is too long is refused, not cut', () => { assert.throws(() => qr('x'.repeat(135)), /too long/); assert.equal(qr('x').length, 21); assert.equal(qr('x'.repeat(134)).length, 41); });
