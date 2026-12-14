import {
  SERVICE_ORDER_EMAIL_STATUSES,
  type ServiceOrderEmailStatus,
} from "@calibra-facil/email";

export type StatusEmailDescriptor = {
  readonly eventKey: string;
  readonly status: ServiceOrderEmailStatus;
};

const STATUS_EMAIL_MAP: ReadonlyMap<string, StatusEmailDescriptor> = new Map(
  SERVICE_ORDER_EMAIL_STATUSES.map((status) => [
    status,
    { eventKey: `status_email:${status}`, status },
  ]),
);

export function getStatusEmailDescriptor(
  status: string,
): StatusEmailDescriptor | undefined {
  return STATUS_EMAIL_MAP.get(status);
}
