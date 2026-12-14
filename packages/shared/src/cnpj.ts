const CNPJ_LENGTH = 14;
const CNPJ_BASE_LENGTH = 12;

export function normalizeCnpj(value: string | null | undefined): string {
  return (value ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
}

export function computeCnpjCheckDigits(base12: string): string {
  if (base12.length !== CNPJ_BASE_LENGTH) {
    throw new Error(
      `computeCnpjCheckDigits expects a 12-char base, received ${base12.length}`,
    );
  }
  const dv1 = checkDigit(base12);
  const dv2 = checkDigit(base12 + String(dv1));
  return `${dv1}${dv2}`;
}

function checkDigit(chars: string): number {
  let sum = 0;
  for (let i = 0; i < chars.length; i++) {
    const fromRight = chars.length - 1 - i;
    const weight = (fromRight % 8) + 2;
    sum += (chars.charCodeAt(i) - 48) * weight;
  }
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

export function isValidCnpj(value: string | null | undefined): boolean {
  const normalized = normalizeCnpj(value);
  if (normalized.length !== CNPJ_LENGTH) return false;
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(normalized)) return false;
  if (/^(.)\1{13}$/.test(normalized)) return false;
  const base = normalized.slice(0, CNPJ_BASE_LENGTH);
  return computeCnpjCheckDigits(base) === normalized.slice(CNPJ_BASE_LENGTH);
}

export function formatCnpj(value: string | null | undefined): string {
  const n = normalizeCnpj(value);
  if (n.length !== CNPJ_LENGTH) return n;
  return `${n.slice(0, 2)}.${n.slice(2, 5)}.${n.slice(5, 8)}/${n.slice(8, 12)}-${n.slice(12, 14)}`;
}
