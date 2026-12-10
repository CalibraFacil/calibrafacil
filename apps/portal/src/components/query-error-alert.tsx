import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@calibra-facil/ui/alert";
import { Alert02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@calibra-facil/ui/button";

/**
 * The error state of a page or list: what failed, the server's message when
 * there is one, and a retry that refetches the query. Use it where there is
 * nothing to show; when the page already has data, use `RefetchErrorAlert`.
 */
export function QueryErrorAlert({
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
    <Alert variant="error">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        {message ??
          "Tente novamente em instantes. Se o problema continuar, fale com o laboratório."}
      </AlertDescription>
      <div className="mt-2">
        <Button
          variant="outline"
          size="sm"
          loading={retrying}
          onClick={onRetry}
        >
          Tentar novamente
        </Button>
      </div>
    </Alert>
  );
}

/**
 * A background refetch failed while the page still holds data (TanStack Query
 * keeps `data` and sets `error`; window focus refetches). The page stays: this
 * one-line notice says the numbers may be stale and offers a retry.
 */
export function RefetchErrorAlert({
  onRetry,
  retrying = false,
}: {
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <Alert variant="warning">
      {/* The icon gives the grid its leading column, so on a phone the action
          stacks under the text instead of squeezing the title beside it. */}
      <HugeiconsIcon icon={Alert02Icon} aria-hidden />
      <AlertTitle>Não foi possível atualizar agora</AlertTitle>
      <AlertDescription>
        Você está vendo as últimas informações carregadas.
      </AlertDescription>
      <AlertAction>
        <Button
          variant="outline"
          size="sm"
          loading={retrying}
          onClick={onRetry}
        >
          Tentar novamente
        </Button>
      </AlertAction>
    </Alert>
  );
}
