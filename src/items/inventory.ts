import { bus } from '../systems/bus';

/**
 * Potion counts for one run. Owned by GameScene, so defeat, room teardown and
 * Back start from zero like the areas do. The HUD only listens to the counts.
 */
export class Inventory {
  private counts: Record<string, number> = {};

  count(id: string): number {
    return this.counts[id] ?? 0;
  }

  has(id: string): boolean {
    return this.count(id) > 0;
  }

  add(id: string, n = 1): void {
    if (n <= 0) return;
    this.counts[id] = this.count(id) + n;
    this.emit();
  }

  /** Returns false when the count is already zero, so the caller can refuse cleanly. */
  remove(id: string, n = 1): boolean {
    if (this.count(id) < n) return false;
    this.counts[id] = this.count(id) - n;
    this.emit();
    return true;
  }

  reset(): void {
    this.counts = {};
    this.emit();
  }

  snapshot(): Record<string, number> {
    return { ...this.counts };
  }

  private emit(): void {
    bus.emit('items:changed', this.snapshot());
  }
}
