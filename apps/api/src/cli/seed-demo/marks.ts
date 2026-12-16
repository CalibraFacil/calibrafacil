import { systemDb as ownerDb } from "@calibra-facil/db";
import {
  asset,
  legalMetrologyAuthorization,
  mark,
  serviceOrder,
} from "@calibra-facil/db/schema";
import { composeMarkNumber } from "@calibra-facil/shared/country/marks";
import { isRecord } from "@calibra-facil/shared/record";
import { and, eq, inArray } from "drizzle-orm";

import { DEMO_ACTORS, LAB_ID, numberField, recordOf, stringField } from "./api";
import type { SeedContext, SeedRefs } from "./context";
import { DEMO_CUSTOMERS, type CustomerIds } from "./customers";
import { calendarDay } from "./dates";

const DAY_MS = 86_400_000;
const CUSTOMER = "CPS";
const TAG = "CPS-LOJA-BAL-01";
const FIRST_MARK = 20_418_300;
const LOT_SIZE = 70;
const CLAIMED_DEFECT =
  "Balança do caixa da loja agropecuária indica peso diferente do conferido na balança da expedição.";

function repairMark(offset: number) {
  return composeMarkNumber(
    "BR_REPAIR_8_DV",
    "",
    String(FIRST_MARK + offset).padStart(8, "0"),
  );
}

function payload(body: unknown): unknown {
  const record = recordOf(body, "response");
  return isRecord(record.data) ? record.data : record;
}

async function ensureAuthorization(ctx: SeedContext): Promise<number> {
  const [existing] = await ownerDb
    .select({ id: legalMetrologyAuthorization.id })
    .from(legalMetrologyAuthorization)
    .where(eq(legalMetrologyAuthorization.organizationId, LAB_ID))
    .limit(1);
  if (existing) return existing.id;
  const created = await ctx.api.call(
    "owner",
    "POST",
    "/api/legal-metrology/authorizations",
    {
      kind: "BR_PERMISSIONARIA",
      authority: "IPEM-PR",
      number: "PR-0417",
      region: "BR-PR",
      instrumentCategories: ["nawi"],
      scopeDescription:
        "Instrumentos de pesagem não automáticos de classes III e IIII.",
      capabilities: ["repair", "seal"],
      validFrom: calendarDay(new Date(ctx.now.getTime() - 400 * DAY_MS)),
      validUntil: calendarDay(new Date(ctx.now.getTime() + 330 * DAY_MS)),
      markSupply: { BR_REPAIR_MARK: "authority_fee_slip" },
      notes:
        "Oficina permissionária para reparo e manutenção de balanças comerciais.",
    },
  );
  return numberField(payload(created), "id");
}

async function ensureLot(
  ctx: SeedContext,
  authorizationId: number,
): Promise<void> {
  const [existing] = await ownerDb
    .select({ id: mark.id })
    .from(mark)
    .where(eq(mark.organizationId, LAB_ID))
    .limit(1);
  if (existing) return;
  const received = calendarDay(new Date(ctx.now.getTime() - 21 * DAY_MS));
  await ctx.api.call("owner", "POST", "/api/marks/lots", {
    authorizationId,
    markType: "BR_REPAIR_MARK",
    supplyModel: "authority_fee_slip",
    firstNumber: repairMark(0).display,
    lastNumber: repairMark(LOT_SIZE - 1).display,
    quantity: LOT_SIZE,
    feeSlipNumber: "29652004173",
    feeAmountCents: 18_430,
    feePaidOn: calendarDay(new Date(ctx.now.getTime() - 30 * DAY_MS)),
    handoverMethod: "picked_up",
    handoverOn: received,
    receivedOn: received,
  });
  const handed = await ownerDb
    .select({ id: mark.id })
    .from(mark)
    .where(
      and(
        eq(mark.organizationId, LAB_ID),
        inArray(
          mark.number,
          Array.from({ length: 10 }, (_, i) => repairMark(i).canonical),
        ),
      ),
    );
  await ctx.api.call("owner", "POST", "/api/marks/distribute", {
    markIds: handed.map((row) => row.id),
    holderUserId: DEMO_ACTORS.technician.userId,
    on: calendarDay(new Date(ctx.now.getTime() - 20 * DAY_MS)),
  });
}

async function ensureScale(
  ctx: SeedContext,
  refs: SeedRefs,
  customerId: number,
): Promise<number> {
  const [existing] = await ownerDb
    .select({ id: asset.id })
    .from(asset)
    .where(and(eq(asset.labOrganizationId, LAB_ID), eq(asset.tag, TAG)))
    .limit(1);
  if (existing) return existing.id;
  const assetTypeId = refs.assetTypeIds.get("balanca-digital");
  if (!assetTypeId) throw new Error("Unknown asset type balanca-digital");
  const created = await ctx.api.call("owner", "POST", "/api/assets", {
    customerId,
    assetTypeId,
    name: "Balança Comercial Toledo do Brasil Prix 3 Plus",
    manufacturer: "Toledo do Brasil",
    model: "Prix 3 Plus",
    serialNumber: "P3P0417726",
    tag: TAG,
    status: "ACTIVE",
    metrologyRegime: "LEGAL",
    baseMeasurementUnit: "g",
    specifications: {
      capacity: 15000,
      resolution: 5,
      repeatability: 5,
      linearity: 10,
    },
  });
  return numberField(created, "id");
}

