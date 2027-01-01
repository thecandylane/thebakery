// A file is what its first bytes say it is, whatever its name or its sender says.
const text = (b: Buffer, from: number, to: number) => b.subarray(from, to).toString('latin1');
// Where the <svg> of an .svg file begins, or -1. Drawing programs put comments and a doctype before it. One comment ends at its first -->, so there is one way to read them, however many there are.
export const svgAt = (s: string): number => { const m = /^\ufeff?\s*(?:<\?xml[^>]*>\s*)?(?:<!--(?:(?!-->)[\s\S])*-->\s*)*(?:<!DOCTYPE[^>[]*>\s*)?(?:<!--(?:(?!-->)[\s\S])*-->\s*)*(?=<svg[\s>])/.exec(s); return m ? m[0].length : -1; };
// Pictures only: what stands in an <img>.
export const pictureKind = (b: Buffer): string => (text(b, 0, 4) === '\x89PNG' ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : text(b, 0, 4) === 'GIF8' ? 'image/gif' : text(b, 0, 4) === 'RIFF' && text(b, 8, 12) === 'WEBP' ? 'image/webp' : svgAt(b.subarray(0, 2000).toString()) >= 0 ? 'image/svg+xml' : '');
// An mp3 with no tag begins with a frame: layer III, and a version, a bit rate and a sample rate that exist. The marks of a UTF-16 text (FF FE) and of an AAC file (FF F1) are none.
const frame = (b: Buffer) => b.length > 3 && b[0] === 0xff && (b[1]! & 0xe6) === 0xe2 && (b[1]! & 0x18) !== 0x08 && b[2]! >> 4 > 0 && b[2]! >> 4 < 15 && (b[2]! & 0x0c) !== 0x0c;
// Pictures, and sounds, videos and pdf files too. Its first HEAD bytes are enough.
export const HEAD = 4096;
export function kindOf(b: Buffer): string {
  const four = text(b, 0, 4), brand = text(b, 4, 8) === 'ftyp' ? text(b, 8, 12) : '';
  if (four === 'RIFF' && text(b, 8, 12) === 'WAVE') return 'audio/wav';
  if (text(b, 0, 3) === 'ID3' || frame(b)) return 'audio/mpeg';
  if (/^M4[AB] $/.test(brand)) return 'audio/mp4';
  if (/^(iso[m2-9]|mp4[12]|avc1|M4V |MSNV|dash)$/.test(brand)) return 'video/mp4';
  if (four === 'OggS') return text(b, 0, HEAD).includes('\x80theora') ? 'video/ogg' : 'audio/ogg';
  if (four === 'fLaC') return 'audio/flac';
  if (four === '\x1aE\xdf\xa3') { const s = text(b, 0, HEAD); return !s.slice(0, 64).includes('webm') ? '' : /A_(OPUS|VORBIS)/.test(s) && !/V_(VP|AV)/.test(s) ? 'audio/webm' : 'video/webm'; }
  if (text(b, 0, 5) === '%PDF-') return 'application/pdf';
  return pictureKind(b);
}
// The policy of every picture: one that holds a script (svg) runs nothing and loads nothing, also when it is opened by itself.
export const PICTURE_POLICY = "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:";
