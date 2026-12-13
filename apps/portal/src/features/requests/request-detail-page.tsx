import { i18n } from "@lingui/core";
import { msg, plural, t } from "@lingui/core/macro";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import {
  CalibrationCertificateIcon,
  CalibrationRequestIcon,
} from "@calibra-facil/ui/metrology-icons";
import { formatAddress } from "@calibra-facil/shared/address";
import { Button } from "@calibra-facil/ui/button";
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from "@calibra-facil/ui/details-list";
import { EmptyState } from "@calibra-facil/ui/empty";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@calibra-facil/ui/table";
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from "@calibra-facil/ui/table-cells";
import { TableFrame } from "@calibra-facil/ui/table-frame";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { isPortalNotFound } from "@/lib/api-fetch";
import { StatusPill } from "@/components/status-pill";
import { Timeline, type TimelineItem } from "@/components/timeline";
import { VISIT_STATUS } from "@calibra-facil/schemas/machines";
import type { PortalRequestDetail } from "@calibra-facil/contracts/portal-client";
import { useRequestDetail } from "./queries";
import {
  convertedProgress,
  requestStages,
  requestSummary,
} from "./order-stages";
import { OrderStatusCard } from "./order-status-card";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";

const DELIVERY_LABEL = {
  carrier: msg`Transportadora`,
  onsite: msg`No local (em loco)`,
  dropoff: msg`Entrega no laboratório`,
} as const;

/** What happened to the request, newest first (the status card says what comes next). */
function requestActivity(data: PortalRequestDetail): Array<TimelineItem> {
  // Recorded in this order; equal times keep it (newest = recorded last).
  const events: Array<{ at: string; title: string }> = [
    { at: data.submittedAt, title: t`Solicitação enviada` },
  ];
  if (data.reviewedAt)
    events.push({ at: data.reviewedAt, title: t`Análise iniciada` });
  if (data.approvedAt) events.push({ at: data.approvedAt, title: t`Aprovada` });
  if (data.rejectedAt) events.push({ at: data.rejectedAt, title: t`Recusada` });
  if (data.convertedAt)
    events.push({ at: data.convertedAt, title: t`Calibrações abertas` });
  return events
    .map((event, index) => ({ ...event, index }))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.index - a.index)
    .map((event) => ({
      title: event.title,
      meta: formatInstant(event.at, "date-time-medium"),
      tone: "neutral",
      state: "done",
    }));
}

