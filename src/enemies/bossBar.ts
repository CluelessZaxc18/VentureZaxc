import Phaser from 'phaser';
import type { BossBarConfig } from './types';

const VIEW_W = 960;
const CUT = 2;
const POINT_COUNT = 8;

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

  // Parsed once instead of five regex parses per frame.
  private panel: number;
  private border: number;
  private fill: number;
  private highlight: number;
  private ghostColor: number;
  /** Reused polygon points so a redraw allocates nothing. */
  private pts: Phaser.Math.Vector2[] = [];

  // Dirty tracking: the bar only rebuilds when a visible pixel changes.
  private drawn = false;
  private lastFill = -1;
  private lastGhost = -1;

  constructor(scene: Phaser.Scene, cfg: BossBarConfig) {
    this.cfg = cfg;
    this.panel = colorNum(cfg.panel, 0x0a141d);
    this.border = colorNum(cfg.border, 0xc8a052);
    this.fill = colorNum(cfg.fill, 0xb8324a);
    this.highlight = colorNum(cfg.highlight, 0xe8627a);
    this.ghostColor = colorNum(cfg.ghost, 0xe2d2aa);
    for (let i = 0; i < POINT_COUNT; i++) this.pts.push(new Phaser.Math.Vector2());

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
      this.drawn = false;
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

    const innerW = Math.max(1, w - 4);
    const innerH = Math.max(1, h - 4);
    const ghostW = Math.round(innerW * this.ghost);
    const fillW = Math.round(innerW * ratio);

    if (this.drawn && fillW === this.lastFill && ghostW === this.lastGhost) return;
    this.drawn = true;
    this.lastFill = fillW;
    this.lastGhost = ghostW;

    const g = this.g;
    g.clear();
    g.fillStyle(this.panel, 0.9);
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
      g.fillStyle(this.highlight, 0.9);
      g.fillRect(innerX, innerY, fillW, 1);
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

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.drawn = false;
    this.g.clear().setVisible(false);
    this.nameText.setVisible(false);
  }

  destroy(): void {
    this.g.destroy();
    this.nameText.destroy();
  }
}
