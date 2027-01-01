// What a machine looks like in each world beside the sea: five for each, one for every role (vessels.ts draws them, in the world, the sidebar and Estate alike).
// A picture is at most 24 wide and 22 high, its last row stands on the ground, the water or the air where the world has it. '*' is the lamp of its load. '.' is empty, every other sign is a colour of the world's own `pal`.
// What moves: turn (a wheel or a sail: there also while the machine is offline), glow (only while it is online), rise (n puffs go up by h), cross (it flies over, and then a while nothing does). x and y count from the top left of the picture.
import type { Fleet } from '../../vessels.ts';
import type { Pennant } from '../realm.ts';

const orbit: Fleet = {
  pal: { K: '#14142A', g: '#565C78', G: '#9AA2BC', W: '#EAEEF8', O: '#DB845C', o: '#8C4C40', B: '#27408F', b: '#6CA2EA', C: '#7FE7F2', c: '#3E8FB0', L: '#4FB87A', l: '#2F7D55', Y: '#FFD27A', R: '#FF5B4A', f: '#FFF3C4' },
  sink: 8, hulls: {
    carrier: { word: 'space station', rows: [
      '...........WW...........', '...........gg...........', '..........GWWG..........', '.bBbBb....GWWWG...bBbBb.', '.BbBbB....GYWYG...BbBbB.', '.bBbBbggggGWWWGgggbBbBb.', '.BbBbB..oOOOOOOOo.BbBbB.', '.bBbBb.oOYOYOYOYOobBbBb.',
      '......oOOOOOOOOOOOo.....', '.......oOYOYOYOYOo......', '........ooooooooo.......', '..........gGWGg.........', '...........gGg..........', '...........*g...........' ],
      moves: [{ way: 'glow', x: 11, y: -1, every: 2, frames: [['R'], ['.']] }, { way: 'glow', x: 9, y: 7, every: 3, frames: [['.'], ['..f'], ['....f'], ['......f']] }] },
    tug: { word: 'cargo tug', rows: [
      '..............GGGGG.....', '...oOOOo.oOOOoGCCWWG....', '...OOYOO.OOYOOGCCCWWG...', '..gOOOOOgOOOOOGWWWWWWG..', '.KgoOOOogoOOOoGGGGGGGGR.', '.KKggggggggggggggggggg..', '.KgoOOOogoOOOoGWWWWWG...', '...OOYOO.OOYOOGWWWWG....', '...oOOOo.oOOOo.g*g......' ],
      moves: [{ way: 'glow', x: -2, y: 4, every: 8, frames: [['.Y', 'RY', '.Y'], ['RY', 'fY', 'RY'], ['.R', 'YY', '.R']] }] },
    island: { word: 'garden rock', rows: [
      '.........CCCCCC.........', '.......CC.WW...CC.......', '......C..L....L..C......', '.....C..LLL..LLL..C.....', '.....C.LLLLL..o...C.....', '.....C...o..LLoLL.C.....', '...oOOOOOOOOOOOOOOOOo...', '..oOoOOOoOOOOOoOOOOOOo..', '..ooOOOOOOoOOOOOOoOOoo..', '...ooOoOOOOOOoOOOOOoo...', '.....oooOOoOOOOOooo.....', '.......ooooOoooo........', '.........*oooo..........', '...........oo...........' ],
      moves: [{ way: 'glow', x: 9, y: 1, every: 1.5, frames: [['Y'], ['..Y'], ['...Y', '....'], ['.....Y']] }] },
    rig: { word: 'listening dish', rows: [
      '...............R........', '.......WG.....g.........', '......WWWG...g..........', '......GWWWG.g...........', '......GGWWWWg...........', '.......GGWWWWG..........', '........GGGWWWG.........', '.........gGGGGG.........', '..........gg............', '.bBbBb....gg....bBbBb...', '.BbBbBggggGGggggBbBbB...', '.bBbBb..gWWWWg..bBbBb...', '........gYWWYg..........', '........gGGGGg..........', '..........*.............' ],
      moves: [{ way: 'glow', x: 15, y: -3, every: 2, frames: [['.'], ['.C', 'C.C'], ['..C.', '.C.C', 'C...'], ['.']] }] },
    sub: { word: 'saucer', rows: [
      '.........CCCCC..........', '........CWWCCCC.........', '.......CWCCcCCCC........', '....gGGGGGGGGGGGGGg.....', '..gGWWWWWWWWWWWWWWWGg...', '.gYGGGYGGGYGGGYGGGYGGg..', '...gggggggggggggggggg...', '......KoooooooooK.......', '........*CCCCC..........' ],
      moves: [{ way: 'glow', x: 8, y: 9, every: 3, frames: [['.C.C.C'], ['C.C.C.C'], ['.c.c.c']] }, { way: 'glow', x: 2, y: 5, every: 4, frames: [['R'], ['....R'], ['........R'], ['............R'], ['................R']] }] },
  },
};

