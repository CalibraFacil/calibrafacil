export const AUDIT_PACK_MAX_CERTIFICATES = 500;

export function auditPackTooLargeMessage(): string {
  return `O período selecionado tem mais de ${AUDIT_PACK_MAX_CERTIFICATES} certificados. Reduza o período e gere pacotes menores.`;
}
