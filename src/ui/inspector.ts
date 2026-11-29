import type { ActionRuntime, Manifest } from '../systems/assets';
import { bus } from '../systems/bus';

export interface InspectorCallbacks {
  onSelect: (id: string) => void;
  onFlip: () => void;
  onClose: () => void;
}

function badge(text: string, cls = ''): HTMLElement {
  const b = document.createElement('span');
  b.className = 'badge' + (cls ? ' ' + cls : '');
  b.textContent = text;
  return b;
}

export class InspectorPanel {
  private root: HTMLElement;
  private listEl: HTMLElement;
  private infoEl: HTMLElement;
  private actions: ActionRuntime[];
  private manifest: Manifest;
  private cb: InspectorCallbacks;
  private rows = new Map<string, HTMLElement>();
  private selectedId = '';

  constructor(manifest: Manifest, actions: ActionRuntime[], cb: InspectorCallbacks) {
    this.manifest = manifest;
    this.actions = actions;
    this.cb = cb;

    this.root = document.createElement('div');
    this.root.id = 'inspector';
    this.root.className = 'show';

    const panel = document.createElement('div');
    panel.className = 'insp-panel';

    const head = document.createElement('div');
    head.className = 'insp-head';
    const title = document.createElement('span');
    title.textContent = 'ASSET INSPECTOR';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'CLOSE';
    close.addEventListener('click', () => this.cb.onClose());
    head.append(title, close);

    this.listEl = document.createElement('div');
    this.listEl.className = 'insp-list';

    const hasIdle = actions.some((a) => a.action === 'idle');
    for (const a of actions) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'insp-row';
      row.dataset.id = a.id;
      const name = document.createElement('div');
      name.textContent = a.label;
      if (a.needsConfirmation) name.append(badge('CHECK', 'warn'));
      if (!hasIdle && a.action === 'run') name.append(badge('IDLE GEN', 'gen'));
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = `${a.source} · ${a.frameSize[0]}x${a.frameSize[1]} · grid ${a.columns}x${a.rows} · ${a.frameCount}f @ ${a.fps}fps`;
      row.append(name, meta);
      row.addEventListener('click', () => this.cb.onSelect(a.id));
      this.listEl.appendChild(row);
      this.rows.set(a.id, row);
    }

    if (manifest.unmapped.length) {
      const sec = document.createElement('div');
      sec.className = 'dbg-sec';
      sec.textContent = `UNMAPPED (${manifest.unmapped.length})`;
      this.listEl.appendChild(sec);
      for (const u of manifest.unmapped) {
        const row = document.createElement('div');
        row.className = 'insp-row';
        const n = document.createElement('div');
        n.textContent = u.source.split('/').pop() || u.src;
        const m = document.createElement('div');
        m.className = 'meta';
        m.textContent = u.reason;
        row.append(n, m);
        this.listEl.appendChild(row);
      }
    }

    this.infoEl = document.createElement('div');
    this.infoEl.className = 'insp-info';

    const foot = document.createElement('div');
    foot.className = 'insp-foot';
    const flip = document.createElement('button');
    flip.type = 'button';
    flip.textContent = 'FLIP FACING';
    flip.addEventListener('click', () => this.cb.onFlip());
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'COPY OVERRIDES';
    copy.addEventListener('click', () => this.copyOverrides());
    foot.append(flip, copy);

    panel.append(head, this.listEl, this.infoEl, foot);
    this.root.appendChild(panel);
    document.getElementById('app')?.appendChild(this.root);
  }

  setActive(id: string): void {
    this.selectedId = id;
    for (const [rid, row] of this.rows) row.classList.toggle('active', rid === id);
    const a = this.actions.find((x) => x.id === id);
    if (!a) {
      this.infoEl.textContent = '';
      return;
    }
    const hasIdle = this.actions.some((x) => x.action === 'idle');
    const lines: string[] = [];
    lines.push(`source: ${a.files[0]?.src ?? a.atlas?.image ?? '?'}`);
    lines.push(`frames: ${a.frameCount} · ${a.frameSize[0]}x${a.frameSize[1]} · grid ${a.columns}x${a.rows} · ${a.fps} fps`);
    lines.push(`align: ${a.align} · ref: ${a.refBottom < 0 ? 'per-frame' : a.refBottom}px · scale ${a.scale}`);
    if (a.needsConfirmation) lines.push('needs confirmation: grid detection was uncertain (using whole image or fallback).');
    if (!hasIdle && a.action === 'run') lines.push('idle: generated in code from the most neutral run frame (add idle art to replace).');
    this.infoEl.innerHTML = '';
    for (const l of lines) {
      const d = document.createElement('div');
      d.textContent = l;
      this.infoEl.appendChild(d);
    }
  }

  private copyOverrides(): void {
    const a = this.actions.find((x) => x.id === this.selectedId);
    if (!a) return;
    const payload = {
      actions: {
        [a.id]: {
          frameSize: a.frameSize,
          columns: a.columns,
          rows: a.rows,
          fps: a.fps,
          loop: a.loop,
          align: a.align,
          scale: a.scale,
          offsetX: a.offsetX,
          offsetY: a.offsetY,
        },
      },
    };
    const text = JSON.stringify(payload, null, 2);
    const done = () => bus.emit('toast', 'Overrides copied to clipboard');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => this.fallbackCopy(text, done));
    } else {
      this.fallbackCopy(text, done);
    }
  }

  private fallbackCopy(text: string, done: () => void): void {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      done();
    } catch {
      bus.emit('toast', 'Copy failed');
    }
    ta.remove();
  }

  destroy(): void {
    this.root.remove();
  }
}
