import { tuning } from '../config/tuning';

/** Passive regen, from `config/pickups.json` `mana.regen`. */
export interface ManaRegen {
  /** Fraction of max mana restored per tick. */
  percentOfMax: number;
  /** Seconds between ticks. */
  interval: number;
}

/**
 * Mana for one run. Skills spend a fraction of max (config/skills.json
 * `manaCost`), the mana potion refills it and, while its surge runs, cuts every
 * skill cost by `costReduction`. Between potions a slow passive regen refills
 * the pool (config-driven). Fresh per GameScene, like the potion inventory.
 */
export class ManaPool {
  readonly max: number;
  current: number;
  private buffLeft = 0;
  private reduction = 0;
  private regenPercent: number;
  private regenInterval: number;
  /** Seconds accumulated toward the next regen tick. */
  private regenT = 0;

  constructor(max = tuning.playerMaxMana, regen?: ManaRegen) {
    this.max = Math.max(1, max);
    this.current = this.max;
    this.regenPercent = Math.max(0, regen?.percentOfMax ?? 0);
    this.regenInterval = Math.max(0, regen?.interval ?? 0);
  }

  get ratio(): number {
    return this.current / this.max;
  }

  /** True while the mana potion's cost reduction is running. */
  get buffActive(): boolean {
    return this.buffLeft > 0;
  }

  /** Whole seconds of surge left, for the HUD countdown. */
  get buffSeconds(): number {
    return this.buffLeft;
  }

  get costMultiplier(): number {
    return this.buffActive ? 1 - this.reduction : 1;
  }

  /** Cost of a skill that is priced as a fraction of max mana. */
  costOf(baseFraction: number): number {
    const base = Number.isFinite(baseFraction) ? Math.max(0, baseFraction) : 0;
    return base * this.max * this.costMultiplier;
  }

  canSpend(baseFraction: number): boolean {
    return this.costOf(baseFraction) <= this.current + 1e-6;
  }

  /** Returns false (and spends nothing) when the pool is short. */
  spend(baseFraction: number): boolean {
    const cost = this.costOf(baseFraction);
    if (cost > this.current + 1e-6) return false;
    this.current = Math.max(0, this.current - cost);
    return true;
  }

  /** Adds `fraction` of max mana, clamped to full. Returns what was restored. */
  refill(fraction: number): number {
    const before = this.current;
    this.current = Math.min(this.max, this.current + this.max * Math.max(0, fraction));
    return this.current - before;
  }

  startBuff(reduction: number, duration: number): void {
    this.reduction = Math.min(0.9, Math.max(0, reduction));
    this.buffLeft = Math.max(0, duration);
  }

  /**
   * Surge countdown + passive regen. The regen is a delta accumulator, so a
   * fixed 3 % per 0.5 s is the same at 60 and 120 Hz; it stops at max, never
   * bursts after a pause, and the surge's cost cut does not touch it.
   */
  update(dt: number): void {
    if (this.buffLeft > 0) this.buffLeft = Math.max(0, this.buffLeft - dt);
    if (this.regenPercent <= 0 || this.regenInterval <= 0) return;
    if (this.current >= this.max) {
      this.regenT = 0;
      return;
    }
    this.regenT = Math.min(this.regenInterval, this.regenT + Math.max(0, dt));
    while (this.regenT >= this.regenInterval) {
      this.regenT -= this.regenInterval;
      this.current = Math.min(this.max, this.current + this.max * this.regenPercent);
    }
  }

  reset(): void {
    this.current = this.max;
    this.buffLeft = 0;
    this.reduction = 0;
    this.regenT = 0;
  }
}
