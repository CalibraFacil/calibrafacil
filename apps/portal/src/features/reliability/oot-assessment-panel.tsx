import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { DetailsItem, DetailsList } from "@calibra-facil/ui/details-list";
import { useState } from "react";
import { toast } from "@calibra-facil/ui/toast-facade";
import { CircleCheckIcon, OctagonAlertIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";
import { Checkbox } from "@calibra-facil/ui/checkbox";
import { Input } from "@calibra-facil/ui/input";
import { Label } from "@calibra-facil/ui/label";
import { Textarea } from "@calibra-facil/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@calibra-facil/ui/select";
import { StatusPill } from "@/components/status-pill";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import { cn } from "@calibra-facil/ui/utils";
import {
  ACTION_BUTTON_CLASS,
  Panel,
  PanelHeader,
  type SignalTone,
} from "@calibra-facil/ui/instrument-panel";
import { instantToDateInputValue } from "@calibra-facil/shared/calendar-date";
import { useAssessOotEvent, useOotEvents } from "./queries";
import { isOotDecision, type OotDecision, type OotEvent } from "./types";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";

const DECISION_META: Record<
  OotDecision,
  { label: MessageDescriptor; tone: SignalTone }
> = {
  NO_IMPACT: { label: msg`Sem impacto em resultados anteriores`, tone: "ok" },
  IMPACT_CONTAINED: {
    label: msg`Impacto identificado e contido`,
    tone: "warning",
  },
  IMPACT_ESCALATED: {
    label: msg`Impacto identificado — ação escalada`,
    tone: "critical",
  },
};

function yesNo(value: boolean | null): string {
  return value === null ? "—" : value ? t`Sim` : t`Não`;
}

/** "2026-05-03T…" → the user's day, "2026-05-03", for a date input default. */
function toDateInputValue(value: string | null): string {
  return instantToDateInputValue(value);
}

/**
 * Out-of-tolerance impact assessment (ISO 9001:2015 §7.1.5.2 / IATF 16949
 * §7.1.5.2.1) for one asset. Determining whether previous measurement results
 * were affected is the CUSTOMER'S obligation — the portal is the workspace and
 * the auditable record. OPEN events render the assessment form; ASSESSED events
 * render the recorded decision read-only.
 */
export function OotAssessmentPanel({
  assetId,
  openOnly = false,
}: {
  assetId: number;
  /**
   * Only the events that still wait for an assessment (the instrument page,
   * whose timeline already lists the recorded ones).
   */
  openOnly?: boolean;
}) {
  const query = useOotEvents();
  const events = (query.data ?? []).filter(
    (event) =>
      event.assetId === assetId && (!openOnly || event.status === "OPEN"),
  );
  if (events.length === 0) return null;

  // Newest first already (API orders by detectedAt desc); OPEN ones on top.
  const open = events.filter((event) => event.status === "OPEN");
  const assessed = events.filter((event) => event.status === "ASSESSED");

  return (
    <>
      {open.map((event) => (
        <OotAssessmentForm key={event.id} event={event} />
      ))}
      {assessed.map((event) => (
        <OotAssessmentRecord key={event.id} event={event} />
      ))}
    </>
  );
}

function OotAssessmentForm({ event }: { event: OotEvent }) {
  const jobIdentifier = event.jobIdentifier;
  const detectedDate = formatInstant(event.detectedAt, "date-medium");
  const [decision, setDecision] = useState<OotDecision | "">("");
  const [rationale, setRationale] = useState("");
  const [periodStart, setPeriodStart] = useState(
    toDateInputValue(event.suggestedPeriodStart),
  );
  const [periodEnd, setPeriodEnd] = useState(
    toDateInputValue(event.detectedAt),
  );
  const [suspectShipped, setSuspectShipped] = useState(false);
  const [customerNotified, setCustomerNotified] = useState(false);

  const mutation = useAssessOotEvent(event.id, {
    onSuccess: () => toast.success(t`Avaliação registrada`),
    onError: (error) => toast.error(error.message),
  });

  function submit() {
    if (decision === "") return;
    mutation.mutate({
      decision,
      rationale: rationale.trim(),
      suspectProductShipped: suspectShipped,
      // Calendar days travel as the day ("2026-10-15").
      affectedPeriodStart: periodStart.trim() || undefined,
      affectedPeriodEnd: periodEnd.trim() || undefined,
      // The schema requires an answer when suspect product was shipped — the
      // checkbox IS the answer (checked = sim, unchecked = não).
      customerNotified: suspectShipped ? customerNotified : undefined,
    });
  }

  const canSubmit =
    decision !== "" && rationale.trim().length >= 10 && !mutation.isPending;

  return (
    <Panel className="border-warning/40 p-5">
      <PanelHeader
        action={
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium",
              STATUS_TONE.warning.surface,
            )}
          >
            <OctagonAlertIcon className="size-3.5" />
            {t`Ação requerida`}
          </span>
        }
        title={t`Avaliação de impacto`}
        description={
          <Trans>
            Este instrumento foi reprovado na condição “como recebido” na
            calibração{" "}
            <span className="font-mono tabular-nums">{jobIdentifier}</span> (
            {detectedDate}). Cabe a você, como responsável pelo processo,
            determinar se resultados de medição anteriores foram afetados e
            registrar a decisão — este registro é a sua evidência de auditoria.
          </Trans>
        }
      />

      <form
        className="mt-4 space-y-4"
        onSubmit={(formEvent) => {
          formEvent.preventDefault();
          if (!canSubmit) return;
          submit();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor={`oot-decision-${event.id}`}>{t`Decisão`}</Label>
          <Select
            value={decision || null}
            onValueChange={(value) => {
              if (typeof value === "string" && isOotDecision(value)) {
                setDecision(value);
              }
            }}
          >
            <SelectTrigger
              id={`oot-decision-${event.id}`}
              className="w-full"
              aria-label={t`Decisão da avaliação de impacto`}
            >
              <span className={decision === "" ? "text-muted-foreground" : ""}>
                {decision === ""
                  ? t`Selecione a decisão`
                  : i18n._(DECISION_META[decision].label)}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NO_IMPACT">{t`Sem impacto`}</SelectItem>
              <SelectItem value="IMPACT_CONTAINED">{t`Impacto contido`}</SelectItem>
              <SelectItem value="IMPACT_ESCALATED">{t`Impacto escalado`}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor={`oot-rationale-${event.id}`}
          >{t`Justificativa`}</Label>
          <Textarea
            id={`oot-rationale-${event.id}`}
            value={rationale}
            onChange={(changeEvent) => setRationale(changeEvent.target.value)}
            placeholder={t`Como o impacto foi avaliado: produtos verificados, medições repetidas, tolerâncias de processo…`}
            rows={3}
          />
          <p className="text-muted-foreground text-xs text-pretty">{t`Mínimo de 10 caracteres — descreva a avaliação realizada.`}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label
              htmlFor={`oot-period-start-${event.id}`}
            >{t`Início do período afetado`}</Label>
            <Input
              id={`oot-period-start-${event.id}`}
              type="date"
              value={periodStart}
              onChange={(changeEvent) =>
                setPeriodStart(changeEvent.target.value)
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label
              htmlFor={`oot-period-end-${event.id}`}
            >{t`Fim do período afetado`}</Label>
            <Input
              id={`oot-period-end-${event.id}`}
              type="date"
              value={periodEnd}
              onChange={(changeEvent) => setPeriodEnd(changeEvent.target.value)}
            />
          </div>
        </div>
        <p className="text-muted-foreground text-xs text-pretty">{t`Janela suspeita: da última calibração aprovada até a reprovação.`}</p>

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Checkbox
              id={`oot-shipped-${event.id}`}
              checked={suspectShipped}
              onCheckedChange={(checked) => {
                setSuspectShipped(checked === true);
                if (checked !== true) setCustomerNotified(false);
              }}
            />
            <Label
              htmlFor={`oot-shipped-${event.id}`}
            >{t`Produto suspeito foi expedido?`}</Label>
          </div>
          {suspectShipped ? (
            <div className="flex items-center gap-2 pl-6">
              <Checkbox
                id={`oot-notified-${event.id}`}
                checked={customerNotified}
                onCheckedChange={(checked) =>
                  setCustomerNotified(checked === true)
                }
              />
              <Label
                htmlFor={`oot-notified-${event.id}`}
              >{t`Clientes afetados foram notificados?`}</Label>
            </div>
          ) : null}
        </div>

        <Button
          type="submit"
          disabled={!canSubmit}
          className={ACTION_BUTTON_CLASS}
        >
          <CircleCheckIcon />
          {mutation.isPending ? t`Registrando…` : t`Registrar avaliação`}
        </Button>
      </form>
    </Panel>
  );
}

function OotAssessmentRecord({ event }: { event: OotEvent }) {
  const jobIdentifier = event.jobIdentifier;
  const detectedDate = formatInstant(event.detectedAt, "date-medium");
  const meta = event.assessmentDecision
    ? DECISION_META[event.assessmentDecision]
    : null;

  const period =
    event.assessmentPeriodStart || event.assessmentPeriodEnd
      ? `${formatCalendarDate(event.assessmentPeriodStart, "date-medium")} — ${formatCalendarDate(event.assessmentPeriodEnd, "date-medium")}`
      : "—";

  return (
    <Panel className="p-5">
      <PanelHeader
        title={t`Avaliação de impacto registrada`}
        description={
          <Trans>
            Chegou fora de tolerância na calibração{" "}
            <span className="font-mono tabular-nums">{jobIdentifier}</span> (
            {detectedDate}).
          </Trans>
        }
      />
      <div className="mt-4 space-y-4">
        {meta ? (
          <StatusPill tone={meta.tone}>{i18n._(meta.label)}</StatusPill>
        ) : null}

        {event.assessmentRationale ? (
          <p className="text-muted-foreground text-sm leading-6 text-pretty">
            {event.assessmentRationale}
          </p>
        ) : null}

        <DetailsList>
          <DetailsItem label={t`Período afetado`} mono>
            {period}
          </DetailsItem>
          <DetailsItem label={t`Produto suspeito expedido`}>
            {yesNo(event.assessmentSuspectShipped)}
          </DetailsItem>
          <DetailsItem label={t`Clientes notificados`}>
            {yesNo(event.assessmentCustomerNotified)}
          </DetailsItem>
          <DetailsItem label={t`Registro`} mono>
            {formatInstant(event.assessmentCreatedAt, "date-medium")}
          </DetailsItem>
        </DetailsList>

        <p className="text-muted-foreground text-xs">
          {t`Registrado por ${{ author: event.assessmentBy ?? "—" }} em ${{ date: formatInstant(event.assessmentCreatedAt, "date-medium") }}.`}
        </p>
      </div>
    </Panel>
  );
}
