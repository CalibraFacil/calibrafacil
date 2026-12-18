import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOTIFICATION_TYPES } from "@calibra-facil/schemas";

const NOW = new Date("2026-06-10T12:00:00Z");
const day = (offset: number) => new Date(NOW.getTime() + offset * 86_400_000);

type Insert = Record<string, unknown>;
const recorded = vi.hoisted(() => ({
  inserts: Array.of<Insert>(),
  emails: Array.of<unknown>(),
  nextId: 100,
}));
const fakeDb = vi.hoisted(() => ({
  select: (_fields?: Record<string, unknown>): unknown => undefined,
  insert: (_table: unknown): unknown => undefined,
  update: (_table: unknown): unknown => undefined,
}));

const COLUMN_VALUES: Record<string, unknown> = {
  id: 7,
  organizationId: "org-lab",
  technicianId: "tech-1",
  scheduledAt: day(20),
  sourceRequestId: 42,
  address: {
    street: "Rua A",
    number: "1",
    complement: "ap 2",
    locality: "Centro",
    city: "POA",
    subdivision: "BR-RS",
    postalCode: "90000-000",
  },
  customerName: "ACME",
  labName: "Lab Acme",
  technicianName: "João",
  requestSubmittedBy: "cust-1",
  requestChannel: "portal",
  jobIdentifier: "OS-100",
  customerId: 5,
  assetId: 9,
  createdBy: "creator-1",
  submittedBy: "cust-1",
  requestedDueDate: day(20),
  name: "Nome",
  tag: "TAG1",
  manufacturer: "Fab",
  model: "Mod",
  serialNumber: "SN1",
  nextCalibrationDate: day(20),
  metrologyRegime: "LEGAL",
  nextLegalVerificationDate: day(20),
  regulatedInterval: {
    operationalizedByDelegate: true,
    regulationReference: "Portaria 1",
  },
  certificateNumber: "CERT1",
  scopePart: "Massa",
  nextDueAt: day(20),
  validUntil: day(20),
  unitName: "Unidade A",
  quantityKind: "mass",
  rangeMin: 0,
  rangeMax: 100,
  rangeUnit: "g",
  description: "desc",
  dueDate: day(20),
  status: "IN_PROGRESS",
  userId: "tech-1",
  scopeDescription: "Escopo X",
  expiresAt: day(20),
  assetTypeId: 1,
  requestedBy: "cust-1",
  params: { dateFrom: "2026-01-01", dateTo: "2026-03-31" },
  certificateCount: 3,
  labOrganizationId: "org-lab",
  email: "u@x.com",
  logo: "http://logo",

  accreditationNumber: "CRL 1",
  accreditationBody: "Cgcre",
  street: "Rua L",
  number: "9",
  complement: null,
  locality: "Bairro",
  city: "POA",
  subdivision: "BR-RS",
  postalCode: "91000-000",
  phone: "5133",
  website: "http://lab",
  serviceOrderNumber: "OS-2026-000006",
  currency: "BRL",
  totalApprovedCents: 37050,
  rejectionReason: "Valor acima do orçado",
};

function rowsFor(fields: Record<string, unknown> | undefined) {
  if (!fields) return [];
  const keys = Object.keys(fields);
  if (keys.length === 1 && keys[0] === "userId") {
    return [{ userId: "u1" }, { userId: "u2" }];
  }
  if (keys.length === 1 && keys[0] === "portalUserId") {
    return [{ portalUserId: "u1" }, { portalUserId: "u2" }];
  }
  if (keys.length === 1 && keys[0] === "id") return [{ id: 1 }, { id: 2 }];
  return [Object.fromEntries(keys.map((key) => [key, COLUMN_VALUES[key]]))];
}

function queryResolvingTo(rows: unknown[]) {
  const query = {
    from: () => query,
    where: () => query,
    innerJoin: () => query,
    leftJoin: () => query,
    orderBy: () => query,
    limit: () => query,
    // oxlint-disable-next-line unicorn/no-thenable
    then: (
      resolve: (rows: unknown[]) => unknown,
      reject: (reason: unknown) => unknown,
    ) => Promise.resolve(rows).then(resolve, reject),
  };
  return query;
}

fakeDb.select = (fields) => queryResolvingTo(rowsFor(fields));
fakeDb.insert = () => {
  let count = 0;
  const insert = {
    values: (values: Insert | Insert[]) => {
      const rows = Array.isArray(values) ? values : [values];
      recorded.inserts.push(...rows);
      count = rows.length;
      return insert;
    },
    returning: () =>
      Promise.resolve(
        Array.from({ length: count }, () => ({ id: ++recorded.nextId })),
      ),
  };
  return insert;
};
fakeDb.update = () => {
  const update = { set: () => update, where: () => Promise.resolve([]) };
  return update;
};

vi.mock("@calibra-facil/db", () => ({ db: fakeDb, systemDb: fakeDb }));
vi.mock("./lab-scope", () => ({
  inOrg: (_organizationId: string, run: (tx: unknown) => unknown) =>
    run(fakeDb),
  findVisitLaboratory: async () => "org-lab",
  findJobLaboratory: async () => "org-lab",
  findCalibrationRequestLaboratory: async () => "org-lab",
  findAuditPackLaboratory: async () => "org-lab",
  listPortalDigestRecipients: vi.fn(),
}));
vi.mock("@calibra-facil/lab-email-domain", () => ({
  labEmailSenderResolver: {},
  resolveLabEmailSender: async () => undefined,
}));
vi.mock("./suppression", () => ({ isEmailSuppressed: async () => false }));
vi.mock("@calibra-facil/email-sender", () => ({
  formatFromEmail: (from: string) => from,
  formatLabFromHeader: (name: string, address: string) => `${name}<${address}>`,
  getPlatformFromEmail: () => "no-reply@x.test",
  getReplyToEmail: () => undefined,
  isPlatformEmailConfigured: () => true,
  sendEmailWithLabSender: async (input: {
    buildPayload: (sender: undefined) => Promise<unknown>;
  }) => {
    recorded.emails.push(await input.buildPayload(undefined));
    return { sent: true };
  },
  sendPlatformEmail: vi.fn(),
  stripBrandSender: (brand: unknown) => brand,
}));

