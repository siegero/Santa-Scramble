/*
 * Snowman sprite frames (16x16), facing right. The engine mirrors them when it faces left.
 * A 4-frame waddle built from one base pose: squash into the scarf, then a small hop,
 * with the twig arm and scarf tail swinging between frames.
 *
 * Pixel key: '.' transparent, W snow, G snow shade, H deep shade, K coal/hat, B hat highlight,
 *            R hat band, O carrot, o carrot shade, F scarf, f scarf shade, T twig
 */
import { overlay, shiftRows } from './pixelArt';

export const SNOWMAN_PALETTE: Record<string, string> = {
  W: '#FFFFFF',
  G: '#C4D6EE',
  H: '#8FA7CC',
  K: '#1B1B26',
  B: '#454560',
  R: '#D81921',
  O: '#FF8A1F',
  o: '#C25A0A',
  F: '#1FA34D',
  f: '#0F6B30',
  T: '#7A4A22',
};

// Base pose without the arm and scarf tail. Row 0 is left empty so the snowman can hop.
const BASE = [
  '................',
  '.....KKKKK......',
  '.....KBKKK......',
  '.....RRRRR......',
  '...KKKKKKKKK....',
  '.....GWWWWW.....',
  '....GWWWKWKW....',
  '....GWWWWWOOOo..',
  '....GWWKWKWW....',
  '.....GGWWWW.....',
  '....fFFFFFFF....',
  '...GWWWWWWWWW...',
  '..GWWWWWWKWWWW..',
  '..GWWWWWWWWWWW..',
  '..GGWWWWWKWWWW..',
  '...HGGGGGGGGG...',
];

// Overlays, starting at row 8 ('.' keeps the pixel underneath).
const ARM_UP = [
  '...............T',
  '.............T.T',
  '..............T.',
  '.............T..',
  '................',
];
const ARM_DOWN = [
  '................',
  '................',
  '................',
  '.............TTT',
  '.............T..',
];
const TAIL_HANG = [
  '................',
  '................',
  '...f............',
  '..fF............',
  '..f.............',
];
const TAIL_FLAP = [
  '................',
  '................',
  '.ff.............',
  'fF..............',
  '................',
];

const pose = (arm: string[], tail: string[]) => overlay(overlay(BASE, tail, 8), arm, 8);

export const SNOWMAN_FRAMES: Record<string, string[]> = {
  snowman_0: pose(ARM_UP, TAIL_HANG),
  // Squash: head and scarf sink one pixel into the body
  snowman_1: shiftRows(pose(ARM_DOWN, TAIL_FLAP), 0, 10, 1),
  snowman_2: pose(ARM_DOWN, TAIL_HANG),
  // Hop: the whole snowman lifts one pixel off the floor
  snowman_3: shiftRows(pose(ARM_UP, TAIL_FLAP), 0, 15, -1),
};

export const SNOWMAN_FRAME_COUNT = 4;
