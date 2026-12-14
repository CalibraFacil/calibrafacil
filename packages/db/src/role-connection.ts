import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";
import { APP_ROLE } from "./rls-sql";

export type RoleDatabase = {
  db: ReturnType<typeof drizzle<typeof schema>>;
  close: () => Promise<void>;
};

export function createRoleDatabase(
  connectionString: string,
  options: {
    role?: string | null;
    max?: number;
    onNotice?: (message: string) => void;
    onQuery?: (query: string, params: unknown[]) => void;
  } = {},
): RoleDatabase {
  const role = options.role === undefined ? APP_ROLE : options.role;
  const onNotice = options.onNotice;
  const onQuery = options.onQuery;
  const client = postgres(connectionString, {
    max: options.max ?? 1,
    fetch_types: false,
    onnotice: (notice) => {
      if (onNotice && typeof notice.message === "string") {
        onNotice(notice.message);
      }
    },
    connection: {
      TimeZone: "UTC",
      ...(role === null ? {} : { options: `-c role=${role}` }),
    },
  });
  return {
    db: drizzle(client, {
      schema,
      ...(onQuery
        ? {
            logger: {
              logQuery(query: string, params: unknown[]) {
                onQuery(query, params);
              },
            },
          }
        : {}),
    }),
    close: () => client.end({ timeout: 5 }),
  };
}
