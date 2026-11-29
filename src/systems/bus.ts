type Handler = (payload?: unknown) => void;

class Bus {
  private map = new Map<string, Set<Handler>>();

  on(ev: string, fn: Handler): () => void {
    let set = this.map.get(ev);
    if (!set) {
      set = new Set();
      this.map.set(ev, set);
    }
    set.add(fn);
    return () => set!.delete(fn);
  }

  off(ev: string, fn: Handler): void {
    this.map.get(ev)?.delete(fn);
  }

  emit(ev: string, payload?: unknown): void {
    const set = this.map.get(ev);
    if (!set) return;
    for (const fn of [...set]) fn(payload);
  }
}

export const bus = new Bus();
