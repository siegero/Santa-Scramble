/*
 * Procedural snow-covered ladders in the same character-art style as the other sprites.
 * A whole ladder (one column of ladder tiles) is drawn as one sprite, so rungs can be spaced
 * unevenly and the rails stay continuous. The ladders are mostly white with snow; the wood
 * only shows in small patches where the snow has fallen off. Each ladder also gets crooked
 * rungs, snow drifts on some rungs, the odd icicle and now and then a rope lashing.
 *
 * The rails stay in the same columns as before (2-3 and 12-13 of the 16 px tile).
 *
 * Pixel key: '.' transparent, W snow, w snow shade, v deep snow shade, I icicle, p rope,
 *            B/D/L exposed rail wood (base, shade, highlight), R/r exposed rung wood
 */

const WOODS = [
  { B: '#B8834A', D: '#7A5028', L: '#D9A86A', R: '#C9955A', r: '#8A5D30' }, // pine
  { B: '#9A6634', D: '#5E3A18', L: '#C08A50', R: '#AD763F', r: '#6B4420' }, // oak
  { B: '#7A4A26', D: '#4A2A12', L: '#9C6638', R: '#8A5530', r: '#55331A' }, // weathered walnut
];

const COMMON = { W: '#FFFFFF', w: '#C4D6EE', v: '#8FA7CC', I: '#A9D8FF', p: '#D8C08A' };

const WIDTH = 16;
const LEFT_RAIL = [2, 3];
const RIGHT_RAIL = [12, 13];
const RUNG_LEFT = 4;
const RUNG_RIGHT = 11;

const randInt = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

export interface LadderSprite {
  rows: string[];
  palette: Record<string, string>;
}

/** Builds a ladder `height` pixels tall (a whole number of tiles). */
export function generateLadder(height: number): LadderSprite {
  const grid: string[][] = Array.from({ length: height }, () => Array(WIDTH).fill('.'));

  // Rails: snow, shaded on the left and bright on the right
  for (let y = 0; y < height; y++) {
    grid[y][LEFT_RAIL[0]] = 'w';
    grid[y][LEFT_RAIL[1]] = 'W';
    grid[y][RIGHT_RAIL[0]] = 'W';
    grid[y][RIGHT_RAIL[1]] = 'w';
  }
  // Rounded rail tops
  grid[0][LEFT_RAIL[0]] = '.';
  grid[0][RIGHT_RAIL[1]] = '.';

  // Bare patches where the snow has slid off a rail (about one per tile per rail)
  for (const [shadeX, litX] of [[LEFT_RAIL[0], LEFT_RAIL[1]], [RIGHT_RAIL[0], RIGHT_RAIL[1]]]) {
    const patches = Math.max(1, Math.round((height / 16) * (0.6 + Math.random() * 0.6)));
    for (let i = 0; i < patches; i++) {
      const len = randInt(2, 4);
      const start = randInt(2, height - len - 1);
      // Only the outer edge of the rail shows wood, so it stays mostly white
      const outer = shadeX === LEFT_RAIL[0] ? shadeX : litX;
      for (let y = start; y < start + len; y++) grid[y][outer] = shadeX === LEFT_RAIL[0] ? 'D' : 'B';
      if (len >= 3 && Math.random() < 0.5) grid[start + 1][outer === shadeX ? litX : shadeX] = 'L';
    }
  }

  // Rungs: snow on top, shade underneath, 3-4 px apart, some tilted by a pixel
  let y = randInt(2, 3);
  while (y + 1 < height - 1) {
    const tilt = Math.random() < 0.25 ? (Math.random() < 0.5 ? 1 : -1) : 0;
    const mid = (RUNG_LEFT + RUNG_RIGHT + 1) / 2;
    const rungDy = (x: number) => (tilt === 1 && x >= mid ? 1 : tilt === -1 && x < mid ? 1 : 0);

    // A little wood shows on the underside of some rungs
    const bare = Math.random() < 0.4;
    const bareLen = randInt(1, 3);
    const bareStart = randInt(RUNG_LEFT, RUNG_RIGHT - bareLen + 1);
    for (let x = RUNG_LEFT; x <= RUNG_RIGHT; x++) {
      const ry = y + rungDy(x);
      if (ry + 1 >= height) continue;
      grid[ry][x] = 'W';
      grid[ry + 1][x] = bare && x >= bareStart && x < bareStart + bareLen ? 'r' : 'v';
    }

    // Now and then a rope lashing where the rung meets the rails
    if (Math.random() < 0.12) {
      for (const rx of [LEFT_RAIL[1], RIGHT_RAIL[0]]) {
        for (let ry = y; ry <= y + 1; ry++) if (ry < height) grid[ry][rx] = 'p';
      }
    }

    // A small drift piled on the rung, and sometimes an icicle hanging below
    if (Math.random() < 0.4 && y > 1) {
      const len = randInt(2, 5);
      const start = randInt(RUNG_LEFT, RUNG_RIGHT - len + 1);
      for (let x = start; x < start + len; x++) grid[y + rungDy(x) - 1][x] = 'W';
    }
    if (Math.random() < 0.3) {
      const ix = randInt(RUNG_LEFT + 1, RUNG_RIGHT - 1);
      const len = randInt(1, 2);
      for (let i = 0; i < len; i++) {
        const iy = y + rungDy(ix) + 2 + i;
        if (iy < height && grid[iy][ix] === '.') grid[iy][ix] = 'I';
      }
    }

    y += 2 + randInt(3, 4);
  }

  const wood = WOODS[Math.floor(Math.random() * WOODS.length)];
  return { rows: grid.map(r => r.join('')), palette: { ...wood, ...COMMON } };
}
