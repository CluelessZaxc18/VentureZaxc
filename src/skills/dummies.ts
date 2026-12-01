import type Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { SkillTarget } from './types';

interface DummyActor {
  id: string;
  baseX: number;
  x: number;
  w: number;
  h: number;
  maxHp: number;
  hp: number;
  patrolAmp: number;
  patrolSpeed: number;
  phase: number;
  flashT: number;
  respawnT: number;
  body: Phaser.GameObjects.Rectangle;
  head: Phaser.GameObjects.Rectangle;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
}

const HP_BAR_W = 46;
const HP_BAR_H = 5;

export class SkillDummyManager {
  private scene: Phaser.Scene;
  private groundY: number;
  private actors: DummyActor[] = [];

  constructor(scene: Phaser.Scene, groundY: number) {
    this.scene = scene;
    this.groundY = groundY;
    const defs = [
      { id: 'sd_near', x: 450, patrolAmp: 0, patrolSpeed: 0, maxHp: 100 },
      { id: 'sd_walk', x: 640, patrolAmp: 78, patrolSpeed: 1.55, maxHp: 120 },
      { id: 'sd_far', x: 840, patrolAmp: 0, patrolSpeed: 0, maxHp: 150 },
    ];
    for (const d of defs) {
      const w = 44;
      const h = 92;
      const body = scene.add.rectangle(d.x, groundY - h / 2, w, h, 0x5c6d78).setDepth(15).setStrokeStyle(2, 0x222d34);
      const head = scene.add.rectangle(d.x, groundY - h - 13, 24, 24, 0x7c8d98).setDepth(15).setStrokeStyle(2, 0x222d34);
      const hpBg = scene.add.rectangle(d.x, groundY - h - 34, HP_BAR_W, HP_BAR_H, 0x0b1218).setDepth(16).setStrokeStyle(1, 0x2f4350);
      const hpFill = scene.add.rectangle(d.x - HP_BAR_W / 2, groundY - h - 34, HP_BAR_W, HP_BAR_H, 0x76ff9b).setOrigin(0, 0.5).setDepth(17);
      this.actors.push({
        ...d,
        baseX: d.x,
        w,
        h,
        hp: d.maxHp,
        phase: 0,
        flashT: 0,
        respawnT: 0,
        body,
        head,
        hpBg,
        hpFill,
      });
    }
    this.syncVisibility();
  }

  setGroundY(groundY: number): void {
    this.groundY = groundY;
    for (const a of this.actors) this.positionActor(a);
  }

  private positionActor(a: DummyActor): void {
    const px = Math.round(a.x);
    const py = Math.round(this.groundY);
    a.body.setPosition(px, py - a.h / 2);
    a.head.setPosition(px, py - a.h - 13);
    a.hpBg.setPosition(px, py - a.h - 34);
    a.hpFill.setPosition(px - HP_BAR_W / 2, py - a.h - 34);
    const ratio = Math.max(0, Math.min(1, a.hp / a.maxHp));
    a.hpFill.width = Math.round(HP_BAR_W * ratio);
    a.hpFill.setFillStyle(ratio > 0.45 ? 0x76ff9b : ratio > 0.2 ? 0xffcb57 : 0xff6a6a);
  }

  private syncVisibility(): void {
    const on = tuning.skillsEnabled;
    for (const a of this.actors) {
      const aliveVis = on && a.respawnT <= 0;
      a.body.setVisible(aliveVis);
      a.head.setVisible(aliveVis);
      a.hpBg.setVisible(aliveVis);
      a.hpFill.setVisible(aliveVis);
    }
  }

  update(dt: number): void {
    const on = tuning.skillsEnabled;
    if (!on) {
      this.syncVisibility();
      return;
    }
    for (const a of this.actors) {
      if (a.respawnT > 0) {
        a.respawnT -= dt;
        if (a.respawnT <= 0) {
          a.respawnT = 0;
          a.hp = a.maxHp;
          a.flashT = 0;
          a.body.setFillStyle(0x5c6d78);
          a.head.setFillStyle(0x7c8d98);
        }
      } else {
        if (a.patrolAmp > 0) {
          a.phase += dt * a.patrolSpeed;
          a.x = a.baseX + Math.sin(a.phase) * a.patrolAmp;
        }
        if (a.flashT > 0) {
          a.flashT -= dt;
          if (a.flashT <= 0) {
            a.body.setFillStyle(0x5c6d78);
            a.head.setFillStyle(0x7c8d98);
          }
        }
        this.positionActor(a);
      }
    }
    this.syncVisibility();
  }

  getTargets(): SkillTarget[] {
    if (!tuning.skillsEnabled) return [];
    const out: SkillTarget[] = [];
    for (const a of this.actors) {
      out.push({
        id: a.id,
        x: a.x - a.w / 2,
        y: this.groundY - a.h,
        w: a.w,
        h: a.h,
        alive: a.respawnT <= 0 && a.hp > 0,
        hit: (damage: number) => this.applyDamage(a, damage),
      });
    }
    return out;
  }

  private applyDamage(a: DummyActor, damage: number): void {
    if (a.respawnT > 0) return;
    a.hp = Math.max(0, a.hp - damage);
    a.flashT = 0.14;
    a.body.setFillStyle(0xffe7bd);
    a.head.setFillStyle(0xffe7bd);
    if (a.hp <= 0) a.respawnT = 1.8;
    this.positionActor(a);
  }

  // Melee swings and bow arrows hit the same dummies as the skills do.
  hitRect(rect: { x: number; y: number; w: number; h: number }, damage: number): number {
    if (!tuning.skillsEnabled) return 0;
    let hits = 0;
    for (const a of this.actors) {
      if (a.respawnT > 0) continue;
      const ax = a.x - a.w / 2;
      const ay = this.groundY - a.h;
      if (rect.x < ax + a.w && rect.x + rect.w > ax && rect.y < ay + a.h && rect.y + rect.h > ay) {
        this.applyDamage(a, damage);
        hits += 1;
      }
    }
    return hits;
  }

  drawDebug(g: Phaser.GameObjects.Graphics): void {
    if (!tuning.skillsEnabled || !tuning.showHitboxes) return;
    g.lineStyle(1, 0xffc46a, 0.9);
    for (const a of this.actors) {
      if (a.respawnT > 0) continue;
      g.strokeRect(Math.round(a.x - a.w / 2), Math.round(this.groundY - a.h), a.w, a.h);
    }
  }

  destroy(): void {
    for (const a of this.actors) {
      a.body.destroy();
      a.head.destroy();
      a.hpBg.destroy();
      a.hpFill.destroy();
    }
    this.actors = [];
  }
}
