import Phaser from 'phaser';
import './styles.css';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { GameScene } from './scenes/GameScene';
import { InspectorScene } from './scenes/InspectorScene';
import { UI, applyManifestToTitle } from './ui/dom';
import { input } from './systems/input';
import { bus } from './systems/bus';
import { tuning } from './config/tuning';
import type { Manifest } from './systems/assets';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 540,
  backgroundColor: '#05070a',
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: {
    antialias: false,
    pixelArt: true,
    roundPixels: true,
    powerPreference: 'high-performance',
  },
  scene: [BootScene, TitleScene, GameScene, InspectorScene],
});

input.bind();
const ui = new UI(game);
bus.on('manifest', (m) => applyManifestToTitle(m as Manifest));

export { game, ui };

(window as unknown as { __vz: unknown }).__vz = { game, ui, tuning, input, bus };
