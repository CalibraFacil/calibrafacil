import { Link } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  Alert02Icon,
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  Download04Icon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import {
  CalibrationCertificateIcon,
  CalibrationRequestIcon,
  ServiceOrderIcon,
} from "@calibra-facil/ui/metrology-icons";

import { cn } from "@calibra-facil/ui/utils";
import type { CalibrationFilter } from "@/lib/calibration-status";
import {
  CALIBRATION_REQUEST_STATUS,
  OPEN_CALIBRATION_REQUEST_STATUSES,
} from "@calibra-facil/schemas/machines";
import {
  isOneOf,
  type SignalTone,
} from "@calibra-facil/shared/status-vocabulary";
import { getServiceOrderStatus } from "@/lib/status-labels";
import { StatusPill } from "@/components/status-pill";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { Button } from "@calibra-facil/ui/button";
import { EmptyState } from "@calibra-facil/ui/empty";
import { Panel } from "@calibra-facil/ui/instrument-panel";
import { PageHeader, type PageMetaItem } from "@calibra-facil/ui/page-header";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { SignalTile, StatStrip } from "@calibra-facil/ui/stat-strip";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import { useOotEvents } from "@/features/reliability/queries";
import { actionItems } from "./attention";
import type { OotEvent } from "@/features/reliability/types";
import {
  useOverview,
  useUnitSummary,
  type OverviewCertificate,
  type PortalOverview,
  type UnitSummaryItem,
} from "./queries";
import {
  formatInstant,
  formatNumber,
  pluralize,
} from "@calibra-facil/shared/format";

/**
 * The customer's home. It answers, in this order: what needs me now (an
 * out-of-tolerance impact assessment, an overdue instrument, a quote waiting
 * for my answer, a refused request), how my instruments stand, then the
 * latest certificates and the work in progress at the laboratory.
 */