const volcano: Fleet = {
  pal: { K: '#120F17', k: '#2A2230', r: '#4C3C46', s: '#7D6A72', c: '#A8592F', C: '#E39A5C', L: '#FF6A1F', l: '#FFC23D', d: '#A82C16', W: '#E8DCC8', w: '#B8A898', T: '#3F7A68', t: '#7FBFA0', m: '#6B7F3A' },
  sink: 3, hulls: {
    carrier: { word: 'forge', rows: [
      '....cc..........cc......', '....rk...cc.....rk......', '....rk...rk.....rk......', '..kkrkkkkrkkkkkkrkkk....', '.krrrrrrrrrrrrrrrrrrk...', '.krslrsrlrrsrrlrsrlrrk..', '.krrlrrrlrrrrrlrrrlrrk..', 'krrrrrrrrrdLLdrrrrrrrrk.', 'krsrrsrrrdLllLdrrsrrsrrk', 'krrrrrrrrLllllLrrrrrrrrk', 'K*krrkrrkLllllLrkrrkrrkK', 'KKkkKkkKKdLllLdKKkkKkkKK', 'dLKKdLLKKLLllLLKKLLdKKLd', '.ddLLdd.LLddddLL.ddLLdd.' ],
      moves: [{ way: 'rise', x: 4, y: -1, n: 2, h: 6, dx: 3, puff: ['w', 's', 'r'] }, { way: 'rise', x: 16, y: -1, n: 2, h: 6, dx: 3, puff: ['w', 's', 'r'] }, { way: 'glow', x: 10, y: 8, every: 5, frames: [['l..l', '.l..'], ['.l..', 'l..l'], ['..l.', '.ll.']] }] },
    tug: { word: 'furnace raft', rows: [
      '.............cc.........', '.............Cc.........', '.............Cc.........', '......kkkkk..Cc.........', '.....kCCCCCkkCckkk......', '.....kCllCllCCcCCCk.....', '.....kCllCllCCcCllk.....', '...KKkkkkkkkkkkkkkkkKK..', '...KrsrrsrrrsrrsrrrsrK..', '....K*rrrrrrrrrrrrrrK...', '.....KkkkkkkkkkkkkkK....', '..dLLdLllLdLLdLllLdLLd..', '....ddLLdd..ddLLdd......' ],
      moves: [{ way: 'rise', x: 13, y: -1, n: 3, h: 7, dx: 4, puff: ['W', 'w', 's'] }, { way: 'glow', x: 2, y: 11, every: 3, frames: [['..l....d..l....d..l'], ['d..l....d..l....d..'], ['.d..l....d..l....d.']] }] },
    island: { word: 'hot spring', rows: [
      '.........CCCCC..........', '.......CCcCCcCCC........', '.....CCcCCCcCCCcCC......', '......kWWlWWkWWk........', '......kWWlWWkWWk....m...', '......kWWkkWWWWk...mmm..', '...rrrrrrrrrrrrrr...c...', '..rsrrrsrrTttttTrrrrcrr.', '.krrrsrrrTttttttTrrrrrrk', '.k*rrrrrrrTTTTTTrrsrrrkk', 'KkkkkrrkkkrrrrkkrrrkkkkK', '.dLLdKKdLLdKKdLLdKKdLLd.' ],
      moves: [{ way: 'rise', x: 11, y: 6, n: 3, h: 9, dx: -2, puff: ['W', 'w', 'W'] }, { way: 'rise', x: 14, y: 6, n: 2, h: 8, dx: 2, puff: ['w', 'W', 'w'] }] },
    rig: { word: 'steam works', rows: [
      '...sssssss..............', '...krrrrrk.....CC.......', '....rrsrr......cc..CC...', '....krsrk......cc..cc...', '....krsrk..CCCCccCCcc...', '....rrsrr..c...cc..cc...', '...krrsrrk.c.kCCCCCCCCk.', '...krrsrrkCCCkcllcllcck.', '..krrrsrrrk..kcccccccck.', '..krrrsrrrk..kcllcllcck.', '.KkkkkkkkkkkkkkkkkkkkkkK', '.K*rsrrrrsrrrrsrrrrsrrK.', '..dLLdKKdLLdKKdLLdKKdL..' ],
      moves: [{ way: 'rise', x: 5, y: -1, n: 4, h: 7, dx: 3, puff: ['W', 'W', 'w'] }, { way: 'rise', x: 7, y: -1, n: 3, h: 6, dx: 4, puff: ['w', 'W', 'w'] }, { way: 'glow', x: 15, y: 0, every: 4, frames: [['lL'], ['Ll'], ['LL']] }] },
    sub: { word: 'rock mole', rows: [
      '.........kk.............', '........kCCk............', '....kkkkkCCkkkk.........', '...kCCCCCCCCCCCks.......', '..kCCllCCllCCCCcWs......', '..kCCllCCllCCccsWWss....', '..kcCCCCCCCCccccWsWWss..', '..kcccccccccccccsWWsWWs.', '..kc*cccccccccccWsWWs...', '...kKKKKKKKKKKKsWWs.....', '..KrKrKrKrKrKrKKs.......', '...KKKKKKKKKKKK.........' ],
      moves: [{ way: 'turn', x: 16, y: 4, every: 6, frames: [['Ws', 'WWss', 'WsWWss', 'sWWsWWs', 'WsWWs', 'sWs'], ['sW', 'sWWs', 'sWsWWs', 'WsWWsWs', 'sWsWW', 'Wsw']] }, { way: 'rise', x: 3, y: 2, n: 2, h: 5, dx: -3, puff: ['w', 's', 'r'] }] },
  },
};

