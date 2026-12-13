import { t } from "@lingui/core/macro";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { MeasuringInstrumentIcon } from "@calibra-facil/ui/metrology-icons";

import { ASSET_STATUS } from "@calibra-facil/schemas/machines";
import { Button } from "@calibra-facil/ui/button";
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from "@calibra-facil/ui/details-list";
import { EmptyState } from "@calibra-facil/ui/empty";
import { PageHeader, PageTabs } from "@calibra-facil/ui/page-header";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import { cn } from "@calibra-facil/ui/utils";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { isPortalNotFound } from "@/lib/api-fetch";
import { StatusPill } from "@/components/status-pill";
import {
  getCalibrationStatus,
  getInstrumentStatus,
} from "@/lib/calibration-status";
import { DriftChartPanel } from "@/features/reliability/drift-chart-panel";
import { OotAssessmentPanel } from "@/features/reliability/oot-assessment-panel";
import { useCertificateDetail } from "@/features/certificates/queries";
import { summarizeConformity } from "@/features/certificates/verdict";
import { specificationRows } from "./lib";
import { useAssetDetail, useIntervalInsight } from "./queries";
import { IntervalEditorPanel } from "./interval-editor-panel";
import { IntervalInsightPanel } from "./interval-insight-panel";
import { LegalVerificationPanel } from "./legal-verification-panel";
import { instrumentNextAction } from "./instrument-timeline";
import { InstrumentTimelineSection } from "./instrument-timeline-section";
import { NextActionCard, OOT_ASSESSMENT_ANCHOR } from "./next-action-card";
import { useInstrumentTimelineSources } from "./timeline-queries";
import type { AssetDetail, AssetDetailTab } from "./types";

/**
 * The instrument page (spec §3.9, record direction B). One-line header (name,
 * tag, the calibration status); the evidence on the left, a time-ordered
 * timeline of every event the portal knows about this instrument; the rail on
 * the right holds the one thing the instrument waits on (with its button) and
 * the instrument's properties. Each fact has one home: the dates live in the
 * properties, the events in the timeline.
 *
 * The two other views are the ones a customer never needs together with the
 * timeline: the calibration interval (track 1, the customer's to set, and the
 * legal-metrology period) and the as-found drift analysis.
 */
export function AssetDetailPage({
  assetId,
  tab = "timeline",
}: {
  assetId: string;
  tab?: AssetDetailTab;
}) {
  const assetQuery = useAssetDetail(assetId);

  if (assetQuery.isLoading) {
    return <AssetDetailSkeleton />;
  }

  const asset = assetQuery.data;

  // Full-page error only when there is nothing to show: a failed background
  // refetch keeps the loaded asset and says so inline.
  if (assetQuery.error && !asset && !isPortalNotFound(assetQuery.error)) {
    return (
      <PortalPage>
        <QueryErrorAlert
          title={t`Não foi possível carregar o instrumento`}
          onRetry={() => void assetQuery.refetch()}
          retrying={assetQuery.isFetching}
        />
      </PortalPage>
    );
  }

  if (!asset) {
    return (
      <PortalPage>
        <EmptyState
          icon={MeasuringInstrumentIcon}
          titleAs="h2"
          title={t`Instrumento não encontrado`}
          description={t`Este instrumento não existe ou não está disponível para o seu acesso.`}
          actions={
            <Button
              variant="outline"
              render={<Link to="/assets" />}
            >{t`Ver instrumentos`}</Button>
          }
        />
      </PortalPage>
    );
  }

  return (
    <InstrumentRecord
      asset={asset}
      tab={tab}
      notice={
        assetQuery.error ? (
          <RefetchErrorAlert
            onRetry={() => void assetQuery.refetch()}
            retrying={assetQuery.isFetching}
          />
        ) : null
      }
    />
  );
}

function InstrumentRecord({
  asset,
  tab,
  notice,
}: {
  asset: AssetDetail;
  tab: AssetDetailTab;
  notice: ReactNode;
}) {
  const calibration = getInstrumentStatus(asset);
  const timeline = useInstrumentTimelineSources(asset);
  const insight = useIntervalInsight(asset.id).data;
  const drifting = insight?.classification === "DRIFTING";

  // The rail waits for the sources that can change the action (out-of-
  // tolerance notices and events, the instrument's orders); requests cannot.
  const action = timeline.actionReady
    ? instrumentNextAction(timeline.sources)
    : null;

  const tabLink = (value: AssetDetailTab) => (
    <Link
      to="/assets/$id"
      params={{ id: asset.publicId }}
      search={value === "timeline" ? {} : { tab: value }}
      replace
    />
  );

  return (
    <PortalPage>
      <PageHeader
        back={{ label: t`Instrumentos`, render: <Link to="/assets" /> }}
        title={asset.name}
        titleAdornment={
          <>
            <span className="font-mono text-base font-normal text-muted-foreground">
              {asset.tag}
            </span>
            <StatusPill tone={calibration.tone}>{calibration.label}</StatusPill>
          </>
        }
        tabs={
          <PageTabs
            value={tab}
            aria-label={t`Visões do instrumento`}
            items={[
              {
                value: "timeline",
                label: t`Linha do tempo`,
                render: tabLink("timeline"),
              },
              {
                value: "interval",
                label: t`Periodicidade`,
                render: tabLink("interval"),
              },
              {
                value: "drift",
                label: t`Deriva`,
                render: tabLink("drift"),
              },
            ]}
          />
        }
      />
      {notice}

      {/* Phone: the action first, then the evidence, then the properties.
          From lg: evidence left; action and properties in the right rail.
          min-w-0: the drift chart's measured SVG must not widen the column. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          <NextActionCard
            asset={asset}
            action={action}
            drifting={drifting && tab !== "drift"}
            driftHref={tabLink("drift")}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {tab === "timeline" ? (
            <>
              {/* An open impact assessment is the instrument's focus. */}
              <div
                id={OOT_ASSESSMENT_ANCHOR}
                className="flex scroll-mt-20 flex-col gap-6 empty:hidden"
              >
                <OotAssessmentPanel assetId={asset.id} openOnly />
              </div>
              <InstrumentTimelineSection asset={asset} timeline={timeline} />
            </>
          ) : null}
          {tab === "interval" ? (
            <>
              <IntervalEditorPanel asset={asset} />
              <IntervalInsightPanel
                assetId={asset.id}
                currentIntervalMonths={asset.calibrationIntervalMonths}
              />
              <LegalVerificationPanel asset={asset} />
            </>
          ) : null}
          {tab === "drift" ? <DriftChartPanel assetId={asset.id} /> : null}
        </div>

        <div className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-start-2">
          <InstrumentProperties asset={asset} />
        </div>
      </div>
    </PortalPage>
  );
}

