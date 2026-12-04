import Phaser from 'phaser';
import roomsJson from '../../config/rooms.json';
import { tuning } from '../config/tuning';
import { ensureImages, roomKey, type Manifest, type ManifestBackground } from './assets';
import { VIEW_W, VIEW_H } from './viewport';

interface RoomOverride {
  groundY?: number;
  groundOffset?: number;
  walls?: { left?: boolean | 'auto'; right?: boolean | 'auto' };
}

interface RoomsFile {
  defaults: {
    groundFallback: number;
    groundOffset: number;
    overscan: number;
    walls: { left: boolean | 'auto'; right: boolean | 'auto' };
  };
  rooms: Record<string, RoomOverride>;
}

const cfg = roomsJson as unknown as RoomsFile;


export class RoomManager {
  index = 0;
  groundY = 432;
  private scene: Phaser.Scene;
  private manifest: Manifest;
  private bg: Phaser.GameObjects.Image | null = null;
  private light: Phaser.GameObjects.Image | null = null;
  private ambient: { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; phase: number }[] = [];
  private loaded = new Set<number>();
  private groundCache = new Map<string, number>();
  private queue: Promise<void> = Promise.resolve();
  private time = 0;
  /** Visible world width; wider than 960 on screens that are not 16:9. */
  private viewWidth = VIEW_W;
  /** World y of the current background image's centre (ground-anchored). */
  private bgBaseY = VIEW_H / 2;
  /** World y where the current art's ground row is painted (diagnostics). */
  paintedGroundY = 0;

  constructor(scene: Phaser.Scene, manifest: Manifest) {
    this.scene = scene;
    this.manifest = manifest;
    this.createAmbient();
  }

  get rooms(): ManifestBackground[] {
    return this.manifest.backgrounds;
  }

  get count(): number {
    return this.manifest.backgrounds.length;
  }

  get current(): ManifestBackground | null {
    return this.manifest.backgrounds[this.index] ?? null;
  }

  private overrideFor(bg: ManifestBackground | null): RoomOverride {
    if (!bg) return {};
    return cfg.rooms[bg.id] ?? cfg.rooms[String(bg.index)] ?? {};
  }

  private overscan(): number {
    return cfg.defaults.overscan ?? 1.06;
  }

  /**
   * Cover scale for the current view: the art must at least fill the visible
   * world rect, so a wider screen shows more of it instead of exposing the
   * room's edge.
   */
  private coverScale(bg: ManifestBackground): number {
    return Math.max(this.viewWidth / bg.w, VIEW_H / bg.h) * this.overscan();
  }

  /** Cover scale of the reference 16:9 view (the framing the rooms were tuned in). */
  private designScale(bg: ManifestBackground): number {
    return Math.max(VIEW_W / bg.w, VIEW_H / bg.h) * this.overscan();
  }

  private groundOffsetOf(ov: RoomOverride): number {
    return ov.groundOffset ?? cfg.defaults.groundOffset ?? -4;
  }

  /** The camera zoomed further out or in, so the cached background is too small. */
  setViewWidth(width: number): void {
    const next = Math.max(VIEW_W, Math.round(width));
    if (next === this.viewWidth) return;
    this.viewWidth = next;
    this.refresh();
  }

  /** Re-bakes the current background at the current view width (window resize). */
  refresh(): void {
    if (!this.bg) return;
    this.bg.destroy();
    this.bg = null;
    this.light?.destroy();
    this.light = null;
    for (const i of [...this.loaded]) this.scene.textures.remove(this.displayKey(i));
    if (this.scene.textures.exists(roomKey(this.index))) this.build(this.index);
  }

  private ensure(i: number): Promise<void> {
    if (i < 0 || i >= this.manifest.backgrounds.length) return Promise.resolve();
    this.queue = this.queue.then(async () => {
      if (this.loaded.has(i)) return;
      const bg = this.manifest.backgrounds[i];
      await ensureImages(this.scene, [{ key: roomKey(i), url: bg.src }]);
      this.loaded.add(i);
    });
    return this.queue;
  }

