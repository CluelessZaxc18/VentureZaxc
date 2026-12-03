import { areaAt, areaCount, type AreaEnemy } from './config';

/**
 * Which areas have been cleared this run. In memory only: a defeat or a return to
 * the weapon selector starts a fresh GameScene, and `GameScene.create()` builds a
 * new instance, so the next run always begins with area 1 uncleared.
 */
export class AreaProgress {
  private cleared = new Set<number>();

  get count(): number {
    return areaCount();
  }

  get last(): number {
    return Math.max(0, areaCount() - 1);
  }

  enemiesFor(index: number): AreaEnemy[] {
    return areaAt(index)?.enemies ?? [];
  }

  isCleared(index: number): boolean {
    return this.cleared.has(index);
  }

  markCleared(index: number): void {
    this.cleared.add(index);
  }

  reset(): void {
    this.cleared.clear();
  }
}
