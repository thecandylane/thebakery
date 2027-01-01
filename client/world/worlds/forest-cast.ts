// Glow forest, the drawn ones. Pictures only; who they are and what they do is in forest.ts. Many carry a little of the light the plants have: spots, a tail, a rim.
import { art as sky, pal as skyPal } from './islands-cast.ts';
import { bird, flat, four, pic, rim, type Rows } from './islands-kit.ts';

type Pal = Record<string, string>;
const K = '#05060C', art: Record<string, Rows[]> = {}, pal: Record<string, Pal> = {};
const add = (name: string, f: Record<string, Rows[]>, p: Pal) => { Object.assign(art, flat(name, f)); pal[name] = { k: K, ...p }; };
const same = (name: string, from: string, p: Pal) => { for (const [k, v] of Object.entries(sky)) if (k === from || k.startsWith(from + '.')) art[name + k.slice(from.length)] = v; pal[name] = { k: K, ...p }; };   // the same shape in the colours of this wood

// ---- the deer
const DEER = `
  .bbbbbbbbbbbbb..
  bbblbblbblbbbbbb
  bbbbblbblbblbbbb
  bbbbbbbbbbbbbbbb
  dbbbbbbbbbbbbbbb
  .ddwwwwwwwwwbbd.
  ..wwww....wwww..`, HEAD = `
  ..b..b..
  ..bb.bb.
  ...bbbb.
  ...bbebb
  ...bbbbn
  ..bbbbb.
  .bbbb...
  .bbbb...
  bbbb....
  bbbb....`;
add('doe', four({ body: DEER, head: HEAD, up: [12, -8], down: [15, 2], lie: [12, -7], legs: [1, 3, 12, 14], len: 9, leg: 'b', far: 'd', hoof: 'k', stride: 3, tail: `
  bb
  bw
  .w`, tailAt: [-2, 0], lid: 'd' }), { b: '#9A6A54', d: '#5E3E48', l: '#A9F0D0', w: '#E9D6C4', e: '#C6FBDD', n: '#1B1220' });
add('fawn', four({ body: `
  .bbbbbbb.
  bblblbbbb
  bbblblbbb
  .dbbbbbd.`, head: `
  b..b..
  .bbbb.
  .bbebb
  .bbbbn
  .bbb..
  bbb...`, up: [6, -5], down: [8, 1], lie: [6, -3], legs: [0, 1, 7, 8], len: 7, leg: 'b', far: 'd', hoof: 'k', tail: `w`, tailAt: [-1, 0], lid: 'd' }), { b: '#C08A64', d: '#7A5050', l: '#D8FFE8', w: '#F4E6D6', e: '#C6FBDD', n: '#1B1220' });
add('stag', four({ body: `
  ..bbbbbbbbbbbbbbb..
  bbbbbbbbbbbbbbbbbbb
  bbbbbbbbbbbbbbbbbbb
  bbbbbbbbbbbbbbbbbbb
  bbbbbbbbbbbbbbbbbbb
  dbbbbbbbbbbbbbbbbbd
  .ddddbbbbbbbbbbdd..
  ...ddd....dddddd...`, head: `
  .h....h......h...
  .h.h..h...h.h....
  .hh...h.h.h.h....
  ..hh..h.h.hhh....
  ...hh.hh..hh.....
  ....hhh..hh......
  .....h..hh.......
  ......bbb.b......
  .....bbbbb.......
  ......bbebbb.....
  ......bbbbbbn....
  .....bbbbbb......
  ....bbbbb........
  ...bbbbb.........
  ..bbbbbb.........
  ..bbbbbb.........`, up: [12, -14], down: [15, -4], lie: [12, -12], legs: [1, 4, 14, 17], len: 11, leg: 'b', far: 'd', hoof: 'k', thick: 2, stride: 4, tail: `
  bb
  .w`, tailAt: [-1, 0], lid: 'd' }), { b: '#7E5850', d: '#48313F', h: '#A9F0D0', w: '#E9D6C4', e: '#C6FBDD', n: '#1B1220' });

