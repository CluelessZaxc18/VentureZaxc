import Phaser from 'phaser';
import type { EnemyHealthBarConfig } from './types';

function colorNum(css: string, fallback = 0xffffff): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(css.trim());
  return m ? parseInt(m[1], 16) : fallback;
}

const CUT = 2;

/** Themed enemy health bar: navy panel, gold border, crimson fill, pale ghost drain. */
export class EnemyHealthBar {
  private g: Phaser.GameObjects.Graphics;
  private nameText: Phaser.GameObjects.Text | null = null;
  private cfg: EnemyHealthBarConfig;
  private ghost = 1;
  private ghostDelay = 0;
  private alpha = 1;
  private visible = true;
  private showName: boolean;

  constructor(scene: Phaser.Scene, name: string, cfg: EnemyHealthBarConfig, showName = true) {
    this.cfg = cfg;
    this.showName = showName;
    this.g = scene.add.graphics().setDepth(40);
    if (name) {
      this.nameText = scene.add
        .text(0, 0, name, {
          fontFamily: 'ui-monospace, Consolas, monospace',
          fontSize: cfg.nameSize + 'px',
          color: cfg.nameColor,
          stroke: '#050a0f',
          strokeThickness: 2,
        })
        .setOrigin(0.5, 1)
        .setDepth(41);
    }
    this.setVisible(false);
  }

  get width(): number {
    return this.cfg.width;
  }

  setVisible(on: boolean): void {
    this.visible = on;
    this.g.setVisible(on);
    this.nameText?.setVisible(on);
  }

  noteDamage(ratio: number): void {
    this.ghostDelay = 0.18;
    this.ghost = Math.max(this.ghost, ratio);
  }

  /** cx is the bar centre, topY the anchor above the enemy (already includes offset). */
  update(dt: number, hpRatio: number, cx: number, topY: number): void {
    const ratio = Phaser.Math.Clamp(hpRatio, 0, 1);
    if (this.ghost > ratio) {
      this.ghostDelay = Math.max(0, this.ghostDelay - dt);
      if (this.ghostDelay <= 0) this.ghost = Math.max(ratio, this.ghost - dt * 1.6);
    } else {
      this.ghost = ratio;
    }

    const cfg = this.cfg;
    const w = cfg.width;
    const h = cfg.height;
    const x = Math.round(Phaser.Math.Clamp(cx - w / 2, 4, 960 - w - 4));
    const y = Math.round(topY - h);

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
    if (!this.visible) return;

    g.fillStyle(panel, 0.94);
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
      g.fillStyle(highlight, 0.85);
      g.fillRect(innerX, innerY, fillW, 1);
    }

    if (this.nameText) {
      this.nameText.setPosition(x + w / 2, y - 2);
      this.nameText.setAlpha(this.alpha);
      const fits = this.nameText.width <= w + 70;
      this.nameText.setVisible(this.visible && this.showName && fits);
    }
  }

  setAlpha(a: number): void {
    this.alpha = a;
    this.g.setAlpha(a);
    this.nameText?.setAlpha(a);
  }

  destroy(): void {
    this.g.destroy();
    this.nameText?.destroy();
    this.nameText = null;
  }
}
