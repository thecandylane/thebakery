// Sky islands, the drawn ones: who walks, who flies, what hangs in the air and what one carries. Pictures only; who they are and what they do is in islands-life.ts and islands-folk.ts.
// The forest borrows some of their shapes (forest-cast.ts): fox, rabbit, squirrel, hedgehog, crow, owl, duck and butterfly.
import { bird, flat, four, pic, rim, wave, type Rows } from './islands-kit.ts';

type Pal = Record<string, string>;
const K = '#1B0D2C', art: Record<string, Rows[]> = {}, pal: Record<string, Pal> = {};
const add = (name: string, f: Record<string, Rows[]>, p: Pal) => { Object.assign(art, flat(name, f)); pal[name] = { k: K, ...p }; };

// ---- on four legs
add('goat', four({ body: `
  .wwwwwwwwwww...
  wwwwwwwwwwwwww.
  wwwwwwwwwwwwwww
  wwwwwwwwwwwwwww
  gwwwwwwwwwwwwwg
  .gggwwwwwwwwgg.
  ..gggggggggg...`, head: `
  .hh.....
  hh......
  h.hh....
  .hhwww..
  .gwwweww
  ..wwwwwn
  ..wwwww.
  ..www.g.
  .www..g.`, up: [11, -6], down: [12, 3], lie: [11, -4], legs: [1, 3, 10, 12], len: 6, leg: 'w', far: 'g', hoof: 'k', tail: `
  ww
  .w`, tailAt: [-2, -1], lid: 'g' }), { w: '#F4E9DC', g: '#B79C9C', h: '#8A6A52', e: '#1B0D2C', n: '#D98A8A' });
add('kid', four({ body: `
  .bbbbbb.
  bbbbbbbb
  bbbbbbbb
  .dbbbbd.`, head: `
  h.h...
  .bbb..
  bbbebb
  .bbbbn
  .bbb..`, up: [5, -4], down: [6, 2], lie: [5, -2], legs: [0, 1, 6, 7], len: 5, leg: 'b', far: 'd', hoof: 'k', tail: `b`, tailAt: [-1, -1], lid: 'd' }), { b: '#D9A06A', d: '#9C6A4C', h: '#F4E9DC', e: '#1B0D2C', n: '#F4E9DC' });
add('sheep', four({ body: `
  ....lll.lll....
  ..lllllllllll..
  .lllwlllwllllw.
  lllwwllwwlllwww
  llwwwwwwwwwwwww
  lwwwwwwwwwwwwwg
  .wwwgwwwgwwwgg.
  ..ggg.ggg.ggg..`, head: `
  .lll...
  llll...
  ddffff.
  .dffeff
  ..fffff
  ...fff.`, up: [11, -1], down: [12, 5], lie: [11, 1], legs: [3, 4, 10, 11], len: 4, leg: 'f', far: 'd', hoof: 'k', lid: 'd' }), { l: '#FFF6E8', w: '#E9D6CC', g: '#B596A2', f: '#5C4358', d: '#3E2B44', e: '#FFF6E8' });
add('lamb', four({ body: `
  .lll.ll.
  lllllllw
  lwwwwwww
  .wwgwwg.`, head: `
  .ll..
  dfff.
  .fefff
  ..fff.`, up: [6, -2], down: [6, 2], lie: [6, -1], legs: [1, 2, 6, 7], len: 4, leg: 'f', far: 'd', lid: 'd' }), { l: '#FFFDF4', w: '#F1E2D8', g: '#C2A6AE', f: '#6B5066', d: '#4A3550', e: '#FFFDF4' });
add('cow', four({ body: `
  .bbbbwwwwwwbbbbbbb..
  bbbbbbwwwwbbbbbbbbbb
  bbbbbbbwwwbbbbbbbbbb
  bbbbbbbwwwwbbbbbbbbb
  bbbbbbwwwwwwbbbbbbbb
  bbbbbwwwwwwwwbbbbbbb
  dbbbwwwwwwwwwwbbbbbd
  .ddwwwwwwwwwwwwdddd.
  ..ppp.ddddddddd.....`, head: `
  .h....h..
  .hh..hh..
  dd.wwbbd.
  .dbwwbb..
  .bbwwebb.
  .bbwwbbbb
  ..bbwwppp
  ..bbbbppp
  ....bbpp.`, up: [15, -5], down: [17, 5], lie: [15, -2], legs: [1, 3, 15, 17], len: 7, leg: 'b', far: 'd', hoof: 'k', thick: 2, tail: `
  bb
  b.
  b.
  b.
  b.
  d.
  dd`, tailAt: [-2, 0], stride: 2, lid: 'd' }), { b: '#A9583F', d: '#6E3440', w: '#F7E8D8', p: '#EDB0A4', h: '#F2D9A8', e: '#1B0D2C' });