/** A converted item's calibration in the customer's words. */
function itemProgress(status: string | null): {
  label: string;
  tone: "ok" | "info" | "neutral";
} {
  if (status === "APPROVED" || status === "SUPERSEDED")
    return { label: t`Certificado emitido`, tone: "ok" };
  if (status === "CANCELED") return { label: t`Cancelada`, tone: "neutral" };
  return { label: t`Em calibração`, tone: "info" };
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
          title={t`Não foi possível carregar a solicitação`}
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
          title={t`Solicitação não encontrada`}
          description={t`Esta solicitação não existe ou não está disponível para o seu acesso.`}
          actions={
            <Button
              variant="outline"
              render={<Link to="/requests" />}
            >{t`Ver pedidos`}</Button>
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
  const deliveryLabel = i18n._(
    isCarrier
      ? DELIVERY_LABEL.carrier
      : isOnsite
        ? DELIVERY_LABEL.onsite
        : DELIVERY_LABEL.dropoff,
  );
  const onsiteAddressText = formatAddress(data.onsiteAddress);
  // "Calibração" is a column only once an item became one (never a column of dashes).
  const hasConvertedItems = data.items.some((item) => item.convertedJobCode);
  const jobs = data.items
    .filter((item) => item.convertedJobCode)
    .map((item) => ({ status: item.convertedJobStatus }));
  const summary = requestSummary(data.status, jobs);
  const stages = requestStages(data.status, jobs);
  const issuedItems = data.items.filter(
    (item) =>
      item.convertedJobCode &&
      (item.convertedJobStatus === "APPROVED" ||
        item.convertedJobStatus === "SUPERSEDED"),
  );
  const progress = convertedProgress(jobs);

  // The next step, in place of an estimate the API does not give.
  const action =
    data.status === "REJECTED" ? (
      <Button
        render={
          <Link
            to="/requests/new"
            search={{ assetIds: data.items.map((item) => item.assetId) }}
          />
        }
      >
        <PlusIcon />
        {t`Enviar nova solicitação`}
      </Button>
    ) : issuedItems.length === 1 && issuedItems[0]?.convertedJobCode ? (
      <Button
        variant={progress.issued === progress.total ? "default" : "outline"}
        render={
          <Link
            to="/certificates/$id"
            params={{ id: issuedItems[0].convertedJobCode }}
          />
        }
      >
        <CalibrationCertificateIcon />
        {t`Ver certificado`}
      </Button>
    ) : issuedItems.length > 1 ? (
      <Button
        variant={progress.issued === progress.total ? "default" : "outline"}
        render={<Link to="/certificates" />}
      >
        <CalibrationCertificateIcon />
        {t`Ver certificados`}
      </Button>
    ) : null;

  const activity = requestActivity(data);

  return (
    <PortalPage>
      <PageHeader
        back={{ label: t`Pedidos`, render: <Link to="/requests" /> }}
        title={
          <>
            {t`Solicitação`} <span className="font-mono">#{data.id}</span>
          </>
        }
        meta={[
          {
            id: "items",
            label: plural(
              { count: data.items.length },
              {
                0: "0 instrumentos",
                one: "# instrumento",
                other: "# instrumentos",
              },
            ),
          },
          {
            id: "submitted",
            label: t`Enviada em ${{ date: formatInstant(data.submittedAt, "date") }}`,
          },
        ]}
        actions={[
          {
            label: t`Nova solicitação`,
            icon: PlusIcon,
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

      <OrderStatusCard
        summary={summary}
        stages={stages}
        trackLabel={t`Etapas da solicitação`}
        action={action}
      >
        {data.status === "REJECTED" ? (
          <p className="max-w-prose text-sm text-pretty">
            <span className="text-muted-foreground">{t`Motivo:`} </span>
            {data.rejectionReason?.trim() ||
              t`o laboratório não informou o motivo.`}
          </p>
        ) : null}
      </OrderStatusCard>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-8">
          <section
            aria-labelledby="items-title"
            className="flex flex-col gap-3"
          >
            <div className="flex items-baseline gap-2">
              <h2
                id="items-title"
                className="text-sm font-semibold"
              >{t`Instrumentos`}</h2>
              <span className="text-xs text-muted-foreground tabular-nums">
                {data.items.length}
              </span>
            </div>
            <TableFrame label={t`Instrumentos da solicitação`} density="rich">
              <TableHeader>
                <TableRow>
                  <TableHead>{t`Instrumento`}</TableHead>
                  <TableHead>{t`Tag / série`}</TableHead>
                  {hasConvertedItems ? (
                    <TableHead>{t`Calibração`}</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((item) => {
                  const itemState = item.convertedJobCode
                    ? itemProgress(item.convertedJobStatus)
                    : null;
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="w-full max-w-0 min-w-32">
                        <TwoLineCell
                          primary={
                            <TruncatedText
                              size="lg"
                              text={item.assetName}
                              className="font-medium"
                            >
                              {item.assetName}
                            </TruncatedText>
                          }
                          secondary={
                            item.assetManufacturer ? (
                              <TruncatedText
                                size="lg"
                                text={item.assetManufacturer}
                              >
                                {item.assetManufacturer}
                              </TruncatedText>
                            ) : undefined
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <TwoLineCell
                          primary={
                            <span className="font-mono">{item.assetTag}</span>
                          }
                          secondary={
                            <span className="font-mono">
                              {item.assetSerialNumber}
                            </span>
                          }
                        />
                      </TableCell>
                      {hasConvertedItems ? (
                        <TableCell>
                          {item.convertedJobCode && itemState ? (
                            <TwoLineCell
                              primary={
                                itemState.tone === "ok" ? (
                                  <Link
                                    to="/certificates/$id"
                                    params={{ id: item.convertedJobCode }}
                                    className="font-mono hover:underline"
                                  >
                                    {item.convertedJobCode}
                                  </Link>
                                ) : (
                                  <span className="font-mono">
                                    {item.convertedJobCode}
                                  </span>
                                )
                              }
                              secondary={
                                <StatusPill tone={itemState.tone}>
                                  {itemState.label}
                                </StatusPill>
                              }
                            />
                          ) : (
                            <EmptyValue />
                          )}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </TableFrame>
          </section>

          {data.observations?.trim() ? (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold">{t`Observações`}</h2>
              <p className="text-sm whitespace-pre-wrap text-pretty text-muted-foreground">
                {data.observations}
              </p>
            </section>
          ) : null}

          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold">{t`Atividade`}</h2>
            <Timeline items={activity} />
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title={t`Detalhes`}>
            <DetailsList>
              <DetailsItem label={t`Empresa`}>{data.customerName}</DetailsItem>
              <DetailsItem label={t`Envio`}>{deliveryLabel}</DetailsItem>
              <DetailsItem label={t`Prazo desejado`}>
                {data.requestedDueDate ? (
                  <span className="tabular-nums">
                    {formatCalendarDate(data.requestedDueDate, "date")}
                  </span>
                ) : null}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          {hasRemittance ? (
            <DetailsSection title={t`Nota fiscal de remessa`}>
              <DetailsList>
                <DetailsItem label={t`Número`} mono>
                  {data.invoiceRemittanceNumber || null}
                </DetailsItem>
                <DetailsItem label={t`Emissão`}>
                  {data.invoiceRemittanceIssuedAt ? (
                    <span className="tabular-nums">
                      {formatInstant(data.invoiceRemittanceIssuedAt, "date")}
                    </span>
                  ) : null}
                </DetailsItem>
                <DetailsItem label={t`Chave de acesso`} mono>
                  {data.invoiceRemittanceKey ? (
                    <span className="break-all">
                      {data.invoiceRemittanceKey}
                    </span>
                  ) : null}
                </DetailsItem>
                <DetailsItem label={t`Transportadora`}>
                  {data.carrierName || null}
                </DetailsItem>
              </DetailsList>
            </DetailsSection>
          ) : null}

          {isOnsite ? (
            <DetailsSection title={t`Visita técnica`}>
              <DetailsList>
                <DetailsItem label={t`Data preferida`}>
                  {data.preferredVisitDate ? (
                    <span className="tabular-nums">
                      {formatCalendarDate(data.preferredVisitDate, "date")}
                    </span>
                  ) : null}
                </DetailsItem>
                {data.visit ? (
                  <DetailsItem label={t`Situação`}>
                    {VISIT_STATUS.label(data.visit.status)}
                  </DetailsItem>
                ) : null}
                {data.visit?.scheduledAt ? (
                  <DetailsItem label={t`Data confirmada`}>
                    <span className="tabular-nums">
                      {formatCalendarDate(data.visit.scheduledAt, "date")}
                    </span>
                  </DetailsItem>
                ) : null}
                {data.visit?.technicianName ? (
                  <DetailsItem label={t`Técnico`}>
                    {data.visit.technicianName}
                  </DetailsItem>
                ) : null}
                <DetailsItem label={t`Endereço`}>
                  {onsiteAddressText || t`Endereço cadastrado da empresa`}
                </DetailsItem>
              </DetailsList>
            </DetailsSection>
          ) : null}
        </aside>
      </div>
    </PortalPage>
  );
}
