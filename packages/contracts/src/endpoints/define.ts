import { z } from "zod";

export type DataPolicy =
  | "cloud-only"
  | "local-first-read-through-sync"
  | "local-command-sync"
  | "local-only";

export type EndpointMethod = "get" | "post" | "put" | "patch" | "delete";

export type DesktopUnsupportedFlavor = "web-api" | "cloud-sync";

export type EndpointPermission = {
  readonly [resource: string]: readonly string[];
};

type EndpointBase = {
  method: EndpointMethod;
  path: string;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  response: z.ZodType;
  status?: 200 | 201 | 204;
  failure: string;
  permission?: EndpointPermission;
};

type EndpointPolicy =
  | {
      policy: "cloud-only";
      desktopLabel: string;
      desktopFlavor?: DesktopUnsupportedFlavor;
    }
  | {
      policy: Exclude<DataPolicy, "cloud-only">;
      desktopLabel?: never;
      desktopFlavor?: never;
    };

export type EndpointDef = EndpointBase & EndpointPolicy;

export const routeId = z.coerce.number().int().positive();

export const noContent = z.undefined();

export type EndpointGroup = Record<string, EndpointDef>;

export function endpoint<const TDef extends EndpointDef>(def: TDef): TDef {
  return def;
}

export type PathParams<
  TPath extends string,
  TValue = string,
> = TPath extends `${string}:${infer Param}/${infer Rest}`
  ? { [Key in Param | keyof PathParams<Rest, TValue>]: TValue }
  : TPath extends `${string}:${infer Param}`
    ? { [Key in Param]: TValue }
    : Record<never, never>;

type HasParams<TPath extends string> = keyof PathParams<TPath> extends never
  ? false
  : true;

type Optional<TObject> = { [Key in keyof TObject]?: TObject[Key] };

type QueryInput<TSchema extends z.ZodType> = {
  [Key in keyof z.input<TSchema> as undefined extends z.input<TSchema>[Key]
    ? never
    : Key]: Key extends keyof z.output<TSchema>
    ? z.output<TSchema>[Key]
    : never;
} & Optional<{
  [Key in keyof z.input<TSchema> as undefined extends z.input<TSchema>[Key]
    ? Key
    : never]: Key extends keyof z.output<TSchema>
    ? z.output<TSchema>[Key]
    : never;
}>;

export type EndpointClientInput<TDef extends EndpointDef> = (HasParams<
  TDef["path"]
> extends true
  ? { params: PathParams<TDef["path"], string | number> }
  : unknown) &
  (TDef extends { query: infer TQuery extends z.ZodType }
    ? Record<never, never> extends QueryInput<TQuery>
      ? { query?: QueryInput<TQuery> }
      : { query: QueryInput<TQuery> }
    : unknown) &
  (TDef extends { body: infer TBody extends z.ZodType }
    ? { body: z.input<TBody> }
    : unknown);

export type EndpointHandlerInput<TDef extends EndpointDef> = (TDef extends {
  params: infer TParams extends z.ZodType;
}
  ? { params: z.output<TParams> }
  : HasParams<TDef["path"]> extends true
    ? { params: PathParams<TDef["path"]> }
    : unknown) &
  (TDef extends { query: infer TQuery extends z.ZodType }
    ? { query: z.output<TQuery> }
    : unknown) &
  (TDef extends { body: infer TBody extends z.ZodType }
    ? { body: z.output<TBody> }
    : unknown);

export type EndpointResponse<TDef extends EndpointDef> = z.output<
  TDef["response"]
>;

export function endpointLabel(def: Pick<EndpointDef, "method" | "path">) {
  return `${def.method.toUpperCase()} ${def.path}`;
}

export type EndpointPolicies<TGroup extends EndpointGroup> = {
  [Method in keyof TGroup]: TGroup[Method]["policy"];
};

export function endpointPolicies<const TGroup extends EndpointGroup>(
  group: TGroup,
): EndpointPolicies<TGroup> {
  const policies: Record<string, DataPolicy> = {};
  for (const [name, def] of Object.entries(group)) {
    policies[name] = def.policy;
  }
  return fromEntriesTyped<EndpointPolicies<TGroup>>(policies);
}

export type EndpointGroupPolicies<
  TGroups extends Record<string, EndpointGroup>,
> = {
  [Namespace in keyof TGroups]: EndpointPolicies<TGroups[Namespace]>;
};

export function endpointGroupPolicies<
  const TGroups extends Record<string, EndpointGroup>,
>(groups: TGroups): EndpointGroupPolicies<TGroups> {
  const policies: Record<string, Record<string, DataPolicy>> = {};
  for (const [namespace, group] of Object.entries(groups)) {
    policies[namespace] = endpointPolicies(group);
  }
  return groupPoliciesTyped<EndpointGroupPolicies<TGroups>>(policies);
}

function groupPoliciesTyped<TOut>(
  value: Record<string, Record<string, DataPolicy>>,
): TOut {
  // oxlint-disable-next-line typescript/consistent-type-assertions
  return value as TOut;
}

function fromEntriesTyped<TOut>(value: Record<string, DataPolicy>): TOut {
  // oxlint-disable-next-line typescript/consistent-type-assertions
  return value as TOut;
}
