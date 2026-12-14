import { t } from '@lingui/core/macro'
import { useMutation } from '@tanstack/react-query'
import { CircleCheckIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import type { NfseLinkWarning } from '@calibra-facil/contracts'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { calibraApi } from '@/utils/api'

import {
  EMPTY_LINK_FORM,
  accessKeyProgress,
  buildLinkPayload,
  formatFileSize,
  validateLinkForm,
  type LinkNfseErrors,
  type LinkNfseForm,
} from './forms'

const KEY_LENGTH = 50

function ChosenFile({
  file,
  disabled,
  onRemove,
}: {
  file: File
  disabled: boolean
  onRemove: () => void
}) {
  const name = file.name
  return (
    <span
      data-slot="nfse-chosen-file"
      className="flex min-w-0 items-center gap-2 rounded-lg border bg-muted/40 py-1 ps-2.5 pe-1 text-sm"
    >
      <span className="min-w-0 flex-1 truncate font-mono text-xs">{name}</span>
      <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
        {formatFileSize(file.size)}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={t`Remover ${name}`}
        disabled={disabled}
        onClick={onRemove}
      >
        <XIcon />
      </Button>
    </span>
  )
}

export function LinkNfseDialog({
  billingDocumentId,
  onLinked,
  onCancel,
}: {
  billingDocumentId: number
  onLinked: (warnings: NfseLinkWarning[]) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState<LinkNfseForm>(EMPTY_LINK_FORM)
  const [errors, setErrors] = useState<LinkNfseErrors>({})

  const linkMutation = useMutation({
    mutationFn: async () =>
      calibraApi.nfse.linkDocument({
        body: await buildLinkPayload(billingDocumentId, form),
      }),
    onSuccess: (result) => onLinked(result.warnings),
  })
  const pending = linkMutation.isPending

  const set = <K extends keyof LinkNfseForm>(
    key: K,
    value: LinkNfseForm[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => ({ ...previous, [key]: undefined }))
  }
  const key = accessKeyProgress(form.accessKey)
  const typed = key.length

  return (
    <DialogContent>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (pending) return
          const found = validateLinkForm(form)
          setErrors(found)
          if (Object.keys(found).length === 0) linkMutation.mutate()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t`Vincular NFS-e`}</DialogTitle>
          <DialogDescription>
            {t`Para uma nota já emitida fora do sistema, no emissor nacional ou pelo contador. Informe a chave de acesso, envie o XML, ou os dois. Nada é enviado ao sistema nacional.`}
          </DialogDescription>
        </DialogHeader>

        <Field
          label={t`Chave de acesso`}
          description={
            <span className="flex flex-wrap justify-between gap-x-3">
              <span>{t`50 caracteres, como no DANFSe. Com o XML, a chave é lida do arquivo.`}</span>
              {typed > 0 ? (
                <span
                  data-slot="nfse-key-progress"
                  className={cn(
                    'inline-flex items-center gap-1 tabular-nums',
                    key.valid && STATUS_TONE.ok.text,
                  )}
                >
                  {key.valid ? (
                    <CircleCheckIcon aria-hidden className="size-3.5" />
                  ) : null}
                  {key.valid ? t`Chave completa` : t`${typed} de ${KEY_LENGTH}`}
                </span>
              ) : null}
            </span>
          }
          error={errors.accessKey}
        >
          <Input
            className="font-mono tabular-nums"
            value={form.accessKey}
            readOnly={pending}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => set('accessKey', event.target.value)}
          />
        </Field>
        <Field
          label={t`XML da NFS-e`}
          description={t`O arquivo da nota autorizada. É o documento fiscal: fica guardado e o cliente pode baixá-lo no portal. Com ele, a assinatura da nota é conferida na hora.`}
          error={errors.xml}
        >
          {form.xml ? (
            <ChosenFile
              file={form.xml}
              disabled={pending}
              onRemove={() => set('xml', null)}
            />
          ) : (
            <Input
              type="file"
              accept=".xml,application/xml,text/xml"
              disabled={pending}
              className="cursor-pointer"
              onChange={(event) => set('xml', event.target.files?.[0] ?? null)}
            />
          )}
        </Field>
        <Field
          label={t`PDF do DANFSe`}
          description={t`Opcional.`}
          error={errors.pdf}
        >
          {form.pdf ? (
            <ChosenFile
              file={form.pdf}
              disabled={pending}
              onRemove={() => set('pdf', null)}
            />
          ) : (
            <Input
              type="file"
              accept=".pdf,application/pdf"
              disabled={pending}
              className="cursor-pointer"
              onChange={(event) => set('pdf', event.target.files?.[0] ?? null)}
            />
          )}
        </Field>

        <p className="text-muted-foreground text-sm">
          {t`Só com a chave, a nota fica guardada e aparece no portal do cliente depois de conferida no sistema nacional.`}
        </p>

        {linkMutation.error ? (
          <Alert variant="error">
            <AlertDescription>{linkMutation.error.message}</AlertDescription>
          </Alert>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={onCancel}
          >
            {t`Cancelar`}
          </Button>
          <Button type="submit" loading={pending}>
            {t`Vincular nota`}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