// ---- of the ground
same('fox', 'fox', { b: '#D9622F', d: '#7A2C2C', l: '#9FF0D0', k: '#3A1C2A', q: K, e: '#FFE9A0', n: '#05060C' });
same('hare', 'rabbit', { b: '#8E7F92', g: '#5E5068', l: '#DCE9E4', p: '#C98A9A', e: '#05060C', n: '#E89AAE' });
same('squirrel', 'squirrel', { b: '#B5543A', d: '#7E3338', l: '#F2D9C0', e: '#05060C', n: '#05060C', y: '#FFB24A' });
const MOUSE: Record<string, Rows[]> = { '': [rim(pic(`
  .....bb.
  ..bbbbpe
  t.bbbbbn
  .t.g..g.`)), rim(pic(`
  .....bb.
  ..bbbbpe
  .tbbbbbn
  t...gg..`))], eat: [rim(pic(`
  ..bb..
  .bbpe.
  .bbbbn
  tbbbgy`))], sleep: [rim(pic(`
  .bbbb..
  bbbbbbn
  .ttttt.`))] };
add('mouse', MOUSE, { b: '#A08E9C', g: '#6E5C70', p: '#F0A0AC', t: '#C9808C', e: '#05060C', n: '#F0A0AC', y: '#FFD88A' });
same('hedgehog', 'hedgehog', { b: '#5A4450', s: '#C9B49C', l: '#EBCDB0', g: '#7E6270', e: '#05060C', n: '#05060C' });
same('butterfly', 'butterfly', { a: '#5FA8F2', b: '#E6F4FF', k: '#1B1220' });
same('duck', 'duck', { b: '#7A6470', l: '#C9C2C4', n: '#1C8478', w: '#E9E6E0', s: '#4F6FC2', t: '#35283E', o: '#E8A03C', e: '#05060C' });
add('bat', { '': [pic(`
  k.........k
  kk..k.k..kk
  kkkkkkkkkkk
  .kkkeke.kk.
  ....kkk....`), pic(`
  ....k.k....
  .kkkkkkkkk.
  kkkkekekkkk
  k.k.kkk.k.k
  ...........`), pic(`
  ....k.k....
  ...kkkkk...
  .kkkekekkk.
  kkk.kkk.kkk
  k.........k`), pic(`
  ....k.k....
  .kkkkkkkkk.
  kkkkekekkkk
  k.k.kkk.k.k
  ...........`)] }, { k: '#7A5AA8', e: '#FFC4DC' });
same('raven', 'crow', { k: '#1C2038', b: '#4A5A8C', g: '#7E8AA6', e: '#C6FBDD' });
same('owl', 'owl', { b: '#D9CDBE', d: '#8E7E86', l: '#FFF6E6', y: '#E8A03C', e: '#1B1220' });
add('badger', four({ body: `
  ..gggggggggg...
  .ggggggggggggg.
  ggglggglggglggg
  gggggggggggggggg
  gkkkkkkkkkkkkkk.
  .kkkkkkkkkkkkk..`, head: `
  .b..b...
  wwkwwb..
  wwkkwwww
  wwwkekwn
  .wwwwww.`, up: [13, 0], down: [14, 3], lie: [13, 1], legs: [2, 3, 12, 13], len: 3, leg: 'k', far: 'k', thick: 2, tail: `
  gg
  gg`, tailAt: [-2, 1], lid: 'k', line: 'q' }), { g: '#8A8794', l: '#B9B9C4', k: '#2A2430', b: '#2A2430', w: '#F2EEE8', q: K, e: '#FFE29A', n: '#05060C' });
add('boar', four({ body: `
  ...mmmmmmmmm....
  .bmbbmbbmbbmmm..
  bbbbbbbbbbbbbbbb
  bbbbbbbbbbbbbbbb
  bbbbbbbbbbbbbbbb
  bbbbbbbbbbbbbbbb
  .ddbbbbbbbbbddd.
  ..dddddddddddd..`, head: `
  ..m.m....
  .mbbb....
  mbbbbb...
  bbbbebbb.
  bbbbbbbbb
  bbbbbbwpp
  .bbbbww..
  ..ddd....`, up: [13, 0], down: [14, 4], lie: [13, 1], legs: [2, 4, 12, 14], len: 5, leg: 'd', far: 'k', tail: `
  b.
  .b`, tailAt: [-2, 2], lid: 'd' }), { b: '#6A4E54', d: '#40303E', m: '#3E2C38', w: '#F2E9D6', p: '#C98A8E', e: '#FFB24A' });