export function DashboardPage() {
  const { data, isLoading, isError, isFetching, refetch } = useOverview();
  // Out-of-tolerance events awaiting the customer's §7.1.5.2 impact assessment.
  const ootQuery = useOotEvents("OPEN");
  const ootOpen = ootQuery.data ?? [];
  // `[]` while the query loads or after it fails is not "none open": the
  // attention panel must tell the three apart before it can say all is clear.
  const oot: OotFeed = ootQuery.data
    ? { state: "ready", retrying: ootQuery.isFetching }
    : ootQuery.isError
      ? {
          state: "failed",
          retrying: ootQuery.isFetching,
          retry: () => void ootQuery.refetch(),
        }
      : { state: "loading", retrying: false };

  const meta: Array<PageMetaItem> | undefined = data
    ? [
        {
          id: "total",
          label: pluralize(data.equipment.total, "instrumento", "instrumentos"),
        },
        data.equipment.overdue > 0
          ? {
              id: "overdue",
              tone: "critical",
              label: pluralize(data.equipment.overdue, "vencido", "vencidos"),
            }
          : { id: "overdue", tone: "ok", label: "nenhum vencido" },
        ...(data.serviceOrders.awaitingQuoteApproval > 0
          ? [
              {
                id: "quotes",
                tone: "warning" as const,
                label:
                  data.serviceOrders.awaitingQuoteApproval === 1
                    ? "1 orçamento para aprovar"
                    : `${formatNumber(data.serviceOrders.awaitingQuoteApproval)} orçamentos para aprovar`,
              },
            ]
          : []),
        ...(ootOpen.length > 0
          ? [
              {
                id: "oot",
                tone: "critical" as const,
                label:
                  ootOpen.length === 1
                    ? "1 avaliação de impacto pendente"
                    : `${formatNumber(ootOpen.length)} avaliações de impacto pendentes`,
              },
            ]
          : []),
      ]
    : undefined;

  return (
    <PortalPage>
      <PageHeader
        title="Painel"
        description={
          data
            ? undefined
            : "A situação dos seus instrumentos e o que precisa de você."
        }
        meta={meta}
        actions={[
          {
            label: isFetching ? "Atualizando…" : "Atualizar",
            icon: RefreshIcon,
            onClick: () => void refetch(),
            disabled: isFetching,
          },
        ]}
        primaryAction={
          <Button render={<Link to="/requests/new" />}>
            <HugeiconsIcon icon={Add01Icon} />
            Solicitar calibração
          </Button>
        }
      />

      {isLoading ? (
        <DashboardSkeleton />
      ) : !data ? (
        <QueryErrorAlert
          title="Não foi possível carregar o painel"
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : (
        <>
          {isError ? (
            <RefetchErrorAlert
              onRetry={() => void refetch()}
              retrying={isFetching}
            />
          ) : null}
          <AttentionPanel data={data} ootOpen={ootOpen} oot={oot} />
          <FleetStatus equipment={data.equipment} />
          <UnitBreakdown />
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
            <RecentCertificates certificates={data.certificates} />
            <div className="flex min-w-0 flex-col gap-6">
              <OpenRequests requests={data.requests} />
              <ActiveServiceOrders serviceOrders={data.serviceOrders} />
            </div>
          </div>
        </>
      )}
    </PortalPage>
  );
}

/* -------------------------------------------------------------------------- */
/* Panel parts (the lab dashboard's convention)                               */
/* -------------------------------------------------------------------------- */

function PanelTitleRow({
  title,
  meta,
  action,
  id,
}: {
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-3.5 pb-3">
      <div className="flex min-w-0 flex-col gap-x-2 gap-y-0.5 sm:flex-row sm:items-baseline">
        <h2 id={id} className="text-sm font-semibold">
          {title}
        </h2>
        {meta ? (
          <span className="text-xs text-muted-foreground tabular-nums">
            {meta}
          </span>
        ) : null}
      </div>
      {action}
    </div>
  );
}

function PanelFooterLink({
  children,
  render,
}: {
  children: ReactNode;
  render: ReactElement;
}) {
  return (
    <div className="flex justify-end border-t px-2 py-1.5">
      <Button
        variant="ghost"
        size="xs"
        className="text-xs text-muted-foreground hover:text-foreground"
        render={render}
      >
        {children}
        <HugeiconsIcon icon={ArrowRight01Icon} />
      </Button>
    </div>
  );
}

const ROW_LINK_CLASS =
  "group flex min-h-14 items-center gap-3 px-4 py-2.5 outline-none transition-colors hover:bg-accent/48 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

function RowChevron() {
  return (
    <HugeiconsIcon
      icon={ArrowRight01Icon}
      aria-hidden
      className="size-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-foreground"
    />
  );
}

/* -------------------------------------------------------------------------- */
/* What needs the customer now                                                */
/* -------------------------------------------------------------------------- */

/** Where the out-of-tolerance events (an input of the attention list) stand. */
type OotFeed =
  | { state: "loading"; retrying: false }
  | { state: "ready"; retrying: boolean }
  | { state: "failed"; retrying: boolean; retry: () => void };

function OotFailedNote({
  feed,
  className,
}: {
  feed: Extract<OotFeed, { state: "failed" }>;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2",
        className,
      )}
    >
      <p className={cn("text-sm text-pretty", STATUS_TONE.warning.text)}>
        Não foi possível carregar as avaliações de impacto pendentes.
      </p>
      <Button
        variant="outline"
        size="sm"
        loading={feed.retrying}
        onClick={feed.retry}
      >
        Tentar novamente
      </Button>
    </div>
  );
}

function AttentionPanel({
  data,
  ootOpen,
  oot,
}: {
  data: PortalOverview;
  ootOpen: ReadonlyArray<OotEvent>;
  oot: OotFeed;
}) {
  const items = actionItems(data, ootOpen);

  // The all-clear needs every input: with the out-of-tolerance events still
  // loading, or failed, "nothing pending" would be a claim nobody checked.
  if (items.length === 0 && oot.state === "loading") {
    return (
      <Panel
        role="status"
        aria-busy="true"
        aria-label="Verificando o que precisa de você"
        className="flex items-center gap-4 p-4"
      >
        <Skeleton className="size-10 shrink-0 rounded-xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
      </Panel>
    );
  }

  if (items.length === 0 && oot.state === "failed") {
    return (
      <Panel className="flex items-start gap-4 p-4">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            STATUS_TONE.warning.surface,
          )}
        >
          <HugeiconsIcon icon={Alert02Icon} aria-hidden className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h2 className="text-sm font-semibold">
            Não deu para confirmar o que precisa de você
          </h2>
          <p className="text-sm text-muted-foreground text-pretty">
            Não há instrumento vencido nem orçamento para responder.
          </p>
          <OotFailedNote feed={oot} />
        </div>
      </Panel>
    );
  }

  if (items.length === 0) {
    return (
      <Panel className="flex items-center gap-4 p-4">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            STATUS_TONE.ok.surface,
          )}
        >
          <HugeiconsIcon
            icon={CheckmarkCircle02Icon}
            aria-hidden
            className="size-5"
          />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Nada pendente com você</h2>
          <p className="text-sm text-muted-foreground text-pretty">
            Nenhum instrumento vencido, orçamento para responder ou avaliação de
            impacto em aberto.
          </p>
        </div>
      </Panel>
    );
  }

  return (
    <Panel aria-labelledby="attention-title" className="overflow-hidden">
      <PanelTitleRow
        id="attention-title"
        title="Precisa de você"
        meta={
          items.length === 1 ? "1 item" : `${formatNumber(items.length)} itens`
        }
      />
      <ul className="divide-y border-t">
        {items.map((item) => (
          <li key={item.key}>
            <Link {...item.link} className={ROW_LINK_CLASS}>
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg",
                  STATUS_TONE[item.tone].surface,
                )}
              >
                <HugeiconsIcon
                  icon={item.icon}
                  aria-hidden
                  className="size-[18px]"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {item.title}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.subtitle}
                </span>
              </span>
              <span
                className={cn(
                  "hidden shrink-0 text-xs font-medium sm:inline",
                  STATUS_TONE[item.tone].text,
                )}
              >
                {item.cta}
              </span>
              <RowChevron />
            </Link>
          </li>
        ))}
      </ul>
      {oot.state === "failed" ? (
        <OotFailedNote feed={oot} className="border-t px-4 py-3" />
      ) : null}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Instrument status — the 5-second "am I compliant?" read                    */
