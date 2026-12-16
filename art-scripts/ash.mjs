/**
 * Draws Cinderwatch's own art: the ash tileset, the townsfolk, the vermin
 * and the item icons. Original work, no source images.
 *
 *   node art-scripts/ash.mjs
 *
 * Everything is drawn on a half-size grid and doubled, so one drawn pixel is
 * 2x2 on screen. The output is the PNG files in content/; the .tileset.json
 * and .sprite.json files next to them are edited by hand.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const content = fileURLToPath(new URL('../content/', import.meta.url));

// --- A small canvas and PNG writer ---------------------------------------

const rgba = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).concat(255);

class Canvas {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
  }
  set(x, y, hex) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.data.set(rgba(hex), (y * this.width + x) * 4);
  }
  rect(x, y, w, h, hex) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, hex);
  }
  ellipse(cx, cy, rx, ry, hex) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, hex);
  }
  /** Rows of characters; each names a colour of `palette`, '.' is empty. */
  art(x, y, rows, palette) {
    rows.forEach((row, j) => {
      [...row].forEach((c, i) => {
        if (c !== '.') this.set(x + i, y + j, palette[c]);
      });
    });
  }
  save(file, scale = 2) {
    const w = this.width * scale;
    const h = this.height * scale;
    const raw = Buffer.alloc((w * 4 + 1) * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const from = (Math.floor(y / scale) * this.width + Math.floor(x / scale)) * 4;
        raw.set(this.data.subarray(from, from + 4), y * (w * 4 + 1) + 1 + x * 4);
      }
    const chunk = (type, data) => {
      const body = Buffer.concat([Buffer.from(type), data]);
      const out = Buffer.alloc(body.length + 8);
      out.writeUInt32BE(data.length, 0);
      body.copy(out, 4);
      out.writeUInt32BE(crc32(body), body.length + 4);
      return out;
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(w, 0);
    header.writeUInt32BE(h, 4);
    header.set([8, 6, 0, 0, 0], 8);
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const png = [signature, chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))];
    writeFileSync(content + file, Buffer.concat(png));
    console.log(`${file}: ${w}x${h}`);
  }
}

/** Repeatable noise: the same pixel gets the same value in every run. */
const noise = (x, y, seed) => {
  let n = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(seed + 1, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
};

// --- Tiles (16x16 each, 8 per row) ---------------------------------------

const tiles = new Canvas(128, 80);
let tile = 0;
const draw = (paint) => {
  const ox = (tile % 8) * 16;
  const oy = Math.floor(tile / 8) * 16;
  paint({
    speckle(base, light, dark, seed) {
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          const n = noise(x, y, seed);
          tiles.set(ox + x, oy + y, n < 0.07 ? dark : n > 0.93 ? light : base);
        }
    },
    set: (x, y, c) => tiles.set(ox + x, oy + y, c),
    rect: (x, y, w, h, c) => tiles.rect(ox + x, oy + y, w, h, c),
    ellipse: (x, y, rx, ry, c) => tiles.ellipse(ox + x, oy + y, rx, ry, c),
    art: (rows, palette) => tiles.art(ox, oy, rows, palette),
  });
  tile++;
};

const ash = (t, seed) => t.speckle('#6f6a68', '#7d7875', '#615c5b', seed);
const cave = (t, seed) => t.speckle('#4a3f3d', '#564a47', '#3e3433', seed);
const bones = (t, rubble) => {
  t.rect(3, 5, 5, 1, '#cfc4b0');
  t.rect(2, 4, 1, 3, '#cfc4b0');
  t.rect(8, 4, 1, 3, '#cfc4b0');
  t.rect(9, 11, 4, 2, rubble);
  t.rect(5, 12, 2, 2, rubble);
};
const rock = (t) => {
  t.rect(0, 0, 16, 16, '#231c1f');
  for (const [x, y, w, h] of [[0, 1, 7, 5], [8, 0, 7, 6], [2, 7, 8, 4], [11, 7, 5, 5], [0, 12, 6, 4], [7, 12, 8, 4]]) {
    t.rect(x, y, w, h, '#30272a');
    t.rect(x, y, w, 1, '#403438');
  }
};
const beacon = (t, flame) => {
  t.speckle('#8a8580', '#96918b', '#7c7772', 8);
  t.ellipse(7.5, 10.5, 6, 4.5, '#3a3638');
  t.ellipse(7.5, 9.5, 5, 3.5, '#57525a');
  t.ellipse(7.5, 9, 4, 2.5, '#b8401c');
  t.art(flame, { r: '#d9531e', o: '#f58a2a', y: '#ffd35c', w: '#fff3c0' });
};

