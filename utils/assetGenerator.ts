
import * as THREE from 'three';
import { SPRITES, COLORS, GLOBAL_PALETTE } from '../constants';
import { SANTA_FRAMES, SANTA_PALETTE } from './santaSprites';
import { SNOWMAN_FRAMES, SNOWMAN_PALETTE } from './snowmanSprites';
import { REINDEER_FRAMES, REINDEER_PALETTE } from './reindeerSprites';

const SCALE = 4; // Upscale for crispness

const drawSprite = (
  matrix: (number | string)[][],
  palette: Record<number | string, string> = GLOBAL_PALETTE
) => {
  const height = matrix.length;
  const width = matrix[0]?.length ?? 0;
  const canvas = document.createElement('canvas');
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext('2d')!;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const colorIndex = matrix[y]?.[x] || 0;
      if (colorIndex !== 0 && palette[colorIndex]) {
        ctx.fillStyle = palette[colorIndex];
        ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  // Pixel art is always drawn with nearest filtering, so mipmaps would be wasted work
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

/** Texture from character art (rows of characters, '.' transparent) of any size. */
export const pixelArtTexture = (rows: string[], palette: Record<string, string>) =>
  drawSprite(rows.map(row => row.split('').map(ch => (ch === '.' ? 0 : ch))), palette);

export const createTextures = (): Record<string, THREE.Texture> => {
  const textures: Record<string, THREE.Texture> = {};

  // Character-art sprites (Santa, snowman, reindeer) each have their own palette; '.' is transparent
  const drawPixelArt = (frames: Record<string, string[]>, palette: Record<string, string>) => {
    for (const [key, rows] of Object.entries(frames)) {
      textures[key] = pixelArtTexture(rows, palette);
    }
  };
  drawPixelArt(SANTA_FRAMES, SANTA_PALETTE);
  drawPixelArt(SNOWMAN_FRAMES, SNOWMAN_PALETTE);
  drawPixelArt(REINDEER_FRAMES, REINDEER_PALETTE);

  // Generate standard textures
  
  
  
  textures['floor'] = drawSprite(SPRITES.FLOOR);


  // Alias for backward compatibility
  textures['santa'] = textures['santa_idle_0'];
  textures['reindeer'] = textures['reindeer_0'];
  textures['snowman'] = textures['snowman_0'];

  return textures;
};
