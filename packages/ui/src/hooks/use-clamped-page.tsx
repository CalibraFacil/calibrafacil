import type { ReactElement } from "react";

import { clampListPage } from "../components/list-frame";
import { useMountEffect } from "./use-mount-effect";

/**
 * The page a server-paginated list should request and show, and whether the
 * list is still loading or being clamped.
 *
 * ```tsx
 * const { data, isPlaceholderData } = useThingsListData({ page: urlPage, ... })
 * const rows = data?.data ?? []
 * const { page, isLoading, urlSync } = useClampedPage({
 *   page: urlPage,
 *   pageSize,
 *   total: data?.pagination.total ?? 0,
 *   query: { data, isPlaceholderData },
 *   rowCount: rows.length,
 *   onPageChange: setPage,
 * })
 * // render {urlSync} anywhere; skeleton while `isLoading`;
 * // empty state only when `!isLoading && rows.length === 0`.
 * // The "nothing registered yet" state (no filters, total 0) needs
 * // `!isLoading` too — not just `data !== undefined`: right after a filter is
 * // cleared the placeholder is still the filtered (empty) answer.
 * ```
 *
 * Every input is required, so none can be left out to switch the detection
 * off: `query` is the list query (`data` and `isPlaceholderData` straight from
 * TanStack Query, the `data` of a disabled query is `undefined`) and
 * `rowCount` is the number of rows the server returned for the page on
 * screen (before any client-side filtering).
 *
 * A stale `?page=9` (a shared link, a back-button after the data shrank) is
 * only knowable once the list answers with its `total`. From then on the
 * request uses the clamped page and the clamp is written back to the URL (by
 * the renderless, keyed `urlSync`, once on mount: no effect in the page).
 *
 * `isLoading` is the one flag a page reads: there is no answer yet, or the
 * answer belongs to a page that is being replaced (`isClamping`). It covers the
 * whole clamp: the out-of-range answer (`urlSync` pending) and the gap after
 * the URL write, when `placeholderData` still holds the empty page that was
 * out of range. Those zero rows are never "Nenhum resultado" / "Nenhum … ainda".
 * A caller that also gates on something else (`enabled`, an offline state)
 * ORs it with `isLoading`; it never replaces it.
 */
export function useClampedPage({
  page,
  pageSize,
  total,
  query,
  rowCount,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  /** `pagination.total` of the answer (0 while there is none). */
  total: number;
  /** The list query: `undefined` data = no answer yet (or disabled). */
  query: {
    data: unknown;
    /** The data on screen belongs to another query (`keepPreviousData`). */
    isPlaceholderData: boolean;
  };
  /** Server rows on screen, to tell an empty placeholder from a real empty answer. */
  rowCount: number;
  onPageChange: (page: number) => void;
}): {
  page: number;
  urlSync: ReactElement | null;
  /** The page is being clamped, or placeholder data is an empty page. */
  isClamping: boolean;
  /** No answer yet, or `isClamping`: show the skeleton, not an empty state. */
  isLoading: boolean;
  /**
   * A settled answer with no rows: the only condition under which a page may
   * show an empty state ("Nenhum resultado" with filters, "Nenhum … ainda"
   * without). Never true for a placeholder or before the first answer.
   */
  isEmpty: boolean;
} {
  const hasAnswer = query.data !== undefined;
  // A placeholder carries another query's total: only a real answer clamps.
  const settled = hasAnswer && !query.isPlaceholderData;
  const effective = settled ? clampListPage(page, pageSize, total) : page;
  const urlSync =
    effective !== page ? (
      <ClampPageToUrl
        key={effective}
        page={effective}
        onPageChange={onPageChange}
      />
    ) : null;
  const emptyPlaceholder = query.isPlaceholderData && rowCount === 0;
  const isClamping = urlSync !== null || emptyPlaceholder;
  return {
    page: effective,
    urlSync,
    isClamping,
    isLoading: !hasAnswer || isClamping,
    isEmpty: hasAnswer && !isClamping && rowCount === 0,
  };
}

function ClampPageToUrl({
  page,
  onPageChange,
}: {
  page: number;
  onPageChange: (page: number) => void;
}) {
  useMountEffect(() => {
    onPageChange(page);
  });
  return null;
}
