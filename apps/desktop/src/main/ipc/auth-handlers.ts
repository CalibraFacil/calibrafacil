import type {
  DesktopAuthFetchRequest,
  DesktopAuthFetchResponse,
} from "@calibra-facil/contracts";
import type { HandlersFor } from "./handler-types";

export function authHandlers(deps: {
  authFetch(
    request: DesktopAuthFetchRequest,
  ): Promise<DesktopAuthFetchResponse>;
}): HandlersFor<"authFetch"> {
  return {
    authFetch: (request) => deps.authFetch(request),
  };
}
