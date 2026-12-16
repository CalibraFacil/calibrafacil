import { and, eq, getTableColumns, inArray, is, SQL, sql } from "drizzle-orm";
import {
  PgTable,
  type PgColumn,
  type PgDatabase,
  type PgQueryResultHKT,
} from "drizzle-orm/pg-core";
import type * as schema from "./schema";
import { TENANT_COLUMNS } from "./tenancy";

export type OrgExecutor = Pick<
  PgDatabase<PgQueryResultHKT, typeof schema>,
  | "select"
  | "selectDistinct"
  | "selectDistinctOn"
  | "insert"
  | "update"
  | "delete"
  | "execute"
  | "transaction"
>;

type TransactionConfig = Parameters<OrgExecutor["transaction"]>[1];

type ScopedSurface = Pick<
  OrgExecutor,
  "select" | "selectDistinct" | "selectDistinctOn" | "update" | "delete"
>;

export type OrgDb = ScopedSurface &
  Pick<OrgExecutor, "insert"> & {
    readonly organizationId: string;
    advisoryXactLock(key1: number, key2: number): Promise<void>;
    searchCandidates(
      entity: SearchEntity,
      query: string,
      limit: number,
    ): Promise<number[] | null>;
    transaction<R>(
      run: (tx: OrgDb) => Promise<R>,
      config?: TransactionConfig,
    ): Promise<R>;
  };

export type OrgSetDb = Pick<
  OrgExecutor,
  "select" | "selectDistinct" | "selectDistinctOn"
> & {
  readonly organizationIds: readonly string[];
  transaction<R>(
    run: (tx: OrgSetDb) => Promise<R>,
    config?: TransactionConfig,
  ): Promise<R>;
};

type Scope = { readonly ids: readonly string[] };

export const SEARCH_ENTITIES = [
  "calibration_job",
  "asset",
  "asset_code",
  "asset_intake",
  "customer",
  "service_order",
] as const;

export type SearchEntity = (typeof SEARCH_ENTITIES)[number];

const MESSAGE_PREFIX = "forOrg:";

function refuse(what: string): never {
  throw new Error(`${MESSAGE_PREFIX} ${what}`);
}

const tenantColumnCache = new WeakMap<object, PgColumn | null>();

function tenantColumnOf(table: PgTable): PgColumn | null {
  const cached = tenantColumnCache.get(table);
  if (cached !== undefined) return cached;
  const column =
    Object.values(getTableColumns(table)).find((candidate) =>
      TENANT_COLUMNS.includes(candidate.name),
    ) ?? null;
  tenantColumnCache.set(table, column);
  return column;
}

function tenantKeyOf(table: PgTable): string | null {
  for (const [key, column] of Object.entries(getTableColumns(table))) {
    if (TENANT_COLUMNS.includes(column.name)) return key;
  }
  return null;
}

function predicateFor(table: PgTable, scope: Scope): SQL | undefined {
  const column = tenantColumnOf(table);
  if (!column) return undefined;
  const [only] = scope.ids;
  return scope.ids.length === 1 && only !== undefined
    ? eq(column, only)
    : inArray(column, [...scope.ids]);
}

function requireTable(source: unknown, where: string): PgTable {
  if (is(source, PgTable)) return source;
  return refuse(
    `${where} takes a table only (a subquery or raw sql could not be scoped to the organization)`,
  );
}

type Hook<T extends object> = (proxy: T, target: T) => unknown;

function invoke(target: object, method: string, args: unknown[]): unknown {
  const fn: unknown = Reflect.get(target, method, target);
  if (typeof fn !== "function") {
    return refuse(`${method}() is not available on this builder`);
  }
  return Reflect.apply(fn, target, args);
}

function intercept<T extends object>(
  target: T,
  hooks: ReadonlyMap<string, Hook<T>>,
): T {
  const proxy: T = new Proxy(target, {
    get(_, property) {
      const hook = typeof property === "string" ? hooks.get(property) : null;
      if (hook) return hook(proxy, target);
      const value: unknown = Reflect.get(target, property, target);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const result: unknown = Reflect.apply(value, target, args);
        return result === target ? proxy : result;
      };
    },
  });
  return proxy;
}

function asCondition(value: unknown): SQL | undefined {
  if (value === undefined) return undefined;
  if (is(value, SQL)) return value;
  return refuse("a where/on condition must be a drizzle SQL expression");
}

