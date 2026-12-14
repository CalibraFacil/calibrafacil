const PROTOCOL_RELATIVE = /^\/\//;

const SCHEME_PREFIX = /^[a-z][a-z0-9+.-]*:/i;

const TRAVERSAL = /\.\./;

export function isUnsafeDeepLinkPath(decodedPath: string) {
  return (
    PROTOCOL_RELATIVE.test(decodedPath) ||
    SCHEME_PREFIX.test(decodedPath) ||
    TRAVERSAL.test(decodedPath) ||
    hasControlCharacter(decodedPath)
  );
}

export function hasControlCharacter(value: string) {
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint <= 0x1f || codePoint === 0x7f) return true;
  }

  return false;
}
