/*
 * Procedural Christmas trees in the same character-art style as the other sprites:
 * every tree gets its own height, shape, needle colours, snow, topper, baubles, garland
 * and a string of lights with its own colours and blink pattern.
 *
 * Widths are always even so the tree is symmetric around the gap between its two centre
 * columns, and lines up with the world's pixel grid when centred on a tile.
 *
 * Pixel key: '.' transparent, G needles, g needle shade, l needle highlight, W snow, w snow shade,
 *            T trunk, t trunk shade, Y star/garland, y star shade, R/B/P/O baubles
 */

export type BlinkMode = 'twinkle' | 'chase' | 'pulse' | 'sparkle';

export interface TreeLights {
  spots: { x: number; y: number }[]; // pixel positions in the sprite, y = 0 is the top row
  colors: string[];
  mode: BlinkMode;
  speed: number;
}

export interface TreeSprite {
  rows: string[];
  width: number;
  height: number;
  palette: Record<string, string>;
  lights: TreeLights;
}

export const MIN_TREE_HEIGHT = 14;
const MAX_HALF_WIDTH = 11; // widest tree: 22 px

const NEEDLES = [
  { G: '#1E8A3C', g: '#0F5A28', l: '#4CC266' }, // classic fir
  { G: '#17704A', g: '#0B4530', l: '#2FA46A' }, // deep pine
  { G: '#2E7D6B', g: '#1A4D48', l: '#5AAE98' }, // blue spruce
  { G: '#2F9E33', g: '#1B6A22', l: '#6CCB4A' }, // bright young tree
];

const BASE_PALETTE: Record<string, string> = {
  W: '#FFFFFF',
  w: '#C4D6EE',
  T: '#7A4A22',
  t: '#4E2E14',
  Y: '#FFD23F',
  y: '#D9A400',
  R: '#D81921',
  B: '#2B57E0',
  P: '#E91E63',
  O: '#FF8A1F',
};

const LIGHT_SCHEMES = [
  ['#FF3B3B', '#FFD23F', '#2FE0C8', '#FF5CB8', '#4F8BFF'], // multicolour
  ['#FFF1C1', '#FFD98A'],                                   // warm white
  ['#8FE3FF', '#FFFFFF', '#4F8BFF'],                        // icy blue
  ['#FF3B3B', '#FFFFFF'],                                   // candy cane
  ['#FFD23F', '#FF9F1C'],                                   // gold
];
const BLINK_MODES: BlinkMode[] = ['twinkle', 'chase', 'pulse', 'sparkle'];

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

// Toppers, drawn centred. Bigger trees get bigger stars.
const STAR_SMALL = ['YY', 'yy'];
const STAR_MEDIUM = ['.YY.', 'YYYY', '.yy.'];
const STAR_LARGE = ['..YY..', 'YYYYYY', '.YyyY.', '.y..y.'];

