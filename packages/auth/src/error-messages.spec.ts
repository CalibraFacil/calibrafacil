import { describe, expect, it } from "vitest";

import {
  authClientErrorMessage,
  translateAuthErrorMessage,
} from "./error-messages";

describe("authClientErrorMessage", () => {
  it("reads WebAuthn codes from the passkey client instead of the browser's English", () => {
    expect(
      authClientErrorMessage(
        {
          code: "ERROR_CEREMONY_ABORTED",
          message: "Registration cancelled",
          status: 400,
        },
        "fallback",
      ),
    ).toBe("Operação com a passkey cancelada.");
    expect(
      authClientErrorMessage(
        {
          code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED",
          message: "Previously registered",
          status: 400,
        },
        "fallback",
      ),
    ).toBe("Esta passkey já está cadastrada nesta conta.");
    const closedPrompt = authClientErrorMessage(
      {
        code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
        message:
          "The operation either timed out or was not allowed. See: https://www.w3.org/TR/webauthn-2/#sctn-privacy-considerations-client.",
        status: 400,
      },
      "fallback",
    );
    expect(closedPrompt).toMatch(/^A passkey não foi usada/);
    expect(
      authClientErrorMessage(
        {
          code: "UNKNOWN_ERROR",
          message: "The operation is insecure.",
          status: 500,
        },
        "fallback",
      ),
    ).toMatch(/^A passkey não foi usada/);
    expect(closedPrompt).not.toMatch(/operation|https/);
    expect(
      authClientErrorMessage(
        { code: "ERROR_INVALID_RP_ID", message: "x", status: 400 },
        "fallback",
      ),
    ).toBe("Não foi possível usar a passkey neste endereço ou dispositivo.");
  });

  it("maps a thrown offline TypeError to the connection message", () => {
    expect(
      authClientErrorMessage(new TypeError("Failed to fetch"), "fallback"),
    ).toBe("Sem conexão com o servidor. Tente de novo.");
  });

  it("never shows a 5xx's own words", () => {
    const friendly =
      "O servidor não conseguiu concluir o pedido. Tente de novo em instantes.";
    expect(
      authClientErrorMessage(
        { status: 500, message: "Internal Server Error" },
        "fallback",
      ),
    ).toBe(friendly);
    expect(
      authClientErrorMessage({ status: 502, message: "" }, "fallback"),
    ).toBe(friendly);
    expect(
      authClientErrorMessage({ message: "Service Unavailable" }, "fallback"),
    ).toBe(friendly);
  });

  it("translates a known 4xx message and falls back when there is none", () => {
    expect(
      authClientErrorMessage(
        { status: 401, message: "Session is not fresh" },
        "fallback",
      ),
    ).toBe("Entre novamente para confirmar esta ação.");
    expect(authClientErrorMessage({ status: 400 }, "fallback")).toBe(
      "fallback",
    );
    expect(authClientErrorMessage(null, "fallback")).toBe("fallback");
  });
});

describe("translateAuthErrorMessage", () => {
  it("translates a known Better Auth message", () => {
    expect(translateAuthErrorMessage("Invalid token", "fallback")).toBe(
      "Link inválido ou expirado. Solicite um novo link.",
    );
  });

  it("uses the fallback for an empty message", () => {
    expect(translateAuthErrorMessage("  ", "fallback")).toBe("fallback");
    expect(translateAuthErrorMessage(null, "fallback")).toBe("fallback");
  });

  it("keeps a message it does not know", () => {
    expect(translateAuthErrorMessage("Algo específico", "fallback")).toBe(
      "Algo específico",
    );
  });

  it.each([
    "Failed to fetch",
    "failed to fetch",
    "Load failed",
    "NetworkError when attempting to fetch resource.",
    "Network request failed",
  ])("maps the network failure %j to a pt-BR message", (message) => {
    expect(translateAuthErrorMessage(message, "fallback")).toBe(
      "Sem conexão com o servidor. Tente de novo.",
    );
  });
});
