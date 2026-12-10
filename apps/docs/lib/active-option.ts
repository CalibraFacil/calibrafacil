// The id of the result the search dialog has highlighted.
//
// The highlighted result lives inside fumadocs' result list (its arrow-key
// handler keeps it in the list's own state), while `aria-activedescendant` has
// to be on the input, a sibling outside the list. The list publishes the id
// here (components/search-dialog.tsx) and the dialog reads it with
// useSyncExternalStore. One search dialog exists at a time.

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
