
export const TILE_SIZE = 16;
export const WORLD_WIDTH = 25; // in tiles
export const WORLD_HEIGHT = 15; // in tiles
export const GRAVITY = 900;
export const JUMP_FORCE = 320;
export const MOVE_SPEED = 120;
export const CLIMB_SPEED = 80;
export const ENEMY_SPEED = 60;
// Global game speed multiplier applied to the frame time step (1 = original speed)
export const GAME_SPEED = 0.95;
// Height in pixels of the deadly part of an enemy, measured from its feet (sprite is 16 tall)
export const ENEMY_HITBOX_HEIGHT = 12;
// Chance (0-1) that an enemy drops down a ladder hole instead of walking across it
export const ENEMY_LADDER_DROP_CHANCE = 0.5;

export const COLORS = {
  BACKGROUND: '#001133', // Deep arcade blue
  WHITE: '#FFFFFF',
  RED: '#D81921',
  GREEN: '#008C38',
  BROWN: '#B86F28',
  SKIN: '#FFCCAA',
  BLACK: '#000000',
  ORANGE: '#FF7F00',
  SKY_GRID: '#051A45',
  TILE_DARK: '#002255',
  BLUE: '#2B57E0',
  PURPLE: '#9C27B0',
  YELLOW: '#FFEB3B',
  TEAL: '#009688',
  PINK: '#E91E63'
};

/**
 * GLOBAL COLOR PALETTE
 * 0: Transparent
 * 1: Red
 * 2: White
 * 3: Brown
 * 4: Skin Tone
 * 5: Black
 * 6: Orange
 * 7: Green
 * 8: Dark Tile Blue
 * 9: Blue
 * 10: Purple
 * 11: Yellow
 * 12: Teal
 * 13: Pink
 */
export const GLOBAL_PALETTE: Record<number, string> = {
  1: COLORS.RED,
  2: COLORS.WHITE,
  3: COLORS.BROWN,
  4: COLORS.SKIN,
  5: COLORS.BLACK,
  6: COLORS.ORANGE,
  7: COLORS.GREEN,
  8: COLORS.TILE_DARK,
  9: COLORS.BLUE,
  10: COLORS.PURPLE,
  11: COLORS.YELLOW,
  12: COLORS.TEAL,
  13: COLORS.PINK
};

// 16x16 Bitmap definitions
export const SPRITES = {
// FLOOR: 2:White (Snow), 8:Dark Tile Blue
FLOOR: [
    [2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2], // Deep snow top
    [2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2],
    [2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2],
    [2,2,2,2,0,2,2,2,2,0,2,2,2,2,2,2], // Drifts
    [0,2,2,0,0,0,2,2,0,0,0,2,2,0,0,0], // Icicles
    [8,8,8,8,8,8,8,8,0,8,8,8,8,8,8,8],
    [0,8,8,2,8,8,0,0,0,0,8,8,2,8,0,0], // Subtle frosting
    [0,0,8,8,8,8,8,8,8,8,8,8,8,2,8,8],
    [0,0,0,0,0,0,8,8,8,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,8,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,2,0,0,0,0,0,0,0,0], // Subtle frosting
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
],
};
