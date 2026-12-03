import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist-single');
const RELEASE = path.join(ROOT, 'release');

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json',
};

function dataURI(src) {
  const clean = src.replace(/^\.?\//, '');
  const abs = path.join(DIST, clean.split('/').join(path.sep));
  if (!fs.existsSync(abs)) throw new Error('missing asset for inline: ' + src);
  const mime = MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream';
  return 'data:' + mime + ';base64,' + fs.readFileSync(abs).toString('base64');
}

function attr(tag, name) {
  const m = tag.match(new RegExp('\\s' + name + '\\s*=\\s*"([^"]*)"', 'i'));
  return m ? m[1] : null;
}

function main() {
  const htmlPath = path.join(DIST, 'index.html');
  if (!fs.existsSync(htmlPath)) throw new Error('dist-single/index.html missing - run vite build first');
  let html = fs.readFileSync(htmlPath, 'utf8');

  const manifestPath = path.join(DIST, 'assets', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const inlineSrc = (obj, key = 'src') => {
    if (obj && obj[key]) obj[key] = dataURI(obj[key]);
  };
  manifest.backgrounds.forEach((b) => inlineSrc(b));
  manifest.actions.forEach((a) => {
    (a.files || []).forEach((f) => inlineSrc(f));
    if (a.atlas) inlineSrc(a.atlas, 'image');
  });
  inlineSrc(manifest.logo);
  (manifest.icons || []).forEach((i) => inlineSrc(i));
  (manifest.projectiles || []).forEach((p) => inlineSrc(p));
  // Potion icons + any Item/ drink frames (same pass as projectiles).
  (manifest.items || []).forEach((it) => {
    inlineSrc(it.icon);
    (it.drink?.frames || []).forEach((f) => inlineSrc(f));
  });

  const manifestJson = JSON.stringify(manifest).replace(/</g, '\\u003c');
  let inject = '<script>window.__VZ_MANIFEST__=' + manifestJson + ';</script>';

  const skillsManifestPath = path.join(DIST, 'assets', 'skills_manifest.json');
  if (fs.existsSync(skillsManifestPath)) {
    const sm = JSON.parse(fs.readFileSync(skillsManifestPath, 'utf8'));
    (sm.skills || []).forEach((s) => {
      ['cast', 'projectile', 'impact'].forEach((k) => {
        (s[k]?.frames || []).forEach((f) => inlineSrc(f));
      });
    });
    const smJson = JSON.stringify(sm).replace(/</g, '\\u003c');
    inject += '\n<script>window.__VZ_SKILLS_MANIFEST__=' + smJson + ';</script>';
  }

  const enemiesManifestPath = path.join(DIST, 'assets', 'enemies_manifest.json');
  if (fs.existsSync(enemiesManifestPath)) {
    const em = JSON.parse(fs.readFileSync(enemiesManifestPath, 'utf8'));
    (em.enemies || []).forEach((e) => {
      Object.values(e.actions || {}).forEach((a) => {
        (a.frames || []).forEach((f) => inlineSrc(f));
      });
      // Boss power frames (charge / blast / projectile / impact) must be inlined too.
      Object.values(e.powers || {}).forEach((p) => {
        Object.values(p.kinds || {}).forEach((k) => {
          (k.frames || []).forEach((f) => inlineSrc(f));
        });
      });
    });
    const emJson = JSON.stringify(em).replace(/</g, '\\u003c');
    inject += '\n<script>window.__VZ_ENEMIES_MANIFEST__=' + emJson + ';</script>';
  }

  let css = '';
  let js = '';

  html = html.replace(/<link\b[^>]*>/gi, (tag) => {
    const rel = (attr(tag, 'rel') || '').toLowerCase();
    const href = attr(tag, 'href');
    if (rel === 'stylesheet' && href) {
      css += fs.readFileSync(path.join(DIST, href.replace(/^\.?\//, '').split('/').join(path.sep)), 'utf8') + '\n';
      return '';
    }
    if (rel === 'modulepreload') return '';
    if (rel === 'icon' && href && href.includes('assets/')) {
      return '<link rel="icon" href="' + dataURI(href) + '">';
    }
    if (rel === 'apple-touch-icon' && href && href.includes('assets/')) {
      return '<link rel="apple-touch-icon" href="' + dataURI(href) + '">';
    }
    if (rel === 'manifest' && href) {
      const wmPath = path.join(DIST, href.replace(/^\.?\//, '').split('/').join(path.sep));
      if (fs.existsSync(wmPath)) {
        const wm = JSON.parse(fs.readFileSync(wmPath, 'utf8'));
        (wm.icons || []).forEach((i) => { if (i.src) i.src = dataURI(i.src); });
        const b64 = Buffer.from(JSON.stringify(wm)).toString('base64');
        return '<link rel="manifest" href="data:application/manifest+json;base64,' + b64 + '">';
      }
    }
    return tag;
  });

  html = html.replace(/<script\b[^>]*\ssrc="([^"]+)"[^>]*><\/script>/gi, (m, src) => {
    js += fs.readFileSync(path.join(DIST, src.replace(/^\.?\//, '').split('/').join(path.sep)), 'utf8') + '\n';
    return '';
  });

  if (!js) throw new Error('no JS bundle found to inline');

  // Inline any remaining DOM references (e.g. the title-screen logo <img>) that
  // point into assets/ or bundle/ but were not handled by the tag passes above.
  html = html.replace(/(src|href)="(\.?\/?(?:assets|bundle)\/[^"]+)"/gi, (m, name, url) => {
    const abs = path.join(DIST, url.replace(/^\.?\//, '').split('/').join(path.sep));
    if (!fs.existsSync(abs)) return m;
    return name + '="' + dataURI(url) + '"';
  });

  js = js.replace(/<\/script/gi, '<\\/script');

  html = html.replace('</head>', '<style>\n' + css + '</style>\n' + inject + '\n</head>');
  html = html.replace('</body>', '<script type="module">\n' + js + '\n</script>\n</body>');

  const leftovers = html.match(/(?:src|href)="\.?\/(?:assets|bundle)\//g);
  if (leftovers) throw new Error('unresolved local references remain: ' + leftovers.slice(0, 5).join(', '));

  fs.mkdirSync(RELEASE, { recursive: true });
  const outPath = path.join(RELEASE, 'VentureZaxc.html');
  fs.writeFileSync(outPath, html);
  const mb = (Buffer.byteLength(html) / 1048576).toFixed(1);
  console.log('[single] ' + path.relative(ROOT, outPath) + '  ' + mb + ' MB  (offline, self-contained)');
}

main();
