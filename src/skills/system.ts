import Phaser from 'phaser';
import { tuning } from '../config/tuning';
import { bus } from '../systems/bus';
import { input } from '../systems/input';
import type { ActionRuntime, FrameInfo } from '../systems/assets';
import type { Juice } from '../fx/juice';
import { skillsConfig } from './config';
import { canUseSkill } from './progression';
import type {
  ManaPoolLike,
  SkillDef,
  SkillHudSlot,
  SkillId,
  SkillRuntimeAssets,
  SkillTarget,
  SkillTextureFrame,
} from './types';

const VIEW_W = 960;

interface PooledProjectile {
  active: boolean;
  id: SkillId;
  x: number;
  y: number;
  dir: number;
  speed: number;
  age: number;
  lifetime: number;
  pierceLeft: number;
  hitInterval: number;
  hitboxScale: number;
  damage: number;
  hitStop: number;
  screenShake: number;
  scale: number;
  fps: number;
  loopStart: number;
  loopEnd: number;
  facingFlip: boolean;
  frames: SkillTextureFrame[];
  hitTimes: Map<string, number>;
  sprite: Phaser.GameObjects.Image;
}

interface ActiveImpact {
  x: number;
  y: number;
  age: number;
  fps: number;
  scale: number;
  frames: SkillTextureFrame[];
  sprite: Phaser.GameObjects.Image;
}

interface DamageText {
  txt: Phaser.GameObjects.Text;
  vy: number;
  age: number;
  max: number;
}

export class SkillSystem {
  private scene: Phaser.Scene;
  private assets: Map<SkillId, SkillRuntimeAssets>;
  private juice: Juice;
  /** Optional mana source; without it (inspector) skills cost nothing. */
  private mana: ManaPoolLike | null;

  private cooldowns = new Map<SkillId, number>();
  private gcdLeft = 0;

  private castingId: SkillId | null = null;
  private castElapsed = 0;
  private castDur = 0;
  private castFacing = 1;

  private bufferedId: SkillId | null = null;
  private bufferedT = 0;

  private pool: PooledProjectile[] = [];
  private impacts: ActiveImpact[] = [];
  private dmgTexts: DamageText[] = [];
  private castBarG: Phaser.GameObjects.Graphics;
  private hudEmitT = 0;
  private gameClock = 0;

  constructor(
    scene: Phaser.Scene,
    assets: Map<SkillId, SkillRuntimeAssets>,
    juice: Juice,
    mana: ManaPoolLike | null = null,
  ) {
    this.scene = scene;
    this.assets = assets;
    this.juice = juice;
    this.mana = mana;
    this.castBarG = scene.add.graphics().setDepth(35);

    const max = Math.max(8, skillsConfig.maxProjectiles);
    for (let i = 0; i < max; i++) {
      const sprite = scene.add.image(0, 0, '__DEFAULT').setDepth(24).setVisible(false);
      this.pool.push({
        active: false,
        id: 'skill_1',
        x: 0,
        y: 0,
        dir: 1,
        speed: 800,
        age: 0,
        lifetime: 1,
        pierceLeft: 0,
        hitInterval: 0.18,
        hitboxScale: 0.7,
        damage: 10,
        hitStop: 20,
        screenShake: 1,
        scale: 1,
        fps: 24,
        loopStart: 1,
        loopEnd: 3,
        facingFlip: false,
        frames: [],
        hitTimes: new Map(),
        sprite,
      });
    }
    this.emitHud();
  }

  get isCasting(): boolean {
    return tuning.skillsEnabled && this.castingId !== null;
  }

  get activeCastMoveScale(): number {
    if (!this.castingId) return 1;
    return skillsConfig.skills[this.castingId]?.moveWhileCasting ?? 1;
  }

  get activeCastCancelableByDash(): boolean {
    if (!this.castingId) return true;
    return skillsConfig.skills[this.castingId]?.cancelableByDash ?? true;
  }

  get lockedFacing(): number | null {
    return this.castingId ? this.castFacing : null;
  }

  getCastPose(): { action: ActionRuntime; frame: FrameInfo } | null {
    if (!this.castingId) return null;
    const art = this.assets.get(this.castingId);
    if (!art || !art.castAction.frames.length) return null;
    const n = art.castAction.frames.length;
    const p = Phaser.Math.Clamp(this.castElapsed / Math.max(0.01, this.castDur), 0, 0.999);
    const idx = Math.floor(p * n);
    return { action: art.castAction, frame: art.castAction.frames[idx] };
  }

  cancelCast(): void {
    if (!this.castingId) return;
    this.castingId = null;
    this.castElapsed = 0;
    this.castBarG.clear();
    this.emitHud();
  }

