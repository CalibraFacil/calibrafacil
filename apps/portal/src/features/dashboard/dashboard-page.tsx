import { plural, t } from "@lingui/core/macro";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  ChevronRightIcon,
  CircleCheckIcon,
  PlusIcon,
  RefreshCwIcon,
} from "lucide-react";
import { Badge } from "@calibra-facil/ui/badge";
import { Button } from "@calibra-facil/ui/button";
import { buttonVariants } from "@calibra-facil/ui/button-variants";
import { Card, CardHeader, CardPanel, CardTitle } from "@calibra-facil/ui/card";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { StatusBadge } from "@calibra-facil/ui/status-badge";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import { cn } from "@calibra-facil/ui/utils";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { formatCalendarDate, formatNumber } from "@calibra-facil/shared/format";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import type { CalibrationFilter } from "@/lib/calibration-status";
import { getCalibrationStatus } from "@/lib/calibration-status";
import { useOotNotifications } from "@/features/out-of-tolerance/queries";
import { useOotEvents } from "@/features/reliability/queries";
import { useOverdueAssets } from "@/features/requests/queries";
import { splitOverdue } from "@/features/requests/overdue";
import {
  labItems,
  outOfToleranceCount,
  yourItems,
  type ChecklistItem,
} from "./attention";
import {
  UPCOMING_LIMIT,
  useOverview,
  useUnitSummary,
  useUpcomingDue,
  type PortalOverview,
} from "./queries";

/**
 * Início, decision first (spec §3.9): what needs the customer, each step
 * tagged with its owner; what the laboratory is doing for them; how the
 * fleet stands (plain counts, each opening the list it counts); the next
 * instruments to fall due. Certificates and the full order history live in
 * Documentos and Pedidos, not here.
 */
export function DashboardPage() {
  const { data, isLoading, isError, isFetching, refetch } = useOverview();
  // Out-of-tolerance events awaiting the customer's §7.1.5.2 impact assessment
  // and §7.10 notices awaiting acknowledgement: inputs of the checklist.
  const ootEvents = useOotEvents("OPEN");
  const ootNotices = useOotNotifications();
  // Which overdue instruments are already at the laboratory: the overview
  // only counts them, the fleet list says `inLab` (fetched only when any is
  // overdue).
  const overdueAssets = useOverdueAssets((data?.equipment.overdue ?? 0) > 0);
  const overdue = overdueAssets.data
    ? splitOverdue(overdueAssets.data.data)
    : null;
  const ootFailed =
    (ootEvents.isError && !ootEvents.data) ||
    (ootNotices.isError && !ootNotices.data);
  const overdueFailed = overdueAssets.isError && !overdueAssets.data;
  const sideFeedsLoading =
    ootEvents.isLoading || ootNotices.isLoading || overdueAssets.isLoading;

  return (
    <PortalPage>
      <PageHeader
        title={t`Início`}
        description={t`O que precisa de você, o que está com o laboratório e como estão seus instrumentos.`}
        actions={[
          {
            label: isFetching ? t`Atualizando…` : t`Atualizar`,
            icon: RefreshCwIcon,
            onClick: () => void refetch(),
            disabled: isFetching,
          },
        ]}
        primaryAction={
          <Button render={<Link to="/requests/new" />}>
            <PlusIcon />
            {t`Solicitar calibração`}
          </Button>
        }
      />

      {isLoading ? (
        <DashboardSkeleton />
      ) : !data ? (
        <QueryErrorAlert
          title={t`Não foi possível carregar o início`}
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
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] xl:items-start">
            <div className="flex min-w-0 flex-col gap-8">
              <YourChecklist
                items={yourItems(data, {
                  ootEvents: ootEvents.data ?? [],
                  ootNoticesPending: ootNotices.data?.counts.pending ?? 0,
                  overdue,
                })}
                loading={sideFeedsLoading}
                failedFeeds={[
                  ...(ootFailed ? ["oot" as const] : []),
                  ...(overdueFailed ? ["overdue" as const] : []),
                ]}
                retrying={
                  ootEvents.isFetching ||
                  ootNotices.isFetching ||
                  overdueAssets.isFetching
                }
                onRetry={() => {
                  if (ootFailed) {
                    void ootEvents.refetch();
                    void ootNotices.refetch();
                  }
                  if (overdueFailed) void overdueAssets.refetch();
                }}
              />
              <LabChecklist items={labItems(data, overdue)} />
            </div>
            <div className="flex min-w-0 flex-col gap-8">
              <FleetStrip
                equipment={data.equipment}
                outOfTolerance={
                  ootEvents.data ? outOfToleranceCount(ootEvents.data) : null
                }
              />
              <UpcomingDue total={data.equipment.dueSoon} />
              <UnitBreakdown />
            </div>
          </div>
        </>
      )}
    </PortalPage>
  );
}

