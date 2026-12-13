import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { isValidCnpj } from "@calibra-facil/shared/cnpj";
import {
  ACCREDITATION_BODY_NAME_MAX_LENGTH,
  ACCREDITATION_NUMBER_MAX_LENGTH,
  accreditationNumberProblem,
  isAccreditationBodyCode,
  type AccreditationBodyCode,
} from "@calibra-facil/shared/accreditation";
import { isSupportedTimeZone } from "@calibra-facil/shared/calendar-date";

/**
 * The laboratory profile: CNPJ, the accreditation claim (accrediting body,
 * number, active toggle, vigência window), the legal-metrology repair
 * authorization, the address, the contacts and the technical manager.
 *
 * These fields are written by the laboratory's own route
 * (`PATCH /api/organization/profile`), never through Better Auth's
 * `organization/update` (every one of them is `input: false` there): the route
 * checks the member's role and records an audit event.
 *
 * Semantics of a field in the body:
 *   - absent / `undefined`  the stored value is left as it is;
 *   - `null` or `""`        the stored value is cleared;
 *   - a string              the trimmed value is stored.
 * The vigência bounds are ISO-8601 instants (the web anchors a laboratory day at
 * its start or end); a value that is not a date is refused.
 *
 * `timeZone` is the laboratory's IANA zone ("America/Toronto"), refused unless
 * the runtime supports it; it cannot be cleared (absent leaves it as it is).
 */
const profileText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null));

const validEmail = z.email();

/** An http(s) address; a bare host such as `www.lab.com.br` is read as https. */
function isWebsite(value: string): boolean {
  try {
    const url = new URL(
      /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`,
    );
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.hostname.includes(".")
    );
  } catch {
    return false;
  }
}

/**
 * The accrediting body: one of ACCREDITATION_BODY_CODES ("cgcre", "a2la", ...,
 * "other"); null or "" clears it.
 */
const accreditationBodyCode = z
  .string()
  .trim()
  .nullish()
  .refine(
    (value) => !value || isAccreditationBodyCode(value),
    uiText("Organismo de acreditação desconhecido"),
  )
  .transform((value): AccreditationBodyCode | null | undefined =>
    value === undefined
      ? undefined
      : value && isAccreditationBodyCode(value)
        ? value
        : null,
  );

const profileInstant = z
  .string()
  .trim()
  .nullish()
  .refine(
    (value) => !value || !Number.isNaN(new Date(value).getTime()),
    uiText("Data inválida"),
  )
  .transform((value) => (value === undefined ? undefined : value || null));

export const UpdateOrganizationProfileSchema = z
  .object({
    cnpj: profileText(32).refine(
      (value) => !value || isValidCnpj(value),
      uiText("CNPJ inválido"),
    ),
    // Stored exactly as typed (trimmed): only its length and characters are
    // checked, never rewritten ("7486.01" stays "7486.01").
    accreditationNumber: profileText(ACCREDITATION_NUMBER_MAX_LENGTH).refine(
      (value) => !value || accreditationNumberProblem(value) === null,
      uiText(
        "O número de acreditação aceita letras, números, espaços e os separadores . , - / ( ) # :",
      ),
    ),
    accreditationBodyCode,
    // The body's name when the code is "other".
    accreditationBody: profileText(ACCREDITATION_BODY_NAME_MAX_LENGTH),
    accreditationActive: z.boolean().optional(),
    accreditationValidFrom: profileInstant,
    accreditationValidUntil: profileInstant,
    permissionariaAuthorizationNumber: profileText(64),
    permissionariaAuthorizationState: profileText(2),
    street: profileText(200),
    number: profileText(32),
    complement: profileText(120),
    neighbourhood: profileText(120),
    city: profileText(120),
    state: profileText(64),
    cep: profileText(16),
    phone: profileText(40),
    email: profileText(254).refine(
      (value) => !value || validEmail.safeParse(value).success,
      uiText("E-mail inválido"),
    ),
    website: profileText(254).refine(
      (value) => !value || isWebsite(value),
      uiText("Endereço do site inválido"),
    ),
    technicalManagerName: profileText(160),
    technicalManagerTitle: profileText(160),
    timeZone: z
      .string()
      .trim()
      .refine(isSupportedTimeZone, uiText("Fuso horário inválido"))
      .optional(),
  })
  .refine(
    (value) =>
      !value.accreditationValidFrom ||
      !value.accreditationValidUntil ||
      new Date(value.accreditationValidFrom).getTime() <=
        new Date(value.accreditationValidUntil).getTime(),
    {
      message: uiText("O início da vigência não pode ser posterior ao fim"),
      path: ["accreditationValidUntil"],
    },
  );
