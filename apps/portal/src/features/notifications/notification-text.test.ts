import { afterEach, describe, expect, it } from "vitest";

import { activateLocale } from "@calibra-facil/i18n/activate";

import { catalogLoaders } from "../../lib/i18n";
import { notificationText } from "./notification-text";

afterEach(async () => {
  await activateLocale("pt-BR", []);
});

describe("portal notificationText (QA-042)", { timeout: 60_000 }, () => {
  it("renders a stored notice in the customer's language", async () => {
    await activateLocale("en", catalogLoaders);
    expect(
      notificationText({
        key: "portal.request.converted",
        labName: "Lab Acme",
        requestId: 5,
        jobCount: 2,
      }),
    ).toEqual({
      title: "Request converted into calibrations",
      message: "Lab Acme turned request #5 into 2 calibrations.",
    });
  });

  it("reads pt-BR by default", () => {
    expect(
      notificationText({ key: "portal.certificate.ready", jobCode: "CAL-1" }),
    ).toEqual({
      title: "Certificado de calibração disponível",
      message:
        "O certificado da calibração CAL-1 está pronto para download no portal.",
    });
  });
});
