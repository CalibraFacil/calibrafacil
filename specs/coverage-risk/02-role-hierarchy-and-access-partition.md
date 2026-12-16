# Mini-spec [HIGH RISK / CUT-LINE]: role hierarchy + portal/internal partition

Target: `packages/auth/src/access.ts` — `roles`, `roleLabels`, `isRoleName`,
`roleNameFromUnknown`, `portalPermissions`; `apps/api/src/middleware/permission.ts` —
`requirePermission`, `requirePortalPermission`.
Test file: `packages/auth/src/access.spec.ts` (same file as spec 01, or a sibling
`access-roles.spec.ts`).

## CUT-LINE — pair-don't-loop discipline

Tenant/role partitioning. Assert the SPEC's intended values; if code
disagrees, STOP and escalate. Do NOT modify `access.ts`.

## Oracle (intended)

- Member roles (`roles` in `packages/auth/src/access.ts`): exactly `owner`, `admin`,
  `technician`, `operator`, `member`; `member` is the default and the fallback for an unknown
  value. There is no portal member role.
- Portal permissions: `portalPermissions`, an access-control role that is NOT in `roles`, checked
  only by `requirePortalPermission` on portal routes.

## Acceptance Criteria

- REQ-ROLE-001: `getRoleLevel` SHALL return each role's index in `ROLE_HIERARCHY`
  (member=0 … owner=4), asserted for every role.
- REQ-ROLE-002: WHEN comparing roles, `hasEqualOrHigherRole(a,b)` SHALL return `true` iff
  a's hierarchy level ≥ b's — verified with owner≥admin (true), operator≥admin (false),
  and equal roles (true). [HIGH RISK]
- REQ-ROLE-003: The member roles SHALL be exactly the five laboratory roles, the old
  `client_user` SHALL NOT be a role name, and the portal permission set SHALL NOT be one of the
  member roles. The database SHALL refuse a `member` or `invitation` row whose role is not a
  comma-separated list of laboratory roles (`member_role_known`, `invitation_role_known`).
  [HIGH RISK]
- REQ-ROLE-004: `portalPermissions` SHALL allow the customer-facing reads and portal writes
  and SHALL refuse every laboratory action (approve, convert, client management, settings,
  finance, membership). `requirePortalPermission` SHALL refuse a laboratory session and a
  portal session without an active access; `requirePermission` SHALL refuse any request
  without a membership. [HIGH RISK]

## Notes

- Table-driven assertions over the five roles for REQ-ROLE-001 and over the refused actions for
  REQ-ROLE-004.
- REQ-ROLE-005 to 008 covered platform-role parsing and the backoffice gate, both removed
  with the backoffice.
