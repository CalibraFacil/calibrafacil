import {
  calibrationJob,
  serviceOrder,
  serviceOrderCertificateLink,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import {
  assertJobNotBilledAlone,
  assertJobNotClaimedByAnotherOrder,
  assertServiceOrderNotBilled,
  assertServiceOrderTakesCalibrations,
} from "../finance";
import { invalid, notFound } from "../../lib/domain-errors";
import type { OrgContext } from "../../lib/org-context";
import { recordServiceOrderEvent } from "./service-order-workflow";

function orderOrCertificateNotFound() {
  return notFound(
    "service_order_certificate_not_found",
    "OS ou certificado não encontrado",
  );
}

export async function linkServiceOrderCertificate(
  ctx: OrgContext,
  serviceOrderId: number,
  certificateJobId: number,
) {
  const [order] = await ctx.o
    .select()
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.id, serviceOrderId),
        eq(serviceOrder.organizationId, ctx.org),
      ),
    )
    .limit(1)
    .for("update");
  const [job] = await ctx.o
    .select()
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.id, certificateJobId),
        eq(calibrationJob.organizationId, ctx.org),
      ),
    )
    .limit(1)
    .for("no key update");

  if (!order || !job) throw orderOrCertificateNotFound();

  if (
    job.unitId !== order.unitId ||
    job.customerId !== order.customerId ||
    job.assetId !== order.assetId
  ) {
    throw invalid(
      "service_order_certificate_incompatible",
      "Certificado incompatível com a OS",
    );
  }

  await assertJobNotBilledAlone(ctx.o, ctx.org, job.id, serviceOrderId);

  await assertJobNotClaimedByAnotherOrder(ctx.o, ctx.org, job, serviceOrderId);

  if (job.supersedesId === null && job.sourceServiceOrderId !== order.id) {
    const [alreadyLinked] = await ctx.o
      .select({ id: serviceOrderCertificateLink.id })
      .from(serviceOrderCertificateLink)
      .where(
        and(
          eq(serviceOrderCertificateLink.organizationId, ctx.org),
          eq(serviceOrderCertificateLink.serviceOrderId, serviceOrderId),
          eq(serviceOrderCertificateLink.certificateJobId, job.id),
        ),
      )
      .limit(1);
    if (!alreadyLinked) {
      await assertServiceOrderTakesCalibrations(ctx.o, ctx.org, order, "link");
    }
  }

  const [link] = await ctx.o
    .insert(serviceOrderCertificateLink)
    .values({
      organizationId: ctx.org,
      serviceOrderId,
      certificateJobId,
      linkedByUserId: ctx.actor.userId,
    })
    .onConflictDoNothing({
      target: [
        serviceOrderCertificateLink.serviceOrderId,
        serviceOrderCertificateLink.certificateJobId,
      ],
    })
    .returning();

  await recordServiceOrderEvent(
    {
      organizationId: order.organizationId,
      unitId: order.unitId,
      serviceOrderId,
      actorType: "lab_user",
      actorId: ctx.actor.userId,
      eventType: "service_order.certificate_linked",
      metadata: { certificateJobId },
    },
    ctx.o,
  );

  return link;
}

export async function unlinkServiceOrderCertificate(
  ctx: OrgContext,
  serviceOrderId: number,
  certificateJobId: number,
) {
  const [order] = await ctx.o
    .select()
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.id, serviceOrderId),
        eq(serviceOrder.organizationId, ctx.org),
      ),
    )
    .limit(1)
    .for("update");

  if (!order) throw orderOrCertificateNotFound();

  await assertServiceOrderNotBilled(ctx.o, ctx.org, order);

  await ctx.o
    .delete(serviceOrderCertificateLink)
    .where(
      and(
        eq(serviceOrderCertificateLink.serviceOrderId, serviceOrderId),
        eq(serviceOrderCertificateLink.certificateJobId, certificateJobId),
        eq(serviceOrderCertificateLink.organizationId, ctx.org),
      ),
    );

  await recordServiceOrderEvent(
    {
      organizationId: order.organizationId,
      unitId: order.unitId,
      serviceOrderId,
      actorType: "lab_user",
      actorId: ctx.actor.userId,
      eventType: "service_order.certificate_unlinked",
      metadata: { certificateJobId },
    },
    ctx.o,
  );
}
