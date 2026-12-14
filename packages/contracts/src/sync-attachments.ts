export const SYNC_ATTACHMENT_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
  "text/plain",
] as const;

export type SyncAttachmentMimeType =
  (typeof SYNC_ATTACHMENT_ALLOWED_MIME_TYPES)[number];

export const SYNC_ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024;

export function normalizeSyncAttachmentMimeType(
  mimeType: string,
): SyncAttachmentMimeType | null {
  const normalized = mimeType.trim().toLowerCase();
  return (
    SYNC_ATTACHMENT_ALLOWED_MIME_TYPES.find(
      (allowed) => allowed === normalized,
    ) ?? null
  );
}
