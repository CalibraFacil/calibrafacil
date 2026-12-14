const ALWAYS_ESCAPE = new Set(["^", "~", "_", "\\"]);

export function escapeZplField(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let out = "";

  for (const byte of bytes) {
    const isPrintableAscii = byte >= 0x20 && byte <= 0x7e;
    const char = String.fromCharCode(byte);

    if (isPrintableAscii && !ALWAYS_ESCAPE.has(char)) {
      out += char;
    } else {
      out += `_${byte.toString(16).toUpperCase().padStart(2, "0")}`;
    }
  }

  return out;
}
