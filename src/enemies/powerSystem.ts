import Phaser from 'phaser';
import { rectsOverlap } from '../combat/target';
import type { Juice } from '../fx/juice';
import type { EnemyPowerClipRuntime, EnemyPowerFrameRuntime } from './types';

const VIEW_W = 960;
const POOL_CAP = 8;
/** Above enemies (depth 18), below the HUD (800). */
const PROJECTILE_DEPTH = 20;
const IMPACT_DEPTH = 21;

export interface PowerTargetView {
  bodyRect: { x: number; y: number; w: number; h: number };
  /** Returns false when the hit was dodged (dash) or ignored (i-frames). */
  takeHit(damage: number, fromX: number): boolean;
}

export interface PowerShotSpec {
  x: number;
  y: number;
  dir: 1 | -1;
  speed: number;
  damage: number;
  hitboxScale: number;
  projectileScale: number;
  impactScale: number;
  projectile: EnemyPowerClipRuntime;
  impact: EnemyPowerClipRuntime | null;
}

/** Handle the owner (an Enemy) keeps so dying can clear its own shot. */
export interface PowerShot {
  readonly active: boolean;
  /** Remove the shot; `withImpact` plays the impact at its current spot. */
  release(withImpact: boolean): void;
}

interface Shot {
  sprite: Phaser.GameObjects.Image;
  handle: PowerShot;
  clip: EnemyPowerClipRuntime | null;
  impact: EnemyPowerClipRuntime | null;
  x: number;
  y: number;
  dir: 1 | -1;
  speed: number;
  damage: number;
  hitboxScale: number;
  projectileScale: number;
  impactScale: number;
  age: number;
  active: boolean;
}

interface Impact {
  sprite: Phaser.GameObjects.Image;
  clip: EnemyPowerClipRuntime | null;
  x: number;
  y: number;
  age: number;
  active: boolean;
}

function frameAt(clip: EnemyPowerClipRuntime, age: number): EnemyPowerFrameRuntime {
  const n = clip.frames.length;
  const raw = Math.floor(age * clip.fps);
  return clip.frames[clip.loop ? ((raw % n) + n) % n : Math.min(n - 1, Math.max(0, raw))];
}

/**
 * Boss power projectiles and their impact effects. Pooled (cap 8 each), moved on
 * whole pixels, and owned by the EnemyManager so room changes and teardown clear
 * everything through one call.
 */
export class PowerSystem {
  private scene: Phaser.Scene;
  private juice: Juice;
  private shots: Shot[] = [];
  private impacts: Impact[] = [];

  constructor(scene: Phaser.Scene, juice: Juice) {
    this.scene = scene;
    this.juice = juice;
  }

  get count(): number {
    return this.shots.filter((s) => s.active).length;
  }

  /** Spawn one projectile; returns a handle, or null when the pool is full. */
  spawn(spec: PowerShotSpec): PowerShot | null {
    if (!spec.projectile.frames.length) return null;
    let slot = this.shots.find((s) => !s.active);
    if (!slot) {
      if (this.shots.length >= POOL_CAP) return null;
      const sprite = this.scene.add.image(0, 0, spec.projectile.frames[0].key).setDepth(PROJECTILE_DEPTH);
      const handle: PowerShot = {
        get active() {
          return false;
        },
        release: () => undefined,
      };
      slot = {
        sprite,
        handle,
        clip: null,
        impact: null,
        x: 0,
        y: 0,
        dir: 1,
        speed: 0,
        damage: 0,
        hitboxScale: 1,
        projectileScale: 1,
        impactScale: 1,
        age: 0,
        active: false,
      };
      this.shots.push(slot);
    }

    const shot = slot;
    shot.active = true;
    shot.handle = {
      get active() {
        return shot.active;
      },
      release: (withImpact: boolean) => this.release(shot, withImpact),
    };
    shot.clip = spec.projectile;
    shot.impact = spec.impact;
    shot.x = Math.round(spec.x);
    shot.y = Math.round(spec.y);
    shot.dir = spec.dir;
    shot.speed = spec.speed;
    shot.damage = spec.damage;
    shot.hitboxScale = spec.hitboxScale;
    shot.projectileScale = spec.projectileScale;
    shot.impactScale = spec.impactScale;
    shot.age = 0;
    const f = frameAt(spec.projectile, 0);
    shot.sprite.setTexture(f.key).setVisible(true).setAlpha(1).setScale(spec.projectileScale);
    shot.sprite.setFlipX(spec.dir < 0);
    shot.sprite.setPosition(shot.x, shot.y);
    return shot.handle;
  }

