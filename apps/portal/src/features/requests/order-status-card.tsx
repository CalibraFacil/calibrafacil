import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ReactNode } from "react";
import { Card, CardPanel } from "@calibra-facil/ui/card";
import { StageTracker, type Stage } from "@calibra-facil/ui/stage-tracker";
import { StatusBadge } from "@calibra-facil/ui/status-badge";
import { useIsMobile } from "@calibra-facil/ui/use-mobile";

import type { OrderStatusSummary } from "./order-stages";

const OWNER_LABEL: Record<
  OrderStatusSummary["owner"],
  MessageDescriptor | null
> = {
  you: msg`Com você`,
  lab: msg`Com o laboratório`,
  none: null,
};

/**
 * The pedido's state in the customer's words (Inspora C1): the title is the
 * state as they would say it, one sentence explains it, then the stage
 * track. There is no estimate line because the portal API gives no estimate
 * for either a request or a service order; when the pedido is ready, the
 * caller passes the action (download, pickup) in its place.
 *
 * Who acts next is the one coloured mark. Everything else is plain text, so
 * the card is the page's single focus and the facts below it are not
 * repeated here.
 */
export function OrderStatusCard({
  summary,
  stages,
  trackLabel,
  action,
  children,
}: {
  summary: OrderStatusSummary;
  stages: ReadonlyArray<Stage>;
  /** Accessible name of the track ("Etapas do pedido"). */
  trackLabel: string;
  /** The next step the customer takes (approve, download, pick up). */
  action?: ReactNode;
  /** A short line under the explanation (a refusal reason). */
  children?: ReactNode;
}) {
  const isMobile = useIsMobile();
  const ownerLabel = OWNER_LABEL[summary.owner];
  const owner = ownerLabel ? i18n._(ownerLabel) : null;
  // The title already says the current sub-state: its caption under the
  // track would repeat it.
  const track = stages.map((stage) =>
    stage.detail === summary.title ? { ...stage, detail: undefined } : stage,
  );

  return (
    <Card aria-labelledby="order-status-title" render={<section />}>
      <CardPanel className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h2
              id="order-status-title"
              className="text-lg font-semibold text-balance"
            >
              {summary.title}
            </h2>
            {owner ? (
              <StatusBadge
                tone={summary.owner === "you" ? summary.tone : "neutral"}
              >
                {owner}
              </StatusBadge>
            ) : null}
          </div>
          <p className="max-w-prose text-sm text-muted-foreground text-pretty">
            {summary.explanation}
          </p>
          {children}
        </div>
        {action ? (
          <div className="flex flex-wrap items-center gap-2">{action}</div>
        ) : null}
        <StageTracker
          label={trackLabel}
          stages={track}
          variant={isMobile ? "list" : "horizontal"}
        />
      </CardPanel>
    </Card>
  );
}
