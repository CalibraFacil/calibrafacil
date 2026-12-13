import { t } from "@lingui/core/macro";
import { TriangleAlertIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";
import { EmptyState } from "@calibra-facil/ui/empty";

/**
 * The error state of a list that has nothing to show: an `EmptyState` with a
 * retry, meant for `DataTable error` (or a `TableState` on the phone layout),
 * so a failed list reads like an empty one (the same card, the same
 * type) instead of a coloured alert box inside the table's card. A page that
 * already holds rows keeps them and uses `RefetchErrorAlert` above the list.
 */
export function ListLoadError({
  title,
  message,
  onRetry,
  retrying = false,
}: {
  title: string;
  /** One line under the title; defaults to a generic "try again" sentence. */
  message?: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <EmptyState
      size="sm"
      icon={TriangleAlertIcon}
      title={title}
      description={
        message ??
        t`Tente novamente em instantes. Se o problema continuar, fale com o laboratório.`
      }
      role="alert"
      actions={
        <Button variant="outline" loading={retrying} onClick={onRetry}>
          {t`Tentar novamente`}
        </Button>
      }
    />
  );
}