  clearProjectiles(): void {
    for (const p of this.pool) {
      p.active = false;
      p.sprite.setVisible(false);
      p.hitTimes.clear();
    }
  }

  resetAll(): void {
    this.cancelCast();
    this.clearProjectiles();
    this.cooldowns.clear();
    this.gcdLeft = 0;
    this.bufferedId = null;
    this.bufferedT = 0;
    this.emitHud();
  }

  private isReady(id: SkillId): boolean {
    const def = skillsConfig.skills[id];
    if (!def) return false;
    const affordable = !this.mana || this.mana.canSpend(def.manaCost);
    return canUseSkill(id) && affordable && !this.castingId && this.gcdLeft <= 0 && (this.cooldowns.get(id) ?? 0) <= 0;
  }

  private beginCast(id: SkillId, playerFacing: number): void {
    const def = skillsConfig.skills[id];
    if (!def) return;
    this.castingId = id;
    this.castElapsed = 0;
    this.castDur = Math.max(0.04, def.castTime);
    this.castFacing = playerFacing;
    this.bufferedId = null;
    this.bufferedT = 0;
    this.emitHud();
  }

  update(
    rawDt: number,
    playerX: number,
    playerY: number,
    playerFacing: number,
    playerBodyH: number,
    playerState: string,
    targets: SkillTarget[],
  ): void {
    if (!tuning.skillsEnabled) {
      this.castBarG.clear();
      return;
    }

    const dt = Math.min(rawDt, 0.05);
    this.gameClock += dt;

    // Tick cooldowns on game time
    this.gcdLeft = Math.max(0, this.gcdLeft - dt);
    for (const id of skillsConfig.order) {
      const left = this.cooldowns.get(id) ?? 0;
      if (left > 0) this.cooldowns.set(id, Math.max(0, left - dt));
    }

    // Consume skill inputs (keyboard U/I/O or DOM touch buttons)
    const inputMap: [SkillId, 'skill1' | 'skill2' | 'skill3'][] = [
      ['skill_1', 'skill1'],
      ['skill_2', 'skill2'],
      ['skill_3', 'skill3'],
    ];
    for (const [id, act] of inputMap) {
      if (input.consume(act) && canUseSkill(id)) {
        this.bufferedId = id;
        this.bufferedT = Math.max(0.02, skillsConfig.inputBuffer);
      }
    }

    if (this.bufferedT > 0) {
      this.bufferedT = Math.max(0, this.bufferedT - dt);
      if (this.bufferedT <= 0) this.bufferedId = null;
    }

    // Start buffered skill if allowed (cannot start while dashing)
    if (this.bufferedId && playerState !== 'dash' && this.isReady(this.bufferedId)) {
      this.beginCast(this.bufferedId, playerFacing);
    }

    // Advance active cast
    if (this.castingId) {
      this.castElapsed += dt;
      this.drawCastBar(playerX, playerY - playerBodyH - 18);
      if (this.castElapsed >= this.castDur) {
        const def = skillsConfig.skills[this.castingId];
        const dir = this.castFacing;
        this.castingId = null;
        this.castElapsed = 0;
        this.castBarG.clear();
        if (def) {
          // Mana leaves the pool when the cast lands, so an interrupted cast costs nothing.
          this.mana?.spend(def.manaCost);
          this.cooldowns.set(def.id, Math.max(0, def.cooldown));
          this.gcdLeft = Math.max(0, skillsConfig.globalCooldown);
          this.spawnProjectile(def, playerX, playerY, dir);
        }
      }
    } else {
      this.castBarG.clear();
    }

    this.updateProjectiles(dt, targets);
    this.updateImpacts(dt);
    this.updateDamageTexts(dt);

    this.hudEmitT -= dt;
    if (this.hudEmitT <= 0) {
      this.hudEmitT = 0.05;
      this.emitHud();
    }
  }

  private drawCastBar(cx: number, cy: number): void {
    const g = this.castBarG;
    g.clear();
    const w = 44;
    const h = 5;
    const x = Math.round(cx - w / 2);
    const y = Math.round(cy);
    const p = Phaser.Math.Clamp(this.castElapsed / Math.max(0.01, this.castDur), 0, 1);
    g.fillStyle(0x071018, 0.9);
    g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.lineStyle(1, 0x7fe3ff, 0.7);
    g.strokeRect(x - 1, y - 1, w + 2, h + 2);
    g.fillStyle(0xffd98a, 1);
    g.fillRect(x, y, Math.round(w * p), h);
  }

