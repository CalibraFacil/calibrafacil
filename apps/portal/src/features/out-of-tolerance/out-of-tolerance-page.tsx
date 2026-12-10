import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
import {
  InToleranceIcon,
  OutOfToleranceIcon,
} from "@calibra-facil/ui/metrology-icons";
import { toast } from "@calibra-facil/ui/toast-facade";

import { Button } from "@calibra-facil/ui/button";
import { DetailsItem, DetailsList } from "@calibra-facil/ui/details-list";
import { EmptyState } from "@calibra-facil/ui/empty";
import { Panel } from "@calibra-facil/ui/instrument-panel";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import { cn } from "@calibra-facil/ui/utils";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { RecordIconTile } from "@/components/record-icon-tile";
import { StatusPill } from "@/components/status-pill";
import { OOT_NOTIFICATION_CUSTOMER_STATUS } from "./status";
import {
  useAcknowledgeOotNotification,
  useOotNotifications,
  type OotNotification,
} from "./queries";
import { formatInstant, pluralize } from "@calibra-facil/shared/format";

const ACK_VIA_LABEL: Record<string, string> = {
  email_link: "link do e-mail",
  portal_link: "portal",
  manual: "registro manual",
};

export function OutOfTolerancePage() {
  const { data, isLoading, error, refetch, isFetching } = useOotNotifications();

  const notifications = data?.data ?? [];
  const total = data?.counts.total ?? 0;
  const pending = data?.counts.pending ?? 0;

  return (
    <PortalPage>
      <PageHeader
        title="Fora de tolerância"
        media={<RecordIconTile icon={OutOfToleranceIcon} />}
        description="Avisos do laboratório quando um instrumento seu chegou fora de tolerância. Confirme o recebimento e avalie o impacto nas medições feitas com ele."
        meta={
          data && total > 0
            ? [
                {
                  id: "total",
                  label: pluralize(total, "aviso", "avisos"),
                },
                pending > 0
                  ? {
                      id: "pending",
                      tone: "warning",
                      label:
                        pending === 1
                          ? "1 aguarda sua confirmação"
                          : `${pending} aguardam sua confirmação`,
                    }
                  : { id: "pending", tone: "ok", label: "todos confirmados" },
              ]
            : undefined
        }
      />

      {error && data ? (
        <RefetchErrorAlert
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : null}

      {error && !data ? (
        <QueryErrorAlert
          title="Não foi possível carregar os avisos"
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : isLoading ? (
        <div
          role="status"
          aria-label="Carregando avisos"
          className="flex flex-col gap-3"
        >
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-40 w-full rounded-2xl" />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="rounded-2xl border bg-card">
          <EmptyState
            icon={InToleranceIcon}
            titleAs="h2"
            title="Nenhum aviso de fora de tolerância"
            description="Quando um instrumento seu chegar ao laboratório fora de tolerância, o aviso aparece aqui para você confirmar e avaliar o impacto."
          />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {notifications.map((notification) => (
            <NotificationCard
              key={notification.id}
              notification={notification}
            />
          ))}
          <p className="px-1 text-xs text-muted-foreground text-pretty">
            Confirmar registra apenas que você recebeu o aviso. A avaliação de
            impacto (ISO 9001 §7.1.5.2) é feita na página do instrumento.
          </p>
        </div>
      )}
    </PortalPage>
  );
}

function NotificationCard({ notification }: { notification: OotNotification }) {
  const acknowledge = useAcknowledgeOotNotification();
  const isAcknowledged = notification.status === "ACKNOWLEDGED";
  const viaLabel = notification.acknowledgedVia
    ? ACK_VIA_LABEL[notification.acknowledgedVia]
    : null;

  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg",
              isAcknowledged
                ? "bg-muted text-muted-foreground"
                : STATUS_TONE.critical.surface,
            )}
          >
            <HugeiconsIcon
              icon={OutOfToleranceIcon}
              aria-hidden
              className="size-[18px]"
            />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">
              {notification.assetName ?? "Instrumento"}
              {notification.assetTag ? (
                <span className="font-mono font-normal text-muted-foreground">
                  {" "}
                  · {notification.assetTag}
                </span>
              ) : null}
            </h2>
            <p className="text-xs text-muted-foreground">
              Aviso <span className="font-mono">{notification.ncNumber}</span>
              {" · "}
              {notification.sentAt
                ? `enviado em ${formatInstant(notification.sentAt, "date-time-medium")}`
                : `registrado em ${formatInstant(notification.createdAt, "date-time-medium")}`}
            </p>
          </div>
        </div>
        <StatusPill
          tone={OOT_NOTIFICATION_CUSTOMER_STATUS.tone(notification.status)}
        >
          {OOT_NOTIFICATION_CUSTOMER_STATUS.label(notification.status)}
        </StatusPill>
      </div>

      <DetailsList className="mx-5 mb-4">
        <DetailsItem label="Certificado" mono>
          {notification.certificateNumber ?? null}
        </DetailsItem>
        {notification.unitName ? (
          <DetailsItem label="Unidade">{notification.unitName}</DetailsItem>
        ) : null}
        {notification.affectedScope ? (
          <DetailsItem label="Escopo afetado">
            {notification.affectedScope}
          </DetailsItem>
        ) : null}
      </DetailsList>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/40 px-5 py-3">
        <p className="text-xs text-muted-foreground">
          {isAcknowledged
            ? `Recebimento confirmado em ${formatInstant(notification.acknowledgedAt, "date-time-medium")}${viaLabel ? ` (via ${viaLabel})` : ""}.`
            : "Confirme que você recebeu este aviso."}
        </p>
        {!isAcknowledged ? (
          <Button
            size="sm"
            loading={acknowledge.isPending}
            onClick={() => {
              acknowledge.mutate(notification.id, {
                onSuccess: () => {
                  toast.success("Recebimento confirmado", {
                    description:
                      "Recomendamos avaliar o impacto nas medições feitas com o instrumento.",
                  });
                },
                // Fixed copy: the API's own message is not for the customer.
                onError: () => {
                  toast.error("Não foi possível confirmar o recebimento", {
                    description: "Tente novamente em instantes.",
                  });
                },
              });
            }}
          >
            <HugeiconsIcon icon={CheckmarkCircle01Icon} />
            Confirmar recebimento
          </Button>
        ) : null}
      </div>
    </Panel>
  );
}
