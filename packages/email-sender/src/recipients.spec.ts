import { describe, expect, it } from "vitest";
import { undeliverableRecipient } from "./recipients";
import { sendPlatformEmail } from "./transport";

describe("undeliverable recipients", () => {
  it("finds an .invalid address in to, cc or bcc, with or without a display name", () => {
    expect(undeliverableRecipient({ to: "abc@portal-actor.invalid" })).toBe(
      "abc@portal-actor.invalid",
    );
    expect(
      undeliverableRecipient({
        to: ["ok@lab.test"],
        bcc: ["Someone <x@portal-actor.INVALID>"],
      }),
    ).toBe("x@portal-actor.invalid");
    expect(undeliverableRecipient({ to: "ok@lab.test" })).toBeNull();
  });

  it("reads a recipient full of unclosed angle brackets in linear time", () => {
    const started = performance.now();
    expect(undeliverableRecipient({ to: "<".repeat(50_000) })).toBeNull();
    expect(performance.now() - started).toBeLessThan(1_000);
  });

  it("refuses to send to one, before any transport is used", async () => {
    const result = await sendPlatformEmail({
      from: "noreply@lab.test",
      to: "abc@portal-actor.invalid",
      subject: "s",
      text: "t",
    });
    expect(result).toMatchObject({ ok: false, retryable: false });
  });
});
