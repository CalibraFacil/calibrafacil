import { t } from "@lingui/core/macro";
import { ListFooter, ListPagination } from "./list-frame";

interface DataTablePaginationProps {
  page: number;
  total: number;
  limit: number;
  onPageChange?: (page: number) => void;
  itemName?: string;
}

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
