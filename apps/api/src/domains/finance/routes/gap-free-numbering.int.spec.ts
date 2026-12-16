import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  receivableInstallment,
} from "@calibra-facil/db/schema";
import { isRecord } from "@calibra-facil/shared/record";
import { eq, inArray } from "drizzle-orm";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedBillableOrder,
  seedBillingLab,
  type BillingLab,
} from "../../../../test/integration/billing-fixtures";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { withOrg } from "../../../lib/org-context";
import { createBillingDocumentFromServiceOrder } from "../../service-orders/service-order-workflow";
import { financeRouter } from "./index";

const JSON_HEADERS = { "content-type": "application/json" };

async function post(path: string, body?: unknown) {
  const res = await financeRouter.request(path, {
    method: "POST",
    headers: JSON_HEADERS,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json: unknown = await res.json();
  return { status: res.status, body: json };
}

function numberOf(body: unknown): string | null {
  if (!isRecord(body) || !isRecord(body.data)) return null;
  const value = body.data.documentNumber;
  return typeof value === "string" ? value : null;
}

async function sqlStateOf(
  run: () => PromiseLike<unknown>,
): Promise<string | null> {
  try {
    await run();
  } catch (error) {
    let current: unknown = error;
    let code: string | null = null;
    for (let depth = 0; depth < 5 && isRecord(current); depth += 1) {
      if (typeof current.code === "string") code = current.code;
      current = current.cause;
    }
    return code;
  }
  return null;
}

async function seedDraft(lab: BillingLab, totalCents = 10_000) {
  const [row] = await db
    .insert(billingDocument)
    .values({
      organizationId: lab.orgId,
      unitId: lab.unitId,
      customerId: lab.customerId,
      dueDate: new Date("2027-12-31T00:00:00.000Z"),
      currency: "BRL",
      subtotalCents: totalCents,
      discountCents: 0,
      totalCents,
      createdBy: lab.userId,
      updatedBy: lab.userId,
    })
    .returning({ id: billingDocument.id });
  if (!row) throw new Error("seedDraft: insert failed");
  return row.id;
}

async function documentRow(id: number) {
  const [row] = await db
    .select()
    .from(billingDocument)
    .where(eq(billingDocument.id, id));
  return row;
}

function series(count: number, year: string) {
  return Array.from(
    { length: count },
    (_, index) => `FIN-${year}-${String(index + 1).padStart(4, "0")}`,
  );
}

function yearOf(documentNumber: string | null) {
  return /^FIN-(\d{4})-\d{4}$/.exec(documentNumber ?? "")?.[1] ?? "";
}

describe("billing documents are numbered once, at issue, without gaps", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-NUM-GAP-001 [HIGH RISK]: a draft from a closed service order carries no number, and issuing drafts in any order yields consecutive numbers", async () => {
    const lab = await seedBillingLab("org-gap-so");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const actor = { userId: lab.userId, ipAddress: null };
    const firstOrder = await seedBillableOrder(lab, { number: "OS-GAP-1" });
    const secondOrder = await seedBillableOrder(lab, { number: "OS-GAP-2" });

    const fromOrder = (serviceOrderId: number) =>
      withOrg(lab.orgId, actor, (ctx) =>
        createBillingDocumentFromServiceOrder(ctx, { serviceOrderId }),
      );
    const firstDraft = await fromOrder(firstOrder);
    const secondDraft = await fromOrder(secondOrder);
    const manualDraft = await seedDraft(lab);

    const fromOrders = [firstDraft, secondDraft];
    expect(await Promise.all(fromOrders.map(documentRow))).toEqual([
      expect.objectContaining({ status: "DRAFT", documentNumber: null }),
      expect.objectContaining({ status: "DRAFT", documentNumber: null }),
    ]);
    expect(
      await db
        .select({ id: receivableInstallment.id })
        .from(receivableInstallment)
        .where(inArray(receivableInstallment.documentId, fromOrders)),
    ).toEqual([]);

    const issuedNumbers: (string | null)[] = [];
    for (const id of [secondDraft, manualDraft, firstDraft]) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const issued = await post(`/documents/${id}/issue`);
      expect(issued.status, JSON.stringify(issued.body)).toBe(200);
      issuedNumbers.push(numberOf(issued.body));
    }
    const year = yearOf(issuedNumbers[0] ?? null);
    expect(issuedNumbers).toEqual(series(3, year));

    const installments = await db
      .select({ documentId: receivableInstallment.documentId })
      .from(receivableInstallment)
      .where(
        inArray(receivableInstallment.documentId, [
          firstDraft,
          secondDraft,
          manualDraft,
        ]),
      );
    expect(installments.map((row) => row.documentId).toSorted()).toEqual(
      [firstDraft, secondDraft, manualDraft].toSorted((a, b) => a - b),
    );
  });

  it("REQ-NUM-GAP-002 [HIGH RISK]: drafts issued in parallel take every number of the series exactly once", async () => {
    const lab = await seedBillingLab("org-gap-race");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const drafts: number[] = [];
    for (let index = 0; index < 8; index += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      drafts.push(await seedDraft(lab, 1_000 * (index + 1)));
    }

    const issued = await Promise.all(
      drafts.map((id) => post(`/documents/${id}/issue`)),
    );
    for (const result of issued) {
      expect(result.status, JSON.stringify(result.body)).toBe(200);
    }
    const numbers = issued.map((result) => numberOf(result.body));
    const year = yearOf(numbers[0] ?? null);
    expect(numbers.toSorted()).toEqual(series(8, year));

    const stored = await db
      .select({ documentNumber: billingDocument.documentNumber })
      .from(billingDocument)
      .where(eq(billingDocument.organizationId, lab.orgId));
    expect(stored.map((row) => row.documentNumber).toSorted()).toEqual(
      series(8, year),
    );
  });

  it("REQ-NUM-GAP-003 [HIGH RISK]: the database refuses a numbered draft, an issued document without a number and a renumbered document", async () => {
    const lab = await seedBillingLab("org-gap-guard");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const actor = { userId: lab.userId, ipAddress: null };
    const draft = await seedDraft(lab);
    const issued = await post(`/documents/${await seedDraft(lab)}/issue`);
    expect(issued.status).toBe(200);
    const issuedNumber = numberOf(issued.body);
    const [issuedRow] = await db
      .select({ id: billingDocument.id })
      .from(billingDocument)
      .where(eq(billingDocument.documentNumber, issuedNumber ?? ""));
    if (!issuedRow) throw new Error("issued document not found");

    expect(
      await sqlStateOf(() =>
        withOrg(lab.orgId, actor, (ctx) =>
          ctx.o
            .update(billingDocument)
            .set({ documentNumber: "FIN-2026-9999" })
            .where(eq(billingDocument.id, draft)),
        ),
      ),
    ).toBe("P0001");
    expect(
      await sqlStateOf(() =>
        withOrg(lab.orgId, actor, (ctx) =>
          ctx.o
            .update(billingDocument)
            .set({ status: "ISSUED" })
            .where(eq(billingDocument.id, draft)),
        ),
      ),
    ).toBe("P0001");
    expect(
      await sqlStateOf(() =>
        withOrg(lab.orgId, actor, (ctx) =>
          ctx.o
            .update(billingDocument)
            .set({ documentNumber: "FIN-2026-0099" })
            .where(eq(billingDocument.id, issuedRow.id)),
        ),
      ),
    ).toBe("P0001");
    expect(
      await sqlStateOf(() =>
        withOrg(lab.orgId, actor, (ctx) =>
          ctx.o
            .update(billingDocument)
            .set({ documentNumber: null })
            .where(eq(billingDocument.id, issuedRow.id)),
        ),
      ),
    ).toBe("P0001");

    expect(await documentRow(draft)).toMatchObject({
      status: "DRAFT",
      documentNumber: null,
    });
    expect((await documentRow(issuedRow.id))?.documentNumber).toBe(
      issuedNumber,
    );
  });

  it("REQ-NUM-GAP-004: a draft neither records a payment nor goes to the ERP", async () => {
    const lab = await seedBillingLab("org-gap-draft");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const draft = await seedDraft(lab, 15_000);
    const [installment] = await withStatusRepair((tx) =>
      tx
        .insert(receivableInstallment)
        .values({
          organizationId: lab.orgId,
          documentId: draft,
          installmentNumber: 1,
          status: "OPEN",
          dueDate: new Date("2027-12-31T00:00:00.000Z"),
          amountCents: 15_000,
          currency: "BRL",
        })
        .returning({ id: receivableInstallment.id }),
    );
    if (!installment) throw new Error("installment insert failed");

    const receipt = await post(`/installments/${installment.id}/receive`, {
      amountCents: 15_000,
      paymentMethod: "PIX",
    });
    expect(receipt.status).toBe(400);
    expect(receipt.body).toMatchObject({
      code: "installment_document_not_issued",
    });

    const exported = await post(`/erp/documents/${draft}/export`);
    expect(exported.status).toBe(400);
    expect(exported.body).toMatchObject({
      code: "billing_document_not_issued",
    });

    expect(await documentRow(draft)).toMatchObject({
      status: "DRAFT",
      documentNumber: null,
      exportStatus: "NOT_EXPORTED",
    });
  });
});
