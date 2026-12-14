export type SecretEncryptionBackend = {
  isEncryptionAvailable(): boolean;
  getSelectedStorageBackend(): string;
};

const linuxProtectedBackends: ReadonlySet<string> = new Set([
  "gnome_libsecret",
  "kwallet",
  "kwallet5",
  "kwallet6",
]);

export function isSecretEncryptionAvailable(
  storage: SecretEncryptionBackend,
  platform: NodeJS.Platform = process.platform,
): boolean {
  if (!storage.isEncryptionAvailable()) return false;
  if (platform !== "linux") return true;

  return linuxProtectedBackends.has(storage.getSelectedStorageBackend());
}
