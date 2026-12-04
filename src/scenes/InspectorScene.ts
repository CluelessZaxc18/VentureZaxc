import Phaser from 'phaser';
import { bus } from '../systems/bus';
import type { ActionRuntime, FrameInfo, Manifest } from '../systems/assets';
import { buildSkillInspectorItems, renderSkillInspectorFrame, type SkillInspectorItem } from '../skills/inspectorTab';
import { buildEnemyInspectorItems, renderEnemyInspectorFrame, type EnemyInspectorItem } from '../enemies/inspectorTab';
import type { EnemyRuntime } from '../enemies/types';
import { buildItemInspectorItems, renderItemInspectorFrame, type ItemInspectorItem } from '../items/inspectorTab';
import type { SkillId, SkillRuntimeAssets, SkillsManifest } from '../skills/types';
import { InspectorPanel, type InspectorTab } from '../ui/inspector';
import { fitView } from '../systems/viewport';

const VIEW_W = 960;
const VIEW_H = 540;

export class InspectorScene extends Phaser.Scene {
  private from: 'title' | 'game' = 'title';
  private manifest!: Manifest;
  private actions: ActionRuntime[] = [];
  private selected: ActionRuntime | null = null;
  private skillItems: SkillInspectorItem[] = [];
  private selectedSkill: SkillInspectorItem | null = null;
  private enemyItems: EnemyInspectorItem[] = [];
  private selectedEnemy: EnemyInspectorItem | null = null;
  private itemItems: ItemInspectorItem[] = [];
  private selectedItem: ItemInspectorItem | null = null;
  private tab: InspectorTab = 'actions';
  private sprite: Phaser.GameObjects.Image | null = null;
  private gridG!: Phaser.GameObjects.Graphics;
  private overlay!: Phaser.GameObjects.Graphics;
  private label!: Phaser.GameObjects.Text;
  private panel: InspectorPanel | null = null;
  private t = 0;
  private facingLeft = false;
  private cx = 668;
  private baseY = 448;

  constructor() {
    super('Inspector');
  }

  init(data: { from?: 'title' | 'game' }): void {
    this.from = data.from === 'game' ? 'game' : 'title';
  }

  create(): void {
    this.manifest = this.registry.get('manifest') as Manifest;
    this.actions = (this.registry.get('actions') as ActionRuntime[]) ?? [];
    this.cameras.main.setBackgroundColor('#080d12');
    // Same full-bleed zoom as the game, so the 960x540 layout stays centred.
    fitView(this.cameras.main);
    this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x070c11, 0.98).setDepth(0);
    this.gridG = this.add.graphics().setDepth(1);
    this.drawGrid();
    this.overlay = this.add.graphics().setDepth(4);
    this.label = this.add
      .text(392, 14, '', {
        fontFamily: 'ui-monospace, Consolas, monospace',
        fontSize: '12px',
        color: '#cfe9f7',
        lineSpacing: 4,
        wordWrap: { width: 540 },
      })
      .setDepth(6);
    this.sprite = this.add.image(this.cx, this.baseY, '__DEFAULT').setOrigin(0.5, 1).setDepth(5).setVisible(false);

    const skillsManifest = (this.registry.get('skillsManifest') as SkillsManifest | null) ?? null;
    const skillAssets = (this.registry.get('skillAssets') as Map<SkillId, SkillRuntimeAssets> | undefined) ?? null;
    this.skillItems = buildSkillInspectorItems(skillsManifest, skillAssets);
    const enemyAssets = (this.registry.get('enemyAssets') as Map<string, EnemyRuntime> | undefined) ?? null;
    this.enemyItems = buildEnemyInspectorItems(enemyAssets ?? new Map());
    this.itemItems = buildItemInspectorItems(this.manifest, this.actions);

    this.panel = new InspectorPanel(
      this.manifest,
      this.actions,
      {
        onSelect: (id) => this.select(id),
        onSelectSkill: (key) => this.selectSkill(key),
        onSelectEnemy: (key) => this.selectEnemy(key),
        onSelectItem: (key) => this.selectItem(key),
        onTabChange: (tab) => {
          this.tab = tab;
          this.t = 0;
        },
        onFlip: () => {
          this.facingLeft = !this.facingLeft;
        },
        onClose: () => this.close(),
      },
      this.skillItems,
      this.enemyItems,
      this.itemItems,
    );

    const preferred = this.actions.find((a) => a.action === 'run' && !a.weapon) ?? this.actions[0];
    if (preferred) this.select(preferred.id);

