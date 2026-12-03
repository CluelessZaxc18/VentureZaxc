import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPNGSize, decodePNG, encodePNG, resizeImage, scaleToSquare } from './png.mjs';
import { backgroundFromCorners, isGreenBackground, keyGreen, sampleCorners } from './chroma.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'assets');
const SKIP = new Set(['node_modules', '.git', 'public', 'src', 'tools', 'config', 'dist', 'dist-single', 'release', 'build', 'frames_clean', 'Casting Actions', 'Skill Projectiles', 'Skill Impact Effects', 'UI', 'Enemy Character Assets', 'Item', '.opencode', '.vscode', '.idea']);

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'file';
const nat = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

const WEAPONS = [
  ['claymore', ['claymore']],
  ['polearm', ['polearm', 'spear', 'halberd', 'lance', 'staff']],
  ['sword', ['sword', 'blade', 'saber', 'katana']],
  ['bow', ['bow', 'arrow', 'archer']],
];
const ACTIONS = [
  // Potion drinking lives in Movements/; the tokens are checked before the
  // generic set so the clips can never fall into attack/idle by accident.
  ['healing_drink', ['drinking_healing_potion']],
  ['stamina_drink', ['drinking_stamina_potion']],
  ['idle', ['idle', 'standing', 'stand', 'breathe', 'breathing']],
  ['run', ['running', 'run', 'sprint', 'walking', 'walk']],
  ['jump', ['jumping', 'jump', 'leap']],
  ['fall', ['falling', 'fall', 'descend']],
  ['dash', ['dashing', 'dash', 'roll', 'dodge']],
  ['attack', ['attacking', 'attack', 'swing', 'shoot', 'cast', 'animation']],
  ['hurt', ['hurt', 'damage', 'hit']],
  ['death', ['death', 'dying', 'dead', 'die']],
];
const ACTION_ORDER = ['idle', 'run', 'jump', 'fall', 'dash', 'attack', 'healing_drink', 'stamina_drink', 'hurt', 'death'];
const FPS = {
  idle: 6, run: 12, jump: 12, fall: 10, dash: 20, attack: 20, hurt: 12, death: 10,
  healing_drink: 10, stamina_drink: 10,
};

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (SKIP.has(e.name)) continue;
      walk(path.join(dir, e.name), out);
    } else {
      out.push(path.join(dir, e.name));
    }
  }
  return out;
}

function copyIfChanged(src, dest) {
  const s = fs.statSync(src);
  if (fs.existsSync(dest)) {
    const d = fs.statSync(dest);
    if (d.size === s.size && Math.abs(d.mtimeMs - s.mtimeMs) < 1500) return false;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  fs.utimesSync(dest, s.atime, s.mtime);
  return true;
}

function cellHasAlpha(img, x0, y0, size) {
  const d = img.data;
  for (let y = y0; y < y0 + size; y += 2) {
    let i = (y * img.width + x0) * 4 + 3;
    for (let x = 0; x < size; x += 2, i += 8) {
      if (d[i] > 8) return true;
    }
  }
  return false;
}

function detectSheet(file) {
  const { w, h } = file;
  if (w > h && w % h === 0) {
    return { frameSize: [h, h], columns: w / h, rows: 1, frameCount: w / h, confident: true };
  }
  const sizes = [256, 192, 128, 96, 64, 48, 32];
  const cands = sizes.filter((s) => w % s === 0 && h % s === 0 && (w / s) * (h / s) >= 2);
  if (!cands.length) return { frameSize: [w, h], columns: 1, rows: 1, frameCount: 1, confident: false };
  let img = null;
  try { img = decodePNG(fs.readFileSync(file.abs)); } catch { /* header only */ }
  let best = null;
  for (const s of cands) {
    const cols = w / s, rows = h / s;
    const total = cols * rows;
    let nonEmpty = 0, last = -1;
    if (img) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (cellHasAlpha(img, c * s, r * s, s)) { nonEmpty++; last = r * cols + c; }
        }
      }
    } else {
      nonEmpty = total; last = total - 1;
    }
    if (!nonEmpty) continue;
    const trimmed = last + 1;
    if (nonEmpty / trimmed < 0.5) continue;
    if (!best || s > best.s) best = { s, cols, rows, trimmed };
  }
  if (!best) return { frameSize: [w, h], columns: 1, rows: 1, frameCount: 1, confident: false };
  return { frameSize: [best.s, best.s], columns: best.cols, rows: best.rows, frameCount: best.trimmed, confident: cands.length === 1 };
}

