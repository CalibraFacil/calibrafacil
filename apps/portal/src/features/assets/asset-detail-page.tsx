import { Link } from "@tanstack/react-router";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";
import {
  CalibrationCertificateIcon,
  CalibrationIntervalIcon,
  DriftIcon,
  MeasuringInstrumentIcon,
} from "@calibra-facil/ui/metrology-icons";

import { ASSET_STATUS } from "@calibra-facil/schemas/machines";
import { Alert, AlertDescription, AlertTitle } from "@calibra-facil/ui/alert";
import { Button } from "@calibra-facil/ui/button";
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from "@calibra-facil/ui/details-list";
import { EmptyState } from "@calibra-facil/ui/empty";
import { Panel, PanelHeader } from "@calibra-facil/ui/instrument-panel";
import { PageHeader, type PageMetaItem } from "@calibra-facil/ui/page-header";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import { cn } from "@calibra-facil/ui/utils";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { isPortalNotFound } from "@/lib/api-fetch";
import { RecordIconTile } from "@/components/record-icon-tile";
import { StatusPill } from "@/components/status-pill";
import { Timeline } from "@/components/timeline";
import { assetFamilyIcon } from "@/lib/asset-family-icon";
import {
  getCalibrationStatus,
  getInstrumentStatus,
} from "@/lib/calibration-status";
import { DriftChartPanel } from "@/features/reliability/drift-chart-panel";
import { OotAssessmentPanel } from "@/features/reliability/oot-assessment-panel";
import { specificationRows } from "./lib";
import { useAssetDetail, useIntervalInsight } from "./queries";
import { IntervalEditorPanel } from "./interval-editor-panel";
import { IntervalInsightPanel } from "./interval-insight-panel";
import { LegalVerificationPanel } from "./legal-verification-panel";
import type { AssetDetail } from "./types";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";

/**
 * Asset detail. Header: the instrument, its calibration status and the one
 * action a customer takes on it (request a calibration). Main column: what
 * needs width or attention (out-of-tolerance assessment, drift chart, the
 * certificate history); the 22rem rail: the record's facts (Detalhes,
 * Especificações) and the periodicity forms and analysis, narrow by nature.
 */
