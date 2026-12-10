import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "@calibra-facil/ui/toast-facade";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Download04Icon,
  File01Icon,
  SecurityCheckIcon,
} from "@hugeicons/core-free-icons";

import { cn } from "@calibra-facil/ui/utils";
import { Button } from "@calibra-facil/ui/button";
import { Spinner } from "@calibra-facil/ui/spinner";
import { AccreditationSeal } from "@calibra-facil/ui/accreditation-seal";
import { Alert, AlertDescription, AlertTitle } from "@calibra-facil/ui/alert";
import { DetailsItem, DetailsList } from "@calibra-facil/ui/details-list";
import {
  Panel,
  PanelHeader,
  type SignalTone,
} from "@calibra-facil/ui/instrument-panel";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import {
  PublicShell,
  PublicStatusCard,
} from "@/features/branding/public-shell";

import {
  fetchCertificateDownloadUrl,
  matchCertificateUpload,
  useSignatureVerdict,
  isCertificateNotFound,
  useVerification,
  type SignatureVerdictOverall,
  type VerificationData,
} from "./queries";
import { describeHero, type HeroSignature } from "./hero-state";
import { formatInstant } from "@calibra-facil/shared/format";
import type { CertificateLifecycleStatus } from "@calibra-facil/schemas";

type IconType = Parameters<typeof HugeiconsIcon>[0]["icon"];

/** Tonal notice for supersession / amendment / withdrawal. */
function Notice({
  tone,
  icon,
  title,
  children,
}: {
  tone: SignalTone;
  icon: IconType;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Alert variant={ALERT_VARIANT[tone]} className="w-full">
      <HugeiconsIcon icon={icon} />
      <AlertTitle>{title}</AlertTitle>
      {children ? <AlertDescription>{children}</AlertDescription> : null}
    </Alert>
  );
}

const ALERT_VARIANT = {
  ok: "success",
  critical: "error",
  warning: "warning",
  info: "info",
  neutral: "default",
} as const satisfies Record<SignalTone, string>;

function lifecycleOf(data: VerificationData): CertificateLifecycleStatus {
  // The lifecycle comes from the certificate's status events (ISO/IEC 17025
  // §7.8.8, §7.10): withdrawn outranks superseded, and an original whose
  // amendment is still in progress is simply valid.
  return data.certificateStatus === "WITHDRAWN"
    ? "WITHDRAWN"
    : data.isSuperseded
      ? "SUPERSEDED"
      : "ISSUED";
}

