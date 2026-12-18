import { describe, it, expect, vi, beforeEach } from "vitest";

const { visitEmailSpy, renderMock } = vi.hoisted(() => ({
  visitEmailSpy: vi.fn().mockReturnValue({ type: "visit-stub" }),
  renderMock: vi.fn().mockResolvedValue("<html>mocked visit email</html>"),
}));

vi.mock("@react-email/render", () => ({
  render: renderMock,
}));

vi.mock("@calibra-facil/email", async (importOriginal) => {
  const real = await importOriginal<typeof import("@calibra-facil/email")>();
  return { ...real, VisitNotificationEmail: visitEmailSpy };
});

vi.mock("resend", () => {
  const sendMock = vi.fn().mockResolvedValue({ data: { id: "email_id_1" } });
  function MockResend(_key: string) {
    return { emails: { send: sendMock } };
  }
  return { Resend: vi.fn(MockResend) };
});

vi.mock("@calibra-facil/db/schema", () => ({
  notification: { id: "id" },
  notificationPreference: { userId: "userId" },
  member: {},
  user: { id: "id", name: "name", email: "email" },
  calibrationJob: {},
  customer: { id: "id", name: "name" },
  asset: {},
  referenceStandard: {},
  paymentHistory: {},
  personnelCompetence: {},
  correctiveAction: {},
  nonConformance: {},
  calibrationRequest: {
    submittedBy: "submittedBy",
    channel: "channel",
    id: "id",
  },
  calibrationRequestItem: {},
  serviceOrder: {},
  serviceOrderQuote: {},
  calibrationVisit: {
    id: "id",
    organizationId: "organizationId",
    technicianId: "technicianId",
    scheduledAt: "scheduledAt",
    sourceRequestId: "sourceRequestId",
    customerId: "customerId",
    address: "address",
  },
  organization: {
    id: "id",
    name: "name",
    logo: "logo",
    street: "street",
    number: "number",
    complement: "complement",
    locality: "locality",
    city: "city",
    subdivision: "subdivision",
    postalCode: "postalCode",
    phone: "phone",
    email: "email",
    website: "website",
  },
  organizationCustomDomain: {},
  customerGroup: {},
  partyIdentifier: {
    id: "id",
    display: "display",
    ownerKind: "ownerKind",
    scheme: "scheme",
    isPrimary: "isPrimary",
  },
}));