add('dog', four({ body: `
  .kkkkkkkkk..
  kkkkkkkkkkkw
  kkkkkkkkkwww
  wkkkkkkkwwww
  .wwk...kwww.`, head: `
  kk.......
  kkkkk....
  kkkwkk...
  .kkwbeww.
  ..kwwwwwn
  ..wwwww..
  ...ww....`, up: [8, -5], down: [10, 2], lie: [9, -1], legs: [1, 2, 9, 10], len: 5, leg: 'w', far: 'g', tail: `
  ww...
  kkk..
  .kkk.
  ..kkk`, tailAt: [-4, -3], lid: 'k', line: 'q' }), { k: '#3A2A3C', q: '#150820', w: '#FBEFE2', g: '#A88FA0', b: '#C98A54', e: '#FFE28C', n: '#150820' });
add('cat', four({ body: `
  .bbdbbdbbb.
  bbbdbbdbbbb
  bbbbbbbbbbb
  .bll...llb.`, head: `
  b...b.
  bb.bb.
  bbbbbb
  bebbeb
  bbllnl
  .llll.`, up: [8, -5], down: [9, 0], lie: [8, -1], legs: [1, 2, 8, 9], len: 4, leg: 'b', far: 'd', tail: `
  bb...
  .bb..
  ..b..
  ..bb.
  ...bb`, tailAt: [-4, -4], lid: 'd' }), { b: '#E8924A', d: '#A85A34', l: '#FFE9CC', e: '#2E6B4A', n: '#D9605A' });
add('fox', four({ body: `
  .bbbbbbbbb..
  bbbbbbbbbbbb
  bbbbbbbbbbbl
  .lbbbbbblll.
  ..ll...lll..`, head: `
  k..k.....
  bk.bk....
  bbbbbb...
  bbbebbb..
  llbblllln
  .lllll...`, up: [9, -4], down: [10, 2], lie: [8, 0], legs: [1, 2, 9, 10], len: 5, leg: 'k', far: 'k', tail: `
  ...bb..
  .bbbbb.
  lbbbbbb
  lllbbbb
  .lll...`, tailAt: [-6, -1], lid: 'd', line: 'q' }), { b: '#E8612F', d: '#A83A2C', l: '#FFF1E0', k: '#4A2230', q: '#1B0D2C', e: '#1B0D2C', n: '#1B0D2C' });
// a rabbit does not walk: it sits, folds and flies
add('mouse', { '': [rim(pic(`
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
  .ttttt.`))] }, { b: '#B79AA6', g: '#8A6A82', p: '#F2A9A6', t: '#D98A94', e: '#1B0D2C', n: '#F2A9A6', y: '#FFD27A' });
{ const sit = pic(`
  ......bb.bb.
  ......bp.bp.
  .......bbb..
  .......bbbb.
  ..bbb.bbbebb
  .bbbbbbbbbbn
  bbbbbbbbbbb.
  lbbbbbbbll..
  lbbbbbbbb...
  .bbbbb.gg...`), hop = pic(`
  ....bb.bb...
  .....bb.bb..
  ......bbbbb.
  .bbbbbbbbebb
  lbbbbbbbbbbn
  lbbbbbbbbb..
  bbbbb...ggg.
  bb.......gg.`), low = pic(`
  ...bbbbb....
  ..bbbbb.bbb.
  .bbbbbbbbebb
  lbbbbbbbbbbn
  lbbbbbbbbbb.
  .bbbb.ggg...`);
  add('rabbit', { '': [rim(low), rim(hop), rim(hop), rim(low)], still: [rim(sit)], sit: [rim(sit)], run: [rim(hop), rim(low)], eat: [rim(low), rim(sit)], sleep: [rim(pic(`
  ...bbbbb....
  .bbbbbbbbb..
  bbbbbbbbbbgb
  lbbbbbbbbbbn
  .bbbbbbggg..`))] }, { b: '#C9A78E', g: '#8E6A6A', l: '#FFF6E8', p: '#EDA9A0', e: '#1B0D2C', n: '#EDA9A0' }); }
add('squirrel', { '': [rim(pic(`
  .bbb........
  bbbbb.....b.
  bbdbb....bbb
  .bbdb..bbbeb
  ..bbbbbbbbbn
  ...bbbbbll..
  ...bb..bb...`)), rim(pic(`
  bbbb........
  bbbbbb....b.
  .bddbbb..bbb
  ..bbbbbbbbeb
  ...bbbbbbbbn
  .bbb.bbbll..
  .b.....bbb..`))], eat: [rim(pic(`
  ..bbb......
  .bbbbb..b..
  .bbdbb.bbb.
  .bbdbbbbeb.
  ..bbdbbbbbn
  ...bbbblly.
  ...bbbbbb..
  ..bbbbbbb..
  ..bbbbbb...`))], sleep: [rim(pic(`
  ..bbbbb..
  .bbdddbb.
  bbdbbbdb.
  bbdbbbbbn
  .bbbbbb..`))] }, { b: '#C4532F', d: '#8C3030', l: '#FFE4C8', e: '#1B0D2C', n: '#1B0D2C', y: '#E8B45A' });
