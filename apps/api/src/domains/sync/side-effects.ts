import { type SyncCommand } from "@calibra-facil/contracts";
import { type MemberData } from "../../middleware/permission";
import { type R2Env } from "../../lib/storage";
import { prepareCreateLocalAttachment } from "./apply-attachment";
import { type PreparedDesktopEventSideEffects } from "./desktop-event-support";

export async function prepareDesktopEventSideEffects(
  command: SyncCommand,
  memberData: MemberData,
  context: { env: R2Env | undefined; protocolVersion: number },
): Promise<PreparedDesktopEventSideEffects> {
  return prepareCreateLocalAttachment(command, memberData, context);
}
