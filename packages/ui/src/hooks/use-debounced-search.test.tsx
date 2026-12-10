// @vitest-environment jsdom

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useDebouncedSearch } from "./use-debounced-search";

describe("useDebouncedSearch", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("commits once, after the typing pauses, while the box follows the keys", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedSearch({ committed: "", onCommit, delayMs: 250 }),
    );

    act(() => result.current.onChange("b"));
    act(() => vi.advanceTimersByTime(100));
    act(() => result.current.onChange("ba"));
    act(() => vi.advanceTimersByTime(100));
    act(() => result.current.onChange("bal"));

    expect(result.current.value).toBe("bal");
    expect(onCommit).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(250));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith("bal");
  });

  it("commits an emptied box at once", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedSearch({ committed: "bal", onCommit }),
    );

    act(() => result.current.onChange(""));
    expect(onCommit).toHaveBeenCalledWith("");
  });

  it("drops a pending commit on reset and on unmount", () => {
    const onCommit = vi.fn();
    const first = renderHook(() =>
      useDebouncedSearch({ committed: "", onCommit }),
    );
    act(() => first.result.current.onChange("abc"));
    act(() => first.result.current.reset());
    act(() => vi.advanceTimersByTime(1000));
    expect(onCommit).not.toHaveBeenCalled();

    const second = renderHook(() =>
      useDebouncedSearch({ committed: "", onCommit }),
    );
    act(() => second.result.current.onChange("abc"));
    second.unmount();
    act(() => vi.advanceTimersByTime(1000));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("commits the trimmed value and skips a commit that changes nothing", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useDebouncedSearch({ committed: "bal", onCommit, delayMs: 250 }),
    );

    act(() => result.current.onChange("bal "));
    act(() => vi.advanceTimersByTime(300));
    expect(onCommit).not.toHaveBeenCalled();

    act(() => result.current.onChange("  balança  "));
    act(() => vi.advanceTimersByTime(300));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith("balança");
  });

  it("keeps the space typed before a pause, so the next word does not glue on", () => {
    const onCommit = vi.fn();
    const { result, rerender } = renderHook(
      ({ committed }) => useDebouncedSearch({ committed, onCommit }),
      { initialProps: { committed: "" } },
    );

    act(() => result.current.onChange("balança "));
    act(() => vi.advanceTimersByTime(300));
    expect(onCommit).toHaveBeenCalledExactlyOnceWith("balança");
    // The URL now holds the trimmed value; the box must not follow it.
    rerender({ committed: "balança" });
    expect(result.current.value).toBe("balança ");
    expect(result.current.isDebouncing).toBe(false);

    act(() => result.current.onChange("balança analítica"));
    expect(result.current.value).toBe("balança analítica");
  });

  it("says whether the user is editing: from the first key until reset", () => {
    const { result } = renderHook(() =>
      useDebouncedSearch({ committed: "", onCommit: vi.fn() }),
    );
    expect(result.current.isEditing).toBe(false);
    act(() => result.current.onChange("b"));
    expect(result.current.isEditing).toBe(true);
    act(() => result.current.reset());
    expect(result.current.isEditing).toBe(false);
  });

  it("resyncs the box when the committed value changes from elsewhere", () => {
    const { result, rerender } = renderHook(
      ({ committed }) => useDebouncedSearch({ committed, onCommit: vi.fn() }),
      { initialProps: { committed: "" } },
    );

    act(() => result.current.onChange("balança"));
    // Back button: the URL goes to another search.
    rerender({ committed: "peso" });
    expect(result.current.value).toBe("peso");
  });

  it("keeps a key typed while its own earlier commit was landing", () => {
    // The commit of "CA" reaches the URL a render after the user typed "L":
    // that late commit is the hook's own, not an external change.
    let committed = "";
    const { result, rerender } = renderHook(() =>
      useDebouncedSearch({
        committed,
        onCommit: (value) => {
          committed = value;
        },
        delayMs: 250,
      }),
    );

    act(() => result.current.onChange("CA"));
    act(() => vi.advanceTimersByTime(250));
    act(() => result.current.onChange("CAL"));
    rerender();

    expect(committed).toBe("CA");
    expect(result.current.value).toBe("CAL");
  });
});
