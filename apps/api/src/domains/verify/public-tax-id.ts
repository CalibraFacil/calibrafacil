import { normalizeCpf } from "@calibra-facil/shared/cpf";
import {
  formatSubjectIdentifier,
  type SubjectIdentifier,
} from "@calibra-facil/shared/subject-identifier";

export function publicSubjectIdentifier(
  identifier: SubjectIdentifier | null | undefined,
): SubjectIdentifier | null {
  if (!identifier) return null;
  if (identifier.scheme !== "BR_CPF") {
    return { ...identifier, value: formatSubjectIdentifier(identifier) };
  }
  const digits = normalizeCpf(identifier.value);
  if (digits.length !== 11) return null;
  return {
    ...identifier,
    value: `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`,
  };
}

export function withPublicSigner<
  T extends { signer?: { identifier: SubjectIdentifier | null } | null },
>(verdict: T): T {
  if (!verdict.signer) return verdict;
  return {
    ...verdict,
    signer: {
      ...verdict.signer,
      identifier: publicSubjectIdentifier(verdict.signer.identifier),
    },
  };
}