const neon: Fleet = {
  pal: { K: '#0C0A1C', n: '#1F1A40', m: '#3A3468', M: '#665C9E', p: '#FF3F9E', P: '#FFB3DA', c: '#2FE0E8', C: '#C4FBFF', y: '#FFD84A', g: '#B9EE48', w: '#F2F5FF', r: '#A8226C', t: '#1D7C8C' },
  sink: 2, hulls: {
    carrier: { word: 'night ferry', rows: [
      '......pp.pp.pp..........', '......pP.pP.pP....M.....', '....KKKKKKKKKKKKKKMK....', '....mCmCmCmCmCmCmCmC....', '....mcmcmcmcmcmcmcmc....', '..KKKKKKKKKKKKKKKKKKKK..', '..nyynyynyynyynyynyynn..', '..nyynyynyynyynyynyynn..', '.pppppppppppppppppppppp.', '.nn*nnnnnnnnnnnnnnnnnnn.', '..nmnmnmnmnmnmnmnmnmnn..', '...KKKKKKKKKKKKKKKKKK...', '..p.tt..rr..t..rr.tt.p..' ],
      moves: [{ way: 'glow', x: 6, y: 0, every: 2, frames: [['.'], ['nn', 'nn'], ['.'], ['......nn', '......nn'], ['...nn', '...nn'], ['.']] }, { way: 'turn', x: 2, y: 12, every: 2, frames: [['.'], ['t.pp..tt..r..tt.pp.t']] }] },
    tug: { word: 'noodle boat', rows: [
      '.......rrrrrrrrr........', '.....rrprprprprprr......', '....rrrrrrrrrrrrrrr.....', '.....K...K.....K.K......', '....yyy..KwwwwwKyyy.....', '....yyy..KwgwpwKyyy.....', '.........KwwwwwK........', '.mm...KKKKKKKKKKKKKK.mm.', '.mMmmmmmmmmmmmmmmmmmmMm.', '..m*nnnpnnnpnnnpnnnnnm..', '...mnnnnnnnnnnnnnnnnm...', '....KKKKKKKKKKKKKKKK....', '...y..rr..yy..tt..y.....' ],
      moves: [{ way: 'rise', x: 11, y: -1, n: 3, h: 6, dx: 2, puff: ['w', 'M', 'm'] }, { way: 'glow', x: 4, y: 4, every: 1.3, frames: [['.'], ['yPy'], ['.'], ['............yPy']] }] },
    island: { word: 'arcade', rows: [
      '.....pppppppppppp.......', '.....pKwKwwKwKwwp.......', '.....pppppppppppp.......', '.....KccccKyyyyK..gg.gg.', '.....KcCCcKyKyyK.g..g..g', '.....KccccKyyyyK...ggg..', '.....KwpwpKcgcgK..g.t.g.', '.....KrrrrKttttK....t...', '.....KrrrrKttttK....t...', '..mmmmmmmmmmmmmmmmmmmmm.', '..m*nnnnnnnnnnnnnnnnnnm.', '...KKKKKKKKKKKKKKKKKKK..', '....c.rr.tt..yy..g.t....' ],
      moves: [{ way: 'glow', x: 6, y: 1, every: 2, frames: [['wKwwKwKwwK'], ['KwwKwKwwKw'], ['wwKwKwwKwK']] }, { way: 'glow', x: 6, y: 4, every: 3, frames: [['cg.c'], ['c.gc'], ['cCgc', 'cgcc']] }] },
    rig: { word: 'holo tower', rows: [
      '...........p............', '...........M............', '...........M............', '...........M............', '...........M............', '..........mMm...........', '..........m.m...........', '.........mMMMm..........', '.........m...m..........', '........mMMMMMm.........', '........m.....m.........', '.......KKKKKKKKK........', '......KpcpcpcpcpK.......', '...nn*nnnnnnnnnnnnnn....', '....KKKKKKKKKKKKKKKK....', '....t..rr..t..rr..t.....' ],
      moves: [{ way: 'glow', x: 3, y: 2, every: 4, frames: [['...cccccccccc', '.cc..........cc', '...cccccccccc'], ['...CCcccccccc', '.cc..........cc', '...ccccccCCcc'], ['...ccccCCcccc', '.CC..........cc', '...cccccccccc'], ['...ccccccccCC', '.cc..........CC', '...CCcccccccc']] }, { way: 'glow', x: 11, y: 0, every: 2, frames: [['p'], ['K']] }] },
    sub: { word: 'hover taxi', rows: [
      '..........ggg...........', '.......KKKKKKKK.........', '......KCcKCccCcK........', '.....KCccKcccccCK.......', '...yyyyyyyyyyyyyyyyy....', '..pyyKyKyKyKyyyyyyyyyw..', '..pyy*yyyyyyyyyyyyyyyw..', '...KKKKKKKKKKKKKKKKKK...', '.....cc....cc....cc.....' ],
      moves: [{ way: 'glow', x: 3, y: 9, every: 5, frames: [['..c..t..c..t..c'], ['.t..c..t..c..t.'], ['...t..c..t..c..']] }, { way: 'glow', x: 10, y: 0, every: 1, frames: [['ggg'], ['KKK']] }] },
  },
};

