import type { NfseEnvironment } from "@calibra-facil/schemas";

export type NfseProviderMessage = { code: string; message: string };

export type NfseFetchOutcome =
  | { kind: "found"; nfseXml: string }
  | { kind: "not_found" };

export type NfseRemoteState = "authorized" | "canceled" | "substituted";

export type NfseEventsOutcome =
  | { kind: "known"; state: NfseRemoteState }
  | { kind: "unknown"; reason: string };

export type NfseIssueOutcome =
  | { kind: "authorized"; nfseXml: string }
  | { kind: "duplicate"; messages: NfseProviderMessage[] }
  | { kind: "rejected"; messages: NfseProviderMessage[] };

export type NfseDpsLookupOutcome =
  | { kind: "found"; accessKey: string }
  | { kind: "not_found" };

export type NfseEventOutcome =
  | { kind: "registered"; eventXml: string | null }
  | { kind: "rejected"; messages: NfseProviderMessage[] };

export interface NfseProvider {
  readonly id: string;
  issue(request: {
    environment: NfseEnvironment;
    dpsXml: string;
  }): Promise<NfseIssueOutcome>;
  findByDpsId(request: {
    environment: NfseEnvironment;
    dpsId: string;
  }): Promise<NfseDpsLookupOutcome>;
  registerEvent(request: {
    environment: NfseEnvironment;
    accessKey: string;
    eventXml: string;
  }): Promise<NfseEventOutcome>;
  fetchByAccessKey(request: {
    environment: NfseEnvironment;
    accessKey: string;
  }): Promise<NfseFetchOutcome>;
  fetchRemoteState(request: {
    environment: NfseEnvironment;
    accessKey: string;
  }): Promise<NfseEventsOutcome>;
}

export type NfseProviderFailure =
  | "transport"
  | "server_trust"
  | "credential"
  | "unavailable"
  | "unexpected_response";

export class NfseProviderError extends Error {
  readonly failure: NfseProviderFailure;
  readonly retryable: boolean;
  readonly status: number | null;
  readonly messages: NfseProviderMessage[];

  constructor(init: {
    failure: NfseProviderFailure;
    message: string;
    retryable: boolean;
    status?: number | null;
    messages?: NfseProviderMessage[];
    cause?: unknown;
  }) {
    super(
      init.message,
      init.cause === undefined ? undefined : { cause: init.cause },
    );
    this.name = "NfseProviderError";
    this.failure = init.failure;
    this.retryable = init.retryable;
    this.status = init.status ?? null;
    this.messages = init.messages ?? [];
  }
}
