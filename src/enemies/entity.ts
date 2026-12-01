import Phaser from 'phaser';
import type { Juice } from '../fx/juice';
import { enemiesConfig } from './config';
import { EnemyHealthBar } from './healthBar';
import type { EnemyActionRuntime, EnemyRuntime } from './types';

const VIEW_W = 960;

export type EnemyState = 'entering' | 'idle' | 'run' | 'attack' | 'jump' | 'hurt' | 'dying' | 'dead';

/** What the enemy needs from the player each frame; Player satisfies this structurally. */
export interface EnemyPlayerView {
  x: number;
  y: number;
  alive: boolean;
  bodyRect: { x: number; y: number; w: number; h: number };
  /** Returns false when the hit was dodged or ignored (i-frames, already dead). */
  takeHit(damage: number, fromX: number): boolean;
}

const LEAP_VY = -760;
const LEAP_GRAVITY = 2100;
const LEAP_TIME = (2 * -LEAP_VY) / LEAP_GRAVITY;
const RISE_TIME = 0.55;
const DEATH_FADE = 0.4;
const RETIRE_FADE = 0.18;

let nextUid = 1;

export class Enemy {
  readonly id: string;
  readonly uid: number = nextUid++;
  readonly rt: EnemyRuntime;
  x: number;
  feetY: number;
  hp: number;
  maxHp: number;
  state: EnemyState = 'entering';
  done = false;

  private scene: Phaser.Scene;
  private juice: Juice;
  private sprite: Phaser.GameObjects.Image;
  private bar: EnemyHealthBar;
  private entrance: 'leapIn' | 'riseUp';
  private groundY: number;
  private riseStart: number;
  private riseFrom: number;
  private targetX: number;
  private dir = -1;
  private entranceT = 0;
  private idleT = 0;
  private stateT = 0;
  private attackT = 0;
  private attackHitDone = false;
  private atkCd = 0;
  private moveSpeed: number;
  private attackRange: number;
  private attackCooldown: number;
  private attackHit: number;
  private damage: number;
  private behavior: string;
  private stepT = 0;
  private flashT = 0;
  private knockX = 0;
  private knockV = 0;
  private vx = 0;
  private vy = 0;
  private deathT = 0;
  private fadeT = 0;
  private retiring = false;
  private retireT = 0;
  private smokeT = 0;
  private maskG: Phaser.GameObjects.Graphics | null = null;

  constructor(scene: Phaser.Scene, rt: EnemyRuntime, groundY: number, spawnX: number, juice: Juice) {
    this.scene = scene;
    this.rt = rt;
    this.juice = juice;
    this.groundY = groundY;
    this.id = rt.id;
    this.maxHp = Math.max(1, rt.config.maxHp ?? 150);
    this.hp = this.maxHp;
    this.targetX = Math.round(Phaser.Math.Clamp(spawnX, 0.2, 0.94) * VIEW_W);
    this.entrance = rt.config.entrance ?? enemiesConfig.entrance;
    this.behavior = rt.config.behavior ?? 'melee';
    this.moveSpeed = Math.max(0, rt.config.moveSpeed ?? 170);
    this.attackRange = Math.max(24, rt.config.attackRange ?? 96);
    this.attackCooldown = Math.max(0.1, rt.config.attackCooldown ?? 1.05);
    this.attackHit = Phaser.Math.Clamp(rt.config.attackHit ?? 0.45, 0.05, 0.95);
    this.damage = Math.max(0, rt.config.damage ?? 10);

    const first = rt.actions.idle?.frames[0] ?? Object.values(rt.actions)[0]?.frames[0];
    this.sprite = scene.add.image(VIEW_W + 70, groundY, first?.key ?? '__DEFAULT');
    this.sprite.setOrigin(0.5, 1).setDepth(18);

    this.riseFrom = rt.hurtbox.h * rt.scale;
    this.riseStart = groundY + this.riseFrom;
    if (this.entrance === 'riseUp') {
      this.x = this.targetX;
      this.feetY = this.riseStart;
      this.maskG = scene.add.graphics().setVisible(false);
      this.maskG.fillStyle(0xffffff).fillRect(0, 0, VIEW_W, groundY);
      this.sprite.setMask(this.maskG.createGeometryMask());
    } else {
      this.x = VIEW_W + 70;
      this.feetY = groundY;
      this.vx = (this.targetX - this.x) / LEAP_TIME;
      this.vy = LEAP_VY;
    }

    this.bar = new EnemyHealthBar(scene, rt.name, enemiesConfig.healthBar);
    this.bar.setVisible(true);
    this.render(0);
  }

  get alive(): boolean {
    return this.hp > 0 && this.state !== 'dying' && this.state !== 'dead' && this.state !== 'entering' && !this.retiring;
  }

  get hittable(): boolean {
    return this.alive;
  }

