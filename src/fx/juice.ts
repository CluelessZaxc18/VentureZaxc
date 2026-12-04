import Phaser from 'phaser';

interface Particle {
  img: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  life: number;
  max: number;
  grav: number;
  drag: number;
  fade: number;
  baseAlpha: number;
}

interface Trail {
  img: Phaser.GameObjects.Image;
  life: number;
  max: number;
}

interface Line {
  r: Phaser.GameObjects.Rectangle;
  vx: number;
  life: number;
  max: number;
}

const MAX_PARTICLES = 160;
const MAX_TRAILS = 24;
const MAX_LINES = 12;

export class Juice {
  private scene: Phaser.Scene;
  private particles: Particle[] = [];
  private trails: Trail[] = [];
  private lines: Line[] = [];
  // Freed game objects stay in the scene, hidden, and are reused instead of being
  // created and destroyed per particle. That removes the display-list churn and
  // the steady allocation/GC load that showed up as micro-stutter on phones.
  private particlePool: Phaser.GameObjects.Image[] = [];
  private trailPool: Phaser.GameObjects.Image[] = [];
  private linePool: Phaser.GameObjects.Rectangle[] = [];
  private shakeT = 0;
  private shakeDur = 1;
  private shakeAmp = 0;
  private freeze = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  get frozen(): boolean {
    return this.freeze > 0;
  }

  hitstop(ms: number): void {
    this.freeze = Math.max(this.freeze, ms / 1000);
  }

  shake(amp: number, ms: number): void {
    if (amp <= 0) return;
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeT = Math.max(this.shakeT, ms / 1000);
    this.shakeDur = Math.max(this.shakeDur, ms / 1000);
  }

  shakeOffset(): { x: number; y: number } {
    if (this.shakeT <= 0 || this.shakeAmp <= 0) return { x: 0, y: 0 };
    const k = Phaser.Math.Clamp(this.shakeT / Math.max(0.001, this.shakeDur), 0, 1);
    const a = this.shakeAmp * k;
    return { x: Math.round((Math.random() * 2 - 1) * a), y: Math.round((Math.random() * 2 - 1) * a) };
  }

  private takeParticle(): Phaser.GameObjects.Image {
    return this.particlePool.pop() ?? this.scene.add.image(0, 0, 'vz:dust');
  }

  private takeTrail(): Phaser.GameObjects.Image {
    return this.trailPool.pop() ?? this.scene.add.image(0, 0, 'vz:dust');
  }

  private takeLine(): Phaser.GameObjects.Rectangle {
    return this.linePool.pop() ?? this.scene.add.rectangle(0, 0, 1, 1, 0xd8f6ff, 0.5);
  }

  private spawn(x: number, y: number, vx: number, vy: number, life: number, size: number, color: number, alpha: number, grav = 0, drag = 0): void {
    if (this.particles.length >= MAX_PARTICLES) {
      const old = this.particles.shift();
      if (old) {
        old.img.setVisible(false);
        this.particlePool.push(old.img);
      }
    }
    const img = this.takeParticle();
    img
      .setTexture('vz:dust')
      .setVisible(true)
      .setDepth(19)
      .setTint(color)
      .setDisplaySize(size, size)
      .setAlpha(alpha)
      .setPosition(Math.round(x), Math.round(y));
    this.particles.push({ img, vx, vy, life, max: life, grav, drag, fade: 1, baseAlpha: alpha });
  }

  dust(x: number, y: number, dir: number, count: number, spread: number): void {
    for (let i = 0; i < count; i++) {
      const life = 0.28 + Math.random() * 0.3;
      const size = 2 + Math.random() * 3;
      const vx = -dir * (10 + Math.random() * spread) + (Math.random() * 2 - 1) * 14;
      const vy = -(6 + Math.random() * 26);
      this.spawn(x + (Math.random() * 2 - 1) * 6, y - 1, vx, vy, life, size, 0xdfe9ef, 0.5, 26, 3.2);
    }
  }

