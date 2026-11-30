import { saveTuning, tuning, type Tuning } from '../config/tuning';
import { bus } from '../systems/bus';
import { exportSkillsJson, resetSkillsConfig, saveSkillsConfig, skillsConfig } from './config';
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
    this.unsub.push(bus.on('tuning', () => this.applyVisibility()));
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

export function buildSkillsDebugSection(
  root: HTMLElement,
  toast: (msg: string) => void,
  rebuildParent: () => void,
): void {
  const sec = (t: string) => root.appendChild(el('div', 'dbg-sec', t));
  sec('SKILLS');

  const toggle = (label: string, key: keyof Tuning) => {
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
    root.appendChild(row);
  };

  toggle('Skills enabled', 'skillsEnabled');
  toggle('Unlock all (test)', 'unlockAllForTesting');
  toggle('3 Skill dummies', 'skillDummies');
  toggle('Skill hitboxes', 'skillHitboxes');
  toggle('Slow motion (0.35x)', 'skillSlowMo');

  let activeId: SkillId = 'skill_1';
  const tabs = el('div', 'dbg-grid dbg-sk-tabs');
  const fieldsHost = el('div', 'dbg-sk-fields');

  const stepper = (
    label: string,
    get: () => number,
    set: (v: number) => void,
    step: number,
    min: number,
    max: number,
    decimals = 2,
  ) => {
    const row = el('div', 'dbg-row dbg-step-row');
    row.append(el('span', '', label));
    const ctrl = el('div', 'dbg-step');
    const minus = el('button', 'dbg-step-btn', '-');
    minus.type = 'button';
    const val = el('output', '', get().toFixed(decimals));
    const plus = el('button', 'dbg-step-btn', '+');
    plus.type = 'button';
    const apply = (next: number) => {
      const clamped = Math.max(min, Math.min(max, Number(next.toFixed(decimals))));
      set(clamped);
      val.textContent = clamped.toFixed(decimals);
      saveSkillsConfig();
    };
    minus.addEventListener('click', () => apply(get() - step));
    plus.addEventListener('click', () => apply(get() + step));
    ctrl.append(minus, val, plus);
    row.appendChild(ctrl);
    return row;
  };

  const renderFields = () => {
    fieldsHost.innerHTML = '';
    const s = skillsConfig.skills[activeId];
    fieldsHost.appendChild(stepper('Cast time (s)', () => s.castTime, (v) => (s.castTime = v), 0.02, 0.05, 2.0, 2));
    fieldsHost.appendChild(stepper('Cooldown (s)', () => s.cooldown, (v) => (s.cooldown = v), 0.1, 0.1, 15.0, 1));
    fieldsHost.appendChild(stepper('Speed (px/s)', () => s.speed, (v) => (s.speed = v), 50, 150, 2000, 0));
    fieldsHost.appendChild(stepper('Lifetime (s)', () => s.lifetime, (v) => (s.lifetime = v), 0.1, 0.2, 6.0, 1));
    fieldsHost.appendChild(stepper('Pierce', () => s.pierce, (v) => (s.pierce = Math.round(v)), 1, 0, 10, 0));
    fieldsHost.appendChild(
      stepper('Proj scale', () => skillsConfig.projectileScale, (v) => (skillsConfig.projectileScale = v), 0.05, 0.4, 2.5, 2),
    );
    fieldsHost.appendChild(
      stepper('Impact scale', () => skillsConfig.impactScale, (v) => (skillsConfig.impactScale = v), 0.05, 0.4, 2.5, 2),
    );
    fieldsHost.appendChild(
      stepper('Impact speed', () => skillsConfig.impactSpeed, (v) => (skillsConfig.impactSpeed = v), 0.1, 0.3, 3.0, 2),
    );

    const fireBtn = el('button', 'dbg-btn', `FIRE ${s.button} NOW (IGNORE CD)`);
    fireBtn.type = 'button';
    fireBtn.addEventListener('click', () => bus.emit('skill:fireNow', activeId));
    fieldsHost.appendChild(fireBtn);
  };

  const tabBtns = new Map<SkillId, HTMLButtonElement>();
  for (const id of skillsConfig.order) {
    const s = skillsConfig.skills[id];
    const b = el('button', 'dbg-btn', `${s.button} ${s.name.split(' ')[0]}`) as HTMLButtonElement;
    b.type = 'button';
    b.addEventListener('click', () => {
      activeId = id;
      for (const [k, btn] of tabBtns) btn.classList.toggle('active', k === activeId);
      renderFields();
    });
    tabs.appendChild(b);
    tabBtns.set(id, b);
  }
  tabBtns.get(activeId)?.classList.add('active');

  root.append(tabs, fieldsHost);
  renderFields();

  const impGrid = el('div', 'dbg-grid dbg-sk-tabs');
  for (const id of skillsConfig.order) {
    const s = skillsConfig.skills[id];
    const b = el('button', 'dbg-btn', `Impact ${s.button}`);
    b.type = 'button';
    b.addEventListener('click', () => bus.emit('skill:previewImpact', id));
    impGrid.appendChild(b);
  }
  root.appendChild(impGrid);

  const copyBtn = el('button', 'dbg-btn', 'COPY SKILLS JSON');
  copyBtn.type = 'button';
  copyBtn.addEventListener('click', () => {
    const text = exportSkillsJson();
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('Skills JSON copied')).catch(() => toast('Copy failed'));
    } else {
      toast('Clipboard unavailable');
    }
  });
  root.appendChild(copyBtn);

  const resetBtn = el('button', 'dbg-btn', 'RESET SKILLS');
  resetBtn.type = 'button';
  resetBtn.addEventListener('click', () => {
    resetSkillsConfig();
    rebuildParent();
    toast('Skills reset');
  });
  root.appendChild(resetBtn);
}
