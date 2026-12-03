import controlsJson from '../../config/controls.json';
import { tuning } from '../config/tuning';
import { SKILL_ICONS, SkillHudOverlay } from '../skills/ui';
import type { SkillId } from '../skills/types';
import { input, type Action } from '../systems/input';
import { bus } from '../systems/bus';
import type { Manifest } from '../systems/assets';
import { iconUrl } from '../items/assets';
import { AreaLockLabel } from './areaLock';
import { hudLayout, isHudButtonId } from './hudLayout';
import { SettingsModal } from './settingsModal';

interface BtnCfg {
  id: string;
  label: string;
  action: string;
  group: string;
  icon?: string;
  disabled?: boolean;
  /** Potion button: pressing it emits `item:use` instead of a gameplay input. */
  item?: string;
}

interface ControlsCfg {
  haptics: boolean;
  doubleTapDash: boolean;
  buttons: BtnCfg[];
}

const CFG = controlsJson as unknown as ControlsCfg;

const SVG_OPEN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">';
const ICONS: Record<string, string> = {
  left: `${SVG_OPEN}<path d="M15 4 7 12l8 8"/></svg>`,
  right: `${SVG_OPEN}<path d="M9 4l8 8-8 8"/></svg>`,
  jump: `${SVG_OPEN}<path d="M12 20V5M5 12l7-7 7 7"/></svg>`,
  dash: `${SVG_OPEN}<path d="M3 7h7M3 12h11M3 17h7M15 8l4 4-4 4"/></svg>`,
  attack: `${SVG_OPEN}<path d="M20 4l-1.2 4.6L11 16l-3-3 7.4-7.8L20 4z"/><path d="M4 13.5l6.5 6.5M8.5 15.5 3 21"/></svg>`,
  ...SKILL_ICONS,
};

// Pixel gear on a 16x16 grid: cardinal teeth, corner nubs, square hub hole.
// Drawn as rect runs so it stays crisp at every --btn size.
const GEAR_PATH =
  'M6 0h4v1h-4zM6 1h4v1h-4zM2 2h2v1h-2zM6 2h4v1h-4zM12 2h2v1h-2zM2 3h2v1h-2zM5 3h6v1h-6zM12 3h2v1h-2z' +
  'M2 4h12v1h-12zM2 5h12v1h-12zM1 6h4v1h-4zM11 6h4v1h-4zM1 7h4v1h-4zM11 7h4v1h-4zM1 8h4v1h-4zM11 8h4v1h-4z' +
  'M1 9h4v1h-4zM11 9h4v1h-4zM2 10h12v1h-12zM2 11h12v1h-12zM2 12h2v1h-2zM5 12h6v1h-6zM12 12h2v1h-2z' +
  'M2 13h2v1h-2zM6 13h4v1h-4zM12 13h2v1h-2zM6 14h4v1h-4zM6 15h4v1h-4z';
const GEAR_SVG = `<svg viewBox="0 0 16 16" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="${GEAR_PATH}"/></svg>`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

// In-game DOM: touch pads, skill cooldown HUD, room indicator, toast, rotate overlay.
// Settings contains the button-layout editor only; the Asset Inspector is URL-only.
export class UI {
  private hudEl: HTMLElement;
  private hudInner: HTMLElement;
  private roomEl: HTMLElement;
  private toastEl: HTMLElement;
  private rotateEl: HTMLElement;
  private btnList: { el: HTMLElement; cfg: BtnCfg }[] = [];
  private pointers = new Map<number, { el: HTMLElement; cfg: BtnCfg }>();
  private gameActive = false;
  private toastTimer = 0;
  private lastTap = new Map<string, number>();
  private skillHud = new SkillHudOverlay();
  private unsub: (() => void)[] = [];
  private settings: SettingsModal;
  private areaLock = new AreaLockLabel();
  private itemButtons = new Map<string, HTMLElement>();
  private itemBadges = new Map<string, HTMLElement>();
  private itemIconEls: HTMLImageElement[] = [];

  constructor() {
    this.hudEl = document.getElementById('hud')!;
    this.hudInner = document.getElementById('hud-inner')!;
    this.roomEl = document.getElementById('room')!;
    this.toastEl = document.getElementById('toast')!;
    this.rotateEl = document.getElementById('rotate')!;

    this.buildTouch();
    this.bindBack();
    this.buildSettings();
    this.bind();
    hudLayout.attach(this.hudInner);
    this.settings = new SettingsModal();
    this.updateRotate();
    this.sizeButtons();
  }

