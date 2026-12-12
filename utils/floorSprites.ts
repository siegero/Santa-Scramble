/*
 * Procedural snowy floors in the same character-art style as the other sprites.
 * A whole floor row is drawn as one sprite, so the snow can vary along its length:
 * soft drifts on top, shaded snow with a wavy lower edge, a thin icy layer, snow drips,
 * icicles of different lengths, and rounded ends where the floor stops at a gap or ladder hole.
 *
 * The walking surface stays at the top of the floor tiles; drifts rise up to DRIFT_ROWS pixels
 * above it (drawn behind the characters, so their feet look sunk into the snow).
 *
 * Pixel key: '.' transparent, W snow, s snow body, w snow shade, v deep snow shade,
 *            k icy speck, b ice, d ice shade, i ice highlight, I icicle, J icicle shade
 */

export const FLOOR_PALETTE: Record<string, string> = {
  W: '#FFFFFF',
  s: '#EEF4FB',
  w: '#D5E2F2',
  v: '#A9BEDC',
  k: '#BFE6FF',
  b: '#4F74B3',
  d: '#2B4A80',
  i: '#9FD0FF',
  I: '#BFE6FF',
  J: '#8CC4F0',
};

export const DRIFT_ROWS = 2; // rows above the walking surface
const DEPTH = 14;            // rows from the walking surface down to the longest icicle tip
export const FLOOR_SPRITE_HEIGHT = DRIFT_ROWS + DEPTH;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));

export interface FloorSprite {
  rows: string[];
  width: number;
}

/**
 * Builds the sprite for one floor row. `solid[i]` says whether tile i is floor.
 * Ends next to a gap or ladder hole are rounded; ends at the world's edge are left straight.
 */
export function generateFloorRow(solid: boolean[], tileSize: number): FloorSprite {
  const width = solid.length * tileSize;
  const grid: string[][] = Array.from({ length: FLOOR_SPRITE_HEIGHT }, () => Array(width).fill('.'));
  const top = DRIFT_ROWS; // sprite row of the walking surface

  // Contiguous floor segments, in pixels
  const segments: { start: number; end: number; roundLeft: boolean; roundRight: boolean }[] = [];
  for (let t = 0; t < solid.length; t++) {
    if (!solid[t] || (t > 0 && solid[t - 1])) continue;
    let e = t;
    while (e + 1 < solid.length && solid[e + 1]) e++;
    segments.push({
      start: t * tileSize,
      end: (e + 1) * tileSize - 1,
      roundLeft: t > 0,
      roundRight: e < solid.length - 1,
    });
  }

  for (const seg of segments) {
    const len = seg.end - seg.start + 1;

    // Drifts: a few soft mounds, kept away from the ends
    const drift = new Array(len).fill(0);
    const mounds = Math.max(1, Math.round(len / 48 + rand(-0.5, 0.5)));
    for (let m = 0; m < mounds; m++) {
      const half = randInt(3, 8);
      const centre = randInt(half + 4, Math.max(half + 4, len - half - 5));
      const peak = Math.random() < 0.4 ? 2 : 1;
      for (let x = centre - half; x <= centre + half; x++) {
        if (x < 4 || x > len - 5) continue;
        const h = Math.abs(x - centre) <= half / 2 ? peak : 1;
        drift[x] = Math.max(drift[x], h);
      }
    }

    // Wavy lower edge of the snow and of the ice below it
    let snowBottom = 5;
    let iceBottom = 7;

    for (let i = 0; i < len; i++) {
      const x = seg.start + i;
      if (i % 3 === 0) {
        snowBottom = Math.max(4, Math.min(6, snowBottom + randInt(-1, 1)));
        iceBottom = Math.max(snowBottom + 1, Math.min(snowBottom + 2, iceBottom + randInt(-1, 1)));
      }
      const fromLeft = i;
      const fromRight = len - 1 - i;
      const atLeftEnd = seg.roundLeft && fromLeft < 2;
      const atRightEnd = seg.roundRight && fromRight < 2;

      // Rounded ends: the outermost column loses its top corner and the ice; the next one is shaded
      const surface = top - drift[i] + (atLeftEnd && fromLeft === 0 ? 1 : 0) + (atRightEnd && fromRight === 0 ? 1 : 0);
      const endBottom = atLeftEnd || atRightEnd ? Math.min(snowBottom, 4) : snowBottom;

      for (let y = surface; y <= top + endBottom; y++) {
        const depth = y - surface;
        let ch = 'W';
        if (y >= top + endBottom) ch = 'w';
        else if (y >= top + endBottom - 1) ch = 's';
        else if (depth >= 2 && Math.random() < 0.05) ch = Math.random() < 0.5 ? 'k' : 's';
        if (atLeftEnd && fromLeft === 0) ch = depth === 0 ? 's' : 'w';
        if (atRightEnd && fromRight === 0) ch = depth === 0 ? 'W' : 's';
        grid[y][x] = ch;
      }
      // Soft shadow under the snow on the far left end
      if (atLeftEnd && fromLeft === 0) grid[top + endBottom][x] = 'v';

      if (atLeftEnd || atRightEnd) continue;

      // Thin icy layer under the snow, with the odd highlight
      for (let y = top + snowBottom + 1; y <= top + iceBottom; y++) {
        grid[y][x] = y === top + iceBottom ? 'd' : Math.random() < 0.15 ? 'i' : 'b';
      }
      // Snow dripping over the ice
      if (Math.random() < 0.07) grid[top + snowBottom + 1][x] = 'w';
    }

    // Icicles: more near the ends, never touching each other
    let lastIcicle = -10;
    for (let i = 2; i < len - 2; i++) {
      const nearEnd = i < 6 || i > len - 7;
      if (i - lastIcicle < 3 || Math.random() > (nearEnd ? 0.22 : 0.09)) continue;
      const x = seg.start + i;
      let y0 = -1;
      for (let y = FLOOR_SPRITE_HEIGHT - 1; y >= 0; y--) {
        if (grid[y][x] !== '.') { y0 = y + 1; break; }
      }
      if (y0 < 0) continue;
      const length = randInt(1, nearEnd ? 5 : 4);
      for (let k = 0; k < length && y0 + k < FLOOR_SPRITE_HEIGHT; k++) {
        grid[y0 + k][x] = k === length - 1 ? 'I' : 'J';
        // Wider at the root
        if (k === 0 && length >= 3 && grid[y0][x + 1] === '.') grid[y0][x + 1] = 'I';
      }
      lastIcicle = i;
    }
  }

  return { rows: grid.map(r => r.join('')), width };
}
