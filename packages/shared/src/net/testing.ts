import { setOutboundTestOverrides } from "./safe-outbound-fetch";

export function routeOutboundThroughGlobalFetch(): () => void {
  setOutboundTestOverrides({
    resolver: async () => [{ address: "93.184.216.34", family: 4 }],
    transport: async (request) => {
      const response = await globalThis.fetch(request.url.href, {
        method: request.method,
        headers: request.headers,
        body:
          request.body === undefined
            ? undefined
            : new TextDecoder().decode(request.body),
      });
      return {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        body: new Uint8Array(await response.arrayBuffer()),
      };
    },
  });
  return () => setOutboundTestOverrides(null);
}