const north: Fleet = {
  pal: { K: '#1B1730', w: '#F4F8FF', W: '#C6D4F0', b: '#8496CC', o: '#C4552A', O: '#F08A3C', y: '#FFD27A', r: '#B23A44', R: '#7E2A40', d: '#4A3550', D: '#8A5A4A', g: '#5B6490', C: '#9FE0F0', c: '#4A8FB0' },
  sink: 0, hulls: {
    carrier: { word: 'snow train', rows: [
      '................K.......', '..wwwwwwww.wwwwwKwww....', '.rrrrrrrrr.rrrrrrrrrr...', '.rCCrCCrCr.rCCrCCrCCCr..', '.rccrccrcr.rccrccrcccCr.', '.rrrrrrrrrKrrrrrrrrrrrrr', '.wwwwwwwwwKwwwwwwwwwwwwy', '.R*RRRRRRRKRRRRRRRRRRRRR', '.KKKKKKKKK.KKKKKKKKKKKK.', 'KgKgKgKgKgKKgKgKgKgKgKgK', 'KKgKgKgKgK.KKgKgKgKgKgK.', '.wwwwwwwwwwwwwwwwwwwwww.' ],
      moves: [{ way: 'turn', x: 0, y: 9, every: 3, frames: [['.'], ['KKgKgKgKgKKKKgKgKgKgKgKK', 'KgKgKgKgKK.KgKgKgKgKgKK.']] }, { way: 'rise', x: 16, y: -1, n: 2, h: 6, dx: -5, puff: ['w', 'W', 'b'] }] },
    tug: { word: 'snowcat', rows: [
      '.......wwwwwwwww........', '......OOOOOOOOOOO.......', '......OCCOCCCCCOO.......', '......OccOcccccCO.......', '...oooOOOOOOOOOOOOo.....', '...oOOOOOOOOOOOOOOOo.bb.', '...o*ooooooooooooooggWb.', '..KKKKKKKKKKKKKKKKK.gWb.', '.KgKgKgKgKgKgKgKgKgKgWb.', '..KKKKKKKKKKKKKKKKK..Wbb', '.wwwwwwwwwwwwwwwwwwwwwww' ],
      moves: [{ way: 'glow', x: 11, y: -1, every: 2, frames: [['y'], ['o']] }, { way: 'rise', x: 4, y: 2, n: 3, h: 7, dx: -3, puff: ['W', 'b', 'g'] }, { way: 'turn', x: 1, y: 8, every: 3, frames: [['.'], ['KKgKgKgKgKgKgKgKgKK']] }] },
    island: { word: 'igloo', rows: [
      '.........wwwwwww........', '.......wwWwwwwWwww......', '......wWwwwwWwwwwWw.....', '.....wwwwWwwwwwWwwwb....', '....wWwwwwwWwwwwwWwwb...', '...wwwWwwbbbbbwwWwwwwb..', '...wWwwwbKyyyKbwwwwWwb..', '...wwwwWbyyOyybwWwwwwb..', '...wWwwwbyOOOybwwwwWwb..', '...w*wwWbyOOOybwWwwwwb..', '..WWWWWWWWWWWWWWWWWWWWW.' ],
      moves: [{ way: 'rise', x: 13, y: -1, n: 3, h: 7, dx: 3, puff: ['W', 'b', 'g'] }, { way: 'glow', x: 10, y: 7, every: 4, frames: [['y.O'], ['.Oy'], ['O.y']] }] },
    rig: { word: 'weather station', rows: [
      '........................', '......K.................', '......K.....wwwwwwww....', '......K....wrrrrrrrrw...', '.....gKg..wrrrrrrrrrrw..', '......K....DyyDDDyyD....', '.....gKg...DyyDdDyyD....', '......K....DDDDdDDDD....', '.....gKg...D*DDdDDDD....', '....g.K.g..dd..dd.dd....', '.wwwwwwwwwwwwwwwwwwwwww.' ],
      moves: [{ way: 'turn', x: 3, y: 0, every: 5, frames: [['O.....O', '.KKKKK.'], ['.O...O.', '..KKK..'], ['...O...', '...K...'], ['.O...O.', '..KKK..']] }, { way: 'rise', x: 17, y: 1, n: 2, h: 7, dx: 3, puff: ['W', 'b', 'g'] }] },
    sub: { word: 'snowmobile', rows: [
      '............KK..........', '...........KCK..........', '..........KCCrrr........', '.KKKKKKKKrrrrrrrrK......', '.KrrrrrrrrrrrrrrrrK.....', '..K*rwwrrrrwwrrrrryK....', '...KKKKKKKKKKKKKKKK.....', '..KgKgKgKgKgK...g..g....', '...KKKKKKKKK..KKKKKKKKK.', '.wwwwwwwwwwwwwwwwwwwwww.' ],
      moves: [{ way: 'glow', x: 19, y: 5, every: 2, frames: [['yyy', '.yyyy'], ['yy', '.yyy']] }, { way: 'rise', x: 1, y: 7, n: 2, h: 4, dx: -3, puff: ['w', 'W', 'w'] }] },
  },
};

