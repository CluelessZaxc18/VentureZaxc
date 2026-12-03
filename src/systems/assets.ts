import Phaser from 'phaser';

export interface ManifestFile {
  src: string;
  w: number;
  h: number;
  /** Pixels from the bottom of the frame to the ground contact row (frames.json anchor). */
  anchorBottom?: number;
  /** Body centre column inside the frame (frames.json anchor). */
  anchorX?: number;
}

export interface ManifestAction {
  id: string;
  label: string;
  weapon: string | null;
  action: string;
  source: 'frames' | 'sheet' | 'atlas';
  files: ManifestFile[];
  frameSize: [number, number];
  columns: number;
  rows: number;
  frameCount: number;
  fps: number;
  loop: boolean;
  needsConfirmation: boolean;
  align: 'action' | 'frame';
  facing: 'right' | 'left';
  scale: number;
  offsetX: number;
  offsetY: number;
  atlas?: { image: string; frames: { name: string; x: number; y: number; w: number; h: number }[] };
}

export interface ManifestItemFrame {
  src: string;
  w: number;
  h: number;
  bbox: { x: number; y: number; w: number; h: number };
}

export interface ManifestItem {
  id: string;
  name: string;
  source: string[];
  /** Direction the icon art faces. */
  facing: 'right' | 'left';
  /** Extra multiplier applied on top of the measured size. */
  scale: number;
  icon: ManifestItemFrame;
  /** Frames measured from `Item/`; null when the folder ships only an icon. */
  drink: { count: number; frames: (ManifestItemFrame & { frame: number })[] } | null;
  /** Player action that owns the drinking animation. */
  drinkAction: string;
  notes: string[];
}

export interface ManifestBackground {
  id: string;
  index: number;
  src: string;
  w: number;
  h: number;
}

export interface Manifest {
  version: number;
  generatedAt: string;
  base: string;
  actions: ManifestAction[];
  backgrounds: ManifestBackground[];
  logo: { src: string; w: number; h: number } | null;
  icons: { src: string; sizes: string; w: number; h: number }[];
  /** Standalone weapon projectiles (e.g. `bow_projectile`), outside the action sheets. */
  projectiles?: { id: string; weapon: string | null; src: string; w: number; h: number }[];
  /** Potion items (`tools/prepare-item-assets.mjs`): icon + optional drink frames. */
  items?: ManifestItem[];
  unmapped: { src: string; source: string; w: number; h: number; reason: string }[];
  warnings: string[];
}

export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FrameInfo {
  key: string;
  frame?: string;
  texW: number;
  texH: number;
  bbox: BBox;
  /** Gap from the texture bottom to the ground contact row. */
  groundGap: number;
  anchorX?: number;
}

export interface ActionRuntime extends ManifestAction {
  frames: FrameInfo[];
  refBottom: number;
}

declare global {
  interface Window {
    __VZ_MANIFEST__?: Manifest;
  }
}

export async function loadManifest(): Promise<Manifest> {
  if (window.__VZ_MANIFEST__) return window.__VZ_MANIFEST__;
  const res = await fetch('assets/manifest.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('manifest missing: run npm run assets');
  return (await res.json()) as Manifest;
}

export function actionFrameKey(id: string, i: number): string {
  return 'act:' + id + ':' + i;
}

export function sheetKey(id: string): string {
  return 'act:' + id;
}

export function roomKey(index: number): string {
  return 'room:' + index;
}

export function projectileKey(id: string): string {
  return 'vz:proj:' + id;
}

export function actionFiles(a: ManifestAction): { key: string; url: string }[] {
  if (a.source === 'frames') return a.files.map((f, i) => ({ key: actionFrameKey(a.id, i), url: f.src }));
  return [{ key: sheetKey(a.id), url: a.files[0]?.src ?? a.atlas?.image ?? '' }];
}

export function allActionFiles(m: Manifest): { key: string; url: string }[] {
  const out: { key: string; url: string }[] = [];
  for (const a of m.actions) out.push(...actionFiles(a));
  for (const p of m.projectiles ?? []) out.push({ key: projectileKey(p.id), url: p.src });
  return out.filter((f) => f.url);
}

export function ensureImages(scene: Phaser.Scene, items: { key: string; url: string }[]): Promise<void> {
  const missing = items.filter((i) => i.url && !scene.textures.exists(i.key));
  if (!missing.length) return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      scene.load.off(Phaser.Loader.Events.COMPLETE, finish);
      resolve();
    };
    for (const m of missing) scene.load.image(m.key, m.url);
    scene.load.once(Phaser.Loader.Events.COMPLETE, finish);
    scene.load.start();
  });
}

