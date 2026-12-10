import { ListPagination } from "./list-frame";

interface DataTablePaginationProps {
  page: number;
  total: number;
  limit: number;
  onPageChange: (page: number) => void;
  itemName?: string;
}

/**
 * `DataTable`'s footer pager. A thin adapter over `ListPagination` (the one
 * pager of the design system, in `list-frame.tsx`) that maps the API's
 * `{ page, limit, total }` pagination shape onto it, so a list with a
 * `DataTable` and a list with a `ListFooter` page the same way.
 */
export function DataTablePagination({
  page,
  total,
  limit,
  onPageChange,
  itemName = "itens",
}: DataTablePaginationProps) {
  return (
    <div
      data-slot="data-table-pagination"
      className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground text-sm tabular-nums"
    >
      <ListPagination
        page={page}
        pageSize={limit}
        total={total}
        onPageChange={onPageChange}
        itemLabel={itemName}
        label={`Paginação de ${itemName}`}
      />
    </div>
  );
}
