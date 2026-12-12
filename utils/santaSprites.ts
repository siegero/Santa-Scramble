/*
 * Santa sprite frames (16x16), facing right. The engine mirrors them when Santa faces left.
 * Frames are assembled from parts (upper body, arm, legs) so every pose shares the same
 * head and body, and the run cycle can bob the body up and down.
 *
 * Pixel key: '.' transparent, R red, D dark red, W white, G fur shade, S skin, C rosy,
 *            K black, Y gold, B boot highlight
 */
import { overlay, mirror } from './pixelArt';

export const SANTA_PALETTE: Record<string, string> = {
  R: '#D81921',
  D: '#8E0F16',
  W: '#FFFFFF',
  G: '#BFC8D8',
  S: '#FFCCAA',
  C: '#F0857A',
  K: '#1B1B26',
  Y: '#FFD23F',
  B: '#4A4A5C',
};

const SIZE = 16;

// Head and body, 13 rows. The first row is empty so the body can be lifted by one pixel.
const UPPER = [
  '................',
  '......DRRR......',
  '....DDRRRRRR....',
  '.WWDRRRRRRRRR...',
  '.WG..WWWWWWWWW..',
  '.....WSSSSKSS...',
  '.....WSSSCSSCC..',
  '....RWWWWWWWWW..',
  '...DRRGWWWWWWWR.',
  '..DRRRRGWWWWWRR.',
  '..DRRRRRGWWWRRR.',
  '..KKKKKKKKKYYKK.',
  '...WWWWWWWWWWWG.',
];

// Breathing frame: chest drops a pixel, so the beard and belly sit lower.
const UPPER_BREATH = [
  '................',
  '................',
  '......DRRR......',
  '....DDRRRRRR....',
  '.WWDRRRRRRRRR...',
  '.WG..WWWWWWWWW..',
  '.....WSSSSKSS...',
  '.....WSSSCSSCC..',
  '...DRWWWWWWWWWR.',
  '..DRRRGWWWWWWRR.',
  '..DRRRRRGWWWRRR.',
  '..KKKKKKKKKYYKK.',
  '...WWWWWWWWWWWG.',
];

// Arms are overlays on the upper body ('.' keeps what is underneath), rows 7-12.
const ARM_REST = [
  '................',
  '.....D..........',
  '....DRD.........',
  '....DRD.........',
  '....WWG.........',
  '................',
];
const ARM_BACK = [
  '................',
  '...DD...........',
  '..DRD...........',
  '.DRD............',
  '.WW.............',
  '.G..............',
];
const ARM_FORWARD = [
  '................',
  '.....DD.........',
  '.....DRRD.......',
  '......DRRRD.....',
  '.........DWW....',
  '..........WG....',
];
const ARM_UP = [
  '.WW.............',
  '.GW.............',
  '.DRD............',
  '..DRD...........',
  '................',
  '................',
];
const ARM_OUT = [
  '..............WW',
  '.............DRG',
  '.....DD.....DRD.',
  '.....DRRRRRRRD..',
  '................',
  '................',
];

// Legs: 3 rows when standing on the ground, 4 rows when the body is lifted.
const LEGS_IDLE = [
  '....DDD..RRR....',
  '....KKK..KKK....',
  '....KKKB.KKKKB..',
];
const LEGS_STRIDE_NEAR = [ // near (bright) leg forward
  '...DDD....RRR...',
  '..KKD......RRKB.',
  '.KKK.......KKKKB',
];
const LEGS_STRIDE_FAR = [ // far (dark) leg forward
  '...RRR....DDD...',
  '..KKR......DDKB.',
  '.KKK.......KKKKB',
];
const LEGS_PASS_NEAR = [ // near leg planted, far leg swinging forward
  '....DDD.RRR.....',
  '.....DKKRRR.....',
  '......KK.RR.....',
  '........KKKKB...',
];
const LEGS_PASS_FAR = [ // far leg planted, near leg swinging forward
  '....RRR.DDD.....',
  '.....RKKDDD.....',
  '......KK.DD.....',
  '........KKKKB...',
];
const LEGS_TUCK = [
  '...DDDD.RRRR....',
  '....KKD..RRKKB..',
  '.....KK...KKKK..',
];
const LEGS_FALL = [
  '...DDD...RRR....',
  '..KKD.....RRK...',
  '..KK.......KKKB.',
];

// Climbing, seen from behind: one arm reaches up while the other knee lifts. The second frame is a mirror.
const CLIMB_0 = [
  '................',
  '.WW...DRRR......',
  '.GW..DRRRRRR....',
  '.DRDDRRRRRRRR...',
  '..DRWWWWWWWWW...',
  '....GWWWWWWWG...',
  '...DRGWWWWWGRR..',
  '..DRRRRGGGRRRRR.',
  '..DRRRRRRRRRRRR.',
  '..DRRRRRRRRRRDR.',
  '..DRRRRRRRRRRDWW',
  '..KKKKKKKKKKKK..',
  '...WWWWWWWWWWG..',
  '...DRRD...DRRD..',
  '...KKKB...DRRD..',
  '..........KKKB..',
];
/** Stacks an upper body (with an arm overlay) on top of legs, aligned to the bottom of the tile. */
function compose(upper: string[], arm: string[], legs: string[]): string[] {
  const body = overlay(upper, arm, 7);
  // Taller legs push the body up: drop rows from the top (which are empty) to keep 16 rows.
  const rows = [...body, ...legs];
  return rows.slice(rows.length - SIZE);
}

export const SANTA_FRAMES: Record<string, string[]> = {
  santa_idle_0: compose(UPPER, ARM_REST, LEGS_IDLE),
  santa_idle_1: compose(UPPER_BREATH, ARM_REST, LEGS_IDLE),
  // Run cycle: stride, pass (body up), stride with the other leg, pass. Arms swing opposite the legs.
  santa_run_0: compose(UPPER, ARM_BACK, LEGS_STRIDE_NEAR),
  santa_run_1: compose(UPPER, ARM_REST, LEGS_PASS_NEAR),
  santa_run_2: compose(UPPER, ARM_FORWARD, LEGS_STRIDE_FAR),
  santa_run_3: compose(UPPER, ARM_REST, LEGS_PASS_FAR),
  santa_jump: compose(UPPER, ARM_UP, LEGS_TUCK),
  santa_fall: compose(UPPER, ARM_OUT, LEGS_FALL),
  santa_climb_0: CLIMB_0,
  santa_climb_1: mirror(CLIMB_0),
};

export const SANTA_RUN_FRAMES = 4;
