import assert from "node:assert/strict";
import test from "node:test";
import { composePorts } from "./compose-ports.mjs";

test("a new setup gets the default ports", () => {
  assert.deepEqual(composePorts({}), {
    CALIBRA_POSTGRES_PORT: "5442",
    CALIBRA_S3_PORT: "7070",
  });
});

test("an existing .env keeps the ports its URLs name", () => {
  assert.deepEqual(
    composePorts({
      ownerUrl: "postgres://calibra:calibra@localhost:55432/calibra",
      r2Endpoint: "http://localhost:59000",
    }),
    { CALIBRA_POSTGRES_PORT: "55432", CALIBRA_S3_PORT: "59000" },
  );
});

test("a variable in the environment wins over the URLs", () => {
  assert.deepEqual(
    composePorts({
      ownerUrl: "postgres://calibra:calibra@localhost:55432/calibra",
      r2Endpoint: "http://localhost:59000",
      environment: { CALIBRA_POSTGRES_PORT: "6000", CALIBRA_S3_PORT: "6001" },
    }),
    { CALIBRA_POSTGRES_PORT: "6000", CALIBRA_S3_PORT: "6001" },
  );
});

test("a URL without a port or an unparseable one falls back to the defaults", () => {
  assert.deepEqual(
    composePorts({
      ownerUrl: "postgres://calibra:calibra@db.internal/calibra",
      r2Endpoint: "not a url",
    }),
    { CALIBRA_POSTGRES_PORT: "5442", CALIBRA_S3_PORT: "7070" },
  );
});
