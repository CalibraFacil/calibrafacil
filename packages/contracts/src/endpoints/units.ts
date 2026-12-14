import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { ORGANIZATION_UNIT_STATUSES } from "@calibra-facil/schemas/machines";
import {
  CreateUnitSchema,
  UpdateAssignmentsSchema,
  UpdateMemberRoleSchema,
  UpdateUnitSchema,
  UnitAssignmentRoleSchema,
  PartyIdentifierSchema,
} from "@calibra-facil/schemas";

import { nullableString } from "../common";
import { endpoint, type EndpointGroup } from "./define";

const governanceViewerSchema = z.object({
  isGlobalManager: z.boolean(),
  canManageOrganizationUnits: z.boolean(),
  canManageAssignments: z.boolean(),
  canManageGlobalRoles: z.boolean(),
  canViewGovernance: z.boolean(),
  canAccessConsolidatedView: z.boolean(),
  managedUnitIds: z.array(z.number()),
});
export type GovernanceViewer = z.infer<typeof governanceViewerSchema>;

const unitAssignmentRoleSchema = UnitAssignmentRoleSchema;
export type UnitAssignmentRole = z.infer<typeof unitAssignmentRoleSchema>;

const accessibleUnitSchema = z.object({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
  role: z.string(),
});

const unitsContextSchema = z.object({
  activeUnitId: z.number().nullable(),
  activeUnitName: nullableString,
  selectedUnitScope: z.enum(["all", "unit"]),
  canAccessAllUnits: z.boolean(),
  viewer: governanceViewerSchema,
  scopeSummary: z.object({
    isConsolidated: z.boolean(),
    activeUnitId: z.number().nullable(),
    activeUnitName: nullableString,
    accessibleUnitsCount: z.number(),
    managedUnitsCount: z.number(),
    effectiveRole: z.string(),
    effectiveRoleLabel: z.string(),
    label: z.string(),
    description: z.string(),
  }),
  data: z.array(accessibleUnitSchema),
});
export type UnitsContext = z.infer<typeof unitsContextSchema>;

const organizationUnitSchema = z.object({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
  status: z.enum(ORGANIZATION_UNIT_STATUSES),
  isDefault: z.boolean(),
  createdAt: z.string(),
  archivedAt: nullableString,
  legalName: nullableString,
  cnpj: nullableString,
  street: nullableString,
  number: nullableString,
  complement: nullableString,
  neighbourhood: nullableString,
  city: nullableString,
  state: nullableString,
  cep: nullableString,
  country: nullableString.optional(),
  postalCode: nullableString.optional(),
  subdivision: nullableString.optional(),
  locality: nullableString.optional(),
  cityCode: nullableString.optional(),
  unitDetail: nullableString.optional(),
  identifiers: z.array(PartyIdentifierSchema).optional(),
});
export type OrganizationUnit = z.infer<typeof organizationUnitSchema>;

const organizationUnitsResponseSchema = z.object({
  data: z.array(organizationUnitSchema),
  viewer: governanceViewerSchema,
});
export type OrganizationUnitsData = z.infer<
  typeof organizationUnitsResponseSchema
>;

const governanceMemberSchema = z.object({
  id: z.string(),
  userId: z.string(),
  role: z.string(),
  name: z.string(),
  email: z.string(),
  createdAt: z.string(),
  assignments: z.array(
    z.object({
      unitId: z.number(),
      unitName: z.string(),
      role: unitAssignmentRoleSchema,
    }),
  ),
});
export type GovernanceMember = z.infer<typeof governanceMemberSchema>;

const governanceMembersResponseSchema = z.object({
  data: z.array(governanceMemberSchema),
  viewer: governanceViewerSchema,
});
export type OrganizationGovernanceMembersData = z.infer<
  typeof governanceMembersResponseSchema
>;

const governanceActivityEntrySchema = z.object({
  id: z.number(),
  action: z.string(),
  entityType: z.string(),
  entityId: nullableString,
  createdAt: z.string(),
  details: z.record(z.string(), z.unknown()).nullable(),
  unit: z.object({ id: z.number(), name: z.string() }).nullable(),
  actorUser: z
    .object({ id: z.string(), name: z.string(), email: nullableString })
    .nullable(),
});
export type GovernanceActivityEntry = z.infer<
  typeof governanceActivityEntrySchema
>;

const governanceActivityResponseSchema = z.object({
  data: z.array(governanceActivityEntrySchema),
  viewer: governanceViewerSchema,
});
export type OrganizationGovernanceActivityData = z.infer<
  typeof governanceActivityResponseSchema
>;

const successSchema = z.object({ success: z.literal(true) });

const DESKTOP_LABEL = "Governança de unidades";

export const unitEndpoints = {
  getDashboardUnits: endpoint({
    method: "get",
    path: "/api/units",
    response: unitsContextSchema,
    failure: uiText("Falha ao carregar unidades"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { calibration: ["read"] },
  }),
  listAdminUnits: endpoint({
    method: "get",
    path: "/api/units/admin/units",
    response: organizationUnitsResponseSchema,
    failure: uiText("Falha ao carregar unidades"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  listAdminMembers: endpoint({
    method: "get",
    path: "/api/units/admin/members",
    response: governanceMembersResponseSchema,
    failure: uiText("Falha ao carregar governança por unidade"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  listAdminActivity: endpoint({
    method: "get",
    path: "/api/units/admin/activity",
    response: governanceActivityResponseSchema,
    failure: uiText("Falha ao carregar atividade de governança"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  createAdminUnit: endpoint({
    method: "post",
    path: "/api/units/admin/units",
    body: CreateUnitSchema,
    response: organizationUnitSchema,
    status: 201,
    failure: uiText("Erro ao criar unidade"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  updateAdminUnit: endpoint({
    method: "patch",
    path: "/api/units/admin/units/:id",
    body: UpdateUnitSchema,
    response: organizationUnitSchema,
    failure: uiText("Erro ao atualizar unidade"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  updateMemberAssignments: endpoint({
    method: "put",
    path: "/api/units/admin/members/:memberId/assignments",
    body: UpdateAssignmentsSchema,
    response: successSchema,
    failure: uiText("Erro ao atualizar atribuições"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  updateMemberRole: endpoint({
    method: "patch",
    path: "/api/units/admin/members/:memberId/role",
    body: UpdateMemberRoleSchema,
    response: successSchema,
    failure: uiText("Erro ao atualizar papel global"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;