draw((t) => ash(t, 1)); // 0 ash
draw((t) => { // 1 ash with live cinders
  ash(t, 2);
  for (const [x, y] of [[3, 4], [11, 2], [8, 9], [13, 12], [4, 13]]) {
    t.set(x, y, '#d9531e');
    t.set(x + 1, y, '#8c3b22');
  }
});
draw((t) => { // 2 trodden road
  t.speckle('#8d7a64', '#9a8770', '#7d6b57', 3);
  for (const [x, y] of [[2, 5], [9, 3], [6, 11], [12, 13]]) t.rect(x, y, 3, 1, '#75634f');
});
draw((t) => { // 3 plank floor
  t.rect(0, 0, 16, 16, '#8a6240');
  for (let y = 3; y < 16; y += 4) t.rect(0, y, 16, 1, '#64452c');
  for (const [x, y] of [[5, 0], [12, 4], [3, 8], [10, 12]]) t.rect(x, y, 1, 3, '#64452c');
});
const keepWall = (t) => {
  t.rect(0, 0, 16, 16, '#3b383f');
  for (let row = 0; row < 4; row++)
    for (let x = row % 2 === 0 ? 0 : -4; x < 16; x += 8)
      for (let i = Math.max(0, x); i < Math.min(16, x + 7); i++) {
        t.rect(i, row * 4, 1, 3, '#5d5963');
        t.set(i, row * 4, '#716d78');
      }
};
draw((t) => keepWall(t)); // 4 keep wall
draw((t) => { // 5 cistern
  t.rect(0, 0, 16, 16, '#2c4a5c');
  for (const [x, y] of [[2, 3], [9, 6], [4, 10], [11, 13]]) t.rect(x, y, 4, 1, '#4d7287');
});
draw((t) => { // 6 burnt tree
  ash(t, 6);
  t.art(
    [
      '................',
      '...k.....k......',
      '...kk...kk..k...',
      '....kk..k..kk...',
      '.k...kk.k.kk....',
      '.kk...kkkkk.....',
      '..kkk..kkk......',
      '....kkkkkb......',
      '......kkkb......',
      '......kkb.......',
      '......kkb.......',
      '......kkb.......',
      '......kkb.......',
      '.....kkkbb......',
      '....kk.kk.bb....',
      '................',
    ],
    { k: '#221c1e', b: '#3d3133' },
  );
});
draw((t) => { // 7 doorway
  t.rect(0, 0, 16, 16, '#4b2f1b');
  t.rect(1, 0, 14, 16, '#7a4e2b');
  for (const x of [5, 10]) t.rect(x, 0, 1, 16, '#5c3920');
  for (const y of [3, 12]) t.rect(1, y, 14, 1, '#8f8a86');
  t.rect(12, 7, 2, 2, '#d8b04a');
});
draw((t) => { // 8 paving
  t.rect(0, 0, 16, 16, '#6f6a66');
  for (const [x, y] of [[0, 0], [8, 0], [0, 8], [8, 8]]) {
    t.rect(x, y, 7, 7, '#8a8580');
    t.rect(x, y, 7, 1, '#96918b');
  }
});
const flameA = ['.......y........', '......oy........', '.....ooy.o......', '.....oyyoo......', '....royyyor.....', '....ooywyoo.....', '....roywyor.....', '.....rooor......'];
const flameB = ['................', '........y.......', '.....o.yo.......', '.....ooyoo......', '....roywyo......', '....oyywyor.....', '....roywwor.....', '.....rooor......'];
draw((t) => beacon(t, flameA)); // 9 beacon, flame 1
draw((t) => beacon(t, flameB)); // 10 beacon, flame 2
// The beacon players feed is an entity, so it has a sprite without the paving.
const brazier = new Canvas(32, 16);
[flameA, flameB].forEach((flame, i) => {
  const x = i * 16;
  brazier.ellipse(x + 7.5, 10.5, 6, 4.5, '#3a3638');
  brazier.ellipse(x + 7.5, 9.5, 5, 3.5, '#57525a');
  brazier.ellipse(x + 7.5, 9, 4, 2.5, '#b8401c');
  brazier.art(x, 0, flame, { r: '#d9531e', o: '#f58a2a', y: '#ffd35c', w: '#fff3c0' });
});
brazier.save('sprites/beacon.png');
draw((t) => { // 11 way down or out
  cave(t, 11);
  t.ellipse(7.5, 8.5, 7.4, 6.8, '#8c3b22');
  t.ellipse(7.5, 8.5, 6.2, 5.6, '#1b1416');
  t.ellipse(7.5, 9.5, 4, 3.4, '#0a0708');
});
draw((t) => cave(t, 12)); // 12 cave floor
draw((t) => rock(t)); // 13 cave rock
draw((t) => { // 14 ember vein
  rock(t);
  for (const [x, y] of [[3, 3], [4, 4], [5, 5], [6, 5], [7, 6], [8, 7], [9, 7], [10, 8], [11, 9], [11, 10], [12, 11]]) {
    t.set(x, y, '#ffb040');
    t.set(x, y + 1, '#d9531e');
  }
});
draw((t) => { // 15 bones and rubble
  cave(t, 15);
  bones(t, '#635653');
});
draw((t) => { // 16 keep wall with a lantern
  keepWall(t);
  t.rect(7, 2, 2, 2, '#2b2120');
  t.rect(5, 4, 6, 8, '#2b2120');
  t.rect(6, 5, 4, 6, '#ffb040');
  t.rect(7, 6, 2, 4, '#fff3c0');
});
// The Sunken Works: an older people's flagstones and masonry, and their lamps.
const worksWall = (t) => {
  t.rect(0, 0, 16, 16, '#1f2629');
  for (let row = 0; row < 2; row++)
    for (let x = row === 0 ? 0 : -6; x < 16; x += 12)
      for (let i = Math.max(0, x); i < Math.min(16, x + 11); i++) {
        t.rect(i, row * 8, 1, 7, '#3c484b');
        t.set(i, row * 8, '#53625f');
        t.set(i, row * 8 + 6, '#2f3a3d');
      }
  for (const [x, y] of [[4, 3], [5, 4], [5, 5], [11, 10], [10, 11], [10, 12]]) t.set(x, y, '#1f2629');
};
const worksFloor = (t) => {
  t.speckle('#39403f', '#434b49', '#2f3635', 17);
  t.rect(0, 0, 16, 1, '#2a302f');
  t.rect(0, 0, 1, 16, '#2a302f');
  for (const [x, y] of [[6, 4], [7, 5], [8, 5], [9, 6], [9, 7], [10, 8]]) t.set(x, y, '#262c2b');
};
draw((t) => worksFloor(t)); // 17 works floor
draw((t) => worksWall(t)); // 18 works wall
draw((t) => { // 19 works wall with a lamp that never went out
  worksWall(t);
  t.rect(5, 3, 6, 9, '#171c1e');
  t.rect(6, 4, 4, 7, '#4fb3a5');
  t.rect(7, 5, 2, 5, '#d4fff2');
});
const slag = (t, shift) => {
  t.rect(0, 0, 16, 16, '#b8401c');
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const n = Math.sin((x + shift) * 0.8 + Math.sin(y * 0.7) * 2) + noise(x, y, 20 + shift) * 0.8;
      if (n > 1.1) t.set(x, y, '#ffb040');
      else if (n > 0.5) t.set(x, y, '#e8641f');
      else if (n < -0.7) t.set(x, y, '#6b2417');
    }
};
draw((t) => slag(t, 0)); // 20 slag, flowing 1
draw((t) => slag(t, 3)); // 21 slag, flowing 2
const deepFloor = (t, seed) => t.speckle('#2c2529', '#3a3036', '#221c20', seed);
draw((t) => deepFloor(t, 22)); // 22 deep floor
draw((t) => { // 23 deep rock
  t.rect(0, 0, 16, 16, '#0f0b0e');
  t.art(
    ['...aaaa.....aaa.', '..abbbba...abba.', '.abbbbcc..abbcc.', '.bbbbcc..abbbcc.', '.bbbcc...bbbcc..', '..ccc..a..ccc...', '......aba.......', '.aaa.abbbaa..aa.', 'abbbaabbbbba.ba.', 'bbbccbbbbbcc.bb.', 'bbcc.bbbbcc..bcc', '.cc...cccc....c.', '...aaa....aaaa..', '..abbba..abbbba.', '..bbbcc..bbbbcc.', '...ccc....cccc..'],
    { a: '#453a44', b: '#272027', c: '#1a151a' },
  );
});
draw((t) => { // 24 bones on the works floor
  worksFloor(t);
  bones(t, '#56615e');
});
draw((t) => { // 25 bones on the deep floor
  deepFloor(t, 25);
  bones(t, '#453a40');
});
const deepAsh = (t) => {
  t.speckle('#5d5856', '#686361', '#524d4c', 26);
  for (const [x, y, w] of [[1, 3, 5], [9, 6, 5], [3, 10, 6], [10, 13, 4]]) t.rect(x, y, w, 1, '#4c4746');
};
draw((t) => deepAsh(t)); // 26 deep ash, slow to walk through
draw((t) => { // 27 a stake with a rag on it: the corner of a plot
  deepAsh(t);
  t.rect(7, 4, 2, 10, '#2b2120');
  t.rect(7, 4, 1, 9, '#94806c');
  t.rect(9, 4, 4, 3, '#b8401c');
  t.rect(9, 4, 4, 1, '#e8641f');
});
const builtWall = (t) => {
  t.rect(0, 0, 16, 16, '#3a3638');
  for (const [x, y, w, h] of [[0, 1, 6, 4], [7, 0, 8, 5], [1, 6, 8, 4], [10, 6, 6, 4], [0, 11, 5, 4], [6, 11, 9, 4]]) {
    t.rect(x, y, w, h, '#8b878b');
    t.rect(x, y, w, 1, '#b3afb0');
    t.rect(x, y + h - 1, w, 1, '#66626a');
  }
};
draw((t) => builtWall(t)); // 28 a wall players build
const camp = (t, flame) => {
  deepAsh(t);
  t.ellipse(7.5, 11, 6.5, 4, '#3a3638');
  for (const [x, y] of [[1, 10], [3, 13], [7, 14], [11, 13], [13, 10]]) t.rect(x, y, 2, 2, '#8b878b');
  t.rect(4, 10, 8, 2, '#6b4729');
  t.rect(5, 12, 6, 1, '#4a2f1c');
  t.art(['', '', '', ...flame], { r: '#d9531e', o: '#f58a2a', y: '#ffd35c', w: '#fff3c0' });
};
draw((t) => camp(t, flameA)); // 29 a forward camp's fire 1
draw((t) => camp(t, flameB)); // 30 a forward camp's fire 2
const greatBrazier = (t, flame) => {
  deepAsh(t);
  t.ellipse(7.5, 13, 7, 2.5, '#2b2626');
  t.rect(3, 11, 2, 4, '#3a3638');
  t.rect(11, 11, 2, 4, '#3a3638');
  t.ellipse(7.5, 9.5, 7, 3.5, '#57525a');
  t.ellipse(7.5, 8.5, 6, 2.5, '#b8401c');
  t.rect(1, 9, 13, 1, '#c98a2b');
  t.art(['', ...flame], { r: '#d9531e', o: '#f58a2a', y: '#ffd35c', w: '#fff3c0' });
};
draw((t) => greatBrazier(t, flameA)); // 31 great brazier 1
draw((t) => greatBrazier(t, flameB)); // 32 great brazier 2
draw((t) => { // 33 a glass lamp from the Sunken Works
  deepAsh(t);
  t.rect(4, 13, 8, 2, '#2f3635');
  t.rect(7, 10, 2, 3, '#4b5654');
  t.rect(4, 2, 8, 8, '#171c1e');
  t.rect(5, 3, 6, 6, '#4fb3a5');
  t.rect(6, 4, 4, 4, '#d4fff2');
  t.rect(5, 1, 6, 1, '#4b5654');
});
draw((t) => { // 34 a warning sign at the edge of the outer waste: past it, players fight players
  deepAsh(t);
  t.rect(7, 8, 2, 7, '#2b2120');
  t.rect(7, 8, 1, 6, '#94806c');
  t.rect(2, 1, 12, 8, '#1d1719');
  t.rect(3, 2, 10, 6, '#c9b48a');
  for (let i = 0; i < 5; i++) {
    t.rect(4 + i * 2, 3 + i, 2, 1, '#b8401c');
    t.rect(10 - i * 2, 3 + i, 2, 1, '#b8401c');
  }
});
tiles.save('tilesets/ash.png');