function alphaBBox(img: HTMLImageElement | HTMLCanvasElement, sx: number, sy: number, sw: number, sh: number): BBox {
  const c = document.createElement('canvas');
  c.width = Math.max(1, sw);
  c.height = Math.max(1, sh);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { x: 0, y: 0, w: sw, h: sh };
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, sw, sh).data;
  } catch {
    return { x: 0, y: 0, w: sw, h: sh };
  }
  let x0 = sw, y0 = sh, x1 = -1, y1 = -1;
  for (let y = 0; y < sh; y++) {
    let i = (y * sw) * 4 + 3;
    for (let x = 0; x < sw; x++, i += 4) {
      if (data[i] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return { x: 0, y: 0, w: sw, h: sh };
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function median(nums: number[]): number {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

export function buildActions(scene: Phaser.Scene, manifest: Manifest): ActionRuntime[] {
  const out: ActionRuntime[] = [];
  for (const a of manifest.actions) {
    const frames: FrameInfo[] = [];
    if (a.source === 'frames') {
      a.files.forEach((f, i) => {
        const key = actionFrameKey(a.id, i);
        if (!scene.textures.exists(key)) return;
        const tex = scene.textures.get(key);
        const img = tex.getSourceImage() as HTMLImageElement;
        const bbox = alphaBBox(img, 0, 0, f.w, f.h);
        const groundGap = Number.isFinite(f.anchorBottom) ? (f.anchorBottom as number) : f.h - (bbox.y + bbox.h);
        frames.push({ key, texW: f.w, texH: f.h, bbox, groundGap, anchorX: f.anchorX });
      });
    } else {
      const key = sheetKey(a.id);
      if (!scene.textures.exists(key)) continue;
      const tex = scene.textures.get(key);
      const img = tex.getSourceImage() as HTMLImageElement;
      if (a.source === 'sheet') {
        const fw = a.frameSize[0];
        const fh = a.frameSize[1];
        const cols = Math.max(1, a.columns);
        const count = Math.min(a.frameCount, Math.max(1, Math.floor(img.width / fw) * Math.max(1, Math.floor(img.height / fh))));
        for (let i = 0; i < count; i++) {
          const name = 'f' + i;
          if (!tex.has(name)) tex.add(name, 0, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh);
          const bbox = alphaBBox(img, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh);
          frames.push({ key, frame: name, texW: fw, texH: fh, bbox, groundGap: fh - (bbox.y + bbox.h) });
        }
      } else if (a.atlas) {
        for (const fr of a.atlas.frames) {
          if (!tex.has(fr.name)) tex.add(fr.name, 0, fr.x, fr.y, fr.w, fr.h);
          const bbox = alphaBBox(img, fr.x, fr.y, fr.w, fr.h);
          frames.push({ key, frame: fr.name, texW: fr.w, texH: fr.h, bbox, groundGap: fr.h - (bbox.y + bbox.h) });
        }
      }
    }
    if (!frames.length) continue;
    const bottoms = frames.map((f) => f.groundGap);
    const uniform = frames.every((f) => f.texW === frames[0].texW && f.texH === frames[0].texH);
    const anchored = a.files.some((f) => Number.isFinite(f.anchorBottom));
    const refBottom = a.align === 'frame' || anchored ? -1 : uniform ? Math.min(...bottoms) : median(bottoms);
    out.push({ ...a, frames, refBottom });
  }
  return out;
}

export interface BodyMetrics {
  bodyW: number;
  bodyH: number;
  charHeight: number;
  neutral: FrameInfo | null;
  source: ActionRuntime | null;
}

export function bodyMetrics(actions: ActionRuntime[], charScale: number): BodyMetrics {
  const run = actions.find((a) => a.action === 'run') ?? actions.find((a) => a.action === 'idle') ?? actions[0];
  if (!run || !run.frames.length) return { bodyW: 34, bodyH: 92, charHeight: 120, neutral: null, source: null };
  const neutral = run.frames.reduce((best, f) => (f.bbox.w < best.bbox.w ? f : best), run.frames[0]);
  const h = neutral.bbox.h * charScale;
  const w = neutral.bbox.w * charScale;
  return {
    bodyW: Math.max(12, w * 0.35),
    bodyH: Math.max(40, h * 0.75),
    charHeight: h,
    neutral,
    source: run,
  };
}

export function findAction(actions: ActionRuntime[], weapon: string, action: string): ActionRuntime | undefined {
  return actions.find((a) => a.weapon === weapon && a.action === action) ?? actions.find((a) => !a.weapon && a.action === action);
}

export function findGeneric(actions: ActionRuntime[], action: string): ActionRuntime | undefined {
  return actions.find((a) => !a.weapon && a.action === action) ?? actions.find((a) => a.action === action);
}
