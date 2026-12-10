import { Link } from "@tanstack/react-router";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import { useState } from "react";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import {
  Add01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
} from "@hugeicons/core-free-icons";
import { CalibrationIntervalIcon } from "@calibra-facil/ui/metrology-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@calibra-facil/ui/button";
import {
  Panel,
  PanelHeader,
  type SignalTone,
} from "@calibra-facil/ui/instrument-panel";
import {
  NativeSelect,
  NativeSelectOption,
} from "@calibra-facil/ui/native-select";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { RecordIconTile } from "@/components/record-icon-tile";
import { StatusPill } from "@/components/status-pill";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import { getInstrumentStatus } from "@/lib/calibration-status";
import { formatLocalDay, pluralize } from "@calibra-facil/shared/format";
import { cn } from "@calibra-facil/ui/utils";
import { useCalendarDues, type CalendarDueAsset } from "./queries";
import { usePortalUnits } from "@/features/fleet/queries";
import { PortalVisitsPanel } from "@/features/visits/visits-panel";
import { dayKey, groupDuesByDay, parseMonthParam, toMonthParam } from "./lib";

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const TONE_RANK: Record<SignalTone, number> = {
  critical: 4,
  warning: 3,
  info: 2,
  ok: 1,
  neutral: 0,
};

/** The most urgent signal among a day's dues colors that day's marker. */
function worstTone(dues: Array<CalendarDueAsset>): SignalTone {
  let tone: SignalTone = "ok";
  for (const due of dues) {
    const status = getInstrumentStatus(due);
    if (TONE_RANK[status.tone] > TONE_RANK[tone]) tone = status.tone;
  }
  return tone;
}

