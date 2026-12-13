import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { useRef } from 'react'

import {
  AccreditationSealSvg,
  AccreditationTextMark,
} from '@calibra-facil/documents'
import {
  accreditationBodyName,
  type AccreditationStatus,
} from '@calibra-facil/shared'

import './accreditation-seal-preview.css'

const STATUS_HINTS: Record<AccreditationStatus, MessageDescriptor> = {
  inactive: msg`Ative a acreditação para emitir o selo nos certificados de métodos com escopo acreditado.`,
  incomplete: msg`Informe o organismo e o número de acreditação para concluir a ativação.`,
  active: msg`Acreditação ativa. O selo será emitido nos certificados de métodos com escopo acreditado.`,
  expired: msg`Vigência da acreditação expirada (ou ainda não iniciada). Certificados são emitidos SEM o selo até a janela ser atualizada.`,
}

const TEXT_STATUS_HINTS: Partial<
  Record<AccreditationStatus, MessageDescriptor>
> = {
  inactive: msg`Ative a acreditação para imprimir o organismo e o número nos certificados de métodos com escopo acreditado.`,
  active: msg`Acreditação ativa. Os certificados de métodos com escopo acreditado trazem este bloco, com o organismo e o número como você os digitou.`,
  expired: msg`Vigência da acreditação expirada (ou ainda não iniciada). Certificados são emitidos SEM a acreditação até a janela ser atualizada.`,
}

/**
 * Live preview of what the issued certificate prints for the accreditation,
 * for the ISO 17025 settings card.
 *
 * Cgcre (or no body chosen yet): the canonical seal, dimmed while the
 * accreditation is inactive/incomplete; once active it gains the holographic
 * tilt treatment (presentation only — issued documents always receive the
 * canonical artwork). Any other body: the text block the certificate prints
 * instead (no artwork outside Cgcre), dimmed the same way while inactive.
 */
export function AccreditationSealPreview({
  status,
  accreditationNumber,
  bodyCode,
  bodyName,
}: {
  status: AccreditationStatus
  accreditationNumber: string
  /** '' = not chosen yet. */
  bodyCode: string
  /** The free-text name, for 'other'. */
  bodyName: string
}) {
  const isText = bodyCode !== '' && bodyCode !== 'cgcre'
  return (
    <div className="flex flex-col items-center gap-3">
      {isText ? (
        <div
          className={
            status === 'active'
              ? 'flex w-48 justify-center'
              : 'flex w-48 justify-center opacity-55 grayscale'
          }
        >
          <AccreditationTextMark
            bodyName={accreditationBodyName({
              accreditationBodyCode: bodyCode,
              accreditationBody: bodyName,
            })}
            numberText={accreditationNumber.trim()}
            style={{ fontSize: '13px', width: '100%' }}
          />
        </div>
      ) : (
        <HoloSeal status={status} accreditationNumber={accreditationNumber} />
      )}
      <p className="text-muted-foreground max-w-60 text-center text-xs leading-relaxed">
        {i18n._(
          (isText ? TEXT_STATUS_HINTS[status] : undefined) ??
            STATUS_HINTS[status],
        )}
      </p>
    </div>
  )
}

function HoloSeal({
  status,
  accreditationNumber,
}: {
  status: AccreditationStatus
  accreditationNumber: string
}) {
  const sealRef = useRef<HTMLDivElement>(null)
  const isActive = status === 'active'

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const seal = sealRef.current
    if (!seal) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rect = seal.getBoundingClientRect()
    seal.classList.remove('accreditation-seal--leaving')
    seal.style.setProperty(
      '--mx',
      ((event.clientX - rect.left) / rect.width).toFixed(3),
    )
    seal.style.setProperty(
      '--my',
      ((event.clientY - rect.top) / rect.height).toFixed(3),
    )
  }

  const handlePointerLeave = () => {
    const seal = sealRef.current
    if (!seal) return
    seal.classList.add('accreditation-seal--leaving')
    seal.style.setProperty('--mx', '0.5')
    seal.style.setProperty('--my', '0.5')
  }

  return (
    <div className="accreditation-seal-stage">
      <div
        ref={sealRef}
        className={
          isActive
            ? 'accreditation-seal accreditation-seal--holo'
            : 'accreditation-seal accreditation-seal--idle'
        }
        onPointerMove={isActive ? handlePointerMove : undefined}
        onPointerLeave={isActive ? handlePointerLeave : undefined}
      >
        <AccreditationSealSvg
          accreditationNumber={accreditationNumber}
          effect={isActive ? 'holo' : 'none'}
          width={140}
        />
      </div>
    </div>
  )
}
