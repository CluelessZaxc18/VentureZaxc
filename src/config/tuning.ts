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
  playerMaxHp: number;
  playerMaxMana: number;
  playerInvuln: number;
  weapon: WeaponId;
  skillsEnabled: boolean;
  unlockAllForTesting: boolean;
  skillHitboxes: boolean;
  skillSlowMo: boolean;
}

// Plain constants. There is no tuning settings UI and no tuning persistence: the
// game always runs on these values. The only saved preference is the HUD button
// layout + opacity (src/ui/hudLayout.ts), which is unrelated to these numbers.
export const DEFAULTS: Tuning = {
  // 360 keeps a screen crossing at ~2.67 s (was 430 / 2.23 s). Accel and the
  // stop slide came down with it so the start and stop still feel crisp.
  runSpeed: 360,
  accel: 2300,
  airAccel: 1900,
  stopSlide: 1280,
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
  playerMaxHp: 100,
  playerMaxMana: 100,
  playerInvuln: 0.9,
  weapon: 'sword',
  skillsEnabled: true,
  unlockAllForTesting: true,
  skillHitboxes: false,
  skillSlowMo: false,
};

// Runtime copy: the weapon selector and the 1-4 swap keys mutate this one.
export const tuning: Tuning = { ...DEFAULTS };

export function derivedJump(measuredHeight = 172): { gravity: number; jumpSpeed: number; apexPx: number; charHeight: number } {
  const charHeight = measuredHeight * tuning.charScale;
  const apexPx = charHeight * tuning.jumpApex;
  const tUp = Math.max(0.15, tuning.airTime * 0.45);
  const gravity = (2 * apexPx) / (tUp * tUp);
  const jumpSpeed = gravity * tUp;
  return { gravity, jumpSpeed, apexPx, charHeight };
}
