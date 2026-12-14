import {
  sendPortalDueDigests,
  type PortalDigestRunResult,
} from "@calibra-facil/notifications";

export async function processPortalDigest(): Promise<PortalDigestRunResult> {
  return sendPortalDueDigests();
}
