export const DESKTOP_REQUEST_BODY_LIMIT_BYTES = 32 * 1024 * 1024

const BINARY_CHUNK_SIZE = 0x8000

export class DesktopRequestBodyTooLargeError extends Error {
  constructor(readonly byteLength: number) {
    super(
      `O arquivo tem ${formatMegabytes(byteLength)} MB e excede o limite de ${formatMegabytes(
        DESKTOP_REQUEST_BODY_LIMIT_BYTES,
      )} MB para envio pelo aplicativo desktop.`,
    )
    this.name = 'DesktopRequestBodyTooLargeError'
  }
}

function formatMegabytes(bytes: number) {
  return Math.round((bytes / (1024 * 1024)) * 10) / 10
}

export function assertDesktopRequestBodyWithinLimit(
  byteLength: number | null,
  limitBytes: number = DESKTOP_REQUEST_BODY_LIMIT_BYTES,
): void {
  if (byteLength === null) return
  if (byteLength <= limitBytes) return

  throw new DesktopRequestBodyTooLargeError(byteLength)
}

export function encodeDesktopRequestBody(
  buffer: ArrayBuffer,
  limitBytes: number = DESKTOP_REQUEST_BODY_LIMIT_BYTES,
): string {
  if (buffer.byteLength > limitBytes) {
    throw new DesktopRequestBodyTooLargeError(buffer.byteLength)
  }

  const bytes = new Uint8Array(buffer)
  let binary = ''

  for (let index = 0; index < bytes.length; index += BINARY_CHUNK_SIZE) {
    binary += String.fromCharCode(
      ...bytes.subarray(index, index + BINARY_CHUNK_SIZE),
    )
  }

  return btoa(binary)
}
