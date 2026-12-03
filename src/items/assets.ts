import Phaser from 'phaser';
import type { Manifest, ManifestItem } from '../systems/assets';

/**
 * Potion item assets. Icons come from the `items` section of the main manifest
 * (written by `tools/prepare-item-assets.mjs`), so loading needs no extra JSON
 * file and the single-file bundler inlines them like projectiles.
 */

export interface ItemRuntime {
  id: string;
  name: string;
  iconKey: string;
  iconW: number;
  iconH: number;
  /** Opaque box inside the icon texture, used for sizing and the pickup centre. */
  bbox: { x: number; y: number; w: number; h: number };
  scale: number;
  facing: 'right' | 'left';
}

export function itemIconKey(id: string): string {
  return 'item:' + id + ':icon';
}

export function itemDrinkFrameKey(id: string, i: number): string {
  return 'item:' + id + ':drink:' + i;
}

export function allItemFiles(m: Manifest | null): { key: string; url: string }[] {
  const out: { key: string; url: string }[] = [];
  for (const item of m?.items ?? []) {
    out.push({ key: itemIconKey(item.id), url: item.icon.src });
    item.drink?.frames.forEach((f, i) => out.push({ key: itemDrinkFrameKey(item.id, i), url: f.src }));
  }
  return out;
}

export function buildItemAssets(scene: Phaser.Scene, m: Manifest | null): Map<string, ItemRuntime> {
  const out = new Map<string, ItemRuntime>();
  for (const item of m?.items ?? []) {
    const key = itemIconKey(item.id);
    if (!scene.textures.exists(key)) continue;
    out.set(item.id, {
      id: item.id,
      name: item.name,
      iconKey: key,
      iconW: item.icon.w,
      iconH: item.icon.h,
      bbox: item.icon.bbox,
      scale: item.scale,
      facing: item.facing,
    });
  }
  return out;
}

/** The potion icon as a DOM-friendly URL (manifest src, data URI in the single build). */
export function iconUrl(m: Manifest | null, id: string): string | null {
  const item: ManifestItem | undefined = m?.items?.find((i) => i.id === id);
  return item?.icon.src ?? null;
}
