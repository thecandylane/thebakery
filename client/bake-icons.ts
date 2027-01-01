// The bakery's button icons: 10 x 10 pixels in the desk's 16 colours (icons.ts draws them). One look for the + menu, the chat bar, the panes and their tabs.
// heat(n, of) is an effort: bars of oven heat. mitt(risk) is a mode: the oven mitt, coloured by how much the agent may do on its own.
import { COLORS } from './icons.ts';

const ART: Record<string, string> = {
  agent: '..FFFFFF../.FFFFFFFF./FFFFFFFFFF/FFFFFFFFFF/.FF7FF7FF./..F7FF7F../..FFFFFF../..777777../..FFFFFF../..FFFFFF..',   // the baker's hat
  term: '7777777777/7000000007/70A0000007/700A000007/7000A00007/700A000007/70A00AAA07/7000000007/7777777777/..........',
  edit: 'FFFFFFF.CC/F99999FCC4/FFFFFFFEC./F999FFEE../FFFFFEE.../F99FEE..../FFF6EF..../F9999F..../FFFFFF..../..........',   // a recipe card and a pencil
  docs: '.FFFFFF.../.F9999FF../.FFFFFFFF./.F999999F./.FFFFFFFF./.F999999F./.FFFFFFFF./.F9999FFF./.FFFFFFFF./..........',   // a written page
  notes: 'EEEEEEEEE./E6666666E./EEEEEEEEE./E6666EEEE./EEEEEEEEE./E66666EEE./EEEEEEEEE./EEEEEE666./EEEEEE66../EEEEEE6...',   // a sticky note, its corner turned up
  sheets: 'FFFFFFFFF./F22F22F22./FFFFFFFFF./F22F99F99./FFFFFFFFF./F22F99F99./FFFFFFFFF./F22F99F99./FFFFFFFFF./..........',   // a baker's table of counts
  data: 'F......../F.....33../F.....33../F.....33../F..66.33../F..66.33../F..66.33../F..66.33../FFFFFFFFF/.........',   // loaves of three days, side by side
  boards: 'FFFFFFFFFF/F99FFFFFFF/F99F0FFFFF/FFFFF0FFFF/FFFFF0FFFF/FFFF000CCF/FFFFF0FCCF/FFFFFFFFFF/6666666666/..........',   // a way from one box to the next
  slides: 'FFFFFFFFFF/F00000000F/F0CCCC000F/F00000000F/F0AA00EE0F/F0AA0EEE0F/F00000000F/FFFFFFFFFF/....77..../..777777..',   // a board on its stand, the talk on it
  solids: '....BB..../..BBBBBB../BBBBBBBBBB/33BBBBBB11/3333BB1111/3333311111/3333311111/.33331111./...3311.../..........',   // a block, seen from its corner
  designs: '....CC..../....CC..../.DDDDDDDD./DDDDDDDDDD/DFDFFDDFDF/EFEEFFEEFE/EEEEEEEEEE/6666666666/EEEEEEEEEE/EEEEEEEEEE',   // a cake with its icing
  diff: 'FFFFFFFF../F000000FF./F00A0000F./F0AAA000F./F00A0000F./F0000000F./F0CCC000F./F0000000F./FFFFFFFFF./..........',
  web: '...6666.../.66EEEE66./.6E00EEE6./6EEEEEE0E6/6EE0EEEEE6/6E0EE00EE6/6EEEE00E66/.6EEEEEE../.66E0EE.../...666....',   // a cookie, bitten
  reopen: '...FFFF.../.FFFFFFFF./.FF....FF./F.......FF/FF..F...FF/FFFFF...FF/FFFF...FF./FFFFFFFFF./...FFFF.../..........',
  archive: '..666666../.6EEEEEE6./6EEEEEEEE6/6E6E6E6E66/6EEEEEEEE6/6666666666/6EEE77EEE6/6EEEEEEEE6/6666666666/..........',   // the bread box
  gear: '.EEEEEEEE./.E666666E./.EEEEEEEE./.E6666EEE./.EEEEEEEE./.E666666E./.EEEEEEEE./.E666EEEE./.EEEEEEEE./..........',   // a price list
  fast: '....C...../...CC...../...CCC.C../.C.CCCCC../.CCCECCCC./CCCEEECCC./CCEEFEECC./.CEFFFEC../..CEFEC.../...CCC....',   // the flame
  ultra: '.CCCCCCC../CCCCCCCCC./CCFFCCCCC./CC...7..../CC..777.../CC..7F7.../CC.FF7FF../CCFFFFFFF./CC.FFFFF../CCCCCCCCC.',   // the stand mixer
  run: 'FFFF....../FAAF....../FFFF....../.77......./.77FFFF.../.77FEEF.../...FFFF.../....77FFFF/....77FCCF/......FFFF',   // a workflow: one step after the other
  cog: '....77..../.77.77.77./.77777777./..77..77../777....777/777....777/..77..77../.77777777./.77.77.77./....77....',
  menu: '........../FFFFFFFFFF/FFFFFFFFFF/........../FFFFFFFFFF/FFFFFFFFFF/........../FFFFFFFFFF/FFFFFFFFFF/..........',
  plus: '....AA..../....AA..../....AA..../....AA..../AAAAAAAAAA/AAAAAAAAAA/....AA..../....AA..../....AA..../....AA....',
  image: 'FFFFFFFFFF/FBBBBBBEEF/FBBBBBBEEF/FBB2BBBBBF/FB222BB2BF/F22222222F/F22222222F/FFFFFFFFFF/........../..........',
  issue: '.EEEEEEEE./.E444444E./.EEEEEEEE./.E666666E./.EEEEEEEE./.E6666EEE./.EEEEEEEE./.E666666E./.EEEEEEEE./.E.EE.EE..',   // an order ticket
  file: '..F.FF.F../..FFFFFF../...6666.../..FFFFFF../.FFFFFFFF./.FF9999FF./.FF9999FF./.FFFFFFFF./.FFFFFFFF./..FFFFFF..',   // a flour sack
  mic: '...FFFF.../...F77F.../...FFFF.../...F77F.../.7.FFFF.7./.7.FFFF.7./..7....7../...7777.../....77..../..777777..',
  later: '..FFFFFF../.F777777F./F77700777F/F77700777F/F77700777F/F77700007F/F77700007F/F77777777F/.F777777F./..FFFFFF..',   // the oven timer
  compact: '....FF..../..FFFFFF../...FFFF.../....FF..../7777777777/7777777777/....FF..../...FFFF.../..FFFFFF../....FF....',   // a chat pressed shorter
  send: '....00..../...0000.../..000000../.00000000./000.00.000/....00..../....00..../....00..../....00..../....00....',
  stop: '........../.00000000./.00000000./.00000000./.00000000./.00000000./.00000000./.00000000./.00000000./..........',
  folder: '.EEEE...../EEEEEE..../EEEEEEEEEE/E66666666E/EEEEEEEEEE/EEEEEEEEEE/EEEEEEEEEE/EEEEEEEEEE/.EEEEEEEE./..........',
  save: 'BBBBBBBBB./BFFFFF99BB/BFFFFF99BB/BFFFFFBBBB/BBBBBBBBBB/BB777777BB/BB700007BB/BB777777BB/BBBBBBBBBB/..........',
  back: '....FF..../...FF...../..FF....../.FFFFFFFFF/.FFFFFFFFF/..FF....../...FF...../....FF..../........../..........',
  next: '....FF..../.....FF.../......FF../FFFFFFFFF./FFFFFFFFF./......FF../.....FF.../....FF..../........../..........',
  reload: '...FFFF.F./.FFFFFFFF./.FF...FFF./FF...FFFF./FF......../FF......FF/.FF....FF./.FFFFFFFF./...FFFF.../..........',
  find: '..FFFF..../.F....F.../F......F../F......F../F......F../.F....F.../..FFFFFF../......FFF./.......FFF/........FF',
  beside: 'FFFFFFFFFF/F999FEEEEF/F999FEEEEF/F999FEEEEF/F999FEEEEF/F999FEEEEF/F999FEEEEF/FFFFFFFFFF/........../..........',
  window: '...FFFFFFF/...F99999F/...FFFFFFF/FFFFF0000F/FEEEF0000F/FFFFF0000F/F000FFFFFF/F000F...../FFFFF...../..........',
  branch: '.AA...AA../AAAA.AAAA./.AA...AA../.77...77../.77..77.../.77777..../.77......./.AA......./AAAA....../.AA.......',
  closex: '........../.FF....FF./.FFF..FFF./..FFFFFF../...FFFF.../...FFFF.../..FFFFFF../.FFF..FFF./.FF....FF./..........',
  lock: '...EEEE.../..EE..EE../..EE..EE../.EEEEEEEE./.EEEEEEEE./.EEE00EEE./.EEE00EEE./.EEEEEEEE./.EEEEEEEE./..........',
  open: '...7777.../..77..77../..77....../.77777777./.77777777./.77700777./.77700777./.77777777./.77777777./..........',
  copy: 'FFFFFF..../F6666F..../FFFFFFFFF./F66F6666F./FFFFFFFFF./F66F6666F./FFFFFFFFF./...F6666F./...FFFFFF./..........',
  rewind: '........../....F....F/...FF...FF/..FFF..FFF/.FFFF.FFFF/.FFFF.FFFF/..FFF..FFF/...FF...FF/....F....F/..........',
  halt: '..CCCCCC../.CCCCCCCC./CCCCCCCCCC/CCFFFFFFCC/CCFFFFFFCC/CCFFFFFFCC/CCCCCCCCCC/.CCCCCCCC./..CCCCCC../..........',
  services: '7777777777/7C7E7A7777/7777777777/7000000007/70CCCCCC07/70C6EE6C07/70CCEECC07/7000000007/7777777777/.77....77.',   // what bakes in a space
  play: '..AA....../..AAAA..../..AAAAAA../..AAAAAAAA/..AAAAAAAA/..AAAAAA../..AAAA..../..AA....../........../..........',
  world: '...9999.../.99922999./.99222299./9922222999/9929229999/9999299229/9999992229/.99999229./.99999999./...9999...',   // seen from afar: the machines
  box: '..666666../.6EEEEEE6./6EEEEEEEE6/6E6E6E6E66/6EEEEEEEE6/6666666666/6EEE77EEE6/6EEEEEEEE6/6666666666/..........',
  lab: '..777777../...7..7.../...7..7.../...7..7.../..7....7../..7BBBB7../.7BB9BBB7./7BBBBB9BB7/7BB9BBBBB7/.77777777.',   // a flask
  // the programs, each by its own mark
  claude: '....C...../.C..C..C../..C.C.C.../...CCC..../CCCCCCCCC./...CCC..../..C.C.C.../.C..C..C../....C...../..........',
  codex: '...FFFF.../.FFF..FFF./.F..FF..F./FF.F..F.FF/F.F....F.F/F.F....F.F/FF.F..F.FF/.F..FF..F./.FFF..FFF./...FFFF...',
  grok: '...FFF...F/.FF...F.F./.F.....F../F.....F.F./F....F..F./F...F...F./.F.F...F../.FF...FF../F..FFF..../..........',
  omp: '........../.DDDDDDDDD/DDDDDDDDD./D.DD..DD../..DD..DD../..DD..DD../..DD..DD../..DD..DD.D/.DDD..DDD./..........',
  gemini: '....BB..../....BB..../...BBBB.../..BB99BB../BBB9999BBB/BBB9999BBB/..BB99BB../...BBBB.../....BB..../....BB....',
};
ART.antigravity = ART.agy = ART.gemini!;   // Gemini's runtime id in Paseo, and its command
const NS = 'http://www.w3.org/2000/svg';
function draw(art: string, scale: number): SVGSVGElement {
  const rows = art.split('/'), svg = document.createElementNS(NS, 'svg'), w = Math.max(...rows.map((r) => r.length));
  for (const [k, v] of Object.entries({ width: w * scale, height: rows.length * scale, viewBox: `0 0 ${w} ${rows.length}`, 'shape-rendering': 'crispEdges', 'aria-hidden': 'true', class: 'bk' })) svg.setAttribute(k, String(v));
  rows.forEach((row, y) => { for (const run of row.matchAll(/([0-9A-F])\1*/g)) { const r = document.createElementNS(NS, 'rect'); for (const [k, v] of Object.entries({ x: run.index, y, width: run[0].length, height: 1, fill: COLORS[parseInt(run[1]!, 16)]! })) r.setAttribute(k, String(v)); svg.append(r); } });
  return svg;
}
// The button of a side, of the desk or of a space: the same drawing for both, mirrored for the left.
export function sideArt(left: boolean, on: boolean, scale = 2): SVGSVGElement {   // kept out of ART: the phone's page, which has no such button, then does not carry it
  const a = on ? 'FFFFFFFFFF/F1111FBBBF/F1111FBBBF/F1111FBBBF/F1111FBBBF/F1111FBBBF/F1111FBBBF/F1111FBBBF/FFFFFFFFFF/..........'
    : 'FFFFFFFFFF/F1111F...F/F1111F...F/F1111F...F/F1111F...F/F1111F...F/F1111F...F/F1111F...F/FFFFFFFFFF/..........';
  return draw(left ? a.split('/').map((r) => [...r].reverse().join('')).join('/') : a, scale);
}
export const bake = (name: string, scale = 2): SVGSVGElement => draw(ART[name] ?? ART.agent!, scale);
export const artOf = (name: string): string => (hasBake(name) ? ART[name]! : ART.agent!);   // the grid itself, for who draws it on a canvas (marks.ts)
export const hasBake = (name: string): boolean => Object.hasOwn(ART, name);