function readAtlas(jsonAbs) {
  try {
    const j = JSON.parse(fs.readFileSync(jsonAbs, 'utf8'));
    if (!j || !j.frames) return null;
    let frames;
    if (Array.isArray(j.frames)) {
      frames = j.frames.map((f) => {
        const r = f.frame || f;
        return { name: String(f.filename || f.name || ''), x: r.x, y: r.y, w: r.w, h: r.h };
      });
    } else {
      frames = Object.entries(j.frames).map(([name, f]) => {
        const r = f.frame || f;
        return { name, x: r.x, y: r.y, w: r.w, h: r.h };
      });
    }
    frames = frames.filter((f) => Number.isFinite(f.x) && Number.isFinite(f.y) && f.w > 0 && f.h > 0);
    if (!frames.length) return null;
    return { frames: frames.sort((a, b) => nat(a.name, b.name)) };
  } catch {
    return null;
  }
}

// Optional per-frame anchors written by a sprite-sheet cutter next to the frames
// (frames.json: [{ file_name, anchor: { centerX, feetY } }]). feetY is the ground
// contact row inside the cropped frame; centerX is the body centre column.
function readFrameAnchors(dirAbs) {
  const p = path.join(dirAbs, 'frames.json');
  if (!fs.existsSync(p)) return null;
  try {
    const list = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!Array.isArray(list)) return null;
    const map = new Map();
    for (const it of list) {
      const raw = it.file_name || it.fileName || it.name || '';
      const name = norm(path.parse(String(raw)).name);
      const feetY = Number(it.anchor?.feetY);
      const centerX = Number(it.anchor?.centerX);
      if (!name || !Number.isFinite(feetY)) continue;
      map.set(name, { feetY, centerX: Number.isFinite(centerX) ? centerX : null });
    }
    return map.size ? map : null;
  } catch {
    return null;
  }
}

function detectTokens(fileNorm) {
  let weapon = null;
  for (const [w, toks] of WEAPONS) {
    if (toks.some((t) => fileNorm.includes(t))) { weapon = w; break; }
  }
  let action = null;
  for (const [a, toks] of ACTIONS) {
    if (toks.some((t) => fileNorm.includes(t))) { action = a; break; }
  }
  return { weapon, action };
}

// ---------------------------------------------------------------------------
// UI art: the weapon selection screen. It is a full-bleed picture, not character
// frames, so it bypasses the action/weapon mapping entirely.
// ---------------------------------------------------------------------------
const UI_WEAPON_REL = 'ui/weapon/weapon_selection.png';

function findWeaponSelectorArt() {
  const dir = path.join(ROOT, 'UI');
  if (!fs.existsSync(dir)) return null;
  const found = [];
  (function scan(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) scan(path.join(d, e.name));
      else if (/\.png$/i.test(e.name)) found.push(path.join(d, e.name));
    }
  })(dir);
  found.sort(nat);
  return found.find((f) => /select/i.test(path.parse(f).name)) ?? found[0] ?? null;
}

// Four panels separated by dark gutters. Column brightness dips to near-black
// inside a gutter; the centres of the three widest dips become the cut lines.
// Falls back to four equal columns when the picture does not read as a strip.
function detectWeaponPanels(img) {
  const { width: W, height: H, data: D } = img;
  const col = new Array(W).fill(0);
  for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    for (let y = 0; y < H; y += 4) {
      const i = (y * W + x) * 4;
      s += (D[i] + D[i + 1] + D[i + 2]) / 3;
      n++;
    }
    col[x] = s / n;
  }
  const runs = [];
  let start = -1;
  for (let x = 0; x < W; x++) {
    const dark = col[x] < 5;
    if (dark && start < 0) start = x;
    if (!dark && start >= 0) { runs.push([start, x - 1]); start = -1; }
  }
  if (start >= 0) runs.push([start, W - 1]);
  const gutters = runs
    .filter(([a, b]) => b - a >= W * 0.01 && a > W * 0.05 && b < W * 0.95)
    .map(([a, b]) => (a + b) / 2 / W);
  const equal = [0, 0.25, 0.5, 0.75, 1];
  const cuts = gutters.length === 3 ? [0, ...gutters, 1] : equal;
  return cuts.slice(1).map((right, i) => ({ x: cuts[i], w: right - cuts[i], y: 0.22, h: 0.56 }));
}

