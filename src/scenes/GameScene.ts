import Phaser from 'phaser';
import { tuning, type WeaponId } from '../config/tuning';
import { input } from '../systems/input';
import { bus } from '../systems/bus';
import { bodyMetrics, projectileKey, type ActionRuntime, type Manifest } from '../systems/assets';
import { RoomManager } from '../systems/rooms';
import { Player } from '../entities/player';
import { Juice } from '../fx/juice';
import { SkillDummyManager } from '../skills/dummies';
import { SkillSystem } from '../skills/system';
import type { SkillId, SkillRuntimeAssets, SkillTarget } from '../skills/types';

interface Arrow {
  r: Phaser.GameObjects.Image;
  vx: number;
}

const VIEW_W = 960;
const VIEW_H = 540;

export class GameScene extends Phaser.Scene {
  private ready = false;
  private player!: Player;
  private rooms!: RoomManager;
  private fx!: Juice;
  private hudG!: Phaser.GameObjects.Graphics;
  private fade!: Phaser.GameObjects.Rectangle;
  private arrows: Arrow[] = [];
  private transitioning = false;
  private actions: ActionRuntime[] = [];
  private manifest!: Manifest;
  private skillSystem: SkillSystem | null = null;
  private skillDummies: SkillDummyManager | null = null;
  private unsub: (() => void)[] = [];

  constructor() {
    super('Game');
  }