function StatusHero({
  data,
  token,
  actions,
}: {
  data: VerificationData;
  token: string;
  actions?: ReactNode;
}) {
  // Same key as `SignatureIntegrity`'s read: one request, two readers.
  const signatureQuery = useSignatureVerdict(
    token,
    data.digitalSignature.signed,
  );
  const signature: HeroSignature = !data.digitalSignature.signed
    ? { state: "not-signed" }
    : signatureQuery.isPending
      ? { state: "pending" }
      : signatureQuery.data?.verdict
        ? { state: "ready", overall: signatureQuery.data.verdict.overall }
        : { state: "failed" };
  const {
    tone,
    title,
    note,
    icon: heroIcon,
  } = describeHero(lifecycleOf(data), signature);
  const icon =
    heroIcon === "authentic"
      ? CheckmarkCircle02Icon
      : heroIcon === "found"
        ? SecurityCheckIcon
        : Alert02Icon;

  return (
    <Panel className="w-full overflow-hidden">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <span
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-2xl",
            STATUS_TONE[tone].surface,
          )}
        >
          <HugeiconsIcon icon={icon} aria-hidden className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h1
            className={cn(
              "text-lg font-semibold tracking-tight",
              STATUS_TONE[tone].text,
            )}
          >
            {title}
          </h1>
          <p className="font-mono text-xl font-semibold break-all text-foreground">
            {data.jobId}
          </p>
          <p className="mt-1 text-sm text-muted-foreground text-pretty">
            Emitido por {data.lab}
            {data.performedAt
              ? `, calibração de ${formatInstant(data.performedAt, "date")}`
              : ""}
            .
          </p>
          {note ? (
            <p className="mt-0.5 text-sm text-muted-foreground text-pretty">
              {note}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            {actions}
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

function DownloadButton({
  token,
  lifecycle,
}: {
  token: string;
  lifecycle: CertificateLifecycleStatus;
}) {
  const [downloading, setDownloading] = useState(false);
  // Same treatment as the signed-in certificate page: a withdrawn or
  // superseded record steps down to a labelled outline button.
  const inForce = lifecycle === "ISSUED";
  const label =
    lifecycle === "WITHDRAWN"
      ? "Baixar PDF original (retirado)"
      : lifecycle === "SUPERSEDED"
        ? "Baixar PDF original (substituído)"
        : "Baixar PDF original";

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const url = await fetchCertificateDownloadUrl(token);
      window.location.href = url;
    } catch {
      toast.error("Erro ao baixar certificado");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Button
      onClick={() => void handleDownload()}
      loading={downloading}
      variant={inForce ? "default" : "outline"}
      className="max-sm:w-full"
    >
      <HugeiconsIcon icon={Download04Icon} />
      {label}
    </Button>
  );
}

const OVERALL_TONE: Record<SignatureVerdictOverall, SignalTone> = {
  VALID: "ok",
  ALTERED: "critical",
  // A verdict exists only for a record that says it is signed, so UNSIGNED
  // means the stored file lacks the registered signature: a warning.
  UNSIGNED: "warning",
  REVOKED: "critical",
  UNVERIFIABLE: "warning",
};

const OVERALL_LABEL: Record<SignatureVerdictOverall, string> = {
  VALID: "Assinatura íntegra e confiável",
  ALTERED: "Documento alterado",
  UNSIGNED: "Arquivo sem a assinatura registrada",
  REVOKED: "Certificado do assinante revogado",
  UNVERIFIABLE: "Não foi possível confirmar",
};

/** A single boolean integrity check, one row of the verdict list. */
function VerdictCheck({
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
  const value = state === null ? "—" : state ? "OK" : "Falha";
  return (
    <DetailsItem label={label}>
      <span className="flex flex-col">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 font-medium",
            STATUS_TONE[tone].text,
          )}
        >
          {state !== null ? (
            <HugeiconsIcon
              icon={state ? CheckmarkCircle02Icon : Alert02Icon}
              aria-hidden
              className="size-4"
            />
          ) : null}
          {value}
        </span>
        {hint ? (
          <span className="text-xs text-muted-foreground tabular-nums">
            {hint}
          </span>
        ) : null}
      </span>
    </DetailsItem>
  );
}

/** Lazily-fetched cryptographic verdict for a signed certificate. */
function SignatureIntegrity({ token }: { token: string }) {
  const query = useSignatureVerdict(token, true);

  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        Verificando a integridade da assinatura…
      </div>
    );
  }

  const verdict = query.data?.verdict;
  if (query.isError || !verdict) {
    return (
      <p className="text-sm text-muted-foreground">
        Não foi possível verificar a integridade da assinatura no momento.
      </p>
    );
  }

  const tone = OVERALL_TONE[verdict.overall];

  return (
    <div className="flex flex-col gap-3">
      <p
        className={cn(
          "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
          STATUS_TONE[tone].surface,
        )}
      >
        <HugeiconsIcon
          icon={
            verdict.overall === "VALID" ? CheckmarkCircle02Icon : Alert02Icon
          }
          aria-hidden
          className="size-4 shrink-0"
        />
        {OVERALL_LABEL[verdict.overall]}
      </p>
      <DetailsList>
        <VerdictCheck label="Conteúdo" state={verdict.hashMatch} />
        <VerdictCheck
          label="Assinatura"
          state={verdict.signatureCryptographicallyValid}
        />
        <VerdictCheck
          label="Cadeia ICP-Brasil"
          state={verdict.signerChainsToIcpRoot}
          falseTone="warning"
        />
        <VerdictCheck
          label="Validade"
          state={verdict.certNotExpiredAtCheckDate}
          falseTone="warning"
        />
        {/* #646 (PAdES-T): shown only when present — certificates issued before
            the carimbo do tempo feature must not render a failing row. */}
        {verdict.timestampPresent ? (
          <VerdictCheck
            label="Carimbo do tempo"
            state={true}
            // The signer sends an ISO instant (genTime.toISOString()); show it
            // the way every other date on the page reads.
            hint={
              verdict.timestamp?.time
                ? formatInstant(verdict.timestamp.time, "date-time")
                : undefined
            }
          />
        ) : null}
        {/* #646 fase b: revocation row only when a verified LCR was consulted. */}
        {verdict.revocationChecked ? (
          <VerdictCheck
            label="Revogação (LCR)"
            state={verdict.certificateRevoked === false}
            hint={
              verdict.revocationTime
                ? formatInstant(verdict.revocationTime, "date-time")
                : undefined
            }
          />
        ) : null}
      </DetailsList>
    </div>
  );
}