  private spawnProjectile(def: SkillDef, px: number, py: number, dir: number): void {
    const art = this.assets.get(def.id);
    if (!art || !art.projectileFrames.length) return;
    let slot = this.pool.find((p) => !p.active);
    if (!slot) {
      // Recycle oldest projectile if pool full
      slot = this.pool.reduce((a, b) => (a.age > b.age ? a : b), this.pool[0]);
    }
    const f0 = art.projectileFrames[0];
    const scale = Math.max(0.2, art.projectileScale * (def.visuals.projectile.scale || 1) * skillsConfig.projectileScale);
    const flip = (def.visuals.projectile.facing === 'left' ? dir > 0 : dir < 0);
    const x = px + def.spawnOffset.x * dir;
    const y = py + def.spawnOffset.y;

    slot.active = true;
    slot.id = def.id;
    slot.x = x;
    slot.y = y;
    slot.dir = dir;
    slot.speed = def.speed;
    slot.age = 0;
    slot.lifetime = Math.max(0.1, def.lifetime);
    slot.pierceLeft = Math.max(0, Math.round(def.pierce));
    slot.hitInterval = Math.max(0.02, def.hitInterval);
    slot.hitboxScale = Phaser.Math.Clamp(def.hitboxScale, 0.2, 1.5);
    slot.damage = def.damage;
    slot.hitStop = def.hitStop;
    slot.screenShake = def.screenShake;
    slot.scale = scale;
    slot.fps = Math.max(4, def.visuals.projectile.fps || skillsConfig.projectileFps || 24);
    slot.loopStart = Math.max(0, Math.min(art.projectileFrames.length - 1, def.visuals.projectile.loopStart ?? 0));
    slot.loopEnd = Math.max(slot.loopStart, Math.min(art.projectileFrames.length - 1, def.visuals.projectile.loopEnd ?? art.projectileFrames.length - 1));
    slot.facingFlip = flip;
    slot.frames = art.projectileFrames;
    slot.hitTimes.clear();

    slot.sprite.setTexture(f0.key);
    slot.sprite.setOrigin(0.5, 0.5);
    slot.sprite.setPosition(Math.round(x), Math.round(y));
    slot.sprite.setScale(scale);
    slot.sprite.setFlipX(flip);
    slot.sprite.setVisible(true);
  }

  private projectileFrameAt(p: PooledProjectile): SkillTextureFrame {
    const idxFloat = p.age * p.fps;
    const n = p.frames.length;
    if (n <= 1) return p.frames[0];
    let idx = Math.floor(idxFloat);
    if (idx > p.loopEnd) {
      const span = Math.max(1, p.loopEnd - p.loopStart + 1);
      idx = p.loopStart + ((idx - p.loopStart) % span);
    }
    return p.frames[Math.max(0, Math.min(n - 1, idx))];
  }

  private projectileHitbox(p: PooledProjectile, frame: SkillTextureFrame): { x: number; y: number; w: number; h: number } {
    const bw = Math.max(8, frame.bbox.w * p.scale * p.hitboxScale);
    const bh = Math.max(8, frame.bbox.h * p.scale * p.hitboxScale);
    return { x: p.x - bw / 2, y: p.y - bh / 2, w: bw, h: bh };
  }

  private updateProjectiles(dt: number, targets: SkillTarget[]): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      const prevX = p.x;
      p.age += dt;
      p.x += p.dir * p.speed * dt;

      if (p.age >= p.lifetime || p.x < -80 || p.x > VIEW_W + 80) {
        p.active = false;
        p.sprite.setVisible(false);
        continue;
      }

      const frame = this.projectileFrameAt(p);
      p.sprite.setTexture(frame.key);
      p.sprite.setPosition(Math.round(p.x), Math.round(p.y));
      p.sprite.setScale(p.scale);
      p.sprite.setFlipX(p.facingFlip);

      const box = this.projectileHitbox(p, frame);
      const minX = Math.min(prevX, p.x) - box.w / 2;
      const maxX = Math.max(prevX, p.x) + box.w / 2;