  private bind(): void {
    this.unsub.push(bus.on('weaponselect:show', () => this.setIdleMode()));
    this.unsub.push(bus.on('game:show', () => this.showGame()));
    this.unsub.push(bus.on('room', (d) => this.setRoom(d as { index: number; total: number })));
    this.unsub.push(this.areaLock.bind());
    this.unsub.push(bus.on('toast', (d) => this.toast(String(d))));
    this.unsub.push(bus.on('boot:error', (d) => this.toast('BOOT ERROR: ' + String(d))));
    this.unsub.push(bus.on('inspector:show', () => this.setInspectorMode(true)));
    this.unsub.push(bus.on('inspector:hide', () => this.setInspectorMode(false)));
    this.unsub.push(bus.on('manifest', (m) => this.applyItemIcons(m as Manifest)));
    this.unsub.push(bus.on('items:changed', (d) => this.setItemCounts(d as Record<string, number>)));
    this.skillHud.bind();

    window.addEventListener('resize', () => {
      this.updateRotate();
      this.sizeButtons();
    });
    window.addEventListener('orientationchange', () => {
      window.setTimeout(() => {
        this.updateRotate();
        this.sizeButtons();
      }, 250);
    });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  }

  private setIdleMode(): void {
    this.gameActive = false;
    this.hudEl.classList.add('hidden');
    this.roomEl.classList.remove('show');
    this.areaLock.hide();
    // Drop keys pressed on another screen so they do not fire on game start.
    input.releaseAll();
    input.endFrame();
  }

  private showGame(): void {
    this.gameActive = true;
    this.hudEl.classList.remove('hidden');
    this.roomEl.classList.toggle('show', tuning.showRoom);
  }

  private setInspectorMode(on: boolean): void {
    if (on) {
      this.hudEl.classList.add('hidden');
      this.roomEl.classList.remove('show');
      this.areaLock.hide();
    } else if (this.gameActive) {
      this.hudEl.classList.remove('hidden');
      this.roomEl.classList.toggle('show', tuning.showRoom);
    }
  }

  private setRoom(d: { index: number; total: number }): void {
    this.roomEl.textContent = `${d.index} / ${d.total}`;
    this.roomEl.classList.toggle('show', this.gameActive && tuning.showRoom);
  }

