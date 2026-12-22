import { getDb, getSystemDb } from "@calibra-facil/db";
import { assertHarnessWorkerDb } from "./guard";

function applicationRoleUrl(ownerUrl: string): string {
  const url = new URL(ownerUrl);
  url.searchParams.set("options", "-c role=calibra_app");
  return url.toString();
}

function closerOf(database: object): () => Promise<void> {
  const client: unknown = Reflect.get(database, "$client");
  const end: unknown =
    client && typeof client === "object" ? Reflect.get(client, "end") : null;
  if (typeof end !== "function") return async () => undefined;
  return async () => {
    await Reflect.apply(end, client, [{ timeout: 5 }]);
  };
}

export async function asApplicationRole<T>(
  work: () => T | Promise<T>,
): Promise<T> {
  const ownerUrl = process.env.DATABASE_URL;
  if (!ownerUrl) throw new Error("DATABASE_URL is not set");
  assertHarnessWorkerDb(ownerUrl);
  const previous = {
    owner: process.env.DATABASE_OWNER_URL,
    mode: process.env.DATABASE_RLS_MODE,
  };
  const closeOwnerPool = closerOf(getDb());
  process.env.DATABASE_URL = applicationRoleUrl(ownerUrl);
  process.env.DATABASE_OWNER_URL = ownerUrl;
  process.env.DATABASE_RLS_MODE = "enforced";
  const closeApplicationPool = closerOf(getDb());
  getSystemDb();
  try {
    return await work();
  } finally {
    process.env.DATABASE_URL = ownerUrl;
    if (previous.owner === undefined) delete process.env.DATABASE_OWNER_URL;
    else process.env.DATABASE_OWNER_URL = previous.owner;
    if (previous.mode === undefined) delete process.env.DATABASE_RLS_MODE;
    else process.env.DATABASE_RLS_MODE = previous.mode;
    await closeApplicationPool();
    await closeOwnerPool();
  }
}
