import { t } from "@lingui/core/macro";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@calibra-facil/ui/alert";
import { TriangleAlertIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";

export function QueryErrorAlert({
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
    <Alert variant="error">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        {message ??
          t`Tente novamente em instantes. Se o problema continuar, fale com o laboratório.`}
      </AlertDescription>
      <div className="mt-2">
        <Button
          variant="outline"
          size="sm"
          loading={retrying}
          onClick={onRetry}
        >
          {t`Tentar novamente`}
        </Button>
      </div>
    </Alert>
  );
}

export function RefetchErrorAlert({
  onRetry,
  retrying = false,
}: {
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <Alert variant="warning">
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{t`Não foi possível atualizar agora`}</AlertTitle>
      <AlertDescription>
        {t`Você está vendo as últimas informações carregadas.`}
      </AlertDescription>
      <AlertAction>
        <Button
          variant="outline"
          size="sm"
          loading={retrying}
          onClick={onRetry}
        >
          {t`Tentar novamente`}
        </Button>
      </AlertAction>
    </Alert>
  );
}
