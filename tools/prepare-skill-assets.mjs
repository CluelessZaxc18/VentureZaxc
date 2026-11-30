import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { encodePNG, resizeImage } from './png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'skills');
const MANIFEST_OUT = path.join(ROOT, 'public', 'assets', 'skills_manifest.json');
const MAIN_MANIFEST = path.join(ROOT, 'public', 'assets', 'manifest.json');
const MAPPING_OUT = path.join(ROOT, 'docs', 'skills_mapping.txt');
const DEBUG_DIR = path.join(ROOT, 'build', 'skill-debug');

const SOURCES = [
  { kind: 'cast', dir: path.join(ROOT, 'Characters Assets', 'Casting Actions'), relDir: 'Characters Assets/Casting Actions' },
  { kind: 'projectile', dir: path.join(ROOT, 'Effects', 'Skill Projectiles'), relDir: 'Effects/Skill Projectiles' },
  { kind: 'impact', dir: path.join(ROOT, 'Effects', 'Skill Impact Effects'), relDir: 'Effects/Skill Impact Effects' },
];

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'file';
const nat = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Decode 8-bit or sub-8-bit (1/2/4-bit) non-interlaced PNG to RGBA. */
function decodeAnyPNG(buf) {
  const SIG = 0x89504e47;
  if (buf.length < 8 || buf.readUInt32BE(0) !== SIG) throw new Error('not a png');
  let o = 8, w = 0, h = 0, bd = 0, ct = 0, interlace = 0;
  const idat = [];
  let palette = null, trns = null;
  while (o + 8 <= buf.length) {
    const len = buf.readUInt32BE(o);
    const type = buf.toString('ascii', o + 4, o + 8);
    const data = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      bd = data[8];
      ct = data[9];
      interlace = data[12];
    } else if (type === 'PLTE') palette = Buffer.from(data);
    else if (type === 'tRNS') trns = Buffer.from(data);
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  if (![1, 2, 4, 8].includes(bd)) throw new Error('unsupported bit depth ' + bd);
  if (interlace !== 0) throw new Error('interlaced png unsupported');
  const ch = ct === 0 ? 1 : ct === 2 ? 3 : ct === 3 ? 1 : ct === 4 ? 2 : ct === 6 ? 4 : 0;
  if (!ch) throw new Error('unsupported color type ' + ct);
  if (ct === 3 && !palette) throw new Error('missing palette');

  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = Math.ceil((w * ch * bd) / 8);
  const bpp = bd < 8 ? 1 : ch;
  const out = Buffer.alloc(stride * h);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const ft = raw[pos++];
    const rs = y * stride;
    for (let x = 0; x < stride; x++) {
      const rv = raw[pos++];
      const a = x >= bpp ? out[rs + x - bpp] : 0;
      const b = y > 0 ? out[rs - stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[rs - stride + x - bpp] : 0;
      let v;
      if (ft === 0) v = rv;
      else if (ft === 1) v = rv + a;
      else if (ft === 2) v = rv + b;
      else if (ft === 3) v = rv + ((a + b) >> 1);
      else if (ft === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = rv + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      } else throw new Error('bad filter ' + ft);
      out[rs + x] = v & 255;
    }
  }

  const rgba = Buffer.alloc(w * h * 4);
  if (bd < 8) {
    const mask = (1 << bd) - 1;
    const maxVal = mask;
    for (let y = 0; y < h; y++) {
      const rs = y * stride;
      for (let x = 0; x < w; x++) {
        const bitPos = x * bd;
        const byte = out[rs + (bitPos >> 3)];
        const shift = 8 - bd - (bitPos & 7);
        const val = (byte >> shift) & mask;
        const oi = (y * w + x) * 4;
        if (ct === 3) {
          rgba[oi] = palette[val * 3] ?? 0;
          rgba[oi + 1] = palette[val * 3 + 1] ?? 0;
          rgba[oi + 2] = palette[val * 3 + 2] ?? 0;
          rgba[oi + 3] = trns && val < trns.length ? trns[val] : 255;
        } else {
          const g = Math.round((val / maxVal) * 255);
          rgba[oi] = g;
          rgba[oi + 1] = g;
          rgba[oi + 2] = g;
          rgba[oi + 3] = 255;
        }
      }
    }
    return { width: w, height: h, data: rgba };
  }

  for (let i = 0; i < w * h; i++) {
    let r, g, b, a = 255;
    if (ct === 6) {
      r = out[i * 4]; g = out[i * 4 + 1]; b = out[i * 4 + 2]; a = out[i * 4 + 3];
    } else if (ct === 2) {
      r = out[i * 3]; g = out[i * 3 + 1]; b = out[i * 3 + 2];
    } else if (ct === 0) {
      r = g = b = out[i];
    } else if (ct === 4) {
      r = g = b = out[i * 2]; a = out[i * 2 + 1];
    } else {
      const idx = out[i];
      r = palette[idx * 3]; g = palette[idx * 3 + 1]; b = palette[idx * 3 + 2];
      if (trns && idx < trns.length) a = trns[idx];
    }
    rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = a;
  }
  return { width: w, height: h, data: rgba };
}

