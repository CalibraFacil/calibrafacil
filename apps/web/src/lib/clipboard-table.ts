import { t } from '@lingui/core/macro'

export type ClipboardMatrix =
  | { ok: true; rows: string[][]; width: number }
  | { ok: false; error: string }

export function parseClipboardMatrix(text: string): ClipboardMatrix {
  const normalizedText = text.replace(/\r\n?/g, '\n')
  const lines = normalizedText.split('\n')
  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop()
  }

  if (lines.every((line) => line.trim() === '')) {
    return { ok: false, error: t`Nada para colar.` }
  }

  const delimiter = lines.some((line) => line.includes('\t'))
    ? '\t'
    : lines.some((line) => line.includes(';'))
      ? ';'
      : null

  const rows = lines.map((line) => (delimiter ? line.split(delimiter) : [line]))

  const width = rows[0].length
  if (!rows.every((cells) => cells.length === width)) {
    return {
      ok: false,
      error: t`O conteúdo colado tem um número irregular de colunas. Verifique a seleção na planilha.`,
    }
  }

  return { ok: true, rows, width }
}
