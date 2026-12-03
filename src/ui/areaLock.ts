import { bus } from '../systems/bus';

/** How long the "[Area not Cleared]" line stays up, and the quiet gap after it. */
const HOLD = 1200;
const GAP = 350;

/**
 * The little centred line just above the room indicator. GameScene emits
 * `area:locked` when the player pushes into a closed edge; repeats while the line
 * is showing (or right after) are ignored so holding into the wall never spams.
 */
export class AreaLockLabel {
  private el: HTMLElement | null;
  private hideTimer = 0;
  private gapUntil = 0;

  constructor(el: HTMLElement | null = document.getElementById('area-lock')) {
    this.el = el;
  }

  bind(): () => void {
    return bus.on('area:locked', () => this.show());
  }

  hide(): void {
    this.el?.classList.remove('show');
    window.clearTimeout(this.hideTimer);
  }

  private show(): void {
    const el = this.el;
    if (!el) return;
    if (performance.now() < this.gapUntil) return;
    el.classList.add('show');
    window.clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => {
      el.classList.remove('show');
      this.gapUntil = performance.now() + GAP;
    }, HOLD);
  }
}