function parseSkillIds(text) {
  const ids = [];
  const re = /skill[\s_-]*(\d+)/gi;
  let m;
  while ((m = re.exec(text)) !== null) ids.push(parseInt(m[1], 10));
  return [...new Set(ids)];
}

function parseFrameNum(filename) {
  const stem = path.basename(filename, path.extname(filename));
  const m = stem.match(/(\d+)(?!.*\d)/);
  return m ? parseInt(m[1], 10) : Number.MAX_SAFE_INTEGER;
}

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
  if (h < 0) h += 360;
  return h;
}

function isGreenHue(r, g, b) {
  const h = rgbHueDeg(r, g, b);
  return h >= 80 && h <= 145;
}

function sampleCorners(img) {
  const { width: w, height: h, data: d } = img;
  const pts = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]];
  return pts.map(([x, y]) => {
    const i = (y * w + x) * 4;
    return [d[i], d[i + 1], d[i + 2], d[i + 3]];
  });
}

function detectGreenBg(corners) {
  const greenCorners = corners.filter(([r, g, b, a]) => a > 200 && g > 150 && g - r >= 60 && g - b >= 60 && isGreenHue(r, g, b));
  if (greenCorners.length < 3) return null;
  const sum = greenCorners.reduce((acc, c) => [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]], [0, 0, 0]);
  return sum.map((v) => Math.round(v / greenCorners.length));
}

function keyGreenScreen(img, bg) {
  const { width: w, height: h, data: d } = img;
  const [bgR, bgG, bgB] = bg;
  let removed = 0;

  // Pass 1: remove green chroma-key background everywhere (including enclosed gaps),
  // preserving cyan/teal/blue (blue >= 0.55*green or hue > 145) and dark outlines.
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const maxCh = Math.max(r, g, b);
    if (maxCh < 55) continue; // protect dark outlines
    if (b >= g * 0.55) continue; // protect cyan, teal, blue
    const hue = rgbHueDeg(r, g, b);
    if (hue < 82 || hue > 144) continue;

    const nearCorner = Math.abs(r - bgR) <= 45 && Math.abs(g - bgG) <= 55 && Math.abs(b - bgB) <= 45 && g - Math.max(r, b) >= 48;
    const pureGreenPocket = r <= 95 && b <= 95 && g >= 135 && g - Math.max(r, b) >= 75;
    if (nearCorner || pureGreenPocket) {
      d[i] = 0;
      d[i + 1] = 0;
      d[i + 2] = 0;
      d[i + 3] = 0;
      removed++;
    }
  }

  // Pass 2: peel/despill edge pixels touching transparency that are green-tinted.
  const isTransparent = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return true;
    return d[(y * w + x) * 4 + 3] === 0;
  };
  const touchesAlpha = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx || dy) && isTransparent(x + dx, y + dy)) return true;
      }
    }
    return false;
  };

  for (let pass = 0; pass < 2; pass++) {
    const peel = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] === 0) continue;
        if (!touchesAlpha(x, y)) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const maxCh = Math.max(r, g, b);
        if (maxCh < 45) continue; // never alter dark outlines
        if (b >= g * 0.65) continue; // protect cyan/teal/blue
        const hue = rgbHueDeg(r, g, b);
        if (hue < 78 || hue > 148) continue;
        const excess = g - Math.max(r, b);
        if (r <= 65 && b <= 65 && g >= 95 && excess >= 50) {
          peel.push(i);
        } else if (excess > 8) {
          // Despill green tint on valid edge anti-aliasing pixels without altering dark outlines.
          const cap = Math.round(Math.max(r, b) * 0.94 + 2);
          if (g > cap) d[i + 1] = cap;
        }
      }
    }
    for (const i of peel) {
      d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0;
      removed++;
    }
    if (!peel.length) break;
  }

  // Count remaining green-tinted edge pixels for reporting.
  let greenEdgeRemaining = 0;
  let opaqueCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] <= 8) continue;
      opaqueCount++;
      if (!touchesAlpha(x, y)) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (Math.max(r, g, b) < 45 || b >= g * 0.65) continue;
      const hue = rgbHueDeg(r, g, b);
      if (hue >= 80 && hue <= 145 && g - Math.max(r, b) > 18) greenEdgeRemaining++;
    }
  }

  return { removed, greenEdgeRemaining, opaqueCount };
}

