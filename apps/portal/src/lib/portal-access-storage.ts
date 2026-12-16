import { PORTAL_ACCESS_KEY } from "@calibra-facil/shared/client-storage-keys";

export type AccessStorage = Pick<Storage, "getItem" | "setItem">;

const ACCESS_ID_PATTERN = /^\d+$/;

export function parseAccessId(value: string | null | undefined): number | null {
  if (!value || !ACCESS_ID_PATTERN.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function browserAccessStorage(): AccessStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readSelection(storage: AccessStorage | null): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(PORTAL_ACCESS_KEY);
  } catch {
    return null;
  }
}

export function readStoredAccessId(
  storage: AccessStorage | null = browserAccessStorage(),
): number | null {
  return parseAccessId(readSelection(storage));
}

export function storeActiveAccessId(
  accessId: number,
  storage: AccessStorage | null = browserAccessStorage(),
) {
  if (!storage) return;
  try {
    storage.setItem(PORTAL_ACCESS_KEY, String(accessId));
  } catch {}
}
