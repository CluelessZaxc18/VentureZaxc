import Phaser from 'phaser';
import { tuning, type WeaponId } from '../config/tuning';
import { input } from '../systems/input';
import { bus } from '../systems/bus';
import { bodyMetrics, findGeneric, projectileKey, type ActionRuntime, type Manifest } from '../systems/assets';
import { RoomManager } from '../systems/rooms';
import { Player } from '../entities/player';
import { Juice } from '../fx/juice';
import { EnemyManager } from '../enemies/manager';
import { AreaProgress } from '../areas/progress';
import type { EnemyRuntime } from '../enemies/types';
import { SkillSystem } from '../skills/system';
import type { SkillId, SkillRuntimeAssets, SkillTarget } from '../skills/types';
import { Inventory } from '../items/inventory';
import { PickupManager } from '../items/pickups';
import { itemConfig, pickupsConfig } from '../items/config';
import { itemIconKey, type ItemRuntime } from '../items/assets';
import { ManaPool } from '../combat/mana';
import { fitView, VIEW_W, VIEW_H, type ViewInfo } from '../systems/viewport';
import { drawGroundOverlay, type GroundMark } from '../dev/ground';

interface Arrow {
  r: Phaser.GameObjects.Image;
  vx: number;
}

export class GameScene extends Phaser.Scene {
  private ready = false;
  private player!: Player;
  private rooms!: RoomManager;
  private fx!: Juice;
  private hudG!: Phaser.GameObjects.Graphics;
  private hpG!: Phaser.GameObjects.Graphics;
  private fade!: Phaser.GameObjects.Rectangle;
  private defeated = false;
  private defeatT = 0;
  private arrows: Arrow[] = [];
  private transitioning = false;
  private actions: ActionRuntime[] = [];
  private manifest!: Manifest;
  private skillSystem: SkillSystem | null = null;
  private enemies: EnemyManager | null = null;
  private areas = new AreaProgress();
  private inventory = new Inventory();
  private mana = new ManaPool();
  private pickups: PickupManager | null = null;
  private itemAssets = new Map<string, ItemRuntime>();
  /** Quiet gap between rejected-potion toasts. */
  private rejectT = 0;
  /** Areas whose wave has actually been queued; only those can be marked cleared. */
  private engaged = new Set<number>();
  private unsub: (() => void)[] = [];
  private hitboxOverlay = new URLSearchParams(location.search).has('hitboxes');
  /** Dev-only `?ground`: world ground line + a tick at every character's feet. */
  private groundOverlay = new URLSearchParams(location.search).has('ground');
  private bootId = 0;
  /** Last drawn HP fill width; -1 forces the first draw. */
  private hpFill = -1;
  private manaG!: Phaser.GameObjects.Graphics;
  private manaPotionIcon: Phaser.GameObjects.Image | null = null;
  private manaBuffText: Phaser.GameObjects.Text | null = null;
  /** Last drawn mana fill width / buff label / icon state (dirty checks). */
  private manaFill = -1;
  private manaBuffLabel = '';
  private manaPotionOn: boolean | null = null;
  /** Visible world rect of the full-bleed view. */
  private view!: ViewInfo;
  /** Whether the debug graphics currently hold anything that needs clearing. */
  private debugDrawn = false;

  constructor() {
    super('Game');
  }

