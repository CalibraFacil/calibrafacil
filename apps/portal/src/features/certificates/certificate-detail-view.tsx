import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { toast } from "@calibra-facil/ui/toast-facade";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  Calendar03Icon,
  Call02Icon,
  CheckmarkCircle02Icon,
  Download04Icon,
  Link01Icon,
  Mail01Icon,
  SecurityCheckIcon,
} from "@hugeicons/core-free-icons";
import {
  CalibrationCertificateIcon,
  CalibrationIntervalIcon,
  DecisionRuleIcon,
  InToleranceIcon,
  OnSiteVisitIcon,
  OutOfToleranceIcon,
  ReferenceStandardIcon,
  TraceabilityChainIcon,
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
import { SignalTile, StatStrip } from "@calibra-facil/ui/stat-strip";
import { AccreditationSeal } from "@calibra-facil/ui/accreditation-seal";
import { PortalPage } from "@/components/portal-page";
import { RecordIconTile } from "@/components/record-icon-tile";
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
import { useIsWideScreen } from "@/hooks/use-large-screen";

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

const OVERALL_STRIP_LABEL: Record<SignatureVerdictOverall, string> = {
  VALID: "Assinatura íntegra",
  ALTERED: "Documento alterado",
  UNSIGNED: "Sem assinatura",
  REVOKED: "Certificado revogado",
  UNVERIFIABLE: "Não confirmada",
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
  const icon =
    state === null ? undefined : state ? CheckmarkCircle02Icon : Alert02Icon;
  const inner = (
    <>
      {icon ? (
        <HugeiconsIcon icon={icon} className="size-3.5" />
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
        Verificando assinatura…
      </span>
    );
  } else if (query.isError) {
    body = (
      <span className="text-muted-foreground text-sm">
        Não foi possível conferir a assinatura agora. O link de verificação
        continua valendo.
      </span>
    );
  } else if (!data || !data.signed || !data.verdict) {
    body = (
      <span className="text-muted-foreground text-sm">
        Este PDF não tem assinatura digital. Para conferir que é autêntico, use
        o link de verificação.
      </span>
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
          {OVERALL_STRIP_LABEL[verdict.overall]}
        </span>
        {verdict.signer.commonName ? (
          <span className="text-muted-foreground max-w-[16rem] truncate text-xs">
            por {verdict.signer.commonName}
          </span>
        ) : null}
        <StripSep />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <CheckItem
            label="Conteúdo"
            state={verdict.hashMatch}
            hint="O conteúdo do certificado não foi alterado depois de assinado."
          />
          <CheckItem
            label="Assinatura"
            state={verdict.signatureCryptographicallyValid}
            hint="A assinatura digital é válida e foi conferida criptograficamente."
          />
          <CheckItem
            label="ICP-Brasil"
            state={verdict.signerChainsToIcpRoot}
            falseTone="warning"
            hint="Assinado com certificado ICP-Brasil — a infraestrutura oficial de chaves públicas do Brasil."
          />
          <CheckItem
            label="Validade"
            state={verdict.certNotExpiredAtCheckDate}
            falseTone="warning"
            hint="O certificado de assinatura estava válido na data em que o documento foi assinado."
          />
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-7 shrink-0 px-2 text-xs"
          render={<Link to="/v/$token" params={{ token }} />}
        >
          Abrir verificação
          <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" />
        </Button>
      </>
    );
  }

  return (
    <Panel className="px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-sm">
          <HugeiconsIcon icon={SecurityCheckIcon} className="size-4" />
          Autenticidade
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
    return (
      <Alert variant="warning">
        <HugeiconsIcon icon={Alert02Icon} />
        <AlertTitle>Certificado substituído</AlertTitle>
        <AlertDescription>
          <p>
            {replacement ? (
              <>
                Este certificado foi substituído pela retificação
                {replacement.amendmentNumber
                  ? ` nº ${replacement.amendmentNumber}`
                  : ""}{" "}
                (
                <span className="font-mono tabular-nums">
                  {replacement.jobId}
                </span>
                )
              </>
            ) : (
              <>
                Este certificado foi substituído por uma nova emissão, que será
                disponibilizada no portal assim que concluída
              </>
            )}
            {amendment.supersededAt
              ? ` em ${formatInstant(amendment.supersededAt, "date-medium")}`
              : ""}
            . Não o utilize como referência.
          </p>
          {amendment.amendmentReason ? (
            <p className="mt-1">Motivo: {amendment.amendmentReason}</p>
          ) : null}
        </AlertDescription>
      </Alert>
    );
  }

  if (amendment.isAmendment) {
    const original = amendment.supersedes;
    return (
      <Alert variant="info">
        <HugeiconsIcon icon={SecurityCheckIcon} />
        <AlertTitle>
          Retificação
          {amendment.amendmentNumber ? ` nº ${amendment.amendmentNumber}` : ""}
        </AlertTitle>
        <AlertDescription>
          <p>
            {original ? (
              <>
                Substitui o certificado{" "}
                <span className="font-mono tabular-nums">{original.jobId}</span>
                .
              </>
            ) : (
              <>Substitui uma emissão anterior deste certificado.</>
            )}
          </p>
          {amendment.amendmentReason ? (
            <p className="mt-1">Motivo: {amendment.amendmentReason}</p>
          ) : null}
          {original ? (
            <Link
              to="/certificates/$id"
              params={{ id: original.jobId }}
              className="mt-2 inline-flex items-center gap-1 font-medium underline underline-offset-2"
            >
              Ver certificado substituído
              <HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" />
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
        title="Histórico de emissões"
        description="Cadeia de retificações deste certificado, da emissão original à versão vigente."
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
                  {member.amendmentNumber
                    ? `Retificação nº ${member.amendmentNumber}`
                    : "Emissão original"}
                  {member.approvedAt
                    ? ` · aprovado em ${formatInstant(member.approvedAt, "date-medium")}`
                    : ""}
                  {isViewed ? " · este certificado" : ""}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

/**
 * Presentational certificate detail. The route adapter fetches the certificate
 * and passes it in.
 *
 * Reading order: a withdrawal or supersession notice first (§7.10, §7.8.8),
 * then the header (what this certificate is, its verdict, the download), the
 * three facts a customer opens it for (conformity, next calibration,
 * traceability), the authenticity check, and the record itself: results and
 * standards in the main column, instrument and calibration facts in the rail.
 */
export function CertificateDetailView({
  certificate,
  nextCalibration = null,
  notice = null,
}: {
  certificate: Certificate;
  /**
   * The instrument's next calibration (see `instrumentNextCalibration`); null
   * hides the tile. Never derived from `certificate.dueDate`, which is the
   * lab's job deadline.
   */
  nextCalibration?: InstrumentNextCalibration | null;
  /** Page-level notice right under the header (a failed refetch). */
  notice?: ReactNode;
}) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadingStandardId, setDownloadingStandardId] = useState<
    number | null
  >(null);
  const [copied, setCopied] = useState(false);
  const [techOpen, setTechOpen] = useState(false);

  const referenceStandards = certificate.referenceStandards ?? [];
  const isPaymentPending = certificate.releaseStatus === "PAYMENT_PENDING";
  const canDownload = Boolean(certificate.certificateUrl);

  const handleDownload = async () => {
    if (isDownloading || !certificate.certificateUrl) return;
    setIsDownloading(true);
    try {
      const { url, filename } = await portalApi.certificates.download({
        params: { id: certificate.jobId },
      });
      await downloadFromUrl(url, filename);
    } catch {
      toast.error("Não foi possível baixar o certificado");
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopyLink = async () => {
    const verifyUrl = `${window.location.origin}/v/${certificate.verificationToken}`;
    try {
      await navigator.clipboard.writeText(verifyUrl);
      setCopied(true);
      toast.success("Link de verificação copiado");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar o link");
    }
  };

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
      toast.error("Não foi possível baixar o certificado do padrão");
    } finally {
      setDownloadingStandardId(null);
    }
  };

  // Customer-facing: just the method name — the internal "vX.Y" revision is
  // engineering detail that lives on the PDF, not the portal summary.
  const method = certificate.methodSnapshot?.methodName || null;

  const verdict = certificate.verdict ?? null;
  const accredited = certificate.accreditation?.accredited ?? false;
  const scalarResults = buildScalarResults(
    certificate.methodSnapshot,
    certificate.results,
  );
  const dueState =
    nextCalibration?.state === "ready"
      ? describeDueDate(nextCalibration.date)
      : null;
  const conformity = summarizeConformity(verdict);
  const {
    tone: conformityTone,
    label: conformityLabel,
    pointsHint,
  } = conformity;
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
  const downloadLabel = isWithdrawn
    ? "Baixar PDF (retirado)"
    : isSuperseded
      ? "Baixar PDF (substituído)"
      : "Baixar PDF";
  const isWide = useIsWideScreen();
  const secondaryActions = [
    {
      label: copied ? "Link copiado" : "Copiar link de verificação",
      icon: copied ? CheckmarkCircle02Icon : Link01Icon,
      onClick: () => void handleCopyLink(),
    },
    ...(isInForce
      ? [
          {
            label: "Agendar próxima calibração",
            icon: Calendar03Icon,
            render: (
              <Link
                to="/requests/new"
                search={{ assetIds: [certificate.assetId] }}
              />
            ),
          },
        ]
      : []),
  ];
  const downloadButton = (
    <Button
      variant={isInForce ? "default" : "outline"}
      onClick={() => void handleDownload()}
      disabled={!canDownload}
      loading={isDownloading}
    >
      <HugeiconsIcon icon={Download04Icon} />
      {downloadLabel}
    </Button>
  );

  return (
    <PortalPage>
      {/* §7.10 — a withdrawn certificate must not be relied on. */}
      {certificate.certificateStatus === "WITHDRAWN" ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Certificado retirado</AlertTitle>
          <AlertDescription>
            <p>
              Este certificado foi retirado pelo laboratório emissor
              {certificate.withdrawnAt
                ? ` em ${formatInstant(certificate.withdrawnAt, "date-medium")}`
                : ""}
              . Não o utilize como referência; em caso de dúvida, contate o
              laboratório.
            </p>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* §7.8.8 — supersession / retificação must be the first thing read. */}
      {amendment && (amendment.isSuperseded || amendment.isAmendment) ? (
        <AmendmentNotice amendment={amendment} />
      ) : null}

      <PageHeader
        back={{ label: "Certificados", render: <Link to="/certificates" /> }}
        media={
          accredited ? (
            <span title="Calibração acreditada ABNT NBR ISO/IEC 17025">
              <AccreditationSeal
                accreditationNumber={certificate.accreditation?.number ?? null}
                width={40}
              />
            </span>
          ) : (
            <RecordIconTile icon={CalibrationCertificateIcon} />
          )
        }
        title={<span className="font-mono">{certificate.jobId}</span>}
        titleAdornment={
          <>
            {/* Verdict-derived, and only when the certificate states one: no
                pill reads like a verdict when there is none. */}
            {conformity.declared ? (
              <StatusPill tone={conformityTone}>{conformityLabel}</StatusPill>
            ) : null}
            {certificate.certificateStatus === "WITHDRAWN" ? (
              <CertificateLifecyclePill status="WITHDRAWN" />
            ) : amendment?.isSuperseded ? (
              <CertificateLifecyclePill status="SUPERSEDED" />
            ) : amendment?.isAmendment ? (
              <StatusPill tone="info">
                Retificação nº {amendment.amendmentNumber ?? 1}
              </StatusPill>
            ) : null}
            {accredited ? (
              <StatusPill tone="info">Acreditado RBC</StatusPill>
            ) : null}
            {isPaymentPending ? (
              <StatusPill tone="warning">Liberação pendente</StatusPill>
            ) : null}
          </>
        }
        meta={[
          { id: "asset", label: certificate.assetName },
          {
            id: "approved",
            label: `Emitido em ${formatInstant(certificate.approvedAt, "date")}`,
          },
          { id: "lab", label: `por ${certificate.labName}` },
        ]}
        // Below xl the page column is narrow (sidebar open): the secondary
        // actions fold into the overflow menu so the title keeps its room.
        {...(isWide
          ? { actions: secondaryActions }
          : { menuActions: secondaryActions })}
        primaryAction={
          replacement ? (
            <>
              {downloadButton}
              <Button
                render={
                  <Link
                    to="/certificates/$id"
                    params={{ id: replacement.jobId }}
                  />
                }
              >
                Ver versão vigente
                <HugeiconsIcon icon={ArrowRight01Icon} />
              </Button>
            </>
          ) : (
            downloadButton
          )
        }
      />

      {notice}

      {/* The facts a customer actually opens this page for. Colour is
          reserved for exceptions — only conformity + a due/overdue date tint. */}
      <StatStrip columns={4} aria-label="Resumo do certificado">
        <SignalTile
          icon={DecisionRuleIcon}
          label="Conformidade"
          value={conformity.shortLabel}
          hint={
            conformity.declared
              ? pointsHint
              : "o certificado traz os resultados, sem veredito"
          }
          tone={conformityTone === "ok" ? "neutral" : conformityTone}
        />
        {nextCalibration?.state === "loading" && isInForce ? (
          <SignalTile
            icon={CalibrationIntervalIcon}
            label="Próxima calibração"
            value={<Skeleton className="h-7 w-24" />}
            hint="do instrumento"
            aria-busy="true"
          />
        ) : null}
        {nextCalibration?.state === "ready" && dueState && isInForce ? (
          <SignalTile
            icon={CalibrationIntervalIcon}
            label="Próxima calibração"
            value={formatCalendarDate(nextCalibration.date, "date")}
            hint={dueState.hint}
            tone={dueState.tone === "ok" ? "neutral" : dueState.tone}
          />
        ) : null}
        <SignalTile
          icon={TraceabilityChainIcon}
          label="Rastreabilidade"
          value={String(referenceStandards.length)}
          hint={
            referenceStandards.length === 1
              ? "padrão rastreável"
              : "padrões rastreáveis"
          }
          tone="neutral"
        />
        {certificate.onSite?.executedOnSite ? (
          <SignalTile
            icon={OnSiteVisitIcon}
            label="Local da calibração"
            value="No local"
            hint={
              certificate.onSite.addressText ?? "nas instalações do cliente"
            }
            tone="neutral"
          />
        ) : null}
      </StatStrip>

      {/* Authenticity — one-line status strip */}
      <SignatureStrip token={certificate.verificationToken} />

      {isPaymentPending ? (
        <Alert variant="warning">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Liberação pendente</AlertTitle>
          <AlertDescription>
            O download deste certificado será liberado após a confirmação do
            pagamento junto ao laboratório. O documento já está aprovado e
            válido.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Calibration results — the operational outcome */}
          <Panel className="p-5">
            <PanelHeader
              title="Resultado da calibração"
              description="Veredito de conformidade registrado na data de aprovação."
            />
            <div
              className={cn(
                "mt-4 flex items-start gap-3 rounded-xl border p-4",
                STATUS_TONE[conformityTone].alert,
              )}
            >
              <HugeiconsIcon
                icon={
                  !conformity.declared
                    ? DecisionRuleIcon
                    : verdict?.conformity === "NON_CONFORMING"
                      ? OutOfToleranceIcon
                      : InToleranceIcon
                }
                aria-hidden
                className="mt-0.5 size-5 shrink-0"
              />
              <div className="min-w-0">
                <p className="font-medium">
                  {conformity.declared
                    ? `Resultado: ${conformityLabel}`
                    : conformityLabel}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {!conformity.declared
                    ? "O certificado registra os valores medidos e a incerteza, sem declarar se o instrumento atende a uma tolerância."
                    : verdict && verdict.pointsTotal > 0
                      ? verdict.conformity === "CONFORMING"
                        ? `Todos os ${verdict.pointsTotal} pontos avaliados estão dentro da tolerância.`
                        : `${verdict.pointsWithin} de ${verdict.pointsTotal} pontos dentro da tolerância.`
                      : "Calibração aprovada e registrada como documento de qualidade."}
                  {verdict?.expandedUncertainty
                    ? ` Incerteza expandida máxima ${verdict.expandedUncertainty}.`
                    : ""}
                </p>
              </div>
            </div>
            {scalarResults.length > 0 ? (
              <Collapsible
                open={techOpen}
                onOpenChange={setTechOpen}
                className="mt-4"
              >
                <CollapsibleTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="sm"
                      className="-ms-2 text-muted-foreground"
                    />
                  }
                >
                  <HugeiconsIcon
                    icon={ArrowDown01Icon}
                    className={cn(
                      "transition-transform duration-150",
                      techOpen && "rotate-180",
                    )}
                  />
                  Detalhes técnicos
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
          </Panel>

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
                title={<span id="standards-title">Padrões de referência</span>}
                description="Os padrões usados nesta calibração e seus certificados de rastreabilidade."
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
                        <HugeiconsIcon
                          icon={ReferenceStandardIcon}
                          aria-hidden
                          className="size-4.5"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-pretty [overflow-wrap:anywhere]">
                          {standard.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Certificado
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
                        <HugeiconsIcon icon={Download04Icon} />
                        Certificado do padrão
                      </Button>
                    ) : (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        PDF indisponível
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-t px-5 py-4 text-sm text-muted-foreground">
                Nenhum padrão de referência registrado neste certificado.
              </p>
            )}
          </Panel>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection
            title="Equipamento calibrado"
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
                aria-label={`Abrir o equipamento ${certificate.assetName}`}
              >
                Abrir
              </Button>
            }
          >
            <DetailsList>
              <DetailsItem label="Nome">{certificate.assetName}</DetailsItem>
              <DetailsItem label="Tag" mono>
                {certificate.assetTag}
              </DetailsItem>
              <DetailsItem label="Fabricante">
                {certificate.assetManufacturer || null}
              </DetailsItem>
              <DetailsItem label="Modelo">
                {certificate.assetModel || null}
              </DetailsItem>
              <DetailsItem label="Nº de série" mono>
                {certificate.assetSerialNumber}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          <DetailsSection title="Calibração">
            <DetailsList>
              <DetailsItem label="Serviço">
                {certificate.serviceName}
              </DetailsItem>
              <DetailsItem label="Método">{method}</DetailsItem>
              <DetailsItem label="Executada em">
                <span className="tabular-nums">
                  {formatInstant(certificate.performedAt, "date")}
                </span>
              </DetailsItem>
              <DetailsItem label="Aprovada em">
                <span className="tabular-nums">
                  {formatInstant(certificate.approvedAt, "date")}
                </span>
              </DetailsItem>
              <DetailsItem label="Laboratório">
                {certificate.labName}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          {/* Lab contact — a quiet path back to the issuing laboratory */}
          {certificate.labEmail || certificate.labPhone ? (
            <DetailsSection title="Dúvidas sobre este certificado?">
              <div className="flex flex-col gap-1 rounded-xl border bg-card p-1.5 text-sm shadow-xs/5">
                {certificate.labEmail ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="justify-start"
                    render={<a href={`mailto:${certificate.labEmail}`} />}
                  >
                    <HugeiconsIcon icon={Mail01Icon} />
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
                    <HugeiconsIcon icon={Call02Icon} />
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
