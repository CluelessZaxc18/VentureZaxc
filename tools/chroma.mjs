// Shared #00ff00 chroma-key cleanup, used by the drink actions in
// prepare-assets.mjs (enemy and item steps keep their own copies).

const GREEN_TOLERANCE = 40;

function rgbHueDeg(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (!d) return 0;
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

// True when the sampled corner colour is chroma green rather than transparent or
// an ordinary opaque background (in which case the art is already clean).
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

  // Despill green-tinted pixels that touch transparency, so a soft edge is cleaned too.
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

export { rgbHueDeg, sampleCorners, backgroundFromCorners, isGreenBackground, keyGreen };
