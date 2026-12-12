import { WORLD_WIDTH, WORLD_HEIGHT } from '../constants';

/*
 * Level maps are arrays of strings, written top row first (as they appear on screen):
 *   '#' floor tile, 'H' ladder, '@' player start, 'R' reindeer, 'S' snowman, ' ' empty.
 */

// The hand-made original level, used as a fallback if generation ever fails.
export const CLASSIC_LEVEL: string[] = [
  "                         ",
  "  R  H          R  H     ",
  "#####H#####   #####H#####",
  "     H             H     ",
  "     H             H     ",
  "     H   @  H      H  S  ",
  " ####H######H######H#### ",
  "     H      H      H     ",
  "     H      H      H     ",
  "     H      H   S  H     ",
  "#####H######H######H#####",
  "     H             H     ",
  "     H             H     ",
  "  R  H             H  R  ",
  "#########################",
];

// Floors are 4 rows apart: 3 empty rows above each floor give Santa room to jump over enemies.
const FLOOR_SPACING = 4;
// Widest floor gap (in tiles) the player can reliably jump across.
const MAX_JUMPABLE_GAP = 2;
// Minimum horizontal distance (in tiles) between the player start and an enemy on the same floor.
const SAFE_SPAWN_DISTANCE = 9;
const MAX_ATTEMPTS = 500;

type Grid = string[][]; // grid[y][x], y = 0 is the bottom row

const randInt = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function floorRows(height: number): number[] {
  const rows: number[] = [];
  // The top floor needs 2 free rows above it (standing row plus head room).
  for (let y = 0; y <= height - 3; y += FLOOR_SPACING) rows.push(y);
  return rows;
}

/** Returns a random level that passes validation, or the classic level if none was found. */
export function generateLevel(width = WORLD_WIDTH, height = WORLD_HEIGHT): string[] {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const grid = tryGenerate(width, height);
    if (grid) return toMap(grid);
  }
  return CLASSIC_LEVEL;
}

function tryGenerate(width: number, height: number): Grid | null {
  const grid: Grid = Array.from({ length: height }, () => Array(width).fill(' '));
  const floors = floorRows(height);
  if (floors.length < 3) return null;

  // 1. Floors. The bottom floor is always solid; enemies reaching its corners reappear at the top
  //    (handled by the game engine), so Santa can walk all the way to the walls safely.
  floors.forEach((row, f) => {
    grid[row].fill('#');
    if (f > 0 && Math.random() < 0.4) {
      grid[row][0] = ' ';
      grid[row][width - 1] = ' ';
    }
    if (f > 0 && Math.random() < 0.6) {
      const gapWidth = randInt(2, 3);
      const start = randInt(3, width - 4 - gapWidth);
      for (let x = start; x < start + gapWidth; x++) grid[row][x] = ' ';
    }
  });

  // 2. Ladders between each pair of neighbouring floors.
  for (let f = 0; f < floors.length - 1; f++) {
    const lower = floors[f];
    const upper = floors[f + 1];
    const wanted = randInt(2, 3);
    const placed: number[] = [];
    const candidates = shuffle(Array.from({ length: width - 4 }, (_, i) => i + 2));
    for (const x of candidates) {
      if (placed.length >= wanted) break;
      const baseOk = grid[lower][x] === '#' || grid[lower][x] === 'H';
      // Solid floor on both sides of the ladder top so the player can step off it.
      const topOk = grid[upper][x - 1] === '#' && grid[upper][x] === '#' && grid[upper][x + 1] === '#';
      const spaced = placed.every(px => Math.abs(px - x) >= 4);
      // Keep clear of ladders from other floors unless continuing the same column.
      const crowded = [x - 2, x - 1, x + 1, x + 2].some(
        nx => grid[lower + 1][nx] === 'H' || grid[upper + 1][nx] === 'H'
      );
      if (!baseOk || !topOk || !spaced || crowded) continue;
      // The ladder runs from the lower floor's standing row up through the upper floor, one tile above it.
      for (let y = lower + 1; y <= upper + 1; y++) grid[y][x] = 'H';
      placed.push(x);
    }
    if (placed.length < 2) return null;
  }

  // 3. Every place the player can stand must be reachable from every other.
  if (!isFullyConnected(grid, floors)) return null;

  // 4. Player and enemies.
  if (!placeCharacters(grid, floors)) return null;

  return grid;
}

