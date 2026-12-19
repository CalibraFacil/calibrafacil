import {
  compiledMethodSnapshotSchema,
  type CompiledMethodSnapshot,
} from '@calibra-facil/contracts'
import { type OfficialCompiledExecution } from './types'
import { toRecord } from '@calibra-facil/shared/record'

const COMPILED_EXECUTION_KEY = '__compiledExecution'

export function readCompiledMethodSnapshot(
  value: unknown,
): CompiledMethodSnapshot | null {
  const parsed = compiledMethodSnapshotSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

function text(
  record: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = record[key]
  return typeof value === 'string' ? value : undefined
}

function toOfficialCompiledExecution(
  value: unknown,
): OfficialCompiledExecution | null {
  const record = toRecord(value)
  if (Object.keys(record).length === 0) {
    return null
  }
  const engine = toRecord(record.engine)

  return {
    methodFingerprint: text(record, 'methodFingerprint'),
    inputFingerprint: text(record, 'inputFingerprint'),
    resultFingerprint: text(record, 'resultFingerprint'),
    engineVersion: text(engine, 'engineVersion'),
    contractVersion: text(engine, 'contractVersion'),
    moduleSha256: text(engine, 'moduleSha256'),
    calls: Array.isArray(record.calls) ? record.calls.length : undefined,
    diagnostics: Array.isArray(record.diagnostics)
      ? record.diagnostics
      : undefined,
  }
}

export function getOfficialCompiledExecution(
  results: Record<string, unknown> | null,
): OfficialCompiledExecution | null {
  const value = results?.[COMPILED_EXECUTION_KEY]
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  return toOfficialCompiledExecution(value)
}
