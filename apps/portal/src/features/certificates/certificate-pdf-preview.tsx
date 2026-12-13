import { t } from "@lingui/core/macro";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDownIcon } from "lucide-react";
import { Button } from "@calibra-facil/ui/button";
import { PdfThumbnail, PdfViewer } from "@calibra-facil/ui/pdf-preview";

import { usePortalKeys } from "@/lib/portal-keys";
import { portalApi } from "@/lib/portal-api";

/** A signed link lives a few minutes; read it again well before it expires. */
const SIGNED_URL_STALE_MS = 4 * 60_000;

/**
 * Page 1 of the issued certificate, drawn with pdf.js (`@calibra-facil/ui/
 * pdf-preview`); a click opens every page in the viewer. This module is
 * loaded on demand by the certificate page (`React.lazy`), and pdf.js itself
 * loads on the thumbnail's first mount, so neither reaches the portal's
 * initial graph.
 *
 * When the browser cannot fetch the file for pdf.js (a storage without CORS
 * for this origin), it says so and offers the download instead.
 */
export function CertificatePdfPreview({
  jobId,
  onDownload,
}: {
  /** The certificate's job code (the route's id). */
  jobId: string;
  /** The page's own download (same signed link, opened in a new tab). */
  onDownload: () => void;
}) {
  const keys = usePortalKeys();
  const [viewerOpen, setViewerOpen] = useState(false);
  const signed = useQuery({
    queryKey: keys.certificatePdfLink(jobId),
    queryFn: () => portalApi.certificates.download({ params: { id: jobId } }),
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
