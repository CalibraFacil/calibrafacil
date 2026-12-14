import { uiText, uiTextRecord } from "@calibra-facil/shared/ui-text";
import { createAccessControl } from "better-auth/plugins/access";
import {
  defaultStatements,
  adminAc,
  memberAc,
  ownerAc,
} from "better-auth/plugins/organization/access";
import {
  adminAc as platformAdminAc,
  defaultStatements as platformDefaultStatements,
  userAc as platformUserAc,
} from "better-auth/plugins/admin/access";
import type { JobStatus } from "@calibra-facil/schemas";
import {
  canTransition,
  type JobCommand,
} from "@calibra-facil/schemas/job-transitions";

const statements = {
  ...defaultStatements,

  calibration: [
    "create",
    "read",
    "update",
    "delete",
    "assign_technician",
    "execute",
    "submit",
    "approve",
    "reject",
  ],

  request: ["create", "read", "update", "convert"],

  template: ["create", "read", "update", "delete", "publish"],

  standard: ["create", "read", "update", "delete", "renew"],

  equipment: ["create", "read", "update", "delete"],

  client: ["create", "read", "update", "delete", "manage_portal"],

  certificate: ["read", "download", "verify"],

  report: ["read", "export"],

  audit: ["read", "export"],

  settings: ["read", "update"],

  billing: ["read", "update"],

  financial: [
    "read",
    "contract_create",
    "contract_update",
    "document_create",
    "document_issue",
    "document_void",
    "receipt_record",
    "export",
  ],

  service_order: [
    "read",
    "create",
    "update",
    "cancel",
    "close",
    "reopen",
    "assign_technician",
    "evaluate",
    "quote_create",
    "quote_send",
    "quote_approve_manually",
    "quote_reject_manually",
    "execute",
    "deliver",
    "print_intake_document",
    "print_tag",
    "view_financial_values",
    "manage_settings",
  ],

  service: ["create", "read", "update", "delete"],

  non_conformance: [
    "create",
    "read",
    "update",
    "approve_disposition",
    "escalate",
  ],

  capa: ["create", "read", "update", "implement", "verify", "close"],

  proficiency_test: [
    "create",
    "read",
    "update",
    "delete",
    "record_results",
    "close",
  ],

  spc: ["create", "read", "update", "delete", "recalculate", "escalate"],

  competence: ["create", "read", "update", "delete", "evaluate", "approve"],
} as const;

export const ac = createAccessControl(statements);

const member = ac.newRole({
  ...memberAc.statements,

  calibration: ["read"],
  request: ["read"],
  template: ["read"],
  standard: ["read"],
  equipment: ["read"],
  client: ["read"],
  certificate: ["read", "download"],
  report: ["read"],
  settings: ["read"],
  service: ["read"],
  service_order: [
    "read",
    "create",
    "update",
    "print_intake_document",
    "print_tag",
  ],
  non_conformance: ["read"],
  capa: ["read"],
  proficiency_test: ["read"],
  spc: ["read"],
  competence: ["read"],
});

const operator = ac.newRole({
  ...memberAc.statements,

  calibration: ["create", "read", "assign_technician", "execute", "submit"],
  request: ["create", "read", "update", "convert"],
  template: ["read"],
  standard: ["read"],
  equipment: ["create", "read", "update", "delete"],
  client: ["create", "read", "update", "delete", "manage_portal"],
  certificate: ["read", "download", "verify"],
  report: ["read"],
  audit: ["read"],
  settings: ["read"],
  service: ["read"],
  service_order: [
    "read",
    "create",
    "update",
    "evaluate",
    "execute",
    "print_intake_document",
    "print_tag",
  ],
  non_conformance: ["read"],
  capa: ["read"],
  proficiency_test: ["read"],
  spc: ["read"],
  competence: ["read"],
});