add('piglet', four({ body: `
  .bbbbbb.
  llllllll
  bbbbbbbb
  .llllll.`, head: `
  .b.b.
  bbbbb
  bbebp
  .bbb.`, up: [6, -1], down: [7, 1], lie: [6, 0], legs: [1, 2, 6, 7], len: 3, leg: 'd', far: 'd', tail: 'b', tailAt: [-1, 0], lid: 'd' }), { b: '#B57A56', l: '#F0D0A0', d: '#6E4648', p: '#E89AA0', e: '#05060C' });
add('wolf', four({ body: `
  .bbbbbbbbbbbb..
  bbbbbbbbbbbbbbb
  bbbbbbbbbbbbbbb
  dbbbbbbbbbbbbbb
  .dlll...dbbbbl.`, head: `
  ..b..b....
  .bb.bb....
  .bbbbbb...
  bbbbebbbb.
  bbblllllbn
  bbblllll..
  .bbb......`, up: [12, -4], down: [13, 2], lie: [12, 0], legs: [1, 3, 12, 14], len: 7, leg: 'b', far: 'd', stride: 3, tail: `
  ..bb
  .bbb
  bbb.
  bb..
  l...`, tailAt: [-4, 0], lid: 'd' }), { b: '#5C6A8A', d: '#333E5C', l: '#A9B9CE', e: '#C6FBDD', n: '#05060C' });
add('marten', four({ body: `
  .bbbbbbbbbbb..
  bbbbbbbbbbbbbb
  .bbbbbbbbbbyy.`, head: `
  .b.b..
  .bbbb.
  bbbebb
  yybbbn
  yyy...`, up: [11, -3], down: [12, 0], lie: [11, -1], legs: [1, 2, 10, 11], len: 3, leg: 'd', far: 'd', tail: `
  bb.....
  dbbb...
  .dbbbbb
  ...bbbb`, tailAt: [-6, -2], lid: 'd' }), { b: '#8E5638', d: '#54303A', y: '#FFE0A0', e: '#05060C', n: '#05060C' });
add('otter', four({ body: `
  .bbbbbbbbbbbbb.
  bbbbbbbbbbbbbbb
  .bbbbbbbbbblll.
  ..ddd...ddd....`, head: `
  .bb...
  bbbbb.
  bbebbn
  lllll.
  lll...`, up: [12, -3], down: [13, 0], lie: [12, 0], legs: [2, 3, 11, 12], len: 2, leg: 'd', far: 'd', tail: `
  dd....
  .dbbbb
  ...bbb`, tailAt: [-5, 0], lid: 'd' }), { b: '#8A6250', d: '#54383E', l: '#E9D3BC', e: '#05060C', n: '#05060C' });

// ---- of the wet
add('frog', { '': [rim(pic(`
  ......ee..
  .....bebb.
  ...bbbbbbb
  .bblbbbwww
  bbbbbbwww.
  bbbbbbbb..
  .bbb.bb...`))], hop: [rim(pic(`
  ..........ee.
  .........bebb
  .......bbbbbb
  ....bblbbwww.
  ..bbbbbbwwbb.
  .bbb.bb....bb
  bbb..........
  b............`))], croak: [rim(pic(`
  ......ee...
  .....bebb..
  ...bbbbbbb.
  .bblbbbwwww
  bbbbbbwwwww
  bbbbbbbwwww
  .bbb.bb.ww.`))] }, { b: '#3FB06A', l: '#A8F08A', w: '#F2F6C8', e: '#FFE29A' });
