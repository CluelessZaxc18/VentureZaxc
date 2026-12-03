import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePNG, encodePNG } from './png.mjs';

/**
 * Item art step. `prepare-assets.mjs` skips `Item/` (SKIP set) so the player
 * action mapping never sees these files; this step owns them.
 *
 * One item = one subfolder under `Item/`, or one flat `Item/<Thing>.png`.
 * File names decide the groups: a name containing `Drink` is the drinking
 * animation, everything else is the pickup icon (also used for the HUD button).
 * Frames are ordered by the integer in the name, never by directory listing.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'Item');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'items');
const DEBUG_DIR = path.join(ROOT, 'build', 'item-debug');
const REPORT = path.join(ROOT, 'assets_report.txt');
const MAIN_MANIFEST = path.join(ROOT, 'public', 'assets', 'manifest.json');
const OVERRIDES = path.join(ROOT, 'config', 'assets.override.json');

// Same keying constants as the enemy step, so the green is removed identically.
const GREEN_TOLERANCE = 40;

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'item';
const nat = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

function rgbHueDeg(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return -1;
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

function sampleCorners(img) {
  const { width: w, height: h, data: d } = img;
  return [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => {
    const i = (y * w + x) * 4;
    return [d[i], d[i + 1], d[i + 2], d[i + 3]];
  });
}

function backgroundFromCorners(corners) {
  const solid = corners.filter(([, , , a]) => a > 200);
  if (!solid.length) return null;
  const med = (k) => {
    const v = solid.map((c) => c[k]).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  };
  return [med(0), med(1), med(2)];
}

function isGreenBackground(bg) {
  if (!bg) return false;
  const [r, g, b] = bg;
  if (g < 120 || g <= r + 40 || g <= b + 40) return false;
  const hue = rgbHueDeg(r, g, b);
  return hue >= 70 && hue <= 160;
}

function keyGreen(img, bg, passes = 3) {
  const { width: w, height: h, data: d } = img;
  const [bgR, bgG, bgB] = bg;
  let removed = 0;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const near =
      Math.abs(r - bgR) <= GREEN_TOLERANCE &&
      Math.abs(g - bgG) <= GREEN_TOLERANCE &&
      Math.abs(b - bgB) <= GREEN_TOLERANCE;
    // Enclosed gaps and anti-aliased pockets can sit outside the per-channel
    // tolerance; catch strong green with low red/blue as well.
    const pocket = g > 120 && r < 110 && b < 110 && g - Math.max(r, b) >= 50;
    if (!near && !pocket) continue;
    // Never key a pixel that is not actually green-dominant (dark outline, glow).
    if (g <= r + 10 || g <= b + 20) continue;
    const hue = rgbHueDeg(r, g, b);
    if (hue < 70 || hue > 160) continue;
    d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0;
    removed++;
  }

  // Despill green-tinted pixels touching transparency; dark outlines stay.
  const opaqueAt = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  const edgeAt = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        if (!opaqueAt(x + dx, y + dy)) return true;
      }
    }
    return false;
  };
  for (let pass = 0; pass < passes; pass++) {
    let changed = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] === 0 || !edgeAt(x, y)) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const maxCh = Math.max(r, g, b);
        if (maxCh < 45) continue;
        if (g <= r + 8) continue;
        const excess = g - Math.max(r, b);
        if (excess <= 12) continue;
        const hue = rgbHueDeg(r, g, b);
        if (hue < 70 || hue > 200) continue;
        if (maxCh > 100 && g > r + 45 && g > b + 30) {
          d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0;
          removed++;
        } else {
          const cap = Math.max(r, b) + 2;
          if (g > cap) {
            d[i + 1] = cap;
            changed++;
          }
        }
      }
    }
    if (!changed) break;
  }

  let greenEdgeRemaining = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] <= 8 || !edgeAt(x, y)) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (Math.max(r, g, b) < 45) continue;
      const hue = rgbHueDeg(r, g, b);
      if (hue >= 75 && hue <= 160 && g - Math.max(r, b) > 12) greenEdgeRemaining++;
    }
  }
  return { removed, greenEdgeRemaining };
}

function countGreenEdge(img) {
  const { width: w, height: h, data: d } = img;
  const opaqueAt = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  let count = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] <= 8) continue;
      let edge = false;
      for (let dy = -1; dy <= 1 && !edge; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          if (!opaqueAt(x + dx, y + dy)) { edge = true; break; }
        }
      }
      if (!edge) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (Math.max(r, g, b) < 45) continue;
      const hue = rgbHueDeg(r, g, b);
      if (hue >= 75 && hue <= 160 && g - Math.max(r, b) > 12) count++;
    }
  }
  return count;
}

/** Icons are single objects: the full opaque box is the useful anchor. */
function opaqueBBox(img) {
  const { width: w, height: h, data: d } = img;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] <= 8) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  return { bbox: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } };
}