add('marmot', { '': [rim(pic(`
  ..........bb.
  ...bbbbbbbbeb
  .bbbbbbbbbbbn
  tbbbbbbbbbll.
  tt.bbbbbbll..
  ...gg..gg....`)), rim(pic(`
  ..........bb.
  ...bbbbbbbbeb
  .bbbbbbbbbbbn
  tbbbbbbbbbll.
  tt.bbbbbbll..
  ..gg....gg...`))], sit: [rim(pic(`
  ...bb..
  ..bbeb.
  ..bbbn.
  ..bll..
  .bblll.
  .bbllg.
  .bblll.
  bbbbb..
  tbbgg..`))], eat: [rim(pic(`
  .............
  ...bbbbbb....
  .bbbbbbbbbbb.
  tbbbbbbbbbbeb
  tt.bbbbbbllbn
  ...gg..gg.ll.`))] }, { b: '#B5834E', l: '#F0D3A4', g: '#6E4A3A', t: '#5A3A30', e: '#1B0D2C', n: '#1B0D2C' });
add('hedgehog', { '': [rim(pic(`
  ...sbsbs....
  .sbsbsbsbs..
  sbsbsbsbsbl.
  bsbsbsbsblel
  sbsbsbsbllln
  ..g.g..g.g..`)), rim(pic(`
  ...sbsbs....
  .sbsbsbsbs..
  sbsbsbsbsbl.
  bsbsbsbsblel
  sbsbsbsbllln
  .g.g..g.g...`))], sleep: [rim(pic(`
  ...bsbs...
  .bsbsbsbs.
  bsbsbsbsbs
  sbsbsbsbsb
  .sbsbsbsb.`))] }, { b: '#6E4A4E', s: '#D9B896', l: '#F0D3B4', g: '#8E6A6A', e: '#1B0D2C', n: '#1B0D2C' });

// ---- on two
add('hen', bird({ body: `
  ........rr..
  .......wwer.
  ww....wwwwyy
  wwwwwwwwwr..
  .wwwwwwwww..
  ..wwwwwww...
  ...ggggg....`, wing: { span: 6, chord: 4, sweep: 2, main: 'w', tip: 'g', far: 'g' }, at: [6, 3], sit: `
  ........rr..
  w......wwer.
  ww....wwwwyy
  wwwwwwwwwr..
  .wgggwwww...
  .wwwgggww...
  ..wwwwww....`, eat: `
  ............
  ............
  w.....www...
  wwwwwwwwwr..
  .wgggwwwwwr.
  .wwwgggwwwe.
  ..wwwwww.ryy`, legs: [4, 6, 2], leg: 'y', lid: 'g' }), { w: '#FBEBDD', g: '#D0A596', r: '#E8433C', y: '#F2A93B', e: '#1B0D2C' });
add('chick', { '': [rim(pic(`
  ...yy.
  y.yyeo
  yyyyy.
  .yyy..
  .o.o..`)), rim(pic(`
  ...yy.
  y.yyeo
  yyyyy.
  .yyy..
  ..oo..`))], sleep: [rim(pic(`
  ..yy..
  .yyyyo
  yyyyy.`))] }, { y: '#FFE066', o: '#F08A3C', e: '#1B0D2C' });
add('goose', bird({ body: `
  ..................o
  ..............wwwwe
  ww.......wwwwwwwww.
  .wwwwwwwwwwwww.....
  ..wwwwwwwwww.......
  ....gggggg.........`, wing: { span: 12, chord: 6, sweep: 4, main: 'w', tip: 'd', far: 'g' }, at: [9, 3], sit: `
  .........www.
  .........wweoo
  .........www.
  .........ww..
  .........ww..
  ww......www..
  wwwdddwwwww..
  .wwwdddwwww..
  ..wwwwwwww...
  ...ggggg.....`, eat: `
  .............
  .............
  .............
  .............
  .............
  ww......ww...
  wwwdddwwwwww.
  .wwwdddww.ww.
  ..wwwwwww.www
  ...ggggg..weoo`, legs: [5, 7, 2], leg: 'o', lid: 'g' }), { w: '#FFF4E8', g: '#C7A9B2', d: '#8E7A96', o: '#F0883C', e: '#1B0D2C' });
add('duck', bird({ body: `
  ...........nnn.
  tt.......nnnneoo
  .bbbbbbbbbbn...
  ..bbbbbbbbb....
  ...llllll......`, wing: { span: 8, chord: 4, sweep: 3, main: 's', tip: 'b', far: 't' }, at: [7, 2], sit: `
  .......nnn.
  .......nneoo
  t......nnn..
  tbb...wwww..
  .bbbssbbbbb.
  ..bbbbbbbb..
  ...llllll...`, lid: 'b' }), { b: '#9A7068', l: '#E9D3BE', n: '#2F7F66', w: '#FBEFE2', s: '#4E7FC2', t: '#4A3550', o: '#F2B23C', e: '#1B0D2C' });
