import { tuning } from '../config/tuning';
import { bus } from '../systems/bus';
import type { SkillHudSlot, SkillId } from './types';

export const SKILL_ICONS: Record<string, string> = {
  skill_1:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h13"/><path d="m13 6 7 6-7 6"/><path d="M8 8l-4 4 4 4"/></svg>',
  skill_2:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 21 12 12 21 3 12"/><circle cx="12" cy="12" r="2.5"/></svg>',
  skill_3:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7a5 5 0 1 0 5 5"/><circle cx="12" cy="12" r="1.6"/></svg>',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export class SkillHudOverlay {
  private buttons = new Map<SkillId, { root: HTMLElement; sweep: HTMLElement; cdTxt: HTMLElement }>();
  private unsub: (() => void)[] = [];

  registerButton(id: SkillId, root: HTMLElement): void {
    root.classList.add('vz-skill');
    const face = root.querySelector('.vz-face');
    const sweep = el('span', 'vz-cd-sweep');
    const cdTxt = el('span', 'vz-cd-txt');
    if (face) face.append(sweep, cdTxt);
    this.buttons.set(id, { root, sweep, cdTxt });
    this.applyVisibility();
  }

  bind(): void {
    this.unsub.push(bus.on('skills:hud', (d) => this.update(d as SkillHudSlot[])));
  }

  private applyVisibility(): void {
    const showAll = tuning.skillsEnabled;
    for (const [, b] of this.buttons) {
      if (!showAll) b.root.style.display = 'none';
    }
  }

  private update(slots: SkillHudSlot[]): void {
    if (!Array.isArray(slots)) return;
    for (const s of slots) {
      const b = this.buttons.get(s.id);
      if (!b) continue;
      b.root.style.display = tuning.skillsEnabled && s.visible ? '' : 'none';
      b.root.classList.remove('sk-ready', 'sk-casting', 'sk-cooldown', 'sk-blocked');
      b.root.classList.add('sk-' + s.state);

      if (s.state === 'cooldown' && s.cooldownTotal > 0) {
        const frac = Math.max(0, Math.min(1, s.cooldownLeft / s.cooldownTotal));
        b.sweep.style.setProperty('--p', frac.toFixed(3));
        b.sweep.style.display = 'block';
        b.cdTxt.textContent = s.cooldownLeft < 3 ? s.cooldownLeft.toFixed(1) : '';
      } else {
        b.sweep.style.display = 'none';
        b.cdTxt.textContent = '';
      }
    }
  }

  destroy(): void {
    for (const u of this.unsub) u();
    this.unsub = [];
  }
}