add('toad', { '': [rim(pic(`
  ......ee...
  ...bbbebb..
  .bblbbbbbbb
  bbbbblbbwww
  blbbbbbwww.
  bbbblbbbb..
  .bbb..bb...`))], hop: [rim(pic(`
  ........ee.
  ....bbbbebb
  ..bblbbbbbb
  .bbbbblbww.
  bbblbbb.bb.
  bbb.......b`))], croak: [rim(pic(`
  ......ee...
  ...bbbebb..
  .bblbbbbbbb
  bbbbblbwwww
  blbbbbwwwww
  bbbblbbwwww
  .bbb..bbww.`))] }, { b: '#8A6A4E', l: '#C9A46A', w: '#EBD8B0', e: '#FFB24A' });
add('newt', { '': [rim(pic(`
  .....llllllllllll...
  .bbbbbbbbbbbbbbbbbb.
  bb.obobobobobobbbebb
  .....bb.....bb.oooo.`)), rim(pic(`
  .....llllllllllll...
  bbbbbbbbbbbbbbbbbbb.
  ...obobobobobobbbebb
  ......bb...bb..oooo.`))] }, { b: '#2F6FA8', l: '#7CE8BE', o: '#FF9A5A', e: '#FFE29A' });
add('minnow', { '': [pic(`
  f.ssss.
  ffsssse
  f.lll..`), pic(`
  .fssss.
  .fsssse
  .flll..`)] }, { s: '#7CE8BE', l: '#C6FBDD', f: '#35B79A', e: '#05060C' });
add('heron', bird({ body: `
  ................kk.....
  ...........ww..wwwe....
  gg......bbbbwwwwwwwyyyy
  rrrrbbbbbbbbbb.........
  .rrrrrbbbbbbb..........`, wing: { span: 15, chord: 7, sweep: 4, main: 'b', tip: 'g', far: 'g' }, at: [10, 3], sit: `
  .......kkk......
  ......k.wweyyyyy
  ........ww......
  .......ww.......
  ......ww........
  ......ww........
  .......www......
  ...bbbbbww......
  .bbbbbbbbw......
  bbbgbbbbbw......
  gggbbbbbb.......
  gg..bbb.........`, eat: `
  ................
  ................
  ................
  ................
  ................
  ................
  ................
  ...bbbbbb.......
  .bbbbbbbwww.....
  bbbgbbbb..ww....
  gggbbbbb...wk...
  gg..bbb.....we..
  .............yy.
  ..............yy`, legs: [5, 7, 9], leg: 'r', lid: 'k' }), { b: '#8FA3C4', g: '#46557E', w: '#EDF2F6', k: '#1C2440', y: '#FFB24A', r: '#C98A5A', e: '#FFE29A' });

// ---- small birds
const small = (name: string, p: Pal) => add(name, bird({ body: `
  ........bb..
  d.....bbbeb.
  ddbbbbbbbcco
  .dbbbbbccc..
  ....cccc....`, wing: { span: 6, chord: 4, sweep: 3, main: 'b', tip: 'd', far: 'd' }, at: [6, 2], sit: `
  .....bbb.
  .....bebo
  ....bbcc.
  ..bbbccc.
  .bddbccc.
  ddd.cc...`, eat: `
  .........
  .........
  ..bbbb...
  .bddbbbb.
  ddd.cccbe
  dd...cc.o`, legs: [5, 6, 1], leg: 'o', lid: 'd' }), p);
small('robin', { b: '#7A6252', d: '#4A3A40', c: '#F2703D', o: '#E8A03C', e: '#05060C' }); small('tit', { b: '#4F7FC2', d: '#2A3E78', c: '#FFE078', o: '#C9C2C4', e: '#05060C' });
add('woodpecker', { ...bird({ body: `
  ..........rrr..
  d.......kkkkeo.
  ddkwkwkwkkwwooo
  .dkkkkkkwww....
  ....wwwww......`, wing: { span: 8, chord: 5, sweep: 3, main: 'k', tip: 'w', far: 'k' }, at: [8, 2], sit: `
  ..rrr...
  ..kkeoo.
  ..wwk...
  .kkww...
  .kwkw...
  kkkkw...
  kwkw....
  kkk.....
  kk......`, lid: 'k', line: false }), peck: [pic(`
  ..rrr...
  ..kkeoo.
  ..wwk...
  .kkww...
  .kwkw...
  kkkkw...
  kwkw....
  kkk.....
  kk......`), pic(`
  ...rrr..
  ...kkeoo
  ..wwwk..
  .kkww...
  .kwkw...
  kkkkw...
  kwkw....
  kkk.....
  kk......`)] }, { k: '#23264A', d: '#141730', w: '#EDF2F6', r: '#F0405A', o: '#C9C2C4', e: '#FFE29A' });

