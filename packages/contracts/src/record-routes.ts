export const RECORD_KINDS = [
  "asset",
  "billing_document",
  "calibration_job",
  "calibration_method",
  "calibration_request",
  "calibration_visit",
  "commercial_agreement",
  "control_chart",
  "corrective_action",
  "customer",
  "customer_group",
  "material",
  "non_conformance",
  "personnel_competence",
  "proficiency_test",
  "reference_standard",
  "service",
  "service_order",
] as const;

export type RecordKind = (typeof RECORD_KINDS)[number];

type RecordRouteParam = {
  readonly path: string;
  readonly param: string;
  readonly kind: RecordKind;
};

export const RECORD_ROUTE_PARAMS: readonly RecordRouteParam[] = [
  { path: "/api/assets/:id", param: "id", kind: "asset" },
  {
    path: "/api/calibration-requests/:id",
    param: "id",
    kind: "calibration_request",
  },
  { path: "/api/capa/:id", param: "id", kind: "corrective_action" },
  { path: "/api/competences/:id", param: "id", kind: "personnel_competence" },
  { path: "/api/customer-groups/:id", param: "id", kind: "customer_group" },
  { path: "/api/customers/:id", param: "id", kind: "customer" },
  {
    path: "/api/finance/certificate-releases/:calibrationJobId",
    param: "calibrationJobId",
    kind: "calibration_job",
  },
  {
    path: "/api/finance/contracts/:id",
    param: "id",
    kind: "commercial_agreement",
  },
  {
    path: "/api/finance/customers/:customerId",
    param: "customerId",
    kind: "customer",
  },
  {
    path: "/api/finance/documents/:id",
    param: "id",
    kind: "billing_document",
  },
  { path: "/api/jobs/:id", param: "id", kind: "calibration_job" },
  { path: "/api/materials/:id", param: "id", kind: "material" },
  { path: "/api/methods/:id", param: "id", kind: "calibration_method" },
  { path: "/api/nc/:id", param: "id", kind: "non_conformance" },
  {
    path: "/api/proficiency-tests/:id",
    param: "id",
    kind: "proficiency_test",
  },
  { path: "/api/service-orders/:id", param: "id", kind: "service_order" },
  { path: "/api/services/:id", param: "id", kind: "service" },
  { path: "/api/spc/charts/:id", param: "id", kind: "control_chart" },
  { path: "/api/standards/:id", param: "id", kind: "reference_standard" },
  { path: "/api/visits/:id", param: "id", kind: "calibration_visit" },
];

export function recordRouteParamsOf(
  path: string,
): readonly { param: string; kind: RecordKind }[] {
  return RECORD_ROUTE_PARAMS.filter(
    (entry) => path === entry.path || path.startsWith(`${entry.path}/`),
  ).map(({ param, kind }) => ({ param, kind }));
}
