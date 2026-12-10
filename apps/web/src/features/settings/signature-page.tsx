import { useCallback, useRef, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CloudUploadIcon,
  Delete02Icon,
  Image02Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { DigitalSignatureIcon } from '@calibra-facil/ui/metrology-icons'

import { calibraApi } from '@/utils/api'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { Button } from '@calibra-facil/ui/button'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { useMySignatureData } from '@/features/settings/queries'
import { cn } from '@calibra-facil/ui/utils'
import { settingsKeys } from '@/features/settings/keys'

import { settingsFocusTarget } from './focus'
import {
  SettingsLoadError,
  SettingsPage,
  SettingsSection,
} from './settings-page'

const PAGE_TITLE = 'Assinatura digital'
const PAGE_DESCRIPTION =
  'A imagem da sua assinatura manuscrita, impressa nos certificados de calibração que você aprova.'

const TIPS = [
  'Assine em papel branco com caneta preta ou azul escura.',
  'Digitalize ou fotografe com boa iluminação.',
  'Remova o fundo em um editor de imagens.',
  'Salve como PNG para preservar a transparência.',
]

export function SignatureSettingsPage() {
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isDragOver, setIsDragOver] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)

  const {
    data: signatureData,
    isLoading,
    error: signatureError,
    refetch: refetchSignature,
    isRefetching: isRefetchingSignature,
  } = useMySignatureData()

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      calibraApi.signatures.uploadMine(file, { fileName: file.name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: settingsKeys.mySignature })
      setPreviewUrl(null)
      toast.success('Assinatura salva com sucesso!')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => calibraApi.signatures.deleteMine(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: settingsKeys.mySignature })
      setConfirmRemove(false)
      toast.success('Assinatura removida')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const handleFileSelect = useCallback(
    (file: File) => {
      if (file.type !== 'image/png') {
        toast.error('Apenas arquivos PNG são permitidos')
        return
      }

      if (file.size > 500 * 1024) {
        toast.error('Arquivo muito grande. Máximo 500KB.')
        return
      }

      const reader = new FileReader()
      reader.onload = (e) => {
        const result = e.target?.result
        if (typeof result === 'string') {
          setPreviewUrl(result)
        }
      }
      reader.readAsDataURL(file)

      uploadMutation.mutate(file)
    },
    [uploadMutation],
  )

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragOver(false)

      const file = e.dataTransfer.files[0]
      if (file) {
        handleFileSelect(file)
      }
    },
    [handleFileSelect],
  )

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (file) {
        handleFileSelect(file)
      }
    },
    [handleFileSelect],
  )

  if (isLoading) {
    return <SignatureSkeleton />
  }

  // An upload zone drawn without knowing whether a signature exists would
  // invite replacing one the page could not see.
  if (!signatureData) {
    return (
      <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <SettingsLoadError
          error={signatureError}
          what="a sua assinatura"
          onRetry={() => void refetchSignature()}
          retrying={isRefetchingSignature}
        />
      </SettingsPage>
    )
  }

  const hasSignature = Boolean(signatureData?.hasSignature)
  const signatureUrl =
    previewUrl || (signatureData?.hasSignature ? signatureData.url : null)
  const isUploading = uploadMutation.isPending
  const isDeleting = deleteMutation.isPending

  return (
    <SettingsPage
      title={PAGE_TITLE}
      description={PAGE_DESCRIPTION}
      titleAdornment={
        <StatusBadge tone={hasSignature ? 'ok' : 'neutral'}>
          {hasSignature ? 'Configurada' : 'Não configurada'}
        </StatusBadge>
      }
      primaryAction={
        <Button
          onClick={() => fileInputRef.current?.click()}
          loading={isUploading}
          disabled={isDeleting}
        >
          <HugeiconsIcon icon={CloudUploadIcon} />
          {hasSignature ? 'Trocar imagem' : 'Enviar assinatura'}
        </Button>
      }
      menuActions={
        hasSignature
          ? [
              {
                label: 'Remover assinatura',
                icon: Delete02Icon,
                destructive: true,
                onClick: () => setConfirmRemove(true),
                disabled: isDeleting || isUploading,
              },
            ]
          : undefined
      }
    >
      <div className="flex flex-col">
        <SettingsSection
          title="Imagem"
          description="PNG com fundo transparente, até 500 KB. Recomendado: 400 × 150 pixels."
        >
          <div
            className={cn(
              'relative overflow-hidden rounded-xl border border-dashed transition-colors',
              isDragOver ? 'border-primary bg-primary/4' : 'bg-muted/32',
              signatureUrl && 'border-solid bg-card',
              isUploading && 'pointer-events-none opacity-70',
            )}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            {signatureUrl ? (
              <div className="flex min-h-56 flex-col items-center justify-center gap-3 p-6">
                {/* The certificate is white paper: preview the image on it. */}
                <div className="rounded-lg bg-white p-4 shadow-xs ring-1 ring-black/8">
                  <img
                    src={signatureUrl}
                    alt="Sua assinatura"
                    className="max-h-32 max-w-[280px] object-contain"
                  />
                </div>
                <p className="text-muted-foreground text-xs">
                  {isUploading
                    ? 'Salvando…'
                    : 'Como aparece no certificado, sobre o papel branco'}
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="flex min-h-56 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl p-6 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className={cn(
                    'mb-3 flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground',
                    isDragOver && 'bg-primary/12 text-primary',
                  )}
                >
                  <HugeiconsIcon
                    icon={isDragOver ? Image02Icon : DigitalSignatureIcon}
                    aria-hidden
                    className="size-6"
                  />
                </span>
                <span className="font-medium text-sm">
                  {isDragOver
                    ? 'Solte o arquivo aqui'
                    : 'Arraste sua assinatura ou clique para selecionar'}
                </span>
                <span className="text-muted-foreground text-sm">
                  PNG transparente, máximo 500 KB
                </span>
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png"
              aria-label="Arquivo da assinatura"
              onChange={(event) => {
                handleInputChange(event)
                event.target.value = ''
              }}
              className="hidden"
              disabled={isUploading}
            />
          </div>
        </SettingsSection>

        <SettingsSection
          title="Como preparar"
          description="Uma imagem limpa fica nítida no PDF do certificado."
        >
          <ol className="flex flex-col gap-3">
            {TIPS.map((tip, index) => (
              <li key={tip} className="flex items-start gap-3 text-sm">
                <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-muted font-medium text-muted-foreground text-xs tabular-nums">
                  {index + 1}
                </span>
                <span className="text-muted-foreground">{tip}</span>
              </li>
            ))}
          </ol>
        </SettingsSection>
      </div>

      <ConfirmActionDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        destructive
        pending={isDeleting}
        title="Remover a imagem da sua assinatura?"
        description="Os certificados que você aprovar a partir de agora saem sem a imagem da assinatura. Certificados já emitidos não mudam. Você pode enviar outra imagem depois."
        confirmLabel="Remover assinatura"
        finalFocus={settingsFocusTarget}
        onConfirm={() => deleteMutation.mutate()}
      />
    </SettingsPage>
  )
}

function SignatureSkeleton() {
  return (
    <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-56 w-full max-w-2xl rounded-xl" />
        <Skeleton className="h-24 w-full max-w-2xl" />
      </div>
    </SettingsPage>
  )
}