  private release(shot: Shot, withImpact: boolean): void {
    if (!shot.active) return;
    shot.active = false;
    shot.sprite.setVisible(false);
    if (withImpact) this.playImpact(shot.impact, shot.impactScale, shot.x, shot.y, shot.dir < 0);
  }

  private playImpact(
    clip: EnemyPowerClipRuntime | null,
    scale: number,
    x: number,
    y: number,
    flipX: boolean,
  ): void {
    if (!clip || !clip.frames.length) return;
    let slot = this.impacts.find((i) => !i.active);
    if (!slot) {
      if (this.impacts.length >= POOL_CAP) return;
      slot = {
        sprite: this.scene.add.image(0, 0, clip.frames[0].key).setDepth(IMPACT_DEPTH),
        clip: null,
        x: 0,
        y: 0,
        age: 0,
        active: false,
      };
      this.impacts.push(slot);
    }
    slot.active = true;
    slot.clip = clip;
    slot.x = Math.round(x);
    slot.y = Math.round(y);
    slot.age = 0;
    slot.sprite
      .setTexture(clip.frames[0].key)
      .setPosition(slot.x, slot.y)
      .setScale(scale)
      .setFlipX(flipX)
      .setVisible(true)
      .setAlpha(1);
  }

  /** Hit area of the current projectile frame: opaque bbox x scale x hitboxScale. */
  private hitbox(shot: Shot): { x: number; y: number; w: number; h: number } {
    const clip = shot.clip;
    const f = clip ? frameAt(clip, shot.age) : null;
    if (!f) return { x: shot.x, y: shot.y, w: 0, h: 0 };
    const s = shot.projectileScale;
    const bw = f.bbox.w * s * shot.hitboxScale;
    const bh = f.bbox.h * s * shot.hitboxScale;
    const cx = shot.x - (f.texW * s) / 2 + (f.bbox.x + f.bbox.w / 2) * s;
    const cy = shot.y - (f.texH * s) / 2 + (f.bbox.y + f.bbox.h / 2) * s;
    return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
  }

  update(dt: number, player: PowerTargetView, groundY: number): void {
    for (const shot of this.shots) {
      if (!shot.active || !shot.clip) continue;
      shot.age += dt;
      shot.x += shot.dir * shot.speed * dt;
      const f = frameAt(shot.clip, shot.age);
      shot.sprite.setTexture(f.key);
      shot.sprite.setPosition(Math.round(shot.x), Math.round(shot.y));

      const box = this.hitbox(shot);
      if (rectsOverlap(box, player.bodyRect)) {
        // A dash through the shot counts as a dodge: takeHit() returns false, so
        // the projectile keeps flying instead of landing.
        if (player.takeHit(shot.damage, shot.x)) {
          this.juice.ring(Math.round(shot.x), Math.round(shot.y), 7, 0xffb08a);
          this.release(shot, true);
          continue;
        }
      }
      if (box.y + box.h >= groundY) {
        this.release(shot, true);
        continue;
      }
      if (box.x + box.w < -40 || box.x > VIEW_W + 40) {
        this.release(shot, true);
      }
    }

    for (const imp of this.impacts) {
      if (!imp.active || !imp.clip) continue;
      imp.age += dt;
      const idx = Math.floor(imp.age * imp.clip.fps);
      if (idx >= imp.clip.frames.length) {
        imp.active = false;
        imp.sprite.setVisible(false);
        continue;
      }
      imp.sprite.setTexture(imp.clip.frames[idx].key);
      imp.sprite.setPosition(Math.round(imp.x), Math.round(imp.y));
    }
  }

  /** Room change / back button / defeat: drop every shot and effect at once. */
  clear(): void {
    for (const shot of this.shots) {
      shot.active = false;
      shot.sprite.setVisible(false);
      shot.clip = null;
    }
    for (const imp of this.impacts) {
      imp.active = false;
      imp.sprite.setVisible(false);
      imp.clip = null;
    }
  }

  drawDebug(g: Phaser.GameObjects.Graphics): void {
    g.lineStyle(1, 0xff6ad5, 0.95);
    for (const shot of this.shots) {
      if (!shot.active) continue;
      const b = this.hitbox(shot);
      g.strokeRect(Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h));
    }
  }

  destroy(): void {
    for (const shot of this.shots) shot.sprite.destroy();
    this.shots = [];
    for (const imp of this.impacts) imp.sprite.destroy();
    this.impacts = [];
  }
}