function opaqueBBox(img) {
  const { width: w, height: h, data: d } = img;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function median(nums) {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function makeContactSheet(frames, bgRgb, outPath) {
  if (!frames.length) return;
  const cols = 4;
  const rows = Math.ceil(frames.length / cols);
  const pad = 6;
  const cellW = Math.max(...frames.map((f) => f.img.width)) + pad * 2;
  const cellH = Math.max(...frames.map((f) => f.img.height)) + pad * 2;
  const W = cols * cellW;
  const H = rows * cellH;
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    out[i * 4] = bgRgb[0];
    out[i * 4 + 1] = bgRgb[1];
    out[i * 4 + 2] = bgRgb[2];
    out[i * 4 + 3] = 255;
  }
  frames.forEach((f, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const ox = col * cellW + Math.floor((cellW - f.img.width) / 2);
    const oy = row * cellH + Math.floor((cellH - f.img.height) / 2);
    const { width: fw, height: fh, data: fd } = f.img;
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

function loadFramesJson(dir) {
  const p = path.join(dir, 'frames.json');
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

function estimateCharHeight() {
  try {
    const m = JSON.parse(fs.readFileSync(MAIN_MANIFEST, 'utf8'));
    const run = m.actions?.find((a) => a.id === 'run');
    if (run?.files?.length) {
      const hs = run.files.map((f) => {
        const img = decodeAnyPNG(fs.readFileSync(path.join(ROOT, 'public', f.src)));
        return opaqueBBox(img).h;
      });
      return Math.round(median(hs) * 0.66);
    }
  } catch {
    /* fallback below */
  }
  return 114;
}

function main() {
  const charOnScreenH = estimateCharHeight();
  const targetProjH = Math.round(charOnScreenH * 0.35);
  const targetImpactH = Math.round(charOnScreenH * 1.2);

  const allListed = [];
  const unmapped = [];
  const conflicts = [];
  const bySkill = new Map(); // skillNum -> { cast: [], projectile: [], impact: [] }
  const unnumberedCast = [];

  const ensureSkill = (n) => {
    const id = 'skill_' + n;
    if (!bySkill.has(id)) bySkill.set(id, { id, number: n, cast: [], projectile: [], impact: [] });
    return bySkill.get(id);
  };

  for (const src of SOURCES) {
    if (!fs.existsSync(src.dir)) continue;
    const anchors = loadFramesJson(src.dir);
    const files = fs.readdirSync(src.dir).filter((f) => f.toLowerCase().endsWith('.png')).sort(nat);
    for (const file of files) {
      const abs = path.join(src.dir, file);
      const rel = src.relDir + '/' + file;
      allListed.push({ kind: src.kind, rel, file });

      const folderIds = parseSkillIds(src.relDir);
      const fileIds = parseSkillIds(file);
      const frameNum = parseFrameNum(file);

      if (folderIds.length > 1 || fileIds.length > 1) {
        conflicts.push({ kind: src.kind, source: rel, reason: 'multiple skill numbers found' });
        continue;
      }
      if (folderIds.length === 1 && fileIds.length === 1 && folderIds[0] !== fileIds[0]) {
        conflicts.push({ kind: src.kind, source: rel, reason: `folder skill ${folderIds[0]} != file skill ${fileIds[0]}` });
        continue;
      }
      const skillNum = fileIds[0] ?? folderIds[0] ?? null;
      if (skillNum == null) {
        if (src.kind === 'cast') {
          unnumberedCast.push({ kind: src.kind, abs, rel, file, frameNum, anchors });
        } else {
          unmapped.push({ kind: src.kind, source: rel, reason: 'no skill number in path or filename' });
        }
        continue;
      }

      const bucket = ensureSkill(skillNum);
      bucket[src.kind].push({ kind: src.kind, abs, rel, file, frameNum, anchors });
    }
  }

  // Fallback: if cast frames lacked skill numbers, share all of them across every mapped skill.
  let sharedCastMode = false;
  if (unnumberedCast.length && [...bySkill.values()].every((s) => s.cast.length === 0)) {
    sharedCastMode = true;
    unnumberedCast.sort((a, b) => a.frameNum - b.frameNum || nat(a.file, b.file));
  } else {
    for (const u of unnumberedCast) unmapped.push({ kind: u.kind, source: u.rel, reason: 'no skill number in cast filename' });
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const keepFiles = new Set();

  const cornerReports = [];
  const keyReports = [];
  const suspicious = [];
  const projDebugTiles = [];

  const processFrameList = (items, kind, skillId) => {
    items.sort((a, b) => a.frameNum - b.frameNum || nat(a.file, b.file));
    const decoded = items.map((item) => {
      const img = decodeAnyPNG(fs.readFileSync(item.abs));
      const corners = sampleCorners(img);
      const bg = detectGreenBg(corners);
      let keyStats = null;
      if (bg) {
        keyStats = keyGreenScreen(img, bg);
        const total = img.width * img.height;
        const fracRemoved = keyStats.removed / Math.max(1, total);
        if (keyStats.opaqueCount < 12 || fracRemoved > 0.985 || keyStats.greenEdgeRemaining > 8) {
          suspicious.push(`${item.rel}: opaque=${keyStats.opaqueCount}, removed=${keyStats.removed}, greenEdge=${keyStats.greenEdgeRemaining}`);
        }
        keyReports.push({ source: item.rel, bg, ...keyStats });
      }
      cornerReports.push({ kind, source: item.rel, corners, greenDetected: Boolean(bg) });
      const bbox = opaqueBBox(img);
      return { item, img, bbox, origW: img.width, origH: img.height, anchor: item.anchors?.frames?.[item.file]?.anchor ?? null };
    });

    let resizeFactor = 1;
    let scale = 1;
    if (kind === 'projectile' && decoded.length) {
      const medH = median(decoded.map((d) => d.bbox.h).filter((h) => h > 0)) || targetProjH;
      if (medH > targetProjH * 2.5) {
        resizeFactor = Number((targetProjH / medH).toFixed(3));
        for (const d of decoded) {
          const dw = Math.max(1, Math.round(d.img.width * resizeFactor));
          const dh = Math.max(1, Math.round(d.img.height * resizeFactor));
          d.img = { width: dw, height: dh, data: resizeImage(d.img, dw, dh) };
          d.bbox = opaqueBBox(d.img);
        }
      }
      scale = Number((targetProjH / Math.max(1, median(decoded.map((d) => d.bbox.h)))).toFixed(3));
      if (Math.abs(scale - 1) < 0.08) scale = 1;
    } else if (kind === 'impact' && decoded.length) {
      const medH = median(decoded.map((d) => d.bbox.h).filter((h) => h > 0)) || 48;
      if (medH > targetImpactH * 2.5) {
        resizeFactor = Number((targetImpactH / medH).toFixed(3));
        for (const d of decoded) {
          const dw = Math.max(1, Math.round(d.img.width * resizeFactor));
          const dh = Math.max(1, Math.round(d.img.height * resizeFactor));
          d.img = { width: dw, height: dh, data: resizeImage(d.img, dw, dh) };
          d.bbox = opaqueBBox(d.img);
        }
        scale = 1;
      } else {
        scale = Number((targetImpactH / medH).toFixed(2));
      }
    } else if (kind === 'cast' && decoded.length) {
      // Attack sets render at ~114px on screen (charScale 0.66 * 1.43 * ~121px).
      // Cast frames have ~275px opaque height, so 0.63 * 0.66 = 0.416 matches character height (~114px).
      scale = 0.63;
    }

    const outFrames = [];
    for (const d of decoded) {
      const outName = `${skillId}_${kind}_${norm(path.basename(d.item.file, '.png'))}.png`;
      const outAbs = path.join(OUT_DIR, outName);
      fs.writeFileSync(outAbs, encodePNG(d.img.width, d.img.height, d.img.data));
      keepFiles.add(outName);
      if (kind === 'projectile') projDebugTiles.push({ name: outName, img: d.img });

      const groundGap = d.anchor && Number.isFinite(d.anchor.refBottom)
        ? d.anchor.refBottom
        : d.img.height - (d.bbox.y + d.bbox.h);
      const anchorX = d.anchor && Number.isFinite(d.anchor.anchorX) ? d.anchor.anchorX : undefined;
      outFrames.push({
        src: `assets/skills/${outName}`,
        source: d.item.rel,
        frame: d.item.frameNum,
        w: d.img.width,
        h: d.img.height,
        origW: d.origW,
        origH: d.origH,
        bbox: d.bbox,
        groundGap,
        ...(anchorX !== undefined ? { anchorX } : {}),
      });
    }

    const medW = Math.round(median(outFrames.map((f) => f.bbox.w)));
    const medH = Math.round(median(outFrames.map((f) => f.bbox.h)));
    return { count: outFrames.length, resizeFactor, scale, medianBBox: [medW, medH], frames: outFrames };
  };

  let sharedCastProcessed = null;
  if (sharedCastMode) {
    sharedCastProcessed = processFrameList(unnumberedCast, 'cast', 'shared');
  }

  const skillEntries = [...bySkill.values()].sort((a, b) => a.number - b.number);
  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    charOnScreenH,
    targetProjectileH: targetProjH,
    targetImpactH,
    sharedCast: sharedCastMode,
    skills: [],
    unmapped,
    conflicts,
  };

  for (const s of skillEntries) {
    const cast = sharedCastMode ? sharedCastProcessed : processFrameList(s.cast, 'cast', s.id);
    const projectile = processFrameList(s.projectile, 'projectile', s.id);
    const impact = processFrameList(s.impact, 'impact', s.id);
    manifest.skills.push({
      id: s.id,
      number: s.number,
      cast,
      projectile,
      impact,
    });
  }

  // Prune stale generated files in public/assets/skills/
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (!keepFiles.has(f)) fs.unlinkSync(path.join(OUT_DIR, f));
  }

  fs.writeFileSync(MANIFEST_OUT, JSON.stringify(manifest, null, 2) + '\n');

  // Generate contact sheets on magenta and dark gray in build/skill-debug/ (git-ignored)
  makeContactSheet(projDebugTiles, [255, 0, 255], path.join(DEBUG_DIR, 'projectiles_magenta.png'));
  makeContactSheet(projDebugTiles, [40, 40, 40], path.join(DEBUG_DIR, 'projectiles_darkgray.png'));

  // Build docs/skills_mapping.txt
  const lines = [];
  lines.push('VentureZaxc skill asset mapping');
  lines.push(`generated: ${manifest.generatedAt}`);
  lines.push(`charOnScreenH: ${charOnScreenH}px  targetProjH: ${targetProjH}px  targetImpactH: ${targetImpactH}px`);
  lines.push(`sharedCast: ${sharedCastMode ? 'yes (all cast frames used by every skill)' : 'no (cast frames carry skill numbers)'}`);
  lines.push('');
  lines.push(`SOURCE FILES (${allListed.length})`);
  for (const l of allListed) lines.push(`  [${l.kind}] ${l.rel}`);
  lines.push('');
  for (const s of manifest.skills) {
    lines.push(`SKILL ${s.number} (${s.id})`);
    for (const kind of ['cast', 'projectile', 'impact']) {
      const g = s[kind];
      lines.push(`  ${kind}: count=${g.count} resize=${g.resizeFactor} scale=${g.scale} medianBBox=${g.medianBBox[0]}x${g.medianBBox[1]}`);
      for (const f of g.frames) {
        lines.push(`    #${f.frame} ${f.source} -> ${f.src} (${f.origW}x${f.origH} -> ${f.w}x${f.h}, bbox=${f.bbox.w}x${f.bbox.h})`);
      }
    }
    lines.push('');
  }
  lines.push(`UNMAPPED (${unmapped.length})`);
  for (const u of unmapped) lines.push(`  [${u.kind}] ${u.source} (${u.reason})`);
  lines.push(`CONFLICTS (${conflicts.length})`);
  for (const c of conflicts) lines.push(`  [${c.kind}] ${c.source} (${c.reason})`);
  lines.push('');
  lines.push('CORNER & CHROMA-KEY CHECK');
  for (const kind of ['cast', 'projectile', 'impact']) {
    const sub = cornerReports.filter((r) => r.kind === kind);
    const keyed = sub.filter((r) => r.greenDetected).length;
    lines.push(`  ${kind}: ${sub.length} checked, ${keyed} green-screen detected`);
  }
  for (const k of keyReports) {
    lines.push(`  keyed ${k.source}: bg=[${k.bg.join(',')}] removed=${k.removed} greenEdgeRemaining=${k.greenEdgeRemaining}`);
  }
  lines.push(`SUSPICIOUS (${suspicious.length})`);
  for (const s of suspicious) lines.push('  ' + s);

  fs.mkdirSync(path.dirname(MAPPING_OUT), { recursive: true });
  fs.writeFileSync(MAPPING_OUT, lines.join('\n') + '\n');

  const totalRemoved = keyReports.reduce((a, b) => a + b.removed, 0);
  const totalGreenEdge = keyReports.reduce((a, b) => a + b.greenEdgeRemaining, 0);
  console.log(
    `[skills] skills=${manifest.skills.length} keyed=${keyReports.length} removed=${totalRemoved} greenEdgeLeft=${totalGreenEdge} unmapped=${unmapped.length} conflicts=${conflicts.length} suspicious=${suspicious.length}`,
  );
}

main();
