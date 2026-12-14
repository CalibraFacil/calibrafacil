export function stableLocalNumericId(value: string) {
  let hash = 0;
  for (const char of value) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return hash;
}

export function localRecordPublicId(row: {
  publicId: string | null;
  remoteId: number | null;
  localId: string;
}): string {
  return (
    row.publicId ?? String(row.remoteId ?? stableLocalNumericId(row.localId))
  );
}