// What players build: the shed stands in the world, the rest are pictures for the build window.
const builds = new Canvas(96, 16);
builds.art(
  0,
  0,
  ['.......kk', '.....kkRRkk', '...kkRRrrRRkk', '.kkRRrrrrrrRRkk', 'kRRrrrrrrrrrrRRk', 'kkkkkkkkkkkkkkkk', '.kbbbkbbbbkbbbk', '.kblbkbllbkblbk', '.kbbbkkkkkkbbbk', '.kbbbkddddkbbbk', '.kllbkdddgkbllk', '.kbbbkddddkbbbk', '.kbbbkddddkbbbk', '.kbblkddddkblbk', '.kbbbkddddkbbbk', '.kkkkkkkkkkkkkk'],
  { k: '#1d1719', r: '#6d717b', R: '#8f8a86', b: '#7a4e2b', l: '#9a6b42', d: '#4b2f1b', g: '#f2c14e' },
);
[28, 3, 29, 31, 33].forEach((from, i) => {
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const at = ((Math.floor(from / 8) * 16 + y) * tiles.width + (from % 8) * 16 + x) * 4;
      builds.data.set(tiles.data.subarray(at, at + 4), (y * builds.width + (i + 1) * 16 + x) * 4);
    }
});
builds.save('sprites/builds.png');