function requireBuilder(value: unknown, what: string): object {
  if (typeof value === "object" && value !== null) return value;
  return refuse(`${what} did not return a query builder`);
}

function blocked(what: string): Hook<object> {
  return () => () => refuse(`${what} is not supported (it cannot be scoped)`);
}

function scopedWhere(base: SQL | undefined): Hook<object> {
  return (proxy, target) => (condition: unknown) => {
    let result: unknown;
    if (typeof condition === "function") {
      result = invoke(target, "where", [
        (aliases: unknown) =>
          and(
            base,
            asCondition(Reflect.apply(condition, undefined, [aliases])),
          ),
      ]);
    } else {
      result = invoke(target, "where", [and(base, asCondition(condition))]);
    }
    return result === target ? proxy : result;
  };
}

function scopedJoin(name: string, scope: Scope): Hook<object> {
  return (proxy, target) => (table: unknown, on: unknown) => {
    const joined = requireTable(table, `${name}()`);
    const predicate = predicateFor(joined, scope);
    const scopedOn =
      predicate === undefined
        ? on
        : typeof on === "function"
          ? (aliases: unknown) =>
              and(
                asCondition(Reflect.apply(on, undefined, [aliases])),
                predicate,
              )
          : and(asCondition(on), predicate);
    const result = invoke(target, name, [table, scopedOn]);
    return result === target ? proxy : result;
  };
}

const SET_OPERATORS = [
  "union",
  "unionAll",
  "intersect",
  "intersectAll",
  "except",
  "exceptAll",
] as const;

const UNSCOPABLE_JOINS = [
  "rightJoin",
  "fullJoin",
  "crossJoin",
  "innerJoinLateral",
  "leftJoinLateral",
  "crossJoinLateral",
] as const;

function selectQueryHooks(
  base: SQL | undefined,
  scope: Scope,
): ReadonlyMap<string, Hook<object>> {
  const hooks = new Map<string, Hook<object>>([
    ["where", scopedWhere(base)],
    ["innerJoin", scopedJoin("innerJoin", scope)],
    ["leftJoin", scopedJoin("leftJoin", scope)],
  ]);
  for (const name of UNSCOPABLE_JOINS) {
    hooks.set(name, blocked(`${name}()`));
  }
  for (const name of SET_OPERATORS) {
    hooks.set(name, blocked(`${name}()`));
  }
  return hooks;
}

function scopeSelectBuilder(builder: object, scope: Scope): object {
  return intercept(
    builder,
    new Map<string, Hook<object>>([
      [
        "from",
        () => (source: unknown) => {
          const table = requireTable(source, "from()");
          const base = predicateFor(table, scope);
          const query = requireBuilder(
            invoke(builder, "from", [source]),
            "from()",
          );
          if (base) invoke(query, "where", [base]);
          return intercept(query, selectQueryHooks(base, scope));
        },
      ],
    ]),
  );
}

function scopeUpdateBuilder(
  builder: object,
  table: PgTable,
  scope: Scope,
): object {
  const base = predicateFor(table, scope);
  const key = tenantKeyOf(table);
  return intercept(
    builder,
    new Map<string, Hook<object>>([
      [
        "set",
        () => (values: unknown) => {
          if (
            key !== null &&
            typeof values === "object" &&
            values !== null &&
            key in values
          ) {
            refuse(
              `update cannot set ${key}: a row cannot be moved to another organization`,
            );
          }
          const query = requireBuilder(
            invoke(builder, "set", [values]),
            "set()",
          );
          if (base) invoke(query, "where", [base]);
          return intercept(
            query,
            new Map<string, Hook<object>>([
              ["where", scopedWhere(base)],
              ["from", blocked("update ... from")],
            ]),
          );
        },
      ],
    ]),
  );
}

function scopeDeleteQuery(query: object, table: PgTable, scope: Scope): object {
  const base = predicateFor(table, scope);
  if (base) invoke(query, "where", [base]);
  return intercept(
    query,
    new Map<string, Hook<object>>([["where", scopedWhere(base)]]),
  );
}

function withOrganization(
  row: unknown,
  key: string,
  organizationId: string,
): unknown {
  if (typeof row !== "object" || row === null) {
    return refuse("insert values must be objects");
  }
  const given: unknown = Reflect.get(row, key);
  if (given !== undefined && given !== organizationId) {
    return refuse(
      `insert addressed to another organization (${key} is not the bound organization)`,
    );
  }
  return { ...row, [key]: organizationId };
}