const islands: Fleet = {
  pal: { K: '#3B2A4E', v: '#6E4A80', V: '#A97CB0', o: '#D9733C', O: '#FFB070', r: '#C93F55', R: '#8E2C4A', w: '#FFF6E6', W: '#E6CFB4', g: '#4F9A54', G: '#8CCB6A', b: '#4F74C4', B: '#A9C4F5', y: '#FFD75A', d: '#7E5238', D: '#B98256' },
  sink: 2, hulls: {
    carrier: { word: 'airship', rows: [
      '.......rrrrrrrrrr.......', '.rr.rrrwwwwwwwwwwrrr....', '.rrrrwwwwwwwwwwwwwwwrr..', '.rrrrrrrrrrrrrrrrrrrrrr.', '.rrROOOOOOOOOOOOOOOOORr.', '.rr.RRooooooooooooooRR..', '......RRRoooooooooRR....', '.........RRRRRRRRR......', '........K..K..K..K......', '.......DDDDDDDDDDDD.....', '.......ByByByByByBD.....', '.......d*dddddddddd.....' ],
      moves: [{ way: 'turn', x: 4, y: 9, every: 8, frames: [['..K', 'KKK', '..K'], ['.K', 'KKK', '.K'], ['K', 'KKK', 'K']] }] },
    tug: { word: 'balloon', rows: [
      '.........rwwwwr.........', '.......rrrwwwwrrr.......', '......rrrwwwwwwrrr......', '......rrrwwwwwwrrr......', '......rrrwwwwwwrrr......', '......rrrwwwwwwrrr......', '.......RrrwwwwrrR.......', '........RrwwwwrR........', '.........RrwwrR.........', '.........K....K.........', '..........K..K..........', '.........DDDDDD.........', '.........d*DDdd.........', '.........dddddd.........' ],
      moves: [{ way: 'glow', x: 11, y: 9, every: 2, frames: [['yO', 'OO'], ['OO', '..'], ['yy', 'yO'], ['.']] }] },
    island: { word: 'windmill', rows: [
      '........................', '...........oo...........', '..........oooo..........', '.........oooooo.........', '.........wWwwWw.........', '.........wwwwww....G....', '.........wWwwWw...GGG...', '........wwwddwww...G....', '..GGGGGGGGGddGGGGGGdGG..', '.gGgGGgGGGgGGGGgGGgGGGg.', '..dDdDDdDDDdDDdDDdDDDd..', '...vd*DdDDvDDdDDdDDdv...', '.....vdDDvdDDvdDDv......', '.......vvdDvvdv.........', '.........vvdv...........', '...........v............' ],
      moves: [{ way: 'turn', x: 7, y: 0, every: 3, frames: [['KK.......KK', '.KK.....KK.', '...K...K...', '....K.K....', '.....K.....', '....K.K....', '...K...K...', '.KK.....KK.'], ['....KK.....', '....KK.....', '.....K.....', 'KK...K.....', 'KKKKKKKKKKK', '.....K...KK', '.....K.....', '.....KK....', '.....KK....']] }] },
    rig: { word: 'sky lighthouse', rows: [
      '.........KKKK...........', '.........KyyK...........', '.........KyyK...........', '........rrrrrr..........', '.........wwwW...........', '.........wwbW...........', '.........rrrR...........', '.........wwwW...........', '.........wbwW...........', '........rrrrrR..........', '........wwwwwW..........', '...GGGGGwwddwWGGGGG.....', '..gGgGGgGGGGGgGGgGGg....', '...d*DDdDDdDDdDDdDd.....', '....vvdDvdDDvdDvv.......', '......vvvdDvv...........', '.........vv.............' ],
      moves: [{ way: 'glow', x: 0, y: 0, every: 1, frames: [['yy', 'yyyyy', 'yy'], ['.'], ['.....................yy', '..............yyyyyyyyy', '.....................yy'], ['.']] }] },
    sub: { word: 'little plane', rows: [
      '.....wwwwwwwwwwwwW......', '......K..K....K..K......', '.r....K..K....K..K......', '.rr...ooooooooooooo.....', '.rrroooOOoBBoOOOoooo....', '..oooooooooooooooooo....', '....RR*RRRRRRRRRRRR.....', '.....wwwwwwwwwwwwW......', '.........K....K.........', '........KKK..KKK........' ],
      moves: [{ way: 'turn', x: 20, y: 2, every: 8, frames: [['.K', '.K', 'K.', '.K', '.K'], ['.', '.', 'KK', '.', '.'], ['.', '.K', 'K.', '.K', '.']] }] },
  },
};