// ---- the smallest
add('stagbeetle', { '': [0, 1].map((f) => rim(pic(`
  ..............m..m.
  .............m..m..
  ...bbbbbbb..mm.mm..
  ..blbbbbbbbhhhmm...
  .bbblbbbbbbhhhh....
  .bbbbbbbbbbhhh.....
  ${f ? '..k..k...k...k.....' : '...k...k..k..k.....'}
  ${f ? '.k...k....k...k....' : '...k..k....k..k....'}`))), rear: [rim(pic(`
  ..............m.m...
  .............m..m...
  ............mm.mm...
  ...........hhhmm....
  .......bbbbhhhh.....
  .....bbbbbbbhh..k...
  ..bbblbbbbbbb..k....
  .bbbbblbbbbb.k......
  .bbbbbbbb..k..k.....
  ..k..k..k...........`))] }, { b: '#7A3A28', l: '#E88A4A', h: '#4A2028', m: '#C9603A', k: '#1B0F18' });
add('beetle', { '': [0, 1].map((f) => rim(pic(`
  ......bbbbbbbb.......
  ....bblllbbbbbbb.....
  ...bbllbbbbbbbbbb....
  ..bbbbbbbbbbbbbbbhh..
  ..bbbbbbbbbbbbbbhheh.
  ..dbbbbbbbbbbbbbhhhh.
  ...ddddddddddddd.a.a.
  ${f ? '...k...k....k....k...' : '....k...k..k....k....'}
  ${f ? '..k....k...k.....k...' : '....k....k.k.....k...'}`))) }, { b: '#1C8478', l: '#C6FBDD', d: '#0F3A44', h: '#35283E', e: '#FFE29A', a: '#7CE8BE', k: '#1B1220' });   // the one that draws the carts
add('snail', { '': [0, 1].map((f) => rim(pic(`
  ....ssss......e.e
  ...sttsss.....b.b
  ..stssttss....bb.
  ..stsstsss...bbb.
  ..sttttsss..bbbb.
  ...ssssss.bbbbb..
  ${f ? '.bbbbbbbbbbbbbb..' : 'bbbbbbbbbbbbbbb..'}`))), sleep: [rim(pic(`
  ....ssss..
  ...sttsss.
  ..stssttss
  ..stsstsss
  ..sttttsss
  ...ssssss.
  ..bbbbbb..`))] }, { s: '#C845A0', t: '#FFC4DC', b: '#E9D9C2', e: '#F2F6C8' });
add('caterpillar', { '': [rim(pic(`
  .............aa
  .gg.yy.gg.yygg.
  gggyyygggyyyeg.
  gggyyygggyyygg.
  .k..k..k..k....`)), rim(pic(`
  .....gg......aa
  ....ggyy..yygg.
  .gg.yygg.yyyeg.
  gggyy..gggyygg.
  .k..k...k..k...`))] }, { g: '#7CE86A', y: '#F2F08A', a: '#FF7FBC', e: '#05060C', k: '#2E5A3A' });
add('ant', { '': [pic(`
  .bb.bb.
  bbbbbbb
  .k.k.k.`), pic(`
  .bb.bb.
  bbbbbbb
  k.k.k..`)], leaf: [pic(`
  .ggg...
  ggggg..
  .bggbb.
  bbbbbbb
  .k.k.k.`), pic(`
  .ggg...
  ggggg..
  .bggbb.
  bbbbbbb
  k.k.k..`)] }, { b: '#D9603A', k: '#8A3A30', g: '#7CE8BE' });
