import Phaser from 'phaser';
import weaponsJson from '../../config/weapons.json';
import { tuning, type WeaponId } from '../config/tuning';
import { input } from '../systems/input';
import { findAction, findGeneric, type ActionRuntime, type BodyMetrics, type FrameInfo } from '../systems/assets';
import type { Juice } from '../fx/juice';
import { DrinkState } from '../items/drink';

interface WeaponDef {
  label: string;
  reach: number;
  duration: number;
  hitTime: number;
  hitstop: number;
  shake: number;
  damage: number;
  arrow: boolean;
  arrowSpeed?: number;
}

const WEAPONS = (weaponsJson as unknown as { weapons: Record<WeaponId, WeaponDef> }).weapons;

/** Pixels the boots sink into the grass so the character reads as touching, not hovering. */
const FOOT_SINK = 6;

export type PlayerState = 'idle' | 'run' | 'jump' | 'fall' | 'dash' | 'attack' | 'drink';

export interface HitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CastHook {
  readonly isCasting: boolean;
  readonly moveScale: number;
  readonly cancelableByDash: boolean;
  readonly lockedFacing: number | null;
  onDashCancel(): void;
  getPose(): { action: ActionRuntime; frame: FrameInfo } | null;
}

export class Player {
  scene: Phaser.Scene;
  actions: ActionRuntime[];
  metrics: BodyMetrics;
  juice: Juice;

  sprite: Phaser.GameObjects.Image;
  x = 240;
  y = 432;
  vx = 0;
  vy = 0;
  facing = 1;
  state: PlayerState = 'idle';
  onGround = true;
  hp = tuning.playerMaxHp;

  onHit: ((rect: HitRect, damage: number) => void) | null = null;
  onHurt: ((damage: number) => void) | null = null;
  onDodge: (() => void) | null = null;
  onArrow: ((x: number, y: number, dir: number, speed: number) => void) | null = null;
  castHook: CastHook | null = null;
  /** Potion effect fires here, once, on the drink clip's last frame. */
  onDrinkApplied: ((itemId: string) => void) | null = null;
  /** Reduced ground speed while drinking (set from config/pickups.json). */
  drinkMoveScale = 0.45;

  private runAction: ActionRuntime;
  private jumpAction: ActionRuntime;
  private dashAction: ActionRuntime;
  private idleAction: ActionRuntime | null;
  private neutral: FrameInfo;

  private runTime = 0;
  private idleTime = 0;
  private landTimer = 0;
  private dustTimer = 0;
  private turnCd = 0;
  private trailTimer = 0;
  private coyote = 0;
  private jumpBuffer = 0;
  private cutDone = false;
  private usedDouble = false;
  private airDashUsed = false;
  private jumpHeldPrev = false;
  private invuln = 0;

  private dashT = 0;
  private dashCd = 0;
  private dashDir = 1;

  private attackT = 0;
  private attackDur = 0.4;
  private attackAction: ActionRuntime | null = null;
  private attackWeapon: WeaponId = 'sword';
  private attackHitDone = false;
  private attackQueued = false;

  private drink = new DrinkState();

  private squashX = 1;
  private squashY = 1;
  private squashT = 0;
  private lean = 0;

  constructor(scene: Phaser.Scene, actions: ActionRuntime[], metrics: BodyMetrics, juice: Juice) {
    this.scene = scene;
    this.actions = actions;
    this.metrics = metrics;
    this.juice = juice;
    this.runAction = findGeneric(actions, 'run') ?? findGeneric(actions, 'idle') ?? actions[0];
    this.jumpAction = findGeneric(actions, 'jump') ?? this.runAction;
    this.dashAction = findGeneric(actions, 'dash') ?? this.runAction;
    this.idleAction = findGeneric(actions, 'idle') ?? null;
    this.neutral = metrics.neutral ?? this.runAction.frames[0];
    const first = this.runAction.frames[0];
    this.sprite = scene.add.image(Math.round(this.x), Math.round(this.y), first.key, first.frame);
    this.sprite.setOrigin(0.5, 1);
    this.sprite.setDepth(20);
    this.renderFrame(this.neutral, this.runAction, 0);
  }

  reset(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.state = 'idle';
    this.hp = tuning.playerMaxHp;
    this.invuln = 0;
    this.dashT = 0;
    this.attackT = 0;
    this.usedDouble = false;
    this.airDashUsed = false;
    this.drink.cancel();
    this.castHook?.onDashCancel();
  }

