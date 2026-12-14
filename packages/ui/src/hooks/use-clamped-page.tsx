import type { ReactElement } from "react";

import { clampListPage } from "../components/list-frame";
import { useMountEffect } from "./use-mount-effect";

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
  total: number;
  query: {
    data: unknown;
    isPlaceholderData: boolean;
  };
  rowCount: number;
  onPageChange: (page: number) => void;
}): {
  page: number;
  urlSync: ReactElement | null;
  isClamping: boolean;
  isLoading: boolean;
  isEmpty: boolean;
} {
  const hasAnswer = query.data !== undefined;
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