// --- Townsfolk (16x16; rows south, west, east, north; idle, step, step) ---

const bodies = {
  south: ['.....hhhhhh.....', '....hhhhhhhh....', '....hssssssh....', '....hsksskshh...', '....hssssss.....', '.....ssssss.....', '....cccttccc....', '...ccccttcccc...', '...ccccttcccc...', '...sccbbbbccs...', '....cccttccc....', '....cccccccc....'],
  north: ['.....hhhhhh.....', '....hhhhhhhh....', '....hhhhhhhh....', '....hhhhhhhh....', '....hhhhhhhh....', '.....hhhhhh.....', '....cccccccc....', '...cccccccccc...', '...cccccccccc...', '...sccbbbbccs...', '....cccccccc....', '....cccccccc....'],
  west: ['.....hhhhhh.....', '....hhhhhhhh....', '....sssshhhh....', '....sksshhhh....', '....sssshhh.....', '.....sssss......', '.....tcccc......', '....tccccccc....', '....tcccsccc....', '....tbbbsbbb....', '.....ccccccc....', '.....ccccccc....'],
};
bodies.east = bodies.west.map((row) => [...row].reverse().join(''));
const legs = {
  front: [['.....ll..ll.....', '.....ll..ll.....', '.....ee..ee.....'], ['.....ll..ll.....', '.....ll..ee.....', '.....ee.........'], ['.....ll..ll.....', '.....ee..ll.....', '.........ee.....']],
  side: [['......llll......', '......llll......', '......eeee......'], ['.....ll..ll.....', '....ll....ll....', '....ee....ee....'], ['......llll......', '.......ll.......', '......eeee......']],
};
const folk = (file, colours) => {
  const palette = { s: '#d9a47c', k: '#1d1719', l: '#3a3238', e: '#241c1c', b: '#2b2120', ...colours };
  const sheet = new Canvas(48, 64);
  ['south', 'west', 'east', 'north'].forEach((direction, row) => {
    const gait = direction === 'south' || direction === 'north' ? legs.front : legs.side;
    gait.forEach((pair, column) => {
      sheet.art(column * 16, row * 16 + 1, [...bodies[direction], ...pair], palette);
    });
  });
  sheet.save(`sprites/${file}.png`);
};
folk('delver', { h: '#5b3b26', c: '#8c4a2f', t: '#d8b070' });
folk('warden', { h: '#b9b4ae', c: '#34455c', t: '#d9722e' });
folk('quartermaster', { h: '#2b2327', c: '#5f6b3c', t: '#c9b487', s: '#a86f4c' });