export function CalendarPage({
  month,
  onMonthChange,
}: {
  month?: string;
  onMonthChange: (value?: string) => void;
}) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [unitId, setUnitId] = useState<number | null>(null);

  const unitsQuery = usePortalUnits();
  const units = unitsQuery.data?.units ?? [];
  const showUnitFilter = units.length > 1;

  const monthStart = parseMonthParam(month) ?? startOfMonth(new Date());
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd = endOfWeek(endOfMonth(monthStart), { weekStartsOn: 0 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  // Fetch the visible grid padded by a day on each side so timezone shifts
  // between the stored timestamp and the local bucket never drop an entry.
  const from = format(addDays(gridStart, -1), "yyyy-MM-dd");
  const to = format(addDays(gridEnd, 1), "yyyy-MM-dd");
  const { data, error, refetch, isFetching } = useCalendarDues(
    from,
    to,
    unitId ?? undefined,
  );

  const duesByDay = groupDuesByDay(data?.data ?? []);
  const monthKey = format(monthStart, "yyyy-MM");
  const monthDues = (data?.data ?? []).filter((due) => {
    const dueDate = new Date(due.nextCalibrationDate);
    // The day the date names (UTC midnight would read as the evening before).
    return (
      !Number.isNaN(dueDate.getTime()) &&
      calendarDateKey(dueDate).startsWith(monthKey)
    );
  });
  const monthOverdue = monthDues.filter(
    (due) => getInstrumentStatus(due).status === "OVERDUE",
  ).length;
  const monthInLab = monthDues.filter((due) => due.inLab).length;

  // Default the selection to today when looking at the current month; month
  // navigation clears any explicit selection.
  const effectiveSelected =
    selectedDay ??
    (isSameMonth(monthStart, new Date()) ? dayKey(new Date()) : null);
  const selectedDues = effectiveSelected
    ? (duesByDay.get(effectiveSelected) ?? [])
    : [];
  const selectedDate = effectiveSelected
    ? new Date(`${effectiveSelected}T12:00:00`)
    : null;

  function goToMonth(value: Date) {
    setSelectedDay(null);
    const sameAsCurrent = isSameMonth(value, new Date());
    onMonthChange(sameAsCurrent ? undefined : toMonthParam(value));
  }

  const monthTitle = formatLocalDay(monthStart, "month-year");

  return (
    <PortalPage>
      <PageHeader
        title="Calendário"
        media={<RecordIconTile icon={CalibrationIntervalIcon} />}
        meta={
          // Counts only once the data is here: while it loads or after a
          // failed load, "Nenhum vencimento" would be a claim about data we
          // do not have.
          !data
            ? undefined
            : [
                {
                  id: "month",
                  label:
                    monthDues.length === 0
                      ? `Nenhum vencimento em ${monthTitle}`
                      : `${pluralize(monthDues.length, "vencimento", "vencimentos")} em ${monthTitle}`,
                },
                ...(monthOverdue > 0
                  ? [
                      {
                        id: "overdue",
                        tone: "critical" as const,
                        label: pluralize(monthOverdue, "vencido", "vencidos"),
                      },
                    ]
                  : []),
                ...(monthInLab > 0
                  ? [
                      {
                        id: "lab",
                        tone: "info" as const,
                        label: `${monthInLab} no laboratório`,
                      },
                    ]
                  : []),
              ]
        }
        description={
          !data
            ? "Os vencimentos de calibração dos seus instrumentos, dia a dia."
            : undefined
        }
        primaryAction={
          <Button render={<Link to="/requests/new" />}>
            <HugeiconsIcon icon={Add01Icon} />
            Solicitar calibração
          </Button>
        }
      />

      {showUnitFilter ? (
        <div className="flex items-center gap-2">
          <NativeSelect
            aria-label="Filtrar por unidade"
            value={unitId === null ? "" : String(unitId)}
            onChange={(event) =>
              setUnitId(event.target.value ? Number(event.target.value) : null)
            }
            className="w-56"
          >
            <NativeSelectOption value="">Todas as unidades</NativeSelectOption>
            {units.map((unit) => (
              <NativeSelectOption key={unit.id} value={String(unit.id)}>
                {unit.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <Panel className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight first-letter:uppercase">
              {monthTitle}
            </h2>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => goToMonth(new Date())}
              >
                Hoje
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => goToMonth(addMonths(monthStart, -1))}
                aria-label="Mês anterior"
              >
                <HugeiconsIcon icon={ArrowLeft01Icon} />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => goToMonth(addMonths(monthStart, 1))}
                aria-label="Próximo mês"
              >
                <HugeiconsIcon icon={ArrowRight01Icon} />
              </Button>
            </div>
          </div>

          {error && data ? (
            <div className="mt-4">
              <RefetchErrorAlert
                onRetry={() => void refetch()}
                retrying={isFetching}
              />
            </div>
          ) : null}

          {error && !data ? (
            <div className="mt-4">
              <QueryErrorAlert
                title="Não foi possível carregar o calendário"
                onRetry={() => void refetch()}
                retrying={isFetching}
              />
            </div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
                {WEEKDAYS.map((weekday) => (
                  <div key={weekday}>{weekday}</div>
                ))}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-1">
                {days.map((day) => {
                  const key = dayKey(day);
                  const dues = duesByDay.get(key) ?? [];
                  const inMonth = isSameMonth(day, monthStart);
                  const selected = effectiveSelected === key;
                  const tone = dues.length > 0 ? worstTone(dues) : null;

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDay(key)}
                      aria-pressed={selected}
                      aria-label={`${formatLocalDay(day, "date-long")}${
                        dues.length > 0
                          ? `, ${dues.length} vencimento${dues.length === 1 ? "" : "s"}`
                          : ""
                      }`}
                      className={cn(
                        "flex min-h-14 flex-col items-start gap-1 rounded-lg border border-transparent p-1.5 text-left outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring sm:min-h-18",
                        // Out-of-month days read quieter by their number,
                        // not by fading the cell: their dues stay at full
                        // strength and the number keeps a readable contrast.
                        !inMonth && !selected && "bg-muted/32",
                        selected && "border-border bg-accent",
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex size-6 items-center justify-center rounded-full text-xs tabular-nums",
                          isToday(day)
                            ? "bg-primary font-semibold text-primary-foreground"
                            : inMonth
                              ? "font-medium text-foreground"
                              : "text-muted-foreground",
                        )}
                      >
                        {day.getDate()}
                      </span>
                      {dues.length > 0 && tone ? (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md px-1.5 text-xs leading-5 font-medium tabular-nums",
                            STATUS_TONE[tone].surface,
                          )}
                        >
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              STATUS_TONE[tone].dot,
                            )}
                          />
                          {dues.length}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </Panel>

        <Panel className="overflow-hidden lg:sticky lg:top-20">
          <div className="px-5 pt-4 pb-3">
            <PanelHeader
              title={
                selectedDate
                  ? formatLocalDay(selectedDate, "date-long")
                  : "Escolha um dia"
              }
              description={
                selectedDate
                  ? !data
                    ? error
                      ? "Não foi possível carregar os vencimentos."
                      : "Carregando vencimentos…"
                    : selectedDues.length === 0
                      ? "Nenhum vencimento neste dia."
                      : pluralize(
                          selectedDues.length,
                          "vencimento neste dia",
                          "vencimentos neste dia",
                        )
                  : "Toque em um dia do calendário para ver os instrumentos."
              }
            />
          </div>
          <div className="flex flex-col border-t empty:hidden">
            {selectedDues.map((due) => {
              const status = getInstrumentStatus(due);
              return (
                <Link
                  key={due.id}
                  to="/assets/$id"
                  params={{ id: due.publicId }}
                  className="flex items-center justify-between gap-3 border-b px-5 py-2.5 outline-none transition-colors last:border-b-0 hover:bg-accent/48 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{due.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      <span className="font-mono">{due.tag}</span> ·{" "}
                      {due.assetTypeName}
                    </p>
                  </div>
                  <StatusPill tone={status.tone}>{status.label}</StatusPill>
                </Link>
              );
            })}
          </div>
          {/* One-click recall for everything due on the selected day */}
          {selectedDues.length > 0 ? (
            <div className="border-t p-3">
              <Button
                variant="outline"
                className="w-full"
                render={
                  <Link
                    to="/requests/new"
                    search={{ assetIds: selectedDues.map((due) => due.id) }}
                  />
                }
              >
                <HugeiconsIcon icon={Add01Icon} />
                Solicitar calibração destes ({selectedDues.length})
              </Button>
            </div>
          ) : null}
        </Panel>
      </div>

      <PortalVisitsPanel />
    </PortalPage>
  );
}
