import Phaser from 'phaser';
import { saveTuning, tuning, type WeaponId } from '../config/tuning';
import { input } from '../systems/input';
import { bus } from '../systems/bus';
import { bodyMetrics, type ActionRuntime, type Manifest } from '../systems/assets';
import { RoomManager } from '../systems/rooms';
import { Player } from '../entities/player';
import { Juice } from '../fx/juice';
import { SkillDummyManager } from '../skills/dummies';
import { SkillSystem } from '../skills/system';
import type { SkillId, SkillRuntimeAssets, SkillTarget } from '../skills/types';

interface Arrow {
  r: Phaser.GameObjects.Rectangle;
  vx: number;
}

interface Dummy {
  body: Phaser.GameObjects.Rectangle;
  head: Phaser.GameObjects.Rectangle;
  x: number;
  w: number;
  h: number;
  flash: number;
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
  private dummy: Dummy | null = null;
  private transitioning = false;
  private statT = 0;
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
    this.unsub.push(bus.on('weapon:set', (id) => this.setWeapon(id as WeaponId, false)));
    this.unsub.push(bus.on('skill:fireNow', (id) => {
      if (this.ready && this.skillSystem) this.skillSystem.fireNow(id as SkillId, this.player.x, this.player.y, this.player.facing);
    }));
    this.unsub.push(bus.on('skill:previewImpact', (id) => {
      if (this.ready && this.skillSystem) this.skillSystem.previewImpact(id as SkillId);
    }));
    this.unsub.push(bus.on('tuning', () => {
      if (!tuning.skillsEnabled) this.skillSystem?.resetAll();
      this.skillSystem?.emitHud();
    }));
    this.events.once('shutdown', () => this.cleanup());
    void this.bootGame();
  }

  private async bootGame(): Promise<void> {
    await this.rooms.start(0);
    const metrics = bodyMetrics(this.actions, tuning.charScale);
    this.player = new Player(this, this.actions, metrics, this.fx);
    this.player.onHit = (rect, dmg) => this.hitDummy(rect, dmg);
    this.player.onArrow = (x, y, dir, speed) => this.spawnArrow(x, y, dir, speed);
    this.player.reset(240, this.rooms.groundY);
    this.makeDummy();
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
    bus.emit('weapon:changed', tuning.weapon);
  }

  private makeDummy(): void {
    const g = this.rooms.groundY;
    const x = 736;
    const w = 48;
    const h = 96;
    const body = this.add.rectangle(x, g - h / 2, w, h, 0x6f7d84).setDepth(15).setStrokeStyle(2, 0x2a343a);
    const head = this.add.rectangle(x, g - h - 14, 26, 26, 0x8a979e).setDepth(15).setStrokeStyle(2, 0x2a343a);
    this.dummy = { body, head, x, w, h, flash: 0 };
  }

  private placeDummy(): void {
    if (!this.dummy) return;
    const g = this.rooms.groundY;
    this.dummy.body.setPosition(this.dummy.x, g - this.dummy.h / 2);
    this.dummy.head.setPosition(this.dummy.x, g - this.dummy.h - 14);
  }

  private hitDummy(rect: { x: number; y: number; w: number; h: number }, _dmg: number): void {
    if (!tuning.dummy || !this.dummy) return;
    const d = this.dummy;
    const dr = { x: d.x - d.w / 2, y: this.rooms.groundY - d.h, w: d.w, h: d.h };
    if (rect.x < dr.x + dr.w && rect.x + rect.w > dr.x && rect.y < dr.y + dr.h && rect.y + rect.h > dr.y) {
      d.flash = 0.16;
      d.body.setFillStyle(0xffe3b8);
      d.head.setFillStyle(0xffe3b8);
      this.fx.hitstop(30);
      this.fx.shake(1.8, 80);
      this.fx.dust(rect.x + rect.w / 2, rect.y + rect.h / 2, -this.player.facing, 4, 70);
    }
  }

  private spawnArrow(x: number, y: number, dir: number, speed: number): void {
    const r = this.add.rectangle(x, y, 18, 3, 0xe8fbff).setDepth(19);
    r.setStrokeStyle(1, 0x7fe3ff);
    this.arrows.push({ r, vx: dir * speed });
  }

  private updateArrows(dt: number): void {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.r.x += a.vx * dt;
      if (a.r.x < -40 || a.r.x > VIEW_W + 40) {
        a.r.destroy();
        this.arrows.splice(i, 1);
        continue;
      }
      if (tuning.dummy && this.dummy) {
        const d = this.dummy;
        const top = this.rooms.groundY - d.h;
        if (a.r.x > d.x - d.w / 2 && a.r.x < d.x + d.w / 2 && a.r.y > top && a.r.y < this.rooms.groundY) {
          d.flash = 0.16;
          d.body.setFillStyle(0xffe3b8);
          d.head.setFillStyle(0xffe3b8);
          this.fx.ring(a.r.x, a.r.y, 6, 0xbfeaff);
          a.r.destroy();
          this.arrows.splice(i, 1);
        }
      }
    }
  }

  private setWeapon(id: WeaponId, persist = true): void {
    if (!id || tuning.weapon === id) {
      if (persist) saveTuning();
      bus.emit('weapon:changed', tuning.weapon);
      return;
    }
    tuning.weapon = id;
    if (persist) saveTuning();
    bus.emit('weapon:changed', tuning.weapon);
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
          this.placeDummy();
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
    this.dummy?.body.destroy();
    this.dummy?.head.destroy();
    this.dummy = null;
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
      if (this.dummy && tuning.dummy) {
        g.lineStyle(1, 0xffc46a, 0.9);
        g.strokeRect(this.dummy.x - this.dummy.w / 2, this.rooms.groundY - this.dummy.h, this.dummy.w, this.dummy.h);
      }
    }
    this.skillDummies?.drawDebug(g);
    this.skillSystem?.drawDebug(g);
  }

  private emitStats(): void {
    bus.emit('stats', {
      fps: Math.round(this.game.loop.actualFps),
      state: this.player.state,
      x: Math.round(this.player.x),
      y: Math.round(this.player.y),
      room: this.rooms.index + 1,
      total: this.rooms.count,
      groundY: Math.round(this.rooms.groundY),
      weapon: tuning.weapon,
      dashCd: this.player.dashCooldown,
    });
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
        if (tuning.dummy && this.dummy) {
          const d = this.dummy;
          const gY = this.rooms.groundY;
          targets.push({
            id: 'legacy_dummy',
            x: d.x - d.w / 2,
            y: gY - d.h,
            w: d.w,
            h: d.h,
            alive: true,
            hit: () => {
              d.flash = 0.16;
              d.body.setFillStyle(0xffe3b8);
              d.head.setFillStyle(0xffe3b8);
            },
          });
        }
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

    if (this.dummy) {
      this.dummy.body.setVisible(tuning.dummy);
      this.dummy.head.setVisible(tuning.dummy);
      if (this.dummy.flash > 0) {
        this.dummy.flash -= raw;
        if (this.dummy.flash <= 0) {
          this.dummy.body.setFillStyle(0x6f7d84);
          this.dummy.head.setFillStyle(0x8a979e);
        }
      }
    }

    const off = tuning.screenShake ? this.fx.shakeOffset() : { x: 0, y: 0 };
    this.cameras.main.setScroll(off.x, off.y);

    this.drawDebug();

    this.statT -= raw;
    if (this.statT <= 0) {
      this.statT = 0.12;
      this.emitStats();
    }
    input.endFrame();
  }
}