/* -------------------------------------------------------------------------- */

/**
 * The bar's segments partition the active fleet by due date, so they always
 * add up to `total`. "No laboratório" is not one of them: the API counts it
 * over the same instruments (an instrument at the lab is also overdue, due or
 * in date), so it is a subset shown as a note, never a fifth bucket.
 */
const FLEET_SEGMENTS: Array<{
  key: "overdue" | "dueSoon" | "scheduled" | "unscheduled";
  tone: SignalTone;
}> = [
  { key: "overdue", tone: "critical" },
  { key: "dueSoon", tone: "warning" },
  { key: "scheduled", tone: "ok" },
  { key: "unscheduled", tone: "neutral" },
];

function FleetStatus({
  equipment,
}: {
  equipment: PortalOverview["equipment"];
}) {
  const total = equipment.total;
  const compliantPct =
    total > 0 ? Math.round(((total - equipment.overdue) / total) * 100) : null;

  return (
    <section aria-labelledby="fleet-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-x-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 id="fleet-title" className="text-sm font-semibold">
            Seus instrumentos
          </h2>
          {compliantPct !== null ? (
            <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">
              {compliantPct}% dentro do prazo de calibração
            </span>
          ) : null}
        </div>
        <Button
          variant="ghost"
          size="xs"
          className="-me-1.5 text-xs text-muted-foreground hover:text-foreground"
          render={<Link to="/assets" />}
        >
          Ver equipamentos
          <HugeiconsIcon icon={ArrowRight01Icon} />
        </Button>
      </div>
      {total > 0 ? (
        <div
          aria-hidden
          className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
        >
          {FLEET_SEGMENTS.map((segment) =>
            equipment[segment.key] > 0 ? (
              <div
                key={segment.key}
                className={cn(
                  "h-full transition-[width] duration-300 ease-out",
                  STATUS_TONE[segment.tone].dot,
                )}
                style={{
                  width: `${(equipment[segment.key] / total) * 100}%`,
                }}
              />
            ) : null,
          )}
        </div>
      ) : null}
      <StatStrip columns={4} aria-label="Situação dos instrumentos">
        <FleetTile
          label="Vencidos"
          value={equipment.overdue}
          tone={equipment.overdue > 0 ? "critical" : "neutral"}
          hint={
            equipment.overdue > 0 ? "calibração em atraso" : "nenhum em atraso"
          }
          dueStatus="overdue"
        />
        <FleetTile
          label="Vencem em 30 dias"
          value={equipment.dueSoon}
          tone={equipment.dueSoon > 0 ? "warning" : "neutral"}
          hint={equipment.dueSoon > 0 ? "planeje o envio" : "nenhum a vencer"}
          dueStatus="due_soon"
        />
        <FleetTile
          label="Em dia"
          value={equipment.scheduled}
          tone={equipment.scheduled > 0 ? "ok" : "neutral"}
          hint="calibração válida"
          dueStatus="scheduled"
        />
        <FleetTile
          label="Sem data"
          value={equipment.unscheduled}
          tone="neutral"
          hint="sem próxima calibração"
          dueStatus="unscheduled"
        />
      </StatStrip>
      {equipment.inLab > 0 ? (
        <p className="text-xs text-muted-foreground tabular-nums">
          <Link
            to="/assets"
            search={{ dueStatus: "in_lab" }}
            className="rounded-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {equipment.inLab === 1
              ? "1 destes está no laboratório"
              : `${formatNumber(equipment.inLab)} destes estão no laboratório`}
          </Link>{" "}
          agora, em calibração ou reparo.
        </p>
      ) : null}
    </section>
  );
}

