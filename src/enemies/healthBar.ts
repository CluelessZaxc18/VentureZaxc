import Phaser from 'phaser';
import type { EnemyHealthBarConfig } from './types';

function colorNum(css: string, fallback = 0xffffff): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(css.trim());
  return m ? parseInt(m[1], 16) : fallback;
}

const CUT = 2;
const POINT_COUNT = 8;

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

  // Parsed once: these never change, and parsing them per frame was wasted work.
  private panel: number;
  private border: number;
  private fill: number;
  private highlight: number;
  private ghostColor: number;
  /** Reused polygon points so a redraw allocates nothing. */
  private pts: Phaser.Math.Vector2[] = [];
  private nameFits: boolean | null = null;

  // Dirty tracking: skip clear()+rebuild when the visible pixels are unchanged.
  private drawn = false;
  private lastX = NaN;
  private lastY = NaN;
  private lastFill = -1;
  private lastGhost = -1;

  constructor(scene: Phaser.Scene, name: string, cfg: EnemyHealthBarConfig, showName = true) {
    this.cfg = cfg;
    this.showName = showName;
    this.panel = colorNum(cfg.panel, 0x0a141d);
    this.border = colorNum(cfg.border, 0xc8a052);
    this.fill = colorNum(cfg.fill, 0xb8324a);
    this.highlight = colorNum(cfg.highlight, 0xe8627a);
    this.ghostColor = colorNum(cfg.ghost, 0xe2d2aa);
    for (let i = 0; i < POINT_COUNT; i++) this.pts.push(new Phaser.Math.Vector2());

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
    if (on) {
      // Force the next update to rebuild, including the name-fit check.
      this.drawn = false;
      this.lastX = NaN;
    }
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

    const innerW = Math.max(1, w - 4);
    const innerH = Math.max(1, h - 4);
    const ghostW = Math.round(innerW * this.ghost);
    const fillW = Math.round(innerW * ratio);

    const g = this.g;
    if (!this.visible) {
      if (this.drawn) {
        g.clear();
        this.drawn = false;
      }
      this.lastX = NaN;
      return;
    }
    if (
      this.drawn &&
      x === this.lastX &&
      y === this.lastY &&
      fillW === this.lastFill &&
      ghostW === this.lastGhost
    ) {
      return;
    }
    this.drawn = true;
    this.lastX = x;
    this.lastY = y;
    this.lastFill = fillW;
    this.lastGhost = ghostW;

    g.clear();
    g.fillStyle(this.panel, 0.94);
    g.fillPoints(this.cut(x, y, w, h), true);
    g.lineStyle(1, this.border, 0.95);
    g.strokePoints(this.cut(x, y, w, h), true);

    const innerX = x + 2;
    const innerY = y + 2;
    if (ghostW > 0) {
      g.fillStyle(this.ghostColor, cfg.ghostAlpha);
      g.fillRect(innerX, innerY, ghostW, innerH);
    }
    if (fillW > 0) {
      g.fillStyle(this.fill, 1);
      g.fillRect(innerX, innerY, fillW, innerH);
      g.fillStyle(this.highlight, 0.85);
      g.fillRect(innerX, innerY, fillW, 1);
    }

    if (this.nameText) {
      if (this.nameFits === null) this.nameFits = this.nameText.width <= w + 70;
      this.nameText.setPosition(x + w / 2, y - 2);
      this.nameText.setAlpha(this.alpha);
      this.nameText.setVisible(this.visible && this.showName && this.nameFits);
    }
  }

  /** Fills and returns the reused octagon points for the given rect. */
  private cut(x0: number, y0: number, ww: number, hh: number): Phaser.Math.Vector2[] {
    const c = Math.min(CUT, Math.floor(Math.min(ww, hh) / 2));
    const p = this.pts;
    p[0].set(x0 + c, y0);
    p[1].set(x0 + ww - c, y0);
    p[2].set(x0 + ww, y0 + c);
    p[3].set(x0 + ww, y0 + hh - c);
    p[4].set(x0 + ww - c, y0 + hh);
    p[5].set(x0 + c, y0 + hh);
    p[6].set(x0, y0 + hh - c);
    p[7].set(x0, y0 + c);
    return p;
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
