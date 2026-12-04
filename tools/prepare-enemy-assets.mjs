import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePNG, encodePNG, resizeImage } from './png.mjs';
import { isMobFolder, parseMobFrameName } from './enemy-mobs.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'Enemy Character Assets');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'enemies');
const MANIFEST_OUT = path.join(ROOT, 'public', 'assets', 'enemies_manifest.json');
const CONFIG_OUT = path.join(ROOT, 'config', 'enemies.json');
const MAIN_CONFIG = path.join(ROOT, 'config', 'enemies.json');
const DEBUG_DIR = path.join(ROOT, 'build', 'enemy-debug');
const REPORT = path.join(ROOT, 'assets_report.txt');
const MAIN_MANIFEST = path.join(ROOT, 'public', 'assets', 'manifest.json');

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'enemy';
const nat = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

// One directory under Enemy Character Assets/ is one enemy type. File names win:
// "First Enemy Boss Attacking Frame 3" -> first_enemy_boss / attack / 3.
const ACTIONS = [
  ['standing', 'idle'],
  ['running', 'run'],
  ['attacking', 'attack'],
  ['jumping', 'jump'],
  ['dying', 'die'],
];
const ACTION_ORDER = ['idle', 'run', 'attack', 'jump', 'die', 'powering_up', 'unfazed'];
const FPS = { idle: 6, run: 12, attack: 12, jump: 10, die: 12, powering_up: 6, unfazed: 8 };
const LOOP = { idle: true, run: true, attack: false, jump: false, die: false, powering_up: false, unfazed: true };
// Phase art is drawn at wildly different scales frame to frame in the source
// (the boss clip spans 250-573px of opaque height). Every frame of these clips is
// normalised to a target body height expressed as a multiple of targetBodyH:
// `powering_up` grows from the idle size to the Unfazed size, `unfazed` holds it.
// Without this the 2.5x threshold bake shrinks only some frames and the boss pops.
const PHASE_BODY = { powering_up: [1.0, 1.5], unfazed: [1.5, 1.5] };
// Phase art ships inside `Enemy Power N/`, so it is matched before the power
// kinds. Separate action ids keep it out of attack/die forever.
const PHASE_ACTIONS = [
  ['powering up', 'powering_up'],
  ['unfazed', 'unfazed'],
];
const GREEN_TOLERANCE = 40;
const BODY_H_RATIO = 1.1;
const BAKE_RATIO = 2.5;

// Boss powers live in `Enemy Power <n>/` subfolders of an enemy folder. They are
// scanned on their own so their "Attack" words never merge into the base attack.
// Folder name -> power id: "Enemy Power 1" -> power_1.
const POWER_FOLDER = /^enemy\s*power\s+(\d+)$/i;
// Kind phrases, case-insensitive. "Attack Impact" is checked first because it
// contains "Attack" and must not fall through to a single word.
const POWERS = [
  ['attack impact', 'impact'],
  ['charging', 'charge'],
  ['blasting', 'blast'],
  ['projectile', 'projectile'],
];
const POWER_ORDER = ['charge', 'blast', 'projectile', 'impact'];
// Default by nature of the art; config/enemies.json can override per kind.
const POWER_TYPE = { charge: 'body', blast: 'body', projectile: 'effect', impact: 'effect' };

function parsePhaseFrameName(stem) {
  const lower = stem.toLowerCase();
  const hit = PHASE_ACTIONS.find(([word]) => lower.includes(word));
  if (!hit) return null;
  const num = stem.match(/(\d+)(?!.*\d)/);
  if (!num) return null;
  return { action: hit[1], frame: parseInt(num[1], 10) };
}

function parsePowerFrameName(stem) {
  const lower = stem.toLowerCase();
  const hit = POWERS.find(([word]) => lower.includes(word));
  if (!hit) return null;
  const num = stem.match(/(\d+)(?!.*\d)/);
  if (!num) return null;
  return { kind: hit[1], frame: parseInt(num[1], 10) };
}

