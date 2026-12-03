export type Action =
  | 'left'
  | 'right'
  | 'down'
  | 'jump'
  | 'dash'
  | 'attack'
  | 'weapon1'
  | 'weapon2'
  | 'weapon3'
  | 'weapon4'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'heal'
  | 'stamina'
  | 'back';

const KEYMAP: Record<string, Action> = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyW: 'jump',
  ArrowUp: 'jump',
  Space: 'jump',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyJ: 'attack',
  Digit1: 'weapon1',
  Digit2: 'weapon2',
  Digit3: 'weapon3',
  Digit4: 'weapon4',
  KeyU: 'skill1',
  KeyI: 'skill2',
  KeyO: 'skill3',
  // Potion keys for laptop testing (the HUD buttons are the real input).
  KeyH: 'heal',
  KeyB: 'stamina',
  Escape: 'back',
};

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

class InputSystem {
  private down = new Set<Action>();
  private pressedSet = new Set<Action>();
  private bound = false;
  private locked = false;

  /** Blocks gameplay actions while a modal owns input (the layout editor). */
  lock(): void {
    this.locked = true;
    this.down.clear();
    this.pressedSet.clear();
  }

  unlock(): void {
    this.locked = false;
    this.down.clear();
    this.pressedSet.clear();
  }

  bind(): void {
    if (this.bound) return;
    this.bound = true;
    window.addEventListener('keydown', (e) => {
      if (isTyping(e.target)) return;
      const a = KEYMAP[e.code];
      if (!a) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) this.press(a);
    });
    window.addEventListener('keyup', (e) => {
      const a = KEYMAP[e.code];
      if (a) this.release(a);
    });
    window.addEventListener('blur', () => this.releaseAll());
  }

  press(a: Action): void {
    if (this.locked) return;
    if (this.down.has(a)) return;
    this.down.add(a);
    this.pressedSet.add(a);
  }

  release(a: Action): void {
    this.down.delete(a);
  }

  releaseAll(): void {
    this.down.clear();
  }

  isDown(a: Action): boolean {
    return this.down.has(a);
  }

  consume(a: Action): boolean {
    if (!this.pressedSet.has(a)) return false;
    this.pressedSet.delete(a);
    return true;
  }

  axis(): number {
    return (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
  }

  endFrame(): void {
    this.pressedSet.clear();
  }
}

export const input = new InputSystem();
