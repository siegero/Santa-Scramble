
export const TILE_SIZE = 16;
export const WORLD_WIDTH = 25; // in tiles
export const WORLD_HEIGHT = 15; // in tiles
export const GRAVITY = 900;
export const JUMP_FORCE = 320;
export const MOVE_SPEED = 120;
export const CLIMB_SPEED = 80;
export const ENEMY_SPEED = 60;
// Global game speed multiplier applied to the frame time step (1 = original speed)
export const GAME_SPEED = 1;
// Height in pixels of the deadly part of an enemy, measured from its feet (sprite is 16 tall)
export const ENEMY_HITBOX_HEIGHT = 12;
// Chance (0-1) that an enemy drops down a ladder hole instead of walking across it
export const ENEMY_LADDER_DROP_CHANCE = 0.5;
// Seconds an enemy keeps going before turning round when Santa gets behind it (e.g. by jumping over)
export const ENEMY_TURN_DELAY = 0.3;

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
