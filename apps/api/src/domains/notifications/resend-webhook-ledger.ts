import { db } from "@calibra-facil/db";
import { emailWebhookEvent } from "@calibra-facil/db/schema";

export type ResendWebhookTx = Pick<typeof db, "insert">;

export async function processResendWebhookOnce(
  params: {
    svixId: string;
    eventType: string;
    payload: Record<string, unknown>;
  },
  sideEffect: (tx: ResendWebhookTx) => Promise<void>,
): Promise<{ firstDelivery: boolean }> {
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(emailWebhookEvent)
      .values({
        svixId: params.svixId,
        eventType: params.eventType,
        payload: params.payload,
      })
      .onConflictDoNothing({ target: emailWebhookEvent.svixId })
      .returning({ svixId: emailWebhookEvent.svixId });

    if (inserted.length === 0) return { firstDelivery: false };

    await sideEffect(tx);
    return { firstDelivery: true };
  });
}
