import { useRef, useState } from "react";
import { useMountEffect } from "./use-mount-effect";

const SEARCH_DEBOUNCE_MS = 250;

export function useDebouncedSearch({
  committed,
  onCommit,
  delayMs = SEARCH_DEBOUNCE_MS,
}: {
  committed: string;
  onCommit: (value: string) => void;
  delayMs?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [ownCommit, setOwnCommit] = useState<string | null>(null);
  const [seenCommitted, setSeenCommitted] = useState(committed);
  if (seenCommitted !== committed) {
    setSeenCommitted(committed);
    if (
      draft !== null &&
      committed !== ownCommit &&
      draft.trim() !== committed
    ) {
      setDraft(null);
    }
  }
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function cancel() {
    if (timer.current !== undefined) clearTimeout(timer.current);
    timer.current = undefined;
  }

  useMountEffect(() => cancel);

  function commit(value: string, current: string) {
    timer.current = undefined;
    const next = value.trim();
    if (next !== current) {
      setOwnCommit(next);
      onCommit(next);
    }
  }

  function onChange(value: string) {
    cancel();
    setDraft(value);
    if (value === "") {
      commit(value, committed);
      return;
    }
    timer.current = setTimeout(() => commit(value, committed), delayMs);
  }

  function reset() {
    cancel();
    setDraft(null);
    setOwnCommit(null);
  }

  return {
    value: draft ?? committed,
    onChange,
    reset,
    isDebouncing: draft !== null && draft.trim() !== committed,
    isEditing: draft !== null,
  };
}
