import { zValidator } from "@hono/zod-validator";
import type { Context, Env, Hono, MiddlewareHandler } from "hono";
import {
  endpointLabel,
  type EndpointDef,
  type EndpointHandlerInput,
  type EndpointResponse,
  type ServerShape,
} from "@calibra-facil/contracts";
import { withLabPermission } from "../middleware/permission";
import { isPermissionCheck } from "./permission-check";
import { shouldCheckResponses } from "./endpoint-response-check";

type EndpointResult<TDef extends EndpointDef> =
  | ServerShape<EndpointResponse<TDef>>
  | Response;

type EndpointHandler<TEnv extends Env, TDef extends EndpointDef> = (
  c: Context<TEnv>,
  input: EndpointHandlerInput<TDef>,
) => Promise<EndpointResult<TDef>>;

export function mount<TEnv extends Env, TDef extends EndpointDef>(
  router: Hono<TEnv>,
  prefix: string,
  def: TDef,
  handler: EndpointHandler<TEnv, TDef>,
): void;
export function mount<TEnv extends Env, TDef extends EndpointDef>(
  router: Hono<TEnv>,
  prefix: string,
  def: TDef,
  middleware: readonly MiddlewareHandler[],
  handler: EndpointHandler<TEnv, TDef>,
): void;
export function mount<TEnv extends Env, TDef extends EndpointDef>(
  router: Hono<TEnv>,
  prefix: string,
  def: TDef,
  ...rest:
    | [handler: EndpointHandler<TEnv, TDef>]
    | [
        middleware: readonly MiddlewareHandler[],
        handler: EndpointHandler<TEnv, TDef>,
      ]
): void {
  const [middleware, handler] =
    rest.length === 1 ? [[], rest[0]] : [rest[0], rest[1]];
  if (!def.path.startsWith(prefix)) {
    throw new Error(
      `${endpointLabel(def)} cannot be mounted under ${prefix}: its path does not start with it`,
    );
  }
  const path = def.path.slice(prefix.length) || "/";

  const guards = permissionGuards(def);

  const validators: MiddlewareHandler[] = [];
  if (def.params) validators.push(zValidator("param", def.params));
  if (def.query) validators.push(zValidator("query", def.query));
  if (def.body) validators.push(zValidator("json", def.body));

  const respond: MiddlewareHandler = async (c) => {
    const result = await handler(c, handlerInput<TDef>(c, def));
    if (result instanceof Response) return result;
    assertMatchesResponseSchema(c, def, result);
    if (def.status === 204) return c.body(null, 204);
    return c.json(result, def.status ?? 200);
  };

  router.on(
    def.method.toUpperCase(),
    [path],
    ...guards,
    ...middleware,
    ...validators,
    respond,
  );
}

function permissionGuards(def: EndpointDef): readonly MiddlewareHandler[] {
  if (def.permission === undefined) return [];
  if (!isPermissionCheck(def.permission)) {
    throw new Error(
      `${endpointLabel(def)} declares a permission that is not an access-control statement: ${JSON.stringify(def.permission)}`,
    );
  }
  return withLabPermission(def.permission);
}

function handlerInput<TDef extends EndpointDef>(
  c: Context,
  def: TDef,
): EndpointHandlerInput<TDef> {
  const input: Record<string, unknown> = { params: c.req.param() };
  const request: unknown = c.req;
  if (hasValidatedData(request)) {
    if (def.params) input.params = request.valid("param");
    if (def.query) input.query = request.valid("query");
    if (def.body) input.body = request.valid("json");
  }
  return typedInput<TDef>(input);
}

function hasValidatedData(
  request: unknown,
): request is { valid(target: string): unknown } {
  return (
    typeof request === "object" &&
    request !== null &&
    typeof Reflect.get(request, "valid") === "function"
  );
}

function typedInput<TDef extends EndpointDef>(
  input: Record<string, unknown>,
): EndpointHandlerInput<TDef> {
  // oxlint-disable-next-line typescript/consistent-type-assertions
  return input as EndpointHandlerInput<TDef>;
}

function assertMatchesResponseSchema(
  c: Context,
  def: EndpointDef,
  body: unknown,
) {
  if (!shouldCheckResponses(c)) return;
  const wire =
    body === undefined ? undefined : JSON.parse(JSON.stringify(body));
  const result = def.response.safeParse(wire);
  if (result.success) return;
  const issues = result.error.issues
    .slice(0, 10)
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
  throw new Error(
    `The response of ${endpointLabel(def)} does not match its contract: ${issues}`,
  );
}
