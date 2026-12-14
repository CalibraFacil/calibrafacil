import { t } from "@lingui/core/macro";
import { TriangleAlertIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";
import { EmptyState } from "@calibra-facil/ui/empty";

export function ListLoadError({
  title,
  message,
  onRetry,
  retrying = false,
}: {
  title: string;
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
