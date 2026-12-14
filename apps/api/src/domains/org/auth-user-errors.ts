import { toRecord } from "@calibra-facil/shared/record";
export function authErrorSignals(error: unknown) {
  const errorRecord = toRecord(error);
  const body = toRecord(errorRecord.body);
  const cause = toRecord(errorRecord.cause);
  const statusCandidates = [
    errorRecord.status,
    errorRecord.statusCode,
    body.status,
    body.statusCode,
    cause.status,
    cause.statusCode,
  ];
  const status = statusCandidates.find(
    (candidate): candidate is number => typeof candidate === "number",
  );
  const message = [
    error instanceof Error ? error.message : null,
    errorRecord.message,
    errorRecord.error,
    errorRecord.code,
    body.message,
    body.error,
    body.code,
    cause.message,
    cause.error,
    cause.code,
  ]
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();

  return { status, message };
}

export function userCreateErrorWasDuplicate(error: unknown) {
  const { status, message } = authErrorSignals(error);

  return (
    status === 409 ||
    message.includes("already exists") ||
    message.includes("duplicate") ||
    message.includes("unique")
  );
}