  get isDrinking(): boolean {
    return this.drink.active;
  }

  /** World y of the lowest opaque pixel of the current pose (`?ground` overlay). */
  get footY(): number {
    return this.y + FOOT_SINK;
  }

  get drinkItem(): string {
    return this.drink.itemId;
  }

  /**
   * Start a potion drink. Ignored while already drinking or dead; it cancels an
   * attack or dash in progress, locks attacks/dash for the clip and still allows
   * movement at `drinkMoveScale`.
   */
  startDrink(itemId: string, action: ActionRuntime): boolean {
    if (this.hp <= 0 || this.drink.active) return false;
    // A skill cast owns the pose; never fight it for the sprite.
    if (this.castHook?.isCasting) return false;
    if (!this.drink.start(itemId, action)) return false;
    this.attackT = 0;
    this.state = 'drink';
    return true;
  }

  get weapon(): WeaponDef {
    return WEAPONS[tuning.weapon];
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  /**
   * Enemy melee: costs HP unless the i-frames are still running, then knocks back.
   * Returns false when nothing landed; a hit during the dash counts as a dodge.
   */
  takeHit(damage: number, fromX: number): boolean {
    if (this.hp <= 0) return false;
    if (this.state === 'dash') {
      this.onDodge?.();
      return false;
    }
    if (this.invuln > 0) return false;
    this.hp = Math.max(0, this.hp - damage);
    // A lethal hit cancels the drink with no effect (the last frame never lands).
    if (this.hp <= 0) this.drink.cancel();
    this.invuln = tuning.playerInvuln;
    const dir = Math.sign(this.x - fromX) || 1;
    this.vx = dir * 240;
    this.vy = Math.min(this.vy, -150);
    this.onGround = false;
    if (tuning.screenShake) this.juice.shake(3.2 * tuning.shakeAmount, 150);
    this.juice.hitstop(40);
    this.juice.ring(this.x, this.y - this.metrics.bodyH * 0.5, 9, 0xff9a7a);
    this.onHurt?.(damage);
    return true;
  }

  get dashCooldown(): number {
    return this.dashCd;
  }

  get bodyRect(): HitRect {
    return { x: this.x - this.metrics.bodyW / 2, y: this.y - this.metrics.bodyH, w: this.metrics.bodyW, h: this.metrics.bodyH };
  }

  attackRect(): HitRect {
    const w = WEAPONS[this.attackWeapon].reach;
    const h = this.metrics.bodyH * 0.9;
    const cx = this.x + this.facing * (this.metrics.bodyW * 0.35 + w / 2);
    return { x: cx - w / 2, y: this.y - this.metrics.bodyH * 0.62 - h / 2, w, h };
  }

  private approach(v: number, target: number, delta: number): number {
    if (v < target) return Math.min(target, v + delta);
    return Math.max(target, v - delta);
  }

  private applySquash(sx: number, sy: number): void {
    if (!tuning.squash) return;
    this.squashX = sx;
    this.squashY = sy;
    this.squashT = 0.14;
  }

  private jumpPhysics(): { g: number; v: number } {
    const charH = this.metrics.charHeight;
    const apex = charH * tuning.jumpApex;
    const tUp = Math.max(0.12, tuning.airTime * 0.45);
    const g = (2 * apex) / (tUp * tUp);
    return { g, v: g * tUp };
  }

  private doJump(fromDash = false): void {
    const { v } = this.jumpPhysics();
    this.vy = -v * (fromDash ? 0.95 : 1);
    this.onGround = false;
    this.coyote = 0;
    this.cutDone = false;
    this.usedDouble = false;
    this.jumpBuffer = 0;
    this.state = 'jump';
    this.landTimer = 0;
    this.applySquash(0.92, 1.08);
    if (tuning.dust) this.juice.dust(this.x, this.y, this.facing, 5, 40);
  }

  private doDoubleJump(): void {
    const { v } = this.jumpPhysics();
    this.vy = -v * tuning.doubleJumpFactor;
    this.usedDouble = true;
    this.jumpBuffer = 0;
    this.cutDone = false;
    this.state = 'jump';
    this.applySquash(0.9, 1.12);
    if (tuning.dust) this.juice.ring(this.x, this.y - this.metrics.bodyH * 0.4, 8, 0xbfeaff);
    if (tuning.screenShake) this.juice.shake(1.2, 70);
  }

  private startDash(): void {
    const dir = input.axis() !== 0 ? input.axis() : this.facing;
    this.facing = dir;
    this.dashDir = dir;
    this.dashT = Math.max(0.08, tuning.dashTime);
    this.dashCd = tuning.dashCooldown;
    if (!this.onGround) this.airDashUsed = true;
    this.state = 'dash';
    this.vy = 0;
    this.trailTimer = 0;
    this.applySquash(0.86, 1.14);
    if (tuning.dust) this.juice.dust(this.x, this.y, -dir, 7, 80);
  }

  private startAttack(): void {
    const def = this.weapon;
    this.attackWeapon = tuning.weapon;
    this.attackAction = findAction(this.actions, tuning.weapon, 'attack') ?? findGeneric(this.actions, 'attack') ?? this.runAction;
    this.attackDur = Math.max(0.28, def.duration);
    this.attackT = 0;
    this.attackHitDone = false;
    this.attackQueued = false;
    this.state = 'attack';
  }

  private fireHit(): void {
    const def = WEAPONS[this.attackWeapon];
    const rect = this.attackRect();
    if (def.arrow) {
      this.onArrow?.(this.x + this.facing * 34, this.y - this.metrics.bodyH * 0.62, this.facing, def.arrowSpeed ?? 760);
    } else {
      this.onHit?.(rect, def.damage);
    }
    if (tuning.hitstopOn) this.juice.hitstop(tuning.hitstopMs);
    if (tuning.screenShake) this.juice.shake(def.shake * tuning.shakeAmount, 90);
  }

  update(dt: number, groundY: number, time: number): void {
    if (dt <= 0) return;
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.landTimer = Math.max(0, this.landTimer - dt);
    if (this.squashT > 0) {
      this.squashT -= dt;
      if (this.squashT <= 0) {
        this.squashX = 1;
        this.squashY = 1;
      }
    }

    const { g, v: jumpV } = this.jumpPhysics();
    const ix = input.axis();
    if (input.consume('jump') && !this.drink.active) this.jumpBuffer = tuning.jumpBuffer;
    const jumpHeld = input.isDown('jump');

    const casting = Boolean(tuning.skillsEnabled && this.castHook?.isCasting);
    if (casting && this.castHook?.lockedFacing != null) {
      this.facing = this.castHook.lockedFacing;
    }

    if (input.consume('dash') && this.dashCd <= 0 && this.state !== 'dash' && !this.drink.active) {
      const canAir = this.onGround || (tuning.airDash && !this.airDashUsed);
      if (canAir && (!casting || this.castHook?.cancelableByDash)) {
        if (casting) this.castHook?.onDashCancel();
        this.startDash();
      }
    }

    if (this.state !== 'attack' && this.state !== 'dash' && !casting && !this.drink.active && input.consume('attack')) {
      this.startAttack();
    }

    // Drinking: frames come from the real action, the effect lands on the last
    // one, and a lethal hit in the meantime cancels it with no effect.
    if (this.drink.active) {
      const step = this.drink.update(dt);
      if (step.apply && this.hp > 0) this.onDrinkApplied?.(this.drink.itemId);
      if (step.done || this.hp <= 0) {
        this.drink.cancel();
        if (this.hp > 0) this.state = this.onGround ? 'idle' : 'fall';
      }
    }

    if (this.state === 'dash') {
      this.dashT -= dt;
      this.vx = this.dashDir * (tuning.dashDistance / Math.max(0.08, tuning.dashTime));
      this.vy = 0;
      this.trailTimer -= dt;
      if (this.trailTimer <= 0) {
        this.trailTimer = 0.028;
        if (tuning.afterimage) this.juice.trail(this.sprite);
        if (tuning.speedLines) this.juice.speedLines(this.x, this.y, this.dashDir);
      }
      if (this.jumpBuffer > 0) {
        this.dashT = 0;
        this.doJump(true);
      } else if (this.dashT <= 0) {
        this.vx = this.dashDir * tuning.runSpeed * 0.62;
        this.state = this.onGround ? 'run' : 'fall';
      }
    } else if (this.state === 'attack') {
      this.attackT += dt;
      if (!this.attackHitDone && this.attackT >= this.attackDur * WEAPONS[this.attackWeapon].hitTime) {
        this.attackHitDone = true;
        this.fireHit();
      }
      if (input.consume('attack')) this.attackQueued = true;
      if (this.jumpBuffer > 0 && this.attackT > this.attackDur * 0.55) {
        this.attackT = 0;
        this.doJump();
      } else if (this.attackT >= this.attackDur) {
        if (this.attackQueued) this.startAttack();
        else {
          this.state = this.onGround ? 'idle' : 'fall';
          this.attackT = 0;
        }
      }
    }

    if (this.state !== 'dash') {
      const stillCasting = Boolean(tuning.skillsEnabled && this.castHook?.isCasting);
      const moveScale =
        this.state === 'attack'
          ? tuning.attackMove
          : stillCasting
            ? (this.castHook?.moveScale ?? 1)
            : this.drink.active
              ? this.drinkMoveScale
              : 1;
      const target = ix * tuning.runSpeed * moveScale;
      const accel = (this.onGround ? tuning.accel : tuning.airAccel) * (this.state === 'attack' ? 0.7 : 1);
      if (ix !== 0) {
        const turning = this.vx !== 0 && Math.sign(target) !== Math.sign(this.vx);
        this.vx = this.approach(this.vx, target, accel * (turning ? 1.9 : 1) * dt);
        if (!stillCasting) this.facing = ix;
      } else {
        const decel = this.onGround ? tuning.stopSlide : tuning.airAccel * 0.55;
        this.vx = this.approach(this.vx, 0, decel * dt);
      }

      if (this.state !== 'attack' && !this.drink.active) {
        if (this.jumpBuffer > 0) {
          if (this.onGround || this.coyote > 0) {
            this.doJump();
          } else if (tuning.doubleJump && !this.usedDouble) {
            this.doDoubleJump();
          }
        }
      }

      if (!this.onGround) {
        if (this.state !== 'attack' && this.jumpHeldPrev && !jumpHeld && this.vy < 0 && !this.cutDone) {
          this.vy *= tuning.jumpCut;
          this.cutDone = true;
        }
        let gg = g;
        if (this.vy > 0) gg *= tuning.fallGravity;
        else if (Math.abs(this.vy) < jumpV * 0.3) gg *= tuning.apexHang;
        this.vy += gg * dt;
      }
    }

    this.jumpHeldPrev = jumpHeld;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const wasAir = !this.onGround;
    if (this.y >= groundY) {
      const impact = this.vy;
      this.y = groundY;
      this.vy = 0;
      if (!this.onGround) {
        this.onGround = true;
        this.usedDouble = false;
        this.airDashUsed = false;
        this.landTimer = 0.1;
        this.coyote = tuning.coyote;
        if (impact > 260) {
          const power = Phaser.Math.Clamp(impact / 900, 0.25, 1);
          this.applySquash(1 + 0.12 * power, 1 - 0.12 * power);
          if (tuning.dust) this.juice.land(this.x, this.y, power);
          if (tuning.screenShake && impact > 760) this.juice.shake(2.2 * power * tuning.shakeAmount, 110);
        }
      }
    } else {
      this.onGround = false;
    }

    if (this.onGround) {
      this.coyote = tuning.coyote;
    } else if (wasAir) {
      this.coyote = Math.max(0, this.coyote - dt);
    }

    if (this.state !== 'attack' && this.state !== 'dash' && !this.drink.active) {
      if (!this.onGround) this.state = this.vy < 0 ? 'jump' : 'fall';
      else if (Math.abs(this.vx) > 18) this.state = 'run';
      else this.state = 'idle';
    }

    // run / turn dust
    if (tuning.dust && this.onGround && this.state === 'run' && Math.abs(this.vx) > 140) {
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.12;
        this.juice.dust(this.x - this.facing * this.metrics.bodyW * 0.4, this.y, -this.facing, 1, 22);
      }
    }
    this.turnCd = Math.max(0, this.turnCd - dt);
    if (tuning.dust && this.onGround && this.state === 'run') {
      if (this.turnCd <= 0 && Math.sign(this.vx) !== Math.sign(this.facing) && Math.abs(this.vx) > 120) {
        this.turnCd = 0.25;
        this.juice.dust(this.x, this.y, this.facing, 3, 46);
      }
    }

    const leanTarget = tuning.lean && this.onGround && this.state === 'run' ? Phaser.Math.Clamp(this.vx / tuning.runSpeed, -1, 1) * 0.055 : 0;
    this.lean += (leanTarget - this.lean) * Math.min(1, dt * 12);

    this.animate(dt, time);
  }

