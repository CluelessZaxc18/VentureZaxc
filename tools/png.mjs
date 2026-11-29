import zlib from 'node:zlib';

const SIG = 0x89504e47;

export function readPNGSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== SIG) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export function decodePNG(buf) {
  if (buf.length < 8 || buf.readUInt32BE(0) !== SIG) throw new Error('not a png');
  let o = 8, w = 0, h = 0, bd = 0, ct = 0, interlace = 0;
  const idat = [];
  let palette = null, trns = null;
  while (o + 8 <= buf.length) {
    const len = buf.readUInt32BE(o);
    const type = buf.toString('ascii', o + 4, o + 8);
    const data = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      bd = data[8]; ct = data[9]; interlace = data[12];
    } else if (type === 'PLTE') palette = Buffer.from(data);
    else if (type === 'tRNS') trns = Buffer.from(data);
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  if (bd !== 8) throw new Error('unsupported bit depth ' + bd);
  if (interlace !== 0) throw new Error('interlaced png unsupported');
  const ch = ct === 0 ? 1 : ct === 2 ? 3 : ct === 3 ? 1 : ct === 4 ? 2 : ct === 6 ? 4 : 0;
  if (!ch) throw new Error('unsupported color type ' + ct);
  if (ct === 3 && !palette) throw new Error('missing palette');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const out = Buffer.alloc(stride * h);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const ft = raw[pos++];
    const rs = y * stride;
    for (let x = 0; x < stride; x++) {
      const rv = raw[pos++];
      const a = x >= ch ? out[rs + x - ch] : 0;
      const b = y > 0 ? out[rs - stride + x] : 0;
      const c = x >= ch && y > 0 ? out[rs - stride + x - ch] : 0;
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
  for (let i = 0; i < w * h; i++) {
    let r, g, b, a = 255;
    if (ct === 6) { r = out[i * 4]; g = out[i * 4 + 1]; b = out[i * 4 + 2]; a = out[i * 4 + 3]; }
    else if (ct === 2) { r = out[i * 3]; g = out[i * 3 + 1]; b = out[i * 3 + 2]; }
    else if (ct === 0) { r = g = b = out[i]; }
    else if (ct === 4) { r = g = b = out[i * 2]; a = out[i * 2 + 1]; }
    else {
      const idx = out[i];
      r = palette[idx * 3]; g = palette[idx * 3 + 1]; b = palette[idx * 3 + 2];
      if (trns && idx < trns.length) a = trns[idx];
    }
    rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = a;
  }
  return { width: w, height: h, data: rgba };
}

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}

export function encodePNG(w, h, rgba) {
  const src = Buffer.isBuffer(rgba) ? rgba : Buffer.from(rgba);
  const rowLen = w * 4 + 1;
  const raw = Buffer.alloc(rowLen * h);
  for (let y = 0; y < h; y++) {
    raw[y * rowLen] = 0;
    src.copy(raw, y * rowLen + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export function resizeImage(img, dw, dh) {
  const { width: sw, height: sh, data: sd } = img;
  const out = Buffer.alloc(dw * dh * 4);
  const xScale = sw / dw;
  const yScale = sh / dh;
  for (let dy = 0; dy < dh; dy++) {
    const sy0 = dy * yScale, sy1 = sy0 + yScale;
    const yStart = Math.floor(sy0), yEnd = Math.min(sh, Math.ceil(sy1));
    for (let dx = 0; dx < dw; dx++) {
      const sx0 = dx * xScale, sx1 = sx0 + xScale;
      const xStart = Math.floor(sx0), xEnd = Math.min(sw, Math.ceil(sx1));
      let r = 0, g = 0, b = 0, a = 0, wsum = 0;
      for (let sy = yStart; sy < yEnd; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        for (let sx = xStart; sx < xEnd; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;
          const w = wx * wy;
          const i = (sy * sw + sx) * 4;
          const af = sd[i + 3] / 255;
          r += sd[i] * af * w;
          g += sd[i + 1] * af * w;
          b += sd[i + 2] * af * w;
          a += sd[i + 3] * w;
          wsum += w;
        }
      }
      const di = (dy * dw + dx) * 4;
      if (a > 0) {
        const aw = a / 255;
        out[di] = Math.round(r / aw);
        out[di + 1] = Math.round(g / aw);
        out[di + 2] = Math.round(b / aw);
      }
      out[di + 3] = Math.round(a / Math.max(wsum, 1e-6));
    }
  }
  return out;
}

export function scaleToSquare(img, size, padRatio = 0.08) {
  const inner = Math.round(size * (1 - padRatio * 2));
  const s = Math.min(inner / img.width, inner / img.height);
  const dw = Math.max(1, Math.round(img.width * s));
  const dh = Math.max(1, Math.round(img.height * s));
  const ox = Math.round((size - dw) / 2);
  const oy = Math.round((size - dh) / 2);
  const out = Buffer.alloc(size * size * 4);
  const sd = img.data;
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(img.height - 1, Math.floor(y / s));
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(img.width - 1, Math.floor(x / s));
      const si = (sy * img.width + sx) * 4;
      const di = ((oy + y) * size + ox + x) * 4;
      out[di] = sd[si]; out[di + 1] = sd[si + 1]; out[di + 2] = sd[si + 2]; out[di + 3] = sd[si + 3];
    }
  }
  return out;
}