function recordOf(value: unknown, what: string): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value));
  }
  return refuse(`${what} must be an object`);
}

function scopeUpsertBuilder(
  inserted: object,
  base: SQL | undefined,
  key: string | null,
): object {
  return intercept(
    inserted,
    new Map<string, Hook<object>>([
      [
        "onConflictDoUpdate",
        (proxy, target) => (config: unknown) => {
          const given = recordOf(config, "onConflictDoUpdate config");
          const set: unknown = given.set;
          if (key !== null && typeof set === "object" && set !== null) {
            if (key in set) {
              refuse(
                `onConflictDoUpdate cannot set ${key}: a row cannot be moved to another organization`,
              );
            }
          }
          if (base === undefined) {
            const result = invoke(target, "onConflictDoUpdate", [config]);
            return result === target ? proxy : result;
          }
          const { where: legacyWhere, setWhere, ...rest } = given;
          const scoped = {
            ...rest,
            setWhere: and(base, asCondition(setWhere ?? legacyWhere)),
          };
          const result = invoke(target, "onConflictDoUpdate", [scoped]);
          return result === target ? proxy : result;
        },
      ],
    ]),
  );
}

function scopeInsertBuilder(
  builder: object,
  table: PgTable,
  organizationId: string,
): object {
  const key = tenantKeyOf(table);
  const base = predicateFor(table, { ids: [organizationId] });
  return intercept(
    builder,
    new Map<string, Hook<object>>([
      ["select", blocked("insert ... select")],
      [
        "values",
        () => (values: unknown) => {
          const scoped =
            key === null
              ? values
              : Array.isArray(values)
                ? values.map((row) =>
                    withOrganization(row, key, organizationId),
                  )
                : withOrganization(values, key, organizationId);
          const inserted: unknown = invoke(builder, "values", [scoped]);
          return typeof inserted === "object" && inserted !== null
            ? scopeUpsertBuilder(inserted, base, key)
            : inserted;
        },
      ],
    ]),
  );
}

function scopedSelect(
  executor: OrgExecutor,
  scope: Scope,
): OrgExecutor["select"] {
  return new Proxy(executor.select, {
    apply: (target, _self, args) =>
      scopeSelectBuilder(
        requireBuilder(Reflect.apply(target, executor, args), "select()"),
        scope,
      ),
  });
}

function scopedSelectDistinct(
  executor: OrgExecutor,
  scope: Scope,
): OrgExecutor["selectDistinct"] {
  return new Proxy(executor.selectDistinct, {
    apply: (target, _self, args) =>
      scopeSelectBuilder(
        requireBuilder(
          Reflect.apply(target, executor, args),
          "selectDistinct()",
        ),
        scope,
      ),
  });
}

function scopedSelectDistinctOn(
  executor: OrgExecutor,
  scope: Scope,
): OrgExecutor["selectDistinctOn"] {
  return new Proxy(executor.selectDistinctOn, {
    apply: (target, _self, args) =>
      scopeSelectBuilder(
        requireBuilder(
          Reflect.apply(target, executor, args),
          "selectDistinctOn()",
        ),
        scope,
      ),
  });
}

function scopedUpdate(
  executor: OrgExecutor,
  scope: Scope,
): OrgExecutor["update"] {
  return new Proxy(executor.update, {
    apply: (target, _self, args) =>
      scopeUpdateBuilder(
        requireBuilder(Reflect.apply(target, executor, args), "update()"),
        requireTable(args[0], "update()"),
        scope,
      ),
  });
}

function scopedDelete(
  executor: OrgExecutor,
  scope: Scope,
): OrgExecutor["delete"] {
  return new Proxy(executor.delete, {
    apply: (target, _self, args) =>
      scopeDeleteQuery(
        requireBuilder(Reflect.apply(target, executor, args), "delete()"),
        requireTable(args[0], "delete()"),
        scope,
      ),
  });
}

function scopedInsert(
  executor: OrgExecutor,
  organizationId: string,
): OrgExecutor["insert"] {
  return new Proxy(executor.insert, {
    apply: (target, _self, args) =>
      scopeInsertBuilder(
        requireBuilder(Reflect.apply(target, executor, args), "insert()"),
        requireTable(args[0], "insert()"),
        organizationId,
      ),
  });
}

