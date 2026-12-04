import Phaser from 'phaser';
import type { ViewInfo } from '../systems/viewport';

/** One character's lowest opaque pixel, in world units. */
export interface GroundMark {
  x: number;
  y: number;
}

/**
 * Dev-only `?ground` overlay: the world ground line across the whole visible
 * view, plus a 1 px cross at every character's feet. Drawn in world space, so a
 * real phone can be checked by eye without guessing whether the art moved or
 * the characters did. Not part of the game UI.
 */
export function drawGroundOverlay(
  g: Phaser.GameObjects.Graphics,
  view: ViewInfo,
  groundY: number,
  marks: GroundMark[],
): void {
  const x0 = Math.round(view.left);
  const x1 = Math.round(view.left + view.width);
  const y = Math.round(groundY);
  g.lineStyle(1, 0x35e0ff, 0.9);
  g.lineBetween(x0, y, x1, y);
  g.lineStyle(1, 0x35e0ff, 0.35);
  g.lineBetween(x0, y - 1, x1, y - 1);

  g.lineStyle(1, 0xffe066, 1);
  for (const m of marks) {
    const mx = Math.round(m.x);
    const my = Math.round(m.y);
    g.lineBetween(mx - 2, my, mx + 2, my);
    g.lineBetween(mx, my - 2, mx, my + 2);
  }
}
