import { i18n } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  CalibrationCertificateIcon,
  OutOfToleranceIcon,
} from "@calibra-facil/ui/metrology-icons";
import { ClipboardListIcon, ReceiptTextIcon } from "lucide-react";
import { Button } from "@calibra-facil/ui/button";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { formatInstant } from "@calibra-facil/shared/format";

import {
  RecordTimeline,
  type TimelineEvent,
} from "@calibra-facil/ui/record-timeline";
import {
  CopyVerificationLinkButton,
  DownloadCertificateButton,
} from "@/features/certificates/certificate-actions";
import { buildInstrumentTimeline, type Asset } from "./instrument-timeline";
import type {
  InstrumentEvent,
  InstrumentEventKind,
  InstrumentEventLink,
} from "./instrument-timeline";
import {
  TIMELINE_REQUEST_LIMIT,
  type useInstrumentTimelineSources,
} from "./timeline-queries";

const OWNER_LABEL = { you: msg`Você`, lab: msg`Laboratório` } as const;

const KIND_ICON = {
  request: ClipboardListIcon,
  "service-order": ReceiptTextIcon,
  certificate: CalibrationCertificateIcon,
  oot: OutOfToleranceIcon,
  "oot-notice": OutOfToleranceIcon,
} satisfies Record<InstrumentEventKind, unknown>;

function EventLink({
  link,
  children,
}: {
  link: InstrumentEventLink;
  children: ReactNode;
}) {
  const className = "font-mono font-normal whitespace-nowrap hover:underline";
  switch (link.to) {
    case "/requests/$id":
      return (
        <Link to={link.to} params={{ id: link.id }} className={className}>
          {children}
        </Link>
      );
    case "/service-orders/$id":
      return (
        <Link to={link.to} params={{ id: link.id }} className={className}>
          {children}
        </Link>
      );
    case "/certificates/$id":
      return (
        <Link to={link.to} params={{ id: link.id }} className={className}>
          {children}
        </Link>
      );
  }
}

function toTimelineItem(event: InstrumentEvent): TimelineEvent {
  const code = event.code ? (
    event.link ? (
      <EventLink link={event.link}>{event.code}</EventLink>
    ) : (
      <span className="font-mono font-normal whitespace-nowrap">
        {event.code}
      </span>
    )
  ) : null;
  const certificate = event.certificate;
  const Icon = KIND_ICON[event.kind];
  return {
    id: event.id,
    at: event.at,
    timeLabel: formatInstant(event.at, "date-medium"),
    tone: event.tone,
    icon: <Icon />,
    title: (
      <>
        {event.title}
        {code ? <> {code}</> : null}
      </>
    ),
    meta: (
      <span className="flex flex-col gap-1.5">
        <span>
          <span className="text-foreground">
            {i18n._(OWNER_LABEL[event.owner])}
          </span>
          {event.meta ? <> · {event.meta}</> : null}
        </span>
        {certificate ? (
          <span className="-ms-2 flex flex-wrap items-center gap-1">
            {certificate.downloadable ? (
              <DownloadCertificateButton
                id={certificate.id}
                jobId={certificate.jobId}
                size="xs"
                variant="ghost"
                label={t`Baixar PDF`}
              />
            ) : null}
            <CopyVerificationLinkButton
              token={certificate.verificationToken}
              jobId={certificate.jobId}
              size="xs"
              variant="ghost"
            />
          </span>
        ) : null}
      </span>
    ),
  };
}

export function InstrumentTimelineSection({
  asset,
  timeline,
}: {
  asset: Asset;
  timeline: ReturnType<typeof useInstrumentTimelineSources>;
}) {
  const events = buildInstrumentTimeline(timeline.sources).map(toTimelineItem);
  const hiddenCertificates = asset.certificateCount - asset.certificates.length;

  return (
    <section aria-labelledby="instrument-timeline" className="flex flex-col">
      <h2 id="instrument-timeline" className="sr-only">{t`Linha do tempo`}</h2>
      {asset.certificateCount > 0 ? (
        <div className="-mt-2 flex justify-end pb-2">
          <Button
            variant="ghost"
            size="sm"
            render={<Link to="/certificates" search={{ assetId: asset.id }} />}
          >
            {asset.certificateCount === 1
              ? t`Ver o certificado em Documentos`
              : t`Ver os ${{ certificateCount: asset.certificateCount }} certificados em Documentos`}
          </Button>
        </div>
      ) : null}

      {timeline.isError ? (
        <p className="mb-4 text-sm text-muted-foreground">
          {t`Parte do histórico não carregou; a lista pode estar incompleta.`}{" "}
          <button
            type="button"
            onClick={timeline.retry}
            className="font-medium text-link underline-offset-2 hover:underline"
          >{t`Tentar de novo`}</button>
        </p>
      ) : null}

      {events.length > 0 ? (
        <RecordTimeline
          label={t`Linha do tempo do instrumento`}
          title={null}
          entries={events}
        />
      ) : timeline.isLoading ? null : (
        <p className="py-3 text-muted-foreground text-sm">
          {asset.inLab
            ? t`Nada registrado ainda. O certificado aparece aqui quando a calibração for aprovada.`
            : t`Nada registrado ainda. Solicite uma calibração para enviar este instrumento ao laboratório.`}
        </p>
      )}
      {timeline.isLoading ? (
        <div
          role="status"
          aria-label={t`Carregando o histórico`}
          className="mt-4 flex items-start gap-3"
        >
          <Skeleton className="size-7 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5 pt-1">
            <Skeleton className="h-4 w-64 max-w-full" />
            <Skeleton className="h-3 w-40" />
          </div>
        </div>
      ) : null}

      {hiddenCertificates > 0 || timeline.requestsTruncated ? (
        <p className="mt-5 text-xs text-muted-foreground text-pretty">
          {[
            hiddenCertificates > 0
              ? t`Aqui aparecem os ${{ count: asset.certificates.length }} certificados mais recentes; os outros ${hiddenCertificates} estão em Documentos.`
              : null,
            timeline.requestsTruncated
              ? t`Solicitações: só as suas ${TIMELINE_REQUEST_LIMIT} mais recentes entram nesta lista.`
              : null,
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      ) : null}
    </section>
  );
}