/** Upload-to-verify: confirm a held PDF is byte-identical to the issued record. */
function UploadMatch({ token }: { token: string }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mutation = useMutation({
    mutationFn: (file: File) => matchCertificateUpload(token, file),
  });

  const handlePick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) mutation.mutate(file);
  };

  const result = mutation.data;

  return (
    <Panel className="w-full p-5">
      <PanelHeader
        title="Confira o seu arquivo"
        description="Envie o PDF que você recebeu para conferir se é idêntico ao documento emitido. O arquivo não é guardado."
        action={
          <Button
            onClick={() => inputRef.current?.click()}
            loading={mutation.isPending}
            variant="outline"
          >
            <HugeiconsIcon icon={File01Icon} />
            Enviar PDF
          </Button>
        }
      />
      <div>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={handlePick}
        />
      </div>
      {mutation.isError ? (
        <p role="alert" className="mt-3 text-sm text-destructive-foreground">
          Não foi possível conferir o arquivo. Tente novamente.
        </p>
      ) : null}
      {result ? (
        <div
          role="status"
          className={cn(
            "mt-4 flex items-start gap-3 rounded-xl border p-3",
            STATUS_TONE[result.match ? "ok" : "critical"].alert,
          )}
        >
          <HugeiconsIcon
            icon={result.match ? CheckmarkCircle02Icon : Alert02Icon}
            aria-hidden
            className="mt-0.5 size-4 shrink-0"
          />
          <div className="min-w-0 text-sm">
            <p className="font-medium">{result.match ? "Confere" : "Difere"}</p>
            <p className="text-muted-foreground">
              {result.match
                ? "O arquivo é idêntico ao documento emitido."
                : "Este arquivo não corresponde ao registro do laboratório."}
            </p>
          </div>
        </div>
      ) : null}
    </Panel>
  );
}