async function advisoryXactLock(
  executor: OrgExecutor,
  key1: number,
  key2: number,
): Promise<void> {
  await executor.execute(sql`select pg_advisory_xact_lock(${key1}, ${key2})`);
}

function rowsOf(result: unknown): unknown[] {
  const rows: unknown = Array.isArray(result)
    ? result
    : typeof result === "object" && result !== null
      ? Reflect.get(result, "rows")
      : undefined;
  return Array.isArray(rows) ? rows : [];
}

async function searchCandidates(
  executor: OrgExecutor,
  organizationId: string,
  entity: SearchEntity,
  query: string,
  limit: number,
): Promise<number[] | null> {
  const result: unknown = await executor.execute(
    sql`select array_to_string(calibra_search_candidates(${entity}, ${organizationId}, ${query}, ${limit}), ',') as ids`,
  );
  const first: unknown = rowsOf(result)[0];
  const ids: unknown =
    typeof first === "object" && first !== null
      ? Reflect.get(first, "ids")
      : undefined;
  if (ids === null) return null;
  if (typeof ids !== "string") {
    return refuse("calibra_search_candidates did not return an id list");
  }
  return ids === ""
    ? []
    : ids.split(",").map((id) => {
        const value = Number(id);
        return Number.isInteger(value)
          ? value
          : refuse("calibra_search_candidates returned a non-integer id");
      });
}

export async function setTransactionOrganization(
  executor: Pick<OrgExecutor, "execute">,
  organizationId: string,
): Promise<string> {
  const result: unknown = await executor.execute(
    sql`with prior as materialized (select current_setting('calibra.organization_id', true) as previous) select prior.previous, set_config('calibra.organization_id', ${organizationId}, true) as applied from prior`,
  );
  const rows: unknown = Array.isArray(result)
    ? result
    : typeof result === "object" && result !== null
      ? Reflect.get(result, "rows")
      : undefined;
  const first: unknown = Array.isArray(rows) ? rows[0] : undefined;
  const previous: unknown =
    typeof first === "object" && first !== null
      ? Reflect.get(first, "previous")
      : undefined;
  return typeof previous === "string" ? previous : "";
}

type TransactionCallback = Parameters<OrgExecutor["transaction"]>[0];

function bindOne(executor: OrgExecutor, organizationId: string): OrgDb {
  const scope: Scope = { ids: [organizationId] };
  return {
    organizationId,
    get select() {
      return scopedSelect(executor, scope);
    },
    get selectDistinct() {
      return scopedSelectDistinct(executor, scope);
    },
    get selectDistinctOn() {
      return scopedSelectDistinctOn(executor, scope);
    },
    get update() {
      return scopedUpdate(executor, scope);
    },
    get delete() {
      return scopedDelete(executor, scope);
    },
    get insert() {
      return scopedInsert(executor, organizationId);
    },
    advisoryXactLock: (key1, key2) => advisoryXactLock(executor, key1, key2),
    searchCandidates: (entity, query, limit) =>
      searchCandidates(executor, organizationId, entity, query, limit),
    transaction: (run, config) => {
      const orgBound = async (tx: Parameters<TransactionCallback>[0]) => {
        const previous = await setTransactionOrganization(tx, organizationId);
        const result = await run(bindOne(tx, organizationId));
        if (previous !== "" && previous !== organizationId) {
          await setTransactionOrganization(tx, previous);
        }
        return result;
      };
      return executor.transaction(orgBound, config);
    },
  };
}

function bindSet(
  executor: OrgExecutor,
  organizationIds: readonly string[],
): OrgSetDb {
  const scope: Scope = { ids: organizationIds };
  return {
    organizationIds,
    get select() {
      return scopedSelect(executor, scope);
    },
    get selectDistinct() {
      return scopedSelectDistinct(executor, scope);
    },
    get selectDistinctOn() {
      return scopedSelectDistinctOn(executor, scope);
    },
    transaction: (run, config) =>
      executor.transaction((tx) => run(bindSet(tx, organizationIds)), config),
  };
}

export function forOrg(executor: OrgExecutor, organizationId: string): OrgDb {
  if (organizationId.length === 0) {
    return refuse("organizationId must not be empty");
  }
  return bindOne(executor, organizationId);
}

export function forOrgs(
  executor: OrgExecutor,
  organizationIds: readonly string[],
): OrgSetDb {
  return bindSet(executor, [...new Set(organizationIds)]);
}
