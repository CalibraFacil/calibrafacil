import { notFound } from '@tanstack/react-router'
import { isRecordPublicId } from '@calibra-facil/shared/route-identifiers'

export function requireRecordPublicId(value: string): void {
  if (!isRecordPublicId(value)) throw notFound()
}