function readWeaponRegions(img) {
  const cfgPath = path.join(ROOT, 'config', 'weapon_select.json');
  try {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (Array.isArray(cfg.weapons) && cfg.weapons.length === 4) {
      const ok = cfg.weapons.every((w) => w && typeof w.weapon === 'string' && w.rect
        && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(w.rect[k])));
      if (ok) return cfg.weapons.map((w) => ({ weapon: w.weapon, ...w.rect }));
    }
  } catch {
    /* fall through to detection */
  }
  const detected = detectWeaponPanels(img);
  return ['sword', 'bow', 'polearm', 'claymore'].map((weapon, i) => ({ weapon, ...detected[i] }));
}

const DEBUG_DIGITS = {
  1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'],
  4: ['101', '101', '111', '001', '001'],
};

function paintRect(img, x0, y0, x1, y1, rgb, thickness = 2) {
  const { width: W, height: H, data } = img;
  const put = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255;
  };
  for (let t = 0; t < thickness; t++) {
    for (let x = x0; x <= x1; x++) { put(x, y0 + t); put(x, y1 - t); }
    for (let y = y0; y <= y1; y++) { put(x0 + t, y); put(x1 - t, y); }
  }
}

function paintDigit(img, x0, y0, digit, rgb, scale = 3) {
  const glyph = DEBUG_DIGITS[digit];
  if (!glyph) return;
  const bx = Math.max(0, x0 - 2), by = Math.max(0, y0 - 2);
  const bw = 3 * scale + 4, bh = 5 * scale + 4;
  for (let y = by; y < by + bh; y++) {
    for (let x = bx; x < bx + bw; x++) {
      const i = (y * img.width + x) * 4;
      if (i < 0 || i >= img.data.length) continue;
      img.data[i] = 8; img.data[i + 1] = 12; img.data[i + 2] = 16; img.data[i + 3] = 255;
    }
  }
  const colours = [[255, 90, 90], [90, 220, 255], [160, 255, 140], [255, 200, 80]];
  const c = rgb ?? colours[digit % colours.length];
  for (let gy = 0; gy < 5; gy++) {
    for (let gx = 0; gx < 3; gx++) {
      if (glyph[gy][gx] !== '1') continue;
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const x = bx + 2 + gx * scale + sx;
          const y = by + 2 + gy * scale + sy;
          const i = (y * img.width + x) * 4;
          img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
        }
      }
    }
  }
}