add('stork', bird({ body: `
  ......................
  ..............www.....
  rrrrr.wwwwwwwwwwwerrrr
  .rrrrrwwwwwwwwww......
  ........wwwww.........`, wing: { span: 15, chord: 6, sweep: 4, main: 'w', tip: 'k', far: 'g' }, at: [13, 3], sit: `
  ........www....
  ........wwerrrr
  ........ww..rr.
  ........ww.....
  .......www.....
  ..wwwwwwww.....
  .wwwwwwwww.....
  kkwwwwwwww.....
  kkkkkwwww......
  ..kk...........`, eat: `
  ...............
  ...............
  ...............
  ...............
  .......wwww....
  ..wwwwwwwwww...
  .wwwwwwww.www..
  kkwwwwwwww.wwe.
  kkkkkwwww...wrr
  ..kk........rr.`, legs: [6, 8, 7], leg: 'r', lid: 'g' }), { w: '#FFF8EC', g: '#CBB3BE', k: '#2A1A38', r: '#EE5A3C', e: '#1B0D2C' });
add('eagle', bird({ body: `
  ................www..
  dd...........bwwweyy.
  dddbbbbbbbbbbbbwww.y.
  .ddbbbbbbbbbbbbb.....
  ....dbbbbbbbb........
  ........yy...........`, wing: { span: 15, chord: 7, sweep: 4, main: 'b', tip: 'd', far: 'd' }, at: [12, 3], sit: `
  .....www...
  ....wwweyy.
  ....wwww.y.
  ...bbwww...
  ..bbbbbbb..
  .bbbbbbbb..
  .bdbbbbbb..
  .bddbbbbb..
  dbdddbbb...
  dddd.yy....
  dd.........`, lid: 'b' }), { b: '#7A4A38', d: '#48283A', w: '#FFF1DC', y: '#F5B83D', e: '#1B0D2C' });
add('falcon', { ...bird({ body: `
  .............ss..
  d..........sssey.
  ddsssssssssssw...
  ..dssssssssww....
  .....wdwdw.......`, wing: { span: 12, chord: 5, sweep: 7, main: 's', tip: 'd', far: 'd', point: true }, at: [10, 2], sit: `
  ...sss..
  ...sseyy
  ...sww..
  ..sssww.
  .sssdww.
  .ssswdw.
  .dssww..
  .dds....
  .dd.....`, lid: 's' }), dive: [rim(pic(`
  ............ss.
  ...dddsssssssey
  ddddsssssssssw.
  ...ddddsssww...`))] }, { s: '#6C7FA6', d: '#3A4468', w: '#F6E4D2', y: '#FFC04F', e: '#FFE9B0' });
add('owl', bird({ body: `
  ..........dbbd..
  dd......bbbbbbb.
  dbbbbbbbbbblblb.
  .dbbbbbbbbbeyeb.
  ...lblblbbbbbb..
  .....lll........`, wing: { span: 11, chord: 7, sweep: 2, main: 'b', tip: 'l', far: 'd' }, at: [9, 2], sit: `
  .d.....d.
  .bdbbbdb.
  .bllblllb
  .beelbeeb
  .blllylll
  .bblllbbb
  bbblblbbb
  bdbllblbd
  bdblblbbd
  .ddblbdd.
  ..dyy.y..`, lid: 'd' }), { b: '#A8784E', d: '#5E3A40', l: '#EBCFA2', y: '#F29C3E', e: '#FFD84A' });
add('crow', bird({ body: `
  ...........kk..
  kk........kkek.
  kkkkkkkkkkkkggg
  ..kkkkkkkkk....
  ....kkkk.......`, wing: { span: 9, chord: 5, sweep: 3, main: 'k', tip: 'b', far: 'k' }, at: [8, 2], sit: `
  ......kkk..
  ......kkegg
  .....kkkk..
  ...kkkkkk..
  .kkbbkkkk..
  kkbbkkkk...
  kk.kkkk....`, eat: `
  ...........
  ...........
  ...........
  ...kkkkkk..
  .kkbbkkkkk.
  kkbbkkkkkek
  kk.kkkk..gg`, legs: [4, 6, 2], leg: 'g', line: false, lid: 'k' }), { k: '#241634', b: '#4C3A6E', g: '#8E86A0', e: '#FFE9B0' });
add('pigeon', bird({ body: `
  ..........ss.
  d........sseo
  dbbbbbbbbgs..
  .dbbbbbbbb...
  ...bbbb......`, wing: { span: 8, chord: 4, sweep: 4, main: 'b', tip: 'd', far: 'd', point: true }, at: [7, 2], sit: `
  .....ss..
  .....seo.
  .....gg..
  ...bbbg..
  .bbbbbb..
  dbdbdbb..
  dd.bbb...`, eat: `
  .........
  .........
  .........
  ...bbbb..
  .bbbbbgg.
  dbdbdbbss
  dd.bbb.eo`, legs: [4, 5, 1], leg: 'r', lid: 's' }), { b: '#B9B6CE', d: '#6C6690', s: '#8A86B4', g: '#6FB59A', o: '#F2B0A0', r: '#E86A5A', e: '#1B0D2C' });
add('finch', bird({ body: `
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
  dd...cc.o`, legs: [5, 6, 1], leg: 'o', lid: 'd' }), { b: '#D9A24E', d: '#2E1A3E', c: '#FFD95A', o: '#F7E3C4', e: '#1B0D2C' });
