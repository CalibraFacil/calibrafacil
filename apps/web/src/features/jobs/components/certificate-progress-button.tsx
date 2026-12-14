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

function defaultSteps(): ProgressStep[] {
  return [
    { label: t`Aprovando`, icon: CircleCheckIcon },
    { label: t`Gerando certificado`, icon: FileBadgeIcon },
    { label: t`Renderizando PDF`, icon: FileTextIcon },
    { label: t`Finalizando`, icon: SendIcon },
  ]
}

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
  status: ProgressStatus
  onApprove?: () => void
  disabled?: boolean
  idleLabel?: string
  idleObject?: string
  doneLabel?: string
  steps?: ProgressStep[]
  stepIntervalMs?: number
  className?: string
}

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
