import {
  publicApiWebhookDelivery,
  publicApiWebhookSubscription,
} from "@calibra-facil/db/schema";
import {
  PUBLIC_API_WEBHOOK_EVENTS,
  PUBLIC_API_WEBHOOK_RESPONSE_SNIPPET_BYTES,
  truncateUtf8Bytes,
  type PublicApiWebhookEvent,
} from "@calibra-facil/shared";
import { and, desc, eq, sql } from "drizzle-orm";
import { withOrg, type OrgActor, type OrgContext } from "../../lib/org-context";

export type WebhookStagingScope = Pick<OrgContext, "o" | "emit">;

type StageParams = {
  organizationId: string;
  eventType: PublicApiWebhookEvent;
  payload: Record<string, unknown>;
};

export async function stagePublicApiWebhookEvent(
  scope: WebhookStagingScope,
  params: StageParams,
): Promise<void> {
  if (!PUBLIC_API_WEBHOOK_EVENTS.includes(params.eventType)) return;
  const { o, emit } = scope;

  const subscriptions = await o
    .select({
      id: publicApiWebhookSubscription.id,
      targetUrl: publicApiWebhookSubscription.targetUrl,
    })
    .from(publicApiWebhookSubscription)
    .where(
      and(
        eq(publicApiWebhookSubscription.organizationId, params.organizationId),
        eq(publicApiWebhookSubscription.status, "ACTIVE"),
        sql`${publicApiWebhookSubscription.events} ? ${params.eventType}`,
      ),
    );
  if (subscriptions.length === 0) return;

  const requestBody = {
    id: crypto.randomUUID(),
    type: params.eventType,
    occurredAt: new Date().toISOString(),
    data: params.payload,
  };
  const deliveries = await o
    .insert(publicApiWebhookDelivery)
    .values(
      subscriptions.map((subscription) => ({
        id: crypto.randomUUID(),
        subscriptionId: subscription.id,
        organizationId: params.organizationId,
        eventId: requestBody.id,
        eventType: params.eventType,
        requestUrl: subscription.targetUrl,
        requestBody,
      })),
    )
    .returning({ id: publicApiWebhookDelivery.id });

  for (const delivery of deliveries) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    await emit({
      type: "WEBHOOK_DELIVERY",
      deliveryId: delivery.id,
      organizationId: params.organizationId,
    });
  }
}

export function emitPublicApiWebhookEvent(
  actor: OrgActor,
  params: StageParams,
) {
  return withOrg(params.organizationId, actor, (ctx) =>
    stagePublicApiWebhookEvent(ctx, params),
  );
}

export async function replayPublicApiWebhookDelivery(
  { o, emit }: Pick<OrgContext, "o" | "emit">,
  params: {
    organizationId: string;
    subscriptionId: string;
    deliveryId: string;
  },
) {
  const [subscription] = await o
    .select({
      id: publicApiWebhookSubscription.id,
      targetUrl: publicApiWebhookSubscription.targetUrl,
    })
    .from(publicApiWebhookSubscription)
    .where(
      and(
        eq(publicApiWebhookSubscription.id, params.subscriptionId),
        eq(publicApiWebhookSubscription.organizationId, params.organizationId),
      ),
    )
    .limit(1);
  if (!subscription) return null;

  const [delivery] = await o
    .select()
    .from(publicApiWebhookDelivery)
    .where(
      and(
        eq(publicApiWebhookDelivery.id, params.deliveryId),
        eq(publicApiWebhookDelivery.subscriptionId, subscription.id),
        eq(publicApiWebhookDelivery.organizationId, params.organizationId),
      ),
    )
    .orderBy(desc(publicApiWebhookDelivery.createdAt))
    .limit(1);
  if (!delivery) return null;

  const [created] = await o
    .insert(publicApiWebhookDelivery)
    .values({
      id: crypto.randomUUID(),
      subscriptionId: subscription.id,
      organizationId: params.organizationId,
      eventId: delivery.eventId,
      eventType: delivery.eventType,
      requestUrl: subscription.targetUrl,
      requestBody: delivery.requestBody,
      replayOfDeliveryId: delivery.id,
    })
    .returning();
  await emit({
    type: "WEBHOOK_DELIVERY",
    deliveryId: created!.id,
    organizationId: params.organizationId,
  });
  return created!;
}

type DeliveryRow = typeof publicApiWebhookDelivery.$inferSelect;

export function mapWebhookDelivery(row: DeliveryRow) {
  return {
    ...row,
    responseBody:
      row.responseBody === null
        ? null
        : truncateUtf8Bytes(
            row.responseBody,
            PUBLIC_API_WEBHOOK_RESPONSE_SNIPPET_BYTES,
          ),
  };
}
