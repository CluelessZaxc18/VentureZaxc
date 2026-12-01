import Phaser from 'phaser';
import type { EnemyActionId, EnemyRuntime } from './types';

const ACTION_ORDER: EnemyActionId[] = ['idle', 'run', 'attack', 'jump', 'die'];

export interface EnemyInspectorItem {
  key: string;
  enemyId: string;
  label: string;
  action: EnemyActionId;
  fps: number;
  count: number;
  frames: { key: string; texW: number; texH: number; groundGap: number }[];
  hurtbox: { x: number; y: number; w: number; h: number };
  scale: number;
  bodyH: number;
}

export function buildEnemyInspectorItems(assets: Map<string, EnemyRuntime>): EnemyInspectorItem[] {
  const items: EnemyInspectorItem[] = [];
  for (const rt of assets.values()) {
    for (const action of ACTION_ORDER) {
      const a = rt.actions[action];
      if (!a || !a.frames.length) continue;
      items.push({
        key: `${rt.id}:${action}`,
        enemyId: rt.id,
        label: `${rt.name} · ${action}`,
        action,
        fps: a.fps,
        count: a.frames.length,
        frames: a.frames,
        hurtbox: rt.hurtbox,
        scale: rt.scale,
        bodyH: rt.bodyH,
      });
    }
  }
  return items;
}

export function renderEnemyInspectorFrame(
  item: EnemyInspectorItem,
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
    label.setText(item.label + ' — no frames mapped');
    return;
  }

  const idx = Math.floor(t * item.fps) % item.frames.length;
  const f = item.frames[idx];
  const s = Math.min(2.2, 320 / f.texW, 320 / f.texH);
  sprite.setOrigin(0.5, 1);
  sprite.setTexture(f.key);
  sprite.setPosition(Math.round(cx), Math.round(baseY + f.groundGap * s));
  sprite.setScale(s);
  sprite.setFlipX(facingLeft);
  sprite.setVisible(true);

  const hb = item.hurtbox;
  overlay.lineStyle(1, 0xffa64d, 0.95);
  overlay.strokeRect(
    Math.round(cx + hb.x * s),
    Math.round(baseY + hb.y * s),
    Math.round(hb.w * s),
    Math.round(hb.h * s),
  );

  label.setText(
    [
      `${item.label}  [${item.enemyId}]`,
      `frames: ${item.count}  fps: ${item.fps}  preview: ${f.texW}x${f.texH} @ ${s.toFixed(2)}x  runtime scale: ${item.scale.toFixed(2)}x`,
      `hurtbox: x=${hb.x} y=${hb.y} w=${hb.w} h=${hb.h} (texture px, anchored at the feet)`,
      'orange: measured hurtbox   cyan: feet / ground line',
    ].join('\n'),
  );
}
