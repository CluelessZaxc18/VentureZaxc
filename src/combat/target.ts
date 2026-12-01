// One interface for anything the player can damage. Enemies implement it, and
// melee, bow arrows and skills all target it instead of a specific entity type.
export interface DamageableTarget {
  id: string;
  /** Hurtbox in world space (not the sprite bounds). */
  x: number;
  y: number;
  w: number;
  h: number;
  alive: boolean;
  hit: (damage: number, dir: number) => void;
}

export interface HitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function rectsOverlap(a: HitRect, b: HitRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
