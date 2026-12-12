export enum EntityType {
  PLAYER,
  ENEMY_REINDEER,
  ENEMY_SNOWMAN,
  GIFT,
  DECORATION // Trees
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
