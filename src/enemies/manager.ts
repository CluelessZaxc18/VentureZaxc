import Phaser from 'phaser';
import type { Juice } from '../fx/juice';
import { rectsOverlap, type DamageableTarget, type HitRect } from '../combat/target';
import { BossBar } from './bossBar';
import { enemiesConfig } from './config';
import { Enemy, type EnemyPlayerView } from './entity';
import { PowerSystem } from './powerSystem';
import type { EnemyRuntime } from './types';

/**
 * Owns the living enemies for the current room. One enemy enters per room; the
 * SPAWN button adds more up to config maxEnemies. Everything outside this class
 * (melee, arrows, skills) only sees DamageableTarget boxes.
 */
export class EnemyManager {
  groundY: number;
  private scene: Phaser.Scene;
  private juice: Juice;
  private runtimes: EnemyRuntime[];
  private enemies: Enemy[] = [];
  /** Pooled power projectiles + impacts, owned here so teardown is one call. */
  readonly powers: PowerSystem;
  /** Screen-fixed bar for the boss; hidden whenever no living boss is present. */
  private bossBar: BossBar;

  constructor(scene: Phaser.Scene, groundY: number, juice: Juice, runtimes: EnemyRuntime[]) {
    this.scene = scene;
    this.groundY = groundY;
    this.juice = juice;
    this.runtimes = runtimes;
    this.powers = new PowerSystem(scene, juice);
    this.bossBar = new BossBar(scene, enemiesConfig.bossBar);
  }

  get maxEnemies(): number {
    return Math.max(1, enemiesConfig.maxEnemies);
  }

  get count(): number {
    return this.enemies.filter((e) => !e.done).length;
  }

  spawn(): Enemy | null {
    if (!this.runtimes.length) return null;
    if (this.count >= this.maxEnemies) return null;
    const rt = this.runtimes[0];
    const enemy = new Enemy(
      this.scene,
      rt,
      this.groundY,
      enemiesConfig.spawnX,
      this.juice,
      (spec) => this.powers.spawn(spec),
    );
    this.enemies.push(enemy);
    return enemy;
  }

  spawnExtra(): Enemy | null {
    return this.spawn();
  }

  /** Called when the player leaves the room: fade out, then removal in update(). */
  clear(): void {
    for (const e of this.enemies) e.retire();
    this.powers.clear();
    this.bossBar.hide();
  }

  setGroundY(y: number): void {
    this.groundY = y;
  }

  update(dt: number, player: EnemyPlayerView): void {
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

    // The floor boss (lowest uid = first spawned) owns the top bar; SPAWN copies keep
    // their floating bar. If it dies, the next living boss inherits it.
    const boss = this.enemies.find((e) => e.isBoss && e.alive);
    if (boss) this.bossBar.update(dt, boss.rt.name, boss.hp / boss.maxHp);
    else this.bossBar.hide();
  }

  getTargets(): DamageableTarget[] {
    const out: DamageableTarget[] = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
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