export function AssetDetailPage({ assetId }: { assetId: string }) {
  const assetQuery = useAssetDetail(assetId);

  if (assetQuery.isLoading) {
    return <AssetDetailSkeleton />;
  }

  const asset = assetQuery.data;

  // Full-page error only when there is nothing to show: a failed background
  // refetch keeps the loaded asset and says so inline (see the notice below).
  if (assetQuery.error && !asset && !isPortalNotFound(assetQuery.error)) {
    return (
      <PortalPage>
        <QueryErrorAlert
          title="Não foi possível carregar o equipamento"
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
          title="Equipamento não encontrado"
          description="Este equipamento não existe ou não está disponível para o seu acesso."
          actions={
            <Button variant="outline" render={<Link to="/assets" />}>
              Ver equipamentos
            </Button>
          }
        />
      </PortalPage>
    );
  }

  const calibration = getInstrumentStatus(asset);
  const dueStatus = getCalibrationStatus(asset.nextCalibrationDate);
  const specifications = specificationRows(
    asset.assetTypeSlug,
    asset.specifications,
    {
      definition: asset.assetTypeDefinition,
      baseMeasurementUnit: asset.baseMeasurementUnit,
    },
  );
  const certificateCount = asset.certificateCount;
  const latestCertificate = asset.certificates[0];

  const meta: Array<PageMetaItem> = [
    { id: "tag", label: <span className="font-mono">{asset.tag}</span> },
    { id: "type", label: asset.assetTypeName },
    asset.nextCalibrationDate
      ? {
          id: "due",
          icon: CalibrationIntervalIcon,
          tone:
            dueStatus.tone === "critical" || dueStatus.tone === "warning"
              ? dueStatus.tone
              : undefined,
          label: `Próxima calibração ${formatCalendarDate(asset.nextCalibrationDate, "date")} · ${dueStatus.description.toLowerCase()}`,
        }
      : { id: "due", label: "Sem próxima calibração definida" },
  ];

  return (
    <PortalPage>
      <PageHeader
        back={{ label: "Equipamentos", render: <Link to="/assets" /> }}
        media={<RecordIconTile icon={assetFamilyIcon(asset.assetTypeSlug)} />}
        title={asset.name}
        titleAdornment={
          <>
            <StatusPill tone={calibration.tone}>{calibration.label}</StatusPill>
            {asset.status !== "ACTIVE" ? (
              <StatusPill tone={ASSET_STATUS.tone(asset.status)}>
                {ASSET_STATUS.label(asset.status)}
              </StatusPill>
            ) : null}
          </>
        }
        meta={meta}
        actions={
          certificateCount > 0
            ? [
                {
                  label:
                    certificateCount === 1
                      ? "Ver certificado"
                      : `Ver ${certificateCount} certificados`,
                  icon: CalibrationCertificateIcon,
                  render:
                    latestCertificate && certificateCount === 1 ? (
                      <Link
                        to="/certificates/$id"
                        params={{ id: latestCertificate.jobId }}
                      />
                    ) : (
                      <Link to="/certificates" search={{ assetId: asset.id }} />
                    ),
                },
              ]
            : undefined
        }
        primaryAction={
          <Button
            render={
              <Link to="/requests/new" search={{ assetIds: [asset.id] }} />
            }
          >
            <HugeiconsIcon icon={Add01Icon} />
            Solicitar calibração
          </Button>
        }
      />
      {assetQuery.error ? (
        <RefetchErrorAlert
          onRetry={() => void assetQuery.refetch()}
          retrying={assetQuery.isFetching}
        />
      ) : null}

      {/* The status pill only answers "am I due?"; a drifting instrument is
          flagged here, above the fold, even when it is in date. */}
      <DriftAttentionStrip assetId={asset.id} />

      {/* min-w-0 on the columns: a grid item's implicit min-width is
          min-content, and the recharts SVG carries a fixed pixel width once
          measured — without min-w-0 one wide measurement ratchets the column
          past the viewport and it can never shrink back. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Out-of-tolerance impact assessment (ISO 9001 §7.1.5.2) */}
          <OotAssessmentPanel assetId={asset.id} />

          <CalibrationHistoryPanel asset={asset} />

          {/* Periodicity: the customer-owned interval (track 1) next to the
              read-only analysis that feeds it; the legal-metrology period
              (track 2, regulation-fixed) only renders for regulated assets. */}
          <div className="grid min-w-0 gap-6 xl:grid-cols-2 xl:items-start">
            <IntervalEditorPanel asset={asset} />
            <IntervalInsightPanel
              assetId={asset.id}
              currentIntervalMonths={asset.calibrationIntervalMonths}
            />
          </div>
          <LegalVerificationPanel asset={asset} />

          {/* Per-point as-found drift chart (ILAC-G24 Method 2) — width-hungry */}
          <DriftChartPanel assetId={asset.id} />

          {asset.comments ? (
            <Panel className="p-5">
              <PanelHeader title="Observações" />
              <p className="mt-3 text-sm leading-6 text-muted-foreground text-pretty">
                {asset.comments}
              </p>
            </Panel>
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title="Detalhes">
            <DetailsList>
              <DetailsItem label="Fabricante">
                {asset.manufacturer?.trim() || null}
              </DetailsItem>
              <DetailsItem label="Modelo">
                {asset.model?.trim() || null}
              </DetailsItem>
              <DetailsItem label="Nº de série" mono>
                {asset.serialNumber.trim() || null}
              </DetailsItem>
              <DetailsItem label="Tag" mono>
                {asset.tag.trim() || null}
              </DetailsItem>
              <DetailsItem label="Empresa">
                {asset.customerName.trim() || null}
              </DetailsItem>
              <DetailsItem label="Situação">
                {ASSET_STATUS.label(asset.status)}
              </DetailsItem>
              <DetailsItem label="Última calibração">
                {asset.lastCalibrationDate || latestCertificate ? (
                  <span className="flex flex-col">
                    {asset.lastCalibrationDate ? (
                      <span className="tabular-nums">
                        {formatCalendarDate(asset.lastCalibrationDate, "date")}
                      </span>
                    ) : null}
                    {latestCertificate ? (
                      <Link
                        to="/certificates/$id"
                        params={{ id: latestCertificate.jobId }}
                        className="font-mono text-xs text-primary underline-offset-2 hover:underline"
                      >
                        {latestCertificate.jobId}
                      </Link>
                    ) : null}
                  </span>
                ) : null}
              </DetailsItem>
              <DetailsItem label="Próxima calibração">
                {asset.nextCalibrationDate ? (
                  <span
                    className={cn(
                      "tabular-nums",
                      dueStatus.tone === "critical" ||
                        dueStatus.tone === "warning"
                        ? STATUS_TONE[dueStatus.tone].text
                        : undefined,
                    )}
                  >
                    {formatCalendarDate(asset.nextCalibrationDate, "date")}
                  </span>
                ) : null}
              </DetailsItem>
              <DetailsItem label="Atualizado em">
                <span className="tabular-nums">
                  {formatInstant(asset.updatedAt, "date")}
                </span>
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          {/* Specifications — only when there is something to show */}
          {specifications.length > 0 ? (
            <DetailsSection title="Especificações">
              <DetailsList>
                {specifications.map((row) => (
                  <DetailsItem key={row.key} label={row.label} mono>
                    {row.value}
                  </DetailsItem>
                ))}
              </DetailsList>
            </DetailsSection>
          ) : null}
        </aside>
      </div>
    </PortalPage>
  );
}

/**
 * Shown only when the reliability engine classifies the asset as DRIFTING —
 * the one place the page says "attention" above the fold, resolving the
 * contradiction of a green "Em dia" hero over a drifting instrument.
 */
function DriftAttentionStrip({ assetId }: { assetId: number }) {
  const insight = useIntervalInsight(assetId).data;
  if (!insight || insight.classification !== "DRIFTING") return null;

  const recommendation = insight.recommendation;
  const suggestion =
    recommendation && recommendation.action === "shorten"
      ? ` Sugestão do motor: encurtar a periodicidade para ${recommendation.proposedIntervalMonths} ${recommendation.proposedIntervalMonths === 1 ? "mês" : "meses"}.`
      : "";

  return (
    <Alert variant="warning">
      <HugeiconsIcon icon={DriftIcon} />
      <AlertTitle>Deriva detectada no histórico de calibração</AlertTitle>
      <AlertDescription>
        A análise de confiabilidade indica tendência estatisticamente
        significativa em direção ao limite de tolerância, mesmo com a calibração
        dentro do prazo.{suggestion} Veja o gráfico de deriva e a análise de
        periodicidade abaixo.
      </AlertDescription>
    </Alert>
  );
}

function CalibrationHistoryPanel({ asset }: { asset: AssetDetail }) {
  const certificateCount = asset.certificateCount;
  return (
    <Panel className="p-5">
      <PanelHeader
        title="Histórico de calibrações"
        description="Certificados aprovados, do mais recente ao mais antigo."
        action={
          certificateCount > asset.certificates.length ? (
            <Button
              variant="ghost"
              size="sm"
              render={
                <Link to="/certificates" search={{ assetId: asset.id }} />
              }
            >
              Ver todos ({certificateCount})
            </Button>
          ) : undefined
        }
      />
      <div className="mt-4">
        {asset.certificates.length > 0 ? (
          <Timeline
            items={asset.certificates.map((certificate) => ({
              title: (
                <Link
                  to="/certificates/$id"
                  params={{ id: certificate.jobId }}
                  className="font-mono hover:underline"
                >
                  {certificate.jobId}
                </Link>
              ),
              description: certificate.serviceName,
              // The approval date, named as such: the rail's "Última
              // calibração" is the day the work was performed.
              meta: `Emitido em ${formatInstant(certificate.approvedAt, "date-medium")}`,
              state: "done",
              tone: "ok",
              icon: CalibrationCertificateIcon,
            }))}
          />
        ) : (
          <EmptyState
            size="sm"
            icon={CalibrationCertificateIcon}
            title="Nenhum certificado ainda"
            description={
              asset.inLab
                ? "O certificado aparece aqui quando a calibração for aprovada."
                : "Solicite uma calibração para enviar este equipamento ao laboratório."
            }
          />
        )}
      </div>
    </Panel>
  );
}

function AssetDetailSkeleton() {
  return (
    <PortalPage aria-busy="true">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-28" />
        <div className="flex items-start gap-3">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-7 w-80 max-w-full" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Skeleton className="h-56 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Skeleton className="h-96 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      </div>
    </PortalPage>
  );
}
