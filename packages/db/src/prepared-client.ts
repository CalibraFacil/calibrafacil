type Callable = (...args: unknown[]) => unknown;

function isCallable(value: unknown): value is Callable {
  return typeof value === "function";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const TRANSACTION_OPENERS = new Set<PropertyKey>(["begin", "savepoint"]);

export function withPreparedStatements<Client extends object>(
  client: Client,
): Client {
  return new Proxy(client, {
    get(target, property) {
      const member: unknown = Reflect.get(target, property);
      if (!isCallable(member)) return member;

      if (property === "unsafe") {
        return (...args: unknown[]) => {
          const [query, parameters, options] = args;
          if (!Array.isArray(parameters) || parameters.length === 0) {
            return Reflect.apply(member, target, args);
          }
          return Reflect.apply(member, target, [
            query,
            parameters,
            { prepare: true, ...(isRecord(options) ? options : {}) },
          ]);
        };
      }

      if (TRANSACTION_OPENERS.has(property)) {
        return (...args: unknown[]) =>
          Reflect.apply(
            member,
            target,
            args.map((arg) =>
              isCallable(arg)
                ? (transactionClient: unknown, ...rest: unknown[]) =>
                    arg(
                      isCallable(transactionClient)
                        ? withPreparedStatements(transactionClient)
                        : transactionClient,
                      ...rest,
                    )
                : arg,
            ),
          );
      }

      return member;
    },
  });
}