  create(): void {
    this.manifest = this.registry.get('manifest') as Manifest;
    this.actions = (this.registry.get('actions') as ActionRuntime[]) ?? [];
    this.cameras.main.setBackgroundColor('#05070a');
    this.fx = new Juice(this);
    this.rooms = new RoomManager(this, this.manifest);
    this.hudG = this.add.graphics().setDepth(800);
    this.fade = this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x05070a).setDepth(900).setVisible(false).setScrollFactor(0);
    this.unsub.push(bus.on('inspector:open', () => this.openInspector()));
    this.events.once('shutdown', () => this.cleanup());
    void this.bootGame();
  }

  private async bootGame(): Promise<void> {
    await this.rooms.start(0);
    const metrics = bodyMetrics(this.actions, tuning.charScale);
    this.player = new Player(this, this.actions, metrics, this.fx);
    this.player.onHit = (rect, dmg) => this.hitDummies(rect, dmg);
    this.player.onArrow = (x, y, dir, speed) => this.spawnArrow(x, y, dir, speed);
    this.player.reset(240, this.rooms.groundY);
    const skillAssets = this.registry.get('skillAssets') as Map<SkillId, SkillRuntimeAssets> | undefined;
    if (skillAssets) {
      this.skillDummies = new SkillDummyManager(this, this.rooms.groundY);
      this.skillSystem = new SkillSystem(this, skillAssets, this.fx);
      const sys = this.skillSystem;
      this.player.castHook = {
        get isCasting() { return sys.isCasting; },
        get moveScale() { return sys.activeCastMoveScale; },
        get cancelableByDash() { return sys.activeCastCancelableByDash; },
        get lockedFacing() { return sys.lockedFacing; },
        onDashCancel: () => sys.cancelCast(),
        getPose: () => sys.getCastPose(),
      };
    }
    this.ready = true;
    bus.emit('game:show');
    bus.emit('room', { index: this.rooms.index + 1, total: this.rooms.count });
  }

  private hitDummies(rect: { x: number; y: number; w: number; h: number }, dmg: number): void {
    if (!this.skillDummies) return;
    // Melee damage is a small multiplier (1-2), dummy HP is 100-150: scale it so a
    // swing reads on the health bar instead of shaving 1%.
    const hits = this.skillDummies.hitRect(rect, dmg * 8);
    if (!hits) return;
    this.fx.hitstop(30);
    this.fx.shake(1.8, 80);
    this.fx.dust(rect.x + rect.w / 2, rect.y + rect.h / 2, -this.player.facing, 4, 70);
  }

  private spawnArrow(x: number, y: number, dir: number, speed: number): void {
    const img = this.add.image(Math.round(x), Math.round(y), projectileKey('bow_projectile')).setDepth(19);
    img.setFlipX(dir < 0);
    this.arrows.push({ r: img, vx: dir * speed });
  }

  private updateArrows(dt: number): void {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.r.x = Math.round(a.r.x + a.vx * dt);
      if (a.r.x < -40 || a.r.x > VIEW_W + 40) {
        a.r.destroy();
        this.arrows.splice(i, 1);
        continue;
      }
      if (this.skillDummies?.hitRect({ x: a.r.x - 11, y: a.r.y - 3, w: 22, h: 6 }, 16)) {
        this.fx.ring(a.r.x, a.r.y, 6, 0xbfeaff);
        a.r.destroy();
        this.arrows.splice(i, 1);
      }
    }
  }

  private setWeapon(id: WeaponId): void {
    if (id) tuning.weapon = id;
  }

  private switchRoom(dir: number): void {
    if (this.transitioning) return;
    const next = this.rooms.index + dir;
    if (next < 0 || next >= this.rooms.count) return;
    this.transitioning = true;
    this.fade.setVisible(true).setAlpha(0);
    this.tweens.add({
      targets: this.fade,
      alpha: 1,
      duration: 120,
      ease: 'Sine.In',
      onComplete: () => {
        void this.rooms.enter(next).then(() => {
          this.player.x = dir > 0 ? 44 : 916;
          this.player.y = this.rooms.groundY;
          this.player.vy = 0;
          this.skillDummies?.setGroundY(this.rooms.groundY);
          this.skillSystem?.clearProjectiles();
          bus.emit('room', { index: next + 1, total: this.rooms.count });
          this.tweens.add({
            targets: this.fade,
            alpha: 0,
            duration: 180,
            ease: 'Sine.Out',
            onComplete: () => {
              this.fade.setVisible(false);
              this.transitioning = false;
            },
          });
        });
      },
    });
  }

  private openInspector(): void {
    this.scene.pause();
    this.scene.launch('Inspector', { from: 'game' });
  }

  private cleanup(): void {
    for (const u of this.unsub) u();
    this.unsub = [];
    this.fx?.clear();
    for (const a of this.arrows) a.r.destroy();
    this.arrows = [];
    this.skillSystem?.destroy();
    this.skillSystem = null;
    this.skillDummies?.destroy();
    this.skillDummies = null;
  }

  private drawDebug(): void {
    const g = this.hudG;
    g.clear();
    if (tuning.showGround) {
      g.lineStyle(1, 0x35e0ff, 0.9);
      g.lineBetween(0, Math.round(this.rooms.groundY), VIEW_W, Math.round(this.rooms.groundY));
      g.lineStyle(1, 0x35e0ff, 0.35);
      g.lineBetween(0, Math.round(this.rooms.groundY) - 1, VIEW_W, Math.round(this.rooms.groundY) - 1);
    }
    if (tuning.showHitboxes) {
      const b = this.player.bodyRect;
      g.lineStyle(1, 0x66ff99, 0.95);
      g.strokeRect(Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h));
      if (this.player.state === 'attack') {
        const a = this.player.attackRect();
        g.lineStyle(1, 0xff6a6a, 0.95);
        g.strokeRect(Math.round(a.x), Math.round(a.y), Math.round(a.w), Math.round(a.h));
      }
    }
    this.skillDummies?.drawDebug(g);
    this.skillSystem?.drawDebug(g);
  }

  update(time: number, delta: number): void {
    if (!this.ready) return;
    const raw = Math.min(delta / 1000, 1 / 30);
    const slow = tuning.skillsEnabled && tuning.skillSlowMo ? 0.35 : 1;
    const dt = raw * Math.max(0.05, tuning.gameSpeed) * slow;

    if (input.consume('weapon1')) this.setWeapon('sword');
    if (input.consume('weapon2')) this.setWeapon('bow');
    if (input.consume('weapon3')) this.setWeapon('claymore');
    if (input.consume('weapon4')) this.setWeapon('polearm');

    const half = this.player.metrics.bodyW / 2;
    if (!this.transitioning) {
      if (this.player.x < half && !this.rooms.wallLeft()) {
        this.switchRoom(-1);
      } else if (this.player.x > VIEW_W - half && !this.rooms.wallRight()) {
        this.switchRoom(1);
      } else if (this.player.x < half) {
        this.player.x = half;
        this.player.vx = Math.max(0, this.player.vx);
      } else if (this.player.x > VIEW_W - half) {
        this.player.x = VIEW_W - half;
        this.player.vx = Math.min(0, this.player.vx);
      }
    } else {
      this.player.x = Phaser.Math.Clamp(this.player.x, 6, VIEW_W - 6);
    }

    if (!this.fx.frozen) {
      this.player.update(dt, this.rooms.groundY, time / 1000);
      this.rooms.update(dt, this.player.x);
      if (this.skillDummies || this.skillSystem) {
        this.skillDummies?.update(dt);
        const targets: SkillTarget[] = this.skillDummies?.getTargets() ?? [];
        this.skillSystem?.update(
          dt,
          this.player.x,
          this.player.y,
          this.player.facing,
          this.player.metrics.bodyH,
          this.player.state,
          targets,
        );
      }
    }
    this.fx.update(raw);
    this.updateArrows(dt);

    const off = tuning.screenShake ? this.fx.shakeOffset() : { x: 0, y: 0 };
    this.cameras.main.setScroll(off.x, off.y);

    this.drawDebug();
    input.endFrame();
  }
}
