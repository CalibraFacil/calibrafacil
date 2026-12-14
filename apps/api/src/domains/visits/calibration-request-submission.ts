import {
  calibrationRequest,
  calibrationRequestItem,
} from "@calibra-facil/db/schema";
import type { OrgContext } from "../../lib/org-context";

type NewCalibrationRequest = typeof calibrationRequest.$inferInsert;

export async function submitCalibrationRequest(
  ctx: OrgContext,
  params: {
    unitId: number;
    customerId: number;
    authOrganizationId: string | null;
    assetIds: number[];
    observations: string | undefined;
    requestedDueDate: Date | null;
    channel: NonNullable<NewCalibrationRequest["channel"]>;
    fields?: Partial<NewCalibrationRequest>;
  },
) {
  const [created] = await ctx.o
    .insert(calibrationRequest)
    .values({
      ...params.fields,
      organizationId: ctx.org,
      unitId: params.unitId,
      customerId: params.customerId,
      authOrganizationId: params.authOrganizationId,
      observations: params.observations || null,
      requestedDueDate: params.requestedDueDate,
      channel: params.channel,
      submittedBy: ctx.actor.userId,
    })
    .returning();
  if (!created) throw new Error("Erro ao criar solicitacao");

  await ctx.o.insert(calibrationRequestItem).values(
    params.assetIds.map((assetId) => ({
      organizationId: created.organizationId,
      requestId: created.id,
      assetId,
    })),
  );

  await ctx.audit("calibrationRequest", created.id, {
    action: "create",
    changes: {
      initial: {
        assetIds: params.assetIds,
        channel: params.channel,
        observations: params.observations || null,
        requestedDueDate: params.requestedDueDate?.toISOString() ?? null,
      },
    },
  });
  return created;
}