add('spider', { '': [pic(`
  k.k...k.k
  .k.kkk.k.
  k.kbbbk.k
  .kkbrbkk.
  k.kbbbk.k
  .k.kek.k.
  k.k...k.k`), pic(`
  .k.k.k.k.
  k..kkk..k
  .kkbbbkk.
  k.kbrbk.k
  .kkbbbkk.
  k..kek..k
  .k.k.k.k.`)] }, { k: '#9A86B8', b: '#C9B4E0', r: '#F0405A', e: '#FFE29A' });
add('ladybird', { '': [pic(`
  .rrkr.
  rkrrrh
  rrrkrh
  .k..k.`), pic(`
  .rrkr.
  rkrrrh
  rrrkrh
  k..k..`)] }, { r: '#F0405A', k: '#1B0F18', h: '#35283E' });
const flit = (name: string, a: string, b: string, p: Pal, c = b) => add(name, { '': [pic(a), pic(b), pic(c), pic(b)] }, p);
flit('moth', `
  a...a
  abkba
  .aka.`, `
  .....
  .aka.
  .bkb.`, { a: '#FFC4DC', b: '#F27FBC', k: '#6E5470' });
flit('firefly', `
  .w.
  kkl
  ..l`, `
  ...
  kkl
  ..l`, { k: '#5A4A40', w: '#8E9AA6', l: '#FFF3A0' });
flit('luna', `
  aa.....aa
  aaca.acaa
  .aaakaaa.
  ..aakaa..
  ..aa.aa..
  ..a...a..
  ..aa.aa..`, `
  .........
  .aa...aa.
  .acakaca.
  ..aakaa..
  ..aa.aa..
  ..a...a..
  ..a...a..`, { a: '#A9F0D0', c: '#FF9AD0', k: '#FFF6E6' }, `
  .........
  ..a...a..
  ..aakaa..
  ..caka c..
  ..aa.aa..
  ...a.a...
  ...a.a...`.replace('caka c', 'cakac'));
flit('dragonfly', `
  ...w.w...
  ....ww...
  tttttttee
  ....ww...`, `
  .........
  ...wwww..
  tttttttee
  ...w.w...`, { t: '#5FA8FF', e: '#FF7FBC', w: '#C6FBDD' });
add('wisp', { '': [pic(`
  ....a....
  ...aa....
  ..abb.a..
  .abbbaa..
  .abwwba..
  abwwwwba.
  abwewewba
  abwwwwwba
  .abwwwba.
  ..aabaa..`), pic(`
  .....a...
  ....aa...
  .a.abba..
  .aabbba..
  .abwwba..
  .abwwwwba
  abwewewba
  abwwwwwba
  .abwwwba.
  ..aabaa..`)] }, { a: '#1C8478', b: '#35B79A', w: '#C6FBDD', e: '#0B0F1C' });   // a light that wanders and looks at you

// ---- the one on the desk: a small beetle seen from above would be a lamp bug; here a snail with a lantern would be too slow, so it is a glowing mouse of the post
add('courier', MOUSE, { b: '#F2E6D8', g: '#A89AA6', p: '#FF9AD0', t: '#F0A0C0', e: '#05060C', n: '#FF7FBC', y: '#FFD88A' });

// ---- what carries the small folk
add('beetlecart', { '': [0, 1].map((f) => rim(pic(`
  ...oo..rr..oo..tt.......
  ..oooorrrroooottt.......
  bbbbbbbbbbbbbbbbbbb.....
  dbbbbbbbbbbbbbbbbbbhhhhh
  .ddddwwwdddddwwwdd......
  ....w${f ? '.w.' : 'w.w'}w...w${f ? 'w.w' : '.w.'}w......
  ....w${f ? 'www' : '.w.'}w...w${f ? '.w.' : 'www'}w......
  .....www.....www........`))) }, { o: '#FFB24A', r: '#F0405A', t: '#7CE8BE', b: '#8A5A3E', d: '#4F3B4E', w: '#C9A46A', h: '#6E5470' });
add('leafboat', { '': [rim(pic(`
  gg....................gg
  lggg................gggl
  .llggggggggggggggggggll.
  ..lllggglllggglllgggll..
  ....llllllllllllllll....`))] }, { g: '#35B79A', l: '#1C6E60' });
