/**
 * The one interface the product talks to an NFS-e issuing service through.
 *
 * Today there is one implementation, the national system (Sefin Nacional,
 * `national/client.ts`). An aggregator would be a second one: the records,
 * the state machine, the settings and the screens do not know which is
 * behind it. A provider is created for one laboratory's credential and holds
 * nothing else.
 */
import type { NfseEnvironment } from "@calibra-facil/schemas";

/** One message of the issuing service: its code and its text, as they came. */
export type NfseProviderMessage = { code: string; message: string };

export type NfseFetchOutcome =
  | { kind: "found"; nfseXml: string }
  /** The service has no such note, or it is not visible to this credential. */
  | { kind: "not_found" };

/** What happened to a note after it was authorised, as far as the service tells. */
export type NfseRemoteState = "authorized" | "canceled" | "substituted";

export type NfseEventsOutcome =
  | { kind: "known"; state: NfseRemoteState }
  /** The answer could not be read: the state is left as it is. */
  | { kind: "unknown"; reason: string };

/**
 * The answer to a DPS. `authorized` and `rejected` are business answers the
 * service gave; `duplicate` says the service already holds a DPS of this
 * identity (the national rule E0014): the note of an earlier transmission
 * exists and is found by the DPS identity.
 */
export type NfseIssueOutcome =
  | { kind: "authorized"; nfseXml: string }
  | { kind: "duplicate"; messages: NfseProviderMessage[] }
  | { kind: "rejected"; messages: NfseProviderMessage[] };

export type NfseDpsLookupOutcome =
  | { kind: "found"; accessKey: string }
  | { kind: "not_found" };

export type NfseEventOutcome =
  /** The event was registered; `eventXml` is the service's record of it, when sent. */
  | { kind: "registered"; eventXml: string | null }
  | { kind: "rejected"; messages: NfseProviderMessage[] };

export interface NfseProvider {
  /** A stable name of the implementation (`national`). */
  readonly id: string;
  /**
   * Transmits a signed DPS. Transmitting the same DPS again never creates a
   * second note: the service answers `duplicate`.
   */
  issue(request: {
    environment: NfseEnvironment;
    dpsXml: string;
  }): Promise<NfseIssueOutcome>;
  /** The access key of the note a DPS produced, by the DPS identity. */
  findByDpsId(request: {
    environment: NfseEnvironment;
    dpsId: string;
  }): Promise<NfseDpsLookupOutcome>;
  /** Registers a signed event request (a cancellation) on a note. */
  registerEvent(request: {
    environment: NfseEnvironment;
    accessKey: string;
    eventXml: string;
  }): Promise<NfseEventOutcome>;
  /** The authorised note of an access key. */
  fetchByAccessKey(request: {
    environment: NfseEnvironment;
    accessKey: string;
  }): Promise<NfseFetchOutcome>;
  /** Whether the note's events say it was canceled or substituted. */
  fetchRemoteState(request: {
    environment: NfseEnvironment;
    accessKey: string;
  }): Promise<NfseEventsOutcome>;
}

export type NfseProviderFailure =
  /** The connection failed or timed out: nothing is known, a retry is safe. */
  | "transport"
  /** The service refused the certificate (TLS or its own check). */
  | "credential"
  /** The service is failing (5xx) or throttling: a retry later may work. */
  | "unavailable"
  /** The answer is not what this client understands. */
  | "unexpected_response";

/**
 * A call that produced no business answer. `retryable` says whether the same
 * call may be made again as it is; the outcome of the call is unknown either
 * way, which is why issuing reuses the same DPS on a retry.
 */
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
