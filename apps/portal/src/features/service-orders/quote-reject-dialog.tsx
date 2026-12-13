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

/**
 * The confirmation of a quote refusal, shared by the signed-in service-order
 * page and the public quote link. It names what is lost, cannot be dismissed
 * while the request runs, and keeps the typed reason when the request fails:
 * the caller closes it on success only.
 *
 * What is lost depends on where the order stands. An order waiting on this
 * decision does not go ahead with the quoted service; a re-quote sent while
 * the instrument is already on the bench (`midJob`, the order is not in a
 * deciding status) only drops what that quote adds, and the work in progress
 * continues: the copy must not say the service will not be done.
 *
 * Focus never falls to the page: while the request runs the reason field is
 * read-only (not disabled) and the confirm button stays focusable, so a
 * failure leaves focus where the user was, next to the error.
 *
 * The text latches the quote number it opened with, so it does not flicker
 * to a generic noun while the dialog animates out.
 */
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
  /** The failure of the last attempt, shown inside the dialog. */
  error?: string | null;
  onConfirm: () => void;
  /** The public link stops working once the quote is answered. */
  closesLink?: boolean;
  /** A re-quote answered while the order is already in progress. */
  midJob?: boolean;
  /**
   * Both approval paths (the signed-in quote page and the public e-mail link)
   * ask why: a refusal without a reason is not sent (§7.2).
   */
  reasonRequired?: boolean;
}) {
  const [shownNumber, setShownNumber] = useState(quoteNumber);
  // "Informe o motivo" shows after a confirm with an empty field, and clears
  // as soon as something is typed.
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
        // A regulated answer in flight: the dialog stays until it settles.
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
