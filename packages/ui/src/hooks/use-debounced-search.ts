import { useRef, useState } from "react";
import { useMountEffect } from "./use-mount-effect";

/** How long a list search waits after the last key before it hits the API. */
const SEARCH_DEBOUNCE_MS = 250;

/**
 * The search box of a server-filtered list.
 *
 * `value` follows the keys at once; `onCommit` (which sets the URL / query
 * state that feeds the list and count requests) runs once the typing pauses
 * for `delayMs`. A real debounce: the timer lives in a ref and is armed by the
 * change handler (no effect), so typing "balança" sends one request set, not
 * seven. Clearing the box commits at once. `committed` is the value the
 * requests already use.
 *
 * The box keeps exactly what the user typed, trailing space included: a commit
 * must not rewrite it, or pausing after "balança " would eat the space and the
 * next word would glue on ("balançaanalítica"). It resyncs to `committed` only
 * when that changes to something the user's text does not explain: a URL change
 * from elsewhere (back button, "Limpar filtros").
 *
 * The committed value is trimmed, and a commit that would not change it (a
 * trailing space, a typo undone) is skipped, so it neither refetches nor sends
 * the list back to page 1. `onCommit` runs from a timer: it must not close over
 * other state (it would read the render that armed the timer); set URL or query
 * state through setters only.
 */
export function useDebouncedSearch({
  committed,
  onCommit,
  delayMs = SEARCH_DEBOUNCE_MS,
}: {
  committed: string;
  onCommit: (value: string) => void;
  delayMs?: number;
}) {
  // `null` = nothing typed (or since reset): the box mirrors `committed`.
  const [draft, setDraft] = useState<string | null>(null);
  // The last value this hook committed itself. Its own commit can land while
  // the user has already typed on ("CA" commits while the box holds "CAL"):
  // that is not an external change and must not reset the box.
  const [ownCommit, setOwnCommit] = useState<string | null>(null);
  const [seenCommitted, setSeenCommitted] = useState(committed);
  if (seenCommitted !== committed) {
    setSeenCommitted(committed);
    // Our own commit leaves the (untrimmed) draft alone; anything else is an
    // external change and wins.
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

  // A pending commit must not fire after the page is gone: it would write the
  // search into the URL of whatever route the user went to.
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
    // `committed` is read here, in the handler, so the timer compares against
    // the value the requests used when the user typed.
    if (value === "") {
      commit(value, committed);
      return;
    }
    timer.current = setTimeout(() => commit(value, committed), delayMs);
  }

  /** Drops what was typed and any pending commit ("Limpar filtros"). */
  function reset() {
    cancel();
    setDraft(null);
    setOwnCommit(null);
  }

  return {
    value: draft ?? committed,
    onChange,
    reset,
    /** True between the last key and the commit. */
    isDebouncing: draft !== null && draft.trim() !== committed,
    /**
     * The user has typed since the last `reset()` (or since the box last
     * followed `committed`): `value` is their text, not just the committed
     * value. A picker that shows something else while idle (a selected name)
     * shows `value` only while this is true.
     */
    isEditing: draft !== null,
  };
}
