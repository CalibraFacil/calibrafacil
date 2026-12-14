import { FileDownIcon } from 'lucide-react'
import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Button } from '@calibra-facil/ui/button'
import { PdfThumbnail, PdfViewer } from '@calibra-facil/ui/pdf-preview'
import { type ApprovedJobRecordData } from '@/features/jobs/detail-model'
import { useJobCertificateDownloadUrlData } from '@/features/jobs/queries'

export function CertificatePreview({
  job,
  handleDownloadCertificate,
  hint = t`Clique para ampliar`,
}: {
  job: Pick<ApprovedJobRecordData, 'id' | 'jobId' | 'certificateUrl'>
  handleDownloadCertificate: () => void
  hint?: string | null
}) {
  const [viewerOpen, setViewerOpen] = useState(false)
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
      {/* oxlint-disable-next-line react/iframe-missing-sandbox */}
      <iframe
        src={`${url}#toolbar=0&navpanes=0`}
        className="pointer-events-none h-full w-full border-0"
        title={t`Prévia do certificado`}
      />
    </div>
  )
}
