# Tenant Auth and Role Flows

How identity, laboratories, roles and portal access fit together (portal identity since
migration 0167; the old client-organization model removed in migration 0183).

## 1) Two identities, two sign-ins

- **Laboratory staff** are `user` rows, signed in by the lab Better Auth instance
  (`/api/auth/lab/*`, `lab.session_token`). A staff person's role is per membership
  (`member.role`) per laboratory.
- **Customer contacts** are `portal_user` rows, signed in by the portal Better Auth instance
  (`/api/auth/portal/*`, its own secret and cookie). Each portal user has a 1:1 actor mirror in
  `user` (same id, `<id>@portal-actor.invalid`) used only to name them in audit trails; the
  database refuses an account, passkey, session or membership for a mirror.

A session from one surface is never read by the other (`session-surface.int.spec.ts`).

## 2) Every organization is a laboratory

- `organization` has no type: each row is a laboratory, the tenant root of every lab table.
- Member and invitation roles are only `owner`, `admin`, `technician`, `operator`, `member`
  (comma-separated when several). The database refuses any other value
  (`member_role_known`, `invitation_role_known`) and the membership hooks refuse it before the
  write.

Example: the same staff e-mail can be `technician` in laboratory `A` and `owner` in laboratory
`B`. The active laboratory of the session decides which membership applies.

## 3) Portal access

- A portal user reaches a customer (or a customer group) only through a
  `customer_portal_access` row, whose tenant column is the laboratory. Invitations are
  `portal_invitation` rows of the laboratory.
- The portal session names one access (`portal_session.active_access_id`); the API checks it
  against the person's active accesses on every request (`requirePortalProtected`) and binds
  every statement to that access's laboratory.
- A person can hold accesses to several customers, at several laboratories, and switches between
  them in the portal.

## 4) Authorization

- Lab routes: lab session + membership of the active laboratory (`requireLabProtected`), then
  `requirePermission` / `requireRole` on the member's role. A portal session never passes them.
- Portal routes: portal session + active access (`requirePortalProtected`), then
  `requirePortalPermission`, which checks `portalPermissions`: an access-control role that is not
  one of the member roles, so no member can hold it.

## 5) Mental model

- Identity answers "who is this person?" (`user` for staff, `portal_user` for customers).
- Membership answers "what can this person do in this laboratory?" (`member.role`).
- Access answers "which customer of which laboratory may this portal user see?"
  (`customer_portal_access`).
