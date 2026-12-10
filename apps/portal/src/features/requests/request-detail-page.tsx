import { Link } from "@tanstack/react-router";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  Alert02Icon,
  Cancel01Icon,
} from "@hugeicons/core-free-icons";
import { CalibrationRequestIcon } from "@calibra-facil/ui/metrology-icons";
import { formatAddress } from "@calibra-facil/shared/address";
import { Alert, AlertDescription, AlertTitle } from "@calibra-facil/ui/alert";
import { Button } from "@calibra-facil/ui/button";
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from "@calibra-facil/ui/details-list";
import { EmptyState } from "@calibra-facil/ui/empty";
import { Panel } from "@calibra-facil/ui/instrument-panel";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { isPortalNotFound } from "@/lib/api-fetch";
import { RecordIconTile } from "@/components/record-icon-tile";
import { StatusPill } from "@/components/status-pill";
import { Timeline, type TimelineItem } from "@/components/timeline";
import {
  CALIBRATION_REQUEST_STATUS,
  VISIT_STATUS,
} from "@calibra-facil/schemas/machines";
import type { PortalRequestDetail } from "@calibra-facil/contracts/portal-client";
import { useRequestDetail } from "./queries";
import {
  formatCalendarDate,
  formatInstant,
  pluralize,
} from "@calibra-facil/shared/format";

const DELIVERY_LABEL = {
  carrier: "Transportadora",
  onsite: "No local (em loco)",
  dropoff: "Entrega no laboratório",
} as const;

/** The request's lifecycle as the customer follows it, oldest first. */
function requestTimeline(data: PortalRequestDetail): Array<TimelineItem> {
  const steps: Array<TimelineItem & { at: string }> = [
    {
      at: data.submittedAt,
      title: "Solicitação enviada",
      meta: formatInstant(data.submittedAt, "date-time-medium"),
      tone: "info",
    },
  ];
  if (data.reviewedAt) {
    steps.push({
      at: data.reviewedAt,
      title: "Em análise pelo laboratório",
      meta: formatInstant(data.reviewedAt, "date-time-medium"),
      tone: "info",
    });
  }
  if (data.approvedAt) {
    steps.push({
      at: data.approvedAt,
      title: "Aprovada",
      meta: formatInstant(data.approvedAt, "date-time-medium"),
      tone: "ok",
    });
  }
  if (data.rejectedAt) {
    steps.push({
      at: data.rejectedAt,
      title: "Recusada",
      meta: formatInstant(data.rejectedAt, "date-time-medium"),
      tone: "critical",
      icon: Cancel01Icon,
    });
  }
  if (data.convertedAt) {
    steps.push({
      at: data.convertedAt,
      title: "Calibrações abertas",
      description: "Os instrumentos entraram na fila do laboratório.",
      meta: formatInstant(data.convertedAt, "date-time-medium"),
      tone: "ok",
    });
  }
  const sorted = steps.sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  );
  const open = data.status === "PENDING" || data.status === "UNDER_REVIEW";
  const items: Array<TimelineItem> = sorted.map(
    ({ at: _at, ...step }, index) => ({
      ...step,
      state: open && index === sorted.length - 1 ? "current" : "done",
    }),
  );
  if (open) {
    items.push({
      title: "Resposta do laboratório",
      description: "Você recebe um e-mail quando a solicitação for aprovada.",
      state: "upcoming",
    });
  }
  return items;
}

