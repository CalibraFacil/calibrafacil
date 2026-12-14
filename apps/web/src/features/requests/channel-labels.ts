import { t } from '@lingui/core/macro'
import type { CalibrationRequestChannel } from '@calibra-facil/schemas/machines'

export function requestChannelPhrase(
  channel: CalibrationRequestChannel | undefined,
): string | null {
  switch (channel) {
    case 'phone':
      return t`recebida por telefone`
    case 'email':
      return t`recebida por e-mail`
    case 'api':
      return t`recebida pela API`
    default:
      return null
  }
}

export function requestChannelLabel(
  channel: CalibrationRequestChannel | undefined,
): string {
  switch (channel) {
    case 'phone':
      return t`Telefone`
    case 'email':
      return t`E-mail`
    case 'api':
      return t`API`
    default:
      return t`Portal do cliente`
  }
}