      for (const t of targets) {
        if (!p.active) break;
        if (!t.alive) continue;
        // Swept X overlap + Y overlap
        if (maxX < t.x || minX > t.x + t.w) continue;
        if (box.y + box.h < t.y || box.y > t.y + t.h) continue;

        const lastHit = p.hitTimes.get(t.id);
        if (lastHit !== undefined && this.gameClock - lastHit < p.hitInterval) continue;
        p.hitTimes.set(t.id, this.gameClock);

        const contactX = Phaser.Math.Clamp(p.x, t.x, t.x + t.w);
        const contactY = Phaser.Math.Clamp(p.y, t.y, t.y + t.h);
        t.hit(p.damage, p.dir);
        this.onContact(skillsConfig.skills[p.id], contactX, contactY, p.damage);

        // pierce = extra targets after the first. 0 means the single impact that was
        // just spawned also consumes the projectile, in this same step.
        if (p.pierceLeft > 0) {
          p.pierceLeft -= 1;
          continue;
        }
        p.active = false;
        p.sprite.setVisible(false);
        p.hitTimes.clear();
        break;
      }
    }
  }

  private onContact(def: SkillDef | undefined, x: number, y: number, damage: number): void {
    if (!def) return;
    this.spawnImpact(def, x, y);
    this.spawnDamageText(x, y - 16, damage);
    if (tuning.hitstopOn && def.hitStop > 0) this.juice.hitstop(def.hitStop);
    if (tuning.screenShake && def.screenShake > 0) this.juice.shake(def.screenShake * tuning.shakeAmount, 95);
  }

  private spawnImpact(def: SkillDef, x: number, y: number): void {
    const art = this.assets.get(def.id);
    if (!art || !art.impactFrames.length) return;
    const count = art.impactFrames.length;
    const targetDur = Math.max(0.08, def.visuals.impact.targetDuration || skillsConfig.impactDuration || 0.3);
    const speedMult = Math.max(0.25, (def.visuals.impact.impactSpeed || 1) * (skillsConfig.impactSpeed || 1));
    const baseFps = Phaser.Math.Clamp(count / targetDur, 24, 60);
    const fps = baseFps * speedMult;
    const scale = Math.max(0.2, art.impactScale * (def.visuals.impact.scale || 1) * skillsConfig.impactScale);

    const sprite = this.scene.add.image(Math.round(x), Math.round(y), art.impactFrames[0].key);
    sprite.setDepth(850);
    sprite.setScale(scale);
    this.impacts.push({ x, y, age: 0, fps, scale, frames: art.impactFrames, sprite });
  }

  private updateImpacts(dt: number): void {
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const imp = this.impacts[i];
      imp.age += dt;
      const idx = Math.floor(imp.age * imp.fps);
      if (idx >= imp.frames.length) {
        imp.sprite.destroy();
        this.impacts.splice(i, 1);
        continue;
      }
      imp.sprite.setTexture(imp.frames[idx].key);
      imp.sprite.setPosition(Math.round(imp.x), Math.round(imp.y));
    }
  }

  private spawnDamageText(x: number, y: number, dmg: number): void {
    const txt = this.scene.add
      .text(Math.round(x), Math.round(y), String(Math.round(dmg)), {
        fontFamily: 'ui-monospace, Consolas, monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffe8a8',
        stroke: '#091018',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(860);
    this.dmgTexts.push({ txt, vy: -48, age: 0, max: 0.55 });
  }

  private updateDamageTexts(dt: number): void {
    for (let i = this.dmgTexts.length - 1; i >= 0; i--) {
      const d = this.dmgTexts[i];
      d.age += dt;
      if (d.age >= d.max) {
        d.txt.destroy();
        this.dmgTexts.splice(i, 1);
        continue;
      }
      d.txt.y = Math.round(d.txt.y + d.vy * dt);
      d.txt.setAlpha(1 - d.age / d.max);
    }
  }

  drawDebug(g: Phaser.GameObjects.Graphics, force = false): void {
    if (!tuning.skillsEnabled || (!force && !tuning.showHitboxes && !tuning.skillHitboxes)) return;
    g.lineStyle(1, 0x5be7ff, 0.95);
    for (const p of this.pool) {
      if (!p.active) continue;
      const f = this.projectileFrameAt(p);
      const b = this.projectileHitbox(p, f);
      g.strokeRect(Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h));
    }
  }

  emitHud(): void {
    const slots: SkillHudSlot[] = skillsConfig.order.map((id) => {
      const def = skillsConfig.skills[id];
      const cdLeft = this.cooldowns.get(id) ?? 0;
      const visible = canUseSkill(id);
      const affordable = !this.mana || this.mana.canSpend(def.manaCost);
      let state: SkillHudSlot['state'] = 'ready';
      if (this.castingId === id) state = 'casting';
      else if (cdLeft > 0) state = 'cooldown';
      else if (this.castingId !== null || this.gcdLeft > 0 || !visible || !affordable) state = 'blocked';
      return {
        id,
        button: def.button,
        visible,
        state,
        cooldownLeft: cdLeft,
        cooldownTotal: def.cooldown,
        castProgress: this.castingId === id ? Phaser.Math.Clamp(this.castElapsed / Math.max(0.01, this.castDur), 0, 1) : 0,
      };
    });
    bus.emit('skills:hud', slots);
  }

  destroy(): void {
    this.castBarG.destroy();
    for (const p of this.pool) p.sprite.destroy();
    this.pool = [];
    for (const imp of this.impacts) imp.sprite.destroy();
    this.impacts = [];
    for (const d of this.dmgTexts) d.txt.destroy();
    this.dmgTexts = [];
  }
}
