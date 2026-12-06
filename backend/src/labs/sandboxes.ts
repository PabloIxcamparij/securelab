// Administrador de entornos aislados por usuario. Cada usuario obtiene su propia copia de los
// datos ficticios de cada laboratorio; un ataque solo afecta a esa copia (RNF-01, RN-04).
import type { LabDefinition } from './types.js';

interface Entry {
  state: unknown;
  lab: LabDefinition;
  lastUsed: number;
}

export class SandboxManager {
  private entries = new Map<string, Entry>();

  constructor(private opts: { maxEntries?: number; idleMs?: number } = {}) {}

  get<S>(userId: number, lab: LabDefinition<S>): S {
    const id = `${userId}:${lab.key}`;
    let entry = this.entries.get(id);
    if (!entry) {
      this.evict();
      entry = { state: lab.createState(), lab: lab as LabDefinition, lastUsed: Date.now() };
      this.entries.set(id, entry);
    }
    entry.lastUsed = Date.now();
    return entry.state as S;
  }

  /** Restablece los escenarios (CU-08). No toca cuentas ni progreso: esos viven en el núcleo. */
  reset(filter?: { userId?: number; labKey?: string }): number {
    let count = 0;
    for (const [id, entry] of this.entries) {
      const [uid, key] = id.split(':');
      if (filter?.userId !== undefined && Number(uid) !== filter.userId) continue;
      if (filter?.labKey !== undefined && key !== filter.labKey) continue;
      entry.lab.disposeState?.(entry.state);
      this.entries.delete(id);
      count += 1;
    }
    return count;
  }

  size(): number {
    return this.entries.size;
  }

  private evict(): void {
    const max = this.opts.maxEntries ?? 2000;
    const idle = this.opts.idleMs ?? 2 * 60 * 60 * 1000;
    const now = Date.now();
    for (const [id, e] of this.entries) {
      if (now - e.lastUsed > idle) {
        e.lab.disposeState?.(e.state);
        this.entries.delete(id);
      }
    }
    while (this.entries.size >= max) {
      const [oldestId, oldest] = [...this.entries].sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0];
      oldest.lab.disposeState?.(oldest.state);
      this.entries.delete(oldestId);
    }
  }
}
