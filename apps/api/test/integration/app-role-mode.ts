import { AsyncLocalStorage } from "node:async_hooks";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";
import type { QueryObserver } from "@calibra-facil/db";
import {
  createRoleDatabase,
  type RoleDatabase,
} from "@calibra-facil/db/role-connection";
import { POLICY_NAME, rlsTables } from "@calibra-facil/db/rls-sql";
import {
  createTransactionScopeRunner,
  currentTransactionScope,
  type OpenTransaction,
} from "@calibra-facil/db/testing";
import { assertHarnessWorkerDb } from "./guard";
import {
  normalizeStatement,
  requestPathOf,
  sourceModuleFromStack,
} from "./rls-shadow-report-lib";

const MARKER = "calibra-rls: no organization set | ";

type Store = {
  readonly app: true;
  readonly path: string;
  readonly source: string | null;
};
const REPO_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

const origins = new Map<string, Store>();

let observer: QueryObserver | null = null;

function tagAccess(): void {
  if (!reportEnabled()) return;
  const store = context.getStore();
  if (!store) return;
  const holder: { stack?: string } = {};
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 14;
  Error.captureStackTrace(holder);
  Error.stackTraceLimit = limit;
  const source = sourceModuleFromStack(holder.stack ?? "", REPO_ROOT);
  if (source) context.enterWith({ ...store, source });
}
const context = new AsyncLocalStorage<Store>();

export function appRoleEnabled(): boolean {
  return process.env.CALIBRA_API_DB_ROLE !== "owner";
}

function reportEnabled(): boolean {
  return process.env.CALIBRA_RLS_REPORT === "1";
}

function record(entry: Record<string, unknown>): void {
  const file = process.env.CALIBRA_RLS_REPORT_FILE;
  if (file) appendFileSync(file, `${JSON.stringify(entry)}\n`);
}

const PROBE_FUNCTION = `CREATE OR REPLACE FUNCTION calibra_rls_probe_org() RETURNS text
LANGUAGE plpgsql STABLE AS $$
DECLARE v text := nullif(current_setting('calibra.organization_id', true), '');
BEGIN
  IF v IS NULL THEN
    RAISE WARNING '${MARKER}%', current_query();
  END IF;
  RETURN v;
END
$$`;

function auditMode(): boolean {
  return process.env.CALIBRA_RLS_REPORT_MODE === "audit";
}

function probePolicies(): string[] {
  const statements = [PROBE_FUNCTION];
  for (const entry of rlsTables()) {
    const table = `public."${entry.table}"`;
    const enforced = `"${entry.column}" = (select calibra_rls_probe_org())::${entry.sqlType}`;
    const predicate = auditMode()
      ? `(select calibra_rls_probe_org()) IS NULL OR ${enforced}`
      : enforced;
    statements.push(
      `DROP POLICY IF EXISTS ${POLICY_NAME} ON ${table}`,
      `CREATE POLICY ${POLICY_NAME} ON ${table} AS PERMISSIVE FOR ALL TO calibra_app USING (${predicate}) WITH CHECK (${predicate})`,
    );
  }
  return statements;
}

export function appRoleHono<
  M extends { Hono: new (...args: never[]) => object },
>(actual: M): M {
  if (!appRoleEnabled()) return actual;
  const Base = actual.Hono;
  class AppRoleHono extends Base {
    constructor(...args: never[]) {
      super(...args);
      const original: unknown = Reflect.get(this, "request");
      if (typeof original !== "function") return;
      Reflect.set(this, "request", (...request: unknown[]) =>
        context.run(
          { app: true, path: requestPathOf(request[0]), source: null },
          () => Reflect.apply(original, this, request),
        ),
      );
    }
  }
  return { ...actual, Hono: AppRoleHono };
}

let appDatabase: RoleDatabase | null = null;

function applicationPool(): RoleDatabase {
  if (appDatabase) return appDatabase;
  const url = process.env.DATABASE_URL;
  assertHarnessWorkerDb(url);
  if (!url) throw new Error("app-role: DATABASE_URL is not set");
  appDatabase = createRoleDatabase(url, {
    role: "calibra_app",
    max: 10,
    onNotice: (message) => {
      if (!message.startsWith(MARKER)) return;
      const state = expect.getState();
      const statement = message.slice(MARKER.length);
      const origin = origins.get(normalizeStatement(statement));
      record({
        type: "no-organization",
        file: state.testPath ?? "(unknown)",
        test: state.currentTestName ?? "(outside a test)",
        statement,
        path: origin?.path,
        source: origin?.source ?? undefined,
      });
    },
    onQuery: (query, params) => {
      observer?.onQuery(query, params);
      if (!reportEnabled()) return;
      const store = context.getStore();
      if (store) origins.set(normalizeStatement(query), store);
    },
  });
  return appDatabase;
}

export function appRoleDatabaseInstance(): RoleDatabase["db"] | null {
  return appRoleEnabled() ? applicationPool().db : null;
}

export function outsideApplication<T>(work: () => T): T {
  return context.exit(work);
}

export function appRoleDatabase<
  M extends {
    db: object;
    setQueryObserver: (observer: QueryObserver | null) => void;
    getDb: () => { transaction: OpenTransaction };
    runInTransactionScope: unknown;
  },
>(actual: M): M {
  if (!appRoleEnabled()) return actual;

  const appPool = applicationPool;

  const db = new Proxy(actual.db, {
    get(_, property) {
      tagAccess();
      if (context.getStore() && !currentTransactionScope()) {
        observer?.onAccess?.();
        return Reflect.get(appPool().db, property);
      }
      return Reflect.get(actual.db, property);
    },
  });
  const runInTransactionScope = createTransactionScopeRunner((callback) =>
    context.getStore()
      ? appPool().db.transaction(callback)
      : actual.getDb().transaction(callback),
  );
  return {
    ...actual,
    db,
    runInTransactionScope,
    setQueryObserver: (next: QueryObserver | null) => {
      observer = next;
      actual.setQueryObserver(next);
    },
    getDb: () => {
      tagAccess();
      if (!context.getStore()) return actual.getDb();
      observer?.onAccess?.();
      return appPool().db;
    },
  };
}

export async function installReportProbes(): Promise<void> {
  if (!appRoleEnabled() || !reportEnabled()) return;
  const url = process.env.DATABASE_URL;
  assertHarnessWorkerDb(url);
  if (!url) throw new Error("app-role: DATABASE_URL is not set");
  const owner = createRoleDatabase(url, { role: null, max: 1 });
  try {
    for (const statement of probePolicies()) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await owner.db.$client.unsafe(statement);
    }
  } finally {
    await owner.close();
  }
}
