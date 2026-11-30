import Phaser from 'phaser';
import controlsJson from '../../config/controls.json';
import weaponsJson from '../../config/weapons.json';
import { resetTuning, saveTuning, tuning, type Tuning, type WeaponId } from '../config/tuning';
import { buildSkillsDebugSection, SKILL_ICONS, SkillHudOverlay } from '../skills/ui';
import type { SkillId } from '../skills/types';
import { input, type Action } from '../systems/input';
import { bus } from '../systems/bus';
import type { Manifest } from '../systems/assets';

interface BtnCfg {
  id: string;
  label: string;
  action: string;
  group: string;
  icon?: string;
  disabled?: boolean;
}

interface ControlsCfg {
  haptics: boolean;
  doubleTapDash: boolean;
  buttons: BtnCfg[];
}

const CFG = controlsJson as unknown as ControlsCfg;
const WEAPONS = (weaponsJson as unknown as { weapons: Record<WeaponId, { label: string }> }).weapons;
const WEAPON_ORDER = (weaponsJson as unknown as { order: WeaponId[] }).order;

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

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export class UI {
  private game: Phaser.Game;
  private titleEl: HTMLElement;
  private hudEl: HTMLElement;
  private hudInner: HTMLElement;
  private debugEl: HTMLElement;
  private debugToggle: HTMLButtonElement;
  private roomEl: HTMLElement;
  private toastEl: HTMLElement;
  private rotateEl: HTMLElement;
  private btnList: { el: HTMLElement; cfg: BtnCfg }[] = [];
  private pointers = new Map<number, { el: HTMLElement; cfg: BtnCfg }>();
  private weaponBtns = new Map<string, HTMLElement>();
  private stats: Record<string, HTMLElement> = {};
  private debugVisible = false;
  private inspectorMode = false;
  private gameActive = false;
  private toastTimer = 0;
  private lastTap = new Map<string, number>();
  private skillHud = new SkillHudOverlay();
  private unsub: (() => void)[] = [];

  constructor(game: Phaser.Game) {
    this.game = game;
    this.titleEl = document.getElementById('title')!;
    this.hudEl = document.getElementById('hud')!;
    this.hudInner = document.getElementById('hud-inner')!;
    this.debugEl = document.getElementById('debug')!;
    this.debugToggle = document.getElementById('debug-toggle') as HTMLButtonElement;
    this.roomEl = document.getElementById('room')!;
    this.toastEl = document.getElementById('toast')!;
    this.rotateEl = document.getElementById('rotate')!;

    this.buildTouch();
    this.buildDebug();
    this.bind();
    this.updateRotate();
    this.sizeButtons();
  }

  private bind(): void {
    this.unsub.push(bus.on('title:show', () => this.showTitle()));
    this.unsub.push(bus.on('game:show', () => this.showGame()));
    this.unsub.push(bus.on('room', (d) => this.setRoom(d as { index: number; total: number })));
    this.unsub.push(bus.on('stats', (d) => this.onStats(d as Record<string, number | string>)));
    this.unsub.push(bus.on('toast', (d) => this.toast(String(d))));
    this.unsub.push(bus.on('boot:error', (d) => {
      this.toast('BOOT ERROR: ' + String(d));
      this.titleEl.classList.add('show');
      this.debugToggle.style.display = 'none';
    }));
    this.unsub.push(bus.on('weapon:changed', (d) => this.highlightWeapon(String(d))));
    this.unsub.push(bus.on('inspector:show', () => this.setInspectorMode(true)));
    this.unsub.push(bus.on('inspector:hide', () => this.setInspectorMode(false)));
    this.skillHud.bind();
    this.unsub.push(
      bus.on('tuning', () => {
        this.roomEl.classList.toggle('show', this.gameActive && tuning.showRoom);
      }),
    );

    this.titleEl.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      void this.startGame();
    });
    const inspBtn = document.getElementById('title-inspector');
    inspBtn?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      void this.enterFullscreen();
      bus.emit('inspector:open');
    });
    this.debugToggle.addEventListener('click', (e) => {
      e.preventDefault();
      this.toggleDebug();
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Backquote') {
        e.preventDefault();
        this.toggleDebug();
      }
      if (e.code === 'Enter' && this.titleEl.classList.contains('show')) void this.startGame();
    });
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

  private async startGame(): Promise<void> {
    await this.enterFullscreen();
    this.hideTitle();
    bus.emit('start');
  }

  private async enterFullscreen(): Promise<void> {
    try {
      const de = document.documentElement;
      if (!document.fullscreenElement && de.requestFullscreen) {
        await de.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch {
      /* not allowed */
    }
    try {
      const so = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
      await so?.lock?.('landscape');
    } catch {
      /* not supported */
    }
  }

  private showTitle(): void {
    this.gameActive = false;
    this.titleEl.classList.add('show');
    this.hudEl.classList.add('hidden');
    this.roomEl.classList.remove('show');
    this.debugToggle.style.display = 'none';
    this.debugEl.classList.add('hidden');
    this.debugVisible = false;
    this.debugToggle.classList.remove('on');
  }

  private hideTitle(): void {
    this.titleEl.classList.remove('show');
  }

  private showGame(): void {
    this.gameActive = true;
    this.hideTitle();
    this.hudEl.classList.remove('hidden');
    this.debugToggle.style.display = '';
    this.roomEl.classList.toggle('show', tuning.showRoom);
  }

  private setInspectorMode(on: boolean): void {
    this.inspectorMode = on;
    if (on) {
      this.titleEl.classList.remove('show');
      this.hudEl.classList.add('hidden');
      this.roomEl.classList.remove('show');
      this.debugEl.classList.add('hidden');
      this.debugToggle.style.display = 'none';
    } else {
      this.debugToggle.style.display = this.gameActive ? '' : 'none';
      if (this.gameActive) {
        this.hudEl.classList.remove('hidden');
        this.roomEl.classList.toggle('show', tuning.showRoom);
      }
    }
  }

  private setRoom(d: { index: number; total: number }): void {
    this.roomEl.textContent = `${d.index} / ${d.total}`;
    this.roomEl.classList.toggle('show', this.gameActive && tuning.showRoom);
  }

  private toggleDebug(): void {
    if (this.inspectorMode) return;
    this.debugVisible = !this.debugVisible;
    this.debugEl.classList.toggle('hidden', !this.debugVisible);
    this.debugToggle.classList.toggle('on', this.debugVisible);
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
      glyph.innerHTML = ICONS[b.icon ?? b.action] ?? '';
      face.append(glyph, el('span', 'vz-label', b.label));
      btn.appendChild(face);
      (b.group === 'move' ? padMove : padAct).appendChild(btn);
      if (b.id === 'skill_1' || b.id === 'skill_2' || b.id === 'skill_3') {
        this.skillHud.registerButton(b.id as SkillId, btn);
      }
      this.btnList.push({ el: btn, cfg: b });
      this.bindButton(btn, b);
    }
  }

  private sizeButtons(): void {
    const h = window.innerHeight;
    const w = window.innerWidth;
    const px = Math.round(Math.max(52, Math.min(94, h * 0.165, w * 0.095)));
    this.hudInner.style.setProperty('--btn', px + 'px');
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
      if (!cur) return;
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
    if (cfg.disabled) return;
    input.press(cfg.action as Action);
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
    input.release(p.cfg.action as Action);
    p.el.classList.remove('pressed');
    this.pointers.delete(id);
  }

  private highlightWeapon(id: string): void {
    for (const [wid, b] of this.weaponBtns) b.classList.toggle('active', wid === id);
  }

  private buildDebug(): void {
    const root = this.debugEl;
    root.innerHTML = '';

    const head = el('div', 'dbg-h');
    head.append(el('span', '', 'DEBUG'), (() => {
      const x = el('button', 'dbg-x', '\u00d7');
      x.type = 'button';
      x.addEventListener('click', () => this.toggleDebug());
      return x;
    })());
    root.appendChild(head);

    const stats = el('div', 'dbg-stats');
    const statKeys: [string, string][] = [
      ['fps', 'FPS'], ['state', 'STATE'], ['pos', 'POS'], ['room', 'ROOM'],
      ['ground', 'GROUND'], ['weapon', 'WEAPON'], ['dash', 'DASH CD'], ['mode', 'MODE'],
    ];
    for (const [k, label] of statKeys) {
      const wrap = el('div', '', '');
      wrap.append(el('span', '', label + ' '), (() => {
        const b = el('b', '', '-');
        this.stats[k] = b;
        return b;
      })());
      stats.appendChild(wrap);
    }
    root.appendChild(stats);

    const sec = (t: string) => root.appendChild(el('div', 'dbg-sec', t));

    sec('VIEW');
    root.appendChild(this.toggleRow('Hitboxes', 'showHitboxes'));
    root.appendChild(this.toggleRow('Ground line', 'showGround'));
    root.appendChild(this.toggleRow('Room indicator', 'showRoom'));
    root.appendChild(this.toggleRow('Training dummy', 'dummy'));
    root.appendChild(this.toggleRow('Background effects', 'bgEffects' as keyof Tuning));
    root.appendChild(this.toggleRow('Reduce motion', 'reduceMotion'));

    sec('JUICE');
    root.appendChild(this.toggleRow('Squash & stretch', 'squash'));
    root.appendChild(this.toggleRow('Dust puffs', 'dust'));
    root.appendChild(this.toggleRow('Dash afterimage', 'afterimage'));
    root.appendChild(this.toggleRow('Speed lines', 'speedLines'));
    root.appendChild(this.toggleRow('Run lean', 'lean'));
    root.appendChild(this.toggleRow('Screen shake', 'screenShake'));
    root.appendChild(this.toggleRow('Hit-stop', 'hitstopOn'));
    root.appendChild(this.toggleRow('Double jump', 'doubleJump'));
    root.appendChild(this.toggleRow('Air dash', 'airDash'));

    sec('FEEL');
    root.appendChild(this.sliderRow('Run speed', 'runSpeed', 200, 700, 10));
    root.appendChild(this.sliderRow('Acceleration', 'accel', 800, 5000, 50));
    root.appendChild(this.sliderRow('Stopping slide', 'stopSlide', 400, 3200, 50));
    root.appendChild(this.sliderRow('Jump strength', 'jumpApex', 1.2, 2.6, 0.05));
    root.appendChild(this.sliderRow('Gravity (air time)', 'airTime', 0.5, 1.15, 0.01));
    root.appendChild(this.sliderRow('Dash distance', 'dashDistance', 60, 320, 5));
    root.appendChild(this.sliderRow('Game speed', 'gameSpeed', 0.5, 1.5, 0.05));
    root.appendChild(this.sliderRow('BG effect strength', 'bgStrength', 0, 1.5, 0.05));

    sec('WEAPON (1-4)');
    const wgrid = el('div', 'dbg-grid');
    for (const id of WEAPON_ORDER) {
      const b = el('button', 'dbg-btn', WEAPONS[id]?.label ?? id);
      b.type = 'button';
      b.addEventListener('click', () => {
        tuning.weapon = id;
        saveTuning();
        bus.emit('weapon:set', id);
        bus.emit('weapon:changed', id);
      });
      wgrid.appendChild(b);
      this.weaponBtns.set(id, b);
    }
    root.appendChild(wgrid);

    buildSkillsDebugSection(root, (m) => this.toast(m), () => this.buildDebug());

    sec('TOOLS');
    const insp = el('button', 'dbg-btn', 'OPEN ASSET INSPECTOR');
    insp.type = 'button';
    insp.addEventListener('click', () => bus.emit('inspector:open'));
    root.appendChild(insp);

    const copy = el('button', 'dbg-btn', 'COPY SETTINGS (JSON)');
    copy.type = 'button';
    copy.addEventListener('click', () => {
      const text = JSON.stringify(tuning, null, 2);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(() => this.toast('Settings copied')).catch(() => this.toast('Copy failed'));
      } else {
        this.toast('Clipboard unavailable');
      }
    });
    root.appendChild(copy);

    const reset = el('button', 'dbg-btn', 'RESET TO DEFAULTS');
    reset.type = 'button';
    reset.addEventListener('click', () => {
      resetTuning();
      this.buildDebug();
      this.highlightWeapon(tuning.weapon);
      bus.emit('tuning');
      this.toast('Defaults restored');
    });
    root.appendChild(reset);

    this.highlightWeapon(tuning.weapon);
  }

  private toggleRow(label: string, key: keyof Tuning): HTMLElement {
    const row = el('div', 'dbg-row');
    row.append(el('span', '', label));
    const cb = el('input') as HTMLInputElement;
    cb.type = 'checkbox';
    cb.checked = Boolean(tuning[key]);
    cb.addEventListener('change', () => {
      (tuning as unknown as Record<string, unknown>)[key] = cb.checked;
      saveTuning();
      bus.emit('tuning');
    });
    row.appendChild(cb);
    return row;
  }

  private sliderRow(label: string, key: keyof Tuning, min: number, max: number, step: number): HTMLElement {
    const row = el('div', 'dbg-row');
    row.append(el('span', '', label));
    const inp = el('input') as HTMLInputElement;
    inp.type = 'range';
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(tuning[key]);
    const out = el('output', '', this.fmt(Number(tuning[key])));
    inp.addEventListener('input', () => {
      const v = parseFloat(inp.value);
      (tuning as unknown as Record<string, unknown>)[key] = v;
      out.textContent = this.fmt(v);
      saveTuning();
      bus.emit('tuning');
    });
    row.append(inp, out);
    return row;
  }

  private fmt(v: number): string {
    return Number.isInteger(v) ? String(v) : v.toFixed(2);
  }

  private onStats(d: Record<string, number | string>): void {
    if (!this.debugVisible) return;
    const set = (k: string, v: string) => {
      const e = this.stats[k];
      if (e) e.textContent = v;
    };
    set('fps', String(d.fps ?? '-'));
    set('state', String(d.state ?? '-'));
    set('pos', `${d.x ?? '-'},${d.y ?? '-'}`);
    set('room', `${d.room ?? '-'} / ${d.total ?? '-'}`);
    set('ground', String(d.groundY ?? '-'));
    set('weapon', String(d.weapon ?? '-'));
    set('dash', Number(d.dashCd ?? 0).toFixed(2));
    set('mode', String(this.game.scene.getScenes(true).map((s) => s.scene.key).join('+') || '-'));
  }

  private updateRotate(): void {
    const portrait = window.innerHeight > window.innerWidth * 1.02 && Math.min(window.innerWidth, window.innerHeight) < 900;
    this.rotateEl.classList.toggle('show', portrait);
  }
}

export function applyManifestToTitle(manifest: Manifest): void {
  const img = document.getElementById('title-logo') as HTMLImageElement | null;
  if (img && manifest.logo) img.src = manifest.logo.src;
  const icon = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
  if (icon && manifest.icons[0]) icon.href = manifest.icons[0].src;
}