function writeWeaponDebugImage(srcAbs) {
  try {
    const img = decodePNG(fs.readFileSync(srcAbs));
    const regions = readWeaponRegions(img);
    const outW = Math.min(img.width, 1200);
    const outH = Math.round((img.height * outW) / img.width);
    const small = { width: outW, height: outH, data: resizeImage(img, outW, outH) };
    const colours = [[255, 90, 90], [90, 220, 255], [160, 255, 140], [255, 200, 80]];
    regions.forEach((r, i) => {
      const x0 = Math.round(r.x * outW), y0 = Math.round(r.y * outH);
      const x1 = Math.round((r.x + r.w) * outW) - 1, y1 = Math.round((r.y + r.h) * outH) - 1;
      paintRect(small, x0, y0, x1, y1, colours[i % 4], 2);
      paintDigit(small, x0 + 6, y0 + 6, i + 1, colours[i % 4], Math.max(2, Math.round(outW / 400)));
    });
    const outDir = path.join(ROOT, 'build', 'ui-debug');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'weapon-select.png'), encodePNG(outW, outH, small.data));
    return regions;
  } catch (err) {
    console.warn('[assets] weapon debug image failed: ' + err.message);
    return null;
  }
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });

  const all = walk(ROOT);
  const images = all.filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
  const jsons = all.filter((f) => /\.json$/i.test(f));

  const jsonByBase = new Map();
  for (const j of jsons) {
    const key = path.join(path.dirname(j), path.parse(j).name).toLowerCase();
    jsonByBase.set(key, j);
  }

  const overridesPath = path.join(ROOT, 'config', 'assets.override.json');
  let overrides = {};
  try {
    const raw = JSON.parse(fs.readFileSync(overridesPath, 'utf8'));
    overrides = raw.actions || raw || {};
  } catch { overrides = {}; }

  const usedDest = new Map();
  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    base: 'assets',
    actions: [],
    backgrounds: [],
    projectiles: [],
    logo: null,
    icons: [],
    unmapped: [],
    warnings: [],
  };

  const groups = new Map();
  const chromaStats = [];
  let copied = 0, skipped = 0;
  const logoFiles = [];

  for (const abs of images) {
    const rel = path.relative(ROOT, abs);
    const dirRel = path.relative(ROOT, path.dirname(abs));
    const dirNorm = dirRel ? dirRel.split(path.sep).map(norm).join('/') : '';
    const base = path.parse(abs).name;
    const ext = path.extname(abs).toLowerCase();
    const nameNorm = norm(base);
    // Retired art: the original 6-frame weapon animations were replaced by NEW Weapon NA.
    if (/animation\s*frame\s*\d*/i.test(base)) continue;
    // Sprite-cutter contact sheet, not game art.
    if (/^contact[\s_-]*sheet\b/i.test(base)) continue;
    const buf = fs.readFileSync(abs);
    const size = ext === '.png' ? readPNGSize(buf) : null;
    const file = { abs, rel, dirRel, dirNorm, base, nameNorm, ext, w: size?.w || 0, h: size?.h || 0 };

    let destRel;
    if (/logo/i.test(base)) {
      destRel = 'logo_icon' + ext;
      logoFiles.push(file);
    } else if (/background/i.test(base) || /background/i.test(dirRel)) {
      destRel = 'backgrounds/' + norm(base) + ext;
    } else if (dirNorm) {
      destRel = dirNorm + '/' + norm(base) + ext;
    } else {
      destRel = norm(base) + ext;
    }
    if (usedDest.has(destRel) && usedDest.get(destRel) !== rel) {
      destRel = (dirNorm ? dirNorm + '/' : '') + norm(base) + '_' + (manifest.unmapped.length + 2) + ext;
    }
    usedDest.set(destRel, rel);
    const destAbs = path.join(OUT, destRel);
    if (copyIfChanged(abs, destAbs)) copied++; else skipped++;

    file.src = 'assets/' + destRel.split(path.sep).join('/');
    file.destAbs = destAbs;

    if (/background/i.test(base) || /background/i.test(dirRel)) {
      if (!size) { manifest.warnings.push('background without readable size: ' + rel); continue; }
      const numMatch = base.match(/(\d+)\s*$/);
      manifest.backgrounds.push({
        id: norm(base),
        index: numMatch ? parseInt(numMatch[1], 10) : manifest.backgrounds.length + 1,
        src: file.src,
        w: file.w,
        h: file.h,
      });
      continue;
    }
    if (/logo/i.test(base)) continue;

    const { weapon, action } = detectTokens(nameNorm);
    if (!action) {
      // Standalone projectile art (e.g. bow_projectile.png) is not an animation.
      if (/projectile/i.test(nameNorm)) {
        manifest.projectiles.push({ id: nameNorm, weapon, src: file.src, w: file.w, h: file.h });
        continue;
      }
      manifest.unmapped.push({ src: file.src, source: rel.split(path.sep).join('/'), w: file.w, h: file.h, reason: 'no action token in name' });
      continue;
    }
    const id = weapon ? weapon + '_' + action : action;
    if (!groups.has(id)) groups.set(id, { id, weapon, action, files: [] });
    groups.get(id).files.push(file);
  }

  manifest.backgrounds.sort((a, b) => a.index - b.index || nat(a.id, b.id));

  for (const g of groups.values()) {
    g.files.sort((a, b) => nat(a.base, b.base));
    const anchors = readFrameAnchors(path.dirname(g.files[0].abs));
    if (anchors) {
      for (const f of g.files) {
        const a = anchors.get(f.nameNorm);
        if (!a || !f.h) continue;
        const bottom = f.h - 1 - Math.round(a.feetY);
        if (bottom >= -4 && bottom < f.h) f.anchorBottom = bottom;
        if (a.centerX != null) f.anchorX = a.centerX;
      }
    }
    const packFile = (f) => {
      const out = { src: f.src, w: f.w, h: f.h };
      if (Number.isFinite(f.anchorBottom)) out.anchorBottom = f.anchorBottom;
      if (Number.isFinite(f.anchorX)) out.anchorX = Math.round(f.anchorX * 10) / 10;
      return out;
    };
    const first = g.files[0];
    let entry = {
      id: g.id,
      label: (g.weapon ? g.weapon + ' ' : '') + g.action,
      weapon: g.weapon,
      action: g.action,
      source: 'frames',
      files: g.files.map(packFile),
      frameSize: [Math.max(...g.files.map((f) => f.w || 0)), Math.max(...g.files.map((f) => f.h || 0))],
      columns: g.files.length,
      rows: 1,
      frameCount: g.files.length,
      fps: FPS[g.action] || 12,
      loop: g.action === 'idle' || g.action === 'run',
      needsConfirmation: false,
      align: 'action',
      facing: 'right',
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    };

    if (g.files.length === 1) {
      const f = g.files[0];
      const atlasPath = jsonByBase.get(path.join(path.dirname(f.abs), path.parse(f.abs).name).toLowerCase());
      const atlas = atlasPath ? readAtlas(atlasPath) : null;
      if (atlas) {
        entry.source = 'atlas';
        entry.atlas = { image: f.src, frames: atlas.frames };
        entry.frameSize = [Math.max(...atlas.frames.map((fr) => fr.w)), Math.max(...atlas.frames.map((fr) => fr.h))];
        entry.frameCount = atlas.frames.length;
        entry.columns = 1;
        entry.rows = 1;
      } else {
        const sheet = detectSheet(f);
        entry.source = 'sheet';
        entry.frameSize = sheet.frameSize;
        entry.columns = sheet.columns;
        entry.rows = sheet.rows;
        entry.frameCount = sheet.frameCount;
        entry.needsConfirmation = !sheet.confident;
        if (!sheet.confident) manifest.warnings.push('uncertain sheet grid for ' + f.src + ' (using whole image)');
      }
    }

    const ov = { ...(overrides[entry.id] || {}) };
    for (const f of g.files) {
      const o = overrides[f.src] || overrides[f.rel.split(path.sep).join('/')];
      if (o) Object.assign(ov, o);
    }
    if (ov.name) entry.label = ov.name;
    if (Number.isFinite(ov.fps)) entry.fps = ov.fps;
    if (typeof ov.loop === 'boolean') entry.loop = ov.loop;
    if (Array.isArray(ov.frameSize) && ov.frameSize.length === 2) entry.frameSize = ov.frameSize;
    if (Number.isFinite(ov.columns)) entry.columns = ov.columns;
    if (Number.isFinite(ov.rows)) entry.rows = ov.rows;
    if (Number.isFinite(ov.frameCount)) entry.frameCount = ov.frameCount;
    if (ov.align === 'frame' || ov.align === 'action') entry.align = ov.align;
    if (ov.facing === 'left' || ov.facing === 'right') entry.facing = ov.facing;
    if (Number.isFinite(ov.scale)) entry.scale = ov.scale;
    if (Number.isFinite(ov.offsetX)) entry.offsetX = ov.offsetX;
    if (Number.isFinite(ov.offsetY)) entry.offsetY = ov.offsetY;
    if (ov.needsConfirmation === true) entry.needsConfirmation = true;

    // Bake-time downscale, so art drawn at a different resolution (e.g. the high-res
    // idle frames) is rasterised down to the same pixel density as the other actions
    // instead of being crushed by nearest-neighbour scaling at runtime.
    if (Number.isFinite(ov.resize) && ov.resize > 0 && ov.resize !== 1) {
      if (entry.source !== 'frames') {
        manifest.warnings.push('resize only supports multi-frame actions: ' + entry.id);
      } else {
        for (const f of g.files) {
          if (!f.w || !f.h) continue;
          const dw = Math.max(1, Math.round(f.w * ov.resize));
          const dh = Math.max(1, Math.round(f.h * ov.resize));
          if (dw === f.w && dh === f.h) continue;
          const sx = dw / f.w;
          const sy = dh / f.h;
          try {
            const img = decodePNG(fs.readFileSync(f.destAbs));
            fs.writeFileSync(f.destAbs, encodePNG(dw, dh, resizeImage(img, dw, dh)));
            if (Number.isFinite(f.anchorBottom)) f.anchorBottom = Math.round(f.anchorBottom * sy);
            if (Number.isFinite(f.anchorX)) f.anchorX = f.anchorX * sx;
            f.w = dw;
            f.h = dh;
          } catch (err) {
            manifest.warnings.push('resize failed for ' + f.src + ': ' + err.message);
          }
        }
        entry.files = g.files.map(packFile);
        entry.frameSize = [Math.max(...g.files.map((f) => f.w)), Math.max(...g.files.map((f) => f.h))];
      }
    }

    // The drink clips are the only player art that ships on a #00ff00 background,
    // so the key is applied here (after any bake-time resize) and reported.
    if (g.action === 'healing_drink' || g.action === 'stamina_drink') {
      let removed = 0, greenEdgeRemaining = 0;
      for (const f of g.files) {
        try {
          const img = decodePNG(fs.readFileSync(f.destAbs));
          const bg = backgroundFromCorners(sampleCorners(img));
          if (!isGreenBackground(bg)) continue;
          const stats = keyGreen(img, bg);
          fs.writeFileSync(f.destAbs, encodePNG(img.width, img.height, img.data));
          removed += stats.removed;
          greenEdgeRemaining += stats.greenEdgeRemaining;
        } catch (err) {
          manifest.warnings.push('chroma key failed for ' + f.src + ': ' + err.message);
        }
      }
      chromaStats.push({ id: entry.id, removed, greenEdgeRemaining });
    }

    manifest.actions.push(entry);
  }

  manifest.actions.sort((a, b) => {
    const ai = ACTION_ORDER.indexOf(a.action), bi = ACTION_ORDER.indexOf(b.action);
    if (ai !== bi) return ai - bi;
    return String(a.weapon || '').localeCompare(String(b.weapon || ''));
  });

  // logo + square icons
  const logo = logoFiles[0];
  if (logo) {
    manifest.logo = { src: logo.src, w: logo.w, h: logo.h };
    try {
      const img = decodePNG(fs.readFileSync(logo.abs));
      fs.mkdirSync(path.join(OUT, 'icons'), { recursive: true });
      for (const size of [192, 512]) {
        const px = scaleToSquare(img, size);
        const iconRel = 'icons/icon-' + size + '.png';
        fs.writeFileSync(path.join(OUT, iconRel), encodePNG(size, size, px));
        manifest.icons.push({ src: 'assets/' + iconRel, sizes: size + 'x' + size, w: size, h: size });
      }
    } catch (err) {
      manifest.warnings.push('icon generation failed: ' + err.message);
      manifest.icons.push({ src: logo.src, sizes: logo.w + 'x' + logo.h, w: logo.w, h: logo.h });
    }
  } else {
    manifest.warnings.push('no logo image found');
  }

  manifest.unmapped.sort((a, b) => nat(a.source, b.source));
  manifest.projectiles.sort((a, b) => nat(a.id, b.id));

  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

  // Drop generated copies that are no longer referenced (e.g. retired art).
  const keep = new Set(['assets/manifest.json']);
  for (const a of manifest.actions) for (const f of a.files) keep.add(f.src);
  for (const b of manifest.backgrounds) keep.add(b.src);
  for (const p of manifest.projectiles) keep.add(p.src);
  if (manifest.logo) keep.add(manifest.logo.src);
  for (const i of manifest.icons) keep.add(i.src);
  // The weapon selector is not an action, so it is copied by hand and pinned here.
  const uiSrc = findWeaponSelectorArt();
  if (uiSrc) {
    copyIfChanged(uiSrc, path.join(OUT, UI_WEAPON_REL));
    keep.add('assets/' + UI_WEAPON_REL);
  } else {
    manifest.warnings.push('no weapon selector art found in UI/');
  }
  for (const abs of walk(OUT)) {
    const rel = 'assets/' + path.relative(OUT, abs).split(path.sep).join('/');
    // assets/shots is a committed gallery, not generated art.
    if (!keep.has(rel) && !rel.startsWith('assets/shots/')) fs.unlinkSync(abs);
  }
  const dirs = [];
  (function scan(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const p = path.join(d, e.name);
      scan(p);
      dirs.push(p);
    }
  })(OUT);
  for (const d of dirs) {
    try {
      if (!fs.readdirSync(d).length) fs.rmdirSync(d);
    } catch {
      /* ignore */
    }
  }

  const webmanifest = {
    name: 'VentureZaxc',
    short_name: 'VentureZaxc',
    description: 'VentureZaxc - 2D pixel side-view action roam test',
    start_url: './',
    scope: './',
    display: 'fullscreen',
    display_override: ['fullscreen', 'standalone'],
    orientation: 'landscape',
    background_color: '#080a0d',
    theme_color: '#080a0d',
    icons: manifest.icons.map((i) => ({ src: i.src, sizes: i.sizes, type: 'image/png', purpose: 'any' })),
  };
  fs.writeFileSync(path.join(ROOT, 'public', 'manifest.webmanifest'), JSON.stringify(webmanifest, null, 2) + '\n');

  const uiRegions = uiSrc ? writeWeaponDebugImage(uiSrc) : null;
  if (uiRegions) {
    console.log('[assets] weapon selector regions (fractions): ' + uiRegions.map((r) => r.weapon + ' x=' + r.x.toFixed(3) + ' w=' + r.w.toFixed(3)).join(', '));
  }

  const lines = [];
  lines.push('VentureZaxc asset report');
  lines.push('generated: ' + manifest.generatedAt);
  lines.push('copied: ' + copied + '  skipped (unchanged): ' + skipped);
  lines.push('');
  lines.push('ACTIONS (' + manifest.actions.length + ')');
  for (const a of manifest.actions) {
    lines.push(
      '  ' + a.id.padEnd(18) +
      ' source=' + a.source.padEnd(7) +
      ' frames=' + String(a.frameCount).padEnd(3) +
      ' size=' + a.frameSize.join('x').padEnd(9) +
      ' grid=' + a.columns + 'x' + a.rows +
      ' fps=' + a.fps +
      (a.needsConfirmation ? '  [NEEDS CONFIRMATION]' : '')
    );
  }
  lines.push('');
  for (const c of chromaStats) {
    lines.push('CHROMA ' + c.id + ': removed=' + c.removed + ' greenEdgeLeft=' + c.greenEdgeRemaining);
  }
  lines.push('');
  lines.push('BACKGROUNDS (' + manifest.backgrounds.length + ')');
  for (const b of manifest.backgrounds) lines.push('  ' + b.index + '. ' + b.id + '  ' + b.w + 'x' + b.h + '  ' + b.src);
  lines.push('');
  lines.push('LOGO: ' + (manifest.logo ? manifest.logo.src + ' ' + manifest.logo.w + 'x' + manifest.logo.h : 'none'));
  lines.push('ICONS: ' + manifest.icons.map((i) => i.sizes).join(', '));
  lines.push('UI: ' + (uiSrc ? 'assets/' + UI_WEAPON_REL + ' (weapon selector)' : 'none'));
  lines.push('PROJECTILES (' + manifest.projectiles.length + ')');
  for (const p of manifest.projectiles) lines.push('  ' + p.id + '  ' + p.w + 'x' + p.h + '  ' + p.src);
  lines.push('');
  lines.push('UNMAPPED (' + manifest.unmapped.length + ')');
  for (const u of manifest.unmapped) lines.push('  ' + u.source + '  (' + u.reason + ')');
  if (manifest.warnings.length) {
    lines.push('');
    lines.push('WARNINGS (' + manifest.warnings.length + ')');
    for (const w of manifest.warnings) lines.push('  ' + w);
  }
  fs.writeFileSync(path.join(ROOT, 'assets_report.txt'), lines.join('\n') + '\n');

  for (const c of chromaStats) console.log('[assets] chroma ' + c.id + ' removed=' + c.removed + ' greenEdgeLeft=' + c.greenEdgeRemaining);
  console.log('[assets] actions=' + manifest.actions.length + ' backgrounds=' + manifest.backgrounds.length + ' projectiles=' + manifest.projectiles.length + ' unmapped=' + manifest.unmapped.length + ' copied=' + copied + ' skipped=' + skipped);
}

main();
