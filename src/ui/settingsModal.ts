import { bus } from '../systems/bus';
import { input } from '../systems/input';
import { hudLayout, type SlotId } from './hudLayout';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const CLOSE_MS = 180;

/**
 * Settings modal. It contains the button-layout editor and nothing else:
 * drag positions, opacity, two save/load slots and a reset. Gameplay is paused
 * by GameScene while it is open; the HUD buttons become drag handles.
 */
export class SettingsModal {
  private root: HTMLElement;
  private panel: HTMLElement;
  private slider: HTMLInputElement;
  private valueEl: HTMLElement;
  private loadBtns: Record<SlotId, HTMLButtonElement>;
  private isOpen = false;
  private closeTimer = 0;
  private panelDrag: { pointerId: number; dx: number; dy: number } | null = null;
  private unsub: (() => void)[] = [];

  constructor() {
    this.root = el('div');
    this.root.id = 'settings-modal';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Customize button layout');

    const backdrop = el('div', 'sm-backdrop');

    this.panel = el('div', 'sm-panel');
    const head = el('div', 'sm-head');
    const title = el('span', 'sm-title', 'CUSTOMIZE BUTTON LAYOUT');
    const closeX = el('button', 'sm-x', '\u00d7');
    closeX.type = 'button';
    closeX.setAttribute('aria-label', 'Close');
    closeX.addEventListener('click', () => this.close());
    head.append(title, closeX);

    const hint = el('p', 'sm-hint', 'DRAG ANY BUTTON TO REPOSITION');

    const row = el('label', 'sm-row');
    const key = el('span', 'sm-k', 'OPACITY');
    this.slider = el('input', 'sm-slider');
    this.slider.type = 'range';
    this.slider.min = String(Math.round(hudLayout.getMinOpacity() * 100));
    this.slider.max = '100';
    this.slider.step = '1';
    this.slider.value = String(Math.round(hudLayout.getOpacity() * 100));
    this.valueEl = el('span', 'sm-v', this.slider.value + '%');
    this.slider.addEventListener('input', () => {
      const pct = Number(this.slider.value);
      hudLayout.setOpacity(pct / 100);
      this.valueEl.textContent = Math.round(hudLayout.getOpacity() * 100) + '%';
    });
    row.append(key, this.slider, this.valueEl);

    const slots = el('div', 'sm-slots');
    const save1 = el('button', 'sm-btn', 'SAVE 1');
    const save2 = el('button', 'sm-btn', 'SAVE 2');
    const load1 = el('button', 'sm-btn sm-load', 'LOAD 1');
    const load2 = el('button', 'sm-btn sm-load', 'LOAD 2');
    save1.type = 'button';
    save2.type = 'button';
    load1.type = 'button';
    load2.type = 'button';
    save1.addEventListener('click', () => this.doSave('1'));
    save2.addEventListener('click', () => this.doSave('2'));
    load1.addEventListener('click', () => this.doLoad('1'));
    load2.addEventListener('click', () => this.doLoad('2'));
    this.loadBtns = { '1': load1, '2': load2 };
    slots.append(save1, save2, load1, load2);

    const foot = el('div', 'sm-foot');
    const reset = el('button', 'sm-btn sm-reset', 'RESET DEFAULT');
    const close = el('button', 'sm-btn sm-close', 'CLOSE');
    reset.type = 'button';
    close.type = 'button';
    reset.addEventListener('click', () => {
      hudLayout.reset();
      this.sync();
      bus.emit('toast', 'LAYOUT RESET');
    });
    close.addEventListener('click', () => this.close());
    foot.append(reset, close);

    this.panel.append(head, hint, row, slots, foot);
    this.root.append(backdrop, this.panel);
    document.getElementById('app')?.appendChild(this.root);

    this.bindPanelDrag(head);
    this.unsub.push(bus.on('settings:open', () => this.open()));
    this.unsub.push(bus.on('weaponselect:show', () => this.close()));
    this.unsub.push(bus.on('inspector:show', () => this.close()));
    this.unsub.push(bus.on('game:back', () => this.close()));
    window.addEventListener('keydown', this.onKeydown, true);
    window.addEventListener('resize', () => this.clampPanel());
  }

