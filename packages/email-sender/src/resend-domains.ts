import { Resend, type DomainStatus } from "resend";

export type ResendFailureClass =
  | "invalid_key"
  | "quota_exhausted"
  | "rate_limited"
  | "sender_config"
  | "transient";

export function classifyResendErrorName(name: string): ResendFailureClass {
  switch (name) {
    case "invalid_api_key":
    case "missing_api_key":
    case "restricted_api_key":
    case "invalid_access":
      return "invalid_key";
    case "daily_quota_exceeded":
    case "monthly_quota_exceeded":
      return "quota_exhausted";
    case "rate_limit_exceeded":
      return "rate_limited";
    case "invalid_from_address":
    case "validation_error":
    case "not_found":
      return "sender_config";
    default:
      return "transient";
  }
}

interface ResendDomainSummary {
  id: string;
  name: string;
  status: DomainStatus;
}

export interface ResendDomainDetails extends ResendDomainSummary {
  records: Record<string, unknown>[];
}

export type ResendDomainsResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      errorName: string;
      message: string;
      failureClass: ResendFailureClass;
    };

function failure<T>(error: {
  name: string;
  message: string;
}): ResendDomainsResult<T> {
  return {
    ok: false,
    errorName: error.name,
    message: error.message,
    failureClass: classifyResendErrorName(error.name),
  };
}

function thrownFailure<T>(error: unknown): ResendDomainsResult<T> {
  const message =
    error instanceof Error ? error.message : "Unknown Resend transport error";
  return {
    ok: false,
    errorName: "transport_error",
    message,
    failureClass: "transient",
  };
}

function toRecordArray(records: object[]): Record<string, unknown>[] {
  return records.map((record) => Object.fromEntries(Object.entries(record)));
}

export async function createResendDomain(
  apiKey: string,
  hostname: string,
): Promise<ResendDomainsResult<ResendDomainDetails>> {
  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.domains.create({
      name: hostname,
      region: "sa-east-1",
    });
    if (error) return failure(error);
    if (!data) {
      return {
        ok: false,
        errorName: "not_created",
        message: "Resend did not return the created domain",
        failureClass: "sender_config",
      };
    }
    return {
      ok: true,
      data: {
        id: data.id,
        name: data.name,
        status: data.status,
        records: toRecordArray(data.records ?? []),
      },
    };
  } catch (error) {
    return thrownFailure(error);
  }
}

export async function getResendDomain(
  apiKey: string,
  domainId: string,
): Promise<ResendDomainsResult<ResendDomainDetails>> {
  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.domains.get(domainId);
    if (error) return failure(error);
    if (!data) {
      return {
        ok: false,
        errorName: "not_found",
        message: "Domain not found",
        failureClass: "sender_config",
      };
    }
    return {
      ok: true,
      data: {
        id: data.id,
        name: data.name,
        status: data.status,
        records: toRecordArray(data.records ?? []),
      },
    };
  } catch (error) {
    return thrownFailure(error);
  }
}

export async function verifyResendDomain(
  apiKey: string,
  domainId: string,
): Promise<ResendDomainsResult<{ id: string }>> {
  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.domains.verify(domainId);
    if (error) return failure(error);
    if (!data) {
      return {
        ok: false,
        errorName: "not_found",
        message: "Domain not found",
        failureClass: "sender_config",
      };
    }
    return { ok: true, data: { id: data.id } };
  } catch (error) {
    return thrownFailure(error);
  }
}

export async function deleteResendDomain(
  apiKey: string,
  domainId: string,
): Promise<ResendDomainsResult<{ id: string }>> {
  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.domains.remove(domainId);
    if (error?.name === "not_found")
      return { ok: true, data: { id: domainId } };
    if (error) return failure(error);
    if (!data?.deleted) {
      return {
        ok: false,
        errorName: "not_deleted",
        message: "Resend did not confirm domain deletion",
        failureClass: "transient",
      };
    }
    return { ok: true, data: { id: domainId } };
  } catch (error) {
    return thrownFailure(error);
  }
}