// --- Vermin (idle, step, step) -------------------------------------------

const ratBody = ['................', '................', '................', '................', '................', '...d.d..........', '..dbdbdddd......', '..bbbbbbbbbd....', '.bebbbbgbbbbd...', 'nbbbbbbbbgbbbt..', '.bbbbbgbbbbbb.t.', '...bbbbbbbbb...t'];
const ratLegs = [['...dd...dd....t.', '...n....n....t..'], ['..dd.....dd...t.', '..n.......n..t..'], ['....dd.dd.....tt', '....n..n........']];
const rat = (file, palette, scale = 2) => {
  const sheet = new Canvas(48, 16);
  ratLegs.forEach((pair, column) => {
    sheet.art(column * 16, 1, [...ratBody, ...pair], palette);
  });
  sheet.save(`sprites/${file}.png`, scale);
};
rat('ash_rat', { b: '#8f8986', d: '#5e5856', g: '#a8a29e', e: '#1a1415', n: '#c48a86', t: '#b07c78' });
rat('cinder_rat', { b: '#453537', d: '#2a1f21', g: '#f07a28', e: '#ffd35c', n: '#b8401c', t: '#8c3b22' });
// The Broodmother is the same animal at twice the size.
rat('broodmother', { b: '#5a2f2c', d: '#2d1618', g: '#ffb040', e: '#ffe98a', n: '#d9531e', t: '#a33a22' }, 4);

// --- Shadows (idle, drift, drift) ----------------------------------------

const shadowArms = ['..v..........v..', '.vv..........vv.', '..vv........vv..'];
const shadow = (file, palette, scale) => {
  const sheet = new Canvas(48, 16);
  shadowArms.forEach((arms, column) => {
    const tail = [['....vv.vv.vv....', '.....v..v..v....'], ['...vv.vv.vv.....', '...v..v..v......'], ['.....vv.vv.vv...', '......v..v..v...']][column];
    sheet.art(column * 16, 0, ['......v..v......', '.....vvvvvv.....', '....vvvvvvvv....', '....vvevvevv....', '....vvevvevv....', '....vvvvvvvv....', '...vvvdddvvvv...', arms, '..vvvvddvvvvvv..', '...vvvvvvvvvv...', '...vvvdvvdvvv...', '....vvvvvvvv....', '....vvvvvvvv....', '....vvvvvvv.....', ...tail], palette);
    sheet.art(column * 16 + 4, 7, ['vvddddvv'], palette);
  });
  sheet.save(`sprites/${file}.png`, scale);
};
shadow('shade', { v: '#2a2440', d: '#171226', e: '#9fd8ff' }, 2);
shadow('ash_stalker', { v: '#3c3236', d: '#1c1518', e: '#ff7a3c' }, 3);

// --- The deep Warren (idle, step, step) ----------------------------------

const beast = (file, rows, steps, palette, scale = 2) => {
  const sheet = new Canvas(48, 16);
  steps.forEach((legs, column) => {
    sheet.art(column * 16, 0, [...rows, ...legs], palette);
  });
  sheet.save(`sprites/${file}.png`, scale);
};
beast(
  'soot_crawler',
  ['', '', '', '', '', '.....kkkkk', '....kbbbbbk', '...kbbgbgbbk', '..kkbbbbbbbkkk', '.kebebbgbbbbbbk', '.kbbbbbbbgbbbk'],
  [['..kkkkkkkkkkk', '..k..k..k..k', '.k..k....k..k', '.k..k....k..k'], ['..kkkkkkkkkkk', '.k..k...k...k', '.k...k..k....k', 'k....k...k...k'], ['..kkkkkkkkkkk', '...k..k...k..k', '..k..k....k...k', '..k..k...k....k']],
  { k: '#14171a', b: '#39434a', g: '#5f7078', e: '#8fffe6' },
);
const huskRows = ['.....kkkkk', '....kaaaaak', '....kaeaeak', '....kaaaaak', '.....kakak', '...kkkaakkkk', '..kaabbbbbaak', '..kakbobbbkak', '..kakbbobbkak', '..kakbboobkak', '...kkbbbbbkk'];
beast('works_husk', huskRows, [['.....kbbkbk', '.....kak.kak', '.....kak.kak', '....kkk..kkk'], ['.....kbbkbk', '....kak..kak', '....kak...kk', '...kkk'], ['.....kbbkbk', '.....kak.kak', '.....kk..kak', '.........kkk']], { k: '#17191a', a: '#8b8478', b: '#4c4a46', o: '#e8641f', e: '#8fffe6' });
beast(
  'ember_spitter',
  ['', '', '', '....kk...kk', '...krrk.krrk', '...krrkkkrrk', '..krrrrrrrrrk', '.kryyrrrrryyrk', '.krykrrrrrkyrk', 'krrrrrrrrrrrrrk', 'kffffffffffffrk', 'krfwwwwwwwwfrrk'],
  [['.krffffffffrrk', '..kkkkkkkkkkk', '.kRk......kRk', '.kkk......kkk'], ['.krfwwwwwwfrrk', '..kkffffffkk', '..kRkkkkkkRk', '..kkk....kkk'], ['.krffffffffrrk', '..kkkkkkkkkkk', 'kRk........kRk', 'kkk........kkk']],
  { k: '#1d1113', r: '#7a2d22', R: '#54201b', y: '#ffd35c', f: '#e8641f', w: '#ffb040' },
);
beast(
  'slag_hulk',
  ['......kkkk', '.....kaaaak', '....kkweewkk', '..kkaaawwaaakk', '.kaaacaaaaacaak', 'kaaaaocaaacoaaak', 'kaakaaocacoaakak', 'kackaaaoooaaakck', 'kaakaaaowoaaakak', 'kaak.kaaooaak.kk', 'kcck.kacaacak.ck', 'kkk..kaaaaaak.kk'],
  [['....kaak.kaak', '....kaak.kaak', '...kaaak.kaaak', '...kkkkk.kkkkk'], ['....kaak.kaak', '...kaak..kaak', '..kaaak..kaak', '..kkkkk..kkkk'], ['....kaak.kaak', '....kaak..kaak', '....kaak..kaaak', '....kkkk..kkkkk']],
  { k: '#120d10', a: '#453a44', c: '#2c252c', o: '#e8641f', w: '#ffd35c', e: '#fff3c0' },
  4,
);

