const CPF_LENGTH = 11;
const CPF_BASE_LENGTH = 9;

export function normalizeCpf(value: string | null | undefined): string {
  return (value ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
}

function cpfCheckDigit(digits: string): number {
  let sum = 0;
  const firstWeight = digits.length + 1;
  for (let i = 0; i < digits.length; i++) {
    sum += (digits.charCodeAt(i) - 48) * (firstWeight - i);
  }
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

export function isValidCpf(value: string | null | undefined): boolean {
  const normalized = normalizeCpf(value);
  if (!/^\d{11}$/.test(normalized)) return false;
  if (/^(\d)\1{10}$/.test(normalized)) return false;
  const base = normalized.slice(0, CPF_BASE_LENGTH);
  const dv1 = cpfCheckDigit(base);
  const dv2 = cpfCheckDigit(base + String(dv1));
  return normalized.slice(CPF_BASE_LENGTH) === `${dv1}${dv2}`;
}

export function formatCpf(value: string | null | undefined): string {
  const n = normalizeCpf(value);
  if (n.length !== CPF_LENGTH) return n;
  return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}-${n.slice(9, 11)}`;
}
