import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "@calibra-facil/ui/toast-facade";
import {
  CircleCheckIcon,
  DownloadIcon,
  FileIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@calibra-facil/ui/utils";
import { Button } from "@calibra-facil/ui/button";
import { Spinner } from "@calibra-facil/ui/spinner";
import {
  CERTIFICATE_LANGUAGE_NAMES,
  DEFAULT_CERTIFICATE_LANGUAGE,
  certificateLanguageTag,
} from "@calibra-facil/shared/certificate-language";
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
import {
  chainLabel,
  signedMethodSentence,
  trustListLabel,
  signingProfileOf,
  unsignedMethod,
} from "./signing-method";
import { formatInstant } from "@calibra-facil/shared/format";
import { isBrazilianTaxId } from "@calibra-facil/shared/subject-identifier";
import type { CertificateLifecycleStatus } from "@calibra-facil/schemas";

function Notice({
  tone,
  icon: Icon,
  title,
  children,
}: {
  tone: SignalTone;
  icon: LucideIcon;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Alert variant={ALERT_VARIANT[tone]} className="w-full">
      <Icon />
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
  const Icon =
    heroIcon === "authentic"
      ? CircleCheckIcon
      : heroIcon === "found"
        ? ShieldCheckIcon
        : TriangleAlertIcon;

  return (
    <Panel className="w-full overflow-hidden">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <span
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-2xl",
            STATUS_TONE[tone].surface,
          )}
        >
          <Icon aria-hidden className="size-6" />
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
            {data.performedAt
              ? t`Emitido por ${{ lab: data.lab }}, calibração de ${{ date: formatInstant(data.performedAt, "date") }}.`
              : t`Emitido por ${{ lab: data.lab }}.`}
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
  const inForce = lifecycle === "ISSUED";
  const label =
    lifecycle === "WITHDRAWN"
      ? t`Baixar PDF original (retirado)`
      : lifecycle === "SUPERSEDED"
        ? t`Baixar PDF original (substituído)`
        : t`Baixar PDF original`;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const url = await fetchCertificateDownloadUrl(token);
      window.location.href = url;
    } catch {
      toast.error(t`Erro ao baixar certificado`);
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
      <DownloadIcon />
      {label}
    </Button>
  );
}

const OVERALL_TONE: Record<SignatureVerdictOverall, SignalTone> = {
  VALID: "ok",
  ALTERED: "critical",
  UNSIGNED: "warning",
  REVOKED: "critical",
  UNVERIFIABLE: "warning",
};

const OVERALL_LABEL: Record<SignatureVerdictOverall, MessageDescriptor> = {
  VALID: msg`Assinatura íntegra e confiável`,
  ALTERED: msg`Documento alterado`,
  UNSIGNED: msg`Arquivo sem a assinatura registrada`,
  REVOKED: msg`Certificado do assinante revogado`,
  UNVERIFIABLE: msg`Não foi possível confirmar`,
};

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
  const value = state === null ? "—" : state ? "OK" : t`Falha`;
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
            state ? (
              <CircleCheckIcon aria-hidden className="size-4" />
            ) : (
              <TriangleAlertIcon aria-hidden className="size-4" />
            )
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

