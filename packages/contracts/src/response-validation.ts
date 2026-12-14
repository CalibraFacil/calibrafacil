import type { z } from "zod";

export type ResponseValidationMode = "strict" | "warn";

type ResponseContractIssue = {
  path: string;
  code: string;
  message: string;
};

export type ResponseContractViolation = {
  endpoint: string;
  issues: ResponseContractIssue[];
};

export type ResponseValidationOptions = {
  responseValidation?: ResponseValidationMode;
  onResponseContractViolation?: (violation: ResponseContractViolation) => void;
};

const MAX_REPORTED_ISSUES = 10;

export class ResponseContractError extends Error {
  constructor(public readonly violation: ResponseContractViolation) {
    super(
      `A resposta de ${violation.endpoint} não cumpre o contrato: ${formatIssues(violation.issues)}`,
    );
    this.name = "ResponseContractError";
  }
}

export function validateResponsePayload<TSchema extends z.ZodType>(
  schema: TSchema,
  payload: unknown,
  endpoint: string,
  options: ResponseValidationOptions = {},
): z.output<TSchema> {
  if (matchesSchema<z.output<TSchema>>(schema, payload)) {
    return payload;
  }

  const violation: ResponseContractViolation = {
    endpoint,
    issues: describeIssues(schema, payload),
  };

  if ((options.responseValidation ?? "strict") === "strict") {
    throw new ResponseContractError(violation);
  }

  (options.onResponseContractViolation ?? logResponseContractViolation)(
    violation,
  );
  return passThroughUnvalidated<z.output<TSchema>>(payload);
}

function matchesSchema<TOutput>(
  schema: z.ZodType,
  payload: unknown,
): payload is TOutput {
  return schema.safeParse(payload).success;
}

function describeIssues(
  schema: z.ZodType,
  payload: unknown,
): ResponseContractIssue[] {
  const result = schema.safeParse(payload);
  if (result.success) return [];
  return result.error.issues.slice(0, MAX_REPORTED_ISSUES).map((issue) => ({
    path: issue.path.map(String).join("."),
    code: issue.code,
    message: issue.message,
  }));
}

function passThroughUnvalidated<TOutput>(payload: unknown): TOutput {
  // oxlint-disable-next-line typescript/consistent-type-assertions
  return payload as TOutput;
}

function logResponseContractViolation(violation: ResponseContractViolation) {
  console.warn(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "warn",
      tag: "response-contract",
      msg: "API response does not match its contract schema",
      endpoint: violation.endpoint,
      issues: violation.issues,
    }),
  );
}

function formatIssues(issues: ResponseContractIssue[]) {
  return issues
    .map((issue) => `${issue.path || "(raiz)"}: ${issue.message}`)
    .join("; ");
}
