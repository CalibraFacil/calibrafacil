import { describe, expect, it } from "vitest";
import { withPreparedStatements } from "./prepared-client";

type Call = { query: unknown; parameters: unknown; options: unknown };

interface FakeClient {
  (): string;
  options: { user: string };
  unsafe: (query: unknown, parameters?: unknown, options?: unknown) => string;
  begin: (run: (tx: FakeClient) => unknown) => unknown;
  savepoint: (run: (tx: FakeClient) => unknown) => unknown;
}

function fakeClient(calls: Call[]): FakeClient {
  return Object.assign(() => "tagged", {
    options: { user: "calibra_app" },
    unsafe: (query: unknown, parameters?: unknown, options?: unknown) => {
      calls.push({ query, parameters, options });
      return "rows";
    },
    begin: (run: (tx: FakeClient) => unknown) => run(fakeClient(calls)),
    savepoint: (run: (tx: FakeClient) => unknown) => run(fakeClient(calls)),
  });
}

describe("withPreparedStatements", () => {
  it("asks the driver to prepare a statement that carries parameters", () => {
    const calls: Call[] = [];
    const client = withPreparedStatements(fakeClient(calls));

    expect(client.unsafe("select $1::int", [1])).toBe("rows");
    expect(calls).toEqual([
      { query: "select $1::int", parameters: [1], options: { prepare: true } },
    ]);
  });

  it("leaves a statement without parameters on the simple protocol", () => {
    const calls: Call[] = [];
    const client = withPreparedStatements(fakeClient(calls));

    client.unsafe("select 1; select 2");
    client.unsafe("select 1", []);
    expect(calls).toEqual([
      {
        query: "select 1; select 2",
        parameters: undefined,
        options: undefined,
      },
      { query: "select 1", parameters: [], options: undefined },
    ]);
  });

  it("keeps an explicit prepare option of the caller", () => {
    const calls: Call[] = [];
    const client = withPreparedStatements(fakeClient(calls));

    client.unsafe("select $1::int", [1], { prepare: false });
    expect(calls[0]?.options).toEqual({ prepare: false });
  });

  it("prepares inside a transaction and inside its savepoints", () => {
    const calls: Call[] = [];
    const client = withPreparedStatements(fakeClient(calls));

    client.begin((tx) => {
      tx.unsafe("select $1::int", [1]);
      return tx.savepoint((nested) => nested.unsafe("select $1::int", [2]));
    });
    expect(calls.map((call) => call.options)).toEqual([
      { prepare: true },
      { prepare: true },
    ]);
  });

  it("passes everything else through to the client", () => {
    const client = withPreparedStatements(fakeClient([]));

    expect(client()).toBe("tagged");
    expect(client.options.user).toBe("calibra_app");
  });
});
