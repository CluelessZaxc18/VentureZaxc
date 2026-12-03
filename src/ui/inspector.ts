import type { ActionRuntime, Manifest } from '../systems/assets';
import type { SkillInspectorItem } from '../skills/inspectorTab';
import type { EnemyInspectorItem } from '../enemies/inspectorTab';
import type { ItemInspectorItem } from '../items/inspectorTab';
import { bus } from '../systems/bus';

export type InspectorTab = 'actions' | 'skills' | 'enemies' | 'items';

export interface InspectorCallbacks {
  onSelect: (id: string) => void;
  onSelectSkill?: (key: string) => void;
  onSelectEnemy?: (key: string) => void;
  onSelectItem?: (key: string) => void;
  onTabChange?: (tab: InspectorTab) => void;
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
  private skillItems: SkillInspectorItem[];
  private enemyItems: EnemyInspectorItem[];
  private itemItems: ItemInspectorItem[];
  private manifest: Manifest;
  private cb: InspectorCallbacks;
  private rows = new Map<string, HTMLElement>();
  private selectedId = '';
  private tab: InspectorTab = 'actions';
  private tabBtns = new Map<InspectorTab, HTMLButtonElement>();

  constructor(
    manifest: Manifest,
    actions: ActionRuntime[],
    cb: InspectorCallbacks,
    skillItems: SkillInspectorItem[] = [],
    enemyItems: EnemyInspectorItem[] = [],
    itemItems: ItemInspectorItem[] = [],
  ) {
    this.manifest = manifest;
    this.itemItems = itemItems;
    this.actions = actions;
    this.skillItems = skillItems;
    this.enemyItems = enemyItems;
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

    const tabDefs: [InspectorTab, string][] = [['actions', 'ACTIONS']];
    if (this.skillItems.length) tabDefs.push(['skills', 'SKILLS']);
    if (this.enemyItems.length) tabDefs.push(['enemies', 'ENEMIES']);
    if (this.itemItems.length) tabDefs.push(['items', 'ITEMS']);
    if (tabDefs.length > 1) {
      const tabs = document.createElement('div');
      tabs.className = 'insp-tabs';
      for (const [id, label] of tabDefs) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.classList.toggle('active', id === this.tab);
        b.addEventListener('click', () => this.switchTab(id));
        tabs.appendChild(b);
        this.tabBtns.set(id, b);
      }
      panel.append(head, tabs, this.listEl);
    } else {
      panel.append(head, this.listEl);
    }

    this.renderList();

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

    panel.append(this.infoEl, foot);
    this.root.appendChild(panel);
    document.getElementById('app')?.appendChild(this.root);
  }

  private switchTab(tab: InspectorTab): void {
    if (this.tab === tab) return;
    this.tab = tab;
    for (const [k, b] of this.tabBtns) b.classList.toggle('active', k === tab);
    this.renderList();
    this.cb.onTabChange?.(tab);
    if (tab === 'skills' && this.skillItems[0]) this.cb.onSelectSkill?.(this.skillItems[0].key);
    if (tab === 'enemies' && this.enemyItems[0]) this.cb.onSelectEnemy?.(this.enemyItems[0].key);
    if (tab === 'items' && this.itemItems[0]) this.cb.onSelectItem?.(this.itemItems[0].key);
    if (tab === 'actions' && this.actions[0]) this.cb.onSelect(this.actions[0].id);
  }

  private renderList(): void {
    this.listEl.innerHTML = '';
    this.rows.clear();
    if (this.tab === 'enemies') {
      for (const e of this.enemyItems) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'insp-row';
        row.dataset.id = e.key;
        const name = document.createElement('div');
        name.textContent = e.label;
        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.textContent = `${e.count}f @ ${Math.round(e.fps)}fps · scale ${e.scale.toFixed(2)}x`;
        row.append(name, meta);
        row.addEventListener('click', () => this.cb.onSelectEnemy?.(e.key));
        this.listEl.appendChild(row);
        this.rows.set(e.key, row);
      }
      return;
    }

    if (this.tab === 'items') {
      for (const it of this.itemItems) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'insp-row';
        row.dataset.id = it.key;
        const name = document.createElement('div');
        name.textContent = it.label;
        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.textContent = `${it.frames[0].texW}x${it.frames[0].texH} icon · drink ${
          it.hasDrink ? it.frames.length - 1 + 'f' : 'fallback'
        } · ${it.drinkAction}`;
        row.append(name, meta);
        row.addEventListener('click', () => this.cb.onSelectItem?.(it.key));
        this.listEl.appendChild(row);
        this.rows.set(it.key, row);
      }
      return;
    }

    if (this.tab === 'skills') {
      for (const s of this.skillItems) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'insp-row';
        row.dataset.id = s.key;
        const name = document.createElement('div');
        name.textContent = s.label;
        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.textContent = `${s.sizeText} · ${s.count}f @ ${s.fps}fps · scale ${s.scale}`;
        row.append(name, meta);
        row.addEventListener('click', () => this.cb.onSelectSkill?.(s.key));
        this.listEl.appendChild(row);
        this.rows.set(s.key, row);
      }
      return;
    }

    const hasIdle = this.actions.some((a) => a.action === 'idle');
    for (const a of this.actions) {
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

    if (this.manifest.unmapped.length) {
      const sec = document.createElement('div');
      sec.className = 'dbg-sec';
      sec.textContent = `UNMAPPED (${this.manifest.unmapped.length})`;
      this.listEl.appendChild(sec);
      for (const u of this.manifest.unmapped) {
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
  }

  setActiveSkill(key: string): void {
    this.selectedId = key;
    for (const [rid, row] of this.rows) row.classList.toggle('active', rid === key);
    const s = this.skillItems.find((x) => x.key === key);
    this.infoEl.innerHTML = '';
    if (!s) return;
    for (const line of [`id: ${s.skillId} (${s.kind})`, `frames: ${s.count} · ${s.sizeText} · ${s.fps} fps · scale ${s.scale}`]) {
      const d = document.createElement('div');
      d.textContent = line;
      this.infoEl.appendChild(d);
    }
  }

  setActiveItem(key: string): void {
    this.selectedId = key;
    for (const [rid, row] of this.rows) row.classList.toggle('active', rid === key);
    const it = this.itemItems.find((x) => x.key === key);
    this.infoEl.innerHTML = '';
    if (!it) return;
    for (const line of [
      `item: ${it.id}`,
      `icon: ${it.frames[0].texW}x${it.frames[0].texH}`,
      `drink: ${it.hasDrink ? it.frames.length - 1 + ' frames' : 'no Item/ frames — player action ' + it.drinkAction}`,
      `facing ${it.facing} · scale ${it.scale}`,
      ...it.notes,
    ]) {
      const d = document.createElement('div');
      d.textContent = line;
      this.infoEl.appendChild(d);
    }
  }

  setActiveEnemy(key: string): void {
    this.selectedId = key;
    for (const [rid, row] of this.rows) row.classList.toggle('active', rid === key);
    const e = this.enemyItems.find((x) => x.key === key);
    this.infoEl.innerHTML = '';
    if (!e) return;
    for (const line of [
      `enemy: ${e.enemyId} (${e.action ?? e.powerKind ?? '?'})`,
      `frames: ${e.count} · ${e.fps} fps · runtime scale ${e.scale.toFixed(2)}x · body ${e.bodyH}px`,
      `hurtbox: ${e.hurtbox.w}x${e.hurtbox.h} anchored at the feet`,
    ]) {
      const d = document.createElement('div');
      d.textContent = line;
      this.infoEl.appendChild(d);
    }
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