const forest: Fleet = {
  pal: { K: '#0F1A22', d: '#3A2433', b: '#6B4634', B: '#A9774A', m: '#2B5A3C', M: '#4F9A54', g: '#2F8A6A', G: '#9CF0C0', p: '#8E3A86', P: '#E070C0', y: '#FFD27A', Y: '#FFF0B8', w: '#F3EAD0', W: '#C4B898', r: '#C8483F', t: '#1F5A5A', T: '#3F9A7A' },
  sink: 2, hulls: {
    carrier: { word: 'log house', rows: [
      '......PPP........MM.....', '.....PPwPP..r...MMMM....', '.......w...rwr...MM.....', '.......w....w....b......', '..mMMMmMMmMMMMmMMmMMm...', '.bBBBBBBBBBBBBBBBBBBBbb.', 'bBBKyyKBBKyyKBBKyyKBdddb', 'bBBKyyKBBKyyKBBKyyKBdBdb', 'bb*BBBBBBBBBBBBBBBBBBddb', '.bbbbbbbbbbbbbbbbbbbbbb.', '..tTTTTtTTTTTtTTTTTtTT..', '....tttTTTttTTTTTttt....' ],
      moves: [{ way: 'glow', x: 3, y: -3, every: 1.5, frames: [['G', '..........G'], ['.G', '...........G'], ['.', '..G......G'], ['...............G', '.G']] }] },
    tug: { word: 'snail house', rows: [
      '..........KK............', '.........bBBb...........', '.......PPPPPPP..........', '.....PPpPPPPPpPP........', '....PPpPPPPPPPpPP..G..G.', '....PpPPyyPyyPPpP..w..w.', '....PpPPyyPyyPPpP.wwwww.', '....PPpPPPPPPPpPP.wKwKw.', '...wwppPPPbbPPppwwwwwww.', '..wwww*wwwbbwwwwwwwwww..', '...WWWWWWWWWWWWWWWWW....', '.tTTTTTTTTTTTTTTTTTTTt..', '...tttTTTTTTTTTTTttt....' ],
      moves: [{ way: 'rise', x: 11, y: -1, n: 3, h: 6, dx: 2, puff: ['W', 'T', 't'] }] },
    island: { word: 'mushroom house', rows: [
      '.........GGGGGG.........', '......GGGwwGGGGGG.......', '....GGGGGGGGGwwGGGG.....', '...GGwwGGGGGGGGGGwGGG...', '..GGGGGGGwGGGGGGGGGGGG..', '...gggggggggggggggggg...', '......wwwwwwwwwwwW......', '......wKyKwwwwKyKW......', '......wKyKwbbwKyKW......', '......w*wwwbBwwwwW......', '.....wwwwwwbBwwwwWW.....', '.tTTTTTTTTTTTTTTTTTTTTt.', '...tttTTTTTTTTTTTTttt...' ],
      moves: [{ way: 'glow', x: 2, y: 1, every: 1.2, frames: [['.......Y'], ['.............', '...........Y'], ['.', '.', '...Y'], ['.', '.', '...............Y']] }] },
    rig: { word: 'lantern tree', rows: [
      '........MMMMMMM.........', '.....MMMMmMMMMMMM.......', '....MMmMMMMmMMMMMM......', '....mMMMMmMMMMMmMM......', '.....mm.bBbmmm.mm.......', '.....K..bB......K.......', '.....K..bBbbbb..K.......', '..........bBB...........', '..........BB............', '.........bB.............', '........bBBb............', '.......bb*Bbb...........', '.tTTTTTTTTTTTTTTTTTt....', '...tttTTTTTTTTTttt......' ],
      moves: [{ way: 'turn', x: 4, y: 7, every: 1.2, frames: [['yyy.........yyy', 'yYy.........yYy', '.K...........K.'], ['.yyy.......yyy.', '.yYy.......yYy.', '..K.........K..']] }] },
    sub: { word: 'pea boat', rows: [
      '......M.................', '......MM................', '.......M.........M......', '..MM..MM......MMMM......', '..MMMMMMMMMMMMMMMM......', '...mGGGMGGGMGGGMm.......', '...mGYGMGYGMGYGMm.......', '....mmm*mmmmmmm.........', '.ttTTTTTTTTTTTTTTtt.....' ],
      moves: [{ way: 'glow', x: 5, y: 6, every: 1.5, frames: [['Y'], ['....Y...Y'], ['Y...Y'], ['........Y']] }] },
  },
};