// n of `of` bars are lit, from yellow to red; at most five bars are drawn, so a longer scale is rounded onto them.
export function heat(n: number, of: number, scale = 2): SVGSVGElement {
  const lit = of <= 5 ? n : Math.max(n > 0 ? 1 : 0, Math.round((n / of) * 5)), bars = Math.max(1, Math.min(5, of)), col = ['E', 'E', '6', 'C', '4'];
  const rows = Array.from({ length: 10 }, (_, y) => Array.from({ length: bars }, (_b, i) => { const tall = 2 + Math.round((i * 8) / Math.max(1, bars - 1)); return (y >= 10 - tall ? (i < lit ? (bars < 3 ? 'E' : col[Math.round((i * 4) / Math.max(1, bars - 1))]!) : '8') : '.') + (i < bars - 1 ? '.' : ''); }).join(''));
  return draw(rows.join('/'), scale);
}
const MITT = '..XXXX..../.XXXXXX.../.XXXXXX.XX/.XXXXXXXXX/.XXXXXXXX./.XXXXXXX../.XXXXXX.../.FFFFFF.../.F7F7FF.../.FFFFFF...';
// How much a mode lets the agent do on its own: it only plans or asks, it edits, or nothing holds it.
export const riskOf = (mode: string): '9' | 'A' | 'E' | 'C' => (/bypass|full|dontask|yolo/i.test(mode) ? 'C' : /plan|read/i.test(mode) ? '9' : /^(auto|accept|write|edit)/i.test(mode) ? 'E' : 'A');
export const mitt = (mode: string, scale = 2): SVGSVGElement => draw(MITT.replaceAll('X', riskOf(mode)), scale);
