import Phaser from 'phaser';
import { bus } from '../systems/bus';

// First screen of the game. The picture, hotspots and animation live in the DOM
// overlay (src/ui/weaponSelect.ts); this scene is the state that waits for a pick.
export class WeaponSelectScene extends Phaser.Scene {
  private unsub: (() => void)[] = [];

  constructor() {
    super('WeaponSelect');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#070a0e');
    bus.emit('weaponselect:show');
    this.unsub.push(bus.on('start', () => this.scene.start('Game')));
    this.unsub.push(bus.on('inspector:open', () => this.scene.start('Inspector', { from: 'title' })));
    this.events.once('shutdown', () => {
      for (const u of this.unsub) u();
      this.unsub = [];
    });
  }
}
