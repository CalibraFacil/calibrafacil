import { i18n } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";

import { Button } from "@calibra-facil/ui/button";
import {
  Dialog,
  DialogFooter,
  DialogDescription,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@calibra-facil/ui/dialog";
import { Label } from "@calibra-facil/ui/label";
import { Textarea } from "@calibra-facil/ui/textarea";

const REASON_REQUIRED = msg`Informe o motivo da recusa para o laboratório.`;

export function QuoteRejectDialog({
  open,
  onOpenChange,
  quoteNumber,
  reason,
  onReasonChange,
  pending,
  error,
  onConfirm,
  closesLink = false,
  midJob = false,
  reasonRequired = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quoteNumber: string | null;
  reason: string;
  onReasonChange: (reason: string) => void;
  pending: boolean;
  error?: string | null;
  onConfirm: () => void;
  closesLink?: boolean;
  midJob?: boolean;
  reasonRequired?: boolean;
}) {
  const [shownNumber, setShownNumber] = useState(quoteNumber);
  const [missingReason, setMissingReason] = useState(false);
  const reasonMissing = reasonRequired && reason.trim() === "";
  const shownError =
    missingReason && reasonMissing ? i18n._(REASON_REQUIRED) : error;
  if (open && quoteNumber && quoteNumber !== shownNumber) {
    setShownNumber(quoteNumber);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && pending) return;
        onOpenChange(next);
      }}
    >
      <DialogPopup showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>
            {shownNumber ? (
              <>
                <Trans>
                  Recusar o orçamento{" "}
                  <span className="font-mono">{shownNumber}</span>?
                </Trans>
              </>
            ) : (
              t`Recusar este orçamento?`
            )}
          </DialogTitle>
          <DialogDescription>
            {[
              midJob
                ? t`O laboratório é avisado e não executa o que este orçamento acrescenta; o serviço em andamento continua.`
                : t`O laboratório é avisado e não executa o serviço orçado.`,
              closesLink ? t`Este link deixa de funcionar.` : null,
            ]
              .filter(Boolean)
              .join(" ")}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="quote-reject-reason">{t`Motivo da recusa`}</Label>
            <span className="text-xs text-muted-foreground">
              {reasonRequired ? t`obrigatório` : t`opcional`}
            </span>
          </div>
          <Textarea
            id="quote-reject-reason"
            value={reason}
            onChange={(event) => onReasonChange(event.target.value)}
            placeholder={t`Ex.: valor acima do esperado, prazo, vamos substituir o instrumento…`}
            readOnly={pending}
            required={reasonRequired}
            aria-invalid={missingReason && reasonMissing ? true : undefined}
            aria-describedby={shownError ? "quote-reject-error" : undefined}
          />
          {shownError ? (
            <p
              id="quote-reject-error"
              role="alert"
              className="text-sm text-destructive-foreground"
            >
              {shownError}
            </p>
          ) : null}
        </DialogPanel>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={pending}
            focusableWhenDisabled
          >{t`Voltar`}</Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (pending) return;
              if (reasonMissing) {
                setMissingReason(true);
                return;
              }
              setMissingReason(false);
              onConfirm();
            }}
            loading={pending}
            focusableWhenDisabled
          >{t`Confirmar recusa`}</Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
