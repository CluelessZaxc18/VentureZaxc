import layoutJson from '../../config/hud_layout.json';

/**
 * HUD layout: default positions come from `config/hud_layout.json`, measured from
 * `Default Buttons.png` (1056x624) and stored as percentages of `#hud-inner`.
 * Live values are normalized 0..1 so they scale with the viewport. Only positions
 * and opacity are persisted; nothing else about the game is.
 */

export type HudButtonId =
  | 'back'
  | 'settings'
  | 'left'
  | 'right'
  | 'healing_potion'
  | 'stamina_potion'
  | 'dash'
  | 'jump'
  | 'attack'
  | 'skill_1'
  | 'skill_2'
  | 'skill_3';

export type SlotId = '1' | '2';

export interface Placement {
  x: number;
  y: number;
}

export interface SlotData {
  opacity: number;
  buttons: Record<string, Placement>;
}

interface LayoutCfg {
  opacity: number;
  minOpacity: number;
  reference: { w: number; h: number };
  buttons: Record<string, Placement>;
}

const CFG = layoutJson as unknown as LayoutCfg;
const STORAGE_KEY = 'vz.hud.layout.v1';

export const HUD_IDS: HudButtonId[] = [
  'back',
  'settings',
  'left',
  'right',
  'healing_potion',
  'stamina_potion',
  'dash',
  'jump',
  'attack',
  'skill_1',
  'skill_2',
  'skill_3',
];

