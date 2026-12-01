import weaponsJson from '../../config/weapons.json';
import selectCfg from '../../config/weapon_select.json';
import { tuning, type WeaponId } from '../config/tuning';
import { bus } from '../systems/bus';
import { requestFullscreenLandscape } from './fullscreen';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SelectCfg {
  showTitleText?: boolean;
  fit?: 'cover' | 'contain';
  weapons: { weapon: WeaponId; rect: Rect }[];
}

interface Slot {
  weapon: WeaponId;
  rect: Rect;
  el: HTMLButtonElement;
}

const CFG = selectCfg as unknown as SelectCfg;
const LABELS = (weaponsJson as unknown as { weapons: Record<WeaponId, { label: string }> }).weapons;
const LAST_KEY = 'vz.weapon.last';

function readLast(): WeaponId | null {
  try {
    const v = localStorage.getItem(LAST_KEY);
    return v === 'sword' || v === 'bow' || v === 'polearm' || v === 'claymore' ? v : null;
  } catch {
    return null;
  }
}

// First screen after boot: pick a weapon, then the game starts with it.
// The picture is one full-bleed piece of art; every hotspot is a fraction of it,
// so the same numbers drive the click targets and the ?weaponselect-debug overlay.
export class WeaponSelect {
  private root: HTMLElement;
  private art: HTMLImageElement;
  private hotspots: HTMLElement;
  private titleEl: HTMLElement;
  private hintEl: HTMLElement;
  private slots: Slot[] = [];
  private activeIndex = 0;
  private visible = false;
  private locked = false;
  private imgW = 0;
  private imgH = 0;

  constructor() {
    this.root = document.getElementById('weapon-select')!;
    this.art = document.getElementById('ws-art') as HTMLImageElement;
    this.hotspots = document.getElementById('ws-hotspots')!;
    this.titleEl = document.getElementById('ws-title')!;
    this.hintEl = document.getElementById('ws-hint')!;
    this.root.classList.toggle('debug', new URLSearchParams(location.search).has('weaponselect-debug'));

    for (const [i, w] of CFG.weapons.entries()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ws-slot';
      b.dataset.weapon = w.weapon;
      b.setAttribute('aria-label', LABELS[w.weapon]?.label ?? w.weapon);
      const name = document.createElement('span');
      name.className = 'ws-name';
      name.textContent = `${i + 1} ${LABELS[w.weapon]?.label ?? w.weapon}`;
      b.appendChild(name);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.choose(i);
      });
      this.hotspots.appendChild(b);
      this.slots.push({ weapon: w.weapon, rect: w.rect, el: b });
    }

    bus.on('weaponselect:show', () => this.show());
    bus.on('game:show', () => this.hide());
    bus.on('inspector:show', () => this.hide());

    this.hintEl.textContent = '1-4  /  arrows + enter';

    const onLoad = () => {
      this.imgW = this.art.naturalWidth || 0;
      this.imgH = this.art.naturalHeight || 0;
      this.layout();
    };
    if (this.art.complete) onLoad();
    else this.art.addEventListener('load', onLoad, { once: true });

    window.addEventListener('resize', () => this.layout());
    window.addEventListener('orientationchange', () => window.setTimeout(() => this.layout(), 250));
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.visible) return;
    if (e.code === 'Digit1') this.choose(0);
    else if (e.code === 'Digit2') this.choose(1);
    else if (e.code === 'Digit3') this.choose(2);
    else if (e.code === 'Digit4') this.choose(3);
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.move(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.move(1);
    else if (e.code === 'Enter' || e.code === 'Space') this.choose(this.activeIndex);
    else return;
    e.preventDefault();
  }

  private move(dir: number): void {
    if (!this.slots.length) return;
    this.activeIndex = (this.activeIndex + dir + this.slots.length) % this.slots.length;
    this.highlight();
  }

  private highlight(): void {
    for (const [i, s] of this.slots.entries()) s.el.classList.toggle('active', i === this.activeIndex);
  }

  private layout(): void {
    if (!this.visible) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const iw = this.imgW || 2172;
    const ih = this.imgH || 724;
    const cover = CFG.fit === 'cover';
    const scale = cover ? Math.max(vw / iw, vh / ih) : Math.min(vw / iw, vh / ih);
    const w = iw * scale;
    const h = ih * scale;
    const left = (vw - w) / 2;
    const top = (vh - h) / 2;
    this.art.style.width = `${w}px`;
    this.art.style.height = `${h}px`;
    this.art.style.left = `${left}px`;
    this.art.style.top = `${top}px`;
    for (const s of this.slots) {
      s.el.style.left = `${left + s.rect.x * w}px`;
      s.el.style.top = `${top + s.rect.y * h}px`;
      s.el.style.width = `${s.rect.w * w}px`;
      s.el.style.height = `${s.rect.h * h}px`;
    }
  }

  private choose(index: number): void {
    if (!this.visible || this.locked) return;
    const slot = this.slots[index];
    if (!slot) return;
    this.locked = true;
    this.activeIndex = index;
    this.highlight();
    tuning.weapon = slot.weapon;
    try {
      localStorage.setItem(LAST_KEY, slot.weapon);
    } catch {
      /* storage blocked */
    }
    void requestFullscreenLandscape();
    window.setTimeout(() => {
      if (!this.locked) return;
      this.hide();
      bus.emit('start');
    }, 300);
  }

  private show(): void {
    this.visible = true;
    this.locked = false;
    this.root.classList.add('show');
    this.titleEl.hidden = !CFG.showTitleText;
    const last = readLast();
    const idx = this.slots.findIndex((s) => s.weapon === last);
    this.activeIndex = idx >= 0 ? idx : 0;
    this.highlight();
    this.layout();
  }

  private hide(): void {
    this.visible = false;
    this.locked = false;
    this.root.classList.remove('show');
  }
}