add('swallow', { '': [pic(`
  .kk......
  ..kk.....
  k..kkkkk.
  .kkkkkkko
  k...www..`), pic(`
  .........
  .kkk.....
  k.kkkkkk.
  .kkkkkkko
  k...www..`), pic(`
  .........
  .........
  k..kkkkk.
  .kkkkkkko
  k.kkwww..
  .kk......`), pic(`
  .........
  .kkk.....
  k.kkkkkk.
  .kkkkkkko
  k...www..`)] }, { k: '#1E1840', w: '#FFE9D6', o: '#E85A40' });
// ---- small wings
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
  ...........`)] }, { k: '#6A4E8E', e: '#FFE28C' });
const flit = (name: string, a: string, b: string, p: Pal, c = b) => add(name, { '': [pic(a), pic(b), pic(c), pic(b)] }, p);
flit('butterfly', `
  aa...aa
  aba.aba
  abbkbba
  .aakaa.
  .aa.aa.`, `
  .......
  .aa.aa.
  .abkba.
  .aakaa.
  ..a.a..`, { a: '#FFB13D', b: '#FFF0B8', k: '#2A1438' }, `
  .......
  ..a.a..
  ..aka..
  ..aka..
  ...a...`);
flit('bee', `
  .ww..
  ykyk.
  kykyk`, `
  .....
  ykyk.
  kykyk`, { y: '#FFD23D', k: '#3A1E30', w: '#FFF6E8' });
flit('dragonfly', `
  ...w.w...
  ....ww...
  tttttttee
  ....ww...`, `
  .........
  ...wwww..
  tttttttee
  ...w.w...`, { t: '#38C2B0', e: '#F0503C', w: '#E9F6F2' });
flit('moth', `
  a...a
  abkba
  .aka.`, `
  .....
  .aka.
  .bkb.`, { a: '#E9D9C2', b: '#B99C94', k: '#6E5470' });
flit('firefly', `
  .w.
  kkl
  ..l`, `
  ...
  kkl
  ..l`, { k: '#3A2A48', w: '#B9C2DC', l: '#FFF08A' });

flit('midge', `
  .g
  g.`, `
  g.
  .g`, { g: '#F7D0AE' });
// ---- of the open sky, far behind the islands
add('ribbon', { '': wave(`
  ....vvvvvvvvvvvvvvvvvvvvvvv.....
  aavaaaaaaaaaaaaaaaaaaaaaaaaaaaa.
  .aaaabaaabaaabaaabaaabaaabaaaeaa
  ..aabbbabbbabbbabbbabbbabbbabbaa
  .....................bbbbbbbbbb.`, 2, 17, 28) }, { a: '#C27AD9', b: '#F4C2E8', v: '#8A4DB8', e: '#1B0D2C' });
// a manta: two wings that beat slowly, and a thread of a tail
{ const f = bird({ body: `
  ..................aaaaaaaa......
  ..............aaaaaaaaaaaaaaa.a.
  tttttttt..aaaaaaaaaaaaaaaaaaaeaa
  ........tttaaaaabbbbbbbbbbbbbb..
  ................bbgbgbbbbb...b..`, wing: { span: 13, chord: 13, sweep: 5, main: 'a', tip: 'c', far: 't', point: true }, at: [22, 2], sit: 'a' });
  add('ray', { '': [f['']![0]!, f['']![1]!, f.glide![0]!, f['']![3]!, f['']![2]!, f['']![3]!, f.glide![0]!, f['']![1]!] }, { a: '#4B6EA8', c: '#6F97C8', t: '#2C3F74', b: '#E6EAF2', g: '#9DAFCB', e: '#FFE28C' }); }
// a jelly like a small cloud, rosy underneath, with threads
{ const bell = (rx: number, ry: number, f: number): Rows => { const W = 25, H = 32, g = Array.from({ length: H }, () => Array<string>(W).fill('.')), cx = 12, cy = 11; for (let i = -rx; i <= rx; i++) { const top = Math.round(ry * Math.sqrt(1 - (i / (rx + 0.6)) ** 2) + Math.sin(i * 1.7) * 0.9); for (let j = -top; j <= 1 + (i & 1); j++) { const v = (j + top) / (top + 2); g[cy + j]![cx + i] = v < 0.28 && i > -rx * 0.6 ? 'a' : v < 0.72 ? 'b' : 'c'; } } for (const [i, n] of [[-7, 9], [-4, 14], [-1, 17], [2, 15], [5, 12], [7, 8]] as [number, number][]) if (Math.abs(i) < rx) for (let j = 0; j < n; j++) { const x = cx + i + Math.round(Math.sin(j * 0.5 + f * 1.57 + i) * (0.4 + j * 0.09)), y = cy + 2 + j; if (g[y]?.[x] === '.') g[y]![x] = j % 5 === 4 ? 'a' : j > n * 0.6 ? 'd' : 'c'; } g[cy - 3]![cx + 4] = 'e'; g[cy - 3]![cx + 8 > cx + rx - 1 ? cx + rx - 2 : cx + 7] = 'e'; return rim(g.map((r) => r.join('')), 'k'); };
  add('jelly', { '': [bell(9, 9, 0), bell(10, 8, 1), bell(11, 7, 2), bell(10, 8, 3)] }, { k: '#4A2B66', a: '#FFF3E4', b: '#F3CBD0', c: '#D98BB0', d: '#B57AC4', e: '#4A2B66' }); }
// the whale of the sky, far away. Its back and belly stand off a middle line that bends from the tail on; the flukes lie flat, one sees them from the side: two thin blades that reach back
add('whale', { '': Array.from({ length: 8 }, (_, f) => {
  const L = 66, W = 82, H = 34, g = Array.from({ length: H }, () => Array<string>(W).fill('.')), t = f / 8 * Math.PI * 2, bend = (u: number) => Math.sin(t + u * 2.6) * (1 - u) ** 1.6 * 5, body = (u: number) => Math.sin(Math.PI * Math.min(1, u * 0.965 + 0.03) ** 1.5) ** 0.7, set = (x: number, y: number, c: string) => { const r = g[Math.round(y) + 12]; if (r) r[Math.round(x) + 14] = c; };
  for (let i = 0; i < 11; i++) for (const [s, n] of [[-0.24, 9], [0.34, 11]] as [number, number][]) if (i < n) for (let j = 0; j < (i < n * 0.6 ? 2 : 1); j++) set(-i, bend(0) + i * (s + 0.16 * Math.cos(t)) + j, s < 0 ? 'b' : 'c');
  for (let i = 0; i <= L; i++) { const u = i / L, a = Math.round(bend(u) - 6.3 * body(u)), b = Math.round(bend(u) + 8.2 * body(u)); for (let y = a; y <= b; y++) { const v = (y - a + 0.5) / (b - a + 1); set(i, y, Math.abs(i - 57) < 1 && y === a + 7 ? 'e' : v > 0.58 + Math.max(0, 0.6 - u) * 1.1 && u > 0.3 ? ((y - a + (i >> 4)) % 3 ? 'w' : 'g') : v > 0.8 ? 'g' : v < 0.12 || v > 0.4 ? 'c' : 'b'); } }
  for (let k = 0; k < 11; k++) for (let j = 0; j < 4 * (1 - (k / 11) ** 2); j++) set(44 - k * 0.8 - j, bend(0.66) + 4.5 + k * (0.7 + 0.2 * Math.sin(t)), 'b');   // the near fin
  return g.map((r) => r.join(''));
}) }, { b: '#5A3A72', c: '#6A4580', w: '#8E5C8A', g: '#754C80', e: '#F0D8E0' });

// the small dragon: no larger than a dog, and very sure of itself
add('dragon', bird({ body: `
  .......................h..h.....
  ........................ggg.....
  .......................ggggg....
  .......................gggeggg..
  ......................ggggggggn.
  .g...................gggg.rrr...
  ggg.........hh.hh.hgggggy.......
  .gg.......gggggggggggggy........
  ..gg....gggggggggggggyy.........
  ...gggggggggggggyyyyyy..........
  .....gggggg.gdyyyyy.gd..........
  ............gd.......gd.........
  ............dd.......dd.........`, wing: { span: 13, chord: 9, sweep: 6, main: 'r', tip: 'o', far: 'd', point: true }, at: [16, 8], sit: `
  .............h..h.....
  ..............ggg.....
  .............ggggg....
  .............gggeggg..
  ............ggggggggn.
  ............gggg.rrr..
  .......rr..ggggy......
  ......rrorgggggy......
  .....rroogggggyy......
  .g...rrooggggyyy......
  ggg..rooggggyyyg......
  .ggg..ooggggyyygg.....
  ..gggggggggggy.dd.....
  ....ggggg.dd..........`, lid: 'd' }), { g: '#3FA372', d: '#25604F', y: '#FBE0A0', r: '#E8553C', o: '#F7A048', h: '#FFF1D2', e: '#FFE14D', n: '#1B0D2C' });
// ---- what flies and hangs, one cell three pixels unless said
const COG = pic(`
  ......................aaaaaaaaaaaaaa.....................
  ..kk............aaaabbbbbbbbbbbbbbbbbbaaa................
  ..kbbk......aabbbbbbbbbbbbbbbbbbbbbbbbbbbbaa.............
  ..kbbbbk.aabbbbccccccccbbbbbccccccccbbbbbbbbbaa..........
  ...kbbbbabbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbba........
  ...kkkkbbbccccccccccccccccccccccccccccccccccccccbba......
  ..kbbbbabccccccccdddddddddddddddddddddcccccccccccccb.....
  ..kbbkk..cccccdddddddddddddddddddddddddddddccccccc.......
  ..kk.......dddddddeeeeeeeeeeeeeeeeeeeedddddddddd.........
  ...............ddddeeeeeeeeeeeeeeeeeedddddd..............
  ....................k..kddddddddk...k....................
  ....................kk.k........k..kk....................
  .....................khhhhhhhhhhhhhk.....................
  ...................okhyyhyyhyyhyyhhhk....................
  ..................ookhhhhhhhhhhhhhhhk....................
  ...................okkiiiiiiiiiiiikk.....................
  ......................kkkkkkkkkkkk.......................`), spin = COG.map((r, j) => (j >= 13 && j <= 15 ? r.replace(/^(.{18})(..)/, (_, a) => a + ['.o', '.o', '.o'][j - 13]) : r));
const cog = { a: '#EC6A48', b: '#BF3A42', c: '#C9474A', d: '#EC6A48', e: '#FFC04F', h: '#8A4358', y: '#FFE28C', i: '#BE6A58', o: '#5E2A62' };
add('airship', { '': [COG, spin] }, cog); add('mailship', { '': [COG, spin] }, { ...cog, a: '#5E93A0', b: '#2B4668', c: '#4E7F8C', d: '#EE8566', e: '#FFB871' });
const BALL = pic(`
  ....aaaaaa....
  ..aabbccbbaa..
  .aabbbccbbbaa.
  aabbbbccbbbbaa
  aabbbbccbbbbaa
  aabbbbccbbbbaa
  .abbbbccbbbba.
  .aabbbccbbbaa.
  ..aabbccbbaa..
  ...aabccbaa...
  ....abccba....
  .....k..k.....
  .....k..k.....
  .....k..k.....
  .....hhhh.....
  .....hiih.....
  .....iiii.....`);
const ball = { h: '#BE6A58', i: '#5C2B55' };
add('balloon', { '': [BALL] }, { ...ball, a: '#BF3A42', b: '#EC6A48', c: '#FFC04F' }); add('balloon2', { '': [BALL] }, { ...ball, a: '#2B4668', b: '#4E7F8C', c: '#FFB871' }); add('balloon3', { '': [BALL] }, { ...ball, a: '#6A4A9A', b: '#9A74C4', c: '#FBE0A0' });
add('glider', { '': [rim(pic(`
  ...........wwwwwwwww...................
  ........wwwwwwwwwwwwwwww...............
  .....rrrrrrrrrrrrrrrrrrrrrr............
  ..............h.......h................
  ww............h.......h................
  .rw...........h..cc...h................
  .rrhhhhhhhhhhhhhhccohhhhhhhhhhhhhhhhhh.
  ...........mmmhhbbbbhhhhhhh............
  ...........mmm..bbbb...................`))] }, { w: '#FFF0DC', r: '#EC6A48', h: '#A86E50', m: '#FFE28C', c: '#4E7F8C', o: '#F2C49A', b: '#2B4668' });
add('gondola', { '': [rim(pic(`
  ........kk........
  ........kk........
  .......kkkk.......
  ...rrrrrrrrrrrr...
  .rrrrrrrrrrrrrrrr.
  .wwwwwwwwwwwwwwww.
  .wyyyywyyyywyyyyw.
  .wyyyywyyyywyyyyw.
  .wyyyywyyyywyyyyw.
  .wyyyywyyyywyyyyw.
  .rrrrrrrrrrrrrrrr.
  .rrrrrrrrrrrrrrrr.
  ..dddddddddddddd..`))] }, { r: '#4E7F8C', w: '#FFE9CC', y: '#7A4A72', d: '#2B4668' });
add('basket', { '': [rim(pic(`
  ......hh......
  .....h..h.....
  ....h....h....
  ...h......h...
  ..bbbbbbbbbb..
  ..dbdbdbdbdb..
  ..bdbdbdbdbd..
  ..dbdbdbdbdb..
  ...bbbbbbbb...`))] }, { h: '#8A6A52', b: '#D9A25C', d: '#9C6A3C' });
add('ox', four({ body: `
  .bbbbbbbbbbbbbbbbb..
  bbbbbbbbbbbbbbbbbbbb
  bbbbbbbbbbbbbbbbbbbb
  bbbbbbbbbbbbbbbbbbbb
  bbbbbbbbbbbbbbbbbbbb
  dbbbbbbbbbbbbbbbbbbd
  .ddbbbbbbbbbbbbbddd.
  ...ddddddddddddd....`, head: `
  .hh...h..
  ..hh..hh.
  .ybbbbbh.
  .ybbbbb..
  .ybbbebb.
  ..bbbbbbb
  ..bbbbmmm
  ...bbbmmm`, up: [15, -3], down: [17, 5], lie: [15, 0], legs: [1, 3, 15, 17], len: 7, leg: 'b', far: 'd', hoof: 'k', thick: 2, tail: `
  bb
  b.
  b.
  b.
  dd`, tailAt: [-2, 0], stride: 2, lid: 'd' }), { b: '#C99A78', d: '#8A5E5A', h: '#FFF1D2', y: '#EC6A48', m: '#F2CDB8', e: '#1B0D2C' });
add('cart', { '': [0, 1].map((f) => rim(pic(`
  ...yyyyyyyyyyyyyyyy.........
  ..yyyyoyyyyoyyyyyoyyy.......
  .yyoyyyyyoyyyyoyyyyyyy......
  bbbbbbbbbbbbbbbbbbbbbbb.....
  dbbbbbbbbbbbbbbbbbbbbbbhhhhh
  .dddddwwwwdddddddddddd......
  .....w.${f ? 'ww' : 'w.'}.w...............
  ....w..${f ? 'ww' : '.w'}..w..............
  ....w${f ? 'wwwwww' : '.w.ww.'}w..............
  ....w${f ? '..ww..' : '.ww.w.'}w..............
  .....w.${f ? 'ww' : 'w.'}.w...............
  ......wwww..................`))) }, { y: '#F2C95A', o: '#D99A3C', b: '#A86E50', d: '#6E3E4A', w: '#5C3A48', h: '#8A6A52' });
add('wingboat', { '': [0, 1].map((f) => rim(pic(`
  ${f ? '..........................' : '......www.................'}
  ${f ? '..........................' : '.....wwwww................'}
  ${f ? '..........................' : '.....wwwwww...............'}
  ${f ? '......wwwwwwwww...........' : '......wwwwww...........r..'}
  ${f ? 'rr..wwwwwwwwwww.........rr' : 'rr.....wwwwww..........rrr'}
  bbbbbbbbbbbbbbbbbbbbbbbbbb
  .bbbbbbbbbbbbbbbbbbbbbbbb.
  ..ddddddddddddddddddddd...
  ....ddddddddddddddddd.....`))) }, { w: '#FFF0DC', r: '#EC6A48', b: '#5E93A0', d: '#2B4668' });
add('kite', { '': [rim(pic(`
  .....a.....
  ....aab....
  ...aaabb...
  ..aaaabbb..
  .aaaaabbbb.
  ccccccddddd
  .cccccdddd.
  ..ccccddd..
  ...cccdd...
  ....ccd....
  .....c.....`))] }, { a: '#EC6A48', b: '#FFC04F', c: '#FFE28C', d: '#BF3A42' });
add('lantern', { '': [pic(`
  .ooooo.
  oyyyyyo
  oywwwyo
  oywwwyo
  oyywyyo
  .oyyyo.
  ..rrr..`)] }, { o: '#F29C3E', y: '#FFC95E', w: '#FFF3C0', r: '#BF3A42' });
art['firefly.dim'] = [['o']]; pal.firefly!.o = '#6E6A3C';
add('cloth', { '': [pic(`
  wwwwww.
  wwrwwww
  .wwwrww
  ..wwww.`)] }, { w: '#F2E6D8', r: '#E8A0A8' });
// ---- the loads, in the letters of pal: small pictures one carries
const loads: Record<string, Rows> = {
  loaf: pic(`
  .bbbb.
  blblbb
  bbbbbb`), sack: pic(`
  .ww.
  .kk.
  wwww
  wwww
  .ww.`), sheaf: pic(`
  y.y.y
  yyyyy
  .yyy.
  .rr..
  .yyy.
  yyyyy`), pail: pic(`
  w..w
  gwwg
  gggg
  .gg.`), jar: pic(`
  .bb.
  yyyy
  yyyy
  yyyy`), apples: pic(`
  .r.rr.
  rrrrrr
  bbbbbb
  .bbbb.`), letter: pic(`
  wwwww
  wrwrw
  wwrww`), crate: pic(`
  bbbbb
  bdbdb
  bbbbb
  bdbdb
  bbbbb`),
};
const loadPal: Record<string, string> = { b: '#C98A4A', d: '#8A5530', l: '#F2C87A', w: '#F2E6D8', k: '#7C4A3E', y: '#E8C860', r: '#C23B4A', g: '#7A8CA0' };

// ---- the letter bird: a post pigeon with a cap and a bag
add('courier', { '': bird({ body: `
  .........ccc.
  .........cccy
  d........bbbo
  dbbbbbbbbbg..
  .dbbbbbbbbb..
  ...bbbbbb....`, wing: { span: 10, chord: 5, sweep: 4, main: 'b', tip: 'd', far: 'd', point: true }, at: [8, 3], sit: 'b' })[''], ...Object.fromEntries(Object.entries(bird({ body: 'b', wing: { span: 2, chord: 2, sweep: 1, main: 'b', tip: 'd', far: 'd' }, at: [0, 0], sit: `
  .......ccc..
  .......cccy.
  .......bebo.
  .......bbb..
  .......ggg..
  ....bbbbgg..
  ..bbsbbbbg..
  .bbbbssbbb..
  dbddbbrsbb..
  dddbbbrrb...`, eat: `
  ............
  ............
  ............
  ............
  ............
  ....bbbbb...
  ..bbsbbbggcc
  .bbbbssbbbcc
  dbddbbrsbbey
  dddbbbrrb.o.`, legs: [5, 7, 2], leg: 'o', lid: 'd' })).filter(([k]) => k && k !== 'glide')) }, { b: '#D9D6EA', d: '#8E88B4', c: '#C93A42', y: '#FFD23D', g: '#6FC0A0', s: '#7A4A38', r: '#A8683E', o: '#F0883C', e: '#1B0D2C' });

for (const [k, r] of Object.entries(loads)) add(k, { '': [r] }, loadPal);
for (const k of Object.keys(art)) if (!k.includes('.')) art[`${k}.plain`] = art[k]!;   // so that a brain can ask for it by name
export { art, pal };
