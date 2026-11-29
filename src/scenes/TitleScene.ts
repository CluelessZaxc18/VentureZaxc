import Phaser from 'phaser';
import { bus } from '../systems/bus';

export class TitleScene extends Phaser.Scene {
  private unsub: (() => void)[] = [];

  constructor() {
    super('Title');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#070a0e');
    bus.emit('title:show');
    this.unsub.push(bus.on('start', () => this.scene.start('Game')));
    this.unsub.push(bus.on('inspector:open', () => this.scene.start('Inspector', { from: 'title' })));
    this.events.once('shutdown', () => {
      for (const u of this.unsub) u();
      this.unsub = [];
    });
  }
}
