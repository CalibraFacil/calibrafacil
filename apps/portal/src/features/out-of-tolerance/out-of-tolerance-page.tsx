import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { CircleCheckIcon } from "lucide-react";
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
import {
  OOT_NOTIFICATION_CUSTOMER_STATUS,
  ootCustomerStatusLabel,
  ootNoticeAnchor,
} from "./status";
import {
  useAcknowledgeOotNotification,
  useOotNotifications,
  type OotNotification,
} from "./queries";
import { formatInstant } from "@calibra-facil/shared/format";

const ACK_VIA_LABEL: Record<string, MessageDescriptor> = {
  email_link: msg`link do e-mail`,
  portal_link: msg`portal`,
  manual: msg`registro manual`,
};

export function OutOfTolerancePage() {
  const { data, isLoading, error, refetch, isFetching } = useOotNotifications();

  const notifications = data?.data ?? [];
  const total = data?.counts.total ?? 0;
  const pending = data?.counts.pending ?? 0;

  return (
    <PortalPage>
      <PageHeader
        title={t`Fora de tolerância`}
        media={<RecordIconTile icon={OutOfToleranceIcon} />}
        description={t`Avisos do laboratório quando um instrumento seu chegou fora de tolerância. Confirme o recebimento e avalie o impacto nas medições feitas com ele.`}
        meta={
          data && total > 0
            ? [
                {
                  id: "total",
                  label: plural(total, {
                    0: "0 avisos",
                    one: "# aviso",
                    other: "# avisos",
                  }),
                },
                pending > 0
                  ? {
                      id: "pending",
                      tone: "warning",
                      label: plural(pending, {
                        0: "0 aguardam sua confirmação",
                        one: "# aguarda sua confirmação",
                        other: "# aguardam sua confirmação",
                      }),
                    }
                  : { id: "pending", tone: "ok", label: t`todos confirmados` },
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
          title={t`Não foi possível carregar os avisos`}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : isLoading ? (
        <div
          role="status"
          aria-label={t`Carregando avisos`}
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
            title={t`Nenhum aviso de fora de tolerância`}
            description={t`Quando um instrumento seu chegar ao laboratório fora de tolerância, o aviso aparece aqui para você confirmar e avaliar o impacto.`}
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
          <p className="px-1 text-xs text-muted-foreground text-pretty">{t`Confirmar registra apenas que você recebeu o aviso. A avaliação de impacto (ISO 9001 §7.1.5.2) é feita na página do instrumento.`}</p>
        </div>
      )}
    </PortalPage>
  );
}

function NotificationCard({ notification }: { notification: OotNotification }) {
  const acknowledge = useAcknowledgeOotNotification();
  const isAcknowledged = notification.status === "ACKNOWLEDGED";
  const viaDescriptor = notification.acknowledgedVia
    ? ACK_VIA_LABEL[notification.acknowledgedVia]
    : undefined;
  const viaLabel = viaDescriptor ? i18n._(viaDescriptor) : null;
  const ncNumber = notification.ncNumber;

  return (
    <Panel
      id={ootNoticeAnchor(notification)}
      className="scroll-mt-20 overflow-hidden"
    >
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
            <OutOfToleranceIcon aria-hidden className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">
              {notification.assetName ?? t`Instrumento`}
              {notification.assetTag ? (
                <span className="font-mono font-normal text-muted-foreground">
                  {" "}
                  · {notification.assetTag}
                </span>
              ) : null}
            </h2>
            <p className="text-xs text-muted-foreground">
              <Trans>
                Aviso <span className="font-mono">{ncNumber}</span>
              </Trans>
              {" · "}
              {notification.sentAt
                ? t`enviado em ${{ date: formatInstant(notification.sentAt, "date-time-medium") }}`
                : t`registrado em ${{ date: formatInstant(notification.createdAt, "date-time-medium") }}`}
            </p>
          </div>
        </div>
        <StatusPill
          tone={OOT_NOTIFICATION_CUSTOMER_STATUS.tone(notification.status)}
        >
          {ootCustomerStatusLabel(notification.status)}
        </StatusPill>
      </div>

      <DetailsList className="mx-5 mb-4">
        <DetailsItem label={t`Certificado`} mono>
          {notification.certificateNumber ?? null}
        </DetailsItem>
        {notification.unitName ? (
          <DetailsItem
            label={t({ message: "Unidade", context: "organization unit" })}
          >
            {notification.unitName}
          </DetailsItem>
        ) : null}
        {notification.affectedScope ? (
          <DetailsItem label={t`Escopo afetado`}>
            {notification.affectedScope}
          </DetailsItem>
        ) : null}
      </DetailsList>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/40 px-5 py-3">
        <p className="text-xs text-muted-foreground">
          {isAcknowledged
            ? viaLabel
              ? t`Recebimento confirmado em ${{ date: formatInstant(notification.acknowledgedAt, "date-time-medium") }} (via ${viaLabel}).`
              : t`Recebimento confirmado em ${{ date: formatInstant(notification.acknowledgedAt, "date-time-medium") }}.`
            : t`Confirme que você recebeu este aviso.`}
        </p>
        {!isAcknowledged ? (
          <Button
            size="sm"
            loading={acknowledge.isPending}
            onClick={() => {
              acknowledge.mutate(notification.id, {
                onSuccess: () => {
                  toast.success(t`Recebimento confirmado`, {
                    description: t`Recomendamos avaliar o impacto nas medições feitas com o instrumento.`,
                  });
                },
                // Fixed copy: the API's own message is not for the customer.
                onError: () => {
                  toast.error(t`Não foi possível confirmar o recebimento`, {
                    description: t`Tente novamente em instantes.`,
                  });
                },
              });
            }}
          >
            <CircleCheckIcon />
            {t`Confirmar recebimento`}
          </Button>
        ) : null}
      </div>
    </Panel>
  );
}