const technician = ac.newRole({
  ...memberAc.statements,

  calibration: [
    "create",
    "read",
    "update",
    "delete",
    "assign_technician",
    "execute",
    "submit",
  ],
  request: ["read", "update", "convert"],

  template: ["read"],

  standard: ["read"],

  equipment: ["create", "read", "update", "delete"],

  client: ["create", "read", "update", "delete"],

  certificate: ["read", "download", "verify"],

  report: ["read"],

  audit: ["read"],

  settings: ["read"],

  service: ["read"],
  service_order: [
    "read",
    "evaluate",
    "execute",
    "print_intake_document",
    "print_tag",
  ],

  non_conformance: ["create", "read", "update"],

  capa: ["create", "read", "update", "implement"],
  proficiency_test: ["create", "read", "update", "record_results"],
  spc: ["create", "read", "update", "recalculate"],
  competence: ["create", "read"],
});

const admin = ac.newRole({
  ...adminAc.statements,

  calibration: [
    "create",
    "read",
    "update",
    "delete",
    "assign_technician",
    "execute",
    "submit",
    "approve",
    "reject",
  ],
  request: ["create", "read", "update", "convert"],

  template: ["create", "read", "update", "delete", "publish"],

  standard: ["create", "read", "update", "delete", "renew"],

  equipment: ["create", "read", "update", "delete"],

  client: ["create", "read", "update", "delete", "manage_portal"],

  certificate: ["read", "download", "verify"],

  report: ["read", "export"],

  audit: ["read", "export"],

  settings: ["read", "update"],

  billing: ["read"],

  financial: [
    "read",
    "contract_create",
    "contract_update",
    "document_create",
    "document_issue",
    "document_void",
    "receipt_record",
    "export",
  ],

  service: ["create", "read", "update", "delete"],
  service_order: [
    "read",
    "create",
    "update",
    "cancel",
    "close",
    "reopen",
    "assign_technician",
    "evaluate",
    "quote_create",
    "quote_send",
    "quote_approve_manually",
    "quote_reject_manually",
    "execute",
    "deliver",
    "print_intake_document",
    "print_tag",
    "view_financial_values",
    "manage_settings",
  ],

  non_conformance: [
    "create",
    "read",
    "update",
    "approve_disposition",
    "escalate",
  ],

  capa: ["create", "read", "update", "implement", "verify", "close"],
  proficiency_test: [
    "create",
    "read",
    "update",
    "delete",
    "record_results",
    "close",
  ],
  spc: ["create", "read", "update", "delete", "recalculate", "escalate"],
  competence: ["create", "read", "update", "delete", "evaluate", "approve"],
});

const owner = ac.newRole({
  ...ownerAc.statements,

  calibration: [
    "create",
    "read",
    "update",
    "delete",
    "assign_technician",
    "execute",
    "submit",
    "approve",
    "reject",
  ],
  request: ["create", "read", "update", "convert"],

  template: ["create", "read", "update", "delete", "publish"],

  standard: ["create", "read", "update", "delete", "renew"],

  equipment: ["create", "read", "update", "delete"],

  client: ["create", "read", "update", "delete", "manage_portal"],

  certificate: ["read", "download", "verify"],

  report: ["read", "export"],

  audit: ["read", "export"],

  settings: ["read", "update"],

  billing: ["read", "update"],

  financial: [
    "read",
    "contract_create",
    "contract_update",
    "document_create",
    "document_issue",
    "document_void",
    "receipt_record",
    "export",
  ],

  service: ["create", "read", "update", "delete"],
  service_order: [
    "read",
    "create",
    "update",
    "cancel",
    "close",
    "reopen",
    "assign_technician",
    "evaluate",
    "quote_create",
    "quote_send",
    "quote_approve_manually",
    "quote_reject_manually",
    "execute",
    "deliver",
    "print_intake_document",
    "print_tag",
    "view_financial_values",
    "manage_settings",
  ],

  non_conformance: [
    "create",
    "read",
    "update",
    "approve_disposition",
    "escalate",
  ],

  capa: ["create", "read", "update", "implement", "verify", "close"],
  proficiency_test: [
    "create",
    "read",
    "update",
    "delete",
    "record_results",
    "close",
  ],
  spc: ["create", "read", "update", "delete", "recalculate", "escalate"],
  competence: ["create", "read", "update", "delete", "evaluate", "approve"],
});

const client_user = ac.newRole({
  equipment: ["read", "create", "update"],

  calibration: ["read"],

  request: ["create", "read"],

  certificate: ["read", "download", "verify"],

  billing: ["read"],

  service: ["read"],
  service_order: ["read"],
});