/* -------------------------------------------------------------------------- */
/* Checklist                                                                  */
/* -------------------------------------------------------------------------- */

function SectionTitle({
  id,
  title,
  meta,
  action,
}: {
  id: string;
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-3">
      <div className="flex min-w-0 items-baseline gap-2">
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
        {meta !== undefined ? (
          <span className="text-sm text-muted-foreground tabular-nums">
            {meta}
          </span>
        ) : null}
      </div>
      {action}
    </div>
  );
}

const ROW_CLASS =
  "group flex min-h-16 items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-accent/48 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

function OwnerTag({ item }: { item: ChecklistItem }) {
  return item.owner === "you" ? (
    <StatusBadge tone={item.tone}>{t`Você`}</StatusBadge>
  ) : (
    <Badge
      variant="outline"
      className="font-normal text-muted-foreground"
    >{t`Laboratório`}</Badge>
  );
}

function ChecklistRow({ item }: { item: ChecklistItem }) {
  return (
    <li>
      <Link {...item.link} className={ROW_CLASS}>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
          <item.icon aria-hidden className="size-4.5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <OwnerTag item={item} />
            <span className="truncate text-sm font-medium">{item.title}</span>
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {item.subtitle}
          </span>
        </span>
        {item.owner === "you" ? (
          // Looks like a button; the whole row is the one link.
          <span
            aria-hidden
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "hidden shrink-0 sm:inline-flex",
            )}
          >
            {item.cta}
          </span>
        ) : null}
        <ChevronRightIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-foreground",
            item.owner === "you" && "sm:hidden",
          )}
        />
      </Link>
    </li>
  );
}

function YourChecklist({
  items,
  loading,
  failedFeeds,
  retrying,
  onRetry,
}: {
  items: Array<ChecklistItem>;
  loading: boolean;
  /** What could not be checked, in words ("os instrumentos vencidos"). */
  failedFeeds: Array<"oot" | "overdue">;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <section aria-labelledby="needs-you-title" className="flex flex-col gap-3">
      <SectionTitle
        id="needs-you-title"
        title={t`Precisa de você`}
        meta={loading ? undefined : formatNumber(items.length)}
      />
      {items.length === 0 && loading ? (
        <Card
          aria-busy="true"
          aria-label={t`Verificando o que precisa de você`}
        >
          <CardPanel className="flex items-center gap-3">
            <Skeleton className="size-9 rounded-lg" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-72 max-w-full" />
            </div>
          </CardPanel>
        </Card>
      ) : items.length === 0 && failedFeeds.length === 0 ? (
        <Card>
          <CardPanel className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
              <CircleCheckIcon aria-hidden className="size-4.5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium">{t`Nada pendente com você`}</p>
              <p className="text-sm text-muted-foreground text-pretty">{t`Nenhum orçamento para aprovar, aviso para confirmar ou instrumento vencido.`}</p>
            </div>
          </CardPanel>
        </Card>
      ) : items.length > 0 ? (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {items.map((item) => (
              <ChecklistRow key={item.key} item={item} />
            ))}
          </ul>
        </Card>
      ) : null}
      {failedFeeds.length > 0 ? (
        // The all-clear needs every input: with a feed failed, "nothing
        // pending" would be a claim nobody checked.
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
          <p className={cn("text-sm text-pretty", STATUS_TONE.warning.text)}>
            {failedFeedsMessage(failedFeeds)}
          </p>
          <Button
            variant="outline"
            size="sm"
            loading={retrying}
            onClick={onRetry}
          >{t`Tentar novamente`}</Button>
        </div>
      ) : null}
    </section>
  );
}

