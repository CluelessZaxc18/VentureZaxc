import Phaser from 'phaser';
import { resolvePower } from './powerConfig';
import type { EnemyActionId, EnemyPowerKind, EnemyPowerType, EnemyRuntime } from './types';

const ACTION_ORDER: EnemyActionId[] = ['idle', 'run', 'attack', 'jump', 'die', 'powering_up', 'unfazed'];
const POWER_ORDER: EnemyPowerKind[] = ['charge', 'blast', 'projectile', 'impact'];

export interface EnemyInspectorItem {
  key: string;
  enemyId: string;
  label: string;
  action: EnemyActionId | null;
  /** Set for boss-power clips, null for the base actions. */
  powerKind: EnemyPowerKind | null;
  /** `body` clips are feet-aligned like actions; `effect` clips are centred. */
  powerType: EnemyPowerType | null;
  hitboxScale: number;
  fps: number;
  count: number;
  frames: { key: string; texW: number; texH: number; groundGap: number; bbox?: { x: number; y: number; w: number; h: number } }[];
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
        powerKind: null,
        powerType: null,
        hitboxScale: 1,
        fps: a.fps,
        count: a.frames.length,
        frames: a.frames,
        hurtbox: rt.hurtbox,
        scale: rt.scale,
        bodyH: rt.bodyH,
      });
    }
    for (const power of rt.powers) {
      const r = resolvePower(power.config);
      for (const kind of POWER_ORDER) {
        const clip = power.kinds[kind];
        if (!clip || !clip.frames.length) continue;
        items.push({
          key: `${rt.id}:${power.id}:${kind}`,
          enemyId: rt.id,
          label: `${rt.name} · ${power.id} ${kind}`,
          action: null,
          powerKind: kind,
          powerType: clip.type,
          hitboxScale: r.hitboxScale,
          fps: Math.round(clip.fps * 100) / 100,
          count: clip.frames.length,
          frames: clip.frames,
          hurtbox: rt.hurtbox,
          scale: rt.scale,
          bodyH: rt.bodyH,
        });
      }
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

  // Effect clips (projectile, impact) are drawn centred on their opaque box, like
  // the skill inspector; body clips (charge, blast) stay feet-aligned.
  if (item.powerType === 'effect') {
    const ef = item.frames[Math.floor(t * item.fps) % item.frames.length];
    const cy = 270;
    const es = Math.min(3.5, Math.max(1.2, item.scale * 1.8));
    sprite.setOrigin(0.5, 0.5);
    sprite.setTexture(ef.key);
    sprite.setPosition(Math.round(cx), cy);
    sprite.setScale(es);
    sprite.setFlipX(facingLeft && item.powerKind === 'projectile');
    sprite.setVisible(true);

    overlay.lineStyle(1, 0x7fe3ff, 0.7);
    overlay.lineBetween(cx - 12, cy, cx + 12, cy);
    overlay.lineBetween(cx, cy - 12, cx, cy + 12);
    const left = cx - (ef.texW * es) / 2;
    const top = cy - (ef.texH * es) / 2;
    const bb = ef.bbox ?? { x: 0, y: 0, w: ef.texW, h: ef.texH };
    overlay.lineStyle(1, 0xff5bd0, 0.8);
    overlay.strokeRect(Math.round(left + bb.x * es), Math.round(top + bb.y * es), Math.round(bb.w * es), Math.round(bb.h * es));
    if (item.powerKind === 'projectile') {
      const hw = Math.round(bb.w * es * item.hitboxScale);
      const hh = Math.round(bb.h * es * item.hitboxScale);
      overlay.lineStyle(1, 0x66ff99, 0.9);
      overlay.strokeRect(Math.round(left + (bb.x + bb.w / 2) * es - hw / 2), Math.round(top + (bb.y + bb.h / 2) * es - hh / 2), hw, hh);
    }
    label.setText(
      [
        `${item.label}  [${item.enemyId}]`,
        `frames: ${item.count}  fps: ${item.fps}  preview: ${ef.texW}x${ef.texH} @ ${es.toFixed(2)}x  runtime scale: ${item.scale.toFixed(2)}x`,
        `type: ${item.powerType}  (effect: centred on its opaque box)`,
        item.powerKind === 'projectile'
          ? `magenta: opaque bbox   green: derived hitbox (${Math.round(item.hitboxScale * 100)}%)`
          : 'magenta: opaque bbox',
      ].join('\n'),
    );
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
      item.powerType ? `type: ${item.powerType} (feet-aligned body pose)` : `hurtbox: x=${hb.x} y=${hb.y} w=${hb.w} h=${hb.h} (texture px, anchored at the feet)`,
      'orange: measured hurtbox   cyan: feet / ground line',
    ].join('\n'),
  );
}
