import Phaser from 'phaser';
import type { Juice } from '../fx/juice';
import { rectsOverlap } from '../combat/target';
import { pickupsConfig, rollPotion } from './config';
import type { ItemRuntime } from './assets';

/**
 * World potion pickups. Non-boss deaths roll a drop at the spot; the pickup bobs
 * on the ground line, is drawn behind enemies and is collected automatically
 * when the player's body box touches it. Owned by GameScene, so room change,
 * defeat and Back all clear through `clear()`.
 */

interface Pickup {
  id: string;
  /** Ground line the pickup rests on. */
  baseY: number;
  x: number;
  t: number;
  icon: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Arc;
  shadow: Phaser.GameObjects.Ellipse;
  height: number;
}

export class PickupManager {
  private scene: Phaser.Scene;
  private groundY: number;
  private items: Map<string, ItemRuntime>;
  private fx: Juice;
  private onCollect: ((id: string) => void) | null;
  private list: Pickup[] = [];

  constructor(
    scene: Phaser.Scene,
    groundY: number,
    items: Map<string, ItemRuntime>,
    fx: Juice,
    onCollect: (id: string) => void,
  ) {
    this.scene = scene;
    this.groundY = groundY;
    this.items = items;
    this.fx = fx;
    this.onCollect = onCollect;
  }

  get count(): number {
    return this.list.length;
  }

  get ids(): string[] {
    return this.list.map((p) => p.id);
  }

  setGroundY(y: number): void {
    this.groundY = y;
  }

  /**
   * Roll a drop for a non-boss death. One potion per death at most; the roll is
   * skipped entirely when the screen already holds `maxActive` pickups.
   */
  drop(enemyId: string, x: number, isBoss: boolean): void {
    const cfg = pickupsConfig.drop;
    if (isBoss || cfg.excludedEnemies.includes(enemyId)) return;
    if (this.list.length >= Math.max(1, cfg.maxActive)) return;
    if (Math.random() > cfg.chance) return;
    const id = rollPotion();
    const rt = id ? this.items.get(id) : null;
    if (!rt) return;
    this.spawn(rt, x);
  }

  private spawn(rt: ItemRuntime, x: number): void {
    const feel = pickupsConfig.pickup;
    const scale = Math.max(0.05, (feel.iconHeight / Math.max(1, rt.bbox.h)) * rt.scale);
    const height = rt.bbox.h * scale;
    const baseY = this.groundY - feel.heightAboveGround;
    const cx = Math.round(Phaser.Math.Clamp(x, 24, 936));

    const shadow = this.scene.add
      .ellipse(cx, this.groundY + 2, Math.max(8, height * 0.55), Math.max(3, height * 0.14), 0x05080c, 0.32)
      .setDepth(15);
    const glow = this.scene.add
      .circle(cx, baseY - height * 0.5, feel.glowRadius, feel.glowColor, feel.glowAlpha)
      .setDepth(16)
      .setBlendMode(Phaser.BlendModes.ADD);
    const icon = this.scene.add
      .image(cx, baseY, rt.iconKey)
      .setOrigin(0.5, 1)
      .setScale(scale)
      .setDepth(17);
    if (rt.facing === 'left') icon.setFlipX(true);

    this.list.push({ id: rt.id, baseY, x: cx, t: Math.random() * feel.bobPeriod, icon, glow, shadow, height });
  }

  /** Bob + glow pulse, then auto-collect on body overlap (generous radius). */
  update(dt: number, playerBody: { x: number; y: number; w: number; h: number }, playerAlive: boolean): void {
    const feel = pickupsConfig.pickup;
    const pulseT = feel.bobPeriod > 0 ? feel.bobPeriod : 1.6;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.t += dt;
      const phase = (p.t / pulseT) * Math.PI * 2;
      const y = p.baseY + Math.sin(phase) * feel.bob;
      p.icon.setY(Math.round(y));
      p.glow.setY(Math.round(y - p.height * 0.5));
      p.glow.setAlpha(feel.glowAlpha * (0.75 + 0.25 * Math.sin(phase * 2)));
      if (!playerAlive) continue;

      const pad = feel.radius;
      const rect = {
        x: p.x - pad,
        y: y - p.height - pad,
        w: pad * 2,
        h: p.height + pad * 2,
      };
      if (!rectsOverlap(playerBody, rect)) continue;

      this.fx.ring(p.x, y - p.height * 0.5, 9, 0xffe6a8);
      this.fx.dust(p.x, y, 0, 4, 34);
      this.onCollect?.(p.id);
      this.remove(i);
    }
  }

  clear(): void {
    for (let i = this.list.length - 1; i >= 0; i--) this.remove(i);
  }

  private remove(i: number): void {
    const p = this.list[i];
    if (!p) return;
    p.icon.destroy();
    p.glow.destroy();
    p.shadow.destroy();
    this.list.splice(i, 1);
  }

  destroy(): void {
    this.clear();
    this.onCollect = null;
  }
}