// The Old Stoker: a hood, a furnace for a belly and a coal rake, taller than anyone who built for him.
const stokerRows = ['.....kkkkk', '....kmmmmmk...g', '...kmmkkkmmk.gGg', '...kmkeekemk.gGg', '...kmmkkkmmk..s', '..kkhmmmmmhkk.s', '.khhhkkkkkhhhks', '.khhkiiiiikhhks', '.khkiffwffikhLs', '.kLkifwwwfikLLs', '.kLkifffffik.ks', '..kkkiiiiikk..s'];
beast(
  'old_stoker',
  stokerRows,
  [['..khhhhhhhhhk.s', '..khhhkkkhhhk.s', '..kbbk...kbbk.s', '..kkkk...kkkk'], ['..khhhhhhhhhk.s', '..khhkk.khhhk.s', '.kbbk....kbbk.s', '.kkkk....kkkk'], ['..khhhhhhhhhk.s', '..khhhk.kkhhk.s', '..kbbk....kbbks', '..kkkk....kkkk']],
  { k: '#120d0c', m: '#6d5a48', h: '#4a3b34', L: '#8a6a50', i: '#2f3a3d', f: '#e8641f', w: '#ffd35c', e: '#fff3c0', g: '#8a8e99', G: '#e8641f', s: '#7a4e2b', b: '#2b2120' },
  4,
);

// --- Gathering (16x16, one frame): things to chop, break and pick apart ---

const gather = (file, rows, palette) => {
  const sheet = new Canvas(16, 16);
  sheet.art(0, 0, rows, palette);
  sheet.save(`sprites/${file}.png`);
};
gather(
  'dead_tree',
  ['..k......k...k', '..kk..k..kk.kk', '...kb.kk.kb.k', '.k..kbkb.kbkk', '.kk..kbbkbbk', '..kbbkbblbk', '....kbbllbk', '.....kblbk', '.....kblbk', '.....kbkbk', '.....kblwk', '.....kbwwk', '.....kblwk', '....kbblbbk', '...kbbkbbkbk', '...kk.kkk.kk'],
  { k: '#2b2120', b: '#6b5a4c', l: '#94806c', w: '#e2c79a' },
);
gather(
  'rubble',
  ['', '', '', '......kkkk', '.....kllggk', '....kllgggdk', '....klgggddk', '..kkkkgggdkkk', '.kllgkkkkkllgk', '.klgggdkkllgggk', 'kllgggddklggggdk', 'klggggddklgggddk', 'kkkkkkkkkkkkkkkk', 'kllgkllgggkllgdk', 'klgdklgggdklggdk', '.kkk.kkkkk.kkkk'],
  { k: '#2a2a2e', l: '#b3afb0', g: '#8b878b', d: '#66626a' },
);
gather(
  'scrap_heap',
  ['', '', '.........kk', '........krrk', '...kkk..krRk', '..kgggk.kRk', '..kgkgkkrrk', '..kgggkgGkk', '...kkkggGGkk', '..krrkgGGkggk', '.krRRrkkkgkkgk', '.kRRrrkbbkgggGk', 'kgGkkkkbBbkkkGGk', 'kgGGGkrrbBbkrrGk', 'kGGGGkRrrkkRRrkk', '.kkkkkkkkkkkkkk'],
  { k: '#1d1a1c', g: '#a3a7b0', G: '#6d717b', r: '#a3522e', R: '#70331f', b: '#c99a4a', B: '#8a6430' },
);

// --- Items (16x16 each, one row) -----------------------------------------

