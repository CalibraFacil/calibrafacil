import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@calibra-facil/db";

describe("application session timeouts (roadmap 2 D4)", () => {
  it("REQ-D4-3: the application session has statement and idle-in-transaction timeouts", async () => {
    const result = await db.execute(sql`
      select
        current_setting('statement_timeout') as statement_timeout,
        current_setting('idle_in_transaction_session_timeout') as idle_timeout
    `);
    const rows: unknown = Array.isArray(result)
      ? result
      : Reflect.get(Object(result), "rows");
    if (!Array.isArray(rows)) throw new Error("expected rows");
    expect(rows[0]).toEqual({
      statement_timeout: "1min",
      idle_timeout: "1min",
    });
  });
});
