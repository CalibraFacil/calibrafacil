'use client'

import { useState } from 'react'
import { AnimatePresence, motion, type Transition } from 'motion/react'
import {
  BadgeCheckIcon,
  CircleCheckIcon,
  FileBadgeIcon,
  FileTextIcon,
  SendIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'

import { cn } from '@calibra-facil/ui/utils'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

import { approveCommandLabel } from '@/features/jobs/approve-command'

type ProgressStatus = 'idle' | 'running' | 'done'
type ProgressStep = { label: string; icon: LucideIcon }

const spring: Transition = {
  type: 'spring',
  stiffness: 260,
  damping: 22,
  mass: 0.8,
}

/**
 * Cosmetic stages shown while the certificate renders. The backend exposes no
 * sub-progress (status goes straight GENERATING_PDF → APPROVED), so these only
 * reassure the user; real completion is driven by the `status` prop.
 */
function defaultSteps(): ProgressStep[] {
  return [
    { label: t`Aprovando`, icon: CircleCheckIcon },
    { label: t`Gerando certificado`, icon: FileBadgeIcon },
    { label: t`Renderizando PDF`, icon: FileTextIcon },
    { label: t`Finalizando`, icon: SendIcon },
  ]
}

/** Per-character spring reveal, used for the rotating step labels. */
function AnimatedText({
  text,
  className,
  delayStep = 0.014,
}: {
  text: string
  className?: string
  delayStep?: number
}) {
  return (
    <span className={cn('inline-flex', className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={text} className="inline-flex [will-change:transform]">
          {text.split('').map((char, i) => (
            <motion.span
              key={`${i}-${char}`}
              initial={{ y: 10, opacity: 0, scale: 0.5, filter: 'blur(2px)' }}
              animate={{ y: 0, opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={{ y: -10, opacity: 0, scale: 0.5, filter: 'blur(2px)' }}
              transition={{
                type: 'spring',
                stiffness: 240,
                damping: 16,
                mass: 1.2,
                delay: i * delayStep,
              }}
              className="inline-block"
              style={{ whiteSpace: char === ' ' ? 'pre' : undefined }}
            >
              {char}
            </motion.span>
          ))}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/**
 * Rotates through the cosmetic steps while mounted. Lives in its own component
 * so the interval starts when the running view appears and is cleared when it
 * unmounts (via useMountEffect's cleanup) — no useEffect, no leaked timer.
 */
function RunningSteps({
  steps,
  intervalMs,
}: {
  steps: ProgressStep[]
  intervalMs: number
}) {
  const [index, setIndex] = useState(0)

  useMountEffect(() => {
    const id = setInterval(() => {
      // Clamp at the last step; real completion ends the running state.
      setIndex((prev) => Math.min(prev + 1, steps.length - 1))
    }, intervalMs)
    return () => clearInterval(id)
  })

  const step = steps[Math.min(index, steps.length - 1)]

  return (
    <div className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap px-4">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={step.label}
          initial={{ opacity: 0, scale: 0, filter: 'blur(4px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
          exit={{ opacity: 0, scale: 0, filter: 'blur(4px)' }}
          transition={spring}
          className="flex shrink-0"
        >
          <step.icon className="size-5 text-foreground" />
        </motion.span>
      </AnimatePresence>
      <AnimatedText
        text={step.label}
        className="text-sm font-semibold text-foreground"
      />
    </div>
  )
}

interface CertificateProgressButtonProps {
  /** idle → click approves; running → certificate generating; done → ready. */
  status: ProgressStatus
  /** Fired by the idle button (e.g. open the approval dialog). */
  onApprove?: () => void
  disabled?: boolean
  idleLabel?: string
  /** The object after the idle label ("CAL-2026-0117"); dropped below 640 px. */
  idleObject?: string
  doneLabel?: string
  steps?: ProgressStep[]
  stepIntervalMs?: number
  className?: string
}

/**
 * Animated approve → generating → ready control for a calibration certificate.
 * Presentational: the parent maps job status (REVIEW / GENERATING_PDF /
 * APPROVED) onto `status`; this only animates between those states.
 */
function CertificateProgressButton({
  status,
  onApprove,
  disabled = false,
  idleLabel = approveCommandLabel(),
  idleObject,
  doneLabel = t`Certificado pronto`,
  steps = defaultSteps(),
  stepIntervalMs = 1500,
  className,
}: CertificateProgressButtonProps) {
  // The idle width follows its label (the object hides on a phone).
  const widths: Record<ProgressStatus, number | 'auto'> = {
    idle: 'auto',
    running: 268,
    done: 216,
  }

  return (
    <motion.div
      initial={false}
      animate={{ width: widths[status] }}
      transition={spring}
      className={cn(
        'relative flex h-10 items-center justify-center overflow-hidden rounded-lg',
        status === 'running'
          ? 'border-2 border-dashed border-border bg-card'
          : 'border-2 border-transparent',
        className,
      )}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {status === 'idle' && (
          <motion.button
            key="idle"
            type="button"
            onClick={onApprove}
            disabled={disabled}
            // The label animates one letter per span; name the button whole.
            aria-label={idleObject ? `${idleLabel} ${idleObject}` : idleLabel}
            initial={{ opacity: 0, scale: 0.8, filter: 'blur(4px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.8, filter: 'blur(4px)' }}
            transition={spring}
            className="flex h-full flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-primary px-4 text-primary-foreground shadow-xs transition-[filter] outline-none hover:brightness-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-64"
          >
            <CircleCheckIcon className="size-4.5" />
            <AnimatedText text={idleLabel} className="text-sm font-medium" />
            {idleObject ? (
              <span className="text-sm font-medium max-sm:hidden">
                {idleObject}
              </span>
            ) : null}
          </motion.button>
        )}

        {status === 'running' && (
          <motion.div
            key="running"
            initial={{ opacity: 0, scale: 0.8, filter: 'blur(4px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.8, filter: 'blur(4px)' }}
            transition={spring}
            className="flex h-full flex-1 items-center justify-center"
            aria-live="polite"
            aria-busy="true"
          >
            <RunningSteps steps={steps} intervalMs={stepIntervalMs} />
          </motion.div>
        )}

        {status === 'done' && (
          <motion.div
            key="done"
            initial={{ opacity: 0, scale: 0.8, filter: 'blur(4px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.8, filter: 'blur(4px)' }}
            transition={spring}
            className="flex h-full flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-primary px-4 text-primary-foreground"
          >
            <BadgeCheckIcon className="size-5" />
            <AnimatedText text={doneLabel} className="text-sm font-semibold" />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export { CertificateProgressButton }
