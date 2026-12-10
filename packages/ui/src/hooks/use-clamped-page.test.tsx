// @vitest-environment jsdom

import { cleanup, render, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useClampedPage } from "./use-clamped-page";

afterEach(cleanup);

const ANSWER = { rows: [] };

function clamp(args: {
  page: number;
  total: number;
  data?: unknown;
  isPlaceholderData?: boolean;
  rowCount: number;
}) {
  const onPageChange = vi.fn();
  const { result } = renderHook(() =>
    useClampedPage({
      page: args.page,
      pageSize: 20,
      total: args.total,
      query: {
        data: "data" in args ? args.data : ANSWER,
        isPlaceholderData: args.isPlaceholderData ?? false,
      },
      rowCount: args.rowCount,
      onPageChange,
    }),
  );
  return { result, onPageChange };
}

describe("useClampedPage", () => {
  it("leaves a page inside the range alone", () => {
    const { result } = clamp({ page: 2, total: 45, rowCount: 5 });
    expect(result.current.page).toBe(2);
    expect(result.current.urlSync).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isClamping).toBe(false);
  });

  it("is loading, and does not clamp, before the list has answered", () => {
    const { result } = clamp({
      page: 9,
      total: 0,
      data: undefined,
      rowCount: 0,
    });
    expect(result.current.page).toBe(9);
    expect(result.current.urlSync).toBeNull();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isClamping).toBe(false);
  });

  it("clamps a stale page, writes it back to the URL once, and loads meanwhile", () => {
    const { result, onPageChange } = clamp({ page: 9, total: 45, rowCount: 0 });
    expect(result.current.page).toBe(3);
    expect(result.current.urlSync).not.toBeNull();
    expect(result.current.isClamping).toBe(true);
    expect(result.current.isLoading).toBe(true);
    render(result.current.urlSync);
    expect(onPageChange).toHaveBeenCalledExactlyOnceWith(3);
  });

  it("does not clamp on the total of a placeholder", () => {
    // The screen still holds another query's answer (total 0): that must not
    // pull the requested page down to 1.
    const { result } = clamp({
      page: 4,
      total: 0,
      isPlaceholderData: true,
      rowCount: 10,
    });
    expect(result.current.page).toBe(4);
    expect(result.current.urlSync).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it("does not call an empty placeholder page a result while the clamped page loads", () => {
    // After the URL write: page 3 is requested, the screen still holds the
    // out-of-range page 9 (zero rows) as placeholder data.
    const { result } = clamp({
      page: 3,
      total: 45,
      isPlaceholderData: true,
      rowCount: 0,
    });
    expect(result.current.urlSync).toBeNull();
    expect(result.current.isClamping).toBe(true);
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isEmpty).toBe(false);
  });

  it("shows placeholder rows, and a real empty answer, as loaded", () => {
    const placeholderRows = clamp({
      page: 1,
      total: 45,
      isPlaceholderData: true,
      rowCount: 20,
    });
    expect(placeholderRows.result.current.isLoading).toBe(false);
    const empty = clamp({ page: 1, total: 0, rowCount: 0 });
    expect(empty.result.current.isLoading).toBe(false);
    expect(empty.result.current.isClamping).toBe(false);
    expect(empty.result.current.isEmpty).toBe(true);
    expect(placeholderRows.result.current.isEmpty).toBe(false);
  });
});
