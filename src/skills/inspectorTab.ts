import Phaser from 'phaser';
import type { ActionRuntime } from '../systems/assets';
import { skillsConfig } from './config';
import type { SkillId, SkillRuntimeAssets, SkillsManifest } from './types';

export interface SkillInspectorItem {
  key: string;
  skillId: SkillId;
  kind: 'cast' | 'projectile' | 'impact';
  label: string;
  fps: number;
  count: number;
  sizeText: string;
  scale: number;
  castAction?: ActionRuntime;
  frames?: { key: string; w: number; h: number; bbox: { x: number; y: number; w: number; h: number } }[];
  hitboxScale: number;
}

export function buildSkillInspectorItems(
  manifest: SkillsManifest | null,
  assets: Map<SkillId, SkillRuntimeAssets> | null,
): SkillInspectorItem[] {
  if (!manifest || !assets) return [];
  const items: SkillInspectorItem[] = [];
  for (const s of manifest.skills) {
    const rt = assets.get(s.id);
    const def = skillsConfig.skills[s.id];
    if (!rt || !def) continue;

    items.push({
      key: `${s.id}:cast`,
      skillId: s.id,
      kind: 'cast',
      label: `Skill ${s.number} · Cast`,
      fps: def.visuals.cast.fps || 18,
      count: s.cast.count,
      sizeText: `${s.cast.frames[0]?.w ?? 0}x${s.cast.frames[0]?.h ?? 0}`,
      scale: rt.castAction.scale,
      castAction: rt.castAction,
      hitboxScale: 1,
    });

    items.push({
      key: `${s.id}:projectile`,
      skillId: s.id,
      kind: 'projectile',
      label: `Skill ${s.number} · Projectile`,
      fps: def.visuals.projectile.fps || 24,
      count: s.projectile.count,
      sizeText: `${s.projectile.frames[0]?.w ?? 0}x${s.projectile.frames[0]?.h ?? 0}`,
      scale: rt.projectileScale,
      frames: rt.projectileFrames,
      hitboxScale: def.hitboxScale,
    });

    const dur = Math.max(0.08, def.visuals.impact.targetDuration || 0.3);
    const impFps = Math.round(Phaser.Math.Clamp(s.impact.count / dur, 24, 60) * (def.visuals.impact.impactSpeed || 1));
    items.push({
      key: `${s.id}:impact`,
      skillId: s.id,
      kind: 'impact',
      label: `Skill ${s.number} · Impact`,
      fps: impFps,
      count: s.impact.count,
      sizeText: `${s.impact.frames[0]?.w ?? 0}x${s.impact.frames[0]?.h ?? 0}`,
      scale: rt.impactScale,
      frames: rt.impactFrames,
      hitboxScale: 1,
    });
  }
  return items;
}

export function renderSkillInspectorFrame(
  item: SkillInspectorItem,
  t: number,
  facingLeft: boolean,
  cx: number,
  baseY: number,
  sprite: Phaser.GameObjects.Image,
  overlay: Phaser.GameObjects.Graphics,
  label: Phaser.GameObjects.Text,
): void {
  overlay.clear();
  overlay.lineStyle(1, 0x7fe3ff, 0.5);
  overlay.lineBetween(380, baseY, 940, baseY);

  if (item.kind === 'cast' && item.castAction && item.castAction.frames.length) {
    const a = item.castAction;
    const idx = Math.floor(t * item.fps) % a.frames.length;
    const f = a.frames[idx];
    const s = Math.min(1.6, 300 / f.texW, 300 / f.texH) * (a.scale || 1);
    const ref = a.refBottom < 0 ? f.groundGap : a.refBottom;
    sprite.setOrigin(0.5, 1);
    sprite.setTexture(f.key);
    sprite.setPosition(Math.round(cx), Math.round(baseY + ref * s));
    sprite.setScale(s);
    sprite.setFlipX(facingLeft);
    sprite.setVisible(true);

    const left = cx - (f.texW * s) / 2;
    const top = baseY + ref * s - f.texH * s;
    overlay.lineStyle(1, 0xff5bd0, 0.85);
    overlay.strokeRect(Math.round(left + f.bbox.x * s), Math.round(top + f.bbox.y * s), Math.round(f.bbox.w * s), Math.round(f.bbox.h * s));
    label.setText(`${item.label}  [${item.skillId}]\nframes: ${item.count}  fps: ${item.fps}  size: ${item.sizeText}  scale: ${item.scale}\nfacing: ${facingLeft ? 'left' : 'right'}  (feet aligned to cyan ground line)`);
    return;
  }

  const frames = item.frames ?? [];
  if (!frames.length) {
    sprite.setVisible(false);
    label.setText(`${item.label} — no frames mapped`);
    return;
  }
  const idx = Math.floor(t * item.fps) % frames.length;
  const f = frames[idx];
  const cy = 270;
  const s = Math.min(3.5, Math.max(1.2, item.scale * 1.8));
  sprite.setOrigin(0.5, 0.5);
  sprite.setTexture(f.key);
  sprite.setPosition(Math.round(cx), cy);
  sprite.setScale(s);
  sprite.setFlipX(item.kind === 'projectile' && facingLeft);
  sprite.setVisible(true);

  overlay.lineStyle(1, 0x7fe3ff, 0.7);
  overlay.lineBetween(cx - 12, cy, cx + 12, cy);
  overlay.lineBetween(cx, cy - 12, cx, cy + 12);

  const left = cx - (f.w * s) / 2;
  const top = cy - (f.h * s) / 2;
  overlay.lineStyle(1, 0xff5bd0, 0.8);
  overlay.strokeRect(Math.round(left + f.bbox.x * s), Math.round(top + f.bbox.y * s), Math.round(f.bbox.w * s), Math.round(f.bbox.h * s));

  if (item.kind === 'projectile') {
    const hw = Math.round(f.bbox.w * s * item.hitboxScale);
    const hh = Math.round(f.bbox.h * s * item.hitboxScale);
    overlay.lineStyle(1, 0x66ff99, 0.9);
    overlay.strokeRect(Math.round(cx - hw / 2), Math.round(cy - hh / 2), hw, hh);
  }

  label.setText(
    `${item.label}  [${item.skillId}]\nframes: ${item.count}  fps: ${item.fps}  size: ${f.w}x${f.h}  runtimeScale: ${item.scale} (preview ${s.toFixed(2)}x)\n${item.kind === 'projectile' ? 'magenta: opaque bbox   green: derived hitbox (' + Math.round(item.hitboxScale * 100) + '%)' : 'magenta: opaque bbox'}`,
  );
}