  private displayKey(i: number): string {
    return 'roombg:' + i;
  }

  private buildDisplay(i: number): string {
    const key = this.displayKey(i);
    if (this.scene.textures.exists(key)) return key;
    const bg = this.manifest.backgrounds[i];
    const src = this.scene.textures.get(roomKey(i)).getSourceImage() as HTMLImageElement;
    const scale = this.coverScale(bg);
    const cw = Math.max(1, Math.ceil(bg.w * scale));
    const ch = Math.max(1, Math.ceil(bg.h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, 0, 0, cw, ch);
    }
    this.scene.textures.addCanvas(key, canvas);
    return key;
  }

  private detectGroundRow(bg: ManifestBackground, index: number): number {
    const cached = this.groundCache.get(bg.id);
    if (cached !== undefined) return cached;
    let row = Math.floor(bg.h * (cfg.defaults.groundFallback ?? 0.81));
    try {
      const img = this.scene.textures.get(roomKey(index)).getSourceImage() as HTMLImageElement;
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const { data } = ctx.getImageData(0, 0, img.width, img.height);
        const x0 = Math.floor(img.width * 0.2);
        const x1 = Math.floor(img.width * 0.8);
        const yStart = Math.floor(img.height * 0.55);
        const yEnd = img.height - 1;
        const means = new Float32Array(img.height);
        for (let y = yStart; y < yEnd; y++) {
          let sum = 0, n = 0;
          for (let x = x0; x < x1; x += 3) {
            const i = (y * img.width + x) * 4;
            sum += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
            n++;
          }
          means[y] = n ? sum / n : 0;
        }
        let bestDrop = 0;
        let bestY = -1;
        for (let y = yStart; y < yEnd - 4; y++) {
          const drop = means[y] - means[y + 4];
          if (drop > bestDrop) {
            bestDrop = drop;
            bestY = y + 4;
          }
        }
        if (bestDrop > 7 && bestY > 0) row = bestY;
      }
    } catch {
      /* fallback */
    }
    this.groundCache.set(bg.id, row);
    return row;
  }

  private computeGroundY(bg: ManifestBackground, index: number): number {
    const ov = this.overrideFor(bg);
    if (typeof ov.groundY === 'number') return ov.groundY;
    const row = this.detectGroundRow(bg, index);
    const scale = this.coverScale(bg);
    const offsetY = (VIEW_H - bg.h * scale) / 2;
    return Math.round(offsetY + row * scale + this.groundOffsetOf(ov));
  }

  /**
   * Places the baked art so its ground row is painted exactly on `groundY` at
   * every view width.
   *
   * A wider view grows the cover scale, and centring the taller baked image
   * moved the painted floor down with it: at 16:9 the row landed on the room's
   * `groundY`, on a 2340x1080 phone it sat up to ~72 world units lower, so the
   * characters (which correctly stand on `groundY`) looked like they floated.
   * The row is derived from the room's configured ground line mapped at the
   * reference 16:9 scale, so the desktop framing is unchanged (the shift there
   * is exactly zero) and the floor no longer scales away from the feet.
   */
  private computeBgBaseY(bg: ManifestBackground, index: number, groundY: number): number {
    const ov = this.overrideFor(bg);
    const scale = this.coverScale(bg);
    const offset = this.groundOffsetOf(ov);
    const design = this.designScale(bg);
    const row =
      typeof ov.groundY === 'number'
        ? (groundY - (VIEW_H - bg.h * design) / 2 - offset) / design
        : this.detectGroundRow(bg, index);
    const top = groundY - row * scale - offset;
    const baseY = top + (bg.h * scale) / 2;
    this.paintedGroundY = top + row * scale + offset;
    return baseY;
  }

  private createAmbient(): void {
    // Motes share the `vz:dust` texture, so all of them batch into one draw call
    // instead of one Shape draw per mote.
    for (let i = 0; i < 14; i++) {
      const size = 1 + Math.floor(Math.random() * 3);
      const img = this.scene.add
        .image(0, 0, 'vz:dust')
        .setDisplaySize(size, size)
        .setTint(0xf2f7ff)
        .setAlpha(0.25)
        .setDepth(-12);
      this.ambient.push({ img, x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, vx: 0, vy: 0, phase: Math.random() * 10 });
    }
  }

  private build(index: number): void {
    const bg = this.manifest.backgrounds[index];
    if (!bg) return;
    const key = this.buildDisplay(index);
    this.bg?.destroy();
    this.light?.destroy();
    this.bg = this.scene.add.image(VIEW_W / 2, VIEW_H / 2, key).setDepth(-20);
    this.light = this.scene.add
      .image(VIEW_W / 2, 250, 'vz:light')
      .setDepth(-16)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.05)
      .setScale(4.2);
    this.groundY = this.computeGroundY(bg, index);
    this.bgBaseY = this.computeBgBaseY(bg, index, this.groundY);
    this.bg.setY(Math.round(this.bgBaseY));
  }

  private releaseExcept(keep: Set<number>): void {
    for (const i of [...this.loaded]) {
      if (keep.has(i)) continue;
      this.scene.textures.remove(roomKey(i));
      this.scene.textures.remove(this.displayKey(i));
      this.loaded.delete(i);
    }
  }

  async start(index = 0): Promise<void> {
    await this.ensure(index);
    await this.ensure(index + 1);
    this.index = index;
    this.build(index);
    void this.ensure(index - 1);
  }

  async enter(index: number): Promise<void> {
    await this.ensure(index);
    this.index = index;
    this.build(index);
    this.releaseExcept(new Set([index - 1, index, index + 1]));
    void this.ensure(index + 1);
    void this.ensure(index - 1);
  }

  update(dt: number, playerX: number): void {
    this.time += dt;
    const strength = tuning.reduceMotion || !tuning.bgEffects ? 0 : Math.max(0, tuning.bgStrength);
    const t = this.time;
    if (this.bg) {
      const sway = Math.sin((t / 20) * Math.PI * 2) * 8 * strength;
      const para = Phaser.Math.Clamp((playerX - VIEW_W / 2) / (VIEW_W / 2), -1, 1) * 12 * strength;
      this.bg.x = Math.round(VIEW_W / 2 + sway + para);
      this.bg.y = Math.round(this.bgBaseY);
    }
    if (this.light) {
      this.light.visible = strength > 0.01;
      this.light.x = Math.round(VIEW_W / 2 + Math.sin(t * 0.21) * 190 * strength);
      this.light.y = Math.round(250 + Math.sin(t * 0.13) * 55 * strength);
      this.light.setAlpha(0.05 * strength);
    }
    const wind = Math.sin(t * 0.13) * 10 + Math.sin(t * 0.071) * 6;
    for (const p of this.ambient) {
      if (strength <= 0.01) {
        p.img.setVisible(false);
        continue;
      }
      p.img.setVisible(true);
      p.vx += (wind - p.vx) * Math.min(1, dt * 0.5);
      p.x += p.vx * dt * 2.2;
      p.y += Math.sin(t * 0.6 + p.phase) * dt * 5;
      if (p.x < -8) p.x = this.viewWidth + 8;
      if (p.x > this.viewWidth + 8) p.x = -8;
      if (p.y < -8) p.y = VIEW_H + 8;
      if (p.y > VIEW_H + 8) p.y = -8;
      p.img.setPosition(Math.round(p.x), Math.round(p.y));
      p.img.setAlpha(0.18 + 0.14 * strength);
    }
  }

  wallLeft(): boolean {
    const ov = this.overrideFor(this.current);
    const w = ov.walls?.left ?? cfg.defaults.walls.left;
    if (w === 'auto' || w === undefined) return this.index === 0;
    return w;
  }

  wallRight(): boolean {
    const ov = this.overrideFor(this.current);
    const w = ov.walls?.right ?? cfg.defaults.walls.right;
    if (w === 'auto' || w === undefined) return this.index === this.count - 1;
    return w;
  }
}
