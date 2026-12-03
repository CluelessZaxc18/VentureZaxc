import type { ActionRuntime, FrameInfo } from '../systems/assets';

/**
 * One drinking animation. Frames and fps come from the real player action
 * (`healing_drink` / `stamina_drink`), so the duration is frameCount / fps and
 * the effect lands on the clip's last frame. Owned by Player.
 */
export interface DrinkStep {
  /** True on the frame the effect must be applied. */
  apply: boolean;
  /** True when the clip has finished and the player can act again. */
  done: boolean;
}

export class DrinkState {
  itemId = '';
  action: ActionRuntime | null = null;
  private t = 0;
  private duration = 1;
  private applied = false;
  active = false;

  start(itemId: string, action: ActionRuntime): boolean {
    const n = action.frames.length;
    if (!n) return false;
    this.itemId = itemId;
    this.action = action;
    this.duration = Math.max(0.1, n / Math.max(1, action.fps));
    this.t = 0;
    this.applied = false;
    this.active = true;
    return true;
  }

  update(dt: number): DrinkStep {
    if (!this.active || !this.action) return { apply: false, done: false };
    this.t += dt;
    const n = this.action.frames.length;
    const idx = Math.floor((this.t / this.duration) * n);
    let apply = false;
    if (!this.applied && idx >= n - 1) {
      this.applied = true;
      apply = true;
    }
    const done = this.t >= this.duration;
    if (done) this.active = false;
    return { apply, done };
  }

  frame(): FrameInfo | null {
    const act = this.action;
    if (!act || !act.frames.length) return null;
    const n = act.frames.length;
    const idx = Math.min(n - 1, Math.floor((this.t / this.duration) * n));
    return act.frames[idx];
  }

  cancel(): void {
    this.active = false;
    this.action = null;
    this.applied = false;
    this.t = 0;
  }
}
