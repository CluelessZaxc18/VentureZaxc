import Phaser from 'phaser';
import type { Juice } from '../fx/juice';
import { rectsOverlap, type DamageableTarget, type HitRect } from '../combat/target';
import { BossBar } from './bossBar';
import { enemiesConfig } from './config';
import { Enemy, type EnemyPlayerView } from './entity';
import { PowerSystem } from './powerSystem';
import type { EnemyRuntime } from './types';

/**
 * Owns the living enemies for the current area. The area's list enters as a
 * staggered wave (see `spawnWave`), up to config maxEnemies. Everything outside
 * this class (melee, arrows, skills) only sees DamageableTarget boxes.
 */

/** One area entry: which enemy, how many. */
export interface WaveEntry {
  id: string;
  count: number;
}

/** Seconds between two enemies of the same area entering. */
const WAVE_STAGGER = 0.4;
export class EnemyManager {
  groundY: number;
  private scene: Phaser.Scene;
  private juice: Juice;
  private runtimes: EnemyRuntime[];
  private byId = new Map<string, EnemyRuntime>();
  private enemies: Enemy[] = [];
  private queue: { id: string; at: number; x: number }[] = [];
  private waveT = 0;
  /** Pooled power projectiles + impacts, owned here so teardown is one call. */
  readonly powers: PowerSystem;
  /** Screen-fixed bar for the boss; hidden whenever no living boss is present. */
  private bossBar: BossBar;
  /** Called once per death, so pickups can roll a drop (bosses are filtered there). */
  onDeath: ((id: string, x: number, isBoss: boolean) => void) | null = null;

  constructor(scene: Phaser.Scene, groundY: number, juice: Juice, runtimes: EnemyRuntime[]) {
    this.scene = scene;
    this.groundY = groundY;
    this.juice = juice;
    this.runtimes = runtimes;
    for (const rt of runtimes) this.byId.set(rt.id, rt);
    this.powers = new PowerSystem(scene, juice);
    this.bossBar = new BossBar(scene, enemiesConfig.bossBar);
  }

  get maxEnemies(): number {
    return Math.max(1, enemiesConfig.maxEnemies);
  }

  get count(): number {
    return this.enemies.filter((e) => !e.done).length;
  }

  /** Feet marks for the dev `?ground` overlay: every live enemy, boss included. */
  feetMarks(): { x: number; y: number }[] {
    return this.enemies.filter((e) => !e.done && !e.isRetiring).map((e) => ({ x: e.x, y: e.footY }));
  }

  /**
   * Spawn an area wave: entries expand in order, entering from the right edge
   * 0.4 s apart and 0.11 screen-widths further left, so they never stack.
   */
  spawnWave(wave: WaveEntry[]): void {
    this.queue = [];
    this.waveT = 0;
    let i = 0;
    for (const entry of wave) {
      const n = Math.max(0, Math.floor(entry.count));
      for (let k = 0; k < n; k++) {
        this.queue.push({ id: entry.id, at: i * WAVE_STAGGER, x: enemiesConfig.spawnX - i * 0.11 });
        i++;
      }
    }
    this.pump();
  }

  /** Enemy HP still standing, including ones still entering (for the area gate). */
  get remaining(): number {
    return this.enemies.filter((e) => e.hp > 0 && !e.isRetiring).length;
  }

  /** Wave members not spawned yet (the stagger queue). */
  get pending(): number {
    return this.queue.length;
  }

  private pump(): void {
    while (this.queue.length && this.queue[0].at <= this.waveT) {
      const next = this.queue.shift()!;
      this.spawnOne(next.id, next.x);
    }
  }

  private spawnOne(id: string, spawnX: number): Enemy | null {
    const rt = this.byId.get(id);
    if (!rt) {
      // A typo in config/areas.json should not quietly spawn the wrong enemy.
      console.warn(`[enemies] no runtime for area enemy "${id}"`);
      return null;
    }
    if (this.count >= this.maxEnemies) return null;
    const enemy = new Enemy(
      this.scene,
      rt,
      this.groundY,
      spawnX,
      this.juice,
      (spec) => this.powers.spawn(spec),
      (id, x, isBoss) => this.onDeath?.(id, x, isBoss),
    );
    this.enemies.push(enemy);
    return enemy;
  }

  /** Called when the player leaves the room: fade out, then removal in update(). */
  clear(): void {
    this.queue = [];
    for (const e of this.enemies) e.retire();
    this.powers.clear();
    this.bossBar.hide();
  }

  setGroundY(y: number): void {
    this.groundY = y;
  }

  update(dt: number, player: EnemyPlayerView): void {
    this.waveT += dt;
    this.pump();
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const others: number[] = [];
      for (const o of this.enemies) if (o !== e && !o.done) others.push(o.x);
      e.update(dt, player, others);
      if (e.done) {
        e.destroy();
        this.enemies.splice(i, 1);
      }
    }
    this.powers.update(dt, player, this.groundY);

    // The floor boss (lowest uid = first spawned) owns the top bar. If it dies,
    // the next living boss inherits it.
    const boss = this.enemies.find((e) => e.isBoss && e.alive);
    if (boss) this.bossBar.update(dt, boss.rt.name, boss.hp / boss.maxHp);
    else this.bossBar.hide();
  }

  getTargets(): DamageableTarget[] {
    const out: DamageableTarget[] = [];
    for (const e of this.enemies) {
      // Phase-immune bosses are skipped, so skills show no number and no hit.
      if (!e.targetable) continue;
      const box = e.box;
      out.push({
        id: e.id + '#' + e.uid,
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        alive: true,
        hit: (damage: number, dir: number) => e.hit(damage, dir),
      });
    }
    return out;
  }

  /** Melee swings and bow arrows: only the measured body box counts, never the sprite or spear. */
  hitRect(rect: HitRect, damage: number): number {
    let hits = 0;
    for (const e of this.enemies) {
      if (!e.hittable) continue;
      if (rectsOverlap(rect, e.box)) {
        e.hit(damage, Math.sign(rect.x + rect.w / 2 - (e.box.x + e.box.w / 2)) || 1);
        hits++;
      }
    }
    return hits;
  }

  drawDebug(g: Phaser.GameObjects.Graphics): void {
    for (const e of this.enemies) e.drawDebug(g);
    this.powers.drawDebug(g);
  }

  destroy(): void {
    for (const e of this.enemies) e.destroy();
    this.enemies = [];
    this.powers.destroy();
    this.bossBar.destroy();
  }
}
