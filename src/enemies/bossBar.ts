import Phaser from 'phaser';
import type { BossBarConfig } from './types';

const VIEW_W = 960;
const CUT = 2;

function colorNum(css: string, fallback = 0xffffff): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(css.trim());
  return m ? parseInt(m[1], 16) : fallback;
}

/**
 * Screen-fixed boss bar: the boss name at the top centre with a long themed bar
 * underneath, so Vharzok reads as a boss instead of a normal enemy. Owned by the
 * EnemyManager and hidden whenever no living boss is on screen.
 */
export class BossBar {
  private g: Phaser.GameObjects.Graphics;
  private nameText: Phaser.GameObjects.Text;
  private cfg: BossBarConfig;
  private ghost = 1;
  private ghostDelay = 0;
  private lastRatio = 1;
  private visible = false;

  constructor(scene: Phaser.Scene, cfg: BossBarConfig) {
    this.cfg = cfg;
    this.g = scene.add.graphics().setDepth(810).setVisible(false);
    this.nameText = scene.add
      .text(VIEW_W / 2, cfg.top, '', {
        fontFamily: 'ui-monospace, Consolas, monospace',
        fontSize: cfg.nameSize + 'px',
        color: cfg.nameColor,
        stroke: '#050a0f',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setDepth(811)
      .setVisible(false);
  }

  /** Call every frame while a living boss exists; switches the bar on. */
  update(dt: number, bossName: string, hpRatio: number): void {
    const ratio = Phaser.Math.Clamp(hpRatio, 0, 1);
    if (!this.visible) {
      this.visible = true;
      this.g.setVisible(true);
      this.nameText.setVisible(true);
      this.ghost = ratio;
      this.ghostDelay = 0;
      this.lastRatio = ratio;
    }
    if (this.nameText.text !== bossName) this.nameText.setText(bossName);

    if (ratio < this.lastRatio - 1e-4) this.ghostDelay = 0.18;
    this.lastRatio = ratio;

    // Pale ghost segment: how much HP was just lost, drained after a short pause.
    if (this.ghost > ratio) {
      this.ghostDelay = Math.max(0, this.ghostDelay - dt);
      if (this.ghostDelay <= 0) this.ghost = Math.max(ratio, this.ghost - dt * 0.5);
    } else {
      this.ghost = ratio;
    }

    const cfg = this.cfg;
    const w = cfg.width;
    const h = cfg.height;
    const x = Math.round(VIEW_W / 2 - w / 2);
    const y = Math.round(cfg.top + cfg.nameSize + 8);

    const panel = colorNum(cfg.panel, 0x0a141d);
    const border = colorNum(cfg.border, 0xc8a052);
    const fill = colorNum(cfg.fill, 0xb8324a);
    const highlight = colorNum(cfg.highlight, 0xe8627a);
    const ghost = colorNum(cfg.ghost, 0xe2d2aa);

    const cut = (x0: number, y0: number, ww: number, hh: number): Phaser.Math.Vector2[] => {
      const c = Math.min(CUT, Math.floor(Math.min(ww, hh) / 2));
      return [
        new Phaser.Math.Vector2(x0 + c, y0),
        new Phaser.Math.Vector2(x0 + ww - c, y0),
        new Phaser.Math.Vector2(x0 + ww, y0 + c),
        new Phaser.Math.Vector2(x0 + ww, y0 + hh - c),
        new Phaser.Math.Vector2(x0 + ww - c, y0 + hh),
        new Phaser.Math.Vector2(x0 + c, y0 + hh),
        new Phaser.Math.Vector2(x0, y0 + hh - c),
        new Phaser.Math.Vector2(x0, y0 + c),
      ];
    };

    const g = this.g;
    g.clear();
    g.fillStyle(panel, 0.9);
    g.fillPoints(cut(x, y, w, h), true);
    g.lineStyle(1, border, 0.95);
    g.strokePoints(cut(x, y, w, h), true);

    const innerX = x + 2;
    const innerY = y + 2;
    const innerW = Math.max(1, w - 4);
    const innerH = Math.max(1, h - 4);
    const ghostW = Math.round(innerW * this.ghost);
    if (ghostW > 0) {
      g.fillStyle(ghost, cfg.ghostAlpha);
      g.fillRect(innerX, innerY, ghostW, innerH);
    }
    const fillW = Math.round(innerW * ratio);
    if (fillW > 0) {
      g.fillStyle(fill, 1);
      g.fillRect(innerX, innerY, fillW, innerH);
      g.fillStyle(highlight, 0.9);
      g.fillRect(innerX, innerY, fillW, 1);
    }
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.g.clear().setVisible(false);
    this.nameText.setVisible(false);
  }

  destroy(): void {
    this.g.destroy();
    this.nameText.destroy();
  }
}