/**
 * Builds a graph of standing positions (floor index, x) and checks it is strongly connected,
 * so the player can never get stuck in a section with no way back.
 * Moves: walk, jump short gaps, climb ladders, fall through gaps.
 */
function isFullyConnected(grid: Grid, floors: number[]): boolean {
  const width = grid[0].length;
  const key = (f: number, x: number) => f * width + x;
  const isNode = (f: number, x: number) =>
    x >= 0 && x < width && (grid[floors[f]][x] === '#' || grid[floors[f]][x] === 'H');

  const forward = new Map<number, number[]>();
  const backward = new Map<number, number[]>();
  const nodes: number[] = [];
  const addEdge = (a: number, b: number) => {
    forward.get(a)!.push(b);
    backward.get(b)!.push(a);
  };

  for (let f = 0; f < floors.length; f++) {
    for (let x = 0; x < width; x++) {
      if (!isNode(f, x)) continue;
      const k = key(f, x);
      nodes.push(k);
      forward.set(k, []);
      backward.set(k, []);
    }
  }

  for (let f = 0; f < floors.length; f++) {
    const row = floors[f];
    for (let x = 0; x < width; x++) {
      if (!isNode(f, x)) continue;
      const k = key(f, x);

      // Walk to the right neighbour (both directions).
      if (isNode(f, x + 1)) {
        addEdge(k, key(f, x + 1));
        addEdge(key(f, x + 1), k);
      }

      for (const dir of [-1, 1]) {
        const gx = x + dir;
        if (gx < 0 || gx >= width || isNode(f, gx)) continue;

        // Jump across a short gap.
        let end = gx;
        while (end >= 0 && end < width && !isNode(f, end)) end += dir;
        if (end >= 0 && end < width && Math.abs(end - x) - 1 <= MAX_JUMPABLE_GAP) {
          addEdge(k, key(f, end));
        }

        // Walk off the edge and fall to the next floor below (falling off the bottom is death: no edge).
        for (let g = f - 1; g >= 0; g--) {
          if (isNode(g, gx)) {
            addEdge(k, key(g, gx));
            break;
          }
        }
      }

      // Climb a ladder to the floor above.
      if (f + 1 < floors.length) {
        let ladder = true;
        for (let y = row + 1; y <= floors[f + 1] + 1; y++) {
          if (grid[y][x] !== 'H') ladder = false;
        }
        if (ladder) {
          addEdge(k, key(f + 1, x));
          addEdge(key(f + 1, x), k);
        }
      }
    }
  }

  const reachesAll = (adj: Map<number, number[]>) => {
    const seen = new Set<number>([nodes[0]]);
    const queue = [nodes[0]];
    while (queue.length) {
      for (const next of adj.get(queue.pop()!)!) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return seen.size === nodes.length;
  };

  return nodes.length > 0 && reachesAll(forward) && reachesAll(backward);
}

function placeCharacters(grid: Grid, floors: number[]): boolean {
  const width = grid[0].length;
  // Characters spawn on solid floor, never on a ladder, gap or the outer columns.
  const spawnSpots = (f: number) => {
    const row = floors[f];
    const spots: number[] = [];
    for (let x = 1; x < width - 1; x++) {
      if (grid[row][x] === '#' && grid[row + 1][x] === ' ') spots.push(x);
    }
    return spots;
  };

  const top = floors.length - 1;
  const playerFloor = randInt(1, top - 1);
  const playerSpots = spawnSpots(playerFloor);
  if (playerSpots.length === 0) return false;
  const playerX = playerSpots[randInt(0, playerSpots.length - 1)];
  grid[floors[playerFloor] + 1][playerX] = '@';

  for (let f = 0; f < floors.length; f++) {
    const count = f === 0 || f === top ? 2 : 1;
    const placed: number[] = [];
    for (const x of shuffle(spawnSpots(f))) {
      if (placed.length >= count) break;
      if (f === playerFloor && Math.abs(x - playerX) < SAFE_SPAWN_DISTANCE) continue;
      if (placed.some(px => Math.abs(px - x) < 3)) continue;
      grid[floors[f] + 1][x] = Math.random() < 0.5 ? 'R' : 'S';
      placed.push(x);
    }
    if (placed.length < count) return false;
  }
  return true;
}

function toMap(grid: Grid): string[] {
  return grid.map(row => row.join('')).reverse();
}