const { dbMock } = vi.hoisted(() => ({
  dbMock: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("@calibra-facil/db", () => ({ db: dbMock, systemDb: dbMock }));
vi.mock("@calibra-facil/db/primary-accreditation", () => ({
  readPrimaryAccreditation: async () => ({
    accreditationNumber: null,
    accreditationBodyCode: null,
    accreditationBody: null,
    accreditationActive: false,
    accreditationValidFrom: null,
    accreditationValidUntil: null,
  }),
}));
vi.mock("./lab-scope", () => ({
  inOrg: (_organizationId: string, run: (tx: unknown) => unknown) =>
    run(dbMock),
  findVisitLaboratory: async () => "org-1",
  findJobLaboratory: async () => "org-1",
  findCalibrationRequestLaboratory: async () => "org-1",
  findAuditPackLaboratory: async () => "org-1",
  listPortalDigestRecipients: vi.fn(),
}));
vi.mock("@calibra-facil/lab-email-domain", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@calibra-facil/lab-email-domain")>()),
  resolveLabEmailSender: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("./suppression", () => ({
  isEmailSuppressed: vi.fn().mockResolvedValue(false),
}));

import { sendNotification } from "./service";

type Row = Record<string, unknown>;

function conditionMentions(condition: unknown, value: string): boolean {
  if (condition === value) return true;
  if (Array.isArray(condition)) {
    return condition.some((part) => conditionMentions(part, value));
  }
  if (condition !== null && typeof condition === "object") {
    return conditionMentions(Reflect.get(condition, "queryChunks"), value);
  }
  return false;
}

function makeChain(rowsFor: (condition: unknown) => unknown[] = () => []) {
  let condition: unknown;
  const chain = {
    from: () => chain,
    where: (value: unknown) => {
      condition = value;
      return chain;
    },
    innerJoin: () => chain,
    leftJoin: () => chain,
    orderBy: () => chain,
    limit: async () => rowsFor(condition),
    values: () => chain,
    set: () => chain,
    returning: async () => rowsFor(condition),
    // oxlint-disable-next-line unicorn/no-thenable
    then: (
      resolve: (rows: unknown[]) => unknown,
      reject: (reason: unknown) => unknown,
    ) => Promise.resolve(rowsFor(condition)).then(resolve, reject),
  };
  return chain;
}

const USER_ROW = { email: "customer@example.com", name: "Maria Silva" };
const VISIT_ROW = {
  id: 1,
  organizationId: "org-lab",
  technicianId: "tech-1",
  scheduledAt: new Date("2026-06-25T10:00:00Z"),
  sourceRequestId: 42,
  address: {
    street: "Rua das Balanças",
    number: "100",
    locality: "Centro",
    city: "Porto Alegre",
    subdivision: "BR-RS",
    postalCode: "90000-000",
  },
  customerName: "ACME Ltda",
  labName: "Lab Acme",
  technicianName: "João Técnico",
  requestSubmittedBy: "customer-user-1",
  requestChannel: "portal",
};
const ORG_ROW = {
  name: "Lab Acme",
  logo: null,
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

const TECHNICIAN_ROW = { email: "tech@lab.com", name: "João Técnico" };

function givenDatabase(world: { visit?: Row; users?: Record<string, Row> }) {
  const users: Record<string, Row> = world.users ?? {};
  dbMock.select.mockImplementation((fields?: Row) => {
    const columns = Object.keys(fields ?? {});
    if (columns.length === 0) return makeChain();
    if (columns.includes("scheduledAt")) {
      return makeChain(() => (world.visit ? [world.visit] : []));
    }
    if (columns.includes("accreditationNumber"))
      return makeChain(() => [ORG_ROW]);
    return makeChain((condition) => {
      const entry = Object.entries(users).find(([id]) =>
        conditionMentions(condition, id),
      );
      if (!entry) return [];
      const [, row] = entry;
      return [
        columns.includes("email") ? row : { name: row["name"] ?? undefined },
      ];
    });
  });
  dbMock.insert.mockImplementation(() => makeChain(() => [{ id: 99 }]));
  dbMock.update.mockImplementation(() => makeChain());
}

function setupDirectSend() {
  givenDatabase({ users: { "user-123": USER_ROW } });
}

function setupVisit(visit: Row = VISIT_ROW) {
  givenDatabase({
    visit,
    users: {
      "tech-1": TECHNICIAN_ROW,
      "customer-user-1": USER_ROW,
      "lab-actor-user": { name: "Lab Actor" },
    },
  });
}

describe("REQ-VISITEMAIL-004: VisitNotificationEmail rendered for visit emailContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    visitEmailSpy.mockReturnValue({ type: "visit-stub" });
    renderMock.mockResolvedValue("<html>mocked visit email</html>");
    process.env.RESEND_API_KEY = "test-key";
    process.env.RESEND_FROM_EMAIL = "noreply@calibrafacil.com";
  });

  it("calls VisitNotificationEmail for VISIT_CONFIRMED with variant:confirmed", async () => {
    setupDirectSend();
    await sendNotification({
      recipientUserId: "user-123",
      organizationId: "org-abc",
      type: "VISIT_CONFIRMED",
      content: {
        key: "portal.visit.confirmed",
        labName: "Lab Acme",
        scheduledAt: "2026-06-25T13:00:00.000Z",
        technicianName: "João Técnico",
      },
      actionUrl: "https://calibrafacil.com/portal/requests/1",
      emailBrand: { name: "Lab Acme", isWhiteLabel: true },
      emailContext: {
        type: "visit",
        data: {
          customerName: "ACME Ltda",
          scheduledAt: new Date("2026-06-25T13:00:00.000Z"),
          technicianName: "João Técnico",
          labName: "Lab Acme",
        },
      },
    });
    expect(visitEmailSpy).toHaveBeenCalledTimes(1);
    expect(visitEmailSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "confirmed",
        customerName: "ACME Ltda",
        scheduledAt: new Date("2026-06-25T13:00:00.000Z"),
        technicianName: "João Técnico",
        labName: "Lab Acme",
      }),
    );
  });

  it("calls VisitNotificationEmail for VISIT_RESCHEDULED with variant:rescheduled", async () => {
    setupDirectSend();
    await sendNotification({
      recipientUserId: "user-123",
      organizationId: "org-abc",
      type: "VISIT_RESCHEDULED",
      content: {
        key: "portal.visit.rescheduled",
        labName: "Lab Acme",
        scheduledAt: "2026-06-30T13:00:00.000Z",
      },
      emailBrand: { name: "Lab Acme", isWhiteLabel: true },
      emailContext: {
        type: "visit",
        data: {
          customerName: "ACME Ltda",
          scheduledAt: new Date("2026-06-30T13:00:00.000Z"),
          labName: "Lab Acme",
        },
      },
    });
    expect(visitEmailSpy).toHaveBeenCalledTimes(1);
    expect(visitEmailSpy).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "rescheduled" }),
    );
  });

  it("calls VisitNotificationEmail for VISIT_CANCELLED with reason", async () => {
    setupDirectSend();
    await sendNotification({
      recipientUserId: "user-123",
      organizationId: "org-abc",
      type: "VISIT_CANCELLED",
      content: {
        key: "portal.visit.cancelled",
        labName: "Lab Acme",
        reason: null,
      },
      emailBrand: { name: "Lab Acme", isWhiteLabel: true },
      emailContext: {
        type: "visit",
        data: {
          customerName: "ACME Ltda",
          scheduledAt: new Date("2026-06-25T13:00:00.000Z"),
          reason: "Motivo do cancelamento",
          labName: "Lab Acme",
        },
      },
    });
    expect(visitEmailSpy).toHaveBeenCalledTimes(1);
    expect(visitEmailSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "cancelled",
        reason: "Motivo do cancelamento",
      }),
    );
  });

  it("calls VisitNotificationEmail for VISIT_REMINDER with variant:reminder", async () => {
    setupDirectSend();
    await sendNotification({
      recipientUserId: "user-123",
      organizationId: "org-abc",
      type: "VISIT_REMINDER",
      content: {
        key: "portal.visit.reminder",
        labName: "Lab Acme",
        scheduledAt: "2026-06-25T13:00:00.000Z",
      },
      emailBrand: { name: "Lab Acme", isWhiteLabel: true },
      emailContext: {
        type: "visit",
        data: {
          customerName: "ACME Ltda",
          scheduledAt: new Date("2026-06-25T13:00:00.000Z"),
          labName: "Lab Acme",
        },
      },
    });
    expect(visitEmailSpy).toHaveBeenCalledTimes(1);
    expect(visitEmailSpy).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "reminder" }),
    );
  });

  it("does NOT call VisitNotificationEmail when emailContext is absent", async () => {
    setupDirectSend();
    await sendNotification({
      recipientUserId: "user-123",
      organizationId: "org-abc",
      type: "VISIT_CONFIRMED",
      content: {
        key: "portal.visit.confirmed",
        labName: "Lab Acme",
        scheduledAt: "2026-06-25T13:00:00.000Z",
        technicianName: "João Técnico",
      },
    });
    expect(visitEmailSpy).not.toHaveBeenCalled();
  });
});

