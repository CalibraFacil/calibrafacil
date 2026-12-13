/**
 * Builds the request that registers an event on an NFS-e (`pedRegEvento` of
 * the national layout v1.02). One event is built here: the cancellation
 * (`e101101`), which the emitter requests with a reason.
 *
 * Whether a note may still be canceled is the municipality's rule (its
 * window, a value ceiling, a block once the tax was paid): the national
 * system answers, this module does not know.
 */
import {
  NFSE_CANCEL_TEXT_MAX,
  NFSE_CANCEL_TEXT_MIN,
  type NfseCancelReason,
  type NfseEnvironment,
} from "@calibra-facil/schemas";
import { isValidCnpj, normalizeCnpj } from "@calibra-facil/shared/cnpj";
import { isNfseAccessKey } from "./access-key";
import type { NfseCredential } from "./credential";
import {
  DPS_APPLICATION_VERSION,
  DPS_LAYOUT_VERSION,
  formatDpsInstant,
} from "./dps";
import { NFSE_NAMESPACE } from "./nfse-xml";
import {
  DPS_SIGNATURE_PROFILE,
  signEnveloped,
  type SignatureProfile,
} from "./signature";
import { cleanText, el } from "./xml";

/** The event type of a cancellation requested by the emitter. */
export const NFSE_CANCEL_EVENT = "101101";

/** `cMotivo` of the cancellation (`TSCodJustCanc`). */
export const NFSE_CANCEL_REASON_CODES: Record<NfseCancelReason, string> = {
  issuance_error: "1",
  service_not_rendered: "2",
  other: "9",
};

export type CancelEventInput = {
  environment: NfseEnvironment;
  accessKey: string;
  /** The emitter, who asks for the cancellation. */
  authorCnpj: string;
  requestedAt: Date;
  reason: NfseCancelReason;
  text: string;
};

export const CANCEL_EVENT_PROBLEMS = [
  "access_key_invalid",
  "author_cnpj_invalid",
  "text_too_short",
  "text_too_long",
] as const;
export type CancelEventProblem = (typeof CANCEL_EVENT_PROBLEMS)[number];

export function findCancelEventProblems(
  input: CancelEventInput,
): CancelEventProblem[] {
  const problems: CancelEventProblem[] = [];
  if (!isNfseAccessKey(input.accessKey)) problems.push("access_key_invalid");
  if (!isValidCnpj(input.authorCnpj)) problems.push("author_cnpj_invalid");
  const text = cleanText(input.text);
  if (text.length < NFSE_CANCEL_TEXT_MIN) problems.push("text_too_short");
  if (text.length > NFSE_CANCEL_TEXT_MAX) problems.push("text_too_long");
  return problems;
}

/** "PRE" + access key (50) + event type (6): the identity of the request. */
export function cancelEventIdOf(accessKey: string): string {
  return `PRE${accessKey}${NFSE_CANCEL_EVENT}`;
}

export type SignedEvent = { eventId: string; xml: string };

/** Builds and signs the cancellation request of a note. */
export function buildSignedCancelEvent(
  input: CancelEventInput,
  credential: Pick<NfseCredential, "privateKey" | "certificateBase64">,
  profile: SignatureProfile = DPS_SIGNATURE_PROFILE,
): SignedEvent {
  const problems = findCancelEventProblems(input);
  if (problems.length > 0) {
    throw new Error(
      `The cancellation input has problems: ${problems.join(", ")}`,
    );
  }
  const eventId = cancelEventIdOf(input.accessKey);
  const infPedReg = el(
    "infPedReg",
    [
      el("tpAmb", input.environment === "production" ? "1" : "2"),
      el("verAplic", DPS_APPLICATION_VERSION),
      el("dhEvento", formatDpsInstant(input.requestedAt)),
      el("CNPJAutor", normalizeCnpj(input.authorCnpj)),
      el("chNFSe", input.accessKey),
      el(`e${NFSE_CANCEL_EVENT}`, [
        // The fixed description of the layout.
        el("xDesc", "Cancelamento de NFS-e"),
        el("cMotivo", NFSE_CANCEL_REASON_CODES[input.reason]),
        el("xMotivo", cleanText(input.text)),
      ]),
    ],
    { Id: eventId },
  );
  const signed = signEnveloped({
    root: { name: "pedRegEvento", attributes: { versao: DPS_LAYOUT_VERSION } },
    namespace: NFSE_NAMESPACE,
    signed: infPedReg,
    credential,
    profile,
  });
  return { eventId, xml: signed.xml };
}