export const roles = {
  owner,
  admin,
  technician,
  operator,
  member,
  client_user,
} as const;

export type RoleName = keyof typeof roles;

export function isRoleName(value: unknown): value is RoleName {
  return typeof value === "string" && Object.hasOwn(roles, value);
}

export function roleNameFromUnknown(value: unknown): RoleName {
  return isRoleName(value) ? value : "member";
}

const ROLE_NAMES: readonly RoleName[] = [
  "client_user",
  "member",
  "operator",
  "technician",
  "admin",
  "owner",
];

export const INTERNAL_ROLES: RoleName[] = [
  "member",
  "operator",
  "technician",
  "admin",
  "owner",
];

export const PORTAL_ACCESS_ROLES = ["client_user"] as const;

export const PORTAL_VISIBLE_MEMBER_ROLES = [...PORTAL_ACCESS_ROLES] as const;

export const PORTAL_MANAGEABLE_MEMBER_ROLES = ["client_user"] as const;

export type PortalAccessRole = (typeof PORTAL_ACCESS_ROLES)[number];
export type PortalVisibleMemberRole =
  (typeof PORTAL_VISIBLE_MEMBER_ROLES)[number];
export type PortalManageableMemberRole =
  (typeof PORTAL_MANAGEABLE_MEMBER_ROLES)[number];

export function isPortalVisibleMemberRole(
  role: string,
): role is PortalVisibleMemberRole {
  return role === "client_user";
}

export function isPortalManageableMemberRole(
  role: string,
): role is PortalManageableMemberRole {
  return role === "client_user";
}

export const roleLabels: Record<RoleName, string> = uiTextRecord({
  member: uiText("Membro"),
  operator: uiText("Operador"),
  technician: uiText("Técnico"),
  admin: uiText("Administrador"),
  owner: uiText("Proprietário"),
  client_user: uiText("Cliente"),
});

type Resource = keyof typeof statements;

type ActionForResource<R extends Resource> = (typeof statements)[R][number];

export type PermissionCheck = {
  [R in Resource]?: ActionForResource<R>[];
};

export type CalibrationAction =
  | "edit"
  | "delete"
  | "submit"
  | "approve"
  | "reject";

const CALIBRATION_ACTIONS = {
  edit: { command: "execute", permission: "execute" },
  delete: { command: "cancel", permission: "delete" },
  submit: { command: "submit", permission: "submit" },
  approve: { command: "approve", permission: "approve" },
  reject: { command: "reject", permission: "reject" },
} as const satisfies Record<
  CalibrationAction,
  { command: JobCommand; permission: ActionForResource<"calibration"> }
>;

function roleHoldsPermission(
  role: RoleName,
  permission: ActionForResource<"calibration">,
): boolean {
  return roles[role].authorize({ calibration: [permission] }).success;
}

export function canPerformCalibrationAction(
  role: RoleName,
  status: JobStatus,
  action: CalibrationAction,
): boolean {
  const { command, permission } = CALIBRATION_ACTIONS[action];
  return (
    canTransition(status, command) && roleHoldsPermission(role, permission)
  );
}

export function rolesAllowedTo(action: CalibrationAction): RoleName[] {
  const { permission } = CALIBRATION_ACTIONS[action];
  return ROLE_NAMES.filter((role) => roleHoldsPermission(role, permission));
}

export const CALIBRATION_APPROVER_ROLES: readonly RoleName[] =
  rolesAllowedTo("approve");

export const CALIBRATION_EXECUTOR_ROLES: readonly RoleName[] =
  rolesAllowedTo("edit");

export function roleIsOneOf(
  role: string,
  allowed: readonly RoleName[],
): boolean {
  return allowed.some((candidate) => candidate === role);
}

const platformStatements = {
  ...platformDefaultStatements,
} as const;

export const platformAc = createAccessControl(platformStatements);

const platformUser = platformAc.newRole({
  ...platformUserAc.statements,
});

const platformOperator = platformAc.newRole({
  ...platformUserAc.statements,
  user: ["list", "impersonate"],
  session: ["list", "revoke"],
});

const platformAdmin = platformAc.newRole({
  ...platformAdminAc.statements,
});

export const platformRoles = {
  user: platformUser,
  platform_operator: platformOperator,
  platform_admin: platformAdmin,
} as const;
