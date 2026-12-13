import { t } from '@lingui/core/macro'
import { useMutation } from '@tanstack/react-query'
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

import { calibraApi } from '@/utils/api'

import {
  EMPTY_LINK_FORM,
  buildLinkPayload,
  validateLinkForm,
  type LinkNfseErrors,
  type LinkNfseForm,
} from './forms'

/**
 * Links a note issued elsewhere (the national web emitter, the accountant) to
 * a billing document: by its access key, its XML, or both.
 */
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
          description={t`50 caracteres, como no DANFSe. Com o XML, a chave é lida do arquivo.`}
          error={errors.accessKey}
        >
          <Input
            className="font-mono tabular-nums"
            value={form.accessKey}
            readOnly={pending}
            onChange={(event) => set('accessKey', event.target.value)}
          />
        </Field>
        <Field
          label={t`XML da NFS-e`}
          description={t`O arquivo da nota autorizada. É o documento fiscal: fica guardado e o cliente pode baixá-lo no portal.`}
          error={errors.xml}
        >
          <Input
            type="file"
            accept=".xml,application/xml,text/xml"
            disabled={pending}
            className="cursor-pointer"
            onChange={(event) => set('xml', event.target.files?.[0] ?? null)}
          />
        </Field>
        <Field
          label={t`PDF do DANFSe`}
          description={t`Opcional.`}
          error={errors.pdf}
        >
          <Input
            type="file"
            accept=".pdf,application/pdf"
            disabled={pending}
            className="cursor-pointer"
            onChange={(event) => set('pdf', event.target.files?.[0] ?? null)}
          />
        </Field>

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