export function isHudButtonId(id: string): id is HudButtonId {
  return (HUD_IDS as string[]).includes(id);
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function clampOpacity(v: number): number {
  return Math.min(1, Math.max(CFG.minOpacity, v));
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function defaultPlacements(): Record<string, Placement> {
  const out: Record<string, Placement> = {};
  for (const id of HUD_IDS) {
    const p = CFG.buttons[id];
    out[id] = p ? { x: clamp01(p.x / 100), y: clamp01(p.y / 100) } : { x: 0.5, y: 0.5 };
  }
  return out;
}

const DEFAULT_PLACEMENT = defaultPlacements();

function clonePlacements(src: Record<string, Placement> = DEFAULT_PLACEMENT): Record<string, Placement> {
  const out: Record<string, Placement> = {};
  for (const id of HUD_IDS) {
    const p = src[id] ?? DEFAULT_PLACEMENT[id];
    out[id] = { x: clamp01(p.x), y: clamp01(p.y) };
  }
  return out;
}

class HudLayout {
  /** True while the settings modal is open and buttons are drag handles. */
  editing = false;

  private container: HTMLElement | null = null;
  private els = new Map<HudButtonId, HTMLElement>();
  private place: Record<string, Placement> = clonePlacements();
  private opacityValue = clampOpacity(num(CFG.opacity, 1));
  private slots: Partial<Record<SlotId, SlotData>> = {};
  private last: SlotId | null = null;
  private drag: { id: HudButtonId; el: HTMLElement; pointerId: number; dx: number; dy: number } | null = null;

  constructor() {
    this.restore();
  }

  attach(container: HTMLElement): void {
    this.container = container;
    this.setOpacity(this.opacityValue);
    this.applyAll();
    this.reclamp();
  }

  register(id: HudButtonId, el: HTMLElement): void {
    this.els.set(id, el);
    this.applyPlacement(id);
    this.bindDrag(id, el);
  }

  getOpacity(): number {
    return this.opacityValue;
  }

  getMinOpacity(): number {
    return CFG.minOpacity;
  }

  setOpacity(v: number): void {
    this.opacityValue = clampOpacity(v);
    this.container?.style.setProperty('--hud-opacity', this.opacityValue.toFixed(3));
  }

  setEditing(on: boolean): void {
    this.editing = on;
    this.container?.classList.toggle('layout-editing', on);
    if (!on && this.drag) {
      this.drag.el.classList.remove('vz-dragging');
      this.drag = null;
    }
  }

  hasSlot(slot: SlotId): boolean {
    return this.slots[slot] !== undefined;
  }

  /** Writes the current layout into a slot and makes it the one restored on launch. */
  save(slot: SlotId): boolean {
    this.slots[slot] = this.snapshot();
    this.last = slot;
    return this.persist();
  }

  /** Applies a saved slot to the live HUD. Returns false when the slot is empty. */
  load(slot: SlotId): boolean {
    const data = this.slots[slot];
    if (!data) return false;
    this.place = clonePlacements(data.buttons);
    this.setOpacity(data.opacity);
    this.last = slot;
    this.applyAll();
    this.reclamp();
    this.persist();
    return true;
  }

  /** Restores the positions measured from `Default Buttons.png`. Slots are kept. */
  reset(): void {
    this.place = clonePlacements();
    this.setOpacity(clampOpacity(num(CFG.opacity, 1)));
    this.last = null;
    this.applyAll();
    this.reclamp();
    this.persist();
  }

  /** Re-clamps every button so resizing cannot leave one off-screen. */
  reclamp(): void {
    for (const id of HUD_IDS) {
      if (!this.els.has(id)) continue;
      const p = this.place[id] ?? DEFAULT_PLACEMENT[id];
      const b = this.bounds(id);
      this.place[id] = {
        x: Math.min(b.maxX, Math.max(b.minX, p.x)),
        y: Math.min(b.maxY, Math.max(b.minY, p.y)),
      };
      this.applyPlacement(id);
    }
  }

  private applyAll(): void {
    for (const id of HUD_IDS) this.applyPlacement(id);
  }

  private applyPlacement(id: HudButtonId): void {
    const el = this.els.get(id);
    if (!el) return;
    const p = this.place[id] ?? DEFAULT_PLACEMENT[id];
    el.style.setProperty('--lx', (p.x * 100).toFixed(3) + '%');
    el.style.setProperty('--ly', (p.y * 100).toFixed(3) + '%');
  }

  private bounds(id: HudButtonId): { minX: number; maxX: number; minY: number; maxY: number } {
    const el = this.els.get(id);
    const c = this.container?.getBoundingClientRect();
    const bw = el?.offsetWidth ?? 0;
    const bh = el?.offsetHeight ?? 0;
    if (!c || c.width <= 0 || c.height <= 0) {
      return { minX: 0, maxX: 1, minY: 0, maxY: 1 };
    }
    const hx = Math.min(0.5, bw / 2 / c.width);
    const hy = Math.min(0.5, bh / 2 / c.height);
    return { minX: hx, maxX: 1 - hx, minY: hy, maxY: 1 - hy };
  }

  private setPlace(id: HudButtonId, x: number, y: number): void {
    const b = this.bounds(id);
    this.place[id] = {
      x: Math.min(b.maxX, Math.max(b.minX, x)),
      y: Math.min(b.maxY, Math.max(b.minY, y)),
    };
    this.applyPlacement(id);
  }

  private bindDrag(id: HudButtonId, el: HTMLElement): void {
    el.addEventListener('pointerdown', (e) => {
      if (!this.editing) return;
      e.preventDefault();
      e.stopPropagation();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      const r = el.getBoundingClientRect();
      this.drag = {
        id,
        el,
        pointerId: e.pointerId,
        dx: e.clientX - (r.left + r.width / 2),
        dy: e.clientY - (r.top + r.height / 2),
      };
      el.classList.add('vz-dragging');
    });
    el.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== id || d.pointerId !== e.pointerId) return;
      const c = this.container?.getBoundingClientRect();
      if (!c || c.width <= 0 || c.height <= 0) return;
      e.preventDefault();
      this.setPlace(id, (e.clientX - d.dx - c.left) / c.width, (e.clientY - d.dy - c.top) / c.height);
    });
    const end = (e: PointerEvent): void => {
      const d = this.drag;
      if (!d || d.id !== id || d.pointerId !== e.pointerId) return;
      d.el.classList.remove('vz-dragging');
      this.drag = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  private snapshot(): SlotData {
    return { opacity: this.opacityValue, buttons: clonePlacements(this.place) };
  }

  private restore(): void {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== 'object') return;
    const store = parsed as { slots?: unknown; last?: unknown };
    const slots = store.slots && typeof store.slots === 'object' ? (store.slots as Record<string, unknown>) : {};
    this.slots['1'] = sanitizeSlot(slots['1']) ?? undefined;
    this.slots['2'] = sanitizeSlot(slots['2']) ?? undefined;
    this.last = store.last === '1' || store.last === '2' ? store.last : null;
    const active = this.last ? this.slots[this.last] : undefined;
    if (active) {
      this.place = clonePlacements(active.buttons);
      this.opacityValue = active.opacity;
    }
  }

  private persist(): boolean {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ slots: this.slots, last: this.last }));
      return true;
    } catch {
      return false;
    }
  }
}

function sanitizeSlot(raw: unknown): SlotData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { opacity?: unknown; buttons?: unknown };
  if (!obj.buttons || typeof obj.buttons !== 'object') return null;
  const src = obj.buttons as Record<string, unknown>;
  const buttons: Record<string, Placement> = {};
  for (const id of HUD_IDS) {
    const p = src[id] as Placement | undefined;
    const def = DEFAULT_PLACEMENT[id];
    const x = p && typeof p === 'object' ? num(p.x, def.x) : def.x;
    const y = p && typeof p === 'object' ? num(p.y, def.y) : def.y;
    buttons[id] = { x: clamp01(x), y: clamp01(y) };
  }
  return { opacity: clampOpacity(num(obj.opacity, CFG.opacity)), buttons };
}

export const hudLayout = new HudLayout();