export const FLEETS = { orbit, volcano, neon, north, islands, forest };

// The flag of a project in each world: burnt cloth, a lit sign, a beam of light, a split pennon, a kite, a leaf.
export const PENNANTS: Record<keyof typeof FLEETS, Pennant> = {
  orbit: { pole: '#9AA2BC', short: ['P.PP.P', '.PPPP.', 'P.PP.P', '.PPPP.'], long: ['P.PP.PP.PP', '.PPPPPPPP.', 'P.PP.PP.PP', '.PPPPPPPP.'] },
  volcano: { pole: '#A8592F', short: ['PPPPP.', 'PPPPPP', 'PPPP..', 'P.PP..'], long: ['PPPPPPPP..', 'PPPPPPPPPP', 'PPPPPPPP..', 'PPP.PP.P..'] },
  neon: { pole: '#665C9E', pal: { K: '#0C0A1C', w: '#F2F5FF' }, short: ['PPPPPP', 'PKwwKP', 'PKKwwP', 'PPPPPP'], long: ['PPPPPPPPPP', 'PKwwKwKwwP', 'PKKwwwKKwP', 'PPPPPPPPPP'] },
  north: { pole: '#8A5A4A', pal: { w: '#F4F8FF' }, short: ['wwwwww', 'PPPP..', 'PPPP..', 'PPPPPP'], long: ['wwwwwwwwww', 'PPPPPPPP..', 'PPPPPP....', 'PPPPPPPPPP'] },
  islands: { pole: '#FFF6E6', pal: { w: '#FFF6E6' }, short: ['.PwP..', 'PPwPP.', 'wwwwww', '.PwP..'], long: ['..PPwPP...', '.PPPwPPPP.', 'wwwwwwwwww', '..PPwPP...'] },
  forest: { pole: '#A9774A', pal: { m: '#2B5A3C' }, short: ['.PPPP.', 'PPPPPP', 'mmmmm.', '.PPP..'], long: ['..PPPPPP..', 'PPPPPPPPPP', 'mmmmmmmm..', '..PPPPP...'] },
};
