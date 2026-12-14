let current: string | null = null;
const listeners = new Set<() => void>();

export const activeOption = {
  get: (): string | null => current,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  set(id: string | null): void {
    if (id === current) return;
    current = id;
    for (const listener of listeners) listener();
  },
};