  private toast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), 1900);
  }

  private buildTouch(): void {
    const padMove = el('div', 'vz-pad vz-move');
    const padAct = el('div', 'vz-pad vz-act');
    this.hudInner.append(padMove, padAct);
    for (const b of CFG.buttons) {
      if (b.disabled) continue;
      const btn = el('div', 'vz-btn');
      btn.dataset.action = b.action;
      btn.dataset.group = b.group;
      btn.setAttribute('role', 'button');
      btn.setAttribute('aria-label', b.label || b.action);
      const face = el('span', 'vz-face');
      const glyph = el('span', 'vz-glyph');
      if (b.item) {
        // Potion buttons use the generated item icon, wired once the manifest
        // arrives (a data URI in the offline build).
        const img = document.createElement('img');
        img.className = 'vz-item-icon';
        img.alt = '';
        img.dataset.itemIcon = b.item;
        glyph.appendChild(img);
        this.itemIconEls.push(img);
      } else {
        glyph.innerHTML = ICONS[b.icon ?? b.action] ?? '';
      }
      face.append(glyph, el('span', 'vz-label', b.label));
      btn.appendChild(face);
      if (b.item) {
        const badge = el('span', 'vz-count', '0');
        badge.dataset.itemCount = b.item;
        btn.appendChild(badge);
        btn.classList.add('is-empty', 'vz-potion');
        this.itemButtons.set(b.item, btn);
        this.itemBadges.set(b.item, badge);
      }
      (b.group === 'move' ? padMove : padAct).appendChild(btn);
      if (b.id === 'skill_1' || b.id === 'skill_2' || b.id === 'skill_3') {
        this.skillHud.registerButton(b.id as SkillId, btn);
      }
      this.btnList.push({ el: btn, cfg: b });
      if (isHudButtonId(b.id)) hudLayout.register(b.id, btn);
      this.bindButton(btn, b);
    }
  }

  private bindBack(): void {
    const btn = document.getElementById('back-btn');
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      if (hudLayout.editing) return;
      e.preventDefault();
      e.stopPropagation();
      bus.emit('game:back');
    });
    hudLayout.register('back', btn);
  }

  private buildSettings(): void {
    const btn = el('div', 'vz-btn vz-settings');
    btn.dataset.action = 'settings';
    btn.setAttribute('role', 'button');
    btn.setAttribute('aria-label', 'Customize button layout');
    const face = el('span', 'vz-face');
    const glyph = el('span', 'vz-glyph');
    glyph.innerHTML = GEAR_SVG;
    face.appendChild(glyph);
    btn.appendChild(face);
    btn.addEventListener('pointerdown', (e) => {
      if (hudLayout.editing) return;
      e.preventDefault();
      e.stopPropagation();
      bus.emit('settings:open');
    });
    this.hudInner.appendChild(btn);
    hudLayout.register('settings', btn);
  }

  private sizeButtons(): void {
    const h = window.innerHeight;
    const w = window.innerWidth;
    const px = Math.round(Math.max(52, Math.min(94, h * 0.165, w * 0.095)));
    this.hudInner.style.setProperty('--btn', px + 'px');
    hudLayout.reclamp();
  }

  private bindButton(btn: HTMLElement, cfg: BtnCfg): void {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      this.pressPointer(e.pointerId, btn, cfg);
    });
    btn.addEventListener('pointermove', (e) => {
      const cur = this.pointers.get(e.pointerId);
      if (!cur || cur.cfg.item) return;
      const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const next = target?.closest('.vz-btn') as HTMLElement | null;
      if (!next || next === cur.el || next.classList.contains('disabled')) return;
      if (next.dataset.group !== cur.cfg.group) return;
      const found = this.btnList.find((b) => b.el === next);
      if (found) {
        this.releasePointer(e.pointerId);
        this.pressPointer(e.pointerId, found.el, found.cfg);
      }
    });
    const up = (e: PointerEvent) => {
      if (this.pointers.has(e.pointerId)) this.releasePointer(e.pointerId);
    };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
  }

  private pressPointer(id: number, btn: HTMLElement, cfg: BtnCfg): void {
    if (cfg.disabled || hudLayout.editing) return;
    // A potion is a one-shot use, not a held gameplay intent; the layout editor
    // returns above, so dragging never drinks.
    if (cfg.item) bus.emit('item:use', cfg.item);
    else input.press(cfg.action as Action);
    btn.classList.add('pressed');
    this.pointers.set(id, { el: btn, cfg });
    if (CFG.haptics) {
      try {
        navigator.vibrate?.(8);
      } catch {
        /* ignore */
      }
    }
    if (CFG.doubleTapDash && cfg.group === 'move' && cfg.action !== 'down') {
      const now = performance.now();
      const last = this.lastTap.get(cfg.action) ?? 0;
      this.lastTap.set(cfg.action, now);
      if (now - last < 260) {
        input.press('dash');
        window.setTimeout(() => input.release('dash'), 80);
      }
    }
  }

  private releasePointer(id: number): void {
    const p = this.pointers.get(id);
    if (!p) return;
    if (!p.cfg.item) input.release(p.cfg.action as Action);
    p.el.classList.remove('pressed');
    this.pointers.delete(id);
  }

  private applyItemIcons(manifest: Manifest): void {
    for (const img of this.itemIconEls) {
      const id = img.dataset.itemIcon;
      const url = id ? iconUrl(manifest, id) : null;
      if (url && img.getAttribute('src') !== url) img.src = url;
    }
  }

  /** Badge count + greyed button when the potion is empty. */
  private setItemCounts(counts: Record<string, number>): void {
    for (const [id, badge] of this.itemBadges) {
      const n = counts[id] ?? 0;
      badge.textContent = String(n);
      this.itemButtons.get(id)?.classList.toggle('is-empty', n <= 0);
    }
  }

  private updateRotate(): void {
    const portrait = window.innerHeight > window.innerWidth * 1.02 && Math.min(window.innerWidth, window.innerHeight) < 900;
    this.rotateEl.classList.toggle('show', portrait);
  }
}

export function applyManifestIcons(manifest: Manifest): void {
  const icon = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
  if (icon && manifest.icons[0]) icon.href = manifest.icons[0].src;
}
