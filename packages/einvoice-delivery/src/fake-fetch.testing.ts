import type { DeliveryFetch } from "./types";

export type RecordedCall = {
  url: string;
  method: string;
  headers: Headers;
  body: string;
};

type Reply = {
  status?: number;
  json?: unknown;
  text?: string;
  headers?: Record<string, string>;
};

export function fakeFetch(replies: Reply[]): {
  fetch: DeliveryFetch;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const queue = [...replies];
  const fetch: DeliveryFetch = async (input, init) => {
    const body = init?.body;
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body:
        typeof body === "string"
          ? body
          : body instanceof Uint8Array
            ? new TextDecoder().decode(body)
            : "",
    });
    const reply = queue.shift();
    if (!reply) throw new Error(`unexpected request to ${String(input)}`);
    const text =
      reply.text ??
      (reply.json === undefined ? "" : JSON.stringify(reply.json));
    return new Response(text, {
      status: reply.status ?? 200,
      headers: reply.headers,
    });
  };
  return { fetch, calls };
}

export function failingFetch(message: string): DeliveryFetch {
  return () => Promise.reject(new Error(message));
}