  create(): void {
    // Phaser reuses the scene instance; reset every field a previous run touched.
    this.ready = false;
    this.transitioning = false;
    this.arrows = [];
    this.enemies = null;
    this.skillSystem = null;
    this.areas = new AreaProgress();
    this.inventory = new Inventory();
    this.inventory.reset();
    this.mana = new ManaPool(tuning.playerMaxMana, pickupsConfig.mana.regen);
    this.manaFill = -1;
    this.manaBuffLabel = '';
    this.manaPotionOn = null;
    this.pickups = null;
    this.itemAssets = new Map();
    this.rejectT = 0;
    this.engaged = new Set<number>();
    this.defeated = false;
    this.defeatT = 0;
    this.unsub = [];
    this.hpFill = -1;
    this.debugDrawn = false;
    const bootId = ++this.bootId;
    this.manifest = this.registry.get('manifest') as Manifest;
    this.actions = (this.registry.get('actions') as ActionRuntime[]) ?? [];
    this.cameras.main.setBackgroundColor('#05070a');
    input.endFrame();
    this.fx = new Juice(this);
    this.view = fitView(this.cameras.main);
    this.rooms = new RoomManager(this, this.manifest);
    this.rooms.setViewWidth(this.view.width);
    this.hudG = this.add.graphics().setDepth(800);
    this.hpG = this.add.graphics().setDepth(812);
    this.manaG = this.add.graphics().setDepth(812);
    this.buildManaHud();
    this.fade = this.add
      .rectangle(this.scale.width / 2, this.scale.height / 2, this.scale.width, this.scale.height, 0x05070a)
      .setDepth(900)
      .setVisible(false)
      .setScrollFactor(0);
    // RESIZE keeps the canvas window-sized, so the camera zoom and the buffered
    // background have to be rebuilt whenever the window changes shape.
    const onResize = (): void => this.fitViewport();
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.unsub.push(() => this.scale.off(Phaser.Scale.Events.RESIZE, onResize));
    this.unsub.push(bus.on('inspector:open', () => this.openInspector()));
    this.unsub.push(bus.on('game:back', () => this.backToSelect()));
    this.unsub.push(bus.on('hudlayout:edit', (d) => this.setLayoutEditing(d === true)));
    this.unsub.push(bus.on('item:use', (d) => this.usePotion(String(d))));
    this.events.once('shutdown', () => this.cleanup());
    void this.bootGame(bootId);
  }

