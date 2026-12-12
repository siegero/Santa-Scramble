
import * as THREE from 'three';
import { SPRITES, COLORS, GLOBAL_PALETTE } from '../constants';
import { SANTA_FRAMES, SANTA_PALETTE } from './santaSprites';
import { SNOWMAN_FRAMES, SNOWMAN_PALETTE } from './snowmanSprites';
import { REINDEER_FRAMES, REINDEER_PALETTE } from './reindeerSprites';

export const createTextures = (): Record<string, THREE.Texture> => {
  const textures: Record<string, THREE.Texture> = {};

  const drawSprite = (
    matrix: (number | string)[][],
    palette: Record<number | string, string> = GLOBAL_PALETTE
  ) => {
    const size = 16;
    const scale = 4; // Upscale for crispness
    const canvas = document.createElement('canvas');
    canvas.width = size * scale;
    canvas.height = size * scale;
    const ctx = canvas.getContext('2d')!;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const colorIndex = matrix[y]?.[x] || 0;
        if (colorIndex !== 0 && palette[colorIndex]) {
          ctx.fillStyle = palette[colorIndex];
          ctx.fillRect(x * scale, y * scale, scale, scale);
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // Character-art sprites (Santa, snowman, reindeer) each have their own palette; '.' is transparent
  const drawPixelArt = (frames: Record<string, string[]>, palette: Record<string, string>) => {
    for (const [key, rows] of Object.entries(frames)) {
      textures[key] = drawSprite(rows.map(row => row.split('').map(ch => (ch === '.' ? 0 : ch))), palette);
    }
  };
  drawPixelArt(SANTA_FRAMES, SANTA_PALETTE);
  drawPixelArt(SNOWMAN_FRAMES, SNOWMAN_PALETTE);
  drawPixelArt(REINDEER_FRAMES, REINDEER_PALETTE);

  // Generate standard textures
  
  
  // Register the 2 tree variants
  textures['tree_0'] = drawSprite(SPRITES.TREE_0);
  textures['tree_1'] = drawSprite(SPRITES.TREE_1);
  
  textures['floor'] = drawSprite(SPRITES.FLOOR);
  textures['ladder'] = drawSprite(SPRITES.LADDER);

  // Generate Gift Variations
  const giftVariants = [
    { name: 'gift_red', colorIdx: 1 },
    { name: 'gift_green', colorIdx: 7 },
    { name: 'gift_orange', colorIdx: 6 },
    { name: 'gift_blue', colorIdx: 9 },
    { name: 'gift_purple', colorIdx: 10 },
    { name: 'gift_yellow', colorIdx: 11 },
    { name: 'gift_teal', colorIdx: 12 },
  ];

  giftVariants.forEach(variant => {
    const matrix = SPRITES.GIFT.map(row => row.map(pixel => pixel === 1 ? variant.colorIdx : pixel));
    textures[variant.name] = drawSprite(matrix);
  });

  // Alias for backward compatibility
  textures['santa'] = textures['santa_idle_0'];
  textures['reindeer'] = textures['reindeer_0'];
  textures['snowman'] = textures['snowman_0'];
  textures['gift'] = textures['gift_red'];
  textures['tree'] = textures['tree_0']; // Default fallback

  return textures;
};
