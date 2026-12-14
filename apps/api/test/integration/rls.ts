import { afterEach } from "vitest";
import {
  createRoleDatabase,
  type RoleDatabase,
} from "@calibra-facil/db/role-connection";
import { assertHarnessWorkerDb } from "./guard";

const open: RoleDatabase[] = [];

export function openAppRoleDb(): RoleDatabase {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  assertHarnessWorkerDb(url);
  const database = createRoleDatabase(url, { role: "calibra_app", max: 1 });
  open.push(database);
  return database;
}

afterEach(async () => {
  const closing = open.splice(0).map((database) => database.close());
  await Promise.all(closing);
});

export async function sqlStateOf(work: Promise<unknown>): Promise<string> {
  try {
    await work;
  } catch (error) {
    let current: unknown = error;
    for (let depth = 0; depth < 5 && current !== undefined; depth += 1) {
      if (typeof current === "object" && current !== null) {
        const code: unknown = Reflect.get(current, "code");
        if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
        current = Reflect.get(current, "cause");
      } else {
        break;
      }
    }
    throw error;
  }
  return "no error";
}