  private async bootGame(bootId: number): Promise<void> {
    await this.rooms.start(0);
    if (bootId !== this.bootId || !this.scene.isActive()) return;
    const metrics = bodyMetrics(this.actions, tuning.charScale);
    this.player = new Player(this, this.actions, metrics, this.fx);
    this.player.onHit = (rect, dmg) => this.hitTargets(rect, dmg);
    this.player.onArrow = (x, y, dir, speed) => this.spawnArrow(x, y, dir, speed);
    this.player.onHurt = (dmg) => this.damageText(this.player.x, this.player.y - this.player.metrics.bodyH - 10, dmg, '#ff8d7a');
    this.player.onDodge = () => this.dodgeText();
    this.player.reset(240, this.rooms.groundY);
    const skillAssets = this.registry.get('skillAssets') as Map<SkillId, SkillRuntimeAssets> | undefined;
    if (skillAssets) {
      this.skillSystem = new SkillSystem(this, skillAssets, this.fx, this.mana);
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
    const enemyAssets = this.registry.get('enemyAssets') as Map<string, EnemyRuntime> | undefined;
    if (enemyAssets && enemyAssets.size) {
      this.enemies = new EnemyManager(this, this.rooms.groundY, this.fx, [...enemyAssets.values()]);
      this.spawnArea(this.rooms.index);
    }

    // Potion pickups: drops come from enemy deaths, collection feeds the HUD counts.
    this.itemAssets = (this.registry.get('itemAssets') as Map<string, ItemRuntime> | undefined) ?? new Map();
    this.player.drinkMoveScale = pickupsConfig.drink.moveScale;
    this.player.onDrinkApplied = (id) => this.applyPotion(id);
    if (this.itemAssets.size) {
      this.pickups = new PickupManager(this, this.rooms.groundY, this.itemAssets, this.fx, (id) => this.inventory.add(id));
      if (this.enemies) this.enemies.onDeath = (id, x, isBoss) => this.pickups?.drop(id, x, isBoss);
    }
    if (bootId !== this.bootId) return;
    this.ready = true;
    bus.emit('game:show');
    bus.emit('room', { index: this.rooms.index + 1, total: this.rooms.count });
  }

  /**
   * First entry into an uncleared area brings its list in; a cleared area stays
   * empty for the rest of the run.
   */
  private spawnArea(index: number): void {
    if (!this.enemies) return;
    if (this.areas.isCleared(index)) return;
    this.engaged.add(index);
    this.enemies.spawnWave(this.areas.enemiesFor(index));
  }

  /** Closed edges: the little line above the room indicator, never spammed. */
  private areaLocked(): void {
    bus.emit('area:locked');
  }

  /**
   * A cleared area opens both edges; one with living enemies (or enemies still
   * queued to enter) acts as an invisible wall.
   */
  private areaGateClosed(): boolean {
    if (this.areas.isCleared(this.rooms.index) || !this.enemies) return false;
    return this.enemies.remaining + this.enemies.pending > 0;
  }

  /**
   * Marks the current area cleared once nothing is alive or queued to enter. Only an
   * area whose wave was queued counts: while the fade into the next area runs,
   * `rooms.index` already points at it but its enemies have not spawned yet.
   */
  private updateAreaProgress(): void {
    const index = this.rooms.index;
    if (this.areas.isCleared(index) || !this.enemies) return;
    if (!this.engaged.has(index)) return;
    if (this.enemies.remaining + this.enemies.pending > 0) return;
    this.areas.markCleared(index);
    bus.emit('toast', 'AREA CLEARED');
  }

  /**
   * Potion use. Refused cleanly at zero (quiet toast), while already drinking,
   * and when the run is over; the count is spent only once the drink starts.
   */
  private usePotion(id: string): void {
    if (!this.ready || this.defeated || !this.player || !this.player.alive) return;
    if (this.player.isDrinking) return;
    const cfg = itemConfig(id);
    if (!cfg) return;
    if (!this.inventory.has(id)) {
      if (this.rejectT <= 0) {
        this.rejectT = pickupsConfig.drink.rejectedCooldown;
        bus.emit('toast', pickupsConfig.drink.rejectedToast);
      }
      return;
    }
    // The mana surge is its own cooldown: it cannot be stacked while it runs.
    if (cfg.effect.type === 'mana' && this.mana.buffActive) {
      if (this.rejectT <= 0) {
        this.rejectT = pickupsConfig.drink.rejectedCooldown;
        bus.emit('toast', cfg.effect.activeToast || 'MANA SURGE ACTIVE');
      }
      return;
    }
    const action = findGeneric(this.actions, cfg.drinkAction);
    if (!action) return;
    if (!this.player.startDrink(id, action)) return;
    this.inventory.remove(id);
  }

  /** Fires once, on the drink clip's last frame. */
  private applyPotion(id: string): void {
    const cfg = itemConfig(id);
    if (!cfg || !this.player) return;
    if (cfg.effect.type === 'heal') {
      const max = tuning.playerMaxHp;
      const before = this.player.hp;
      this.player.hp = Math.min(max, this.player.hp + max * cfg.effect.percentOfMaxHp);
      const gained = Math.round(this.player.hp - before);
      this.fx.ring(this.player.x, this.player.y - this.player.metrics.bodyH * 0.5, 10, 0x9dff9d);
      if (gained > 0) {
        this.damageText(this.player.x, this.player.y - this.player.metrics.bodyH - 10, gained, '#9dff9d');
        bus.emit('toast', cfg.toast || 'Healed');
      }
      return;
    }
    // Mana: full refill, then a timed cut to every skill cost.
    const gained = this.mana.refill(cfg.effect.refill);
    this.mana.startBuff(cfg.effect.costReduction, cfg.effect.duration);
    this.fx.ring(this.player.x, this.player.y - this.player.metrics.bodyH * 0.5, 10, 0x8fd0ff);
    if (gained > 0) {
      this.damageText(
        this.player.x,
        this.player.y - this.player.metrics.bodyH - 10,
        gained,
        '#8fd0ff',
      );
    }
    bus.emit('toast', cfg.toast || 'MANA RESTORED');
  }

  private damageText(x: number, y: number, dmg: number, color = '#ffe8a8'): void {
    const txt = this.add
      .text(Math.round(x), Math.round(y), String(Math.round(dmg)), {
        fontFamily: 'ui-monospace, Consolas, monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color,
        stroke: '#091018',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(860);
    this.tweens.add({ targets: txt, y: txt.y - 26, alpha: 0, duration: 520, onComplete: () => txt.destroy() });
  }

  /** "Dodge!" pops beside the player when a dash carries them through an enemy swing. */
  private dodgeText(): void {
    const bodyH = this.player.metrics.bodyH;
    const txt = this.add
      .text(
        Math.round(this.player.x + this.player.facing * 30),
        Math.round(this.player.y - bodyH * 0.62),
        'Dodge!',
        {
          fontFamily: 'ui-monospace, Consolas, monospace',
          fontSize: '16px',
          fontStyle: 'bold',
          color: '#9ff0ff',
          stroke: '#091018',
          strokeThickness: 3,
        },
      )
      .setOrigin(0.5, 1)
      .setDepth(860)
      .setScale(0.6);
    this.fx.ring(this.player.x, this.player.y - bodyH * 0.5, 8, 0x9ff0ff);
    this.tweens.add({ targets: txt, scale: 1, duration: 120, ease: 'Back.Out' });
    this.tweens.add({
      targets: txt,
      y: txt.y - 30,
      alpha: 0,
      delay: 130,
      duration: 520,
      ease: 'Sine.In',
      onComplete: () => txt.destroy(),
    });
  }

  private hitTargets(rect: { x: number; y: number; w: number; h: number }, dmg: number): void {
    if (!this.enemies) return;
    // Melee damage is a small multiplier (1-2); enemy HP is 150, so scale it so a
    // swing reads on the health bar instead of shaving 1%.
    const hits = this.enemies.hitRect(rect, dmg * 8);
    if (!hits) return;
    this.fx.hitstop(30);
    this.fx.shake(1.8, 80);
    this.fx.dust(rect.x + rect.w / 2, rect.y + rect.h / 2, -this.player.facing, 4, 70);
    this.damageText(rect.x + rect.w / 2, rect.y + rect.h / 2, dmg * 8);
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
      if (this.enemies && this.enemies.hitRect({ x: a.r.x - 11, y: a.r.y - 3, w: 22, h: 6 }, 16)) {
        this.fx.ring(a.r.x, a.r.y, 6, 0xbfeaff);
        this.damageText(a.r.x, a.r.y, 16);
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
    this.enemies?.clear();
    this.pickups?.clear();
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
              // Spawn after the transition finishes, so the entrance is on screen.
              this.enemies?.setGroundY(this.rooms.groundY);
              this.pickups?.setGroundY(this.rooms.groundY);
              this.spawnArea(next);
            },
          });
        });
      },
    });
  }

  private backToSelect(): void {
    if (!this.scene.isActive()) return;
    this.scene.start('WeaponSelect');
  }

  /**
   * The mana potion icon and its surge countdown, sitting under the mana bar.
   * The icon comes from the item manifest, so the offline build gets the same
   * data URI as the HUD button.
   */
  private buildManaHud(): void {
    this.manaPotionIcon = null;
    this.manaBuffText = null;
    const key = itemIconKey('mana_potion');
    if (!this.textures.exists(key)) return;
    const src = this.textures.get(key).getSourceImage() as HTMLImageElement;
    const h = 22;
    const w = Math.max(6, (src.width / Math.max(1, src.height)) * h);
    this.manaPotionIcon = this.add.image(0, 0, key).setDepth(812).setDisplaySize(w, h).setAlpha(0.5);
    this.manaBuffText = this.add
      .text(0, 0, '', {
        fontFamily: 'ui-monospace, Consolas, monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#9fd4ff',
        stroke: '#050a0f',
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5)
      .setDepth(813)
      .setVisible(false);
    this.layoutManaHud();
  }

  /**
   * Bars sit at the 960 playfield's left edge, not the screen edge: with the
   * full-bleed camera the screen edge on a wide phone is outside the playfield,
   * where the back button lives. The camera scroll puts this on screen.
   */
  private hudLeft(): number {
    return 16;
  }

  private layoutManaHud(): void {
    if (!this.manaPotionIcon) return;
    const x = this.hudLeft() + 12;
    const y = 62;
    this.manaPotionIcon.setPosition(x, y);
    this.manaBuffText?.setPosition(x + 18, y);
  }

  /** Mana bar below HP, then the potion icon + countdown while the surge runs. */
  private updateManaHud(): void {
    const fill = Math.round(176 * Phaser.Math.Clamp(this.mana.ratio, 0, 1));
    if (fill !== this.manaFill) {
      this.manaFill = fill;
      const g = this.manaG;
      const x = this.hudLeft();
      const y = 37;
      const w = 176;
      const h = 9;
      g.clear();
      g.fillStyle(0x060c12, 0.85).fillRect(x - 3, y - 3, w + 6, h + 6);
      g.lineStyle(1, 0xc8a052, 0.9).strokeRect(x - 3, y - 3, w + 6, h + 6);
      g.fillStyle(0x101c30, 1).fillRect(x, y, w, h);
      if (fill > 0) {
        g.fillStyle(0x2f6fd0, 1).fillRect(x, y, fill, h);
        g.fillStyle(0x8fd0ff, 1).fillRect(x, y, fill, 2);
      }
    }
    const active = this.mana.buffActive;
    const label = active ? Math.ceil(this.mana.buffSeconds) + 's' : '';
    if (label !== this.manaBuffLabel) {
      this.manaBuffLabel = label;
      this.manaBuffText?.setText(label).setVisible(label !== '');
    }
    if (active !== this.manaPotionOn) {
      this.manaPotionOn = active;
      this.manaPotionIcon?.setAlpha(active ? 1 : 0.5);
    }
  }

  /** Window resize: re-zoom the camera and re-bake the background at the new width. */
  private fitViewport(): void {
    if (!this.rooms) return;
    this.view = fitView(this.cameras.main);
    this.rooms.setViewWidth(this.view.width);
    // A room without a ground override recomputes its line from the art, so the
    // world ground follows the view width: push it to everyone who cached it.
    this.enemies?.setGroundY(this.rooms.groundY);
    this.pickups?.setGroundY(this.rooms.groundY);
    this.fade?.setSize(this.scale.width, this.scale.height).setPosition(this.scale.width / 2, this.scale.height / 2);
    this.hpFill = -1;
    this.manaFill = -1;
    this.manaBuffLabel = '';
    this.manaPotionOn = null;
    this.layoutManaHud();
  }

  /** Player HP bar, top-left, drawn as chunky pixel blocks over the game. */
  private updateHpBar(): void {
    const ratio = Phaser.Math.Clamp(this.player.hp / tuning.playerMaxHp, 0, 1);
    const fill = Math.round(176 * ratio);
    // Redraw only when the visible fill changes: clearing + rebuilding a Graphics
    // every frame is wasted work while HP is untouched.
    if (fill === this.hpFill) return;
    this.hpFill = fill;

    const g = this.hpG;
    g.clear();
    const x = this.hudLeft();
    const y = 16;
    const w = 176;
    const h = 13;
    g.fillStyle(0x060c12, 0.85).fillRect(x - 3, y - 3, w + 6, h + 6);
    g.lineStyle(1, 0xc8a052, 0.9).strokeRect(x - 3, y - 3, w + 6, h + 6);
    g.fillStyle(0x3a1218, 1).fillRect(x, y, w, h);
    if (fill > 0) {
      g.fillStyle(0xb8324a, 1).fillRect(x, y, fill, h);
      g.fillStyle(0xe8627a, 1).fillRect(x, y, fill, 3);
    }
  }

  private defeat(): void {
    if (this.defeated) return;
    this.defeated = true;
    this.defeatT = 0;
    this.enemies?.clear();
    this.pickups?.clear();
    bus.emit('toast', 'DEFEATED');
    this.fade.setVisible(true).setAlpha(0);
    this.tweens.add({ targets: this.fade, alpha: 1, duration: 500, ease: 'Sine.In' });
  }

  private openInspector(): void {
    this.scene.pause();
    this.scene.launch('Inspector', { from: 'game' });
  }

  /** The layout editor freezes the scene so the enemy cannot act while dragging. */
  private setLayoutEditing(on: boolean): void {
    if (on) {
      if (this.scene.isActive()) this.scene.pause();
    } else if (this.scene.isPaused()) {
      this.scene.resume();
      input.releaseAll();
      input.endFrame();
    }
  }

  private cleanup(): void {
    this.bootId++;
    for (const u of this.unsub) u();
    this.unsub = [];
    this.fx?.clear();
    for (const a of this.arrows) a.r.destroy();
    this.arrows = [];
    this.skillSystem?.destroy();
    this.skillSystem = null;
    this.enemies?.destroy();
    this.enemies = null;
    this.pickups?.destroy();
    this.pickups = null;
    input.releaseAll();
    input.endFrame();
  }

  private drawDebug(): void {
    const showHitboxes = tuning.showHitboxes || this.hitboxOverlay;
    const showGround = tuning.showGround || this.groundOverlay;
    const wantDebug = showGround || showHitboxes || (tuning.skillsEnabled && tuning.skillHitboxes);
    const g = this.hudG;
    if (!wantDebug) {
      if (this.debugDrawn) {
        g.clear();
        this.debugDrawn = false;
      }
      return;
    }
    this.debugDrawn = true;
    g.clear();
    if (showGround) {
      const marks: GroundMark[] = [{ x: this.player.x, y: this.player.footY }];
      if (this.enemies) marks.push(...this.enemies.feetMarks());
      drawGroundOverlay(g, this.view, this.rooms.groundY, marks);
    }
    if (showHitboxes) {
      const b = this.player.bodyRect;
      g.lineStyle(1, 0x66ff99, 0.95);
      g.strokeRect(Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h));
      if (this.player.state === 'attack') {
        const a = this.player.attackRect();
        g.lineStyle(1, 0xff6a6a, 0.95);
        g.strokeRect(Math.round(a.x), Math.round(a.y), Math.round(a.w), Math.round(a.h));
      }
      if (this.hitboxOverlay) {
        g.lineStyle(1, 0xf2f7ff, 0.85);
        for (const a of this.arrows) g.strokeRect(a.r.x - 11, a.r.y - 3, 22, 6);
      }
    }
    if (showHitboxes) this.enemies?.drawDebug(g);
    this.skillSystem?.drawDebug(g, this.hitboxOverlay);
  }

  update(time: number, delta: number): void {
    if (!this.ready || !this.player) return;
    const raw = Math.min(delta / 1000, 1 / 30);
    const slow = tuning.skillsEnabled && tuning.skillSlowMo ? 0.35 : 1;
    const dt = raw * Math.max(0.05, tuning.gameSpeed) * slow;

    if (input.consume('weapon1')) this.setWeapon('sword');
    if (input.consume('weapon2')) this.setWeapon('bow');
    if (input.consume('weapon3')) this.setWeapon('claymore');
    if (input.consume('weapon4')) this.setWeapon('polearm');
    if (input.consume('heal')) this.usePotion('healing_potion');
    if (input.consume('mana')) this.usePotion('mana_potion');
    if (input.consume('back')) {
      this.backToSelect();
      return;
    }

    if (this.defeated) {
      this.defeatT += raw;
      this.fx.update(raw);
      this.updateHpBar();
      this.updateManaHud();
      if (this.defeatT >= 1.3) this.backToSelect();
      input.endFrame();
      return;
    }

    this.rejectT = Math.max(0, this.rejectT - raw);
    const half = this.player.metrics.bodyW / 2;
    if (!this.transitioning) {
      const gate = this.areaGateClosed();
      const blockL = this.rooms.wallLeft() || gate;
      const blockR = this.rooms.wallRight() || gate;
      if (this.player.x < half && !blockL) {
        this.switchRoom(-1);
      } else if (this.player.x > VIEW_W - half && !blockR) {
        this.switchRoom(1);
      } else if (this.player.x < half) {
        this.player.x = half;
        this.player.vx = Math.max(0, this.player.vx);
        if (gate && !this.rooms.wallLeft()) this.areaLocked();
      } else if (this.player.x > VIEW_W - half) {
        this.player.x = VIEW_W - half;
        this.player.vx = Math.min(0, this.player.vx);
        if (gate && !this.rooms.wallRight()) this.areaLocked();
      }
    } else {
      this.player.x = Phaser.Math.Clamp(this.player.x, 6, VIEW_W - 6);
    }

    if (!this.fx.frozen) {
      this.mana.update(dt);
      this.player.update(dt, this.rooms.groundY, time / 1000);
      this.rooms.update(dt, this.player.x);
      this.enemies?.update(dt, this.player);
      this.pickups?.update(dt, this.player.bodyRect, this.player.alive);
      this.updateAreaProgress();
      if (this.skillSystem) {
        const targets: SkillTarget[] = this.enemies?.getTargets() ?? [];
        this.skillSystem.update(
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
    if (this.player.hp <= 0) this.defeat();

    this.fx.update(raw);
    this.updateArrows(dt);
    this.updateHpBar();
    this.updateManaHud();

    const off = tuning.screenShake ? this.fx.shakeOffset() : { x: 0, y: 0 };
    this.cameras.main.setScroll(this.view.scrollX + off.x, this.view.scrollY + off.y);

    this.drawDebug();
    input.endFrame();
  }
}