  private frameAt(action: ActionRuntime, index: number): FrameInfo {
    const n = action.frames.length;
    return action.frames[Math.max(0, Math.min(n - 1, index))];
  }

  private animate(dt: number, time: number): void {
    if (tuning.skillsEnabled && this.castHook?.isCasting) {
      const pose = this.castHook.getPose();
      if (pose) {
        this.renderFrame(pose.frame, pose.action, 0);
        return;
      }
    }
    let action: ActionRuntime = this.runAction;
    let frame: FrameInfo = this.neutral;
    let extraY = 0;

    if (this.state === 'drink' && this.drink.action) {
      action = this.drink.action;
      frame = this.drink.frame() ?? this.neutral;
    } else if (this.state === 'attack' && this.attackAction) {
      action = this.attackAction;
      const n = action.frames.length;
      const p = Phaser.Math.Clamp(this.attackT / this.attackDur, 0, 0.999);
      frame = this.frameAt(action, Math.floor(p * n));
    } else if (this.state === 'dash') {
      action = this.dashAction;
      const n = action.frames.length;
      const p = Phaser.Math.Clamp(1 - this.dashT / Math.max(0.08, tuning.dashTime), 0, 0.999);
      frame = this.frameAt(action, Math.floor(p * n));
    } else if (this.state === 'jump' || this.state === 'fall') {
      action = this.jumpAction;
      const n = action.frames.length;
      if (this.landTimer > 0 && this.onGround) {
        frame = this.frameAt(action, n - 1);
      } else if (this.vy < -40) {
        const p = Phaser.Math.Clamp(-this.vy / 900, 0, 1);
        frame = this.frameAt(action, Math.floor(p * (n * 0.35)));
      } else if (this.vy > 40) {
        const p = Phaser.Math.Clamp(this.vy / 900, 0, 1);
        frame = this.frameAt(action, Math.floor(n * 0.55 + p * (n * 0.4)));
      } else {
        frame = this.frameAt(action, Math.floor(n * 0.45));
      }
    } else if (this.landTimer > 0 && this.onGround) {
      action = this.jumpAction;
      frame = this.frameAt(action, action.frames.length - 1);
    } else if (this.state === 'run') {
      action = this.runAction;
      this.runTime += dt * Phaser.Math.Clamp(Math.abs(this.vx) / Math.max(1, tuning.runSpeed), 0.45, 1.5);
      frame = this.frameAt(action, Math.floor(this.runTime * action.fps) % action.frames.length);
    } else {
      if (this.idleAction && this.idleAction.frames.length > 1) {
        action = this.idleAction;
        this.idleTime += dt;
        frame = this.frameAt(action, Math.floor(this.idleTime * action.fps) % action.frames.length);
      } else {
        action = this.runAction;
        this.idleTime += dt;
        extraY = Math.round(Math.sin((this.idleTime * Math.PI * 2) / 1.6) * 0.5 + 0.5);
      }
    }

    this.renderFrame(frame, action, extraY);
  }

  private renderFrame(frame: FrameInfo, action: ActionRuntime, extraY = 0): void {
    const base = tuning.charScale * (action.scale || 1);
    const scaleX = base * this.squashX;
    const scaleY = base * this.squashY;
    const bottom = action.refBottom < 0 ? frame.groundGap : action.refBottom;
    const anchorShift = frame.anchorX != null ? (frame.texW / 2 - frame.anchorX) * base * this.facing : 0;
    const px = Math.round(this.x + action.offsetX * this.facing + anchorShift);
    const py = Math.round(this.y + bottom * base + action.offsetY + extraY + FOOT_SINK);
    this.sprite.setTexture(frame.key, frame.frame);
    this.sprite.setPosition(px, py);
    this.sprite.setScale(scaleX, scaleY);
    const flip = action.facing === 'left' ? this.facing > 0 : this.facing < 0;
    this.sprite.setFlipX(flip);
    this.sprite.setRotation(this.lean);
    if (this.invuln > 0 && Math.floor(this.invuln * 18) % 2 === 0) this.sprite.setTint(0xff8a7a);
    else this.sprite.clearTint();
  }
}