export function VerificationPage({ token }: { token: string }) {
  const query = useVerification(token);

  if (query.isPending) {
    return (
      <PublicShell>
        <Spinner className="size-6" aria-label="Verificando o certificado" />
      </PublicShell>
    );
  }

  if (query.isError && !isCertificateNotFound(query.error)) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={Alert02Icon}
          tone="warning"
          title="Não foi possível verificar agora"
          description="O serviço de verificação não respondeu. Isso não diz nada sobre o certificado: tente de novo em instantes."
        >
          <Button
            variant="outline"
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Tentar novamente
          </Button>
        </PublicStatusCard>
      </PublicShell>
    );
  }

  if (!query.data) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={Alert02Icon}
          tone="critical"
          title="Certificado inválido"
          description="Não há certificado verificável neste link. Confira se o link ou o QR Code foi copiado inteiro; em caso de dúvida, fale com o laboratório que emitiu o certificado."
        />
      </PublicShell>
    );
  }

  const data = query.data;
  const signature = data.digitalSignature;

  return (
    <PublicShell
      align="top"
      width="lg"
      footer="Verificação pública de certificado de calibração. Qualquer pessoa com este link pode conferir a autenticidade do documento."
    >
      <StatusHero
        data={data}
        token={token}
        actions={
          data.hasDocument ? (
            <DownloadButton token={token} lifecycle={lifecycleOf(data)} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Documento ainda não disponível para download.
            </p>
          )
        }
      />

      {data.certificateStatus === "WITHDRAWN" ? (
        <Notice tone="critical" icon={Alert02Icon} title="Certificado retirado">
          <p>
            Este certificado consta no registro, mas foi retirado pelo
            laboratório emissor
            {data.withdrawnAt
              ? ` em ${formatInstant(data.withdrawnAt, "date")}`
              : ""}
            . Não o utilize como referência; em caso de dúvida, contate o
            laboratório.
          </p>
        </Notice>
      ) : null}

      {data.isSuperseded ? (
        <Notice
          tone="warning"
          icon={Alert02Icon}
          title="Certificado substituído"
        >
          <p>
            Este certificado foi substituído por uma versão mais recente
            {data.supersededAt
              ? ` em ${formatInstant(data.supersededAt, "date")}`
              : ""}
            .
          </p>
          {data.supersededBy ? (
            <Link
              to="/v/$token"
              params={{ token: data.supersededBy.verificationToken }}
              className="font-medium text-foreground underline underline-offset-2"
            >
              Ver versão vigente: {data.supersededBy.jobId}
            </Link>
          ) : null}
        </Notice>
      ) : null}

      {data.isAmendment ? (
        <Notice
          tone="info"
          icon={SecurityCheckIcon}
          title={`Retificação${
            data.amendmentNumber ? ` nº ${data.amendmentNumber}` : ""
          }`}
        >
          {data.amendmentReason ? <p>{data.amendmentReason}</p> : null}
        </Notice>
      ) : null}

      <div className="grid w-full gap-6 md:grid-cols-2 md:items-start">
        <section
          aria-labelledby="identification-title"
          className="flex flex-col gap-2"
        >
          <h2
            id="identification-title"
            className="px-0.5 text-sm font-medium text-muted-foreground"
          >
            Identificação
          </h2>
          <DetailsList>
            <DetailsItem label="Instrumento">
              <span className="flex flex-col">
                <span>{data.asset.name}</span>
                {data.asset.tag ? (
                  <span className="font-mono text-xs text-muted-foreground">
                    {data.asset.tag}
                  </span>
                ) : null}
              </span>
            </DetailsItem>
            <DetailsItem label="Cliente">{data.customer}</DetailsItem>
            <DetailsItem label="Serviço">{data.service}</DetailsItem>
            <DetailsItem label="Data">
              <span className="tabular-nums">
                {formatInstant(data.performedAt, "date")}
              </span>
            </DetailsItem>
            <DetailsItem label="Laboratório">{data.lab}</DetailsItem>
          </DetailsList>
          {data.accreditation?.accredited ? (
            <div className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-xs/5">
              <AccreditationSeal
                accreditationNumber={data.accreditation.number}
                width={56}
              />
              <div className="min-w-0 text-sm">
                <p className="font-medium">
                  Calibração acreditada NBR ISO/IEC 17025
                </p>
                <p className="text-muted-foreground">
                  Emitido sob o escopo acreditado do laboratório
                  {data.accreditation.number
                    ? ` (CAL ${data.accreditation.number})`
                    : ""}
                  .
                </p>
              </div>
            </div>
          ) : null}
        </section>

        <section
          aria-labelledby="signature-title"
          className="flex flex-col gap-2"
        >
          <h2
            id="signature-title"
            className="px-0.5 text-sm font-medium text-muted-foreground"
          >
            Assinatura digital
          </h2>
          {signature.signed ? (
            <div className="flex flex-col gap-3">
              <DetailsList>
                <DetailsItem label="Signatário">
                  {signature.signerName ?? null}
                </DetailsItem>
                <DetailsItem label="CPF/CNPJ" mono>
                  {signature.signerCpfCnpj ?? null}
                </DetailsItem>
                <DetailsItem label="Assinado em">
                  <span className="tabular-nums">
                    {formatInstant(signature.signedAt, "date")}
                  </span>
                </DetailsItem>
                <DetailsItem label="Série do certificado" mono>
                  {signature.certificateSerial ? (
                    <span className="break-all text-xs">
                      {signature.certificateSerial}
                    </span>
                  ) : null}
                </DetailsItem>
              </DetailsList>
              <p className="px-0.5 text-xs text-muted-foreground">
                Assinatura digital com certificado A1 (PAdES/PKCS#7).
              </p>
              <SignatureIntegrity token={token} />
            </div>
          ) : (
            <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground shadow-xs/5">
              Este certificado não possui assinatura digital. A verificação
              criptográfica está disponível para certificados emitidos pela
              nuvem.
            </p>
          )}
        </section>
      </div>

      {data.hasDocument ? <UploadMatch token={token} /> : null}
    </PublicShell>
  );
}