  ring(x: number, y: number, count: number, color = 0xffffff): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const sp = 45 + Math.random() * 55;
      this.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp * 0.7, 0.24 + Math.random() * 0.18, 2 + Math.random() * 2, color, 0.55, 10, 2.5);
    }
  }

  land(x: number, y: number, power: number): void {
    const n = Math.round(4 + power * 9);
    for (let i = 0; i < n; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const sp = 20 + Math.random() * 70 * power;
      this.spawn(x + side * (4 + Math.random() * 10), y - 1, side * sp, -(8 + Math.random() * 30 * power), 0.3 + Math.random() * 0.35, 2 + Math.random() * 4, 0xe6eef2, 0.5, 30, 3);
    }
  }

  trail(sprite: Phaser.GameObjects.Image): void {
    if (this.trails.length >= MAX_TRAILS) {
      const old = this.trails.shift();
      if (old) {
        old.img.setVisible(false);
        this.trailPool.push(old.img);
      }
    }
    const img = this.takeTrail();
    img
      .setTexture(sprite.texture.key, sprite.frame.name)
      .setVisible(true)
      .setOrigin(sprite.originX, sprite.originY)
      .setScale(sprite.scaleX, sprite.scaleY)
      .setFlipX(sprite.flipX)
      .setRotation(sprite.rotation)
      .setPosition(sprite.x, sprite.y)
      .setTint(0x8fe3ff)
      .setAlpha(0.38)
      .setDepth(17);
    this.trails.push({ img, life: 0.22, max: 0.22 });
  }

  speedLines(x: number, y: number, dir: number): void {
    for (let i = 0; i < 2; i++) {
      const w = 14 + Math.random() * 26;
      const h = Math.random() < 0.5 ? 1 : 2;
      const yy = y - 20 - Math.random() * 90;
      if (this.lines.length >= MAX_LINES) {
        const old = this.lines.shift();
        if (old) {
          old.r.setVisible(false);
          this.linePool.push(old.r);
        }
      }
      const r = this.takeLine();
      r
        .setSize(w, h)
        .setVisible(true)
        .setPosition(Math.round(x + (Math.random() * 2 - 1) * 10), Math.round(yy))
        .setFillStyle(0xd8f6ff, 0.5)
        .setAlpha(1)
        .setOrigin(dir > 0 ? 1 : 0, 0.5)
        .setDepth(21);
      this.lines.push({ r, vx: -dir * (260 + Math.random() * 240), life: 0.14 + Math.random() * 0.1, max: 0.24 });
    }
  }

  update(dt: number): void {
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      if (this.shakeT === 0) this.shakeAmp = 0;
    }
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - dt);
      return;
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.img.setVisible(false);
        this.particlePool.push(p.img);
        this.particles.splice(i, 1);
        continue;
      }
      p.vx -= p.vx * p.drag * dt;
      p.vy += p.grav * dt;
      p.img.x = Math.round(p.img.x + p.vx * dt);
      p.img.y = Math.round(p.img.y + p.vy * dt);
      p.img.setAlpha(p.baseAlpha * Math.max(0, p.life / p.max));
    }
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const t = this.trails[i];
      t.life -= dt;
      if (t.life <= 0) {
        t.img.setVisible(false);
        this.trailPool.push(t.img);
        this.trails.splice(i, 1);
        continue;
      }
      t.img.setAlpha(0.38 * (t.life / t.max));
    }
    for (let i = this.lines.length - 1; i >= 0; i--) {
      const l = this.lines[i];
      l.life -= dt;
      if (l.life <= 0) {
        l.r.setVisible(false);
        this.linePool.push(l.r);
        this.lines.splice(i, 1);
        continue;
      }
      l.r.x += l.vx * dt;
      l.r.setAlpha(0.5 * (l.life / l.max));
    }
  }

  /** Scene teardown: the display list destroys the objects anyway, so just drop refs. */
  clear(): void {
    this.particles.length = 0;
    this.trails.length = 0;
    this.lines.length = 0;
    this.particlePool.length = 0;
    this.trailPool.length = 0;
    this.linePool.length = 0;
  }
}
