import { useRef, useState, type ChangeEvent } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import { CloudUploadIcon, DownloadIcon, FileUpIcon } from 'lucide-react'
import { CalibrationCertificateIcon } from '@calibra-facil/ui/metrology-icons'

import { Button } from '@calibra-facil/ui/button'
import { Spinner } from '@calibra-facil/ui/spinner'
import { calibraApi } from '@/utils/api'
import { ActionAvailabilityGate } from '@/components/availability/action-availability-gate'
import { formatFileSize } from '@calibra-facil/shared/format'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import type { StandardDetail } from '@/features/standards/types'
import { standardKeys } from '@/features/standards/keys'

function openSignedDownload(url: string, filename: string) {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

function useCertificateDocument(standard: StandardDetail) {
  const queryClient = useQueryClient()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null)
  const uploadAvailability = useOperationAvailability(
    'standards',
    'uploadCertificateDocument',
  )
  const downloadAvailability = useOperationAvailability(
    'standards',
    'getCertificateDocumentDownloadUrl',
  )

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      calibraApi.standards.uploadCertificateDocument(standard.id, file, {
        fileName: file.name,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: standardKeys.all })
      setSelectedFileName(null)
      if (inputRef.current) inputRef.current.value = ''
      toast.success(t`Certificado do padrão enviado.`)
    },
    onError: (error) => toast.error(error.message),
  })

  const downloadMutation = useMutation({
    mutationFn: () =>
      calibraApi.standards.getCertificateDocumentDownloadUrl({
        params: { id: standard.id },
      }),
    onSuccess: ({ url, filename }) => openSignedDownload(url, filename),
    onError: (error) => toast.error(error.message),
  })

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setSelectedFileName(file.name)
    uploadMutation.mutate(file)
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="application/pdf,.pdf"
      className="hidden"
      onChange={handleFileChange}
    />
  )

  return {
    document: standard.certificateDocument,
    inputRef,
    input,
    selectedFileName,
    uploadAvailability,
    downloadAvailability,
    uploadMutation,
    downloadMutation,
  }
}

export function StandardCertificateDocumentRow({
  standard,
}: {
  standard: StandardDetail
}) {
  const doc = useCertificateDocument(standard)
  const document = doc.document
  const selectedFileName = doc.selectedFileName
  const fileSize = document ? formatFileSize(document.fileSize) : ''
  return (
    <li
      className="flex min-h-9 min-w-0 items-start gap-2.5 px-2 py-1.5"
      data-slot="property-row"
    >
      <span
        aria-hidden
        className="mt-0.5 flex size-4 shrink-0 text-muted-foreground [&_svg]:size-4"
      >
        {doc.uploadMutation.isPending ? <Spinner /> : <FileUpIcon />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="sr-only">{t`PDF do certificado`}: </span>
        {document ? (
          <ActionAvailabilityGate availability={doc.downloadAvailability}>
            {({ disabled }) => (
              <button
                type="button"
                className="min-w-0 truncate text-start text-link text-sm hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
                onClick={() => doc.downloadMutation.mutate()}
                disabled={disabled || doc.downloadMutation.isPending}
                title={document.fileName}
              >
                {document.fileName}
              </button>
            )}
          </ActionAvailabilityGate>
        ) : null}
        <ActionAvailabilityGate availability={doc.uploadAvailability}>
          {({ disabled }) => (
            <button
              type="button"
              className={
                document
                  ? 'w-fit text-muted-foreground text-xs hover:text-foreground hover:underline disabled:no-underline'
                  : 'w-fit text-start text-muted-foreground text-sm hover:text-foreground hover:underline disabled:no-underline'
              }
              onClick={() => doc.inputRef.current?.click()}
              disabled={disabled || doc.uploadMutation.isPending}
            >
              {doc.uploadMutation.isPending && selectedFileName ? (
                <Trans>Enviando {selectedFileName}</Trans>
              ) : document ? (
                t`Substituir PDF · ${fileSize}`
              ) : (
                t`Anexar o PDF do certificado`
              )}
            </button>
          )}
        </ActionAvailabilityGate>
      </span>
      {doc.input}
    </li>
  )
}

export function StandardCertificateDocumentPanel({
  standard,
  prominent = false,
}: {
  standard: StandardDetail
  prominent?: boolean
}) {
  const doc = useCertificateDocument(standard)
  const document = doc.document
  const inputRef = doc.inputRef
  const selectedFileName = doc.selectedFileName
  const uploadAvailability = doc.uploadAvailability
  const downloadAvailability = doc.downloadAvailability
  const uploadMutation = doc.uploadMutation
  const downloadMutation = doc.downloadMutation

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-3.5 shadow-xs/5">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <CalibrationCertificateIcon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-medium text-sm">{t`Certificado original`}</h3>
          {document ? (
            <p className="mt-0.5 truncate text-muted-foreground text-xs">
              {document.fileName} · {formatFileSize(document.fileSize)}
            </p>
          ) : (
            <p className="mt-0.5 text-muted-foreground text-xs">
              {t`Nenhum PDF enviado para este padrão.`}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {document && (
          <ActionAvailabilityGate availability={downloadAvailability}>
            {({ disabled }) => (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => downloadMutation.mutate()}
                disabled={disabled || downloadMutation.isPending}
              >
                {downloadMutation.isPending ? (
                  <Spinner className="size-4" />
                ) : (
                  <DownloadIcon className="size-4" />
                )}
                {t`Baixar`}
              </Button>
            )}
          </ActionAvailabilityGate>
        )}
        <ActionAvailabilityGate availability={uploadAvailability}>
          {({ disabled }) => (
            <Button
              type="button"
              variant={prominent && !document ? 'default' : 'outline'}
              size="sm"
              onClick={() => inputRef.current?.click()}
              disabled={disabled || uploadMutation.isPending}
            >
              {uploadMutation.isPending ? (
                <Spinner className="size-4" />
              ) : (
                <CloudUploadIcon className="size-4" />
              )}
              {document ? t`Substituir PDF` : t`Enviar PDF`}
            </Button>
          )}
        </ActionAvailabilityGate>
      </div>
      {selectedFileName && uploadMutation.isPending && (
        <p className="text-muted-foreground text-xs">
          <Trans>Enviando {selectedFileName}</Trans>
        </p>
      )}
      {doc.input}
    </div>
  )
}