function parseFrameName(stem) {
  const lower = stem.toLowerCase();
  const hit = ACTIONS.find(([word]) => new RegExp('\\b' + word + '\\b').test(lower));
  if (!hit) return null;
  const idx = lower.search(new RegExp('\\b' + hit[0] + '\\b'));
  const prefix = stem.slice(0, idx).replace(/\b(frame|anim|action)\b.*$/i, '').replace(/[\s_-]+$/g, '').trim();
  const num = stem.match(/(\d+)(?!.*\d)/);
  if (!num) return null;
  return { enemyName: prefix || null, action: hit[1], frame: parseInt(num[1], 10) };
}

function folderEnemyName(dirName) {
  return dirName.replace(/\s*assets?$/i, '').trim() || dirName;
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
  return h < 0 ? h + 360 : h;
}

function sampleCorners(img) {
  const { width: w, height: h, data: d } = img;
  return [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => {
    const i = (y * w + x) * 4;
    return [d[i], d[i + 1], d[i + 2], d[i + 3]];
  });
}

// True when the sampled corner colour is chroma green rather than transparent or
// an ordinary opaque background (in which case the art is already clean).
function isGreenBackground(bg) {
  if (!bg) return false;
  const [r, g, b] = bg;
  if (g < 120 || g <= r + 40 || g <= b + 40) return false;
  const hue = rgbHueDeg(r, g, b);
  return hue >= 70 && hue <= 160;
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

function backgroundFromCorners(corners) {
  const solid = corners.filter(([, , , a]) => a > 200);
  if (!solid.length) return null;
  const med = (k) => {
    const v = solid.map((c) => c[k]).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  };
  return [med(0), med(1), med(2)];
}

function keyGreen(img, bg, passes = 3) {
  const { width: w, height: h, data: d } = img;
  const [bgR, bgG, bgB] = bg;
  let removed = 0;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const near = Math.abs(r - bgR) <= GREEN_TOLERANCE && Math.abs(g - bgG) <= GREEN_TOLERANCE && Math.abs(b - bgB) <= GREEN_TOLERANCE;
    // Enclosed gaps and anti-aliased pockets can sit outside the per-channel
    // tolerance; catch strong green with low red/blue as well.
    const pocket = g > 120 && r < 110 && b < 110 && g - Math.max(r, b) >= 50;
    if (!near && !pocket) continue;
    // Never key a pixel that is not actually green-dominant (purple flames, dark outline).
    if (g <= r + 10 || g <= b + 20) continue;
    const hue = rgbHueDeg(r, g, b);
    if (hue < 70 || hue > 160) continue;
    d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0;
    removed++;
  }

  // Despill green-tinted pixels that touch transparency (three passes by default,
  // so a two-pixel soft edge is cleaned too). Wider glow edges need more passes,
  // which the boss powers ask for. Dark outlines (max < 45) stay untouched.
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
        // Bright pure-green fringe: peel it. Milder tint: clamp the green channel.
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

function largestComponent(img) {
  const { width: w, height: h, data: d } = img;
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let best = null;

  for (let i = 0; i < w * h; i++) {
    if (seen[i] || d[i * 4 + 3] <= 8) continue;
    let top = 0;
    stack[top++] = i;
    seen[i] = 1;
    const px = [];
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    while (top > 0) {
      const p = stack[--top];
      fillFrom(p);
      px.push(p);
    }
    function fillFrom(p) {
      const x = p % w;
      const y = (p - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const nb = [p - 1, p + 1, p - w, p + w];
      for (let k = 0; k < 4; k++) {
        const q = nb[k];
        if (q < 0 || q >= w * h) continue;
        if (k === 0 && x === 0) continue;
        if (k === 1 && x === w - 1) continue;
        if (seen[q] || d[q * 4 + 3] <= 8) continue;
        seen[q] = 1;
        stack[top++] = q;
      }
    }
    if (!best || px.length > best.pixels.length) best = { pixels: px, x0, y0, x1, y1 };
  }
  return best;
}

function measureBody(img) {
  const comp = largestComponent(img);
  if (!comp) return null;
  const { width: w } = img;
  const bw = comp.x1 - comp.x0 + 1;
  const bh = comp.y1 - comp.y0 + 1;
  const cols = new Int32Array(bw);
  const rows = new Int32Array(bh);
  const inBodyCol = new Uint8Array(bw);
  let feetRow = comp.y0;
  for (const p of comp.pixels) {
    const x = p % w;
    const y = (p - x) / w;
    cols[x - comp.x0]++;
    if (y > feetRow) feetRow = y;
  }
  // Horizontal body range: columns at least 40% opaque over the component height.
  // The spear shaft and flame tips are thin, so they fall outside.
  let ax = 0, bx = bw - 1;
  while (ax < bw && cols[ax] < bh * 0.4) ax++;
  while (bx > ax && cols[bx] < bh * 0.4) bx--;
  for (let i = ax; i <= bx; i++) inBodyCol[i] = 1;
  for (const p of comp.pixels) {
    const x = p % w;
    const y = (p - x) / w;
    if (inBodyCol[x - comp.x0]) rows[y - comp.y0]++;
  }
  // Vertical range against the body width only (not the spear), so the hood and
  // the legs stay in the box.
  const bodyCols = bx - ax + 1;
  let ay = 0, by = bh - 1;
  while (ay < bh && rows[ay] < bodyCols * 0.4) ay++;
  while (by > ay && rows[by] < bodyCols * 0.4) by--;
  const bodyW = bodyCols;
  let bodyH = by - ay + 1;
  // FEET: the box is anchored at the feet, so a short gap between the dense mass
  // and the lowest opaque pixel is included (legs/flame tail are body).
  if (feetRow - (comp.y0 + by) > 0 && feetRow - (comp.y0 + by) <= bodyH * 0.25) bodyH = feetRow - (comp.y0 + ay) + 1;
  const dx = Math.max(0, Math.round(bodyW * 0.1));
  const dy = Math.max(0, Math.round(bodyH * 0.1));
  return {
    bbox: { x: comp.x0, y: comp.y0, w: bw, h: bh },
    // Shrink 10%: horizontally on both sides, vertically from the top only, so
    // the box stays seated on the feet line.
    body: {
      x: comp.x0 + ax + dx,
      y: comp.y0 + ay + dy,
      w: Math.max(1, bodyW - dx * 2),
      h: Math.max(1, bodyH - dy),
    },
    bodyH,
    feetRow,
  };
}

// Effects (projectiles, impacts) can be several disjoint flames, so they use the
// full opaque bounding box instead of the dense-body measurement.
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

function median(nums) {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/** Target body height for one frame of a phase clip, or 0 when the action is untouched. */
function phaseBodyTarget(action, index, count, targetBodyH) {
  const span = PHASE_BODY[action];
  if (!span) return 0;
  const t = count <= 1 ? span[1] : span[0] + (span[1] - span[0]) * (index / (count - 1));
  return Math.max(1, Math.round(targetBodyH * t));
}

function makeContactSheet(tiles, bgRgb, outPath) {
  if (!tiles.length) return;
  const cols = 6;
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

function playerOnScreenHeight() {
  try {
    const m = JSON.parse(fs.readFileSync(MAIN_MANIFEST, 'utf8'));
    const run = m.actions?.find((a) => a.id === 'run');
    if (run?.files?.length) {
      const hs = run.files.map((f) => {
        const img = decodePNG(fs.readFileSync(path.join(ROOT, 'public', f.src)));
        const comp = largestComponent(img);
        return comp ? comp.y1 - comp.y0 + 1 : 0;
      });
      return Math.round(median(hs) * 0.66);
    }
  } catch {
    /* fallback below */
  }
  return 114;
}

function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(MAIN_CONFIG, 'utf8'));
  } catch {
    return null;
  }
}

function writeConfig(measuredEnemies, targetBodyH) {
  const cfg = loadConfig() ?? {
    maxEnemies: 5,
    spawnX: 0.85,
    entrance: 'leapIn',
    bodyHeightScale: BODY_H_RATIO,
    healthBar: {
      width: 54,
      height: 7,
      offsetY: 14,
      panel: '#0a141d',
      border: '#c8a052',
      fill: '#b8324a',
      highlight: '#e8627a',
      ghost: '#e2d2aa',
      ghostAlpha: 0.55,
      nameColor: '#f0e2bd',
      nameSize: 9,
    },
    enemies: {},
  };
  cfg.enemies = cfg.enemies ?? {};
  for (const e of measuredEnemies) {
    const cur = cfg.enemies[e.id] ?? {};
    const next = {
      name: cur.name ?? e.name,
      maxHp: cur.maxHp ?? 150,
      behavior: cur.behavior ?? 'stand',
      entrance: cur.entrance ?? cfg.entrance ?? 'leapIn',
      facing: cur.facing ?? 'right',
      scale: cur.scale ?? 1,
      ...cur,
      // A hand-edited box wins over the measured one.
      hurtbox: cur.hurtbox ?? e.hurtbox,
    };
    cfg.enemies[e.id] = next;
  }
  fs.writeFileSync(CONFIG_OUT, JSON.stringify(cfg, null, 2) + '\n');
  return { config: cfg, targetBodyH };
}

function main() {
  if (!fs.existsSync(SRC)) {
    console.log('[enemies] no Enemy Character Assets/ folder, nothing to do');
    return;
  }

  // Per-kind type/scale overrides live in config/enemies.json; the art is measured
  // according to the configured type so a wrong body/effect guess is a JSON edit.
  const cfgIn = loadConfig();
  const playerH = playerOnScreenHeight();
  const targetBodyH = Math.round(playerH * BODY_H_RATIO);
  const dirs = fs.readdirSync(SRC, { withFileTypes: true }).filter((e) => e.isDirectory());
  const enemies = new Map();
  const unmapped = [];
  const conflicts = [];
  const keyReports = [];
  const debugTiles = [];
  const keep = new Set();

  for (const dir of dirs) {
    // Enemy Mobs/ holds several enemy types; its own step is below.
    if (isMobFolder(dir.name)) continue;
    const dirAbs = path.join(SRC, dir.name);
    const folderName = folderEnemyName(dir.name);
    const entries = fs.readdirSync(dirAbs, { withFileTypes: true });
    for (const entry of entries) {
      // Subfolders are never base actions: `Enemy Power N/` folders are scanned
      // separately below and any other nested art is ignored.
      if (!entry.isFile()) continue;
      const file = entry.name;
      if (!/\.png$/i.test(file)) continue;
      const stem = path.parse(file).name;
      const parsed = parseFrameName(stem);
      if (!parsed) {
        unmapped.push({ source: `Enemy Character Assets/${dir.name}/${file}`, reason: 'no action word (Standing/Running/Attacking/Jumping/Dying)' });
        continue;
      }
      const displayName = parsed.enemyName ?? folderName;
      const id = norm(displayName);
      if (!enemies.has(id)) enemies.set(id, { id, name: displayName, folder: dir.name, actions: new Map(), powers: new Map(), chroma: null });
      const enemy = enemies.get(id);
      const list = enemy.actions.get(parsed.action) ?? [];
      if (list.some((f) => f.frame === parsed.frame)) {
        conflicts.push({ source: `Enemy Character Assets/${dir.name}/${file}`, reason: `duplicate ${parsed.action} frame ${parsed.frame}` });
        continue;
      }
      list.push({ frame: parsed.frame, file, abs: path.join(dirAbs, file) });
      enemy.actions.set(parsed.action, list);
    }

    // Boss powers: one `Enemy Power N/` folder = one power set on the parent enemy.
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const powerMatch = POWER_FOLDER.exec(entry.name);
      if (!powerMatch) continue;
      const powerId = 'power_' + parseInt(powerMatch[1], 10);
      const powerAbs = path.join(dirAbs, entry.name);
      const id = norm(folderName);
      if (!enemies.has(id)) enemies.set(id, { id, name: folderName, folder: dir.name, actions: new Map(), powers: new Map(), chroma: null });
      const enemy = enemies.get(id);
      if (!enemy.powers.has(powerId)) enemy.powers.set(powerId, { folder: entry.name, kinds: new Map() });
      const power = enemy.powers.get(powerId);
      for (const file of fs.readdirSync(powerAbs)) {
        if (!/\.png$/i.test(file)) continue;
        const stem = path.parse(file).name;
        // Boss phase poses share the power folder but are body actions, not powers.
        const phase = parsePhaseFrameName(stem);
        if (phase) {
          const list = enemy.actions.get(phase.action) ?? [];
          if (list.some((f) => f.frame === phase.frame)) {
            conflicts.push({
              source: `Enemy Character Assets/${dir.name}/${entry.name}/${file}`,
              reason: `duplicate ${phase.action} frame ${phase.frame}`,
            });
            continue;
          }
          list.push({ frame: phase.frame, file, abs: path.join(powerAbs, file) });
          enemy.actions.set(phase.action, list);
          continue;
        }
        const parsed = parsePowerFrameName(stem);
        if (!parsed) {
          unmapped.push({
            source: `Enemy Character Assets/${dir.name}/${entry.name}/${file}`,
            reason: 'no power kind word (Charging/Blasting/Projectile/Attack Impact) or phase pose (Powering Up/Unfazed)',
          });
          continue;
        }
        const list = power.kinds.get(parsed.kind) ?? [];
        if (list.some((f) => f.frame === parsed.frame)) {
          conflicts.push({
            source: `Enemy Character Assets/${dir.name}/${entry.name}/${file}`,
            reason: `duplicate ${parsed.kind} frame ${parsed.frame}`,
          });
          continue;
        }
        list.push({ frame: parsed.frame, file, abs: path.join(powerAbs, file) });
        power.kinds.set(parsed.kind, list);
      }
    }
  }

  // Enemy Mobs/ step: the text before the action word picks the enemy type, so
  // "First Enemy Mob ..." never merges into the boss "First Enemy Boss".
  for (const dir of dirs) {
    if (!isMobFolder(dir.name)) continue;
    const dirAbs = path.join(SRC, dir.name);
    for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.png$/i.test(entry.name)) continue;
      const parsed = parseMobFrameName(path.parse(entry.name).name);
      if (!parsed) {
        unmapped.push({
          source: `Enemy Character Assets/${dir.name}/${entry.name}`,
          reason: 'mob type/action not recognised (see tools/enemy-mobs.mjs)',
        });
        continue;
      }
      const { id, name } = parsed.type;
      if (!enemies.has(id)) enemies.set(id, { id, name, folder: dir.name, actions: new Map(), powers: new Map(), chroma: null });
      const enemy = enemies.get(id);
      const list = enemy.actions.get(parsed.action) ?? [];
      if (list.some((f) => f.frame === parsed.frame)) {
        conflicts.push({
          source: `Enemy Character Assets/${dir.name}/${entry.name}`,
          reason: `duplicate ${parsed.action} frame ${parsed.frame}`,
        });
        continue;
      }
      list.push({ frame: parsed.frame, file: entry.name, abs: path.join(dirAbs, entry.name) });
      enemy.actions.set(parsed.action, list);
    }
  }

  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    playerOnScreenH: playerH,
    targetBodyH,
    enemies: [],
    unmapped,
    conflicts,
  };

  for (const enemy of [...enemies.values()].sort((a, b) => nat(a.id, b.id))) {
    const actionsOut = {};
    let removedTotal = 0;
    let greenEdgeTotal = 0;
    const enemyTiles = [];

    for (const action of ACTION_ORDER) {
      const list = enemy.actions.get(action);
      if (!list || !list.length) continue;
      list.sort((a, b) => a.frame - b.frame);
      const framesOut = [];

      for (let fi = 0; fi < list.length; fi++) {
        const f = list[fi];
        const raw = decodePNG(fs.readFileSync(f.abs));
        const bg = backgroundFromCorners(sampleCorners(raw));
        if (!bg) {
          unmapped.push({ source: `Enemy Character Assets/${enemy.folder}/${f.file}`, reason: 'no opaque corners to sample a background' });
          continue;
        }
        if (!enemy.chroma) enemy.chroma = bg;
        let img = raw;
        const ks0 = keyGreen(img, bg);
        removedTotal += ks0.removed;
        greenEdgeTotal += ks0.greenEdgeRemaining;
        let measured = measureBody(img);
        if (!measured) {
          unmapped.push({ source: `Enemy Character Assets/${enemy.folder}/${f.file}`, reason: 'frame has no opaque pixels after keying' });
          continue;
        }

        // Phase clips: normalise every frame to its configured body height so the
        // boss grows smoothly instead of popping between frames. This runs before
        // the threshold bake and always starts from the original art, so a large
        // frame is downscaled once with the area filter (never a blocky upscale).
        let baked = false;
        const phaseTarget = phaseBodyTarget(action, fi, list.length, targetBodyH);
        if (phaseTarget && Math.abs(measured.bodyH - phaseTarget) > 1) {
          const factor = phaseTarget / measured.bodyH;
          const dw = Math.max(1, Math.round(img.width * factor));
          const dh = Math.max(1, Math.round(img.height * factor));
          const resized = { width: dw, height: dh, data: resizeImage(img, dw, dh) };
          const ks = keyGreen(resized, bg);
          greenEdgeTotal += ks.greenEdgeRemaining;
          img = resized;
          measured = measureBody(img);
          if (!measured) continue;
          baked = true;
        }

        // Bake a pixel-density-matching downscale when the art is far above its
        // on-screen size (> 2.5x), so NEAREST does not alias. The runtime scale is
        // derived from the final measured body height either way.
        if (!baked && measured.bodyH > targetBodyH * BAKE_RATIO) {
          const factor = targetBodyH / measured.bodyH;
          const dw = Math.max(1, Math.round(img.width * factor));
          const dh = Math.max(1, Math.round(img.height * factor));
          const resized = { width: dw, height: dh, data: resizeImage(img, dw, dh) };
          const ks = keyGreen(resized, bg);
          greenEdgeTotal += ks.greenEdgeRemaining;
          img = resized;
          measured = measureBody(img);
          if (!measured) continue;
          baked = true;
        }

        const rel = `${enemy.id}/${action}_${String(f.frame).padStart(2, '0')}.png`;
        const destAbs = path.join(OUT_DIR, rel);
        fs.mkdirSync(path.dirname(destAbs), { recursive: true });
        fs.writeFileSync(destAbs, encodePNG(img.width, img.height, img.data));
        const src = 'assets/enemies/' + rel;
        keep.add(src);

        const groundGap = img.height - 1 - measured.feetRow;
        framesOut.push({
          frame: f.frame,
          src,
          w: img.width,
          h: img.height,
          groundGap,
          bbox: measured.bbox,
          body: measured.body,
          bodyH: measured.bodyH,
          baked,
          sized: phaseTarget > 0,
        });
        enemyTiles.push({ img });
      }
      if (!framesOut.length) continue;
      framesOut.sort((a, b) => a.frame - b.frame);
      actionsOut[action] = {
        fps: FPS[action],
        loop: LOOP[action],
        count: framesOut.length,
        frames: framesOut,
      };
    }

    if (!Object.keys(actionsOut).length) continue;

    const idleFrames = actionsOut.idle?.frames ?? [];
    const bodyRefH = idleFrames.length ? median(idleFrames.map((f) => f.bodyH)) : median(Object.values(actionsOut).flatMap((a) => a.frames.map((f) => f.bodyH)));
    let hurtbox;
    if (idleFrames.length) {
      const cx = median(idleFrames.map((f) => f.body.x + f.body.w / 2 - f.w / 2));
      const h = median(idleFrames.map((f) => f.body.h));
      const w = median(idleFrames.map((f) => f.body.w));
      // Vertical offset of the body top relative to the feet row (negative).
      const topRel = median(idleFrames.map((f) => -(f.h - 1 - f.groundGap - f.body.y)));
      hurtbox = { x: Math.round(cx - w / 2), y: Math.round(topRel), w: Math.round(w), h: Math.round(h) };
    } else {
      hurtbox = { x: -Math.round(bodyRefH * 0.3), y: -bodyRefH, w: Math.round(bodyRefH * 0.6), h: bodyRefH };
    }

    // Feet variance per action, in pixels relative to the frame bottom.
    const feetVariance = {};
    for (const [action, group] of Object.entries(actionsOut)) {
      const gaps = group.frames.map((f) => f.groundGap);
      feetVariance[action] = Math.max(...gaps) - Math.min(...gaps);
    }

    // Boss powers: same chroma method. Body kinds are measured and aligned to the
    // feet like the enemy's other actions; effect kinds use their opaque box.
    // Both are scaled by the enemy's runtime scale, so the pixel density matches.
    const runtimeScale = Math.min(4, Math.max(0.05, targetBodyH / Math.max(1, bodyRefH)));
    const powersOut = {};
    const powerTiles = [];
    let powerRemoved = 0;
    let powerGreenEdge = 0;
    for (const [powerId, power] of [...enemy.powers.entries()].sort((a, b) => nat(a[0], b[0]))) {
      const kindsOut = {};
      for (const kind of POWER_ORDER) {
        const list = power.kinds.get(kind);
        if (!list || !list.length) continue;
        list.sort((a, b) => a.frame - b.frame);
        const cfgKind = cfgIn?.enemies?.[enemy.id]?.powers?.find((p) => p.id === powerId)?.kinds?.[kind];
        const type = cfgKind?.type === 'body' || cfgKind?.type === 'effect' ? cfgKind.type : POWER_TYPE[kind];
        const framesOut = [];

        for (const f of list) {
          const raw = decodePNG(fs.readFileSync(f.abs));
          const bg = backgroundFromCorners(sampleCorners(raw));
          let img = raw;
          if (isGreenBackground(bg)) {
            const ks = keyGreen(img, bg, 14);
            powerRemoved += ks.removed;
            powerGreenEdge += ks.greenEdgeRemaining;
          } else {
            // Already transparent: keep the pixels untouched. Only count green
            // edge pixels so the report still proves the frames are clean.
            powerGreenEdge += countGreenEdge(img);
          }

          let measured = type === 'body' ? measureBody(img) : opaqueBBox(img);
          if (!measured) {
            unmapped.push({
              source: `Enemy Character Assets/${enemy.folder}/${power.folder}/${f.file}`,
              reason: 'frame has no opaque pixels after keying',
            });
            continue;
          }

          // Bake a downscale only when the art is >2.5x its on-screen size.
          const bakeFactor =
            type === 'body'
              ? measured.bodyH > targetBodyH * BAKE_RATIO
                ? targetBodyH / measured.bodyH
                : 0
              : runtimeScale < 1 / BAKE_RATIO
                ? runtimeScale
                : 0;
          let baked = false;
          if (bakeFactor > 0 && bakeFactor < 1) {
            const dw = Math.max(1, Math.round(img.width * bakeFactor));
            const dh = Math.max(1, Math.round(img.height * bakeFactor));
            const resized = { width: dw, height: dh, data: resizeImage(img, dw, dh) };
            powerGreenEdge += countGreenEdge(resized);
            img = resized;
            measured = type === 'body' ? measureBody(img) : opaqueBBox(img);
            if (!measured) continue;
            baked = true;
          }

          const rel = `${enemy.id}/powers/${powerId}/${kind}_${String(f.frame).padStart(2, '0')}.png`;
          const destAbs = path.join(OUT_DIR, rel);
          fs.mkdirSync(path.dirname(destAbs), { recursive: true });
          fs.writeFileSync(destAbs, encodePNG(img.width, img.height, img.data));
          const src = 'assets/enemies/' + rel;
          keep.add(src);
          powerTiles.push({ img });

          const out = {
            frame: f.frame,
            src,
            w: img.width,
            h: img.height,
            bbox: measured.bbox,
            baked,
          };
          if (type === 'body') {
            out.groundGap = img.height - 1 - measured.feetRow;
            out.body = measured.body;
            out.bodyH = measured.bodyH;
          } else {
            out.groundGap = 0;
          }
          framesOut.push(out);
        }

        if (!framesOut.length) continue;
        framesOut.sort((a, b) => a.frame - b.frame);
        kindsOut[kind] = { type, count: framesOut.length, frames: framesOut };
      }
      if (Object.keys(kindsOut).length) powersOut[powerId] = { folder: power.folder, kinds: kindsOut };
    }

    const entry = {
      id: enemy.id,
      name: enemy.name,
      folder: enemy.folder,
      bodyH: bodyRefH,
      runtimeScale: Math.round(runtimeScale * 1000) / 1000,
      hurtbox,
      feetVariance,
      background: enemy.chroma,
      actions: actionsOut,
      ...(Object.keys(powersOut).length ? { powers: powersOut } : {}),
    };
    manifest.enemies.push(entry);

    makeContactSheet(enemyTiles, [255, 0, 255], path.join(DEBUG_DIR, enemy.id + '_magenta.png'));
    makeContactSheet(enemyTiles, [38, 40, 44], path.join(DEBUG_DIR, enemy.id + '_darkgray.png'));
    for (const powerId of Object.keys(powersOut)) {
      makeContactSheet(powerTiles, [255, 0, 255], path.join(DEBUG_DIR, `${enemy.id}_${powerId}_magenta.png`));
      makeContactSheet(powerTiles, [38, 40, 44], path.join(DEBUG_DIR, `${enemy.id}_${powerId}_darkgray.png`));
    }

    keyReports.push({
      id: enemy.id,
      bg: enemy.chroma,
      removed: removedTotal,
      greenEdgeRemaining: greenEdgeTotal,
      powerRemoved,
      powerGreenEdge,
      powers: powersOut,
    });
  }

  manifest.unmapped.sort((a, b) => nat(a.source, b.source));
  manifest.conflicts.sort((a, b) => nat(a.source, b.source));

  // Prune stale generated enemy art.
  if (fs.existsSync(OUT_DIR)) {
    for (const file of fs.readdirSync(OUT_DIR, { recursive: true })) {
      const abs = path.join(OUT_DIR, String(file));
      if (!fs.statSync(abs).isFile()) continue;
      const rel = 'assets/enemies/' + path.relative(OUT_DIR, abs).split(path.sep).join('/');
      if (!keep.has(rel)) fs.unlinkSync(abs);
    }
  }

  fs.mkdirSync(path.dirname(MANIFEST_OUT), { recursive: true });
  fs.writeFileSync(MANIFEST_OUT, JSON.stringify(manifest, null, 2) + '\n');
  writeConfig(manifest.enemies, targetBodyH);

  // Append an ENEMIES section to the main asset report (replacing a prior one).
  let report = '';
  try {
    report = fs.readFileSync(REPORT, 'utf8');
    const cut = report.indexOf('\nENEMIES (');
    if (cut >= 0) report = report.slice(0, cut);
  } catch {
    /* created below */
  }
  const lines = [];
  lines.push('');
  lines.push(`ENEMIES (${manifest.enemies.length})`);
  for (const e of manifest.enemies) {
    const counts = ACTION_ORDER.filter((a) => e.actions[a]).map((a) => `${a}=${e.actions[a].count}`).join(' ');
    lines.push(`  ${e.id}  name="${e.name}"  bodyH=${e.bodyH}px  target=${targetBodyH}px  frames ${counts}`);
    lines.push(
      `    hurtbox x=${e.hurtbox.x} y=${e.hurtbox.y} w=${e.hurtbox.w} h=${e.hurtbox.h} (texture px, anchored at feet)`,
    );
    lines.push(`    feet variance: ${Object.entries(e.feetVariance).map(([a, v]) => `${a}=${v}px`).join(' ')}`);
    const k = keyReports.find((r) => r.id === e.id);
    lines.push(`    chroma: bg=[${e.background?.join(',')}] removed=${k?.removed ?? 0} greenEdgeLeft=${k?.greenEdgeRemaining ?? 0}`);
    for (const [pid, p] of Object.entries(e.powers ?? {})) {
      const counts = POWER_ORDER.filter((a) => p.kinds[a]).map((a) => `${a}=${p.kinds[a].count}(${p.kinds[a].type})`).join(' ');
      lines.push(`    ${pid}  folder="${p.folder}"  frames ${counts}`);
      lines.push(`    ${pid} chroma: removed=${k?.powerRemoved ?? 0} greenEdgeLeft=${k?.powerGreenEdge ?? 0}`);
    }
  }
  lines.push(`UNMAPPED ENEMY NAMES (${manifest.unmapped.length})`);
  for (const u of manifest.unmapped) lines.push(`  ${u.source}  (${u.reason})`);
  lines.push(`ENEMY CONFLICTS (${manifest.conflicts.length})`);
  for (const c of manifest.conflicts) lines.push(`  ${c.source}  (${c.reason})`);
  fs.writeFileSync(REPORT, report.replace(/\s+$/, '') + '\n' + lines.join('\n') + '\n');

  const totalRemoved = keyReports.reduce((a, b) => a + b.removed + b.powerRemoved, 0);
  const totalGreenEdge = keyReports.reduce((a, b) => a + b.greenEdgeRemaining + b.powerGreenEdge, 0);
  const powerTotal = manifest.enemies.reduce(
    (a, e) => a + Object.values(e.powers ?? {}).reduce((n, p) => n + Object.keys(p.kinds).length, 0),
    0,
  );
  console.log(
    `[enemies] enemies=${manifest.enemies.length} powers=${powerTotal} targetBodyH=${targetBodyH} removed=${totalRemoved} greenEdgeLeft=${totalGreenEdge} unmapped=${manifest.unmapped.length} conflicts=${manifest.conflicts.length}`,
  );
}

main();
