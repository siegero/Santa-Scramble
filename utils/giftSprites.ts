/*
 * Procedural gifts in the same character-art style as the other sprites: every gift gets its
 * own box shape, shaded wrapping paper with an optional pattern, a contrasting ribbon and bow.
 * Each gift has two frames: plain, and with a sparkle glinting on the lid.
 *
 * Widths are even so the gift lines up with the world's pixel grid when centred on a tile.
 *
 * Pixel key: '.' transparent, M wrapping, m wrapping shade, h wrapping highlight, p pattern,
 *            N ribbon, n ribbon shade, X sparkle
 */

export interface GiftSprite {
  frames: [string[], string[]]; // [plain, glint]
  width: number;
  height: number;
  palette: Record<string, string>;
}

const WRAPS = [
  { name: 'red', M: '#D81921', m: '#8E0F16', h: '#FF5A5F', p: '#FF9DA0' },
  { name: 'green', M: '#1FA34D', m: '#0F6B30', h: '#5FD37F', p: '#A6EBBA' },
  { name: 'blue', M: '#2B57E0', m: '#1A3590', h: '#6E8FFF', p: '#B3C4FF' },
  { name: 'purple', M: '#9C27B0', m: '#5E1670', h: '#C862DA', p: '#E6B3EE' },
  { name: 'teal', M: '#009688', m: '#00584F', h: '#3FC7B8', p: '#A3E8DF' },
  { name: 'pink', M: '#E91E63', m: '#9A0F3E', h: '#FF6E9C', p: '#FFC2D6' },
  { name: 'gold', M: '#F2B705', m: '#A87A00', h: '#FFD95A', p: '#FFF3C4' },
  { name: 'white', M: '#EEF2F8', m: '#B4C0D6', h: '#FFFFFF', p: '#D81921' },
];

const RIBBONS = [
  { name: 'gold', N: '#FFD23F', n: '#C99A00' },
  { name: 'white', N: '#FFFFFF', n: '#B4C0D6' },
  { name: 'red', N: '#E8202B', n: '#8E0F16' },
  { name: 'green', N: '#2DBE5A', n: '#0F6B30' },
  { name: 'silver', N: '#D9E1EC', n: '#8FA0B8' },
];

// Ribbons that would blend into the wrapping paper
const CLASHES: Record<string, string[]> = {
  red: ['red'], pink: ['red'], green: ['green'], teal: ['green'],
  gold: ['gold'], white: ['white', 'silver'],
};

const SHAPES = [
  { width: 10, body: 6 }, // cube
  { width: 8, body: 8 },  // tall
  { width: 12, body: 5 }, // wide
  { width: 8, body: 5 },  // small
];

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

export function generateGift(): GiftSprite {
  const shape = pick(SHAPES);
  const wrap = pick(WRAPS);
  const ribbon = pick(RIBBONS.filter(r => !(CLASHES[wrap.name] ?? []).includes(r.name)));
  const pattern = pick(['plain', 'stripes', 'dots'] as const);
  const crossBand = Math.random() < 0.5;

  const W = shape.width;
  const bowRows = 2;
  const lidTop = bowRows;
  const bodyTop = lidTop + 2;
  const height = bodyTop + shape.body;
  const cx = W / 2; // the centre is between columns cx - 1 and cx
  const grid: string[][] = Array.from({ length: height }, () => Array(W).fill('.'));

  // Lid: full width, highlighted top row, shaded left edge
  for (let x = 0; x < W; x++) {
    grid[lidTop][x] = x === W - 1 ? 'M' : 'h';
    grid[lidTop + 1][x] = x === 0 ? 'm' : 'M';
  }

  // Box body: one pixel narrower on each side, shadow under the lid, shaded left side and bottom
  for (let y = bodyTop; y < height; y++) {
    for (let x = 1; x < W - 1; x++) {
      let ch = 'M';
      if (y === bodyTop || y === height - 1 || x === 1) ch = 'm';
      else if (pattern === 'stripes' && (x + y) % 4 === 0) ch = 'p';
      else if (pattern === 'dots' && x % 3 === 1 && y % 3 === 0) ch = 'p';
      grid[y][x] = ch;
    }
  }

  // Ribbon: down the middle of lid and body, optionally across the body as well
  for (let y = lidTop; y < height; y++) {
    grid[y][cx - 1] = 'n';
    grid[y][cx] = 'N';
  }
  if (crossBand) {
    const bandY = bodyTop + Math.floor(shape.body / 2);
    for (let x = 1; x < W - 1; x++) if (x !== cx - 1 && x !== cx) grid[bandY][x] = 'N';
  }

  // Bow on top of the lid
  const bow = W >= 10 ? ['NN..NN', 'nNNNNn'] : ['N..N', 'nNNn'];
  bow.forEach((row, r) => {
    row.split('').forEach((ch, i) => {
      if (ch !== '.') grid[r][cx - row.length / 2 + i] = ch;
    });
  });

  const plain = grid.map(r => r.join(''));

  // Glint: a small sparkle on the lid's top-left corner
  const glintGrid = grid.map(r => r.slice());
  for (const [x, y] of [[1, lidTop - 1], [0, lidTop], [1, lidTop], [2, lidTop], [1, lidTop + 1]]) {
    glintGrid[y][x] = 'X';
  }
  const glint = glintGrid.map(r => r.join(''));

  return {
    frames: [plain, glint],
    width: W,
    height,
    palette: { M: wrap.M, m: wrap.m, h: wrap.h, p: wrap.p, N: ribbon.N, n: ribbon.n, X: '#FFFFFF' },
  };
}
