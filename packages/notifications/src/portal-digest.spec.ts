import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SUPPRESSED_EMAIL = "blocked@empresa.com";
const ALLOWED_EMAIL = "ok@empresa.com";

const { dbMock, sendMock, isEmailSuppressedMock } = vi.hoisted(() => {
  const fake = {
    selectDistinct: (_fields?: Record<string, unknown>): unknown => undefined,
    select: (_fields?: Record<string, unknown>): unknown => undefined,
    execute: async () => [],
    transaction: async (run: (tx: unknown) => unknown) => run(fake),
  };
  return {
    dbMock: fake,
    sendMock: vi.fn(),
    isEmailSuppressedMock: vi.fn(),
  };
});

vi.mock("@calibra-facil/db", () => ({ db: dbMock, systemDb: dbMock }));
vi.mock("@calibra-facil/lab-email-domain", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@calibra-facil/lab-email-domain")>()),
  resolveLabEmailSender: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@react-email/render", () => ({
  render: vi.fn().mockResolvedValue("<html>digest</html>"),
}));
vi.mock("resend", () => ({
  Resend: vi.fn(function MockResend() {
    return { emails: { send: sendMock } };
  }),
}));
vi.mock("./suppression", () => ({
  isEmailSuppressed: isEmailSuppressedMock,
}));

import { sendPortalDueDigests } from "./service";

function queryResolvingTo(rows: unknown[]): Record<string, unknown> {
  const query: Record<string, unknown> = {};
  for (const method of [
    "from",
    "innerJoin",
    "leftJoin",
    "where",
    "orderBy",
    "limit",
  ]) {
    query[method] = () => query;
  }
  // oxlint-disable-next-line unicorn/no-thenable
  query.then = (resolve: (value: unknown[]) => unknown) => resolve(rows);
  return query;
}

type Recipient = {
  userId: string;
  email: string;
  name: string;
  frequency: string;
  customerId: number;
  labOrganizationId: string;
};

const SUPPRESSED_RECIPIENT: Recipient = {
  userId: "user-blocked",
  email: SUPPRESSED_EMAIL,
  name: "Cliente Bloqueado",
  frequency: "DAILY",
  customerId: 7,
  labOrganizationId: "lab-org-1",
};

const ALLOWED_RECIPIENT: Recipient = {
  userId: "user-ok",
  email: ALLOWED_EMAIL,
  name: "Cliente OK",
  frequency: "DAILY",
  customerId: 8,
  labOrganizationId: "lab-org-1",
};

const ORG_ROW = {
  name: "Lab Exemplo",
  logo: null,
  accreditationNumber: null,
  accreditationBody: null,
  street: null,
  number: null,
  complement: null,
  locality: null,
  city: null,
  subdivision: null,
  postalCode: null,
  phone: null,
  email: null,
  website: null,
};

function givenDueRecipients(recipients: Recipient[]) {
  dbMock.selectDistinct = (fields) => {
    const columns = Object.keys(fields ?? {});
    return queryResolvingTo(columns.includes("customerId") ? recipients : []);
  };
  dbMock.select = (fields) => {
    const columns = Object.keys(fields ?? {});
    if (columns.includes("total")) {
      return queryResolvingTo([{ total: 2, overdue: 1 }]);
    }
    if (columns.includes("nextCalibrationDate")) {
      return queryResolvingTo([
        {
          name: "Balança",
          tag: "BAL-01",
          nextCalibrationDate: new Date("2026-07-01T00:00:00Z"),
        },
      ]);
    }
    if (columns.includes("accreditationNumber"))
      return queryResolvingTo([ORG_ROW]);
    return queryResolvingTo([]);
  };
}

const PREVIOUS_KEY = process.env.RESEND_API_KEY;
const PREVIOUS_FROM = process.env.RESEND_FROM_EMAIL;

beforeEach(() => {
  vi.clearAllMocks();
  sendMock.mockResolvedValue({ data: { id: "email_1" } });
  process.env.RESEND_API_KEY = "re_test_key";
  process.env.RESEND_FROM_EMAIL = "noreply@calibrafacil.com";

  isEmailSuppressedMock.mockImplementation(
    async (email: string) => email.trim().toLowerCase() === SUPPRESSED_EMAIL,
  );
});

afterEach(() => {
  if (PREVIOUS_KEY === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = PREVIOUS_KEY;
  if (PREVIOUS_FROM === undefined) delete process.env.RESEND_FROM_EMAIL;
  else process.env.RESEND_FROM_EMAIL = PREVIOUS_FROM;
});

describe("REQ-DIGEST-001: portal digest List-Unsubscribe header", () => {
  it("REQ-DIGEST-001 sends the digest with a List-Unsubscribe to the portal settings page", async () => {
    givenDueRecipients([ALLOWED_RECIPIENT]);

    const result = await sendPortalDueDigests(new Date("2026-06-25T12:00:00Z"));

    expect(result.sent).toBe(1);
    expect(sendMock).toHaveBeenCalledTimes(1);

    const sendArgs = sendMock.mock.calls[0]?.[0];
    expect(sendArgs).toBeDefined();
    const listUnsubscribe = sendArgs?.headers?.["List-Unsubscribe"];
    expect(typeof listUnsubscribe).toBe("string");
    expect(listUnsubscribe).toMatch(
      /^<https?:\/\/.+\/settings\/notifications>$/,
    );
  });
});

describe("REQ-DIGEST-SUP-001: portal digest honours the suppression ledger", () => {
  it("REQ-DIGEST-SUP-001 skips a suppressed recipient and sends only to the clean address", async () => {
    givenDueRecipients([SUPPRESSED_RECIPIENT, ALLOWED_RECIPIENT]);

    const result = await sendPortalDueDigests(new Date("2026-06-25T12:00:00Z"));

    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(sendMock.mock.calls[0]?.[0]?.to).toBe(ALLOWED_EMAIL);

    expect(isEmailSuppressedMock).toHaveBeenCalledWith(SUPPRESSED_EMAIL, "all");

    expect(result.sent).toBe(1);
    expect(result.suppressed).toBe(1);
  });
});
