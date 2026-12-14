import type { Env } from "@calibra-facil/jobs-core";
import { applicationRoleUrl, makeTestEnv } from "./env";

export { applicationRoleUrl };

export function ownerDatabaseUrl(): string {
  const ownerUrl = process.env.DATABASE_URL;
  if (!ownerUrl) throw new Error("DATABASE_URL is not set");
  return ownerUrl;
}

export function envAsApplicationRole(
  options: { withOwnerUrl?: boolean } & Partial<Env> = {},
): Env {
  const { withOwnerUrl = true, ...overrides } = options;
  const ownerUrl = ownerDatabaseUrl();
  return {
    ...makeTestEnv(overrides),
    DATABASE_URL: applicationRoleUrl(ownerUrl),
    DATABASE_RLS_MODE: "enforced",
    DATABASE_OWNER_URL: withOwnerUrl ? ownerUrl : undefined,
  };
}

export function toRows(result: unknown): unknown[] {
  if (result && typeof result === "object" && "rows" in result) {
    const inner = Reflect.get(result, "rows");
    return Array.isArray(inner) ? inner : [];
  }
  return Array.isArray(result) ? result : [];
}

export function field(row: unknown, key: string): unknown {
  return row && typeof row === "object" && key in row
    ? Reflect.get(row, key)
    : undefined;
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : String(value ?? "");
}
