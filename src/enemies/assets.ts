import Phaser from 'phaser';
import { enemiesConfig } from './config';
import { POWER_KIND_ORDER, powerFps } from './powerConfig';
import type {
  EnemiesManifest,
  EnemyActionId,
  EnemyActionRuntime,
  EnemyPowerClipRuntime,
  EnemyPowerKind,
  EnemyPowerRuntime,
  EnemyRuntime,
  EnemyFrameInfo,
  EnemyPowerFrameRuntime,
} from './types';

export function enemyFrameKey(enemyId: string, action: string, i: number): string {
  return 'enemy:' + enemyId + ':' + action + ':' + i;
}

/** Power frames get their own key space so they can never collide with actions. */
export function enemyPowerFrameKey(enemyId: string, powerId: string, kind: string, i: number): string {
  return 'enemy:' + enemyId + ':' + powerId + ':' + kind + ':' + i;
}

export async function loadEnemiesManifest(): Promise<EnemiesManifest | null> {
  const inline = (window as unknown as { __VZ_ENEMIES_MANIFEST__?: EnemiesManifest }).__VZ_ENEMIES_MANIFEST__;
  if (inline) return inline;
  try {
    const res = await fetch('assets/enemies_manifest.json', { cache: 'no-cache' });
    if (!res.ok) return null;
    return (await res.json()) as EnemiesManifest;
  } catch {
    return null;
  }
}

export function allEnemyFiles(m: EnemiesManifest | null): { key: string; url: string }[] {
  if (!m) return [];
  const out: { key: string; url: string }[] = [];
  for (const e of m.enemies) {
    for (const [action, group] of Object.entries(e.actions)) {
      if (!group) continue;
      group.frames.forEach((f, i) => out.push({ key: enemyFrameKey(e.id, action, i), url: f.src }));
    }
    for (const [powerId, power] of Object.entries(e.powers ?? {})) {
      for (const [kind, group] of Object.entries(power.kinds)) {
        if (!group) continue;
        group.frames.forEach((f, i) => out.push({ key: enemyPowerFrameKey(e.id, powerId, kind, i), url: f.src }));
      }
    }
  }
  return out;
}

/**
 * Runtime enemy assets. Scale matches the measured body height to
 * `playerBodyH * bodyHeightScale` (110% of the player's body by default).
 * Frame keys are created by BootScene from `allEnemyFiles`.
 */
export function buildEnemyAssets(
  scene: Phaser.Scene,
  manifest: EnemiesManifest | null,
  playerBodyH: number,
): Map<string, EnemyRuntime> {
  const out = new Map<string, EnemyRuntime>();
  if (!manifest) return out;
  for (const entry of manifest.enemies) {
    const cfg = enemiesConfig.enemies[entry.id] ?? {};
    const actions: Partial<Record<EnemyActionId, EnemyActionRuntime>> = {};
    for (const [action, group] of Object.entries(entry.actions)) {
      if (!group) continue;
      const frames: EnemyFrameInfo[] = [];
      group.frames.forEach((f, i) => {
        const key = enemyFrameKey(entry.id, action, i);
        if (!scene.textures.exists(key)) return;
        frames.push({ key, texW: f.w, texH: f.h, groundGap: f.groundGap });
      });
      if (frames.length) actions[action as EnemyActionId] = { frames, fps: group.fps, loop: group.loop };
    }

    // Boss powers: only the configured ones that actually mapped frames.
    const powers: EnemyPowerRuntime[] = [];
    for (const pcfg of cfg.powers ?? []) {
      const manifestPower = entry.powers?.[pcfg.id];
      if (!manifestPower) continue;
      const kinds: Partial<Record<EnemyPowerKind, EnemyPowerClipRuntime>> = {};
      for (const kind of POWER_KIND_ORDER) {
        const group = manifestPower.kinds[kind];
        if (!group) continue;
        const frames: EnemyPowerFrameRuntime[] = [];
        group.frames.forEach((f, i) => {
          const key = enemyPowerFrameKey(entry.id, pcfg.id, kind, i);
          if (!scene.textures.exists(key)) return;
          frames.push({ key, texW: f.w, texH: f.h, groundGap: f.groundGap, bbox: f.bbox });
        });
        if (!frames.length) continue;
        kinds[kind] = {
          kind,
          type: pcfg.kinds?.[kind]?.type ?? group.type,
          frames,
          fps: powerFps(kind, frames.length, pcfg),
          loop: kind === 'projectile',
        };
      }
      if (Object.keys(kinds).length) powers.push({ id: pcfg.id, config: pcfg, kinds });
    }

    // Mobs ship no idle art: stand the first run frame still and let the hover
    // bob supply the motion, so the brain always has an idle clip.
    if (!actions.idle && actions.run) {
      actions.idle = { frames: [actions.run.frames[0]], fps: 4, loop: true };
    }

    if (!Object.keys(actions).length) continue;
    const target = Math.max(8, playerBodyH * enemiesConfig.bodyHeightScale) * (cfg.scale ?? 1);
    const scale = Phaser.Math.Clamp(target / Math.max(1, entry.bodyH), 0.05, 4);
    out.set(entry.id, {
      id: entry.id,
      name: cfg.name ?? entry.name,
      bodyH: entry.bodyH,
      hurtbox: cfg.hurtbox ?? entry.hurtbox,
      actions,
      powers,
      scale,
      config: cfg,
    });
  }
  return out;
}
