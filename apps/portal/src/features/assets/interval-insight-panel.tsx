import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { DetailsItem, DetailsList } from "@calibra-facil/ui/details-list";
import { useState } from "react";
import { toast } from "@calibra-facil/ui/toast-facade";
import { CircleCheckIcon, FileIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@calibra-facil/ui/dialog";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { StatusPill } from "@/components/status-pill";
import {
  ACTION_BUTTON_CLASS,
  Panel,
  PanelHeader,
  type SignalTone,
} from "@calibra-facil/ui/instrument-panel";
import { portalAssetEndpoints } from "@calibra-facil/contracts/portal-client";
import { portalEndpointUrl } from "@/lib/portal-api";
import { useIntervalInsight, useSetAssetInterval } from "./queries";
import type { IntervalInsight } from "./types";

const CLASSIFICATION_META: Record<
  IntervalInsight["classification"],
  { label: MessageDescriptor; tone: SignalTone }
> = {
  STABLE: { label: msg`Estável`, tone: "ok" },
  DRIFTING: { label: msg`Derivando`, tone: "warning" },
  INSUFFICIENT_DATA: { label: msg`Dados insuficientes`, tone: "neutral" },
};

function monthsLabel(months: number): string {
  return plural(months, { 0: "0 meses", one: "# mês", other: "# meses" });
}

/** "Estender para 24 meses": the action and the proposed interval, one sentence. */
function suggestionLabel(
  action: NonNullable<IntervalInsight["recommendation"]>["action"],
  months: number,
): string {
  switch (action) {
    case "extend":
      return plural(months, {
        0: "Estender para 0 meses",
        one: "Estender para # mês",
        other: "Estender para # meses",
      });
    case "keep":
      return plural(months, {
        0: "Manter para 0 meses",
        one: "Manter para # mês",
        other: "Manter para # meses",
      });
    case "shorten":
      return plural(months, {
        0: "Encurtar para 0 meses",
        one: "Encurtar para # mês",
        other: "Encurtar para # meses",
      });
  }
}

/**
 * Read-only reliability-based interval analysis (ILAC-G24 / NCSL RP-1). It only
 * SUGGESTS — the customer applies via the editor panel (§7.8.4.3). Regime-agnostic: a
 * legal-metrology asset is analyzed like any other; its regulation-fixed verification
 * periodicity is a separate, read-only track (see the legal-verification panel).
 */
export function IntervalInsightPanel({
  assetId,
  currentIntervalMonths,
}: {
  assetId: number;
  currentIntervalMonths: number | null;
}) {
  const query = useIntervalInsight(assetId);
  const insight = query.data;
  const [confirmOpen, setConfirmOpen] = useState(false);

  // REQ-ENGINE-APPLY: apply the suggestion (writes engine_applied + an auditable
  // rationale citing the method). The customer confirming in the dialog IS their
  // agreement — the dialog exists so the current → proposed change is explicit.
  const applyMutation = useSetAssetInterval(assetId, {
    onSuccess: () => {
      setConfirmOpen(false);
      toast.success(t`Periodicidade atualizada a partir da sugestão.`);
    },
    onError: () => toast.error(t`Não foi possível aplicar a sugestão.`),
  });
  const applySuggestion = () => {
    const recommendation = insight?.recommendation;
    if (!recommendation) return;
    applyMutation.mutate({
      intervalMonths: recommendation.proposedIntervalMonths,
      // The rationale is the audit record of the change: the norms stay there.
      // Stored as the change's audit record: written in the laboratory's language.
      // oxlint-disable-next-line calibra/no-unlocalized-strings
      rationale: t`Sugestão do motor de confiabilidade (ILAC-G24 / NCSL RP-1) aplicada — ${{ classification: insight?.classification }}, método ${{ method: recommendation.method }}.`,
      source: "engine",
    });
  };

  return (
    <Panel className="p-5">
      <PanelHeader
        title={t`Análise de periodicidade`}
        description={
          <>
            <Trans>
              Uma sugestão de intervalo a partir de como o instrumento chegou
              nas últimas calibrações. Só indicativa: você decide.{" "}
              <span className="whitespace-nowrap">
                Método ILAC-G24 / NCSL RP-1.
              </span>
            </Trans>
          </>
        }
      />
      <div className="mt-4 space-y-4">
        {query.isPending ? (
          <>
            <Skeleton className="h-6 w-28 rounded-full" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </>
        ) : query.isError || !insight ? (
          <div className="space-y-3">
            <p className="text-muted-foreground text-sm text-pretty">{t`Não foi possível carregar a análise de periodicidade.`}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => query.refetch()}
              className={ACTION_BUTTON_CLASS}
            >{t`Tentar novamente`}</Button>
          </div>
        ) : (
          <InsightBody
            insight={insight}
            assetId={assetId}
            currentIntervalMonths={currentIntervalMonths}
            confirmOpen={confirmOpen}
            onConfirmOpenChange={setConfirmOpen}
            applyPending={applyMutation.isPending}
            onApply={applySuggestion}
          />
        )}
      </div>
    </Panel>
  );
}