function FleetTile({
  dueStatus,
  ...tile
}: {
  label: string;
  value: number;
  tone: SignalTone;
  hint: string;
  dueStatus: CalibrationFilter;
}) {
  return (
    <SignalTile
      {...tile}
      value={formatNumber(tile.value)}
      render={<Link to="/assets" search={{ dueStatus }} />}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Per-unit breakdown — only meaningful for a consolidated (group) view       */
/* -------------------------------------------------------------------------- */

function UnitBreakdown() {
  const { data } = useUnitSummary();
  const units = data?.units ?? [];
  // Single-customer portals have nothing to break down.
  if (units.length <= 1) return null;

  return (
    <Panel aria-labelledby="units-title" className="overflow-hidden">
      <PanelTitleRow
        id="units-title"
        title="Por unidade"
        meta="da mais crítica para a menos"
      />
      <ul className="divide-y border-t">
        {units.map((unit) => (
          <UnitRow key={unit.id} unit={unit} />
        ))}
      </ul>
    </Panel>
  );
}

function UnitRow({ unit }: { unit: UnitSummaryItem }) {
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{unit.name}</p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {pluralize(unit.total, "instrumento", "instrumentos")}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {unit.overdue > 0 ? (
          <StatusPill tone="critical">
            {pluralize(unit.overdue, "vencido", "vencidos")}
          </StatusPill>
        ) : null}
        {unit.dueSoon > 0 ? (
          <StatusPill tone="warning">{unit.dueSoon} a vencer</StatusPill>
        ) : null}
        {unit.overdue === 0 && unit.dueSoon === 0 ? (
          <StatusPill tone="ok">Em dia</StatusPill>
        ) : null}
      </div>
    </li>
  );
}

/* -------------------------------------------------------------------------- */
/* Recent certificates                                                        */
/* -------------------------------------------------------------------------- */

function certificateState(certificate: OverviewCertificate): {
  tone: SignalTone;
  label: string;
} {
  if (certificate.ready) return { tone: "ok", label: "Disponível" };
  if (certificate.releaseStatus === "PAYMENT_PENDING")
    return { tone: "warning", label: "Liberação pendente" };
  return { tone: "neutral", label: "Gerando PDF" };
}

function RecentCertificates({
  certificates,
}: {
  certificates: PortalOverview["certificates"];
}) {
  return (
    <Panel aria-labelledby="certificates-title" className="overflow-hidden">
      <PanelTitleRow
        id="certificates-title"
        title="Certificados recentes"
        meta={
          certificates.available > 0
            ? pluralize(certificates.available, "disponível", "disponíveis")
            : undefined
        }
      />
      {certificates.recent.length > 0 ? (
        <>
          <ul className="divide-y border-t">
            {certificates.recent.map((certificate) => {
              const state = certificateState(certificate);
              return (
                <li key={certificate.id}>
                  <Link
                    to="/certificates/$id"
                    params={{ id: certificate.jobId }}
                    className={ROW_LINK_CLASS}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <HugeiconsIcon
                        icon={CalibrationCertificateIcon}
                        aria-hidden
                        className="size-[18px]"
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {certificate.assetName}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        <span className="font-mono">{certificate.jobId}</span>
                        {" · "}
                        <span className="font-mono">
                          {certificate.assetTag}
                        </span>
                      </span>
                    </span>
                    <span className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatInstant(certificate.approvedAt, "date-medium")}
                      </span>
                      {certificate.ready ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                          <HugeiconsIcon
                            icon={Download04Icon}
                            aria-hidden
                            className="size-3.5"
                          />
                          PDF pronto
                        </span>
                      ) : (
                        <StatusPill tone={state.tone}>{state.label}</StatusPill>
                      )}
                    </span>
                    <RowChevron />
                  </Link>
                </li>
              );
            })}
          </ul>
          <PanelFooterLink render={<Link to="/certificates" />}>
            Ver todos os certificados
          </PanelFooterLink>
        </>
      ) : (
        <div className="border-t">
          <EmptyState
            size="sm"
            icon={CalibrationCertificateIcon}
            title="Nenhum certificado ainda"
            description="Quando o laboratório aprovar uma calibração, o certificado aparece aqui para baixar."
          />
        </div>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* In progress: requests + service orders                                     */
/* -------------------------------------------------------------------------- */

function OpenRequests({ requests }: { requests: PortalOverview["requests"] }) {
  const open = requests.recent
    .filter((request) =>
      isOneOf(OPEN_CALIBRATION_REQUEST_STATUSES, request.status),
    )
    .slice(0, 4);

  return (
    <Panel aria-labelledby="requests-title" className="overflow-hidden">
      <PanelTitleRow
        id="requests-title"
        title="Solicitações abertas"
        meta={
          requests.open > 0
            ? pluralize(
                requests.open,
                "aguarda o laboratório",
                "aguardam o laboratório",
              )
            : undefined
        }
      />
      {open.length > 0 ? (
        <>
          <ul className="divide-y border-t">
            {open.map((request) => (
              <li key={request.id}>
                <Link
                  to="/requests/$id"
                  params={{ id: String(request.id) }}
                  className={ROW_LINK_CLASS}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      Solicitação{" "}
                      <span className="font-mono">#{request.id}</span>
                    </span>
                    <span className="block truncate text-xs text-muted-foreground tabular-nums">
                      {pluralize(
                        request.itemCount,
                        "instrumento",
                        "instrumentos",
                      )}{" "}
                      · enviada em{" "}
                      {formatInstant(request.submittedAt, "date-medium")}
                    </span>
                  </span>
                  <StatusPill
                    tone={CALIBRATION_REQUEST_STATUS.tone(request.status)}
                  >
                    {CALIBRATION_REQUEST_STATUS.label(request.status)}
                  </StatusPill>
                </Link>
              </li>
            ))}
          </ul>
          <PanelFooterLink render={<Link to="/requests" />}>
            Ver solicitações
          </PanelFooterLink>
        </>
      ) : (
        <div className="border-t">
          <EmptyState
            size="sm"
            icon={CalibrationRequestIcon}
            title="Nenhuma solicitação aberta"
            description="Peça uma calibração para enviar instrumentos ao laboratório."
            actions={
              <Button
                variant="outline"
                size="sm"
                render={<Link to="/requests/new" />}
              >
                Solicitar calibração
              </Button>
            }
          />
        </div>
      )}
    </Panel>
  );
}

function ActiveServiceOrders({
  serviceOrders,
}: {
  serviceOrders: PortalOverview["serviceOrders"];
}) {
  const recent = serviceOrders.recent.slice(0, 4);

  return (
    <Panel aria-labelledby="orders-title" className="overflow-hidden">
      <PanelTitleRow
        id="orders-title"
        title="Ordens de serviço"
        meta={
          serviceOrders.inProgress > 0
            ? `${formatNumber(serviceOrders.inProgress)} em andamento`
            : undefined
        }
      />
      {recent.length > 0 ? (
        <>
          <ul className="divide-y border-t">
            {recent.map((order) => {
              const status = getServiceOrderStatus(order.status);
              return (
                <li key={order.id}>
                  <Link
                    to="/service-orders/$id"
                    params={{ id: order.publicId }}
                    className={ROW_LINK_CLASS}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-sm font-medium">
                        {order.serviceOrderNumber}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {order.assetName ?? "Instrumento"}
                      </span>
                    </span>
                    <StatusPill tone={status.tone}>{status.label}</StatusPill>
                  </Link>
                </li>
              );
            })}
          </ul>
          <PanelFooterLink render={<Link to="/service-orders" />}>
            Ver ordens de serviço
          </PanelFooterLink>
        </>
      ) : (
        <div className="border-t">
          <EmptyState
            size="sm"
            icon={ServiceOrderIcon}
            title="Nenhuma ordem de serviço"
            description="Instrumentos recebidos pelo laboratório para reparo aparecem aqui."
          />
        </div>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Loading                                                                    */
/* -------------------------------------------------------------------------- */

function DashboardSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <Skeleton className="h-40 w-full rounded-2xl" />
      <StatStrip columns={4}>
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="flex flex-col gap-2.5 bg-card p-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-6 w-10" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </StatStrip>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        <Skeleton className="h-72 w-full rounded-2xl" />
        <div className="flex flex-col gap-6">
          <Skeleton className="h-36 w-full rounded-2xl" />
          <Skeleton className="h-36 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