export function RequestDetailPage({ id }: { id: string }) {
  const { data, isLoading, isFetching, error, refetch } = useRequestDetail(id);

  if (isLoading) {
    return (
      <PortalPage aria-busy="true">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Skeleton className="h-72 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      </PortalPage>
    );
  }

  // Full-page error only when there is nothing to show: a failed background
  // refetch keeps the loaded request and says so inline (see the notice below).
  if (error && !data && !isPortalNotFound(error)) {
    return (
      <PortalPage>
        <QueryErrorAlert
          title="Não foi possível carregar a solicitação"
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      </PortalPage>
    );
  }

  if (!data) {
    return (
      <PortalPage>
        <EmptyState
          icon={CalibrationRequestIcon}
          titleAs="h2"
          title="Solicitação não encontrada"
          description="Esta solicitação não existe ou não está disponível para o seu acesso."
          actions={
            <Button variant="outline" render={<Link to="/requests" />}>
              Ver solicitações
            </Button>
          }
        />
      </PortalPage>
    );
  }

  const isCarrier = data.deliveryMethod === "carrier";
  const isOnsite = data.deliveryMethod === "onsite";
  const hasRemittance =
    isCarrier &&
    Boolean(
      data.invoiceRemittanceNumber ||
      data.invoiceRemittanceKey ||
      data.carrierName ||
      data.invoiceRemittanceIssuedAt,
    );
  const deliveryLabel = isCarrier
    ? DELIVERY_LABEL.carrier
    : isOnsite
      ? DELIVERY_LABEL.onsite
      : DELIVERY_LABEL.dropoff;
  const onsiteAddressText = formatAddress(data.onsiteAddress);

  return (
    <PortalPage>
      <PageHeader
        back={{ label: "Solicitações", render: <Link to="/requests" /> }}
        media={<RecordIconTile icon={CalibrationRequestIcon} />}
        title={
          <>
            Solicitação <span className="font-mono">#{data.id}</span>
          </>
        }
        titleAdornment={
          <StatusPill tone={CALIBRATION_REQUEST_STATUS.tone(data.status)}>
            {CALIBRATION_REQUEST_STATUS.label(data.status)}
          </StatusPill>
        }
        meta={[
          {
            id: "items",
            label: pluralize(data.items.length, "instrumento", "instrumentos"),
          },
          {
            id: "submitted",
            label: `Enviada em ${formatInstant(data.submittedAt, "date")}`,
          },
          { id: "delivery", label: deliveryLabel },
        ]}
        actions={[
          {
            label: "Nova solicitação",
            icon: Add01Icon,
            render: <Link to="/requests/new" />,
          },
        ]}
      />
      {error ? (
        <RefetchErrorAlert
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : null}

      {data.status === "REJECTED" ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Solicitação recusada pelo laboratório</AlertTitle>
          <AlertDescription>
            <p>
              {data.rejectionReason?.trim() ||
                "O laboratório não informou o motivo."}
            </p>
            <p>
              Ajuste o que for preciso e envie uma nova solicitação com os
              mesmos instrumentos.
            </p>
            <div>
              <Button
                variant="outline"
                size="sm"
                render={
                  <Link
                    to="/requests/new"
                    search={{
                      assetIds: data.items.map((item) => item.assetId),
                    }}
                  />
                }
              >
                Enviar nova solicitação
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel aria-labelledby="items-title" className="overflow-hidden">
            <div className="flex items-baseline gap-2 px-5 pt-4 pb-3">
              <h2 id="items-title" className="text-sm font-semibold">
                Instrumentos
              </h2>
              <span className="text-xs text-muted-foreground tabular-nums">
                {data.items.length}
              </span>
            </div>
            <ul className="divide-y border-t">
              {data.items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {item.assetName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      <span className="font-mono">{item.assetTag}</span>
                      {" · Série "}
                      <span className="font-mono">
                        {item.assetSerialNumber}
                      </span>
                      {item.assetManufacturer
                        ? ` · ${item.assetManufacturer}`
                        : ""}
                    </p>
                  </div>
                  {item.convertedJobCode ? (
                    <p className="shrink-0 text-xs text-muted-foreground">
                      Calibração{" "}
                      <span className="font-mono text-foreground">
                        {item.convertedJobCode}
                      </span>
                      {item.convertedServiceName
                        ? ` · ${item.convertedServiceName}`
                        : ""}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </Panel>

          {data.observations?.trim() ? (
            <Panel className="p-5">
              <h2 className="text-sm font-semibold">Observações</h2>
              <p className="mt-2 text-sm whitespace-pre-wrap text-pretty text-muted-foreground">
                {data.observations}
              </p>
            </Panel>
          ) : null}

          <Panel className="p-5">
            <h2 className="mb-4 text-sm font-semibold">Andamento</h2>
            <Timeline items={requestTimeline(data)} />
          </Panel>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title="Detalhes">
            <DetailsList>
              <DetailsItem label="Empresa">{data.customerName}</DetailsItem>
              <DetailsItem label="Envio">{deliveryLabel}</DetailsItem>
              <DetailsItem label="Prazo desejado">
                {data.requestedDueDate ? (
                  <span className="tabular-nums">
                    {formatCalendarDate(data.requestedDueDate, "date")}
                  </span>
                ) : null}
              </DetailsItem>
              <DetailsItem label="Enviada em">
                <span className="tabular-nums">
                  {formatInstant(data.submittedAt, "date")}
                </span>
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          {hasRemittance ? (
            <DetailsSection title="Nota fiscal de remessa">
              <DetailsList>
                <DetailsItem label="Número" mono>
                  {data.invoiceRemittanceNumber || null}
                </DetailsItem>
                <DetailsItem label="Emissão">
                  {data.invoiceRemittanceIssuedAt ? (
                    <span className="tabular-nums">
                      {formatInstant(data.invoiceRemittanceIssuedAt, "date")}
                    </span>
                  ) : null}
                </DetailsItem>
                <DetailsItem label="Chave de acesso" mono>
                  {data.invoiceRemittanceKey ? (
                    <span className="break-all">
                      {data.invoiceRemittanceKey}
                    </span>
                  ) : null}
                </DetailsItem>
                <DetailsItem label="Transportadora">
                  {data.carrierName || null}
                </DetailsItem>
              </DetailsList>
            </DetailsSection>
          ) : null}

          {isOnsite ? (
            <DetailsSection title="Visita técnica">
              <DetailsList>
                <DetailsItem label="Data preferida">
                  {data.preferredVisitDate ? (
                    <span className="tabular-nums">
                      {formatCalendarDate(data.preferredVisitDate, "date")}
                    </span>
                  ) : null}
                </DetailsItem>
                {data.visit ? (
                  <DetailsItem label="Situação">
                    {VISIT_STATUS.label(data.visit.status)}
                  </DetailsItem>
                ) : null}
                {data.visit?.scheduledAt ? (
                  <DetailsItem label="Data confirmada">
                    <span className="tabular-nums">
                      {formatCalendarDate(data.visit.scheduledAt, "date")}
                    </span>
                  </DetailsItem>
                ) : null}
                {data.visit?.technicianName ? (
                  <DetailsItem label="Técnico">
                    {data.visit.technicianName}
                  </DetailsItem>
                ) : null}
                <DetailsItem label="Endereço">
                  {onsiteAddressText || "Endereço cadastrado da empresa"}
                </DetailsItem>
              </DetailsList>
            </DetailsSection>
          ) : null}
        </aside>
      </div>
    </PortalPage>
  );
}
