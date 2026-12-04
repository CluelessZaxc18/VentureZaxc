# Plan: Fix Area Transition Black Screen & Nerf Mana Regen

## Issues

### 1. Area Transition Black Screen Incomplete Coverage
**Problem**: When switching rooms/areas, the fade-to-black transition doesn't cover the full screen on wide aspect ratios. Background art shows through for a split second.

**Root Cause** (`src/scenes/GameScene.ts:111-115`, `490`):
- `this.fade` rectangle created with `setScrollFactor(0)` (fixed to camera viewport in screen pixels)
- Positioned at `VIEW_W/2, VIEW_H/2` (480, 270) — **world coordinates**, not screen pixels
- Sized to `this.view.width + 80, this.view.height + 80` — but `this.view.width/height` are **world units** (from `fitView()`), not canvas pixels
- On wide screens (e.g., 2340×1080), canvas ≫ 960×540 playfield; fade centered at 480px with world-unit width leaves edges uncovered

**Fix**: Size/position fade to full canvas in screen pixels:
- Position: `this.scale.width / 2, this.scale.height / 2` (canvas center in pixels)
- Size: `this.scale.width, this.scale.height` (full canvas dimensions)
- Update in `create()` and `fitViewport()`

### 2. Mana Regen Tick Too Fast (QoL Nerf)
**Current**: 3% of max mana every 0.5 seconds (`config/pickups.json:24`)
**Desired**: 3% of max mana every 2.0 seconds

**Fix**: Change `interval` from `0.5` to `2.0` in `config/pickups.json`

---

## Implementation Steps

### Task 1: Fix Fade Rectangle Coverage
**File**: `src/scenes/GameScene.ts`

1. **In `create()` (lines 111-115)**: Change fade initialization
   ```typescript
   // Before
   this.fade = this.add
     .rectangle(VIEW_W / 2, VIEW_H / 2, this.view.width + 80, this.view.height + 80, 0x05070a)
     .setDepth(900)
     .setVisible(false)
     .setScrollFactor(0);

   // After
   this.fade = this.add
     .rectangle(this.scale.width / 2, this.scale.height / 2, this.scale.width, this.scale.height, 0x05070a)
     .setDepth(900)
     .setVisible(false)
     .setScrollFactor(0);
   ```

2. **In `fitViewport()` (line 490)**: Update resize handler
   ```typescript
   // Before
   this.fade?.setSize(this.view.width + 80, this.view.height + 80).setPosition(VIEW_W / 2, VIEW_H / 2);

   // After
   this.fade?.setSize(this.scale.width, this.scale.height).setPosition(this.scale.width / 2, this.scale.height / 2);
   ```

### Task 2: Nerf Mana Regen Interval
**File**: `config/pickups.json`

Change line 24:
```json
// Before
"regen": { "percentOfMax": 0.03, "interval": 0.5 }

// After
"regen": { "percentOfMax": 0.03, "interval": 2.0 }
```

---

## Validation

### Manual Test (Area Transition)
1. Run `npm run dev`
2. Enter game, move between rooms (arrow keys or touch edges)
3. Verify black screen fully covers canvas during 120ms fade-in + 180ms fade-out
4. Test at different window widths (resize browser) — especially wide (21:9) and tall (4:3)
5. Verify no background art bleeds through at any aspect ratio

### Manual Test (Mana Regen)
1. Run `npm run dev`
2. Enter game, use a skill to drain mana below max
3. Wait without drinking mana potion
4. Observe mana bar: should tick up ~3% every 2 seconds (was ~0.5s)
5. Verify HANDOFF.md "What works" mana regen description matches new rate

### Automated Checks
- `npm run build` passes (TypeScript + Vite)
- `npm run build:single` passes (offline bundle)
- Headless smoke test (`build/smoke.mjs`) still passes

---

## Files Changed
- `src/scenes/GameScene.ts` (2 locations)
- `config/pickups.json` (1 value)

---

## Risk Assessment
- **Low risk**: Both changes are isolated, config-driven, no logic rewrites
- **Fade fix**: Uses existing `this.scale.width/height` (canvas pixels), same as other full-screen UI
- **Mana nerf**: Single config value; `ManaPool.update()` already uses `regenInterval` correctly