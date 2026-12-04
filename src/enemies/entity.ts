import Phaser from 'phaser';
import type { Juice } from '../fx/juice';
import { enemiesConfig } from './config';
import { EnemyHealthBar } from './healthBar';
import { BOSS_POWER_INTERVAL, SPAWN_HEIGHT_RATIO, bossPowerTest, resolvePower, type ResolvedPower } from './powerConfig';
import type { PowerShot, PowerShotSpec } from './powerSystem';
import type {
  EnemyActionRuntime,
  EnemyPhaseConfig,
  EnemyPowerClipRuntime,
  EnemyPowerKind,
  EnemyPowerRuntime,
  EnemyRuntime,
} from './types';

const VIEW_W = 960;
const CHARGE_WARN = 0.3;

export type EnemyState =
  | 'entering'
  | 'idle'
  | 'run'
  | 'attack'
  | 'jump'
  | 'hurt'
  | 'charge'
  | 'blast'
  | 'dying'
  | 'dead';

/** The manager owns the pooled projectiles; the enemy only asks for one. */
export type PowerBlastSpawner = (spec: PowerShotSpec) => PowerShot | null;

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
  private footSink: number;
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
  /** Vertical float offset (negative = up); 0 for ground enemies. */
  private hoverY = 0;
  private hoverHeight: number;
  private hoverBob: number;
  private hoverPeriod: number;
  private shadow: Phaser.GameObjects.Graphics | null = null;
  private onBlast: PowerBlastSpawner | null;
  private powers: EnemyPowerRuntime[];
  private powerIdx = 0;
  private powerCd = 0;
  private activePower: EnemyPowerRuntime | null = null;
  private resolved: ResolvedPower | null = null;
  private chargeT = 0;
  private blastT = 0;
  private blastFired = false;
  private powerShot: PowerShot | null = null;
  private glow: Phaser.GameObjects.Graphics;
  private onDeath: ((id: string, x: number, isBoss: boolean) => void) | null;
  private phaseCfg: EnemyPhaseConfig | null;
  /** One-time HP phase: true while immune and playing the phase poses. */
  private phaseActive = false;
  private phaseDone = false;
  private phaseStage: 'powering_up' | 'unfazed' = 'powering_up';
  private phaseT = 0;

  constructor(
    scene: Phaser.Scene,
    rt: EnemyRuntime,
    groundY: number,
    spawnX: number,
    juice: Juice,
    onBlast: PowerBlastSpawner | null = null,
    onDeath: ((id: string, x: number, isBoss: boolean) => void) | null = null,
  ) {
    this.scene = scene;
    this.onDeath = onDeath;
    this.phaseCfg = rt.config.phases?.[0] ?? null;
    this.rt = rt;
    this.juice = juice;
    this.onBlast = onBlast;
    this.powers = rt.powers ?? [];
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
    this.footSink = rt.config.footSink ?? enemiesConfig.footSink;
    this.hoverHeight = Math.max(0, rt.config.hover?.height ?? 0);
    this.hoverBob = Math.max(0, rt.config.hover?.bob ?? 0);
    this.hoverPeriod = Math.max(0.2, rt.config.hover?.period ?? 1.6);

    const first = rt.actions.idle?.frames[0] ?? Object.values(rt.actions)[0]?.frames[0];
    this.sprite = scene.add.image(VIEW_W + 70, groundY, first?.key ?? '__DEFAULT');
    this.sprite.setOrigin(0.5, 1).setDepth(18);
    // Charge warning glow: additive and above the (large) charge pose so it reads.
    this.glow = scene.add.graphics().setDepth(19).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);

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

    if (this.hoverHeight > 0) this.shadow = scene.add.graphics().setDepth(17);

    this.bar = new EnemyHealthBar(
      scene,
      rt.name,
      enemiesConfig.healthBar,
      rt.config.floatingName ?? !rt.config.boss,
    );
    this.bar.setVisible(true);
    this.render(0);
  }

  /** World y of the lowest opaque pixel of the current pose (`?ground` overlay). */
  get footY(): number {
    return this.feetY + this.hoverY + this.footSink;
  }

  get alive(): boolean {
    return this.hp > 0 && this.state !== 'dying' && this.state !== 'dead' && this.state !== 'entering' && !this.retiring;
  }

  /** Immune while the phase transition plays: no damage, no numbers, no drain. */
  get hittable(): boolean {
    return this.alive && !this.phaseActive;
  }

  /** Skills only see damageable targets, so an immune boss is skipped entirely. */
  get targetable(): boolean {
    return this.alive && !this.phaseActive;
  }

  /** True while fading out after `retire()` (room change, teardown). */
  get isRetiring(): boolean {
    return this.retiring;
  }

  /** Bosses get the screen-fixed bar; see EnemyManager. */
  get isBoss(): boolean {
    return this.rt.config.boss === true;
  }

  /** Hurtbox in world space: one fixed box anchored at the feet. */
  get box(): { x: number; y: number; w: number; h: number } {
    const hb = this.rt.hurtbox;
    const s = this.rt.scale;
    return {
      x: this.x + this.knockX + hb.x * s,
      y: this.feetY + this.hoverY + hb.y * s,
      w: hb.w * s,
      h: hb.h * s,
    };
  }

  hit(damage: number, dir: number): void {
    if (!this.hittable) return;
    this.hp = Math.max(0, this.hp - damage);
    this.flashT = 0.14;
    // Poise while charging: it still takes damage and flashes, but never slides.
    this.knockV = this.state === 'charge' ? 0 : Math.sign(dir || 1) * 46;
    this.bar.noteDamage(this.hp / this.maxHp);
    if (this.hp <= 0) this.die();
  }

  private die(): void {
    this.cancelPower();
    // One drop hook per death; the pickup manager decides the roll and ignores bosses.
    this.onDeath?.(this.id, this.x, this.isBoss);
    this.state = 'dying';
    this.deathT = 0;
    this.fadeT = 0;
    this.flashT = 0;
    this.bar.setVisible(false);
  }

  /** Fade out and remove when the player leaves the room. */
  retire(): void {
    if (this.retiring || this.done) return;
    this.cancelPower();
    this.retiring = true;
    this.retireT = 0;
    this.bar.setVisible(false);
  }

  update(dt: number, player: EnemyPlayerView, others: number[] = []): void {
    if (this.done) return;
    this.idleT += dt;
    this.stateT += dt;
    this.updateHover(dt);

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

    // Boss phase: inert, immune, plays powering_up once then the unfazed loop.
    if (this.phaseActive) {
      this.updatePhase(dt);
      this.render(this.phaseT);
      this.updateBar(dt);
      return;
    }
    if (
      this.phaseCfg &&
      !this.phaseDone &&
      this.hp > 0 &&
      this.hp / this.maxHp <= this.phaseCfg.hpThreshold
    ) {
      this.startPhase();
      this.render(0);
      this.updateBar(dt);
      return;
    }

    // Active behaviour: face the player and, unless configured to stand, chase and attack.
    // Facing is locked once a power starts, so the blast never turns mid-swing.
    const facingLocked = this.state === 'charge' || this.state === 'blast';
    if (!facingLocked) {
      if (player.x < this.x - 3) this.dir = -1;
      else if (player.x > this.x + 3) this.dir = 1;
    }

    this.powerCd = Math.max(0, this.powerCd - dt);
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

    if (this.state === 'charge') {
      this.tickCharge(dt);
    } else if (this.state === 'blast') {
      this.tickBlast(dt);
    } else if (this.behavior === 'stand' || !player.alive) {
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

    // A boss power pre-empts the melee chase when it is off cooldown and the
    // player is inside its range band (always, with ?bosspower).
    if (this.tryPower(player)) return;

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

  // --- boss phase -------------------------------------------------------

  /** One-time transition: immune, no chase, no attack, no power. */
  private startPhase(): void {
    this.cancelPower();
    this.phaseActive = true;
    this.phaseStage = 'powering_up';
    this.phaseT = 0;
    this.state = 'idle';
    this.flashT = 0;
    this.knockV = 0;
    this.knockX = 0;
    this.juice.shake(2.2, 180);
  }

  private updatePhase(dt: number): void {
    const cfg = this.phaseCfg;
    this.phaseT += dt;
    if (this.phaseStage === 'powering_up') {
      const act = this.rt.actions.powering_up;
      const clip = act ? act.frames.length / Math.max(1, act.fps) : 0;
      const minTime = cfg?.poweringUp?.minTime ?? 0;
      if (this.phaseT >= Math.max(minTime, clip)) {
        this.phaseStage = 'unfazed';
        this.phaseT = 0;
      }
      return;
    }
    const hold = cfg?.unfazed?.hold ?? 0;
    if (this.phaseT >= hold) {
      this.phaseActive = false;
      this.phaseDone = true;
      this.phaseT = 0;
      this.state = 'idle';
      this.stateT = 0;
    }
  }

  // --- boss power -------------------------------------------------------

  private powerClip(kind: EnemyPowerKind): EnemyPowerClipRuntime | null {
    return this.activePower?.kinds[kind] ?? null;
  }

  /** Pick a power when it is ready, the player is alive and inside the range band. */
  private tryPower(player: EnemyPlayerView): boolean {
    if (!this.powers.length || !player.alive) return false;
    if (this.powerCd > 0) return false;
    const power = this.powers[this.powerIdx % this.powers.length];
    if (!power) return false;
    const r = resolvePower(power.config);
    const dist = Math.abs(player.x - this.x);
    if (!bossPowerTest && (dist < r.minRange || dist > r.maxRange)) return false;
    this.startPower(power, r);
    return true;
  }

  private startPower(power: EnemyPowerRuntime, r: ResolvedPower): void {
    this.powerIdx = (this.powerIdx + 1) % Math.max(1, this.powers.length);
    this.activePower = power;
    this.resolved = r;
    this.state = 'charge';
    this.stateT = 0;
    this.chargeT = 0;
    this.blastT = 0;
    this.blastFired = false;
    this.powerShot = null;
    this.powerCd = bossPowerTest ? BOSS_POWER_INTERVAL : r.cooldown;
  }

  /** Stand still for chargeTime; the last 0.3 s pulses as a warning. */
  private tickCharge(dt: number): void {
    this.chargeT += dt;
    const dur = this.resolved?.chargeTime ?? 0;
    this.drawChargeGlow(dur - this.chargeT);
    if (this.chargeT >= dur) this.startBlast();
  }

  private drawChargeGlow(left: number): void {
    const g = this.glow;
    if (left > CHARGE_WARN || left <= 0) {
      if (g.visible) g.clear().setVisible(false);
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.chargeT * 34);
    const hb = this.rt.hurtbox;
    const s = this.rt.scale;
    // Slightly larger than the body so the ring is never hidden by the pose.
    const w = Math.max(10, hb.w * s * 2.4);
    const h = Math.max(10, hb.h * s * 1.3);
    const cx = Math.round(this.x + this.knockX);
    const cy = Math.round(this.feetY - (hb.h * s) / 2);
    g.clear().setVisible(true);
    g.fillStyle(0xffb457, 0.06 + 0.14 * pulse).fillEllipse(cx, cy, w, h);
    g.lineStyle(2, 0xffd08a, 0.3 + 0.5 * pulse).strokeEllipse(cx, cy, w, h);
  }

  private startBlast(): void {
    this.state = 'blast';
    this.stateT = 0;
    this.blastT = 0;
    this.blastFired = false;
    this.glow.clear().setVisible(false);
  }

  /** One projectile per blast, spawned just beyond the hurtbox at 45% body height. */
  private fireBlast(): void {
    const power = this.activePower;
    const r = this.resolved;
    const clip = this.powerClip('projectile');
    if (!power || !r || !clip || !clip.frames.length || !this.onBlast) return;
    const pScale = this.rt.scale * (power.config.kinds?.projectile?.scale ?? 1);
    const iScale = this.rt.scale * (power.config.kinds?.impact?.scale ?? 1);
    const f = clip.frames[0];
    const bodyH = this.rt.hurtbox.h * this.rt.scale;
    const halfW = (f.texW * pScale) / 2;
    const edge = (this.rt.hurtbox.w * this.rt.scale) / 2;
    const xOff = r.spawnOffset.x ?? Math.ceil(edge + halfW + 4);
    const x = this.x + this.dir * xOff;
    const y = this.feetY + (r.spawnOffset.y ?? -bodyH * SPAWN_HEIGHT_RATIO);
    this.powerShot = this.onBlast({
      x,
      y,
      dir: this.dir < 0 ? -1 : 1,
      speed: r.projectileSpeed,
      damage: r.damage,
      hitboxScale: r.hitboxScale,
      projectileScale: pScale,
      impactScale: iScale,
      projectile: clip,
      impact: this.powerClip('impact'),
    });
    this.juice.shake(1.6, 90);
  }

  private tickBlast(dt: number): void {
    this.blastT += dt;
    const r = this.resolved;
    // Fire on the last blast frame: that is the frame whose art already shows the
    // projectile leaving, so the live shot continues it instead of duplicating it.
    if (!this.blastFired) {
      const n = this.powerClip('blast')?.frames.length ?? 1;
      const fireAt = n > 1 ? ((r?.blastTime ?? 0) * (n - 1)) / n : 0;
      if (this.blastT >= fireAt) {
        this.blastFired = true;
        this.fireBlast();
      }
    }
    const total = (r?.blastTime ?? 0) + (r?.recovery ?? 0);
    if (this.blastT >= total) this.endPower();
  }

  private endPower(): void {
    this.activePower = null;
    this.resolved = null;
    this.powerShot = null;
    this.glow.clear().setVisible(false);
    this.state = 'idle';
    this.stateT = 0;
  }

  /** Dying or leaving the room drops this enemy's projectile without an impact. */
  private cancelPower(): void {
    if (this.powerShot) this.powerShot.release(false);
    this.powerShot = null;
    this.activePower = null;
    this.resolved = null;
    this.glow?.clear().setVisible(false);
  }

  /**
   * Levitation: hold the body `height` above the ground with a slow bob. Dying,
   * retirement and enemies with no hover config settle back onto the ground, so a
   * dead mob's dissolve happens where its shadow is.
   */
  private updateHover(dt: number): void {
    const settling = this.state === 'dying' || this.state === 'dead' || this.retiring;
    if (this.hoverHeight <= 0) {
      this.hoverY = 0;
    } else if (settling) {
      this.hoverY += (0 - this.hoverY) * Math.min(1, dt * 10);
      if (Math.abs(this.hoverY) < 0.5) this.hoverY = 0;
    } else {
      const bob = Math.sin((this.idleT / this.hoverPeriod) * Math.PI * 2) * this.hoverBob;
      this.hoverY = -(this.hoverHeight + bob);
    }
    this.drawShadow();
  }

  /** Small dark ellipse on the ground under a hovering enemy; fades with the sprite. */
  private drawShadow(): void {
    const g = this.shadow;
    if (!g) return;
    const s = this.rt.scale;
    const w = Math.max(8, this.rt.hurtbox.w * s * 1.05);
    const h = Math.max(3, w * 0.16);
    const lift = Math.max(0, -this.hoverY);
    const alpha = 0.3 * this.sprite.alpha * Math.max(0.25, 1 - lift / 40);
    g.clear();
    g.fillStyle(0x05080c, alpha).fillEllipse(Math.round(this.x + this.knockX), Math.round(this.groundY + 2), Math.round(w), Math.round(h));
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
    // First power waits initialDelay after landing (none in ?bosspower).
    const first = this.powers[0];
    this.powerCd = bossPowerTest ? 0 : resolvePower(first?.config ?? { id: '' }).initialDelay;
    this.juice.dust(this.x, this.feetY, -this.dir, 6, 60);
    if (this.entrance === 'riseUp') this.juice.ring(this.x, this.feetY - 12, 8, 0xb06bff);
  }

  private actionFor(): EnemyActionRuntime | null {
    const rt = this.rt.actions;
    if (this.phaseActive) {
      return (this.phaseStage === 'unfazed' ? rt.unfazed : rt.powering_up) ?? rt.idle ?? null;
    }
    if (this.state === 'entering') return rt.jump ?? rt.idle ?? null;
    if (this.state === 'dying') return rt.die ?? rt.idle ?? null;
    if (this.state === 'run') return rt.run ?? rt.idle ?? null;
    if (this.state === 'attack') return rt.attack ?? rt.idle ?? null;
    if (this.state === 'charge') return this.powerClip('charge') ?? rt.idle ?? null;
    if (this.state === 'blast') return this.powerClip('blast') ?? rt.idle ?? null;
    return rt.idle ?? Object.values(rt)[0] ?? null;
  }

  private render(t: number): void {
    const act = this.actionFor();
    if (!act || !act.frames.length) return;
    const n = act.frames.length;
    let idx = 0;
    if (this.state === 'dying') idx = Math.min(n - 1, Math.floor(this.deathT * act.fps));
    else if (this.phaseActive) {
      // Powering Up plays once up to its last frame; Unfazed loops.
      idx =
        this.phaseStage === 'unfazed'
          ? Math.floor(this.phaseT * act.fps) % n
          : Math.min(n - 1, Math.floor(this.phaseT * act.fps));
    } else if (this.state === 'entering' && this.entrance === 'leapIn') {
      const p = Phaser.Math.Clamp(t / LEAP_TIME, 0, 0.999);
      idx = Math.floor(p * n);
    } else if (this.state === 'attack') {
      const p = Phaser.Math.Clamp(this.attackT / this.attackDuration(), 0, 0.999);
      idx = Math.floor(p * n);
    } else if (this.state === 'charge') {
      // The charge frames are spread evenly over chargeTime.
      const p = Phaser.Math.Clamp(this.chargeT / Math.max(0.01, this.resolved?.chargeTime ?? 1), 0, 0.999);
      idx = Math.floor(p * n);
    } else if (this.state === 'blast') {
      // Blast frames play fast, then the last frame holds through recovery.
      const p = Phaser.Math.Clamp(this.blastT / Math.max(0.01, this.resolved?.blastTime ?? 0.15), 0, 0.999);
      idx = Math.floor(p * n);
    } else if (this.state === 'run') idx = Math.floor(this.stateT * act.fps) % n;
    else idx = Math.floor(this.idleT * act.fps) % n;
    const f = act.frames[Math.max(0, Math.min(n - 1, idx))];

    const base = this.rt.scale;
    this.sprite.setTexture(f.key, f.frame);
    this.sprite.setPosition(
      Math.round(this.x + this.knockX),
      Math.round(this.feetY + this.hoverY + f.groundGap * base + this.footSink),
    );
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
    this.cancelPower();
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.destroy();
    this.glow.destroy();
    this.shadow?.destroy();
    this.shadow = null;
    this.bar.destroy();
    if (this.maskG) {
      this.maskG.destroy();
      this.maskG = null;
    }
    this.done = true;
  }
}
