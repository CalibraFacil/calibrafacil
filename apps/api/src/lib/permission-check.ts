import { ac, type PermissionCheck } from "@calibra-facil/auth/access";

export function isPermissionCheck(value: unknown): value is PermissionCheck {
  if (typeof value !== "object" || value === null) return false;
  const known = new Map<string, readonly string[]>(
    Object.entries(ac.statements),
  );
  return Object.entries(value).every(([resource, actions]) => {
    const allowed = known.get(resource);
    return (
      allowed !== undefined &&
      Array.isArray(actions) &&
      actions.every(
        (action) => typeof action === "string" && allowed.includes(action),
      )
    );
  });
}
