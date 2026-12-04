import Phaser from 'phaser';
import './styles.css';
import { BootScene } from './scenes/BootScene';
import { WeaponSelectScene } from './scenes/WeaponSelectScene';
import { GameScene } from './scenes/GameScene';
import { InspectorScene } from './scenes/InspectorScene';
import { UI, applyManifestIcons } from './ui/dom';
import { WeaponSelect } from './ui/weaponSelect';
import { input } from './systems/input';
import { bus } from './systems/bus';
import { tuning } from './config/tuning';
import type { Manifest } from './systems/assets';
import { installFpsOverlay } from './dev/fps';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 540,
  backgroundColor: '#05070a',
  pixelArt: true,
  roundPixels: true,
  // Pixel art is authored for 60 Hz. Capping keeps 90/120 Hz phones from running
  // every update+render twice as often, which halves heat and avoids throttling.
  fps: { target: 60, limit: 60, deltaHistory: 10, smoothStep: true },
  // RESIZE lets the canvas cover the whole window; each scene then zooms its
  // camera to the 540-unit art height (`fitView`), so wide screens show more
  // background art instead of black bars beside a letterboxed 960x540 canvas.
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.NO_CENTER,
  },
  render: {
    antialias: false,
    pixelArt: true,
    roundPixels: true,
    powerPreference: 'high-performance',
  },
  scene: [BootScene, WeaponSelectScene, GameScene, InspectorScene],
});

input.bind();
const ui = new UI();
const weaponSelect = new WeaponSelect();
bus.on('manifest', (m) => applyManifestIcons(m as Manifest));

if (new URLSearchParams(location.search).has('fps')) installFpsOverlay(game);

export { game, ui, weaponSelect };

(window as unknown as { __vz: unknown }).__vz = { game, ui, weaponSelect, tuning, input, bus };
