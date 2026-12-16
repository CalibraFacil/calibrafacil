const isMacOS =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);

const MOD_KEY = isMacOS ? "⌘" : "Ctrl";

export function isMacPlatform(): boolean {
  return isMacOS;
}

export function shortcutKeys(key: string): Array<string> {
  return [MOD_KEY, key];
}
