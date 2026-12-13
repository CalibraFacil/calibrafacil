import { FileDownIcon } from 'lucide-react'
import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Button } from '@calibra-facil/ui/button'
import { PdfThumbnail, PdfViewer } from '@calibra-facil/ui/pdf-preview'
import { type ApprovedJobRecordData } from '@/features/jobs/detail-model'
import { useJobCertificateDownloadUrlData } from '@/features/jobs/queries'

/**
 * The issued certificate drawn with pdf.js (page 1 as a thumbnail; a click
 * opens every page in the in-app viewer). When the browser cannot fetch the
 * file for pdf.js (a storage without CORS for this origin, a CSP without the
 * storage in `connect-src`), it falls back to the browser's own PDF frame,
 * which needs only `frame-src`.
 */
export function CertificatePreview({
  job,
  handleDownloadCertificate,
  hint = t`Clique para ampliar`,
}: {
  job: Pick<ApprovedJobRecordData, 'id' | 'jobId' | 'certificateUrl'>
  handleDownloadCertificate: () => void
  /** The line under the page; null for none. */
  hint?: string | null
}) {
  const [viewerOpen, setViewerOpen] = useState(false)
  // Same query (and cache entry) as useApprovedRecordActions: the presigned
  // link the preview reads. `job.certificateUrl` itself is a storage key, not
  // a link a browser can open.
  const { data: signedUrl, isError } = useJobCertificateDownloadUrlData({
    certificateUrl: job.certificateUrl,
    enabled: Boolean(job.certificateUrl),
    jobId: job.id,
  })
  const code = job.jobId
  const title = t`Certificado ${code}`

  if (isError) {
    return (
      <div className="flex aspect-[210/297] flex-col items-center justify-center gap-3 rounded-lg border bg-muted/40 p-4 text-center">
        <FileDownIcon className="size-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          <Trans>Não foi possível carregar a prévia.</Trans>
        </p>
        <Button size="sm" variant="outline" onClick={handleDownloadCertificate}>
          <Trans>Abrir PDF</Trans>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <PdfThumbnail
        url={signedUrl ?? null}
        documentKey={job.certificateUrl ?? undefined}
        title={title}
        onOpen={() => setViewerOpen(true)}
        renderFallback={() =>
          signedUrl ? (
            <CertificateFramePreview
              url={signedUrl}
              onOpen={handleDownloadCertificate}
            />
          ) : null
        }
      />
      {hint ? (
        <p className="text-center text-xs text-muted-foreground">{hint}</p>
      ) : null}
      <PdfViewer
        url={signedUrl ?? null}
        documentKey={job.certificateUrl ?? undefined}
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        title={title}
        fileName={`certificado-${job.jobId.toLowerCase()}.pdf`}
        onOpenExternal={handleDownloadCertificate}
      />
    </div>
  )
}

/** The pre-pdf.js preview: the browser's PDF viewer in a frame. */
function CertificateFramePreview({
  url,
  onOpen,
}: {
  url: string
  onOpen: () => void
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={t`Abrir certificado em nova aba`}
      className="aspect-[3/4] cursor-pointer overflow-hidden rounded-lg border bg-muted outline-none transition-opacity hover:opacity-95 focus-visible:ring-2 focus-visible:ring-ring"
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onOpen()
        }
      }}
    >
      {/* No `sandbox` on purpose: Chromium refuses to instantiate its
          PDF viewer inside any sandboxed frame (plugins are disabled
          regardless of the token list), which would blank the preview.
          The src is our own signed certificate URL. */}
      {/* oxlint-disable-next-line react/iframe-missing-sandbox */}
      <iframe
        src={`${url}#toolbar=0&navpanes=0`}
        className="pointer-events-none h-full w-full border-0"
        title={t`Prévia do certificado`}
      />
    </div>
  )
}
