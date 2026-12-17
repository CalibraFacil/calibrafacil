import { choice, defineGroup, example, flag, integer, text } from "../define";
import { nodeEnvVar } from "./runtime";

const DEFAULT_POOL_MAX = 5;
const DEFAULT_STATEMENT_TIMEOUT_MS = 60_000;
const DEFAULT_IDLE_IN_TRANSACTION_TIMEOUT_MS = 60_000;

export const databaseGroup = defineGroup({
  name: "database",
  title: "Database",
  intro: ["PostgreSQL. Locally this is the container from docker-compose.yml."],
  vars: {
    url: text({
      env: "DATABASE_URL",
      description:
        "PostgreSQL connection string of the APPLICATION role, `calibra_app` (a login that row-level security binds, see DEPLOYMENT.md).",
      secret: true,
      requiredInProduction: ["api", "worker"],
      example: example.active(
        "postgres://calibra_app:calibra_app@localhost:5442/calibra",
      ),
    }),
    configuredPoolMax: integer({
      env: "DATABASE_POOL_MAX",
      description: `Connections per process (default ${DEFAULT_POOL_MAX}). An unusable value means the default.`,
      min: 1,
      tolerant: true,
      example: example.commented("5"),
    }),
    preparedStatements: flag({
      env: "DATABASE_PREPARED_STATEMENTS",
      description:
        "Statements with parameters are prepared once per connection and then sent in one round trip (default true). Only the parsed statement text is kept: the connection sets `plan_cache_mode=force_custom_plan`, so every execution is planned for its own parameters, as an unprepared statement is, and no result is ever kept. Set `false` only behind a transaction pooler that cannot keep prepared statements (PgBouncer before 1.21, or without `max_prepared_statements`): every statement then costs two round trips again.",
      default: true,
      example: example.commented("false"),
    }),
    statementTimeoutMs: integer({
      env: "DATABASE_STATEMENT_TIMEOUT_MS",
      description: `\`statement_timeout\` of the application connections (DATABASE_URL), in milliseconds (default ${DEFAULT_STATEMENT_TIMEOUT_MS}; 0 turns it off). A runaway query is cancelled instead of holding a connection of the pool. The owner connection (sweeps, migrations) has none. An unusable value means the default.`,
      min: 0,
      default: DEFAULT_STATEMENT_TIMEOUT_MS,
      tolerant: true,
      example: example.commented(String(DEFAULT_STATEMENT_TIMEOUT_MS)),
    }),
    idleInTransactionTimeoutMs: integer({
      env: "DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS",
      description: `\`idle_in_transaction_session_timeout\` of the application connections, in milliseconds (default ${DEFAULT_IDLE_IN_TRANSACTION_TIMEOUT_MS}; 0 turns it off). A transaction left open (a request that awaits something slow while holding row locks) is ended by the server. An unusable value means the default.`,
      min: 0,
      default: DEFAULT_IDLE_IN_TRANSACTION_TIMEOUT_MS,
      tolerant: true,
      example: example.commented(
        String(DEFAULT_IDLE_IN_TRANSACTION_TIMEOUT_MS),
      ),
    }),
    ownerUrl: text({
      env: "DATABASE_OWNER_URL",
      description:
        "Connection string of the table OWNER, for the system path (`systemDb`): the few statements that are cross-organization by design (the portal scope resolver, the lookups that learn which laboratory a request belongs to, Better Auth, asset_type writes). Required while DATABASE_RLS_MODE=enforced (the default): start-up refuses to run without it, because the application role would silently see nothing on those paths. Migrations (`db:migrate`, `db:bootstrap`) run as the owner too.",
      secret: true,
      example: example.active(
        "postgres://calibra:calibra@localhost:5442/calibra",
      ),
    }),
    rlsMode: choice({
      env: "DATABASE_RLS_MODE",
      description:
        "Row-level security (migration 0123). `enforced` (default): the application connects as `calibra_app`, which the tenant policies bind, and start-up refuses a DATABASE_URL that is the owner of the tables (a connection that RLS would not bind) or a missing DATABASE_OWNER_URL. `shadow`: for diagnosis, the application connects as the owner, which RLS does not bind, and start-up refuses a role that RLS would bind.",
      values: ["shadow", "enforced"],
      default: "enforced",
      example: example.commented("enforced"),
    }),
    nodeEnv: nodeEnvVar,
  },
  derive: (values) => ({
    poolMax: values.configuredPoolMax ?? DEFAULT_POOL_MAX,
  }),
});
