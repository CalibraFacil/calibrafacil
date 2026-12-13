import { t } from "@lingui/core/macro";
import { ListFooter, ListPagination } from "./list-frame";

interface DataTablePaginationProps {
  page: number;
  total: number;
  limit: number;
  /** Without it the footer shows the range summary only. */
  onPageChange?: (page: number) => void;
  itemName?: string;
}

/**
 * `DataTable`'s footer: the `ListFooter` + `ListPagination` of a list page
 * (the one footer of the design system), fed from the API's
 * `{ page, limit, total }` pagination shape, so a list whose `DataTable`
 * pages itself and a list with its own `ListFooter` look and behave the same.
 * The summary ("21–40 de 142 …") shows even on a single page; the pager only
 * when there is more than one.
 */
export function DataTablePagination({
  page,
  total,
  limit,
  onPageChange,
  itemName = t`itens`,
}: DataTablePaginationProps) {
  return (
    <ListFooter>
      <ListPagination
        page={page}
        pageSize={limit}
        total={total}
        onPageChange={onPageChange}
        itemLabel={itemName}
        label={t`Paginação de ${itemName}`}
      />
    </ListFooter>
  );
}