function makeContactSheet(tiles, bgRgb, outPath) {
  if (!tiles.length) return;
  const cols = 4;
  const rows = Math.ceil(tiles.length / cols);
  const pad = 6;
  const cellW = Math.max(...tiles.map((t) => t.img.width)) + pad * 2;
  const cellH = Math.max(...tiles.map((t) => t.img.height)) + pad * 2;
  const W = cols * cellW;
  const H = rows * cellH;
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    out[i * 4] = bgRgb[0];
    out[i * 4 + 1] = bgRgb[1];
    out[i * 4 + 2] = bgRgb[2];
    out[i * 4 + 3] = 255;
  }
  tiles.forEach((t, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const ox = col * cellW + Math.floor((cellW - t.img.width) / 2);
    const oy = row * cellH + Math.floor((cellH - t.img.height) / 2);
    const { width: fw, height: fh, data: fd } = t.img;
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const si = (y * fw + x) * 4;
        const a = fd[si + 3] / 255;
        if (a <= 0) continue;
        const di = ((oy + y) * W + (ox + x)) * 4;
        out[di] = Math.round(fd[si] * a + out[di] * (1 - a));
        out[di + 1] = Math.round(fd[si + 1] * a + out[di + 1] * (1 - a));
        out[di + 2] = Math.round(fd[si + 2] * a + out[di + 2] * (1 - a));
      }
    }
  });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, encodePNG(W, H, out));
}

function walkPng(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) walkPng(path.join(dir, e.name), out);
    else if (/\.png$/i.test(e.name)) out.push(path.join(dir, e.name));
  }
  return out;
}

/**
 * Folder shape: `Item/Healing Potion/*.png` -> item from the folder name.
 * Flat shape: `Item/Drinking Healing Potion Frame 2.png` -> item from the name
 * with the `Drinking`/`Frame N` noise removed, so both shapes group the same.
 */
function parseItemFile(abs) {
  const rel = path.relative(SRC, abs);
  const parts = rel.split(path.sep);
  const stem = path.parse(parts[parts.length - 1]).name;
  const inFolder = parts.length > 1;
  const isDrink = /drink/i.test(stem);
  const num = stem.match(/(\d+)(?!.*\d)/);
  const frame = num ? parseInt(num[1], 10) : 1;
  const itemName = inFolder
    ? parts[0]
    : stem
        .replace(/\bframe\s*\d+\b/i, '')
        .replace(/drink(?:ing)?\s*/i, '')
        .replace(/\s+/g, ' ')
        .trim();
  return { abs, rel: rel.split(path.sep).join('/'), stem, itemName, isDrink, frame };
}

function loadOverrides() {
  try {
    return JSON.parse(fs.readFileSync(OVERRIDES, 'utf8')) ?? {};
  } catch {
    return {};
  }
}

