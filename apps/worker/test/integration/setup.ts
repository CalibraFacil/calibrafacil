import { inject } from "vitest";
import { assertEphemeralTestDb } from "./guard";

process.env.DATABASE_URL = assertEphemeralTestDb(inject("testDatabaseUrl"));