  /** Hurtbox in world space: one fixed box anchored at the feet. */
  get box(): { x: number; y: number; w: number; h: number } {
    const hb = this.rt.hurtbox;
    const s = this.rt.scale;
    return {
      x: this.x + this.knockX + hb.x * s,
      y: this.feetY + hb.y * s,
      w: hb.w * s,
      h: hb.h * s,
    };
  }

  hit(damage: number, dir: number): void {
    if (!this.hittable) return;
    this.hp = Math.max(0, this.hp - damage);
    this.flashT = 0.14;
    this.knockV = Math.sign(dir || 1) * 46;
    this.bar.noteDamage(this.hp / this.maxHp);
    if (this.hp <= 0) this.die();
  }

  private die(): void {
    this.state = 'dying';
    this.deathT = 0;
    this.fadeT = 0;
    this.flashT = 0;
    this.bar.setVisible(false);
  }

  /** Fade out and remove when the player leaves the room. */
  retire(): void {
    if (this.retiring || this.done) return;
    this.retiring = true;
    this.retireT = 0;
    this.bar.setVisible(false);
  }

  update(dt: number, player: EnemyPlayerView, others: number[] = []): void {
    if (this.done) return;
    this.idleT += dt;
    this.stateT += dt;

    if (this.retiring) {
      this.retireT += dt;
      const a = Math.max(0, 1 - this.retireT / RETIRE_FADE);
      this.sprite.setAlpha(a);
      if (a <= 0) this.done = true;
      return;
    }

    if (this.state === 'dying') {
      this.deathT += dt;
      const die = this.rt.actions.die;
      const dur = die ? die.frames.length / Math.max(1, die.fps) : 0.4;
      if (this.deathT >= dur) {
        this.fadeT += dt;
        this.sprite.setAlpha(Math.max(0, 1 - this.fadeT / DEATH_FADE));
        if (this.fadeT >= DEATH_FADE) {
          this.state = 'dead';
          this.done = true;
        }
      }
      this.render(this.deathT);
      return;
    }

    if (this.state === 'entering') {
      this.entranceT += dt;
      if (this.entrance === 'riseUp') {
        const k = Phaser.Math.Clamp(this.entranceT / RISE_TIME, 0, 1);
        const eased = 1 - Math.pow(1 - k, 3);
        this.feetY = this.riseStart - this.riseFrom * eased;
        this.smokeT -= dt;
        if (this.smokeT <= 0) {
          this.smokeT = 0.07;
          this.juice.ring(this.x - 10 + Math.random() * 20, this.feetY - 6, 4, 0x9a5bff);
        }
        if (k >= 1) this.land();
      } else {
        this.vy += LEAP_GRAVITY * dt;
        this.x += this.vx * dt;
        this.feetY += this.vy * dt;
        if (this.vy > 0 && this.feetY >= this.groundY) {
          this.feetY = this.groundY;
          this.x = this.targetX;
          this.land();
        }
      }
      this.render(this.entranceT);
      this.updateBar(dt);
      return;
    }

    // Active behaviour: face the player and, unless configured to stand, chase and attack.
    if (player.x < this.x - 3) this.dir = -1;
    else if (player.x > this.x + 3) this.dir = 1;

    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
    if (this.knockV !== 0) {
      this.knockX += this.knockV * dt;
      this.knockV -= this.knockV * Math.min(1, dt * 12);
      if (Math.abs(this.knockV) < 1) this.knockV = 0;
      this.knockX = Phaser.Math.Clamp(this.knockX, -7, 7);
    } else if (this.knockX !== 0) {
      this.knockX += (0 - this.knockX) * Math.min(1, dt * 10);
      if (Math.abs(this.knockX) < 0.4) this.knockX = 0;
    }

    if (this.behavior === 'stand' || !player.alive) {
      if (this.state === 'run' || this.state === 'attack') this.toIdle();
    } else if (this.state === 'attack') {
      this.tickAttack(dt, player);
    } else {
      this.tickBrain(dt, player, others);
    }

    this.render(this.idleT);
    this.updateBar(dt);
  }

  /** Damage of one swing, measured against the player body box, not the sprite. */
  private strike(player: EnemyPlayerView): void {
    const dx = player.x - this.x;
    const inFront = Math.sign(dx) === this.dir && Math.abs(dx) <= this.attackRange + 18;
    if (!inFront || !this.bandOverlaps(player.bodyRect)) {
      this.juice.dust(this.x + this.dir * this.rt.hurtbox.w * this.rt.scale * 0.6, this.feetY, this.dir, 3, 40);
      return;
    }
    // A dashing player dodges: takeHit() reports false, so show no hit feedback.
    if (!player.takeHit(this.damage, this.x)) return;
    this.juice.shake(2.4, 110);
    this.juice.ring(player.x, player.y - 40, 7, 0xffb08a);
  }

  /** True when the player body overlaps the vertical band the swing can reach. */
  private bandOverlaps(body: { x: number; y: number; w: number; h: number }): boolean {
    const top = this.feetY - this.rt.hurtbox.h * this.rt.scale;
    return body.y + body.h > top && body.y < this.feetY + 4;
  }

