import { t } from '@lingui/core/macro'
import { useRef, useState, type RefObject } from 'react'
import { CheckIcon, CopyIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

const FEEDBACK_MS = 1800

export function CopyButton({
  value,
  subject,
  text,
  selectOnFailure,
  className,
}: {
  value: string
  subject: string
  text?: { idle: string; done: string }
  selectOnFailure?: RefObject<HTMLElement | null>
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useMountEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  })

  const fail = () => {
    const target = selectOnFailure?.current
    if (target) {
      window.getSelection()?.selectAllChildren(target)
      toast.info(t`Texto selecionado. Copie com Ctrl+C.`)
      return
    }
    toast.error(t`Não foi possível copiar. Selecione o texto e copie à mão.`)
  }

  const copy = async () => {
    if (!navigator.clipboard) {
      fail()
      return
    }
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      fail()
      return
    }
    setCopied(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), FEEDBACK_MS)
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size={text ? 'xs' : 'icon-xs'}
        aria-label={t`Copiar ${subject}`}
        className={className}
        onClick={() => void copy()}
      >
        {copied ? (
          <CheckIcon className="text-success-foreground" />
        ) : (
          <CopyIcon />
        )}
        {text ? (copied ? text.done : text.idle) : null}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? t`Copiado: ${subject}` : ''}
      </span>
    </>
  )
}
