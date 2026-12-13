import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { Button } from "@calibra-facil/ui/button";
import { Input } from "@calibra-facil/ui/input";
import { PublicShell } from "@/features/branding/public-shell";
import { redeemAccessCode } from "./queries";

type EntryError = "invalid" | "throttled" | "unavailable" | null;

const ERROR_COPY: Record<Exclude<EntryError, null>, MessageDescriptor> = {
  invalid: msg`Código inválido ou expirado. Verifique o código no e-mail recebido.`,
  throttled: msg`Muitas tentativas. Aguarde alguns minutos e tente novamente.`,
  unavailable: msg`Não foi possível verificar o código agora. Tente novamente em instantes.`,
};

/**
 * Public `/access-code` page (spec quote-approval-public-access,
 * REQ-QPUB-040/041): the customer types the 8-char approval code printed in
 * the quote email and lands on the tokenized quote page. Error states are
 * persistent — they only clear when the customer edits the code or submits
 * again, never silently.
 */
export function CodeEntryPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState<EntryError>(null);

  const redeemMutation = useMutation({
    mutationFn: redeemAccessCode,
    onSuccess: (result) => {
      if (result.kind === "ok") {
        void navigate({
          to: "/service-order-access/$token",
          params: { token: result.token },
        });
        return;
      }
      setError(result.kind);
    },
    onError: () => {
      setError("unavailable");
    },
  });

  const normalized = code.toUpperCase();
  const canSubmit =
    normalized.replace(/[\s-]/g, "").length >= 8 && !redeemMutation.isPending;

  function submit() {
    if (!canSubmit) return;
    setError(null);
    redeemMutation.mutate(normalized);
  }

  return (
    <PublicShell
      footer={t`O código tem 8 letras e números; espaços e hífens são ignorados. Ele deixa de funcionar quando o orçamento é respondido ou expira.`}
    >
      <section className="flex w-full flex-col gap-5 rounded-2xl border bg-card p-6 shadow-xs/5 sm:p-8">
        <div className="flex flex-col gap-1.5 text-center">
          <h1 className="text-lg font-semibold tracking-tight">{t`Acessar orçamento com código`}</h1>
          <p className="text-sm text-muted-foreground text-pretty">{t`Digite o código de aprovação enviado com o orçamento por e-mail.`}</p>
        </div>

        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <Input
            value={normalized}
            onChange={(event) => {
              setCode(event.target.value);
              setError(null);
            }}
            placeholder="K7WM3P9A"
            aria-label={t`Código de aprovação`}
            aria-invalid={error === "invalid" || undefined}
            aria-describedby={error ? "access-code-error" : undefined}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={12}
            className="h-12 text-center font-mono text-lg uppercase tracking-[0.3em]"
          />

          {error ? (
            <p
              id="access-code-error"
              role="alert"
              className="text-sm text-destructive-foreground"
            >
              {i18n._(ERROR_COPY[error])}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={!canSubmit && !redeemMutation.isPending}
            loading={redeemMutation.isPending}
            className="w-full"
          >{t`Acessar orçamento`}</Button>
        </form>
      </section>
    </PublicShell>
  );
}
