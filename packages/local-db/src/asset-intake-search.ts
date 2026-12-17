import type {
  AssetIntakeMatch,
  AssetIntakeSearchData,
} from "@calibra-facil/contracts";
import type { MetrologyRegime } from "@calibra-facil/schemas";
import type { AssetStatus } from "@calibra-facil/schemas/machines";
import {
  SERVICE_ORDER_IN_LAB_STATUSES,
  isServiceOrderStatus,
} from "@calibra-facil/shared/service-orders";
import type { LocalDatabase } from "./database";
import { stableLocalNumericId } from "./ids";
import { customerPrimaryIdentifierSql } from "./customers";

export type LocalAssetIntakeSearchInput = {
  query: string;
  limit: number;
};

type IntakeMatchRow = {
  id: string;
  remote_id: number | null;
  name: string;
  tag: string;
  serial_number: string;
  manufacturer: string | null;
  model: string | null;
  asset_type_name: string | null;
  asset_type_slug: string | null;
  status: AssetStatus;
  metrology_regime: MetrologyRegime;
  last_calibration_date: string | null;
  next_calibration_date: string | null;
  customer_id: string;
  customer_remote_id: number | null;
  customer_name: string | null;
  customer_tax_id: string | null;
  customer_qualification_status: string | null;
};

type OpenOrderRow = {
  id: string;
  asset_id: string;
  public_id: string | null;
  service_order_number: string;
  status: string;
};

export function searchLocalAssetsForIntake(
  database: LocalDatabase,
  input: LocalAssetIntakeSearchInput,
): AssetIntakeSearchData {
  const query = input.query.trim();
  if (!query) return { data: [] };
  const limit = Math.max(1, Math.min(input.limit, 50));

  const rows = database
    .prepare<
      { pattern: string; prefix: string; exact: string; limit: number },
      IntakeMatchRow
    >(
      `
SELECT
  a.id,
  a.remote_id,
  a.name,
  a.tag,
  a.serial_number,
  a.manufacturer,
  a.model,
  at.name AS asset_type_name,
  at.slug AS asset_type_slug,
  a.status,
  a.metrology_regime,
  a.last_calibration_date,
  a.next_calibration_date,
  a.customer_id,
  c.remote_id AS customer_remote_id,
  c.name AS customer_name,
  ${customerPrimaryIdentifierSql("c")} AS customer_tax_id,
  json_extract(c.compliance_json, '$.qualificationStatus') AS customer_qualification_status
FROM assets a
LEFT JOIN customers c ON c.id = a.customer_id
LEFT JOIN asset_types at ON at.id = a.asset_type_id
WHERE a.deleted_at IS NULL
  AND (
    a.tag LIKE @pattern OR
    a.serial_number LIKE @pattern OR
    a.name LIKE @pattern OR
    a.manufacturer LIKE @pattern OR
    a.model LIKE @pattern OR
    c.name LIKE @pattern
  )
ORDER BY
  CASE
    WHEN lower(a.tag) = lower(@exact) OR lower(a.serial_number) = lower(@exact) THEN 0
    WHEN a.tag LIKE @prefix OR a.serial_number LIKE @prefix THEN 1
    ELSE 2
  END,
  c.name ASC,
  a.tag ASC
LIMIT @limit
`,
    )
    .all({ pattern: `%${query}%`, prefix: `${query}%`, exact: query, limit });

  const openByAsset = openOrdersByAsset(
    database,
    rows.map((row) => row.id),
  );

  return {
    data: rows.map(
      (row): AssetIntakeMatch => ({
        id: row.remote_id ?? stableLocalNumericId(row.id),
        name: row.name,
        tag: row.tag,
        serialNumber: row.serial_number,
        manufacturer: row.manufacturer,
        model: row.model,
        assetTypeName: row.asset_type_name ?? "Tipo local",
        assetTypeSlug: row.asset_type_slug,
        status: row.status,
        metrologyRegime: row.metrology_regime,
        lastCalibrationDate: row.last_calibration_date,
        nextCalibrationDate: row.next_calibration_date,
        customerId:
          row.customer_remote_id ?? stableLocalNumericId(row.customer_id),
        customerName: row.customer_name ?? "Cliente local",
        customerTaxId: row.customer_tax_id,
        customerSuspended: row.customer_qualification_status === "suspended",
        openServiceOrder: openByAsset.get(row.id) ?? null,
      }),
    ),
  };
}

function openOrdersByAsset(database: LocalDatabase, assetIds: string[]) {
  const open = new Map<string, AssetIntakeMatch["openServiceOrder"]>();
  if (assetIds.length === 0) return open;

  const assetParams = Object.fromEntries(
    assetIds.map((id, index) => [`asset${index}`, id]),
  );
  const statusParams = Object.fromEntries(
    SERVICE_ORDER_IN_LAB_STATUSES.map((status, index) => [
      `status${index}`,
      status,
    ]),
  );
  const params = { ...assetParams, ...statusParams };
  const rows = database
    .prepare<typeof params, OpenOrderRow>(
      `
SELECT so.id, so.asset_id, so.public_id, so.service_order_number, so.status
FROM service_orders so
WHERE so.asset_id IN (${Object.keys(assetParams)
        .map((key) => `@${key}`)
        .join(", ")})
  AND so.status IN (${Object.keys(statusParams)
    .map((key) => `@${key}`)
    .join(", ")})
ORDER BY so.opened_at DESC
`,
    )
    .all(params);

  for (const row of rows) {
    if (open.has(row.asset_id) || !isServiceOrderStatus(row.status)) continue;
    open.set(row.asset_id, {
      publicId: row.public_id ?? row.id,
      serviceOrderNumber: row.service_order_number,
      status: row.status,
    });
  }
  return open;
}
