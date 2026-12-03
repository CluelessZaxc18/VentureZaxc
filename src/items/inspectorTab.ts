import Phaser from 'phaser';
import type { ActionRuntime, Manifest } from '../systems/assets';

const DRINK_FALLBACK_FPS = 10;

export interface ItemInspectorFrame {
  key: string;
  texW: number;
  texH: number;
  bbox: { x: number; y: number; w: number; h: number };
}

export interface ItemInspectorItem {
  key: string;
  label: string;
  id: string;
  frames: ItemInspectorFrame[];
  fps: number;
  count: number;
  /** True when Item/ shipped a real Drink group (false = player action fallback). */
  hasDrink: boolean;
  drinkAction: string;
  scale: number;
  facing: 'right' | 'left';
  notes: string[];
}

export function buildItemInspectorItems(m: Manifest | null, actions: ActionRuntime[]): ItemInspectorItem[] {
  const out: ItemInspectorItem[] = [];
  for (const item of m?.items ?? []) {
    const frames: ItemInspectorFrame[] = [
      { key: 'item:' + item.id + ':icon', texW: item.icon.w, texH: item.icon.h, bbox: item.icon.bbox },
    ];
    item.drink?.frames.forEach((f, i) => {
      frames.push({ key: 'item:' + item.id + ':drink:' + i, texW: f.w, texH: f.h, bbox: f.bbox });
    });
    const action = actions.find((a) => a.action === item.drinkAction);
    out.push({
      key: item.id,
      label: item.name,
      id: item.id,
      frames,
      fps: action?.fps ?? DRINK_FALLBACK_FPS,
      count: frames.length,
      hasDrink: Boolean(item.drink),
      drinkAction: item.drinkAction,
      scale: item.scale,
      facing: item.facing,
      notes: item.notes,
    });
  }
  return out;
}

export function renderItemInspectorFrame(
  item: ItemInspectorItem,
  t: number,
  facingLeft: boolean,
  cx: number,
  baseY: number,
  sprite: Phaser.GameObjects.Image,
  overlay: Phaser.GameObjects.Graphics,
  label: Phaser.GameObjects.Text,
): void {
  overlay.clear();
  overlay.lineStyle(1, 0x7fe3ff, 0.6);
  overlay.lineBetween(380, baseY, 940, baseY);
  overlay.lineStyle(1, 0x7fe3ff, 0.9);
  overlay.lineBetween(cx - 8, baseY, cx + 8, baseY);
  overlay.lineBetween(cx, baseY - 8, cx, baseY + 8);

  if (!item.frames.length) {
    sprite.setVisible(false);
    label.setText(item.label + ' — no icon mapped');
    return;
  }

  // The icon is a single object, so it is drawn centred with its opaque box
  // marked; drink frames (when Item/ ships them) play after it.
  const iconOnly = item.frames.length === 1 || !item.hasDrink;
  const idx = iconOnly ? 0 : 1 + (Math.floor(t * item.fps) % (item.frames.length - 1));
  const f = item.frames[idx];
  const s = Math.min(2.4, 260 / f.texW, 260 / f.texH) * item.scale;
  const cy = 250;
  sprite.setOrigin(0.5, 0.5);
  sprite.setTexture(f.key);
  sprite.setPosition(Math.round(cx), cy);
  sprite.setScale(s);
  sprite.setFlipX(facingLeft !== (item.facing === 'left'));
  sprite.setVisible(true);

  const left = cx - (f.texW * s) / 2;
  const top = cy - (f.texH * s) / 2;
  overlay.lineStyle(1, 0xff5bd0, 0.85);
  overlay.strokeRect(
    Math.round(left + f.bbox.x * s),
    Math.round(top + f.bbox.y * s),
    Math.round(f.bbox.w * s),
    Math.round(f.bbox.h * s),
  );

  label.setText(
    [
      `${item.label}  [${item.id}]`,
      `icon: ${item.frames[0].texW}x${item.frames[0].texH}  drink: ${
        item.hasDrink ? item.frames.length - 1 + ' frames' : 'none (uses ' + item.drinkAction + ')'
      }`,
      `facing ${item.facing}  scale ${item.scale}  preview ${s.toFixed(2)}x`,
      'magenta: opaque bbox   cyan: centre / ground line',
      ...item.notes.map((n) => 'note: ' + n),
    ].join('\n'),
  );
}