export async function seedLegalMetrologyOrder(
  ctx: SeedContext,
  refs: SeedRefs,
  customerIds: CustomerIds,
): Promise<void> {
  const customerId = customerIds.get(CUSTOMER);
  const contact = DEMO_CUSTOMERS.find((entry) => entry.code === CUSTOMER);
  if (!customerId || !contact) throw new Error(`Unknown customer ${CUSTOMER}`);

  const authorizationId = await ensureAuthorization(ctx);
  await ensureLot(ctx, authorizationId);
  const assetId = await ensureScale(ctx, refs, customerId);

  const [existing] = await ownerDb
    .select({ id: serviceOrder.id })
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.organizationId, LAB_ID),
        eq(serviceOrder.claimedDefect, CLAIMED_DEFECT),
      ),
    )
    .limit(1);
  const orderId =
    existing?.id ??
    numberField(
      payload(
        await ctx.api.call("owner", "POST", "/api/service-orders", {
          customerId,
          assetId,
          intakeType: "counter",
          priority: "urgent",
          claimedDefect: CLAIMED_DEFECT,
          intakeCondition:
            "Recebida com a marca de selagem de outra oficina íntegra e o lacre do teclado intacto.",
          accessories: "Prato inox e cabo de força",
          deliveryMethod: "pickup_at_lab",
          clientContactSnapshot: {
            name: contact.tradeName,
            email: contact.email,
            phone: contact.phone,
          },
        }),
      ),
      "id",
    );
  const base = `/api/service-orders/${orderId}`;
  const status = async () =>
    stringField(payload(await ctx.api.call("owner", "GET", base)), "status");

  let current = await status();
  if (current === "awaiting_tech_evaluation") {
    await ctx.api.call("owner", "POST", `${base}/assign-technician`, {
      technicianId: DEMO_ACTORS.technician.userId,
    });
    await ctx.api.call("technician", "POST", `${base}/evaluations`, {
      diagnosis:
        "Célula de carga com deriva de zero; ajuste exige romper a selagem e apor nova marca de reparo.",
      recommendedAction: "repair",
      requiresQuote: true,
      requiresClientApproval: true,
      calibrationRecommended: false,
    });
    current = await status();
  }
  if (current === "under_evaluation" || current === "awaiting_quote_approval") {
    let detail = recordOf(
      payload(await ctx.api.call("owner", "GET", base)),
      "service order",
    );
    if (!Array.isArray(detail.quotes) || detail.quotes.length === 0) {
      const quote = await ctx.api.call("owner", "POST", `${base}/quotes`, {
        validUntil: new Date(ctx.now.getTime() + 10 * DAY_MS).toISOString(),
        paymentTerms: "Pagamento na retirada.",
        deliveryEstimate: "2 dias úteis após a aprovação.",
        clientMessage:
          "Reparo de balança comercial com aposição de marca de reparo do Inmetro.",
        items: [
          {
            type: "service",
            description:
              "Ajuste de zero e de sensibilidade com pesos padrão M1",
            quantity: 1,
            unitPriceCents: 26_000,
            unit: "un",
            taxable: true,
            optional: false,
          },
          {
            type: "service",
            description: "Aposição de marca de reparo e selagem",
            quantity: 1,
            unitPriceCents: 4_500,
            unit: "un",
            taxable: true,
            optional: false,
          },
        ],
      });
      await ctx.api.call(
        "owner",
        "POST",
        `${base}/quotes/${numberField(payload(quote), "id")}/send`,
        {},
      );
      detail = recordOf(
        payload(await ctx.api.call("owner", "GET", base)),
        "service order",
      );
    }
    const list = Array.isArray(detail.quotes) ? detail.quotes : [];
    await ctx.api.call(
      "owner",
      "POST",
      `${base}/quotes/${numberField(list[0], "id")}/approve-manually`,
      {
        approvedByName: "Gerente da loja agropecuária",
        manualApprovalEvidenceType: "phone",
        manualApprovalEvidenceText:
          "Aprovado por telefone pelo gerente da loja; confirmação anotada na OS.",
      },
    );
    await ctx.api.call("technician", "POST", `${base}/execution/start`, {
      notes: "Reparo iniciado; marca de selagem anterior retirada na bancada.",
    });
    current = await status();
  }
  if (current === "repair_in_progress") {
    const performedAt = new Date(ctx.now.getTime() - 2 * 3_600_000);
    await ctx.api.call("technician", "POST", "/api/marks/entries", {
      serviceOrderId: orderId,
      entries: [
        {
          clientEntryId: `demo-${orderId}-removed`,
          action: "removed",
          markType: "BR_OTHER_SHOP_SEAL",
          numberText: "60007781",
          foundCondition: "intact",
          sealingPointText: "Parafuso de acesso à célula de carga",
          performedAt: performedAt.toISOString(),
        },
        {
          clientEntryId: `demo-${orderId}-applied`,
          action: "applied",
          markType: "BR_REPAIR_MARK",
          numberText: repairMark(0).display,
          sealingPointText: "Parafuso de acesso à célula de carga",
          controlStubOn: "service_order",
          performedAt: new Date(
            performedAt.getTime() + 3_600_000,
          ).toISOString(),
        },
      ],
    });
    await ctx.api.call("technician", "POST", `${base}/execution/finish`, {
      servicePerformed:
        "Ajuste de zero e de sensibilidade; ensaio de excentricidade e de repetibilidade dentro dos erros máximos admissíveis; marca de reparo aposta.",
      result: "repaired",
      calibrationRequiredAfterRepair: false,
    });
    current = await status();
  }
  if (current === "awaiting_final_review") {
    await ctx.api.call("owner", "PATCH", base, { status: "ready_for_pickup" });
    current = await status();
  }
  ctx.log(`  legal-metrology order #${orderId} -> ${current} with marks`);
}