function InsightBody({
  insight,
  assetId,
  currentIntervalMonths,
  confirmOpen,
  onConfirmOpenChange,
  applyPending,
  onApply,
}: {
  insight: IntervalInsight;
  assetId: number;
  currentIntervalMonths: number | null;
  confirmOpen: boolean;
  onConfirmOpenChange: (open: boolean) => void;
  applyPending: boolean;
  onApply: () => void;
}) {
  const meta = CLASSIFICATION_META[insight.classification];
  const recommendation = insight.recommendation;
  const suggestion = recommendation
    ? suggestionLabel(
        recommendation.action,
        recommendation.proposedIntervalMonths,
      )
    : null;
  const method = recommendation?.method;
  const reliabilityTarget =
    recommendation && recommendation.reliabilityBound !== null
      ? (recommendation.reliabilityBound * 100).toFixed(0)
      : null;

  return (
    <>
      <StatusPill tone={meta.tone}>{i18n._(meta.label)}</StatusPill>

      {insight.reliability !== null ? (
        <DetailsList>
          <DetailsItem label={t`Confiabilidade`} mono>
            {(insight.reliability * 100).toFixed(0)}%
          </DetailsItem>
          <DetailsItem label={t`Cobertura`} mono>
            {(insight.coverage * 100).toFixed(0)}%
          </DetailsItem>
        </DetailsList>
      ) : null}

      {recommendation ? (
        <div className="bg-muted/45 rounded-xl p-4 text-sm shadow-[inset_0_0_0_1px_rgba(15,23,42,0.07)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09)]">
          <Trans>
            Sugestão: <strong>{suggestion}</strong>.
          </Trans>
          {recommendation.action === "keep" ? (
            <> {t`A periodicidade atual já está adequada.`}</>
          ) : (
            <div className="mt-3">
              <Dialog open={confirmOpen} onOpenChange={onConfirmOpenChange}>
                <Button
                  size="sm"
                  onClick={() => onConfirmOpenChange(true)}
                  className={ACTION_BUTTON_CLASS}
                >
                  <CircleCheckIcon />
                  {t`Aplicar sugestão`}
                </Button>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t`Aplicar a sugestão do motor?`}</DialogTitle>
                    <DialogDescription>{t`O intervalo entre calibrações deste instrumento muda para o proposto, e a mudança fica no histórico com o motivo: a sugestão calculada pelo histórico de calibrações.`}</DialogDescription>
                  </DialogHeader>
                  <DetailsList>
                    <DetailsItem label={t`Atual`} mono>
                      {currentIntervalMonths != null
                        ? monthsLabel(currentIntervalMonths)
                        : "—"}
                    </DetailsItem>
                    <DetailsItem label={t`Proposta`} mono>
                      {monthsLabel(recommendation.proposedIntervalMonths)}
                    </DetailsItem>
                  </DetailsList>
                  <DialogFooter>
                    <DialogClose
                      render={
                        <Button
                          variant="outline"
                          className={ACTION_BUTTON_CLASS}
                        />
                      }
                    >{t`Cancelar`}</DialogClose>
                    <Button
                      onClick={onApply}
                      disabled={applyPending}
                      className={ACTION_BUTTON_CLASS}
                    >
                      {applyPending ? t`Aplicando…` : t`Confirmar alteração`}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          )}
          <p className="text-muted-foreground mt-3 text-xs">
            {reliabilityTarget !== null ? (
              <Trans>
                Método <span className="font-mono tabular-nums">{method}</span>{" "}
                · meta de confiabilidade {reliabilityTarget}%
              </Trans>
            ) : (
              <Trans>
                Método <span className="font-mono tabular-nums">{method}</span>
              </Trans>
            )}
          </p>
        </div>
      ) : insight.classification === "INSUFFICIENT_DATA" ? (
        <p className="text-muted-foreground text-sm text-pretty">{t`Histórico insuficiente para uma sugestão (mín. 3 calibrações com dados de conformidade).`}</p>
      ) : null}

      <div>
        <Button
          variant="ghost"
          size="sm"
          render={
            <a
              href={portalEndpointUrl(
                portalAssetEndpoints.intervalInsightReport,
                {
                  params: { id: assetId },
                },
              )}
              target="_blank"
              rel="noopener noreferrer"
            />
          }
          className={ACTION_BUTTON_CLASS}
        >
          <FileIcon />
          {t`Baixar relatório`}
        </Button>
      </div>
    </>
  );
}
