import { t } from "@lingui/core/macro";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDownIcon } from "lucide-react";
import { Button } from "@calibra-facil/ui/button";
import { PdfThumbnail, PdfViewer } from "@calibra-facil/ui/pdf-preview";

import { usePortalKeys } from "@/lib/portal-keys";
import { portalCertificatesApi } from "@/lib/portal-clients/certificates";

const SIGNED_URL_STALE_MS = 4 * 60_000;

export function CertificatePdfPreview({
  jobId,
  onDownload,
}: {
  jobId: string;
  onDownload: () => void;
}) {
  const keys = usePortalKeys();
  const [viewerOpen, setViewerOpen] = useState(false);
  const signed = useQuery({
    queryKey: keys.certificatePdfLink(jobId),
    queryFn: () => portalCertificatesApi.download({ params: { id: jobId } }),
    staleTime: SIGNED_URL_STALE_MS,
    refetchOnWindowFocus: false,
  });
  const title = t`Certificado ${jobId}`;

  if (signed.isError) {
    return <PreviewUnavailable onDownload={onDownload} />;
  }

  return (
    <>
      <PdfThumbnail
        url={signed.data?.url ?? null}
        documentKey={`certificate-${jobId}`}
        title={title}
        onOpen={() => setViewerOpen(true)}
        renderFallback={() => <PreviewUnavailable onDownload={onDownload} />}
      />
      <PdfViewer
        url={signed.data?.url ?? null}
        documentKey={`certificate-${jobId}`}
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        title={title}
        fileName={signed.data?.filename ?? `certificado-${jobId}.pdf`}
        onOpenExternal={onDownload}
      />
    </>
  );
}

function PreviewUnavailable({ onDownload }: { onDownload: () => void }) {
  return (
    <div className="flex aspect-[210/297] flex-col items-center justify-center gap-3 rounded-lg border bg-muted/40 p-4 text-center">
      <FileDownIcon className="size-7 text-muted-foreground" />
      <p className="text-sm text-muted-foreground text-pretty">{t`Não foi possível mostrar a prévia aqui.`}</p>
      <Button
        size="sm"
        variant="outline"
        onClick={onDownload}
      >{t`Baixar PDF`}</Button>
    </div>
  );
}
