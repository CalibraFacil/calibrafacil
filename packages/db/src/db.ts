import { readDatabaseConfig } from "@calibra-facil/config";

if (
  typeof process !== "undefined" &&
  readDatabaseConfig().nodeEnv !== "production"
) {
  try {
    await import("dotenv/config");
  } catch {}
}

import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { withPreparedStatements } from "./prepared-client.js";
import * as schema from "./schema.js";
import {
  createTransactionScopeRunner,
  currentTransactionScope,
} from "./transaction-scope.js";

export {
  afterTransactionCommit,
  isInTransactionScope,
} from "./transaction-scope.js";

type Database = ReturnType<typeof drizzlePostgres<typeof schema>>;

export type QueryObserver = {
  onAccess?: () => void;
  onQuery: (query: string, params: unknown[]) => void;
};

let queryObserver: QueryObserver | null = null;

export function setQueryObserver(observer: QueryObserver | null): void {
  queryObserver = observer;
}

const observingLogger = {
  logQuery(query: string, params: unknown[]) {
    queryObserver?.onQuery(query, params);
  },
};

type CachedDatabase = { key: string; database: Database };
let cachedDatabase: CachedDatabase | null = null;
let cachedSystemDatabase: CachedDatabase | null = null;

async function closeDatabase(database: Database): Promise<void> {
  await database.$client.end();
}

export async function closeDatabases(): Promise<void> {
  const open = [cachedDatabase, cachedSystemDatabase];
  cachedDatabase = null;
  cachedSystemDatabase = null;
  await Promise.all(
    open.map((entry) => entry && closeDatabase(entry.database)),
  );
}

function cacheDatabase(key: string, createDatabase: () => Database): Database {
  if (cachedDatabase?.key === key) {
    return cachedDatabase.database;
  }

  const database = createDatabase();
  cachedDatabase = { key, database };
  return database;
}

function cacheSystemDatabase(
  key: string,
  createDatabase: () => Database,
): Database {
  if (cachedSystemDatabase?.key === key) {
    return cachedSystemDatabase.database;
  }

  const database = createDatabase();
  cachedSystemDatabase = { key, database };
  return database;
}

type SessionTimeouts = {
  statementTimeoutMs?: number;
  idleInTransactionTimeoutMs?: number;
};

function createPostgresJsDatabase(
  connectionString: string,
  poolMax: number,
  preparedStatements: boolean,
  timeouts: SessionTimeouts = {},
) {
  const sql = postgres(connectionString, {
    max: poolMax,
    fetch_types: false,
    connection: {
      TimeZone: "UTC",
      ...(preparedStatements ? { plan_cache_mode: "force_custom_plan" } : {}),
      ...(timeouts.statementTimeoutMs
        ? { statement_timeout: timeouts.statementTimeoutMs }
        : {}),
      ...(timeouts.idleInTransactionTimeoutMs
        ? {
            idle_in_transaction_session_timeout:
              timeouts.idleInTransactionTimeoutMs,
          }
        : {}),
    },
  });
  return drizzlePostgres(
    preparedStatements ? withPreparedStatements(sql) : sql,
    { schema, logger: observingLogger },
  );
}

export function getDb(): Database {
  queryObserver?.onAccess?.();
  const config = readDatabaseConfig();
  const isProduction = config.nodeEnv === "production";
  if (!isProduction && currentTransactionScope()) {
    throw new Error(
      "getDb() was called inside a transaction scope: that is a second database connection. Do the work before the scope opens or in afterTransactionCommit.",
    );
  }
  const databaseUrl = config.url;
  if (databaseUrl) {
    return cacheDatabase(
      `database:${databaseUrl}:${config.poolMax}:${config.preparedStatements}:${config.statementTimeoutMs}:${config.idleInTransactionTimeoutMs}`,
      () =>
        createPostgresJsDatabase(
          databaseUrl,
          config.poolMax,
          config.preparedStatements,
          {
            statementTimeoutMs: config.statementTimeoutMs,
            idleInTransactionTimeoutMs: config.idleInTransactionTimeoutMs,
          },
        ),
    );
  }

  throw new Error("No database connection configured. Set DATABASE_URL.");
}

export function getSystemDb(): Database {
  const config = readDatabaseConfig();
  const ownerUrl = config.ownerUrl;
  if (!ownerUrl) return getDb();
  queryObserver?.onAccess?.();
  return cacheSystemDatabase(
    `owner:${ownerUrl}:${config.poolMax}:${config.preparedStatements}`,
    () =>
      createPostgresJsDatabase(
        ownerUrl,
        config.poolMax,
        config.preparedStatements,
      ),
  );
}

const systemProxyTarget: Database = Object.create(null);

export const systemDb = new Proxy(systemProxyTarget, {
  get(_, prop) {
    return Reflect.get(getSystemDb(), prop);
  },
});

export const runInTransactionScope = createTransactionScopeRunner((callback) =>
  getDb().transaction(callback),
);

const dbProxyTarget: Database = Object.create(null);

export const db = new Proxy(dbProxyTarget, {
  get(_, prop) {
    const scope = currentTransactionScope();
    if (scope) {
      queryObserver?.onAccess?.();
      const member = Reflect.get(scope.tx, prop);
      return typeof member === "function" ? member.bind(scope.tx) : member;
    }
    return Reflect.get(getDb(), prop);
  },
});
