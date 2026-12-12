/*
 * Helpers for character-art sprites: each frame is an array of 16-character strings,
 * one per row, top row first. '.' is transparent; other characters are keys in the
 * sprite's own palette.
 */

/** Draws `top` over `base` starting at `startRow`; '.' in `top` keeps the pixel underneath. */
export function overlay(base: string[], top: string[], startRow: number): string[] {
  const out = base.slice();
  top.forEach((row, i) => {
    const y = startRow + i;
    if (y < 0 || y >= out.length) return;
    out[y] = out[y].split('').map((ch, x) => (row[x] && row[x] !== '.' ? row[x] : ch)).join('');
  });
  return out;
}

/** Flips a frame horizontally. */
export const mirror = (frame: string[]) => frame.map(row => row.split('').reverse().join(''));

/**
 * Moves rows `from`..`to` (inclusive) by `dy` rows (negative is up), keeping the frame height.
 * Rows the block moves over are replaced, and rows it leaves behind become transparent.
 */
export function shiftRows(frame: string[], from: number, to: number, dy: number): string[] {
  const blank = '.'.repeat(frame[0].length);
  const block = frame.slice(from, to + 1);
  const out = frame.map((row, y) => (y >= from && y <= to ? blank : row));
  return overlayOpaque(out, block, from + dy);
}

// Like overlay, but the block's transparent pixels also replace what is underneath.
function overlayOpaque(base: string[], block: string[], startRow: number): string[] {
  const out = base.slice();
  block.forEach((row, i) => {
    const y = startRow + i;
    if (y >= 0 && y < out.length) out[y] = row;
  });
  return out;
}
