import Phaser from 'phaser';
import { allActionFiles, bodyMetrics, buildActions, ensureImages, loadManifest, roomKey } from '../systems/assets';
import { allSkillFiles, buildSkillAssets, loadSkillsManifest } from '../skills/assets';
import { allEnemyFiles, buildEnemyAssets, loadEnemiesManifest } from '../enemies/assets';
import { allItemFiles, buildItemAssets } from '../items/assets';
import { tuning } from '../config/tuning';
import { bus } from '../systems/bus';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    void this.boot();
  }

  private async boot(): Promise<void> {
    try {
      const [manifest, skillsManifest, enemiesManifest] = await Promise.all([
        loadManifest(),
        loadSkillsManifest(),
        loadEnemiesManifest(),
      ]);
      this.registry.set('manifest', manifest);
      this.registry.set('skillsManifest', skillsManifest);
      this.registry.set('enemiesManifest', enemiesManifest);
      bus.emit('manifest', manifest);

      const items = allActionFiles(manifest);
      if (skillsManifest) items.push(...allSkillFiles(skillsManifest));
      items.push(...allEnemyFiles(enemiesManifest));
      items.push(...allItemFiles(manifest));
      if (manifest.logo) items.push({ key: 'vz:logo', url: manifest.logo.src });
      if (manifest.backgrounds[0]) items.push({ key: roomKey(0), url: manifest.backgrounds[0].src });
      if (manifest.backgrounds[1]) items.push({ key: roomKey(1), url: manifest.backgrounds[1].src });

      await ensureImages(this, items);
      const actions = buildActions(this, manifest);
      this.registry.set('actions', actions);
      if (skillsManifest) this.registry.set('skillAssets', buildSkillAssets(this, skillsManifest));
      const playerBodyH = bodyMetrics(actions, tuning.charScale).bodyH;
      this.registry.set('enemyAssets', buildEnemyAssets(this, enemiesManifest, playerBodyH));
      this.registry.set('itemAssets', buildItemAssets(this, manifest));
      this.makeFxTextures();

      const params = new URLSearchParams(location.search);
      if (params.has('inspector')) this.scene.start('Inspector', { from: 'title' });
      else this.scene.start('WeaponSelect');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[boot]', err);
      bus.emit('boot:error', msg);
    }
  }

  private makeFxTextures(): void {
    if (!this.textures.exists('vz:dust')) {
      const c = this.textures.createCanvas('vz:dust', 8, 8);
      const ctx = c?.getContext();
      if (c && ctx) {
        const g = ctx.createRadialGradient(4, 4, 0, 4, 4, 4);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.55, 'rgba(255,255,255,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 8, 8);
        c.refresh();
      }
    }
    if (!this.textures.exists('vz:light')) {
      const c = this.textures.createCanvas('vz:light', 256, 256);
      const ctx = c?.getContext();
      if (c && ctx) {
        const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
        g.addColorStop(0, 'rgba(255,246,218,0.85)');
        g.addColorStop(0.5, 'rgba(255,240,205,0.28)');
        g.addColorStop(1, 'rgba(255,236,195,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);
        c.refresh();
      }
    }
  }
}