/** The latest certificate's verdict, read from its detail. */
function LastResult({ jobId }: { jobId: string }) {
  const certificate = useCertificateDetail(jobId);
  if (certificate.isPending) return <Skeleton className="h-4 w-20" />;
  if (!certificate.data) return null;
  const conformity = summarizeConformity(certificate.data.verdict);
  return (
    <span
      className={cn(
        conformity.declared && conformity.tone !== "ok"
          ? STATUS_TONE[conformity.tone].text
          : undefined,
      )}
    >
      {conformity.shortLabel}
      {conformity.pointsHint ? (
        <span className="text-muted-foreground tabular-nums">
          {" "}
          · {conformity.pointsHint}
        </span>
      ) : null}
    </span>
  );
}

function InstrumentProperties({ asset }: { asset: AssetDetail }) {
  const dueStatus = getCalibrationStatus(asset.nextCalibrationDate);
  const specifications = specificationRows(
    asset.assetTypeSlug,
    asset.specifications,
    {
      definition: asset.assetTypeDefinition,
      baseMeasurementUnit: asset.baseMeasurementUnit,
    },
  );
  const latestCertificate = asset.certificates[0];
  const makeModel = [asset.manufacturer?.trim(), asset.model?.trim()]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <DetailsSection title={t`Propriedades`}>
        <DetailsList>
          <DetailsItem label={t`Tipo`}>{asset.assetTypeName}</DetailsItem>
          <DetailsItem label={t`Fabricante e modelo`}>
            {makeModel || null}
          </DetailsItem>
          <DetailsItem label={t`Nº de série`} mono>
            {asset.serialNumber.trim() || null}
          </DetailsItem>
          {specifications.map((row) => (
            <DetailsItem key={row.key} label={row.label} mono>
              {row.value}
            </DetailsItem>
          ))}
          <DetailsItem label={t`Última calibração`}>
            {asset.lastCalibrationDate ? (
              <span className="tabular-nums">
                {formatCalendarDate(asset.lastCalibrationDate, "date")}
              </span>
            ) : null}
          </DetailsItem>
          <DetailsItem label={t`Próxima calibração`}>
            {asset.nextCalibrationDate ? (
              <span
                className={cn(
                  "tabular-nums",
                  dueStatus.tone === "critical" || dueStatus.tone === "warning"
                    ? STATUS_TONE[dueStatus.tone].text
                    : undefined,
                )}
              >
                {formatCalendarDate(asset.nextCalibrationDate, "date")}
              </span>
            ) : null}
          </DetailsItem>
          <DetailsItem label={t`Último resultado`}>
            {latestCertificate ? (
              <LastResult jobId={latestCertificate.jobId} />
            ) : null}
          </DetailsItem>
          <DetailsItem label={t`Periodicidade`}>
            {asset.calibrationIntervalMonths
              ? `${asset.calibrationIntervalMonths} ${asset.calibrationIntervalMonths === 1 ? t`mês` : "meses"}`
              : null}
          </DetailsItem>
          {asset.status !== "ACTIVE" ? (
            <DetailsItem label={t`Situação`}>
              {ASSET_STATUS.label(asset.status)}
            </DetailsItem>
          ) : null}
          <DetailsItem label={t`Empresa`}>
            {asset.customerName.trim() || null}
          </DetailsItem>
          <DetailsItem label={t`Atualizado em`}>
            <span className="tabular-nums">
              {formatInstant(asset.updatedAt, "date")}
            </span>
          </DetailsItem>
        </DetailsList>
      </DetailsSection>

      {asset.comments ? (
        <DetailsSection title={t`Observações`}>
          <p className="px-0.5 text-sm leading-6 text-muted-foreground text-pretty">
            {asset.comments}
          </p>
        </DetailsSection>
      ) : null}
    </>
  );
}

function AssetDetailSkeleton() {
  return (
    <PortalPage aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-7 w-96 max-w-full" />
        <Skeleton className="h-9 w-80 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Skeleton className="h-36 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </div>
    </PortalPage>
  );
}
