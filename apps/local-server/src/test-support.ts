import type { SyncBootstrapResponse } from "@calibra-facil/contracts";
import type { LocalDatabase } from "@calibra-facil/local-db";
import type { MethodDraft } from "@calibra-facil/method-definition";

export function asBootstrapPage(snapshot: SyncBootstrapResponse) {
  return {
    ...snapshot,
    syncCursor: snapshot.syncCursor ?? "cursor-after-bootstrap",
    page: { nextToken: null, rowCount: 0 },
  };
}

export function seedSyncedReferenceData(
  database: LocalDatabase,
  input: { organizationId: string; unitId: number; now?: string },
) {
  const now = input.now ?? new Date().toISOString();

  database
    .prepare(
      `
INSERT INTO customers (
  id,
  remote_id,
  organization_id,
  unit_id,
  name,
  updated_at,
  sync_state
) VALUES ('customer:123', 123, @organizationId, @unitId, 'Acme Lab', @now, 'synced')
`,
    )
    .run({ ...input, now });
  database
    .prepare(
      `
INSERT INTO asset_types (
  id,
  remote_id,
  organization_id,
  name,
  pulled_at,
  sync_state
) VALUES ('asset-type:456', 456, @organizationId, 'Balance', @now, 'synced')
`,
    )
    .run({ organizationId: input.organizationId, now });
}

export async function createAssetStub(
  app: {
    request: (path: string, init?: RequestInit) => Response | Promise<Response>;
  },
  name: string,
) {
  return app.request("/api/assets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customerId: 123,
      assetTypeId: 456,
      name,
      serialNumber: `SN-${name}`,
      tag: `TAG-${name}`,
      status: "ACTIVE",
    }),
  });
}

export function answerAttachmentUpload(
  url: string,
  init?: RequestInit,
): Response | null {
  const parsed = new URL(url);
  if (parsed.host === "store.test") return new Response(null, { status: 200 });
  if (!parsed.pathname.startsWith("/api/sync/attachments/")) return null;

  const body: unknown =
    typeof init?.body === "string" ? JSON.parse(init.body) : {};
  const record =
    body && typeof body === "object" && !Array.isArray(body)
      ? Object.fromEntries(Object.entries(body))
      : {};
  const objectKey = `org/org-1/sync-attachments/${String(record.entityType)}/${String(record.entityId)}/${String(record.eventId)}`;
  if (parsed.pathname.endsWith("/init-upload")) {
    return Response.json({
      attachmentId: Buffer.from(objectKey).toString("base64url"),
      objectKey,
      uploadUrl: `https://store.test/${objectKey}`,
      expiresInSeconds: 900,
      headers: { "content-type": String(record.mimeType) },
    });
  }
  return Response.json({
    ok: true,
    attachmentId: String(record.attachmentId),
    objectKey: String(record.objectKey),
    completedAt: new Date().toISOString(),
  });
}

const CERTIFICATE_POINTS = "certificate_points";

export function certificatePoints(): Record<string, unknown> {
  return { [CERTIFICATE_POINTS]: [{ nominal: "10", reading: "10.01" }] };
}

function pointsRow() {
  return { kind: "table_row" as const, tableKey: CERTIFICATE_POINTS };
}

export function publishedMassErrorMethodDraft(): MethodDraft {
  return {
    id: "mass_error",
    version: 1,
    status: "published",
    name: "Mass error",
    inputs: [
      {
        kind: "scalar",
        key: "indication",
        label: "Indication",
        required: true,
      },
      { kind: "scalar", key: "reference", label: "Reference", required: true },
      {
        kind: "table",
        key: CERTIFICATE_POINTS,
        label: "Points",
        role: "calibration_points",
        pointColumn: "nominal",
        columns: [
          { key: "nominal", label: "Nominal", type: "number", unit: "g" },
          {
            key: "reading",
            label: "Reading",
            type: "number",
            unit: "g",
            role: "reading",
          },
        ],
      },
    ],
    formulas: [
      {
        key: "error",
        label: "Error",
        expression: "indication - reference",
        outputKind: "error",
        required: true,
      },
      {
        key: "point_error",
        label: "Point error",
        expression: "reading - nominal",
        outputUnit: "g",
        scope: pointsRow(),
        required: true,
        reporting: { role: "primary_result", includeInCertificate: true },
      },
      {
        key: "point_uc",
        label: "Combined standard uncertainty",
        expression: "0.005 + 0 * reading",
        outputUnit: "g",
        scope: pointsRow(),
        required: true,
        reporting: { role: "combined_standard_uncertainty" },
      },
      {
        key: "point_dof",
        label: "Effective degrees of freedom",
        expression: "1000000000 + 0 * reading",
        scope: pointsRow(),
        required: true,
        reporting: { role: "effective_degrees_of_freedom" },
      },
      {
        key: "point_u",
        label: "Expanded uncertainty",
        expression: "coverage_factor * point_uc",
        outputUnit: "g",
        scope: pointsRow(),
        required: true,
        reporting: { role: "expanded_uncertainty", includeInCertificate: true },
      },
    ],
    coverage: { kind: "factor", factor: "2", probability: "0.9545" },
    measurementModels: [],
    acceptanceCriteria: [],
    previewScenarios: [
      {
        key: "nominal",
        label: "Nominal",
        inputs: {
          indication: "10.03",
          reference: "10",
          ...certificatePoints(),
        },
        expected: { formulas: { error: "0.03" } },
      },
    ],
    metadata: { validationStatus: "pending_revalidation" },
  };
}
