import { t } from "@lingui/core/macro";
import { useState } from "react";
import { CircleCheckIcon, DownloadIcon, LinkIcon } from "lucide-react";
import { toast } from "@calibra-facil/ui/toast-facade";
import { Button } from "@calibra-facil/ui/button";

import { portalApi } from "@/lib/portal-api";

/**
 * The public verification page of a certificate (`/v/$token`, no sign-in):
 * the link a customer hands to an auditor or a client.
 */
function certificateVerificationUrl(token: string): string {
  return `${window.location.origin}/v/${token}`;
}

/** Opens a short-lived signed link as a download, in a new tab. */
function openDownload(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Download of a certificate's PDF: asks the API for a signed link (GET), then
 * opens it. `id` is the certificate id or its job code; both are accepted by
 * the route.
 */
export function useCertificateDownload(id: number | string) {
  const [isDownloading, setIsDownloading] = useState(false);
  const download = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const { url, filename } = await portalApi.certificates.download({
        params: { id },
      });
      openDownload(url, filename);
    } catch {
      toast.error(t`Não foi possível baixar o certificado.`, {
        description: t`Tente novamente em instantes.`,
      });
    } finally {
      setIsDownloading(false);
    }
  };
  return { download, isDownloading };
}

/** "Copiar link de verificação" with a short-lived "copiado" state. */
function useCopyVerificationLink(token: string) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(certificateVerificationUrl(token));
      setCopied(true);
      toast.success(t`Link de verificação copiado`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t`Não foi possível copiar o link`);
    }
  };
  return { copy, copied };
}

export function CopyVerificationLinkButton({
  token,
  jobId,
  size = "sm",
  variant = "outline",
  iconOnly = false,
  short = false,
}: {
  token: string;
  /** Names the certificate in the accessible label. */
  jobId: string;
  size?: "xs" | "sm" | "default";
  variant?: "outline" | "ghost";
  /** A square icon button; the label stays for screen readers. */
  iconOnly?: boolean;
  /** "Copiar link" where the row already says it is about verification. */
  short?: boolean;
}) {
  const { copy, copied } = useCopyVerificationLink(token);
  const fullLabel = copied ? t`Link copiado` : t`Copiar link de verificação`;
  const label = short ? (copied ? t`Copiado` : t`Copiar link`) : fullLabel;
  return (
    <Button
      variant={variant}
      size={iconOnly ? "icon-sm" : size}
      onClick={() => void copy()}
      aria-label={
        copied
          ? t`Link copiado do certificado ${jobId}`
          : t`Copiar link de verificação do certificado ${jobId}`
      }
      title={iconOnly || short ? fullLabel : undefined}
    >
      {copied ? <CircleCheckIcon /> : <LinkIcon />}
      {iconOnly ? null : label}
    </Button>
  );
}

export function DownloadCertificateButton({
  id,
  jobId,
  size = "sm",
  variant = "outline",
  label = "PDF",
}: {
  id: number | string;
  jobId: string;
  size?: "xs" | "sm" | "default";
  variant?: "outline" | "ghost" | "default";
  label?: string;
}) {
  const { download, isDownloading } = useCertificateDownload(id);
  return (
    <Button
      variant={variant}
      size={size}
      onClick={() => void download()}
      loading={isDownloading}
      aria-label={t`Baixar o PDF do certificado ${jobId}`}
    >
      <DownloadIcon />
      {label}
    </Button>
  );
}