describe("REQ-VISITEMAIL-005: customer-facing notify functions pass type:visit emailContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    visitEmailSpy.mockReturnValue({ type: "visit-stub" });
    renderMock.mockResolvedValue("<html>mocked visit email</html>");
    process.env.RESEND_API_KEY = "test-key";
    process.env.RESEND_FROM_EMAIL = "noreply@calibrafacil.com";
  });

  it("VISIT_CONFIRMED: VisitNotificationEmail called with variant:confirmed + customer data", async () => {
    setupVisit();
    const { notify } = await import("./service");
    await notify("VISIT_CONFIRMED", {
      visitId: 1,
      actorUserId: "lab-actor-user",
    });
    expect(visitEmailSpy).toHaveBeenCalledTimes(1);
    expect(visitEmailSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "confirmed",
        customerName: "ACME Ltda",
        labName: "Lab Acme",
        technicianName: "João Técnico",
        addressText:
          "Rua das Balanças, 100 · Centro - Porto Alegre - RS · 90000-000",
      }),
    );
  });

  it("VISIT_RESCHEDULED: customer branch calls VisitNotificationEmail with variant:rescheduled", async () => {
    setupVisit();
    const { notify } = await import("./service");
    await notify("VISIT_RESCHEDULED", {
      visitId: 1,
      actorUserId: "lab-actor-user",
    });
    const customerCall = visitEmailSpy.mock.calls.find(
      (args) =>
        args[0] &&
        typeof args[0] === "object" &&
        args[0].variant === "rescheduled" &&
        args[0].customerName === "ACME Ltda",
    );
    expect(customerCall).toBeDefined();
    expect(customerCall?.[0].addressText).toBe(
      "Rua das Balanças, 100 · Centro - Porto Alegre - RS · 90000-000",
    );
  });

  it("VISIT_CONFIRMED: addressText is undefined when the visit has no address", async () => {
    setupVisit({ ...VISIT_ROW, address: null });
    const { notify } = await import("./service");
    await notify("VISIT_CONFIRMED", {
      visitId: 1,
      actorUserId: "lab-actor-user",
    });
    expect(visitEmailSpy).toHaveBeenCalledTimes(1);
    expect(visitEmailSpy.mock.calls[0]?.[0]?.addressText).toBeUndefined();
  });

  it("VISIT_CANCELLED: customer branch calls VisitNotificationEmail with reason", async () => {
    setupVisit();
    const { notify } = await import("./service");
    await notify("VISIT_CANCELLED", {
      visitId: 1,
      actorUserId: "lab-actor-user",
      reason: "Laboratório indisponível",
    });
    const customerCall = visitEmailSpy.mock.calls.find(
      (args) =>
        args[0] &&
        typeof args[0] === "object" &&
        args[0].variant === "cancelled" &&
        args[0].customerName === "ACME Ltda",
    );
    expect(customerCall).toBeDefined();
    expect(customerCall?.[0].reason).toBe("Laboratório indisponível");
  });

  it("VISIT_REMINDER: customer branch calls VisitNotificationEmail with variant:reminder", async () => {
    setupVisit();
    const { notify } = await import("./service");
    await notify("VISIT_REMINDER", { visitId: 1 });
    const customerCall = visitEmailSpy.mock.calls.find(
      (args) =>
        args[0] &&
        typeof args[0] === "object" &&
        args[0].variant === "reminder" &&
        args[0].customerName === "ACME Ltda",
    );
    expect(customerCall).toBeDefined();
  });

  it("VISIT_SCHEDULED: does NOT call VisitNotificationEmail (technician in-app only)", async () => {
    setupVisit();
    const { notify } = await import("./service");
    await notify("VISIT_SCHEDULED", {
      visitId: 1,
      actorUserId: "lab-actor-user",
    });
    expect(visitEmailSpy).not.toHaveBeenCalled();
  });
});
