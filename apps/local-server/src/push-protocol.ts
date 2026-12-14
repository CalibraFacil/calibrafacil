import {
  SYNC_PROTOCOL_VERSION,
  isSyncOperationCarriedBy,
} from "@calibra-facil/contracts";

const PUSH_PROTOCOL_MEMO_TTL_MS = 10 * 60_000;

export class PushProtocolMemo {
  readonly #remembered = new Map<string, { version: number; at: number }>();
  readonly #now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.#now = now;
  }

  protocolFor(cloudApiUrl: string): number {
    const remembered = this.#remembered.get(cloudApiUrl);
    if (!remembered) return SYNC_PROTOCOL_VERSION;
    if (this.#now() - remembered.at > PUSH_PROTOCOL_MEMO_TTL_MS) {
      this.#remembered.delete(cloudApiUrl);
      return SYNC_PROTOCOL_VERSION;
    }
    return remembered.version;
  }

  remember(cloudApiUrl: string, version: number): void {
    this.#remembered.set(cloudApiUrl, { version, at: this.#now() });
  }
}

export function eventsCarriedBy<T extends { operation: string }>(
  events: readonly T[],
  protocolVersion: number,
): T[] {
  return events.filter((event) =>
    isSyncOperationCarriedBy(event.operation, protocolVersion),
  );
}