import type { NotificationContent } from "@calibra-facil/contracts/notification-content";
import { resolveLabTimeZone } from "@calibra-facil/shared/calendar-date";
import { notificationEmailText } from "./email-text";
import { notify } from "./service";
import { NOTIFICATION_RECIPES } from "./recipes";

function isContent(value: unknown): value is NotificationContent {
  return typeof value === "object" && value !== null && "key" in value;
}

function textOf(insert: Insert): { title: string; message: string } | null {
  const content = insert["content"];
  return isContent(content)
    ? notificationEmailText(content, "pt-BR", resolveLabTimeZone(undefined))
    : null;
}

interface ExpectedRow {
  to: string[];
  type: string;
  organizationId: string;
  priority: string;
  title: string;
  message: string;
  relatedEntity?: Record<string, unknown>;
  actionUrl?: string;
}

const CASES: readonly {
  run: () => Promise<void>;
  emails: number;
  rows: readonly ExpectedRow[];
}[] = [
  {
    run: () =>
      notify("JOB_SUBMITTED_FOR_REVIEW", { jobId: 7, submittedByUserId: "u1" }),
    emails: 1,
    rows: [
      {
        to: ["u2"],
        type: "JOB_SUBMITTED_FOR_REVIEW",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Calibração aguardando revisão",
        message: "Nome enviou a calibração OS-100 para revisão.",
        relatedEntity: { entityType: "job", entityId: 7, jobId: "OS-100" },
        actionUrl: "/dashboard/jobs/7",
      },
    ],
  },
  {
    run: () =>
      notify("JOB_SUBMITTED_FOR_REVIEW", { jobId: 7, submittedByUserId: "x" }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "JOB_SUBMITTED_FOR_REVIEW",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Calibração aguardando revisão",
        message: "Nome enviou a calibração OS-100 para revisão.",
        relatedEntity: { entityType: "job", entityId: 7, jobId: "OS-100" },
        actionUrl: "/dashboard/jobs/7",
      },
    ],
  },
  {
    run: () => notify("JOB_APPROVED", { jobId: 7, approvedByUserId: "tech-1" }),
    emails: 0,
    rows: [],
  },
  {
    run: () => notify("JOB_APPROVED", { jobId: 7, approvedByUserId: "boss" }),
    emails: 1,
    rows: [
      {
        to: ["tech-1"],
        type: "JOB_APPROVED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Calibração aprovada",
        message: "Nome aprovou a calibração OS-100.",
        relatedEntity: { entityType: "job", entityId: 7, jobId: "OS-100" },
        actionUrl: "/dashboard/jobs/7",
      },
    ],
  },
  {
    run: () =>
      notify("JOB_REJECTED", {
        jobId: 7,
        rejectedByUserId: "tech-1",
        reason: "motivo",
      }),
    emails: 0,
    rows: [],
  },
  {
    run: () =>
      notify("JOB_REJECTED", {
        jobId: 7,
        rejectedByUserId: "boss",
        reason: "motivo",
      }),
    emails: 1,
    rows: [
      {
        to: ["tech-1"],
        type: "JOB_REJECTED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Calibração rejeitada",
        message: "Nome rejeitou a calibração OS-100. Motivo: motivo",
        relatedEntity: { entityType: "job", entityId: 7, jobId: "OS-100" },
        actionUrl: "/dashboard/jobs/7",
      },
    ],
  },
  {
    run: () =>
      notify("JOB_ASSIGNED", {
        jobId: 7,
        technicianId: "tech-1",
        assignedByUserId: "tech-1",
      }),
    emails: 0,
    rows: [],
  },
  {
    run: () =>
      notify("JOB_ASSIGNED", {
        jobId: 7,
        technicianId: "tech-1",
        assignedByUserId: "boss",
      }),
    emails: 0,
    rows: [
      {
        to: ["tech-1"],
        type: "JOB_ASSIGNED",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Nova calibração atribuída",
        message: "Nome atribuiu a calibração OS-100 a você.",
        relatedEntity: { entityType: "job", entityId: 7, jobId: "OS-100" },
        actionUrl: "/dashboard/jobs/7",
      },
    ],
  },
  {
    run: () => notify("CERTIFICATE_READY", { jobId: 7 }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "CERTIFICATE_READY",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Certificado de calibração disponível",
        message:
          "O certificado da calibração OS-100 está pronto para download no portal.",
        relatedEntity: { entityType: "job", entityId: 7, jobId: "OS-100" },
        actionUrl: "/portal/certificates",
      },
    ],
  },
  {
    run: () => notify("CERTIFICATE_ISSUED", { jobId: 7 }),
    emails: 0,
    rows: [
      {
        to: ["tech-1"],
        type: "CERTIFICATE_ISSUED",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Certificado emitido",
        message: "O certificado da calibração OS-100 foi emitido.",
        relatedEntity: { entityType: "job", entityId: 7, jobId: "OS-100" },
        actionUrl: "/dashboard/jobs/7",
      },
    ],
  },
  {
    run: () =>
      notify("SERVICE_ORDER_QUOTE_APPROVED", {
        serviceOrderId: 3,
        quoteId: 11,
        organizationId: "org-lab",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "SERVICE_ORDER_QUOTE_APPROVED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Orçamento aprovado pelo cliente",
        message: "ACME aprovou o orçamento da OS-2026-000006 (R$\u00a0370,50).",
        relatedEntity: { entityType: "service_order", entityId: 3 },
        actionUrl: "/dashboard/service-orders/3",
      },
    ],
  },
  {
    run: () =>
      notify("SERVICE_ORDER_QUOTE_REJECTED", {
        serviceOrderId: 3,
        quoteId: 11,
        organizationId: "org-lab",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "SERVICE_ORDER_QUOTE_REJECTED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Orçamento recusado pelo cliente",
        message:
          "ACME recusou o orçamento da OS-2026-000006. Motivo: Valor acima do orçado",
        relatedEntity: { entityType: "service_order", entityId: 3 },
        actionUrl: "/dashboard/service-orders/3",
      },
    ],
  },
  {
    run: () => notify("ASSET_FOUND_OUT_OF_TOLERANCE", { jobId: 7 }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "ASSET_FOUND_OUT_OF_TOLERANCE",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Ação requerida: avaliar impacto",
        message:
          "O instrumento TAG1 foi reprovado na condição “como recebido” na calibração OS-100. Avalie o impacto sobre medições anteriores no portal.",
        relatedEntity: { entityType: "asset", entityId: 9 },
        actionUrl: "/portal/assets/9",
      },
    ],
  },
  {
    run: () => notify("AUDIT_PACK_READY", { exportId: 3 }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "AUDIT_PACK_READY",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Pacote de auditoria disponível",
        message:
          "O pacote de auditoria do período 01/01/2026 a 31/03/2026 está pronto para download no portal.",
        relatedEntity: { entityType: "audit_pack", entityId: 3 },
        actionUrl: "/portal/certificates",
      },
    ],
  },
  {
    run: () =>
      notify("CERTIFICATE_AMENDED", {
        originalJobId: 7,
        amendedJobId: 8,
        reason: "razão",
      }),
    emails: 4,
    rows: [
      {
        to: ["u1", "u2"],
        type: "CERTIFICATE_AMENDED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Certificado de calibração retificado",
        message:
          "O certificado OS-100 foi retificado. Novo certificado: OS-100. Motivo: razão",
        relatedEntity: { entityType: "job", entityId: 8, jobId: "OS-100" },
        actionUrl: "/portal/certificates/OS-100",
      },
      {
        to: ["u1", "u2"],
        type: "CERTIFICATE_AMENDED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Certificado retificado",
        message:
          "O certificado OS-100 foi retificado. Novo: OS-100. Motivo: razão",
        relatedEntity: { entityType: "job", entityId: 8, jobId: "OS-100" },
        actionUrl: "/dashboard/jobs/8",
      },
    ],
  },
  {
    run: () =>
      notify("ASSET_DUE_FOR_RECALIBRATION", {
        assetId: 9,
        organizationId: "org-lab",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "ASSET_DUE_FOR_RECALIBRATION",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Instrumento vencendo calibração",
        message:
          "O instrumento TAG1 está com calibração vencendo em 20 dias (30/06/2026).",
        relatedEntity: { entityType: "asset", entityId: 9 },
        actionUrl: "/dashboard/assets/9",
      },
    ],
  },
  {
    run: () =>
      notify("ASSET_DUE_FOR_LEGAL_VERIFICATION", {
        assetId: 9,
        organizationId: "org-lab",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "ASSET_DUE_FOR_LEGAL_VERIFICATION",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Verificação metrológica legal próxima",
        message:
          "O instrumento TAG1 está sob regime de metrologia legal e tem verificação metrológica prevista para cerca de 30/06/2026 (aproximadamente 20 dias). A cadência é operacionalizada pelo Ipem: a data é indicativa, não é um prazo nacional fixo. Acompanhe o cronograma do órgão delegado. Regulamento: Portaria 1.",
        relatedEntity: { entityType: "asset", entityId: 9 },
        actionUrl: "/dashboard/assets/9",
      },
    ],
  },
  {
    run: () =>
      notify("STANDARD_EXPIRING", { standardId: 4, organizationId: "org-lab" }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "STANDARD_EXPIRING",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Padrão de referência vencendo",
        message:
          "O padrão CERT1 está com calibração vencendo em 20 dias (30/06/2026).",
        relatedEntity: { entityType: "standard", entityId: 4 },
        actionUrl: "/dashboard/standards/4",
      },
    ],
  },
  {
    run: () =>
      notify("PT_PLAN_DUE", { planItemId: 2, organizationId: "org-lab" }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "PT_PLAN_DUE",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Participação em ensaio de proficiência vencendo",
        message:
          "O escopo “Massa” precisa de participação em ensaio de proficiência até 30/06/2026 (20 dias).",
        relatedEntity: { entityType: "pt_plan_item", entityId: 2 },
        actionUrl: "/dashboard/proficiency-tests/plan",
      },
    ],
  },
  {
    run: () =>
      notify("STANDARD_EXPIRED", { standardId: 4, organizationId: "org-lab" }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "STANDARD_EXPIRED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Padrão de referência vencido",
        message:
          "O padrão CERT1 venceu em 30/06/2026. Atualize ou substitua antes de novas calibrações.",
        relatedEntity: { entityType: "standard", entityId: 4 },
        actionUrl: "/dashboard/standards/4",
      },
    ],
  },
  {
    run: () =>
      notify("SIGNING_CERTIFICATE_EXPIRING", {
        certificateId: 1,
        organizationId: "org-lab",
        context: { daysRemaining: 3 },
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "SIGNING_CERTIFICATE_EXPIRING",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Certificado de assinatura expirando",
        message:
          "O certificado de assinatura Nome (SN1) da unidade Unidade A expira em 3 dias (30/06/2026). Renove o certificado A1 ICP-Brasil antes do vencimento: depois dele, nenhum certificado de calibração desta unidade é emitido até que um novo certificado de assinatura seja enviado.",
        actionUrl: "/dashboard/settings/certificates",
      },
    ],
  },
  {
    run: () =>
      notify("SIGNING_CERTIFICATE_EXPIRING", {
        certificateId: 1,
        organizationId: "org-lab",
        context: { daysRemaining: 20 },
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "SIGNING_CERTIFICATE_EXPIRING",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Certificado de assinatura expirando",
        message:
          "O certificado de assinatura Nome (SN1) da unidade Unidade A expira em 20 dias (30/06/2026). Renove o certificado A1 ICP-Brasil antes do vencimento: depois dele, nenhum certificado de calibração desta unidade é emitido até que um novo certificado de assinatura seja enviado.",
        actionUrl: "/dashboard/settings/certificates",
      },
    ],
  },
  {
    run: () =>
      notify("AUDIT_CHAIN_BROKEN", {
        organizationId: "org-lab",
        context: {
          table: "t",
          kind: "row_hash_mismatch",
          chainSeq: 5,
          rowId: 9,
        },
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "AUDIT_CHAIN_BROKEN",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Trilha de auditoria com inconsistência",
        message:
          "A verificação da trilha de auditoria de calibrações (t) encontrou uma inconsistência: um registro foi alterado depois de gravado (posição 5, registro 9). Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.",
      },
    ],
  },
  {
    run: () =>
      notify("AUDIT_CHAIN_BROKEN", {
        organizationId: "org-lab",
        context: {
          table: "t",
          kind: "sequence_gap",
          chainSeq: 4,
          rowId: null,
        },
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "AUDIT_CHAIN_BROKEN",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Trilha de auditoria com inconsistência",
        message:
          "A verificação da trilha de auditoria de calibrações (t) encontrou uma inconsistência: há um registro removido da sequência (posição 4). Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.",
      },
    ],
  },
  {
    run: () =>
      notify("AUDIT_CHAIN_BROKEN", {
        organizationId: "org-lab",
        context: {
          table: "t",
          kind: "sequence_gap",
          chainSeq: null,
          rowId: null,
        },
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "AUDIT_CHAIN_BROKEN",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Trilha de auditoria com inconsistência",
        message:
          "A verificação da trilha de auditoria de calibrações (t) encontrou uma inconsistência: há um registro removido da sequência. Os registros foram preservados como estão. Avise quem administra o servidor e preserve o banco de dados e os backups para a investigação.",
      },
    ],
  },
  {
    run: () =>
      notify("SIGNING_CERTIFICATE_LAPSED", {
        jobId: 7,
        lapse: {
          kind: "certificate_expired",
          expiredOn: "2026-06-01",
          icpBrasil: true,
        },
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "SIGNING_CERTIFICATE_LAPSED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Certificado não emitido: assinatura digital indisponível",
        message:
          "O certificado OS-100 não foi emitido: o último certificado de assinatura da unidade expirou em 01/06/2026 e a emissão sem assinatura foi bloqueada. Envie um novo certificado A1 ICP-Brasil em Configurações > Assinatura.",
        relatedEntity: { entityType: "job", entityId: 7, jobId: "OS-100" },
        actionUrl: "/dashboard/settings/certificates",
      },
    ],
  },
  {
    run: () =>
      notify("ACCREDITATION_EXPIRING", {
        organizationId: "org-lab",
        context: {
          daysRemaining: 1,
          validUntil: day(1),
        },
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "ACCREDITATION_EXPIRING",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Acreditação com vigência expirando",
        message:
          "A vigência da acreditação Cgcre/RBC do laboratório termina em 1 dia (11/06/2026). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos sem o selo da acreditação. Atualize a janela de vigência nas configurações após a renovação.",
        actionUrl: "/dashboard/settings/organization",
      },
    ],
  },
  {
    run: () =>
      notify("ACCREDITATION_EXPIRING", {
        organizationId: "org-lab",
        context: {
          daysRemaining: 30,
          validUntil: day(30),
        },
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "ACCREDITATION_EXPIRING",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Acreditação com vigência expirando",
        message:
          "A vigência da acreditação Cgcre/RBC do laboratório termina em 30 dias (10/07/2026). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos sem o selo da acreditação. Atualize a janela de vigência nas configurações após a renovação.",
        actionUrl: "/dashboard/settings/organization",
      },
    ],
  },
  {
    run: () =>
      notify("ACCREDITED_SCOPE_LINE_EXPIRING", {
        scopeLineId: 5,
        organizationId: "org-lab",
        context: { daysRemaining: 3 },
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "ACCREDITED_SCOPE_LINE_EXPIRING",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Linha do escopo acreditado expirando",
        message:
          "A vigência da linha Massa 0 a 100 g (desc) na unidade Unidade A termina em 3 dias (30/06/2026). Após o vencimento, pontos nessa faixa deixam de casar com o escopo e a emissão acreditada passa a classificar como fora de escopo. Atualize a linha nas configurações após a renovação do escopo.",
        actionUrl: "/dashboard/settings/accredited-scope",
      },
    ],
  },
  {
    run: () => notify("JOB_OVERDUE", { jobId: 7 }),
    emails: 4,
    rows: [
      {
        to: ["tech-1", "creator-1", "u1", "u2"],
        type: "JOB_OVERDUE",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Calibração atrasada",
        message:
          "A calibração OS-100 está atrasada há 20 dias (vencimento: 30/06/2026).",
        relatedEntity: { entityType: "job", entityId: 7, jobId: "OS-100" },
        actionUrl: "/dashboard/jobs/7",
      },
    ],
  },
  {
    run: () =>
      notify("NC_CREATED", {
        ncId: 1,
        ncNumber: "NC-1",
        ncType: "equipment",
        description: "desc",
        organizationId: "org-lab",
        createdByUserId: "u1",
      }),
    emails: 1,
    rows: [
      {
        to: ["u2"],
        type: "NC_CREATED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Nova não conformidade registrada",
        message: "Nome registrou a NC-1 (equipamento).",
        relatedEntity: { entityType: "nc", entityId: 1 },
        actionUrl: "/dashboard/nc/1",
      },
    ],
  },
  {
    run: () =>
      notify("NC_CREATED", {
        ncId: 1,
        ncNumber: "NC-1",
        ncType: "work",
        description: "desc",
        organizationId: "org-lab",
        createdByUserId: "x",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "NC_CREATED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Nova não conformidade registrada",
        message: "Nome registrou a NC-1 (trabalho).",
        relatedEntity: { entityType: "nc", entityId: 1 },
        actionUrl: "/dashboard/nc/1",
      },
    ],
  },
  {
    run: () =>
      notify("NC_CREATED", {
        ncId: 1,
        ncNumber: "NC-1",
        ncType: "out_of_tolerance",
        description: "desc",
        organizationId: "org-lab",
        createdByUserId: "x",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "NC_CREATED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Nova não conformidade registrada",
        message: "Nome registrou a NC-1 (fora de tolerância).",
        relatedEntity: { entityType: "nc", entityId: 1 },
        actionUrl: "/dashboard/nc/1",
      },
    ],
  },
  {
    run: () =>
      notify("NC_CREATED", {
        ncId: 1,
        ncNumber: "NC-1",
        ncType: "documentation",
        description: "desc",
        organizationId: "org-lab",
        createdByUserId: "x",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "NC_CREATED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Nova não conformidade registrada",
        message: "Nome registrou a NC-1 (documentação).",
        relatedEntity: { entityType: "nc", entityId: 1 },
        actionUrl: "/dashboard/nc/1",
      },
    ],
  },
  {
    run: () =>
      notify("OOT_NOTIFICATION_ACKNOWLEDGED", {
        notificationId: 11,
        ncId: 1,
        ncNumber: "NC-1",
        organizationId: "org-lab",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "OOT_NOTIFICATION_ACKNOWLEDGED",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Notificação de fora de tolerância confirmada pelo cliente",
        message:
          "O cliente confirmou o recebimento da notificação de fora de tolerância da NC-1 (notificação #11).",
        relatedEntity: { entityType: "nc", entityId: 1 },
        actionUrl: "/dashboard/nc/1",
      },
    ],
  },
  {
    run: () =>
      notify("NC_ESCALATED_TO_CAPA", {
        ncId: 1,
        ncNumber: "NC-1",
        capaId: 2,
        capaNumber: "CAPA-2",
        description: "desc",
        organizationId: "org-lab",
        escalatedByUserId: "u1",
      }),
    emails: 1,
    rows: [
      {
        to: ["u2"],
        type: "NC_ESCALATED_TO_CAPA",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "NC escalada para CAPA",
        message: "Nome escalou a NC-1 para CAPA-2.",
        relatedEntity: { entityType: "capa", entityId: 2 },
        actionUrl: "/dashboard/capa/2",
      },
    ],
  },
  {
    run: () =>
      notify("NC_ESCALATED_TO_CAPA", {
        ncId: 1,
        ncNumber: "NC-1",
        capaId: 2,
        capaNumber: "CAPA-2",
        description: "desc",
        organizationId: "org-lab",
        escalatedByUserId: "x",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "NC_ESCALATED_TO_CAPA",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "NC escalada para CAPA",
        message: "Nome escalou a NC-1 para CAPA-2.",
        relatedEntity: { entityType: "capa", entityId: 2 },
        actionUrl: "/dashboard/capa/2",
      },
    ],
  },
  {
    run: () =>
      notify("COMPETENCE_EXPIRING", {
        competenceId: 3,
        organizationId: "org-lab",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "COMPETENCE_EXPIRING",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Competência vencendo",
        message:
          "A competência de Nome (Escopo X) vence em 20 dias (30/06/2026).",
        relatedEntity: { entityType: "competence", entityId: 3 },
        actionUrl: "/dashboard/personnel/3",
      },
    ],
  },
  {
    run: () =>
      notify("COMPETENCE_EXPIRED", {
        competenceId: 3,
        organizationId: "org-lab",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "COMPETENCE_EXPIRED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Competência expirada",
        message:
          "A competência de Nome (Escopo X) expirou. Atribuições com este escopo estão bloqueadas.",
        relatedEntity: { entityType: "competence", entityId: 3 },
        actionUrl: "/dashboard/personnel/3",
      },
    ],
  },
  {
    run: () =>
      notify("COMPETENCE_REQUESTED", {
        competenceId: 3,
        organizationId: "org-lab",
        requestedByUserId: "u1",
      }),
    emails: 1,
    rows: [
      {
        to: ["u2"],
        type: "COMPETENCE_REQUESTED",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Nova solicitação de competência",
        message: "Nome solicitou qualificação para Nome: Escopo X.",
        relatedEntity: { entityType: "competence", entityId: 3 },
        actionUrl: "/dashboard/personnel/3",
      },
    ],
  },
  {
    run: () =>
      notify("COMPETENCE_REQUESTED", {
        competenceId: 3,
        organizationId: "org-lab",
        requestedByUserId: "x",
      }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "COMPETENCE_REQUESTED",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Nova solicitação de competência",
        message: "Nome solicitou qualificação para Nome: Escopo X.",
        relatedEntity: { entityType: "competence", entityId: 3 },
        actionUrl: "/dashboard/personnel/3",
      },
    ],
  },
  {
    run: () =>
      notify("COMPETENCE_APPROVED", {
        competenceId: 3,
        organizationId: "org-lab",
        approvedByUserId: "tech-1",
      }),
    emails: 0,
    rows: [],
  },
  {
    run: () =>
      notify("COMPETENCE_APPROVED", {
        competenceId: 3,
        organizationId: "org-lab",
        approvedByUserId: "boss",
      }),
    emails: 1,
    rows: [
      {
        to: ["tech-1"],
        type: "COMPETENCE_APPROVED",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Competência aprovada",
        message: "Nome aprovou sua qualificação: Escopo X.",
        relatedEntity: { entityType: "competence", entityId: 3 },
        actionUrl: "/dashboard/personnel/3",
      },
    ],
  },
  {
    run: () => notify("CALIBRATION_REQUEST_SUBMITTED", { requestId: 5 }),
    emails: 2,
    rows: [
      {
        to: ["u1", "u2"],
        type: "CALIBRATION_REQUEST_SUBMITTED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Nova solicitação de calibração",
        message: "ACME enviou a solicitação #5 com 2 itens.",
        relatedEntity: { entityType: "request", entityId: 5 },
        actionUrl: "/dashboard/requests/5",
      },
    ],
  },
  {
    run: () =>
      notify("CALIBRATION_REQUEST_UNDER_REVIEW", {
        requestId: 5,
        actorUserId: "cust-1",
      }),
    emails: 0,
    rows: [],
  },
  {
    run: () =>
      notify("CALIBRATION_REQUEST_UNDER_REVIEW", {
        requestId: 5,
        actorUserId: "boss",
      }),
    emails: 1,
    rows: [
      {
        to: ["cust-1"],
        type: "CALIBRATION_REQUEST_UNDER_REVIEW",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Solicitação em análise",
        message: "Lab Acme começou a analisar a solicitação #5.",
        relatedEntity: { entityType: "request", entityId: 5 },
        actionUrl: "/portal/requests/5",
      },
    ],
  },
  {
    run: () =>
      notify("CALIBRATION_REQUEST_APPROVED", {
        requestId: 5,
        actorUserId: "cust-1",
      }),
    emails: 0,
    rows: [],
  },
  {
    run: () =>
      notify("CALIBRATION_REQUEST_APPROVED", {
        requestId: 5,
        actorUserId: "boss",
      }),
    emails: 1,
    rows: [
      {
        to: ["cust-1"],
        type: "CALIBRATION_REQUEST_APPROVED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Solicitação de calibração aprovada",
        message: "Lab Acme aprovou a solicitação #5.",
        relatedEntity: { entityType: "request", entityId: 5 },
        actionUrl: "/portal/requests/5",
      },
    ],
  },
  {
    run: () =>
      notify("CALIBRATION_REQUEST_REJECTED", {
        requestId: 5,
        actorUserId: "boss",
        reason: "motivo",
      }),
    emails: 1,
    rows: [
      {
        to: ["cust-1"],
        type: "CALIBRATION_REQUEST_REJECTED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Solicitação de calibração recusada",
        message: "Lab Acme recusou a solicitação #5. Motivo: motivo",
        relatedEntity: { entityType: "request", entityId: 5 },
        actionUrl: "/portal/requests/5",
      },
    ],
  },
  {
    run: () =>
      notify("CALIBRATION_REQUEST_CONVERTED", {
        requestId: 5,
        actorUserId: "boss",
        jobCodes: ["J1", "J2"],
      }),
    emails: 1,
    rows: [
      {
        to: ["cust-1"],
        type: "CALIBRATION_REQUEST_CONVERTED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Solicitação convertida em calibrações",
        message: "Lab Acme converteu a solicitação #5 em 2 calibrações.",
        relatedEntity: { entityType: "request", entityId: 5 },
        actionUrl: "/portal/requests/5",
      },
    ],
  },
  {
    run: () =>
      notify("CALIBRATION_REQUEST_CONVERTED", {
        requestId: 5,
        actorUserId: "boss",
        jobCodes: ["J1"],
      }),
    emails: 1,
    rows: [
      {
        to: ["cust-1"],
        type: "CALIBRATION_REQUEST_CONVERTED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Solicitação convertida em calibrações",
        message: "Lab Acme converteu a solicitação #5 em 1 calibração.",
        relatedEntity: { entityType: "request", entityId: 5 },
        actionUrl: "/portal/requests/5",
      },
    ],
  },
  {
    run: () => notify("VISIT_SCHEDULED", { visitId: 1, actorUserId: "tech-1" }),
    emails: 0,
    rows: [],
  },
  {
    run: () => notify("VISIT_SCHEDULED", { visitId: 1, actorUserId: "boss" }),
    emails: 0,
    rows: [
      {
        to: ["tech-1"],
        type: "VISIT_SCHEDULED",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Nova visita no local",
        message:
          "Nome agendou uma visita ao cliente ACME (30/06/2026) para você.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/dashboard/visits",
      },
    ],
  },
  {
    run: () => notify("VISIT_CONFIRMED", { visitId: 1, actorUserId: "cust-1" }),
    emails: 0,
    rows: [],
  },
  {
    run: () => notify("VISIT_CONFIRMED", { visitId: 1, actorUserId: "boss" }),
    emails: 1,
    rows: [
      {
        to: ["cust-1"],
        type: "VISIT_CONFIRMED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Visita no local confirmada",
        message:
          "Lab Acme confirmou a visita de calibração no local para 30/06/2026 com o técnico João.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/portal/requests/42",
      },
    ],
  },
  {
    run: () => notify("VISIT_RESCHEDULED", { visitId: 1, actorUserId: "boss" }),
    emails: 2,
    rows: [
      {
        to: ["tech-1"],
        type: "VISIT_RESCHEDULED",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Visita no local reagendada",
        message: "A visita ao cliente ACME foi reagendada para 30/06/2026.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/dashboard/visits",
      },
      {
        to: ["cust-1"],
        type: "VISIT_RESCHEDULED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Visita no local reagendada",
        message:
          "Lab Acme reagendou sua visita de calibração no local para 30/06/2026.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/portal/requests/42",
      },
    ],
  },
  {
    run: () =>
      notify("VISIT_RESCHEDULED", { visitId: 1, actorUserId: "tech-1" }),
    emails: 1,
    rows: [
      {
        to: ["cust-1"],
        type: "VISIT_RESCHEDULED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Visita no local reagendada",
        message:
          "Lab Acme reagendou sua visita de calibração no local para 30/06/2026.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/portal/requests/42",
      },
    ],
  },
  {
    run: () =>
      notify("VISIT_CANCELLED", {
        visitId: 1,
        actorUserId: "boss",
        reason: "  razão ",
      }),
    emails: 2,
    rows: [
      {
        to: ["tech-1"],
        type: "VISIT_CANCELLED",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Visita no local cancelada",
        message: "A visita ao cliente ACME foi cancelada. Motivo: razão",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/dashboard/visits",
      },
      {
        to: ["cust-1"],
        type: "VISIT_CANCELLED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Visita no local cancelada",
        message:
          "Lab Acme cancelou sua visita de calibração no local. Motivo: razão",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/portal/requests/42",
      },
    ],
  },
  {
    run: () => notify("VISIT_CANCELLED", { visitId: 1, actorUserId: "boss" }),
    emails: 2,
    rows: [
      {
        to: ["tech-1"],
        type: "VISIT_CANCELLED",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Visita no local cancelada",
        message: "A visita ao cliente ACME foi cancelada.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/dashboard/visits",
      },
      {
        to: ["cust-1"],
        type: "VISIT_CANCELLED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Visita no local cancelada",
        message: "Lab Acme cancelou sua visita de calibração no local.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/portal/requests/42",
      },
    ],
  },
  {
    run: () => notify("VISIT_REMINDER", { visitId: 1 }),
    emails: 2,
    rows: [
      {
        to: ["tech-1"],
        type: "VISIT_REMINDER",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Lembrete de visita no local",
        message: "Lembrete: visita ao cliente ACME em 30/06/2026.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/dashboard/visits",
      },
      {
        to: ["cust-1"],
        type: "VISIT_REMINDER",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Lembrete de visita no local",
        message:
          "Lembrete: Lab Acme fará a visita de calibração no local em 30/06/2026.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/portal/requests/42",
      },
    ],
  },
  {
    run: () =>
      notify("VISIT_CUSTOMER_CONFIRMED", { visitId: 1, actorUserId: "u1" }),
    emails: 0,
    rows: [
      {
        to: ["u2"],
        type: "VISIT_CUSTOMER_CONFIRMED",
        organizationId: "org-lab",
        priority: "MEDIUM",
        title: "Cliente confirmou presença na visita",
        message:
          "ACME confirmou que estará pronto para receber o técnico em 30/06/2026.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/dashboard/visits/1",
      },
    ],
  },
  {
    run: () =>
      notify("VISIT_RESCHEDULE_REQUESTED", { visitId: 1, actorUserId: "u1" }),
    emails: 1,
    rows: [
      {
        to: ["u2"],
        type: "VISIT_RESCHEDULE_REQUESTED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Cliente solicitou reagendamento de visita",
        message:
          "ACME solicitou o reagendamento da visita de 30/06/2026. Aceite ou recuse a solicitação.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/dashboard/visits/1",
      },
    ],
  },
  {
    run: () =>
      notify("VISIT_RESCHEDULE_DECLINED", {
        visitId: 1,
        actorUserId: "boss",
        reason: "motivo",
      }),
    emails: 1,
    rows: [
      {
        to: ["cust-1"],
        type: "VISIT_RESCHEDULE_DECLINED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Reagendamento não foi possível",
        message: "Lab Acme não pôde reagendar a visita de 30/06/2026: motivo",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/portal/assets?view=calendar",
      },
    ],
  },
  {
    run: () =>
      notify("VISIT_RESCHEDULE_DECLINED", { visitId: 1, actorUserId: "boss" }),
    emails: 1,
    rows: [
      {
        to: ["cust-1"],
        type: "VISIT_RESCHEDULE_DECLINED",
        organizationId: "org-lab",
        priority: "HIGH",
        title: "Reagendamento não foi possível",
        message:
          "Lab Acme não pôde reagendar a visita de 30/06/2026. A data original está mantida.",
        relatedEntity: { entityType: "visit", entityId: 1 },
        actionUrl: "/portal/assets?view=calendar",
      },
    ],
  },
  {
    run: () =>
      notify("VISIT_RESCHEDULE_DECLINED", {
        visitId: 1,
        actorUserId: "cust-1",
      }),
    emails: 0,
    rows: [],
  },
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  recorded.inserts.length = 0;
  recorded.emails.length = 0;
  recorded.nextId = 100;
});