/** Builds a random tree no taller than `maxHeight` pixels (at least MIN_TREE_HEIGHT). */
export function generateTree(maxHeight: number): TreeSprite {
  maxHeight = Math.max(MIN_TREE_HEIGHT, Math.floor(maxHeight));

  // Size: small, medium or tall, limited by the space available.
  const sizeRoll = Math.random();
  const target = sizeRoll < 0.35 ? randInt(14, 20) : sizeRoll < 0.75 ? randInt(21, 30) : randInt(31, 40);
  const slim = Math.random() < 0.3;
  // Slim spruces look best up to medium height
  const height = Math.min(target, maxHeight, slim ? 30 : Infinity);

  const snowy = Math.random() < 0.5;
  const decorated = Math.random() < 0.7;
  const garland = height >= 22 && Math.random() < 0.3;
  const topper = Math.random() < 0.8
    ? (height >= 30 ? STAR_LARGE : height >= 20 ? STAR_MEDIUM : STAR_SMALL)
    : [];

  const trunkH = height < 20 ? 2 : height < 30 ? 3 : 4;
  const trunkHalf = height >= 30 && !slim ? 2 : 1;
  const canopyH = height - trunkH - topper.length;

  // Canopy: stacked tiers, each starting narrower than the one above ends.
  const tiers = Math.max(2, Math.min(4, Math.round(canopyH / (slim ? 8 : 7))));
  // The top tier is shorter so the tip tapers quickly; the rest share the remaining rows.
  const topTierH = Math.max(3, Math.round((canopyH / tiers) * 0.6));
  const restH = canopyH - topTierH;
  const tierHeights = [topTierH, ...Array.from({ length: tiers - 1 }, () => Math.floor(restH / (tiers - 1)))];
  for (let i = 0; i < restH % (tiers - 1); i++) tierHeights[tiers - 1 - i]++;

  // The base width follows the height so every tree keeps a tapering silhouette.
  const baseHalf = slim
    ? Math.max(2, Math.min(6, Math.round(height * 0.2)))
    : Math.max(3, Math.min(MAX_HALF_WIDTH, Math.round(height * rand(0.3, 0.36))));
  const halfWidths: number[] = [];
  const tierOf: number[] = [];
  let prevBottom = 0;
  tierHeights.forEach((th, t) => {
    // The offset makes the top tier reasonably wide instead of a thin spike
    const bottom = Math.max(2, Math.round((baseHalf * (t + 1.7)) / (tiers + 0.7)));
    const top = t === 0 ? 1 : Math.max(1, Math.min(bottom - 1, prevBottom - randInt(1, 2)));
    for (let r = 0; r < th; r++) {
      halfWidths.push(th === 1 ? bottom : Math.round(top + ((bottom - top) * r) / (th - 1)));
      tierOf.push(t);
    }
    prevBottom = bottom;
  });

  const topperHalf = topper.length ? topper[0].length / 2 : 0;
  const halfMax = Math.max(...halfWidths, topperHalf, trunkHalf);
  const width = halfMax * 2;
  const cx = halfMax; // the centre is between columns cx - 1 and cx
  const grid: string[][] = Array.from({ length: height }, () => Array(width).fill('.'));

  // Topper
  topper.forEach((row, r) => {
    row.split('').forEach((ch, i) => {
      if (ch !== '.') grid[r][cx - row.length / 2 + i] = ch;
    });
  });

  // Needles with shading: dark left edge and tier bottoms, light right edge, some texture
  const canopyTop = topper.length;
  const interior: { x: number; y: number }[] = [];
  halfWidths.forEach((h, i) => {
    const y = canopyTop + i;
    const left = cx - h;
    const right = cx + h - 1;
    const isTierBottom = i === halfWidths.length - 1 || tierOf[i + 1] !== tierOf[i];
    const tierRow = i - tierOf.slice(0, i).filter(t => t === tierOf[i]).length; // index of first row of this tier
    const rowInTier = i - tierRow;
    for (let x = left; x <= right; x++) {
      let ch = 'G';
      if (x === left || (h >= 6 && x === left + 1)) ch = 'g';
      else if (x === right && rowInTier < tierHeights[tierOf[i]] - 1) ch = 'l';
      else if (isTierBottom) ch = 'g';
      else if (Math.random() < 0.08) ch = Math.random() < 0.6 ? 'g' : 'l';
      grid[y][x] = ch;
      if (x > left && x < right && !isTierBottom && rowInTier > 0) interior.push({ x, y });
    }
    // Snow settles on the branch tips at the top of each tier, and on the very tip of the tree
    if (snowy && h >= 2 && rowInTier < Math.ceil(tierHeights[tierOf[i]] / 2)) {
      grid[y][left] = 'w';
      grid[y][right] = 'W';
      if (h >= 4 && rowInTier === 0) {
        grid[y][left + 1] = 'w';
        grid[y][right - 1] = 'W';
      }
    }
    if (snowy && i === 0 && !topper.length) for (let x = left; x <= right; x++) grid[y][x] = x < cx ? 'w' : 'W';
  });

  // Gold garland: a shallow diagonal across each tier
  const used = new Set<string>();
  if (garland) {
    let start = 0;
    tierHeights.forEach(th => {
      const y = canopyTop + start + Math.max(1, Math.floor(th / 2));
      const h = halfWidths[y - canopyTop];
      for (let x = cx - h + 1; x <= cx + h - 2; x++) {
        const gy = y + Math.floor((x - (cx - h)) / 4);
        if (gy < canopyTop + start + th - 1 && grid[gy][x] !== '.') {
          grid[gy][x] = x % 2 === 0 ? 'Y' : 'y';
          used.add(`${x},${gy}`);
        }
      }
      start += th;
    });
  }

  // Baubles
  const free = shuffle(interior.filter(p => !used.has(`${p.x},${p.y}`)));
  if (decorated) {
    const colors = ['R', 'B', 'P', 'O', 'Y'];
    const count = Math.max(1, Math.round(free.length / 18));
    let placed = 0;
    for (const p of free) {
      if (placed >= count) break;
      if (isNear(p, used, 2)) continue;
      grid[p.y][p.x] = pick(colors);
      used.add(`${p.x},${p.y}`);
      placed++;
    }
  }

  // Trunk
  for (let y = height - trunkH; y < height; y++) {
    for (let x = cx - trunkHalf; x < cx + trunkHalf; x++) grid[y][x] = x < cx ? 't' : 'T';
  }

  // Light positions: spread over the canopy, away from baubles and garland
  const spots: { x: number; y: number }[] = [];
  const lightCount = Math.max(3, Math.min(16, Math.round(free.length / 9)));
  for (const p of free) {
    if (spots.length >= lightCount) break;
    if (used.has(`${p.x},${p.y}`)) continue;
    if (spots.some(s => Math.abs(s.x - p.x) + Math.abs(s.y - p.y) < 3)) continue;
    spots.push(p);
  }

  return {
    rows: grid.map(r => r.join('')),
    width,
    height,
    palette: { ...BASE_PALETTE, ...pick(NEEDLES) },
    lights: {
      // Sort top to bottom, left to right, so chase patterns run down the tree
      spots: spots.sort((a, b) => a.y - b.y || a.x - b.x),
      colors: pick(LIGHT_SCHEMES),
      mode: pick(BLINK_MODES),
      speed: rand(0.7, 1.4),
    },
  };
}

/** Brightness (0-1) of light `index` of `count` at time `t` seconds. */
export function lightBrightness(mode: BlinkMode, t: number, speed: number, phase: number, index: number, count: number): number {
  switch (mode) {
    case 'chase': {
      // A band of lit bulbs runs down the string
      const head = (t * speed * 6) % count;
      return (index - head + count) % count < Math.max(1, count / 3) ? 1 : 0.2;
    }
    case 'pulse':
      // All bulbs fade in and out together
      return 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * speed * 2.5 + phase * 0.15));
    case 'sparkle':
      // Mostly on, each bulb occasionally flickers off
      return Math.sin(t * speed * 6 + phase) > 0.9 ? 0.15 : 1;
    default:
      // Each bulb blinks on its own rhythm
      return Math.sin(t * (speed * 4 + (phase % 2)) + phase) > 0.2 ? 1 : 0.15;
  }
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isNear(p: { x: number; y: number }, used: Set<string>, dist: number): boolean {
  for (const key of used) {
    const [x, y] = key.split(',').map(Number);
    if (Math.abs(x - p.x) + Math.abs(y - p.y) < dist) return true;
  }
  return false;
}