add('acorn', { '': [rim(pic(`
  ......r......
  ......r......
  ....ccccc....
  ..ccdcdcdcc..
  .cdcdcdcdcdc.
  .ccccccccccc.
  ..yyyyyyyyy..
  ..y.......y..
  ..y.......y..
  ..y.......y..
  ..bbbbbbbbb..
  ..ybbbbbbby..
  ...ybbbbby...
  .....yyy.....`))] }, { r: '#C9A46A', c: '#7A4E36', d: '#4F3038', y: '#D99A4A', b: '#A86E3A' });
add('seed', { '': [pic(`
  .w.w.w.
  ..www..
  w.www.w
  ...s...
  ...s...
  ...b...`), pic(`
  w..w..w
  .wwwww.
  ...w...
  ...s...
  ..s....
  ..b....`)] }, { w: '#E9F6F2', s: '#8FA3A6', b: '#C9A46A' });
// ---- what is carried: bread and flour as on the islands, and what grows here
for (const k of ['loaf', 'sack']) { art[k] = sky[k]!; pal[k] = { ...skyPal[k]! }; }
add('shrooms', { '': [pic(`
  .pp..tt.
  pwpptttt
  .ww..ww.
  bybybyby
  .bybyby.`)] }, { p: '#F27FBC', t: '#7CE8BE', w: '#F2E6D8', b: '#6E4A34', y: '#B5763E' });
add('berries', { '': [pic(`
  .r.rr.r.
  rlrrlrrr
  bybybyby
  .bybyby.`)] }, { r: '#C94F6D', l: '#FFC4DC', b: '#6E4A34', y: '#B5763E' });
add('crystal', { '': [pic(`
  ...c....
  ..cw..p.
  ..cwd.pq
  .bcwdbpq
  bybybyby
  .bybyby.`)] }, { c: '#7CE8BE', w: '#C6FBDD', d: '#1C8478', p: '#F27FBC', q: '#8C2A86', b: '#4F3B4E', y: '#6E5A7A' });
// a moth one can ride on: four wings with an eye on each, a furred body
{ const W = 30, frames = [1, 0.45, -0.5].map((up) => { const g = Array.from({ length: 24 }, () => Array<string>(W).fill('.')), put = (x: number, y: number, ch: string): void => { const X = Math.round(x), Y = Math.round(y); if (g[Y] && X >= 0 && X < W) g[Y]![X] = ch; };
  for (const [cx, rx, ry, ch] of [[9, 9, 9, 'W'], [17, 9, 11, 'w']] as [number, number, number, string][]) for (let j = 0; j <= 1; j += 0.05) for (let i = -1; i <= 1; i += 0.06) { const half = Math.sin(j * Math.PI) ** 0.6 * rx * 0.62, y = 13 - j * ry * up; if (Math.abs(i) <= 1) { const e = Math.hypot(i, (j - 0.58) * 2.4); put(cx + i * half - j * 2.5, y, Math.abs(i) > 0.86 || j > 0.93 ? 'd' : e < 0.28 ? 'e' : e < 0.5 ? 'v' : ch); } }
  for (let i = 0; i < 17; i++) for (let j = 0; j < 3; j++) put(7 + i, 13 + j, i > 13 ? 'f' : (i + j) % 3 ? 'b' : 'B'); put(23, 14, 'k'); for (const [x, y] of [[24, 12], [25, 11], [26, 10], [27, 10], [25, 12], [27, 11]]) put(x!, y!, 'a'); for (const x of [12, 16, 20]) put(x, 16, 'k'); return g.map((l) => l.join('')); }); add('greatmoth', { '': frames }, { w: '#8FE0C2', W: '#4FBE9C', d: '#1C6A66', e: '#C845A0', v: '#FFE29A', b: '#E4DFE6', B: '#B9A9C4', f: '#F2E6D8', a: '#FFE29A' }); }
for (const k of Object.keys(art)) if (!k.includes('.')) art[`${k}.plain`] ??= art[k]!;   // the plain picture by its own name (shell, islands-mind.ts)
export { art, pal };