describe("the recipe table", () => {
  it("has exactly one recipe per registry type", () => {
    expect(new Set(Object.keys(NOTIFICATION_RECIPES))).toEqual(
      new Set(NOTIFICATION_TYPES),
    );
  });
});

describe("notify", () => {
  it.each(CASES.map((testCase, index) => ({ ...testCase, index })))(
    "case  delivers the pinned rows and e-mails",
    async ({ run, rows, emails }) => {
      await run();

      const delivered = recorded.inserts.map((insert) => ({
        to: insert["recipientUserId"],
        type: insert["type"],
        organizationId: insert["organizationId"],
        priority: insert["priority"],
        title: textOf(insert)?.title,
        message: textOf(insert)?.message,
        relatedEntity: insert["relatedEntity"],
        actionUrl: insert["actionUrl"],
      }));
      const expected = rows.flatMap(({ to, ...rest }) =>
        to.map((recipient) => ({
          to: recipient,
          relatedEntity: undefined,
          actionUrl: undefined,
          ...rest,
        })),
      );
      expect(delivered).toEqual(expected);
      expect(recorded.emails).toHaveLength(emails);
    },
  );

  it("QA-042: stores the message key and its values, never a finished sentence", async () => {
    await notify("CALIBRATION_REQUEST_SUBMITTED", { requestId: 42 });

    expect(recorded.inserts.length).toBeGreaterThan(0);
    for (const insert of recorded.inserts) {
      expect(insert).not.toHaveProperty("title");
      expect(insert).not.toHaveProperty("message");
      expect(insert["content"]).toEqual({
        key: "request.submitted",
        customerName: "ACME",
        requestId: 42,
        itemCount: 2,
      });
    }
  });

  it("QA-042: dates travel as ISO days for the reader's locale to format", async () => {
    await notify("JOB_OVERDUE", { jobId: 7 });

    expect(recorded.inserts[0]?.["content"]).toEqual({
      key: "job.overdue",
      jobCode: "OS-100",
      daysOverdue: 20,
      dueDate: "2026-06-30",
    });
  });

  it("is what a notifyXxx wrapper calls", async () => {
    await notify("JOB_APPROVED", { jobId: 7, approvedByUserId: "boss" });
    const viaWrapper = [...recorded.inserts];
    recorded.inserts.length = 0;

    await notify("JOB_APPROVED", { jobId: 7, approvedByUserId: "boss" });

    expect(recorded.inserts).toEqual(viaWrapper);
    expect(viaWrapper).toHaveLength(1);
  });

  it("#416: an A2LA laboratory's expiring accreditation reads of A2LA and of the accreditation, not of the Cgcre seal", async () => {
    const originalSelect = fakeDb.select;
    fakeDb.select = (fields) =>
      fields && "accreditationBodyCode" in fields && !("street" in fields)
        ? queryResolvingTo([
            { accreditationBodyCode: "a2la", accreditationBody: null },
          ])
        : originalSelect(fields);
    try {
      await notify("ACCREDITATION_EXPIRING", {
        organizationId: "org-lab",
        context: { daysRemaining: 30, validUntil: day(30) },
      });
    } finally {
      fakeDb.select = originalSelect;
    }
    expect(recorded.inserts.map((insert) => textOf(insert)?.message)).toEqual([
      "A vigência da acreditação do laboratório (A2LA) termina em 30 dias (10/07/2026). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos sem a acreditação. Atualize a janela de vigência nas configurações após a renovação.",
      "A vigência da acreditação do laboratório (A2LA) termina em 30 dias (10/07/2026). Após o vencimento, certificados de métodos com escopo acreditado passam a ser emitidos sem a acreditação. Atualize a janela de vigência nas configurações após a renovação.",
    ]);
    for (const insert of recorded.inserts) {
      expect(String(textOf(insert)?.message)).not.toMatch(/Cgcre|selo/);
      expect(insert["content"]).toMatchObject({
        key: "accreditation.expiring",
        bodyName: "A2LA",
        usesSeal: false,
        daysRemaining: 30,
        validUntil: "2026-07-10",
      });
    }
  });

  it("a request the lab logged by phone or e-mail sends no customer-facing notice to the lab user who logged it", async () => {
    const originalSelect = fakeDb.select;
    fakeDb.select = (fields) =>
      fields && "channel" in fields
        ? queryResolvingTo([
            {
              id: 5,
              organizationId: "org-lab",
              submittedBy: "operator-1",
              channel: "phone",
              requestedDueDate: null,
              customerName: "ACME",
              labName: "Lab Acme",
              labTimeZone: "America/Sao_Paulo",
            },
          ])
        : originalSelect(fields);
    try {
      for (const type of [
        "CALIBRATION_REQUEST_UNDER_REVIEW",
        "CALIBRATION_REQUEST_APPROVED",
      ] as const) {
        await notify(type, { requestId: 5, actorUserId: "boss" });
      }
    } finally {
      fakeDb.select = originalSelect;
    }
    expect(recorded.inserts).toEqual([]);
    expect(recorded.emails).toEqual([]);
  });

  it("delivers rows one at a time: the second recipient is read after the first was sent", async () => {
    const order: string[] = [];
    const originalSelect = fakeDb.select;
    fakeDb.select = (fields) => {
      order.push(fields ? Object.keys(fields).join(",") : "preferences");
      return originalSelect(fields);
    };
    try {
      await notify("VISIT_RESCHEDULED", { visitId: 1, actorUserId: "boss" });
    } finally {
      fakeDb.select = originalSelect;
    }
    const brandRead = order.findIndex((query) =>
      query.startsWith("name,logo,"),
    );
    expect(order.slice(brandRead - 3, brandRead)).toEqual([
      "preferences",
      "timeZone,certificateLanguage,country",
      "email,name,locale",
    ]);
  });
});