function SignatureIntegrity({
  token,
  chain,
}: {
  token: string;
  chain: string;
}) {
  const query = useSignatureVerdict(token, true);

  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t`Verificando a integridade da assinatura…`}
      </div>
    );
  }

  const verdict = query.data?.verdict;
  if (query.isError || !verdict) {
    return (
      <p className="text-sm text-muted-foreground">{t`Não foi possível verificar a integridade da assinatura no momento.`}</p>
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
        {verdict.overall === "VALID" ? (
          <CircleCheckIcon aria-hidden className="size-4 shrink-0" />
        ) : (
          <TriangleAlertIcon aria-hidden className="size-4 shrink-0" />
        )}
        {i18n._(OVERALL_LABEL[verdict.overall])}
      </p>
      <DetailsList>
        <VerdictCheck label={t`Conteúdo`} state={verdict.hashMatch} />
        <VerdictCheck
          label={t`Assinatura`}
          state={verdict.signatureCryptographicallyValid}
        />
        <VerdictCheck
          label={
            verdict.trustList ? trustListLabel(verdict.trustList.list) : chain
          }
          state={verdict.signerChainsToIcpRoot}
          falseTone="warning"
          hint={
            verdict.trustList
              ? `${verdict.trustList.tspName} (${verdict.trustList.territory})`
              : undefined
          }
        />
        <VerdictCheck
          label={t`Validade`}
          state={verdict.certNotExpiredAtCheckDate}
          falseTone="warning"
        />
        {verdict.timestampPresent ? (
          <VerdictCheck
            label={t`Carimbo do tempo`}
            state={true}
            hint={
              verdict.timestamp?.time
                ? formatInstant(verdict.timestamp.time, "date-time")
                : undefined
            }
          />
        ) : null}
        {verdict.validationDataEmbedded ? (
          <VerdictCheck label={t`Dados de validação`} state={true} />
        ) : null}
        {verdict.revocationChecked ? (
          <VerdictCheck
            label={t`Revogação (LCR)`}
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
        title={t`Confira o seu arquivo`}
        description={t`Envie o PDF que você recebeu para conferir se é idêntico ao documento emitido. O arquivo não é guardado.`}
        action={
          <Button
            onClick={() => inputRef.current?.click()}
            loading={mutation.isPending}
            variant="outline"
          >
            <FileIcon />
            {t`Enviar PDF`}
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
        <p
          role="alert"
          className="mt-3 text-sm text-destructive-foreground"
        >{t`Não foi possível conferir o arquivo. Tente novamente.`}</p>
      ) : null}
      {result ? (
        <div
          role="status"
          className={cn(
            "mt-4 flex items-start gap-3 rounded-xl border p-3",
            STATUS_TONE[result.match ? "ok" : "critical"].alert,
          )}
        >
          {result.match ? (
            <CircleCheckIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          ) : (
            <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          )}
          <div className="min-w-0 text-sm">
            <p className="font-medium">
              {result.match ? t`Confere` : t`Difere`}
            </p>
            <p className="text-muted-foreground">
              {result.match
                ? t`O arquivo é idêntico ao documento emitido.`
                : t`Este arquivo não corresponde ao registro do laboratório.`}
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
        <Spinner className="size-6" aria-label={t`Verificando o certificado`} />
      </PublicShell>
    );
  }

  if (query.isError && !isCertificateNotFound(query.error)) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={TriangleAlertIcon}
          tone="warning"
          title={t`Não foi possível verificar agora`}
          description={t`O serviço de verificação não respondeu. Isso não diz nada sobre o certificado: tente de novo em instantes.`}
        >
          <Button
            variant="outline"
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >{t`Tentar novamente`}</Button>
        </PublicStatusCard>
      </PublicShell>
    );
  }

  if (!query.data) {
    return (
      <PublicShell>
        <PublicStatusCard
          icon={TriangleAlertIcon}
          tone="critical"
          title={t`Certificado inválido`}
          description={t`Não há certificado verificável neste link. Confira se o link ou o QR Code foi copiado inteiro; em caso de dúvida, fale com o laboratório que emitiu o certificado.`}
        />
      </PublicShell>
    );
  }

  const data = query.data;
  const signature = data.digitalSignature;
  const unsigned = unsignedMethod(data);
  const brazilianSigner =
    signature.signed && isBrazilianTaxId(signature.signerIdentifier)
      ? signature.signerIdentifier
      : null;
  const showsCpfCnpj =
    signingProfileOf(data) === "icp_brasil" || brazilianSigner !== null;

  return (
    <PublicShell
      align="top"
      width="lg"
      footer={t`Verificação pública de certificado de calibração. Qualquer pessoa com este link pode conferir a autenticidade do documento.`}
    >
      <StatusHero
        data={data}
        token={token}
        actions={
          data.hasDocument ? (
            <DownloadButton token={token} lifecycle={lifecycleOf(data)} />
          ) : (
            <p className="text-sm text-muted-foreground">{t`Documento ainda não disponível para download.`}</p>
          )
        }
      />

      {data.certificateStatus === "WITHDRAWN" ? (
        <Notice
          tone="critical"
          icon={TriangleAlertIcon}
          title={t`Certificado retirado`}
        >
          <p>
            {data.withdrawnAt
              ? t`Este certificado consta no registro, mas foi retirado pelo laboratório emissor em ${{ date: formatInstant(data.withdrawnAt, "date") }}. Não o utilize como referência; em caso de dúvida, contate o laboratório.`
              : t`Este certificado consta no registro, mas foi retirado pelo laboratório emissor. Não o utilize como referência; em caso de dúvida, contate o laboratório.`}
          </p>
        </Notice>
      ) : null}

      {data.isSuperseded ? (
        <Notice
          tone="warning"
          icon={TriangleAlertIcon}
          title={t`Certificado substituído`}
        >
          <p>
            {data.supersededAt
              ? t`Este certificado foi substituído por uma versão mais recente em ${{ date: formatInstant(data.supersededAt, "date") }}.`
              : t`Este certificado foi substituído por uma versão mais recente.`}
          </p>
          {data.supersededBy ? (
            <Link
              to="/v/$token"
              params={{ token: data.supersededBy.verificationToken }}
              className="font-medium text-foreground underline underline-offset-2"
            >
              {t`Ver versão vigente: ${{ jobId: data.supersededBy.jobId }}`}
            </Link>
          ) : null}
        </Notice>
      ) : null}

      {data.isAmendment ? (
        <Notice
          tone="info"
          icon={ShieldCheckIcon}
          title={
            data.amendmentNumber
              ? t`Retificação nº ${{ number: data.amendmentNumber }}`
              : t`Retificação`
          }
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
          >{t`Identificação`}</h2>
          <DetailsList>
            <DetailsItem label={t`Instrumento`}>
              <span className="flex flex-col">
                <span>{data.asset.name}</span>
                {data.asset.tag ? (
                  <span className="font-mono text-xs text-muted-foreground">
                    {data.asset.tag}
                  </span>
                ) : null}
              </span>
            </DetailsItem>
            <DetailsItem label={t`Cliente`}>{data.customer}</DetailsItem>
            <DetailsItem label={t`Serviço`}>{data.service}</DetailsItem>
            <DetailsItem label={t`Data`}>
              <span className="tabular-nums">
                {formatInstant(data.performedAt, "date")}
              </span>
            </DetailsItem>
            <DetailsItem label={t`Laboratório`}>{data.lab}</DetailsItem>
            <DetailsItem label={t`Idioma do certificado`}>
              <span
                lang={certificateLanguageTag(
                  data.certificateLanguage ?? DEFAULT_CERTIFICATE_LANGUAGE,
                )}
              >
                {
                  CERTIFICATE_LANGUAGE_NAMES[
                    data.certificateLanguage ?? DEFAULT_CERTIFICATE_LANGUAGE
                  ]
                }
              </span>
            </DetailsItem>
          </DetailsList>
          {data.accreditation?.accredited ? (
            <AccreditedCard accreditation={data.accreditation} />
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
            {signature.signed || unsigned.kind === "none"
              ? t`Assinatura digital`
              : t`Assinatura`}
          </h2>
          {signature.signed ? (
            <div className="flex flex-col gap-3">
              <DetailsList>
                <DetailsItem label={t`Signatário`}>
                  {signature.signerName ?? null}
                </DetailsItem>
                {showsCpfCnpj ? (
                  <DetailsItem label="CPF/CNPJ" mono>
                    {brazilianSigner?.value ?? null}
                  </DetailsItem>
                ) : null}
                <DetailsItem label={t`Assinado em`}>
                  <span className="tabular-nums">
                    {formatInstant(signature.signedAt, "date")}
                  </span>
                </DetailsItem>
                <DetailsItem label={t`Série do certificado`} mono>
                  {signature.certificateSerial ? (
                    <span className="break-all text-xs">
                      {signature.certificateSerial}
                    </span>
                  ) : null}
                </DetailsItem>
              </DetailsList>
              <p
                className="px-0.5 text-xs text-muted-foreground"
                data-testid="signing-method"
              >
                {signedMethodSentence(data)}
              </p>
              <SignatureIntegrity token={token} chain={chainLabel(data)} />
            </div>
          ) : unsigned.kind === "none" ? (
            <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground shadow-xs/5">
              {unsigned.sentence}
            </p>
          ) : (
            <div
              className="flex flex-col gap-1 rounded-xl border bg-card p-4 text-sm shadow-xs/5"
              data-testid="signing-method"
            >
              <p className="font-medium">{unsigned.title}</p>
              <p className="text-muted-foreground text-pretty">
                {unsigned.sentence}
              </p>
            </div>
          )}
        </section>
      </div>

      {data.hasDocument ? <UploadMatch token={token} /> : null}
    </PublicShell>
  );
}

function AccreditedCard({
  accreditation,
}: {
  accreditation: {
    number: string | null;
    bodyCode?: string;
    bodyName?: string | null;
  };
}) {
  const { number, bodyName } = accreditation;
  const isCgcre = !accreditation.bodyCode || accreditation.bodyCode === "cgcre";
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-xs/5">
      <AccreditationSeal
        accreditationNumber={number}
        bodyCode={accreditation.bodyCode ?? null}
        bodyName={bodyName ?? null}
        numberLabel={t`Acreditação nº`}
        width={56}
      />
      <div className="min-w-0 text-sm">
        <p className="font-medium">
          {isCgcre
            ? t`Calibração acreditada NBR ISO/IEC 17025`
            : t`Calibração acreditada ISO/IEC 17025`}
        </p>
        <p className="text-muted-foreground">
          {isCgcre
            ? number
              ? t`Emitido sob o escopo acreditado do laboratório (CAL ${{ number }}).`
              : t`Emitido sob o escopo acreditado do laboratório.`
            : number
              ? t`Emitido sob o escopo acreditado do laboratório (${{ body: bodyName ?? "" }} ${{ number }}).`
              : t`Emitido sob o escopo acreditado do laboratório.`}
        </p>
      </div>
    </div>
  );
}
