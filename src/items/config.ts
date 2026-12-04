import raw from '../../config/pickups.json';

/**
 * Potion pickups + drinking, all data. `config/pickups.json` is the only source
 * of truth: drop odds, which potion, cap, pickup feel, drink speed, the heal
 * amount and the mana refill / cost-reduction buff all live there.
 */

export type ItemId = 'healing_potion' | 'mana_potion';

export interface DropConfig {
  chance: number;
  weights: Record<string, number>;
  maxActive: number;
  /** Enemy ids that never drop (the boss by default). */
  excludedEnemies: string[];
}

export interface PickupFeel {
  radius: number;
  iconHeight: number;
  heightAboveGround: number;
  bob: number;
  bobPeriod: number;
  glowRadius: number;
  glowAlpha: number;
  glowColor: number;
}

export interface DrinkFeel {
  moveScale: number;
  rejectedToast: string;
  rejectedCooldown: number;
}

export type ItemEffect =
  | { type: 'heal'; percentOfMaxHp: number }
  | {
      type: 'mana';
      /** Fraction of max mana restored on the last drink frame. */
      refill: number;
      /** Fraction cut from every skill cost while the buff runs. */
      costReduction: number;
      /** Buff length in seconds; also the potion's reuse cooldown. */
      duration: number;
      activeToast?: string;
    };

export interface ItemConfig {
  label: string;
  drinkAction: string;
  buttonLabel: string;
  effect: ItemEffect;
  toast: string;
}

export interface PickupsConfig {
  drop: DropConfig;
  pickup: PickupFeel;
  drink: DrinkFeel;
  mana: { regen: { percentOfMax: number; interval: number } };
  items: Record<string, ItemConfig>;
}

const DEFAULTS: PickupsConfig = {
  drop: { chance: 0.4, weights: { healing_potion: 60, mana_potion: 40 }, maxActive: 4, excludedEnemies: [] },
  pickup: {
    radius: 26,
    iconHeight: 30,
    heightAboveGround: 6,
    bob: 3,
    bobPeriod: 1.6,
    glowRadius: 16,
    glowAlpha: 0.28,
    glowColor: 0xffe6a8,
  },
  drink: { moveScale: 0.45, rejectedToast: 'No potions left', rejectedCooldown: 0.6 },
  mana: { regen: { percentOfMax: 0.03, interval: 0.5 } },
  items: {},
};

const rawCfg = raw as unknown as Partial<PickupsConfig>;

export const pickupsConfig: PickupsConfig = {
  ...DEFAULTS,
  ...rawCfg,
  drop: { ...DEFAULTS.drop, ...(rawCfg.drop ?? {}) },
  pickup: { ...DEFAULTS.pickup, ...(rawCfg.pickup ?? {}) },
  drink: { ...DEFAULTS.drink, ...(rawCfg.drink ?? {}) },
  mana: { regen: { ...DEFAULTS.mana.regen, ...(rawCfg.mana?.regen ?? {}) } },
  items: rawCfg.items ?? {},
};

/** Weighted choice over `drop.weights`; returns null when no weight is positive. */
export function rollPotion(random = Math.random): string | null {
  const entries = Object.entries(pickupsConfig.drop.weights).filter(([, w]) => w > 0);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  if (!entries.length || total <= 0) return null;
  let pick = random() * total;
  for (const [id, w] of entries) {
    pick -= w;
    if (pick < 0) return id;
  }
  return entries[entries.length - 1][0];
}

export function itemConfig(id: string): ItemConfig | null {
  return pickupsConfig.items[id] ?? null;
}
