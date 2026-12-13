import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { Suspense, lazy, useState, type ReactNode } from "react";
import { toast } from "@calibra-facil/ui/toast-facade";
import {
  CalendarDaysIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  DownloadIcon,
  MailIcon,
  PhoneIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
} from "lucide-react";
import {
  DecisionRuleIcon,
  InToleranceIcon,
  OutOfToleranceIcon,
  ReferenceStandardIcon,
} from "@calibra-facil/ui/metrology-icons";

import { cn } from "@calibra-facil/ui/utils";
import { Button } from "@calibra-facil/ui/button";
import { Spinner } from "@calibra-facil/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@calibra-facil/ui/tooltip";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@calibra-facil/ui/collapsible";
import { Alert, AlertDescription, AlertTitle } from "@calibra-facil/ui/alert";
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from "@calibra-facil/ui/details-list";
import {
  Panel,
  PanelHeader,
  type SignalTone,
} from "@calibra-facil/ui/instrument-panel";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { Card, CardPanel } from "@calibra-facil/ui/card";
import { AccreditationSeal } from "@calibra-facil/ui/accreditation-seal";
import { PortalPage } from "@/components/portal-page";
import { StatusPill } from "@/components/status-pill";
import { CertificateLifecyclePill } from "@/components/certificate-lifecycle-pill";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import type { PortalCertificateDetail } from "@calibra-facil/contracts/portal-client";
import {
  useSignatureVerdict,
  type SignatureVerdictOverall,
} from "@/features/verification/queries";
import {
  buildScalarResults,
  describeDueDate,
  summarizeConformity,
  type InstrumentNextCalibration,
} from "@/features/certificates/verdict";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";
import { portalApi } from "@/lib/portal-api";
import {
  CopyVerificationLinkButton,
  useCertificateDownload,
} from "./certificate-actions";

/**
 * Amendment chain info (ISO/IEC 17025 §7.8.8) attached by
 * GET /api/portal/certificates/:id. Neighbour links are only present once the
 * neighbour is itself an issued, portal-visible certificate.
 */
export type CertificateAmendment = NonNullable<
  PortalCertificateDetail["amendment"]
>;

/** The certificate the API sends (contract type). */
export type Certificate = PortalCertificateDetail;