const K = { k: '#1d1719', y: '#f2c14e', Y: '#fff0a8', o: '#b8862b', p: '#c98a86', P: '#8f5c5a', r: '#d9531e', R: '#8c2f1c', f: '#ffb040', w: '#fff3c0', g: '#c9ccd4', G: '#8a8e99', b: '#7a4e2b', c: '#c9452f', C: '#e8776a', l: '#9a6b42', L: '#6b4729', v: '#1c172c', u: '#4a4268', U: '#9fd8ff', n: '#3f7fb0', t: '#5fae3c', T: '#2f6a2a', q: '#c6f07a' };
const icons = {
  coin: ['', '', '', '.....kkkkkk', '....kyyyyyyk', '...kyYYyyyyok', '...kyYyooyyok', '...kyyyoyyyok', '...kyyyoyyyok', '...kyyyooyyok', '...kyyyyyyook', '....kyyyyook', '.....kkkkkk'],
  tail: ['', '', '...........kk', '..........kppk', '..........kpPk', '.........kppk', '........kppk', '.......kppk', '......kppk', '.....kppk', '....kppk', '...kppPk', '...kPPk', '....kk'],
  ember: ['', '', '.......kk', '......kffk', '.....kfwfrk', '.....kfwfrk', '....kffwfrRk', '....kffffrRk', '....krfffrRk', '.....krffrRk', '.....krrrRk', '......kRRk', '.......kk'],
  potion: ['', '......kkkk', '......kbbk', '......kGGk', '......kgGk', '.....kggggk', '....kgccccGk', '...kgcCccccGk', '...kgcCccccGk', '...kgccccccGk', '...kgccccccGk', '....kgccccGk', '.....kkkkkk'],
  sword: ['', '............kkk', '...........kggk', '..........kggGk', '.........kggGk', '........kggGk', '.......kggGk', '......kggGk', '..kk.kggGk', '..kokggGk', '...kooGk', '...kbook', '..kbbkkok', '.kbbk..kk', '.kkk'],
  coat: ['', '', '...kkk....kkk', '..klllkkkklllk', '.kllllGGGGllllk', '.klllGggggGlllk', '.kLklGgGGgGlkLk', '..kklGggggGlkk', '...klGgGGgGlk', '...klGggggGlk', '...kLllLLllLk', '...kLLLLLLLLk', '....kkkkkkkk'],
  heart: ['', '', '...kkk..kkk', '..krrrkkrrrk', '.krfffrrfffrk', '.krfwwffwwfrRk', '.krfwwwwwwfrRk', '.krrfwwwwfrrRk', '..krrfwwfrrRk', '...krrffrrRk', '....krrrrRk', '.....krrRk', '......kRk', '.......k'],
  bolt: ['', '', '', '.....rrrr', '...rrffffrr', '..rrffwwffrr', '.rrffwwwwffr', 'rrfffwwwwffr', '.rrffwwwwffr', '..rrffwwffrr', '...rrffffrr', '.....rrrr'],
  shade_ash: ['', '', '', '.......vv', '......vuuv', '.....vuuuuv', '.....vuUUuv', '....vuuUUuuv', '...vuuuuuuuuv', '..vuuUuuuuUuuv', '..vuuuuuuuuuuv', '...vvvvvvvvvv'],
  silk: ['', '', '....kkkkkkk', '...kbbbbbbbk', '....kGgGgGk', '....kgGgGgk', '....kGgGgGkk', '....kgGgGgkGk', '....kGgGgGk.k', '....kgGgGgk.kk', '...kbbbbbbbk.G', '....kkkkkkk'],
  brass: ['', '......kkk', '...kk.kyk.kk', '..kyykyyykyyk', '..kyyyyyyyyok', '...kyyoooyyk', '.kkyyokkkoyykk', '.kyyyok.kyyyok', '.kkyyokkkyyokk', '...kyyyyyyok', '..kyyyyyyyook', '..kookyyokook', '...kk.kok.kk', '......kkk'],
  gland: ['', '.......kkk', '......kPpk', '......kPk', '....kkkPkkk', '...kRrrrrrRk', '..kRrrffrrrRk', '..krrfwwfrrrk', '..krrfwwffrrk', '..krrrffffrrk', '..kRrrrffrrRk', '...kRrrrrrRk', '....kkRRRkk', '......kkk'],
  core: ['', '....kkkkkk', '...kLuuuuLk', '..kuukruukuk', '.kuukrfrkuuuk', '.kukrfwfrkuuk', '.kukrfwwfrkuk', '.kuukrfwfrkuk', '.kuuukrfrkuuk', '.kLuuukrkuuLk', '..kuuuukuuuk', '...kLuuuuLk', '....kkkkkk'],
  relic: ['......yyy', '.....y...y', '.....y...y', '...kkkkkkkkk', '...kyyyyyyyk', '....kf...fk', '...kf..r..fk', '...k..rfr..k', '...k.rfwfr.k', '...k.rfwfr.k', '...k.rfwfr.k', '...kf.rrr.fk', '...kyyyyyyyk', '...koooooook', '....kkkkkkk'],
  brand: ['', '............kkk', '...........kfwk', '..........kfwrk', '.........kfwrk', '........kfwrk', '.......kfwrk', '......kfwrk', '..kk.kfwrk', '..kokfwrk', '...koork', '...kbook', '..kbbkkok', '.kbbk..kk', '.kkk'],
  glass: ['', '.......kk', '......kUUk', '.....kUwgUk', '.....kUwgUk', '....kUwggUk', '....kUwgUUk.kk', '...kUwgUUUkkUUk', '...kUwgUUkUwUk', '..kUwgUUUkUwUk', '..kUggUUUkUUUk', '..kUUUUUUUkUk', '...kkkkkkkkk'],
  apron: ['', '.....kk..kk', '....kLk..kLk', '....kLkkkkLk', '....kllllllk', '....klLllLlk', '..kkkllllllkkk', '..kLLLLooLLLLk', '..kkllllllllkk', '...klLlllLllk', '...klllrllllk', '...kllrfrlLlk', '...klLrfrlllk', '...kllllllllk', '....kkkkkkkk'],
  rake: ['', '.........kkkk', '........kgGkGk', '.......kgGkrk', '........kgGkGk', '.......kbkgGkrk', '......kbk.kgGk', '.....kbk...kk', '....kbk', '...kbk', '..kbk', '.kbk', 'kbk', 'kk'],
  lens: ['', '.....kkkkk', '....koyyyok', '...koUUwUUok', '..koUwwUUUUok', '..kyUwUUUUUyk', '..kyUUUUUUUyk', '..kyUUUUUgUyk', '..koUUUUgUUok', '...koUUUUUok', '....koyyyok', '.....kkkkk', '......kbk', '......kbk', '......kbk', '......kkk'],
  nova: ['.......U', '...U...U...U', '....U..w..U', '.....U.w.U', '......UwU', '...U..UwU..U', '....UUwwwUU', 'UUwwwwwwwwwwwUU', '....UUwwwUU', '...U..UwU..U', '......UwU', '.....U.w.U', '....U..w..U', '...U...U...U', '.......U'],
  venom: ['', '.......k', '......ktk', '......ktk', '.....kttqk', '.....ktqtk', '....ktttqtk', '....kttttqk', '...kttttttqk', '...kTttttttk', '...kTttttttk', '...kTTttttTk', '....kTTTTTk', '.....kkkkk'],
  frost_book: ['', '', '...kkkkkkkkk', '..kunnnnnnnnk', '..kunnnnnnnnk', '..kunnUwwUnnk', '..kunnwUUwnnk', '..kunnwUUwnnk', '..kunnUwwUnnk', '..kunnnnnnnnk', '..kunnnnnnnnk', '..kkwwwwwwwk', '..kugggggggk', '...kkkkkkkkk'],
  venom_book: ['', '', '...kkkkkkkkk', '..kvTTTTTTTTk', '..kvTTTTTTTTk', '..kvTTTttTTTk', '..kvTTtqqtTTk', '..kvTTtqqtTTk', '..kvTTTttTTTk', '..kvTTTTTTTTk', '..kvTTTTTTTTk', '..kkwwwwwwwk', '..kvgggggggk', '...kkkkkkkkk'],
  timber: ['', '', '', '..........kkk', '........kklLLk', '......kklllLok', '....kklllLLkok', '..kklllLLkkLLk', '.kloolLkklllLok', '.koLokkllllLLok', '.kloolLLLLkkLk', '..kkkkLLkk.kk', '......kk'],
  stone: ['', '', '', '.....kkkkk', '....kgggGGk', '...kgggGGGGk', '...kgGGGGGGk', '..kkkkkkkkkkkk', '.kggGGkkgggGGGk', '.kgGGGGkgGGGGGk', '.kGGGGGkGGGGGGk', '..kkkkk.kkkkkk'],
  scrap: ['', '', '.......kkkk', '......kgggGk', '..kk.kgGkgGk', '.kggkkGGGGGk', '.kgkgGkkkkk', '..kgGgGkrRk', '...kgGgGkRRk', '..kkkgGgGkk', '.kGGGkgGgGk', '.kGrGGkgGkgk', '.kGGGk.kggk', '..kkk...kk'],
  brazier_plan: ['', '..kkkkkkkkkkk', '.kuUUUUUUUUUUk', '.kuUUUUrUUUUUk', '..kUUUrfrUUUUk', '..kUUUrffrUUUk', '..kUUrfwfrUUUk', '..kUwwwwwwwUUk', '..kUUwwwwwUUUk', '..kUUUwUwUUUUk', '..kUUwwUwwUUUk', '.kuUUUUUUUUUUk', '.kuUUUUUUUUUUk', '..kkkkkkkkkkk'],
  lamp_plan: ['', '..kkkkkkkkkkk', '.kuUUUUUUUUUUk', '.kuUUUwwwUUUUk', '..kUUwtttwUUUk', '..kUUwtwtwUUUk', '..kUUwtttwUUUk', '..kUUUwwwUUUUk', '..kUUUUwUUUUUk', '..kUUUUwUUUUUk', '..kUUUwwwUUUUk', '.kuUUUUUUUUUUk', '.kuUUUUUUUUUUk', '..kkkkkkkkkkk'],
};
const items = new Canvas(Object.keys(icons).length * 16, 16);
Object.values(icons).forEach((rows, i) => {
  items.art(i * 16, 0, rows, K);
});
items.save('sprites/salvage.png');
