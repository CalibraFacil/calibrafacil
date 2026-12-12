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
    "OS ou certificado nao encontrado",
  );
}

export async function linkServiceOrderCertificate(
  ctx: OrgContext,
  serviceOrderId: number,
  certificateJobId: number,
) {
  // Both ids are request-supplied: resolve each INSIDE the caller's
  // organization so "exists in another tenant" is indistinguishable from
  // "does not exist" (no 400-vs-404 existence oracle). The order's row lock
  // serialises the link with the order's billing: a link waits for a billing
  // in flight and then sees its document (refused), and a billing waits for
  // the link and then charges the calibration.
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
    // Then the calibration's row (order → calibration, the order billing's
    // lock order): two links of one calibration to two orders, or a link and
    // a standalone document for it, are serialised here, and the second sees
    // the first's claim or document (refused) instead of both committing.
    .for("no key update");

  if (!order || !job) throw orderOrCertificateNotFound();

  if (
    job.unitId !== order.unitId ||
    job.customerId !== order.customerId ||
    job.assetId !== order.assetId
  ) {
    throw invalid(
      "service_order_certificate_incompatible",
      "Certificado incompativel com a OS",
    );
  }

  // Billed on its own, the calibration would be billed again with the order.
  await assertJobNotBilledAlone(ctx.o, ctx.org, job.id, serviceOrderId);

  // One order bills a calibration: another order that already claims it
  // (opened from it or linked to it) keeps it.
  await assertJobNotClaimedByAnotherOrder(ctx.o, ctx.org, job, serviceOrderId);

  // A billed order takes no new calibration: its document is written, so the
  // calibration would never be charged. One the order already has (opened
  // from it, or linked before) changes nothing, and an amendment is never
  // charged (the original carries the charge).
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
  // A cross-tenant :id must not delete another org's link. The order
  // is resolved inside the caller's organization BEFORE the DELETE (the
  // handle scopes the read, so another tenant's order answers like a missing
  // one), mirroring the link sibling. Locked like the link: an unlink waits
  // for a billing in flight and then sees its document (refused).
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

  // The order's document covers its calibrations: unlinked from a billed
  // order, a calibration would be offered for billing on its own again.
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