async function downloadFromUrl(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

const OVERALL_TONE: Record<SignatureVerdictOverall, SignalTone> = {
  VALID: "ok",
  ALTERED: "critical",
  UNSIGNED: "neutral",
  REVOKED: "critical",
  UNVERIFIABLE: "warning",
};

const OVERALL_STRIP_LABEL: Record<SignatureVerdictOverall, MessageDescriptor> =
  {
    VALID: msg`Assinatura íntegra`,
    ALTERED: msg`Documento alterado`,
    UNSIGNED: msg`Sem assinatura`,
    REVOKED: msg`Certificado revogado`,
    UNVERIFIABLE: msg`Não confirmada`,
  };

/** A subtle vertical divider between inline strip items. */
function StripSep() {
  return <span aria-hidden className="bg-foreground/15 h-3 w-px shrink-0" />;
}

/**
 * One inline integrity check: a tiny tone-colored glyph + short label. The check
 * names are cryptographic jargon for a customer, so each carries an optional
 * plain-language tooltip (hover/keyboard-focus, no extra space in the strip).
 */
function CheckItem({
  label,
  state,
  falseTone = "critical",
  hint,
}: {
  label: string;
  state: boolean | null;
  falseTone?: SignalTone;
  hint?: string;
}) {
  const tone: SignalTone =
    state === null ? "neutral" : state ? "ok" : falseTone;
  const Icon =
    state === null ? undefined : state ? CircleCheckIcon : TriangleAlertIcon;
  const inner = (
    <>
      {Icon ? (
        <Icon className="size-3.5" />
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
      {label}
    </>
  );
  const className = cn(
    "inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap",
    STATUS_TONE[tone].text,
    hint && "cursor-help",
  );
  if (!hint) {
    return <span className={className}>{inner}</span>;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={<span className={className} />}>
        {inner}
      </TooltipTrigger>
      <TooltipContent className="max-w-xs leading-relaxed">
        {hint}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Authenticity status strip — a slim, Vercel-style status bar for the ICP-Brasil
 * signature verdict, fetched from the public verification endpoint by token.
 * One line, not a tile grid.
 */
function SignatureStrip({ token }: { token: string }) {
  const query = useSignatureVerdict(token, true);
  const data = query.data;

  let body: ReactNode;
  if (query.isPending) {
    body = (
      <span className="text-muted-foreground flex items-center gap-2 text-sm">
        <Spinner className="size-3.5" />
        {t`Verificando assinatura…`}
      </span>
    );
  } else if (query.isError) {
    body = (
      <span className="text-muted-foreground text-sm">{t`Não foi possível conferir a assinatura agora. O link de verificação continua valendo.`}</span>
    );
  } else if (!data || !data.signed || !data.verdict) {
    body = (
      <span className="text-muted-foreground text-sm">{t`Este PDF não tem assinatura digital. Para conferir que é autêntico, use o link de verificação.`}</span>
    );
  } else {
    const verdict = data.verdict;
    const tone = OVERALL_TONE[verdict.overall];
    body = (
      <>
        <span
          className={cn(
            "flex shrink-0 items-center gap-1.5 text-sm font-medium",
            STATUS_TONE[tone].text,
          )}
        >
          <span
            className={cn(
              "size-2 shrink-0 rounded-full",
              STATUS_TONE[tone].dot,
            )}
          />
          {i18n._(OVERALL_STRIP_LABEL[verdict.overall])}
        </span>
        {verdict.signer.commonName ? (
          <span className="text-muted-foreground max-w-[16rem] truncate text-xs">
            {t`por ${{ signer: verdict.signer.commonName }}`}
          </span>
        ) : null}
        <StripSep />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <CheckItem
            label={t`Conteúdo`}
            state={verdict.hashMatch}
            hint={t`O conteúdo do certificado não foi alterado depois de assinado.`}
          />
          <CheckItem
            label={t`Assinatura`}
            state={verdict.signatureCryptographicallyValid}
            hint={t`A assinatura digital é válida e foi conferida criptograficamente.`}
          />
          <CheckItem
            label={t`ICP-Brasil`}
            state={verdict.signerChainsToIcpRoot}
            falseTone="warning"
            hint={t`Assinado com certificado ICP-Brasil — a infraestrutura oficial de chaves públicas do Brasil.`}
          />
          <CheckItem
            label={t`Validade`}
            state={verdict.certNotExpiredAtCheckDate}
            falseTone="warning"
            hint={t`O certificado de assinatura estava válido na data em que o documento foi assinado.`}
          />
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-7 shrink-0 px-2 text-xs"
          render={<Link to="/v/$token" params={{ token }} />}
        >
          {t`Abrir verificação`}
          <ChevronRightIcon className="size-3.5" />
        </Button>
      </>
    );
  }

  return (
    <Panel className="px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-sm">
          <ShieldCheckIcon className="size-4" />
          {t`Autenticidade`}
        </span>
        {body}
      </div>
    </Panel>
  );
}

/**
 * Amendment banner (ISO/IEC 17025 §7.8.8) — a superseded certificate must be
 * unmistakably flagged, and a retificação must reference the original it
 * replaces (with the reason for the change).
 */
function AmendmentNotice({ amendment }: { amendment: CertificateAmendment }) {
  if (amendment.isSuperseded) {
    const replacement = amendment.supersededBy;
    const replacementJobId = replacement?.jobId;
    const numberSuffix = replacement?.amendmentNumber
      ? t` nº ${{ number: replacement.amendmentNumber }}`
      : "";
    const dateSuffix = amendment.supersededAt
      ? t` em ${{ date: formatInstant(amendment.supersededAt, "date-medium") }}`
      : "";
    return (
      <Alert variant="warning">
        <TriangleAlertIcon />
        <AlertTitle>{t`Certificado substituído`}</AlertTitle>
        <AlertDescription>
          <p>
            {replacement ? (
              <Trans>
                Este certificado foi substituído pela retificação{numberSuffix}{" "}
                (
                <span className="font-mono tabular-nums">
                  {replacementJobId}
                </span>
                ){dateSuffix}. Não o utilize como referência.
              </Trans>
            ) : (
              <Trans>
                Este certificado foi substituído por uma nova emissão, que será
                disponibilizada no portal assim que concluída{dateSuffix}. Não o
                utilize como referência.
              </Trans>
            )}
          </p>
          {amendment.amendmentReason ? (
            <p className="mt-1">
              {t`Motivo:`} {amendment.amendmentReason}
            </p>
          ) : null}
        </AlertDescription>
      </Alert>
    );
  }

  if (amendment.isAmendment) {
    const original = amendment.supersedes;
    const originalJobId = original?.jobId;
    return (
      <Alert variant="info">
        <ShieldCheckIcon />
        <AlertTitle>
          {amendment.amendmentNumber
            ? t`Retificação nº ${{ number: amendment.amendmentNumber }}`
            : t`Retificação`}
        </AlertTitle>
        <AlertDescription>
          <p>
            {original ? (
              <Trans>
                Substitui o certificado{" "}
                <span className="font-mono tabular-nums">{originalJobId}</span>.
              </Trans>
            ) : (
              <>{t`Substitui uma emissão anterior deste certificado.`}</>
            )}
          </p>
          {amendment.amendmentReason ? (
            <p className="mt-1">
              {t`Motivo:`} {amendment.amendmentReason}
            </p>
          ) : null}
          {original ? (
            <Link
              to="/certificates/$id"
              params={{ id: original.jobId }}
              className="mt-2 inline-flex items-center gap-1 font-medium underline underline-offset-2"
            >
              {t`Ver certificado substituído`}
              <ChevronRightIcon className="size-3.5" />
            </Link>
          ) : null}
        </AlertDescription>
      </Alert>
    );
  }

  return null;
}

/**
 * Compact emission-chain timeline, shown when a certificate was re-amended
 * (chain longer than original + one retificação).
 */
function AmendmentChainTimeline({
  chain,
  viewedId,
}: {
  chain: CertificateAmendment["chain"];
  viewedId: number;
}) {
  return (
    <Panel className="p-5">
      <PanelHeader
        title={t`Histórico de emissões`}
        description={t`Cadeia de retificações deste certificado, da emissão original à versão vigente.`}
      />
      <ol className="mt-4">
        {chain.map((member, index) => {
          const tone: SignalTone = member.isCurrent ? "ok" : "neutral";
          const isViewed = member.id === viewedId;
          return (
            <li key={member.id} className="relative flex gap-3 pb-4 last:pb-0">
              {index < chain.length - 1 ? (
                <span
                  aria-hidden
                  className="bg-foreground/15 absolute top-4 left-[5px] h-full w-px"
                />
              ) : null}
              <span
                aria-hidden
                className={cn(
                  "relative mt-1.5 size-[11px] shrink-0 rounded-full",
                  STATUS_TONE[tone].dot,
                )}
              />
              <div className="min-w-0 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  {isViewed ? (
                    <span className="font-mono font-medium tabular-nums">
                      {member.jobId}
                    </span>
                  ) : (
                    <Link
                      to="/certificates/$id"
                      params={{ id: member.jobId }}
                      className="font-mono tabular-nums underline underline-offset-2"
                    >
                      {member.jobId}
                    </Link>
                  )}
                  <CertificateLifecyclePill
                    status={member.isCurrent ? "ISSUED" : "SUPERSEDED"}
                    size="sm"
                    dot={member.isCurrent}
                  />
                </p>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  {[
                    member.amendmentNumber
                      ? t`Retificação nº ${{ amendmentNumber: member.amendmentNumber }}`
                      : t`Emissão original`,
                    member.approvedAt
                      ? t`aprovado em ${{ date: formatInstant(member.approvedAt, "date-medium") }}`
                      : null,
                    isViewed ? t`este certificado` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

const CertificatePdfPreview = lazy(() =>
  import("./certificate-pdf-preview").then((module) => ({
    default: module.CertificatePdfPreview,
  })),
);

/**
 * Presentational certificate detail. The route adapter fetches the certificate
 * and passes it in.
 *
 * Reading order: a withdrawal or supersession notice first (§7.10, §7.8.8),
 * then a one-line header (the number, its lifecycle when it is not in force,
 * the instrument and the issue date). The evidence on the left: the result
 * (the verdict a customer opens it for), the authenticity check, the
 * traceability. The rail on the right: the document itself (a pdf.js preview,
 * loaded on demand) with the download and the verification link, then the
 * properties. Each fact has one home.
 */
export function CertificateDetailView({
  certificate,
  nextCalibration = null,
  notice = null,
}: {
  certificate: Certificate;
  /**
   * The instrument's next calibration (see `instrumentNextCalibration`); null
   * hides it. Never derived from `certificate.dueDate`, which is the lab's
   * job deadline.
   */
  nextCalibration?: InstrumentNextCalibration | null;
  /** Page-level notice right under the header (a failed refetch). */
  notice?: ReactNode;
}) {
  const { download, isDownloading } = useCertificateDownload(certificate.jobId);
  const [downloadingStandardId, setDownloadingStandardId] = useState<
    number | null
  >(null);
  const [techOpen, setTechOpen] = useState(false);

  const referenceStandards = certificate.referenceStandards ?? [];
  const isPaymentPending = certificate.releaseStatus === "PAYMENT_PENDING";
  const canDownload = Boolean(certificate.certificateUrl);

  const handleStandardCertificateDownload = async (standardId: number) => {
    if (downloadingStandardId) return;
    setDownloadingStandardId(standardId);
    try {
      const { url, filename } =
        await portalApi.certificates.referenceStandardDownload({
          params: { id: certificate.jobId, standardId },
        });
      await downloadFromUrl(url, filename);
    } catch {
      toast.error(t`Não foi possível baixar o certificado do padrão`);
    } finally {
      setDownloadingStandardId(null);
    }
  };

  // Customer-facing: just the method name — the internal "vX.Y" revision is
  // engineering detail that lives on the PDF, not the portal summary.
  const method = certificate.methodSnapshot?.methodName || null;

  const verdict = certificate.verdict ?? null;
  const accredited = certificate.accreditation?.accredited ?? false;
  const accreditedByCgcre =
    !certificate.accreditation?.bodyCode ||
    certificate.accreditation.bodyCode === "cgcre";
  const scalarResults = buildScalarResults(
    certificate.methodSnapshot,
    certificate.results,
  );
  const conformity = summarizeConformity(verdict);
  const ConformityIcon = !conformity.declared
    ? DecisionRuleIcon
    : verdict?.conformity === "NON_CONFORMING"
      ? OutOfToleranceIcon
      : InToleranceIcon;
  const amendment = certificate.amendment ?? null;
  // A withdrawn or superseded certificate is kept for the record, but nothing
  // on the page may invite the customer to rely on it: the download steps
  // down to a labelled secondary, and the next-calibration date and the
  // scheduling shortcut (which read as "this is your valid calibration")
  // disappear. A superseded one leads to the version in force instead.
  const isWithdrawn = certificate.certificateStatus === "WITHDRAWN";
  const isSuperseded = !isWithdrawn && Boolean(amendment?.isSuperseded);
  const replacement = isSuperseded ? (amendment?.supersededBy ?? null) : null;
  const isInForce = !isWithdrawn && !isSuperseded;
  const withdrawnSuffix = certificate.withdrawnAt
    ? t` em ${{ date: formatInstant(certificate.withdrawnAt, "date-medium") }}`
    : "";
  const downloadLabel = isWithdrawn
    ? t`Baixar PDF (retirado)`
    : isSuperseded
      ? t`Baixar PDF (substituído)`
      : t`Baixar PDF`;
  const dueState =
    isInForce && nextCalibration?.state === "ready"
      ? describeDueDate(nextCalibration.date)
      : null;

  const resultSentence = !conformity.declared
    ? t`O certificado registra os valores medidos e a incerteza, sem declarar se o instrumento atende a uma tolerância.`
    : verdict && verdict.pointsTotal > 0
      ? verdict.conformity === "CONFORMING"
        ? t`Todos os ${{ pointsTotal: verdict.pointsTotal }} pontos avaliados estão dentro da tolerância.`
        : t`${{ pointsWithin: verdict.pointsWithin }} de ${{ pointsTotal: verdict.pointsTotal }} pontos dentro da tolerância.`
      : t`Calibração aprovada e registrada como documento de qualidade.`;

  return (
    <PortalPage>
      {/* §7.10 — a withdrawn certificate must not be relied on. */}
      {isWithdrawn ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>{t`Certificado retirado`}</AlertTitle>
          <AlertDescription>
            <p>
              {t`Este certificado foi retirado pelo laboratório emissor${withdrawnSuffix}. Não o utilize como referência; em caso de dúvida, contate o laboratório.`}
            </p>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* §7.8.8 — supersession / retificação must be the first thing read. */}
      {amendment && (amendment.isSuperseded || amendment.isAmendment) ? (
        <AmendmentNotice amendment={amendment} />
      ) : null}

      <PageHeader
        back={{ label: t`Documentos`, render: <Link to="/certificates" /> }}
        media={
          // The seal only for Cgcre: another body has no artwork, and its
          // name and number are in the details below.
          accredited && accreditedByCgcre ? (
            <span title={t`Calibração acreditada ABNT NBR ISO/IEC 17025`}>
              <AccreditationSeal
                accreditationNumber={certificate.accreditation?.number ?? null}
                width={40}
              />
            </span>
          ) : undefined
        }
        title={<span className="font-mono">{certificate.jobId}</span>}
        titleAdornment={
          isWithdrawn ? (
            <CertificateLifecyclePill status="WITHDRAWN" />
          ) : amendment?.isSuperseded ? (
            <CertificateLifecyclePill status="SUPERSEDED" />
          ) : amendment?.isAmendment ? (
            <StatusPill tone="info">
              {t`Retificação nº ${{ number: amendment.amendmentNumber ?? 1 }}`}
            </StatusPill>
          ) : null
        }
        meta={[
          { id: "asset", label: certificate.assetName },
          {
            id: "approved",
            label: t`Emitido em ${{ date: formatInstant(certificate.approvedAt, "date") }}`,
          },
          { id: "lab", label: t`por ${{ labName: certificate.labName }}` },
        ]}
      />

      {notice}

      {/* Phone: the document first, then the evidence, then the properties.
          From lg: evidence left, document and properties in the rail. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          <Card size="sm">
            <CardPanel className="flex flex-col gap-3">
              {canDownload ? (
                <Suspense
                  fallback={
                    <Skeleton className="aspect-[210/297] w-full rounded-lg" />
                  }
                >
                  <CertificatePdfPreview
                    jobId={certificate.jobId}
                    onDownload={() => void download()}
                  />
                </Suspense>
              ) : (
                <p className="text-sm text-muted-foreground text-pretty">
                  {isPaymentPending
                    ? t`O PDF é liberado depois da confirmação do pagamento junto ao laboratório. O certificado já está aprovado e válido.`
                    : t`O PDF está sendo gerado e aparece aqui em instantes.`}
                </p>
              )}
              <Button
                variant={isInForce && !replacement ? "default" : "outline"}
                className="w-full"
                onClick={() => void download()}
                disabled={!canDownload}
                loading={isDownloading}
              >
                <DownloadIcon />
                {downloadLabel}
              </Button>
              {replacement ? (
                <Button
                  className="w-full"
                  render={
                    <Link
                      to="/certificates/$id"
                      params={{ id: replacement.jobId }}
                    />
                  }
                >
                  {t`Ver versão vigente`}
                  <ChevronRightIcon />
                </Button>
              ) : null}
              <CopyVerificationLinkButton
                token={certificate.verificationToken}
                jobId={certificate.jobId}
              />
              {isInForce ? (
                <Button
                  variant="ghost"
                  size="sm"
                  render={
                    <Link
                      to="/requests/new"
                      search={{ assetIds: [certificate.assetId] }}
                    />
                  }
                >
                  <CalendarDaysIcon />
                  {t`Agendar próxima calibração`}
                </Button>
              ) : null}
            </CardPanel>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-8 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {/* The result: the verdict a customer opens this page for. */}
          <section
            aria-labelledby="result-title"
            className="flex flex-col gap-3"
          >
            <h2
              id="result-title"
              className="font-semibold text-base"
            >{t`Resultado`}</h2>
            <div className="flex items-start gap-3">
              <ConformityIcon
                aria-hidden
                className={cn(
                  "mt-0.5 size-5 shrink-0",
                  STATUS_TONE[conformity.tone].icon,
                )}
              />
              <div className="min-w-0">
                <p className="font-medium">
                  {conformity.declared
                    ? conformity.label
                    : t`Sem declaração de conformidade`}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground text-pretty">
                  {[
                    resultSentence,
                    verdict?.expandedUncertainty
                      ? t`Incerteza expandida máxima ${{ expandedUncertainty: verdict.expandedUncertainty }}.`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </p>
              </div>
            </div>
            {scalarResults.length > 0 ? (
              <Collapsible open={techOpen} onOpenChange={setTechOpen}>
                <CollapsibleTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="sm"
                      className="-ms-2 text-muted-foreground"
                    />
                  }
                >
                  <ChevronDownIcon
                    className={cn(
                      "transition-transform duration-150",
                      techOpen && "rotate-180",
                    )}
                  />
                  {t`Detalhes técnicos`}
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <DetailsList className="mt-2">
                    {scalarResults.map((result) => (
                      <DetailsItem key={result.key} label={result.label} mono>
                        {result.value}
                      </DetailsItem>
                    ))}
                  </DetailsList>
                </CollapsibleContent>
              </Collapsible>
            ) : null}
          </section>

          {/* Authenticity — one-line status strip */}
          <SignatureStrip token={certificate.verificationToken} />

          {/* Re-amended chains get the full emission history. */}
          {amendment && amendment.chain.length > 2 ? (
            <AmendmentChainTimeline
              chain={amendment.chain}
              viewedId={certificate.id}
            />
          ) : null}

          {/* Reference standards (traceability) */}
          <Panel aria-labelledby="standards-title" className="overflow-hidden">
            <div className="px-5 pt-5 pb-4">
              <PanelHeader
                title={
                  <span id="standards-title">
                    {t`Rastreabilidade`}
                    <span className="font-normal text-muted-foreground tabular-nums">
                      {" "}
                      ·{" "}
                      {plural(
                        { count: referenceStandards.length },
                        {
                          0: "0 padrões",
                          one: "# padrão",
                          other: "# padrões",
                        },
                      )}
                    </span>
                  </span>
                }
                description={t`Os padrões usados nesta calibração e seus certificados.`}
              />
            </div>
            {referenceStandards.length > 0 ? (
              <ul className="divide-y border-t">
                {referenceStandards.map((standard) => (
                  <li
                    key={standard.id}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 py-3"
                  >
                    <div className="flex min-w-48 flex-1 items-start gap-3">
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <ReferenceStandardIcon
                          aria-hidden
                          className="size-4.5"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-pretty [overflow-wrap:anywhere]">
                          {standard.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t`Certificado`}
                          {/* Its own line: it stays whole while it fits and
                              breaks only when nothing else would show it. */}
                          <span className="block font-mono break-all">
                            {standard.certificateNumber}
                          </span>
                        </p>
                        {standard.calibratedBy ? (
                          <p className="text-xs text-muted-foreground text-pretty">
                            {standard.calibratedBy}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    {standard.certificateDocument ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() =>
                          void handleStandardCertificateDownload(standard.id)
                        }
                        loading={downloadingStandardId === standard.id}
                      >
                        <DownloadIcon />
                        {t`Certificado do padrão`}
                      </Button>
                    ) : (
                      <span className="shrink-0 text-xs text-muted-foreground">{t`PDF indisponível`}</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t px-5 py-4 text-sm text-muted-foreground">{t`Nenhum padrão de referência registrado neste certificado.`}</p>
            )}
          </Panel>
        </div>

        <aside className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-start-2">
          <DetailsSection
            title={t`Instrumento`}
            action={
              <Button
                variant="ghost"
                size="xs"
                render={
                  <Link
                    to="/assets/$id"
                    params={{ id: certificate.assetPublicId }}
                  />
                }
                aria-label={t`Abrir o instrumento ${{ assetName: certificate.assetName }}`}
              >{t`Abrir`}</Button>
            }
          >
            <DetailsList>
              <DetailsItem label={t`Nome`}>{certificate.assetName}</DetailsItem>
              <DetailsItem label={t`Tag`} mono>
                {certificate.assetTag}
              </DetailsItem>
              <DetailsItem label={t`Fabricante`}>
                {certificate.assetManufacturer || null}
              </DetailsItem>
              <DetailsItem label={t`Modelo`}>
                {certificate.assetModel || null}
              </DetailsItem>
              <DetailsItem label={t`Nº de série`} mono>
                {certificate.assetSerialNumber}
              </DetailsItem>
              {isInForce && nextCalibration?.state === "loading" ? (
                <DetailsItem label={t`Próxima calibração`}>
                  <Skeleton className="h-4 w-20" />
                </DetailsItem>
              ) : null}
              {dueState && nextCalibration?.state === "ready" ? (
                <DetailsItem label={t`Próxima calibração`}>
                  <span
                    className={cn(
                      "tabular-nums",
                      dueState.tone === "ok"
                        ? undefined
                        : STATUS_TONE[dueState.tone].text,
                    )}
                  >
                    {formatCalendarDate(nextCalibration.date, "date")}
                  </span>
                </DetailsItem>
              ) : null}
            </DetailsList>
          </DetailsSection>

          <DetailsSection title={t`Calibração`}>
            <DetailsList>
              <DetailsItem label={t`Serviço`}>
                {certificate.serviceName}
              </DetailsItem>
              <DetailsItem label={t`Método`}>{method}</DetailsItem>
              <DetailsItem label={t`Executada em`}>
                <span className="tabular-nums">
                  {formatInstant(certificate.performedAt, "date")}
                </span>
              </DetailsItem>
              <DetailsItem label={t`Aprovada em`}>
                <span className="tabular-nums">
                  {formatInstant(certificate.approvedAt, "date")}
                </span>
              </DetailsItem>
              {certificate.onSite?.executedOnSite ? (
                <DetailsItem label={t`Local`}>
                  {certificate.onSite.addressText ??
                    t`Nas instalações do cliente`}
                </DetailsItem>
              ) : null}
              <DetailsItem label={t`Acreditação`}>
                {accredited
                  ? accreditationLabel(certificate.accreditation)
                  : t`Não acreditada`}
              </DetailsItem>
              <DetailsItem label={t`Laboratório`}>
                {certificate.labName}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          {/* Lab contact — a quiet path back to the issuing laboratory */}
          {certificate.labEmail || certificate.labPhone ? (
            <DetailsSection title={t`Dúvidas sobre este certificado?`}>
              <div className="flex flex-col gap-1 rounded-xl border bg-card p-1.5 text-sm shadow-xs/5">
                {certificate.labEmail ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="justify-start"
                    render={<a href={`mailto:${certificate.labEmail}`} />}
                  >
                    <MailIcon />
                    <span className="truncate">{certificate.labEmail}</span>
                  </Button>
                ) : null}
                {certificate.labPhone ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="justify-start"
                    render={
                      <a
                        href={`tel:${certificate.labPhone.replace(/[^\d+]/g, "")}`}
                      />
                    }
                  >
                    <PhoneIcon />
                    <span className="tabular-nums">{certificate.labPhone}</span>
                  </Button>
                ) : null}
              </div>
            </DetailsSection>
          ) : null}
        </aside>
      </div>
    </PortalPage>
  );
}

/**
 * The accreditation line as the certificate printed it: "RBC · 0123" for a
 * Cgcre certificate (as before), the body's name and its number exactly as
 * stored for any other ("A2LA · 7486.01").
 */
function accreditationLabel(
  accreditation:
    | { number: string | null; bodyCode?: string; bodyName?: string | null }
    | undefined,
): string {
  const number = accreditation?.number;
  const isCgcre =
    !accreditation?.bodyCode || accreditation.bodyCode === "cgcre";
  const body = isCgcre ? "RBC" : (accreditation?.bodyName ?? "");
  return [body, number].filter(Boolean).join(" · ");
}