    bus.emit('inspector:show');
    this.events.once('shutdown', () => {
      this.panel?.destroy();
      this.panel = null;
      bus.emit('inspector:hide');
    });
  }

  private drawGrid(): void {
    const g = this.gridG;
    g.clear();
    g.lineStyle(1, 0x2b4a5c, 0.22);
    for (let x = 380; x <= VIEW_W; x += 32) g.lineBetween(x, 0, x, VIEW_H);
    for (let y = 0; y <= VIEW_H; y += 32) g.lineBetween(380, y, VIEW_W, y);
    g.lineStyle(1, 0x7fe3ff, 0.16);
    g.lineBetween(this.cx, 0, this.cx, VIEW_H);
    g.lineBetween(380, this.baseY, VIEW_W, this.baseY);
  }

  private select(id: string): void {
    const a = this.actions.find((x) => x.id === id);
    if (!a) return;
    this.selected = a;
    this.t = 0;
    this.panel?.setActive(id);
  }

  private selectSkill(key: string): void {
    const s = this.skillItems.find((x) => x.key === key);
    if (!s) return;
    this.selectedSkill = s;
    this.t = 0;
    this.panel?.setActiveSkill(key);
  }

  private selectItem(key: string): void {
    const it = this.itemItems.find((x) => x.key === key);
    if (!it) return;
    this.selectedItem = it;
    this.t = 0;
    this.panel?.setActiveItem(key);
  }

  private selectEnemy(key: string): void {
    const e = this.enemyItems.find((x) => x.key === key);
    if (!e) return;
    this.selectedEnemy = e;
    this.t = 0;
    this.panel?.setActiveEnemy(key);
  }

  private previewScale(a: ActionRuntime): number {
    let mw = 1, mh = 1;
    for (const f of a.frames) {
      mw = Math.max(mw, f.texW);
      mh = Math.max(mh, f.texH);
    }
    return Math.min(1.9, 330 / mw, 300 / mh) * (a.scale || 1);
  }

  private neutralBBox(a: ActionRuntime): FrameInfo {
    return a.frames.reduce((b, f) => (f.bbox.w < b.bbox.w ? f : b), a.frames[0]);
  }

  update(_time: number, delta: number): void {
    if (!this.sprite) return;
    const dt = Math.min(delta / 1000, 0.1);
    this.t += dt;
    if (this.tab === 'skills' && this.selectedSkill) {
      renderSkillInspectorFrame(this.selectedSkill, this.t, this.facingLeft, this.cx, this.baseY, this.sprite, this.overlay, this.label);
      return;
    }
    if (this.tab === 'enemies' && this.selectedEnemy) {
      renderEnemyInspectorFrame(this.selectedEnemy, this.t, this.facingLeft, this.cx, this.baseY, this.sprite, this.overlay, this.label);
      return;
    }
    if (this.tab === 'items' && this.selectedItem) {
      renderItemInspectorFrame(this.selectedItem, this.t, this.facingLeft, this.cx, this.baseY, this.sprite, this.overlay, this.label);
      return;
    }
    if (!this.selected) return;
    this.sprite.setOrigin(0.5, 1);
    const a = this.selected;
    const n = a.frames.length;
    const idx = Math.floor(this.t * a.fps) % n;
    const f = a.frames[idx];
    const s = this.previewScale(a);
    const ref = a.refBottom < 0 ? f.groundGap : a.refBottom;
    const shift = f.anchorX != null ? (f.texW / 2 - f.anchorX) * s * (this.facingLeft ? -1 : 1) : 0;

    const sp = this.sprite;
    sp.setTexture(f.key, f.frame);
    sp.setPosition(Math.round(this.cx + shift), Math.round(this.baseY + ref * s));
    sp.setScale(s);
    sp.setFlipX(this.facingLeft);
    sp.setVisible(true);

    this.drawOverlay(a, f, s, ref, shift);

    const flags: string[] = [];
    if (a.needsConfirmation) flags.push('NEEDS CONFIRMATION');
    if (!this.actions.some((x) => x.action === 'idle') && a.action === 'run') flags.push('IDLE GENERATED');
    this.label.setText(
      [
        `${a.label}  [${a.id}]`,
        `source ${a.source}  ${a.frameSize[0]}x${a.frameSize[1]}  grid ${a.columns}x${a.rows}  frames ${a.frameCount}  fps ${a.fps}  loop ${a.loop}`,
        `align ${a.align}  ref ${a.refBottom < 0 ? 'per-frame' : a.refBottom + 'px'}  facing ${this.facingLeft ? 'left' : 'right'}`,
        flags.join('  '),
        'green: ground ref   magenta: opaque bbox   cyan: body hitbox',
      ].filter(Boolean).join('\n'),
    );
  }

  private drawOverlay(a: ActionRuntime, f: FrameInfo, s: number, ref: number, shift: number): void {
    const g = this.overlay;
    g.clear();
    g.lineStyle(1, 0x7fe3ff, 0.6);
    g.lineBetween(380, this.baseY, VIEW_W - 20, this.baseY);
    g.lineStyle(1, 0x7fe3ff, 0.9);
    g.lineBetween(this.cx - 8, this.baseY, this.cx + 8, this.baseY);
    g.lineBetween(this.cx, this.baseY - 8, this.cx, this.baseY + 8);

    const left = this.cx + shift - (f.texW * s) / 2;
    const top = this.baseY + ref * s - f.texH * s;
    g.lineStyle(1, 0xff5bd0, 0.8);
    g.strokeRect(Math.round(left + f.bbox.x * s), Math.round(top + f.bbox.y * s), Math.round(f.bbox.w * s), Math.round(f.bbox.h * s));

    const neutral = this.neutralBBox(a);
    const bw = neutral.bbox.w * s * 0.35;
    const bh = neutral.bbox.h * s * 0.75;
    g.lineStyle(1, 0x66ff99, 0.9);
    g.strokeRect(Math.round(this.cx - bw / 2), Math.round(this.baseY - bh), Math.round(bw), Math.round(bh));

    g.lineStyle(1, 0x66ff99, 0.35);
    g.lineBetween(380, Math.round(this.baseY + ref * s), VIEW_W - 20, Math.round(this.baseY + ref * s));
  }

  private close(): void {
    if (this.from === 'game') {
      this.game.scene.resume('Game');
      this.game.scene.stop('Inspector');
    } else {
      this.game.scene.start('WeaponSelect');
      this.game.scene.stop('Inspector');
    }
  }
}