  open(): void {
    if (this.isOpen) return;
    window.clearTimeout(this.closeTimer);
    this.isOpen = true;
    this.resetPanelPosition();
    this.root.hidden = false;
    void this.root.offsetWidth;
    this.root.classList.add('show');
    this.sync();
    hudLayout.setEditing(true);
    input.lock();
    bus.emit('hudlayout:edit', true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('show');
    hudLayout.setEditing(false);
    input.unlock();
    bus.emit('hudlayout:edit', false);
    const active = document.activeElement as HTMLElement | null;
    if (active && this.root.contains(active)) active.blur();
    window.clearTimeout(this.closeTimer);
    this.closeTimer = window.setTimeout(() => {
      this.root.hidden = true;
      this.panelDrag = null;
    }, CLOSE_MS);
  }

  private onKeydown = (e: KeyboardEvent): void => {
    if (!this.isOpen || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    this.close();
  };

  private sync(): void {
    const has1 = hudLayout.hasSlot('1');
    const has2 = hudLayout.hasSlot('2');
    this.loadBtns['1'].disabled = !has1;
    this.loadBtns['2'].disabled = !has2;
    this.loadBtns['1'].classList.toggle('sm-off', !has1);
    this.loadBtns['2'].classList.toggle('sm-off', !has2);
    const pct = Math.round(hudLayout.getOpacity() * 100);
    this.slider.value = String(pct);
    this.valueEl.textContent = pct + '%';
  }

  private doSave(slot: SlotId): void {
    const ok = hudLayout.save(slot);
    this.sync();
    bus.emit('toast', ok ? `LAYOUT SAVED ${slot}` : 'SAVE FAILED');
  }

  private doLoad(slot: SlotId): void {
    if (!hudLayout.load(slot)) return;
    this.sync();
    bus.emit('toast', `LAYOUT LOADED ${slot}`);
  }

  private resetPanelPosition(): void {
    for (const prop of ['left', 'top', 'bottom', 'transform']) this.panel.style.removeProperty(prop);
  }

  /** Keeps a dragged panel inside the viewport when the window changes size. */
  private clampPanel(): void {
    if (!this.isOpen || !this.panel.style.left) return;
    const r = this.panel.getBoundingClientRect();
    const maxX = Math.max(0, window.innerWidth - r.width);
    const maxY = Math.max(0, window.innerHeight - r.height);
    const x = Math.min(maxX, Math.max(0, r.left));
    const y = Math.min(maxY, Math.max(0, r.top));
    this.panel.style.left = x + 'px';
    this.panel.style.top = y + 'px';
  }

  /** The panel is movable by its title bar so buttons underneath stay reachable. */
  private bindPanelDrag(head: HTMLElement): void {
    head.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      try {
        head.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      const r = this.panel.getBoundingClientRect();
      this.panelDrag = { pointerId: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
    });
    head.addEventListener('pointermove', (e) => {
      const d = this.panelDrag;
      if (!d || d.pointerId !== e.pointerId) return;
      const r = this.panel.getBoundingClientRect();
      const maxX = Math.max(0, window.innerWidth - r.width);
      const maxY = Math.max(0, window.innerHeight - r.height);
      const x = Math.min(maxX, Math.max(0, e.clientX - d.dx));
      const y = Math.min(maxY, Math.max(0, e.clientY - d.dy));
      this.panel.style.left = x + 'px';
      this.panel.style.top = y + 'px';
      this.panel.style.bottom = 'auto';
      this.panel.style.transform = 'none';
    });
    const end = (e: PointerEvent): void => {
      if (!this.panelDrag || this.panelDrag.pointerId !== e.pointerId) return;
      this.panelDrag = null;
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
    head.addEventListener('lostpointercapture', end);
  }
}
