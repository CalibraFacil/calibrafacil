import { t } from '@lingui/core/macro'
import { CopyIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { toast } from '@calibra-facil/ui/toast-facade'

export function CopySelectionAction({
  values,
  label,
  copied,
}: {
  values: ReadonlyArray<string>
  label: string
  copied: (count: number) => string
}) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(values.join('\n'))
      toast.success(copied(values.length))
    } catch {
      toast.error(t`Não foi possível copiar para a área de transferência`)
    }
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={values.length === 0}
      onClick={() => void copy()}
    >
      <CopyIcon aria-hidden />
      {label}
    </Button>
  )
}