function LabChecklist({ items }: { items: Array<ChecklistItem> }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="with-lab-title" className="flex flex-col gap-3">
      <SectionTitle
        id="with-lab-title"
        title={t`Com o laboratório`}
        action={
          <Button
            variant="ghost"
            size="sm"
            className="-me-2 text-muted-foreground hover:text-foreground"
            render={<Link to="/requests" />}
          >
            {t`Ver pedidos`}
            <ChevronRightIcon />
          </Button>
        }
      />
      <Card className="overflow-hidden">
        <ul className="divide-y">
          {items.map((item) => (
            <ChecklistRow key={item.key} item={item} />
          ))}
        </ul>
      </Card>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Fleet strip: plain counts                                                  */
/* -------------------------------------------------------------------------- */

function FleetCount({
  label,
  value,
  tone,
  dueStatus,
}: {
  label: string;
  value: number | null;
  tone: SignalTone;
  dueStatus?: CalibrationFilter;
}) {
  const content = (
    <>
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span
          aria-hidden
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            value ? STATUS_TONE[tone].dot : "bg-muted-foreground/32",
          )}
        />
        {label}
      </span>
      <span className="text-2xl font-semibold tabular-nums">
        {value === null ? "—" : formatNumber(value)}
      </span>
    </>
  );
  const className =
    "flex min-w-0 flex-col gap-1 rounded-lg p-2 -m-2 outline-none transition-colors";
  return dueStatus ? (
    <Link
      to="/assets"
      search={{ dueStatus }}
      className={cn(
        className,
        "hover:bg-accent/48 focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

/**
 * The fleet in four plain counts. The three due buckets partition the
 * dated fleet (with "sem data" they add up to the total, said below), each
 * opening Instrumentos on the same filter. "Fora de tolerância" counts the
 * instruments with an open out-of-tolerance event (a different axis, not a
 * fourth bucket); no list filters by it, so it is not a link, and the
 * instruments are the "Avaliar o impacto" steps of the checklist.
 */
/** What the checklist could not load, as one sentence. */
function failedFeedsMessage(feeds: ReadonlyArray<"oot" | "overdue">): string {
  const oot = feeds.includes("oot");
  const overdue = feeds.includes("overdue");
  if (oot && overdue) {
    return t`Não foi possível carregar os avisos e as avaliações de fora de tolerância nem os instrumentos vencidos.`;
  }
  return oot
    ? t`Não foi possível carregar os avisos e as avaliações de fora de tolerância.`
    : t`Não foi possível carregar os instrumentos vencidos.`;
}

function FleetStrip({
  equipment,
  outOfTolerance,
}: {
  equipment: PortalOverview["equipment"];
  outOfTolerance: number | null;
}) {
  const notes = [
    plural(
      { total: equipment.total },
      {
        0: "0 instrumentos ativos",
        one: "# instrumento ativo",
        other: "# instrumentos ativos",
      },
    ),
    equipment.unscheduled > 0
      ? t`${{ count: formatNumber(equipment.unscheduled) }} sem data de calibração`
      : null,
    equipment.inLab > 0
      ? t`${{ count: formatNumber(equipment.inLab) }} no laboratório agora`
      : null,
  ].filter((note) => note !== null);

  return (
    <section aria-labelledby="fleet-title" className="flex flex-col gap-3">
      <SectionTitle
        id="fleet-title"
        title={t`Seus instrumentos`}
        action={
          <Button
            variant="ghost"
            size="sm"
            className="-me-2 text-muted-foreground hover:text-foreground"
            render={<Link to="/assets" />}
          >
            {t`Ver instrumentos`}
            <ChevronRightIcon />
          </Button>
        }
      />
      <Card>
        <CardPanel className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-x-6 gap-y-5">
            <FleetCount
              label={t`Em dia`}
              value={equipment.scheduled}
              tone="ok"
              dueStatus="scheduled"
            />
            <FleetCount
              label={t`Vencem em 30 dias`}
              value={equipment.dueSoon}
              tone="warning"
              dueStatus="due_soon"
            />
            <FleetCount
              label={t`Vencidos`}
              value={equipment.overdue}
              tone="critical"
              dueStatus="overdue"
            />
            <FleetCount
              label={t`Fora de tolerância`}
              value={outOfTolerance}
              tone="critical"
            />
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {notes.join(" · ")}
          </p>
        </CardPanel>
      </Card>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Upcoming dues                                                              */
/* -------------------------------------------------------------------------- */

function UpcomingDue({ total }: { total: number }) {
  const { data, isLoading, isError, refetch, isFetching } = useUpcomingDue();
  const rows = data?.data ?? [];

  return (
    <section aria-labelledby="upcoming-title" className="flex flex-col gap-3">
      <SectionTitle
        id="upcoming-title"
        title={t`Próximos vencimentos`}
        action={
          total > UPCOMING_LIMIT ? (
            <Button
              variant="ghost"
              size="sm"
              className="-me-2 text-muted-foreground hover:text-foreground"
              render={<Link to="/assets" search={{ dueStatus: "due_soon" }} />}
            >
              {t`Ver os ${{ count: formatNumber(total) }}`}
              <ChevronRightIcon />
            </Button>
          ) : undefined
        }
      />
      <Card className="overflow-hidden">
        {isLoading ? (
          <CardPanel className="flex flex-col gap-3" aria-busy="true">
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="h-9 w-full" />
            ))}
          </CardPanel>
        ) : isError && !data ? (
          <CardPanel className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{t`Não foi possível carregar os vencimentos.`}</p>
            <Button
              variant="outline"
              size="sm"
              loading={isFetching}
              onClick={() => void refetch()}
            >{t`Tentar novamente`}</Button>
          </CardPanel>
        ) : rows.length === 0 ? (
          <CardPanel>
            <p className="text-sm text-muted-foreground">{t`Nenhum instrumento vence nos próximos 30 dias.`}</p>
          </CardPanel>
        ) : (
          <ul className="divide-y">
            {rows.map((asset) => {
              const status = getCalibrationStatus(asset.nextCalibrationDate);
              return (
                <li
                  key={asset.id}
                  className="flex min-h-14 items-center gap-3 px-4 py-2.5"
                >
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Link
                      to="/assets/$id"
                      params={{ id: asset.publicId }}
                      className="truncate text-sm font-medium outline-none hover:underline focus-visible:underline"
                    >
                      {asset.name}
                    </Link>
                    <span className="truncate font-mono text-xs text-muted-foreground">
                      {asset.tag}
                    </span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <span className="text-sm tabular-nums">
                      {asset.nextCalibrationDate
                        ? formatCalendarDate(asset.nextCalibrationDate, "date")
                        : "—"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {status.description}
                    </span>
                  </div>
                  {asset.inLab ? (
                    <span className="w-20 shrink-0 text-end text-xs text-muted-foreground">{t`No laboratório`}</span>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-20 shrink-0"
                      render={
                        <Link
                          to="/requests/new"
                          search={{ assetIds: [asset.id] }}
                          aria-label={t`Solicitar calibração de ${{ name: asset.name }}`}
                        />
                      }
                    >{t`Solicitar`}</Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Per-unit breakdown: only for a consolidated (group) view                   */
/* -------------------------------------------------------------------------- */

function UnitBreakdown() {
  const { data } = useUnitSummary();
  const units = data?.units ?? [];
  // Single-customer portals have nothing to break down.
  if (units.length <= 1) return null;

  return (
    <Card render={<section aria-labelledby="units-title" />}>
      <CardHeader>
        <CardTitle id="units-title" render={<h2 />}>{t`Por unidade`}</CardTitle>
      </CardHeader>
      <CardPanel>
        <ul className="flex flex-col gap-3">
          {units.map((unit) => (
            <li
              key={unit.id}
              className="flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{unit.name}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {plural(
                    { total: unit.total },
                    {
                      0: "0 instrumentos",
                      one: "# instrumento",
                      other: "# instrumentos",
                    },
                  )}
                </p>
              </div>
              {unit.overdue > 0 ? (
                <StatusBadge tone="critical">
                  {plural(
                    { overdue: unit.overdue },
                    {
                      0: "0 vencidos",
                      one: "# vencido",
                      other: "# vencidos",
                    },
                  )}
                </StatusBadge>
              ) : unit.dueSoon > 0 ? (
                <StatusBadge tone="warning">
                  {t`${{ count: formatNumber(unit.dueSoon) }} a vencer`}
                </StatusBadge>
              ) : (
                <StatusBadge tone="ok">{t`Em dia`}</StatusBadge>
              )}
            </li>
          ))}
        </ul>
      </CardPanel>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div
      aria-busy="true"
      className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]"
    >
      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    </div>
  );
}
