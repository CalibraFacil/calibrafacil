export function publicTaxId(value: string | null | undefined): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length === 11) {
    return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
  }
  if (digits.length === 14) return value;
  return null;
}

export function withPublicSigner<
  T extends { signer?: { cpfCnpj: string | null } | null },
>(verdict: T): T {
  if (!verdict.signer) return verdict;
  return {
    ...verdict,
    signer: { ...verdict.signer, cpfCnpj: publicTaxId(verdict.signer.cpfCnpj) },
  };
}