function main() {
  if (!fs.existsSync(SRC)) {
    console.log('[items] no Item/ folder, nothing to do');
    return;
  }
  const files = walkPng(SRC).map(parseItemFile);
  if (!files.length) {
    console.log('[items] no PNGs under Item/, nothing to do');
    return;
  }

  const byItem = new Map();
  for (const f of files) {
    const id = norm(f.itemName);
    if (!byItem.has(id)) byItem.set(id, { id, name: f.itemName, icons: [], drinks: [], sources: [] });
    const it = byItem.get(id);
    it.sources.push(f.rel);
    (f.isDrink ? it.drinks : it.icons).push(f);
  }

  const overrides = loadOverrides();
  const manifest = JSON.parse(fs.readFileSync(MAIN_MANIFEST, 'utf8'));
  const items = [];
  const report = [];
  const keep = new Set();
  let removedTotal = 0;
  let greenEdgeTotal = 0;

  for (const it of [...byItem.values()].sort((a, b) => nat(a.id, b.id))) {
    it.icons.sort((a, b) => a.frame - b.frame || nat(a.stem, b.stem));
    it.drinks.sort((a, b) => a.frame - b.frame || nat(a.stem, b.stem));
    const o = overrides.items?.[it.id] ?? {};
    const notes = [];
    if (it.icons.length > 1) notes.push(`icon group has ${it.icons.length} files; using the first`);
    if (!it.drinks.length) {
      notes.push(`no Drink group in Item/; drinking uses player action ${it.id.replace(/_potion$/, '')}_drink`);
    }
    if (!it.icons.length) notes.push('no icon file; using the first drink frame as the icon');

    let removed = 0;
    let greenEdge = 0;
    const tiles = [];

    const writeFrame = (f, outName) => {
      const raw = decodePNG(fs.readFileSync(f.abs));
      const bg = backgroundFromCorners(sampleCorners(raw));
      let img = raw;
      if (isGreenBackground(bg)) {
        const ks = keyGreen(img, bg);
        removed += ks.removed;
        greenEdge += ks.greenEdgeRemaining;
      } else {
        greenEdge += countGreenEdge(img);
      }
      const measured = opaqueBBox(img);
      if (!measured) return null;
      const rel = `${it.id}/${outName}`;
      const destAbs = path.join(OUT_DIR, rel);
      fs.mkdirSync(path.dirname(destAbs), { recursive: true });
      fs.writeFileSync(destAbs, encodePNG(img.width, img.height, img.data));
      const src = 'assets/items/' + rel;
      keep.add(src);
      tiles.push({ img });
      return { frame: f.frame, src, w: img.width, h: img.height, bbox: measured.bbox };
    };

    const iconFile = it.icons[0] ?? it.drinks[0];
    const icon = writeFrame(iconFile, 'icon.png');
    const drinkFrames = [];
    for (const f of it.drinks) {
      const out = writeFrame(f, `drink_${String(f.frame).padStart(2, '0')}.png`);
      if (out) drinkFrames.push(out);
    }

    if (!icon) {
      report.push(`  ${it.id}  SKIPPED: no opaque pixels after keying`);
      continue;
    }

    items.push({
      id: it.id,
      name: it.name,
      source: it.sources,
      facing: o.facing === 'left' ? 'left' : 'right',
      /** Extra multiplier on the icon/label art, applied at runtime. */
      scale: typeof o.scale === 'number' && Number.isFinite(o.scale) ? o.scale : 1,
      icon,
      /** Frames measured from Item/; null when the folder ships only an icon. */
      drink: drinkFrames.length ? { count: drinkFrames.length, frames: drinkFrames } : null,
      /** Player action that owns the drinking animation in this tree. */
      drinkAction: it.id.replace(/_potion$/, '') + '_drink',
      notes,
    });

    removedTotal += removed;
    greenEdgeTotal += greenEdge;
    makeContactSheet(tiles, [255, 0, 255], path.join(DEBUG_DIR, `${it.id}_magenta.png`));
    makeContactSheet(tiles, [38, 40, 44], path.join(DEBUG_DIR, `${it.id}_darkgray.png`));

    report.push(
      `  ${it.id}  name="${it.name}"  icon=${icon.w}x${icon.h}  drink=${
        drinkFrames.length
          ? drinkFrames.length + ' frames'
          : 'none (FALLBACK ' + it.id.replace(/_potion$/, '') + '_drink)'
      }`,
    );
    report.push(`    source ${it.sources.join(', ')}`);
    report.push(`    chroma: removed=${removed} greenEdgeLeft=${greenEdge}`);
    report.push(`    facing=${items[items.length - 1].facing} scale=${items[items.length - 1].scale}`);
    for (const n of notes) report.push(`    note: ${n}`);
  }

  // Prune generated item art that no longer exists.
  if (fs.existsSync(OUT_DIR)) {
    for (const file of fs.readdirSync(OUT_DIR, { recursive: true })) {
      const abs = path.join(OUT_DIR, String(file));
      if (!fs.statSync(abs).isFile()) continue;
      const rel = 'assets/items/' + path.relative(OUT_DIR, abs).split(path.sep).join('/');
      if (!keep.has(rel)) fs.unlinkSync(abs);
    }
  }

  // Items live in the main manifest next to `projectiles`, so the game only
  // reads one manifest and the single-file bundler inlines them the same way.
  manifest.items = items;
  fs.writeFileSync(MAIN_MANIFEST, JSON.stringify(manifest, null, 2) + '\n');

  let text = '';
  try {
    text = fs.readFileSync(REPORT, 'utf8');
    const cut = text.indexOf('\nITEMS (');
    if (cut >= 0) text = text.slice(0, cut);
  } catch {
    /* created below */
  }
  const lines = ['', `ITEMS (${items.length})`, ...report];
  fs.writeFileSync(REPORT, text.replace(/\s+$/, '') + '\n' + lines.join('\n') + '\n');

  console.log(
    `[items] items=${items.length} ids=${items.map((i) => i.id).join(',')} removed=${removedTotal} greenEdgeLeft=${greenEdgeTotal}`,
  );
}

main();