  private attackDuration(): number {
    const act = this.rt.actions.attack;
    return act ? act.frames.length / Math.max(1, act.fps) : 0.55;
  }

  private startAttack(): void {
    this.state = 'attack';
    this.attackT = 0;
    this.stateT = 0;
    this.attackHitDone = false;
    this.atkCd = this.attackCooldown;
  }

  private tickAttack(dt: number, player: EnemyPlayerView): void {
    this.attackT += dt;
    const dur = this.attackDuration();
    if (!this.attackHitDone && this.attackT >= dur * this.attackHit) {
      this.attackHitDone = true;
      this.strike(player);
    }
    if (this.attackT >= dur) this.toIdle();
  }

  private tickBrain(dt: number, player: EnemyPlayerView, others: number[]): void {
    this.atkCd = Math.max(0, this.atkCd - dt);
    const dx = player.x - this.x;
    const dist = Math.abs(dx);

    if (this.atkCd <= 0 && dist <= this.attackRange && this.bandOverlaps(player.bodyRect)) {
      this.startAttack();
      return;
    }

    // Keep a small gap from an ally already ahead of us in the same direction.
    const blocked = this.dir !== 0 && others.some((ox) => {
      const d = ox - this.x;
      return Math.sign(d) === this.dir && Math.abs(d) < 40;
    });

    if (dist > this.attackRange - 6 && !blocked) {
      if (this.state !== 'run') {
        this.state = 'run';
        this.stateT = 0;
      }
      this.x = Phaser.Math.Clamp(this.x + this.dir * this.moveSpeed * dt, 40, VIEW_W - 40);
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = 0.24;
        this.juice.dust(this.x - this.dir * 14, this.feetY, -this.dir, 1, 20);
      }
    } else if (this.state !== 'idle') {
      this.toIdle();
    }
  }

  private toIdle(): void {
    this.state = 'idle';
    this.stateT = 0;
  }

  private updateBar(dt: number): void {
    const box = this.box;
    this.bar.update(dt, this.hp / this.maxHp, this.x + this.knockX, box.y - enemiesConfig.healthBar.offsetY);
  }

  private land(): void {
    if (this.maskG) {
      this.sprite.clearMask();
      this.maskG.destroy();
      this.maskG = null;
    }
    this.state = 'idle';
    this.idleT = 0;
    this.vx = 0;
    this.vy = 0;
    this.juice.dust(this.x, this.feetY, -this.dir, 6, 60);
    if (this.entrance === 'riseUp') this.juice.ring(this.x, this.feetY - 12, 8, 0xb06bff);
  }

  private actionFor(): EnemyActionRuntime | null {
    const rt = this.rt.actions;
    if (this.state === 'entering') return rt.jump ?? rt.idle ?? null;
    if (this.state === 'dying') return rt.die ?? rt.idle ?? null;
    if (this.state === 'run') return rt.run ?? rt.idle ?? null;
    if (this.state === 'attack') return rt.attack ?? rt.idle ?? null;
    return rt.idle ?? Object.values(rt)[0] ?? null;
  }

  private render(t: number): void {
    const act = this.actionFor();
    if (!act || !act.frames.length) return;
    const n = act.frames.length;
    let idx = 0;
    if (this.state === 'dying') idx = Math.min(n - 1, Math.floor(this.deathT * act.fps));
    else if (this.state === 'entering' && this.entrance === 'leapIn') {
      const p = Phaser.Math.Clamp(t / LEAP_TIME, 0, 0.999);
      idx = Math.floor(p * n);
    } else if (this.state === 'attack') {
      const p = Phaser.Math.Clamp(this.attackT / this.attackDuration(), 0, 0.999);
      idx = Math.floor(p * n);
    } else if (this.state === 'run') idx = Math.floor(this.stateT * act.fps) % n;
    else idx = Math.floor(this.idleT * act.fps) % n;
    const f = act.frames[Math.max(0, Math.min(n - 1, idx))];

    const base = this.rt.scale;
    this.sprite.setTexture(f.key, f.frame);
    this.sprite.setPosition(Math.round(this.x + this.knockX), Math.round(this.feetY + f.groundGap * base));
    this.sprite.setScale(base);
    const flip = this.rt.config.facing === 'left' ? this.dir > 0 : this.dir < 0;
    this.sprite.setFlipX(flip);
    if (this.flashT > 0) this.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else this.sprite.clearTint();
  }

  drawDebug(g: Phaser.GameObjects.Graphics): void {
    if (this.state === 'dead' || this.retiring) return;
    const b = this.box;
    g.lineStyle(1, 0xffa64d, 0.95);
    g.strokeRect(Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h));
    g.lineStyle(1, 0xffa64d, 0.4);
    g.lineBetween(Math.round(this.x), Math.round(this.feetY) - 3, Math.round(this.x), Math.round(this.feetY) + 3);
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.destroy();
    this.bar.destroy();
    if (this.maskG) {
      this.maskG.destroy();
      this.maskG = null;
    }
    this.done = true;
  }
}
