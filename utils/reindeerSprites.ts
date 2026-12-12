/*
 * Reindeer sprite frames (16x16), facing right. The engine mirrors them when it faces left.
 * A 4-frame gallop: the body (head, antlers, torso) is shared, the legs change each frame,
 * and the body lifts one pixel when the legs gather under it.
 * The antlers stay in the top rows, which are outside the enemy hitbox (ENEMY_HITBOX_HEIGHT).
 *
 * Pixel key: '.' transparent, B fur, D fur shade, L light chest/belly, A antler, a antler shade,
 *            K eye/hooves, N nose, C collar, Y bell, W tail
 */
export const REINDEER_PALETTE: Record<string, string> = {
  B: '#9A5B2A',
  D: '#5E3415',
  L: '#E3BE88',
  A: '#EADBB4',
  a: '#B49A6A',
  K: '#1B1B26',
  N: '#E8202B',
  C: '#D81921',
  Y: '#FFD23F',
  W: '#FFFFFF',
};

const SIZE = 16;

// Head, antlers and torso, 12 rows. Row 0 is empty so the body can lift by one pixel.
const BODY = [
  '................',
  '.......a.a.A.A..',
  '........aa..AA..',
  '.........aDA....',
  '.........DBBB...',
  '..........BBKBB.',
  '..........BBBBBN',
  '.........CDBBL..',
  '.W.DBBBBBCYBL...',
  '..DBBBBBBBBBLL..',
  '..DBBBBBBBBBL...',
  '...DLLLLLLLLB...',
];

// Legs: near legs in fur colour, far legs in shade. 4 rows on the ground, 5 when the body lifts.
const LEGS_REACH = [ // front legs reach forward, back legs push back
  '..DB.....BD.....',
  '.DB.......BD....',
  '.B.........BD...',
  'K...........KK..',
];
const LEGS_LAND = [ // front legs land under the chest, back legs still behind
  '..DB.....BD.....',
  '.DB......BD.....',
  'DB.......BD.....',
  'K........KK.....',
];
const LEGS_GATHER = [ // all legs tucked under the body
  '....DB..BD......',
  '....DB..BD......',
  '.....DB.BD......',
  '.....DBBD.......',
  '.....KK.KK......',
];
const LEGS_PUSH = [ // back legs plant and push, front legs lift forward
  '...DB....BDB....',
  '...DB.....BB....',
  '...DB......BK...',
  '...KK...........',
];

function compose(legs: string[]): string[] {
  // Taller legs push the body up: drop rows from the top (which are empty) to keep 16 rows.
  const rows = [...BODY, ...legs];
  return rows.slice(rows.length - SIZE);
}

export const REINDEER_FRAMES: Record<string, string[]> = {
  reindeer_0: compose(LEGS_REACH),
  reindeer_1: compose(LEGS_LAND),
  reindeer_2: compose(LEGS_GATHER),
  reindeer_3: compose(LEGS_PUSH),
};

export const REINDEER_FRAME_COUNT = 4;
