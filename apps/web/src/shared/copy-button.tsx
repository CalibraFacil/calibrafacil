import { useRef, useState, type RefObject } from 'react'
import { Copy01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { Button } from '@calibra-facil/ui/button'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

const FEEDBACK_MS = 1800

/**
 * Copies `value` to the clipboard from a button that says what it copies.
 *
 * - The accessible name stays `Copiar {subject}` (it does not swap to
 *   "Copiado": a changed name on the focused button is not reliably
 *   announced); a polite live region says `Copiado: {subject}` instead, and
 *   the icon turns into a check for a moment for everyone else.
 * - `subject` names the record ("o valor do registro TXT de portal.lab.com"),
 *   so a list of copy buttons is not a list of identical "Copiar".
 * - A blocked or missing clipboard says so. With `selectOnFailure` pointing at
 *   the element that shows the value, the value is selected for Ctrl+C
 *   instead of leaving the user with a bare error.
 * - The feedback timer is cleared when the button unmounts.
 *
 * `text` shows a visible label next to the icon (`{ idle: 'Copiar', done:
 * 'Copiado' }`); without it the button is icon-only.
 */
export function CopyButton({
  value,
  subject,
  text,
  selectOnFailure,
  className,
}: {
  value: string
  /** What is copied, in the middle of a sentence: "o nome do registro CNAME". */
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
      toast.info('Texto selecionado. Copie com Ctrl+C.')
      return
    }
    toast.error('Não foi possível copiar. Selecione o texto e copie à mão.')
  }

  const copy = async () => {
    // Without a secure context there is no clipboard API at all.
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
        aria-label={`Copiar ${subject}`}
        className={className}
        onClick={() => void copy()}
      >
        <HugeiconsIcon
          icon={copied ? Tick02Icon : Copy01Icon}
          className={copied ? 'text-success-foreground' : undefined}
        />
        {text ? (copied ? text.done : text.idle) : null}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? `Copiado: ${subject}` : ''}
      </span>
    </>
  )
}
