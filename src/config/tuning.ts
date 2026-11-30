export type WeaponId = 'sword' | 'bow' | 'claymore' | 'polearm';

export interface Tuning {
  runSpeed: number;
  accel: number;
  airAccel: number;
  stopSlide: number;
  jumpApex: number;
  airTime: number;
  fallGravity: number;
  apexHang: number;
  jumpCut: number;
  doubleJump: boolean;
  doubleJumpFactor: number;
  coyote: number;
  jumpBuffer: number;
  dashDistance: number;
  dashTime: number;
  dashCooldown: number;
  airDash: boolean;
  attackMove: number;
  attackBuffer: number;
  charScale: number;
  gameSpeed: number;
  bgStrength: number;
  bgEffects: boolean;
  reduceMotion: boolean;
  squash: boolean;
  dust: boolean;
  afterimage: boolean;
  speedLines: boolean;
  lean: boolean;
  screenShake: boolean;
  hitstopOn: boolean;
  hitstopMs: number;
  shakeAmount: number;
  showHitboxes: boolean;
  showGround: boolean;
  showRoom: boolean;
  dummy: boolean;
  weapon: WeaponId;
  skillsEnabled: boolean;
  unlockAllForTesting: boolean;
  skillDummies: boolean;
  skillHitboxes: boolean;
  skillSlowMo: boolean;
}

export const DEFAULTS: Tuning = {
  runSpeed: 430,
  accel: 2600,
  airAccel: 2100,
  stopSlide: 1500,
  jumpApex: 1.8,
  airTime: 0.76,
  fallGravity: 1.35,
  apexHang: 0.72,
  jumpCut: 0.45,
  doubleJump: true,
  doubleJumpFactor: 0.86,
  coyote: 0.1,
  jumpBuffer: 0.12,
  dashDistance: 150,
  dashTime: 0.16,
  dashCooldown: 0.35,
  airDash: true,
  attackMove: 0.6,
  attackBuffer: 0.25,
  charScale: 0.66,
  gameSpeed: 1,
  bgStrength: 1,
  bgEffects: true,
  reduceMotion: false,
  squash: true,
  dust: true,
  afterimage: true,
  speedLines: true,
  lean: true,
  screenShake: true,
  hitstopOn: true,
  hitstopMs: 50,
  shakeAmount: 1,
  showHitboxes: false,
  showGround: false,
  showRoom: true,
  dummy: false,
  weapon: 'sword',
  skillsEnabled: true,
  unlockAllForTesting: true,
  skillDummies: false,
  skillHitboxes: false,
  skillSlowMo: false,
};

const KEY = 'vz.tuning.v2';

function load(): Tuning {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<Tuning>;
    return { ...DEFAULTS, ...parsed };
  } catch {
    return { ...DEFAULTS };
  }
}

export const tuning: Tuning = load();

export function saveTuning(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(tuning));
  } catch {
    /* storage blocked */
  }
}

export function resetTuning(): void {
  Object.assign(tuning, DEFAULTS);
  saveTuning();
}

export function derivedJump(measuredHeight = 172): { gravity: number; jumpSpeed: number; apexPx: number; charHeight: number } {
  const charHeight = measuredHeight * tuning.charScale;
  const apexPx = charHeight * tuning.jumpApex;
  const tUp = Math.max(0.15, tuning.airTime * 0.45);
  const gravity = (2 * apexPx) / (tUp * tUp);
  const jumpSpeed = gravity * tUp;
  return { gravity, jumpSpeed, apexPx, charHeight };
}
