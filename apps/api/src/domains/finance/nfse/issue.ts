import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  billingDocumentItem,
  calibrationJob,
  customer,
  financialAuditLog,
  jobCommercialSnapshot,
  nfseDocument,
  nfseDocumentLine,
  nfseFiscalProfile,
  serviceFiscalCode,
} from "@calibra-facil/db/schema";
import {
  DPS_PROBLEM_MESSAGES,
  buildSignedDps,
  customerRegistration,
  dpsIdOf,
  findDpsProblems,
  findMunicipalityByCode,
  findMunicipalityByName,
  parseDpsReadingSwitch,
  planNfse,
  resolveDpsReadings,
  verifyDpsSignature,
  type DpsInput,
  type DpsReadings,
  type Municipality,
  type NfseCredential,
  type NfseServiceCodes,
  type PlannedNfse,
} from "@calibra-facil/nfse";
import {
  NFSE_IBSCBS_GAP_LABELS,
  NFSE_IBSCBS_REQUIRED_FROM,
  NFSE_SERVICE_PLACES,
  NfseDpsDraftSchema,
  nfseCompetenceRequiresIbsCbs,
  nfseIbsCbsAddsToTotal,
  nfseIbsCbsGaps,
  nfseIbsCbsOperationFor,
  type NfseDpsDraft,
  type NfseIbsCbsGap,
  type NfseServicePlace,
  type PrepareNfseInput,
} from "@calibra-facil/schemas";
import { NFSE_DOCUMENT_MACHINE } from "@calibra-facil/schemas/machines";
import { calendarDateFromKey } from "@calibra-facil/shared/calendar-date";
import { normalizeCnpj } from "@calibra-facil/shared/cnpj";
import { subdivisionShort } from "@calibra-facil/shared/country";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { isUniqueViolation } from "../../../lib/db-errors";
import { conflict, notFound, unprocessable } from "../../../lib/domain-errors";
import type { OrgContext } from "../../../lib/org-context";
import type { MemberData } from "../../../middleware/permission";
import {
  requireDocumentInUnitScope,
  requireLabDocument,
} from "../billing-document-access";
import {
  hasLiveLinkedNfse,
  requireIssuedBillingDocument,
  toNfseDocumentDto,
} from "./documents";
import { loadNfseSettings, type NfseSettingsView } from "./fiscal-settings";
import {
  erpIssuesNotesMessage,
  loadErpIssuingNotes,
  type ErpIssuingNotes,
} from "./erp-issuing";
import { lockBillingDocument, nfseOfBillingDocument } from "./guards";
import { readCustomerTaxId } from "../../../lib/party-identifiers";

export type IssueBlocker = { code: string; message: string };

export type NfseDpsReadingEnv = {
  NFSE_DPS_SIMPLES_FIELDS?: string;
  NFSE_DPS_EMPTY_IBSCBS_GROUP?: string;
};

function dpsReadingsAt(env: NfseDpsReadingEnv, issuedAt: Date): DpsReadings {
  return resolveDpsReadings({
    issuedAt,
    simplesFields: parseDpsReadingSwitch(env.NFSE_DPS_SIMPLES_FIELDS),
    emptyClassGroup: parseDpsReadingSwitch(env.NFSE_DPS_EMPTY_IBSCBS_GROUP),
  });
}

function brasiliaDay(instant: Date): string {
  return new Date(instant.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}

function ibsCbsSettingsIncomplete(gaps: NfseIbsCbsGap[]): IssueBlocker {
  const missing = gaps.map((gap) => NFSE_IBSCBS_GAP_LABELS[gap]).join("; ");
  return {
    code: "ibscbs_settings_incomplete",
    message: `A partir da data de competência 01/01/2027, a NFS-e precisa declarar IBS e CBS. Complete as configurações de IBS e CBS em Configurações → NFS-e (falta ${missing}), ou emita esta nota pelo Emissor Nacional e depois use "Vincular NFS-e" neste documento.`,
  };
}

type IssueLine = {
  itemId: number;
  description: string;
  quantity: number;
  totalCents: number;
  isMaterial: boolean;
  held: boolean;
  codes: NfseServiceCodes | null;
};

type IssueContext = {
  document: Awaited<ReturnType<typeof requireLabDocument>>;
  settings: NfseSettingsView;
  lines: IssueLine[];
  customer: {
    name: string;
    taxId: string | null;
    email: string | null;
    address: {
      cep: string | null;
      street: string | null;
      number: string | null;
      complement: string | null;
      neighbourhood: string | null;
      municipality: Municipality | null;
    };
  };
  hasLinkedNote: boolean;
  hasSubstitutedNote: boolean;
  erpIssuingNotes: ErpIssuingNotes | null;
};

function textOrNull(value: string | null | undefined): string | null {
  const text = (value ?? "").trim();
  return text === "" ? null : text;
}

async function loadIssueContext(
  o: OrgDb,
  member: MemberData,
  billingDocumentId: number,
): Promise<IssueContext> {
  const organizationId = member.organizationId;
  const document = await requireLabDocument(o, member, billingDocumentId);
  requireIssuedBillingDocument(document);
  const settings = await loadNfseSettings(o, organizationId, document.unitId);

  const items = await o
    .select({
      id: billingDocumentItem.id,
      description: billingDocumentItem.description,
      quantity: billingDocumentItem.quantity,
      totalCents: billingDocumentItem.totalCents,
      materialId: billingDocumentItem.materialId,
      snapshotServiceId: jobCommercialSnapshot.serviceId,
      jobServiceId: calibrationJob.serviceId,
    })
    .from(billingDocumentItem)
    .leftJoin(
      jobCommercialSnapshot,
      and(
        eq(
          jobCommercialSnapshot.id,
          billingDocumentItem.jobCommercialSnapshotId,
        ),
        eq(jobCommercialSnapshot.organizationId, organizationId),
      ),
    )
    .leftJoin(
      calibrationJob,
      and(
        eq(calibrationJob.id, billingDocumentItem.jobId),
        eq(calibrationJob.organizationId, organizationId),
      ),
    )
    .where(
      and(
        eq(billingDocumentItem.organizationId, organizationId),
        eq(billingDocumentItem.documentId, document.id),
      ),
    )
    .orderBy(asc(billingDocumentItem.sortOrder), asc(billingDocumentItem.id));

  const fallbackServiceId = settings.profile?.fallbackServiceId ?? null;
  const serviceIds = [
    ...new Set(
      [
        ...items.map((item) => item.snapshotServiceId ?? item.jobServiceId),
        fallbackServiceId,
      ].filter((id): id is number => id !== null && id !== undefined),
    ),
  ];
  const codeRows =
    serviceIds.length === 0
      ? []
      : await o
          .select({
            serviceId: serviceFiscalCode.serviceId,
            nationalTaxCode: serviceFiscalCode.nationalTaxCode,
            municipalTaxCode: serviceFiscalCode.municipalTaxCode,
            nbsCode: serviceFiscalCode.nbsCode,
            issRateBps: serviceFiscalCode.issRateBps,
            issRetention: serviceFiscalCode.issRetention,
            simplesActivityCode: serviceFiscalCode.simplesActivityCode,
            ibsCbsOperationAtLab: serviceFiscalCode.ibsCbsOperationAtLab,
            ibsCbsOperationOnSite: serviceFiscalCode.ibsCbsOperationOnSite,
            ibsCbsCst: serviceFiscalCode.ibsCbsCst,
            ibsCbsClassCode: serviceFiscalCode.ibsCbsClassCode,
          })
          .from(serviceFiscalCode)
          .where(
            and(
              eq(serviceFiscalCode.organizationId, organizationId),
              inArray(serviceFiscalCode.serviceId, serviceIds),
            ),
          );
  const codesByService = new Map<number, NfseServiceCodes>(
    codeRows.map((row) => [
      row.serviceId,
      {
        nationalTaxCode: row.nationalTaxCode,
        municipalTaxCode: row.municipalTaxCode,
        nbsCode: row.nbsCode,
        issRateBps: row.issRateBps,
        issRetention: row.issRetention,
        simplesActivityCode: row.simplesActivityCode,
        ibsCbsOperationAtLab: row.ibsCbsOperationAtLab,
        ibsCbsOperationOnSite: row.ibsCbsOperationOnSite,
        ibsCbsCst: row.ibsCbsCst,
        ibsCbsClassCode: row.ibsCbsClassCode,
      },
    ]),
  );
  const fallbackCodes =
    fallbackServiceId === null
      ? null
      : (codesByService.get(fallbackServiceId) ?? null);

  const itemIds = items.map((item) => item.id);
  const heldRows =
    itemIds.length === 0
      ? []
      : await o
          .select({ itemId: nfseDocumentLine.billingDocumentItemId })
          .from(nfseDocumentLine)
          .where(
            and(
              eq(nfseDocumentLine.organizationId, organizationId),
              inArray(nfseDocumentLine.billingDocumentItemId, itemIds),
              isNull(nfseDocumentLine.releasedAt),
            ),
          );
  const held = new Set(heldRows.map((row) => row.itemId));

  const lines = items.map((item): IssueLine => {
    const serviceId = item.snapshotServiceId ?? item.jobServiceId;
    return {
      itemId: item.id,
      description: item.description,
      quantity: item.quantity,
      totalCents: item.totalCents,
      isMaterial: item.materialId !== null,
      held: held.has(item.id),
      codes:
        serviceId === null || serviceId === undefined
          ? fallbackCodes
          : (codesByService.get(serviceId) ?? null),
    };
  });

  const [billed] = await o
    .select({
      name: customer.name,
      email: customer.email,
      address: customer.address,
    })
    .from(customer)
    .where(
      and(
        eq(customer.id, document.customerId),
        eq(customer.labOrganizationId, organizationId),
      ),
    )
    .limit(1);

  return {
    document,
    settings,
    lines,
    customer: {
      name: billed?.name ?? "",
      taxId: billed ? await readCustomerTaxId(o, document.customerId) : null,
      email: textOrNull(billed?.email),
      address: {
        cep: textOrNull(billed?.address?.postalCode),
        street: textOrNull(billed?.address?.street),
        number: textOrNull(billed?.address?.number),
        complement: textOrNull(billed?.address?.complement),
        neighbourhood: textOrNull(billed?.address?.locality),
        municipality: findMunicipalityByName(
          billed?.address?.city,
          billed?.address?.subdivision
            ? subdivisionShort(billed.address.subdivision)
            : null,
        ),
      },
    },
    hasLinkedNote: await hasLiveLinkedNfse(o, organizationId, document.id),
    hasSubstitutedNote: (
      await nfseOfBillingDocument(o, organizationId, document.id)
    ).some((record) => record.status === "SUBSTITUTED"),
    erpIssuingNotes: settings.erpIssuingNotes,
  };
}

function municipalityLabel(municipality: Municipality | null): string | null {
  return municipality ? `${municipality.name}/${municipality.state}` : null;
}

function draftAddress(
  context: IssueContext,
): NfseDpsDraft["customer"]["address"] {
  const { address } = context.customer;
  if (
    !address.municipality ||
    !address.cep ||
    !address.street ||
    !address.number ||
    !address.neighbourhood
  ) {
    return null;
  }
  return {
    municipalityCode: address.municipality.code,
    municipalityName: municipalityLabel(address.municipality),
    cep: address.cep,
    street: address.street,
    number: address.number,
    complement: address.complement,
    neighbourhood: address.neighbourhood,
  };
}

type Evaluation = {
  environment: NfseDpsDraft["environment"] | null;
  blockers: IssueBlocker[];
  drafts: Array<{ note: PlannedNfse; draft: NfseDpsDraft }>;
  ibsCbsGaps: Record<NfseServicePlace, NfseIbsCbsGap[]>;
};

function gapsOf(
  context: IssueContext,
  notes: PlannedNfse[],
  servicePlace: NfseServicePlace,
  readings: DpsReadings,
  declaresGroup: boolean,
): NfseIbsCbsGap[] {
  const profile = context.settings.profile;
  if (!profile) return [];
  const found = new Set<NfseIbsCbsGap>();
  for (const note of notes) {
    for (const gap of nfseIbsCbsGaps({
      simplesOption: profile.simplesOption,
      ibsCbsSimplesRegime: profile.ibsCbsSimplesRegime,
      codes: note.codes,
      servicePlace,
      declaresGroup,
      declaresSimplesFields: readings.simplesFields,
    })) {
      found.add(gap);
    }
  }
  return [...found];
}

function evaluateIssue(
  context: IssueContext,
  input: Pick<PrepareNfseInput, "servicePlace" | "competenceDate"> | null,
  now: Date,
  readings: DpsReadings,
): Evaluation {
  const { settings, document } = context;
  const { profile, emitter } = settings;
  const blockers: IssueBlocker[] = settings.blockers.map((blocker) => ({
    code: blocker.code,
    message: blocker.message,
  }));
  const environment = profile?.environment ?? null;

  if (profile?.environment === "production" && !profile.productionEnabledAt) {
    blockers.push({
      code: "production_not_enabled",
      message:
        "A unidade está em produção sem a confirmação de um administrador. Confirme o ambiente em Configurações → NFS-e.",
    });
  }
  if (profile?.simplesOption === "not_optant") {
    blockers.push({
      code: "provider_not_in_simples",
      message: DPS_PROBLEM_MESSAGES.provider_not_in_simples,
    });
  }
  if (document.currency !== "BRL") {
    blockers.push({
      code: "currency_not_brl",
      message:
        "A NFS-e é emitida em reais e este documento está em outra moeda. A conversão é uma decisão fiscal do contador: emita pelo emissor nacional e vincule a nota.",
    });
  }
  if (context.erpIssuingNotes) {
    blockers.push({
      code: "erp_issues_notes",
      message: erpIssuesNotesMessage(context.erpIssuingNotes),
    });
  }
  if (context.hasSubstitutedNote) {
    blockers.push({
      code: "substitute_not_linked",
      message:
        "Uma NFS-e deste documento foi substituída por outra, que já cobre o serviço. Vincule a nota substituta a este documento; emitir uma nova geraria uma terceira nota.",
    });
  }
  if (context.hasLinkedNote) {
    blockers.push({
      code: "already_linked",
      message:
        "Este documento já tem uma NFS-e vinculada, emitida fora do sistema. Desvincule-a antes de emitir outra por aqui.",
    });
  }
  if (!customerRegistration(context.customer.taxId)) {
    blockers.push({
      code: "customer_tax_id_invalid",
      message: `${DPS_PROBLEM_MESSAGES.customer_tax_id_invalid} Corrija o cadastro do cliente.`,
    });
  }

  const plan = planNfse({
    lines: context.lines,
    documentDiscountCents: document.discountCents,
    documentTotalCents: document.totalCents,
    reference: document.documentNumber
      ? `Ref. documento ${document.documentNumber}`
      : null,
  });
  if (!plan.ok) {
    blockers.push(
      ...plan.blockers.map((blocker) => ({
        code: blocker.code,
        message: blocker.message,
      })),
    );
  }
  const planned = plan.ok ? plan.notes : [];
  const ibsCbsGaps = {
    provider: gapsOf(context, planned, "provider", readings, true),
    customer: gapsOf(context, planned, "customer", readings, true),
  } satisfies Record<NfseServicePlace, NfseIbsCbsGap[]>;
  const releaseGaps = new Set(
    NFSE_SERVICE_PLACES.flatMap((place) =>
      gapsOf(context, planned, place, readings, false),
    ),
  );
  if (releaseGaps.has("simples_regime")) {
    blockers.push({
      code: "ibscbs_simples_regime_missing",
      message: DPS_PROBLEM_MESSAGES.ibscbs_simples_regime_missing,
    });
  }
  if (releaseGaps.has("simples_activity")) {
    blockers.push({
      code: "simples_activity_missing",
      message: DPS_PROBLEM_MESSAGES.simples_activity_missing,
    });
  }

  const drafts: Evaluation["drafts"] = [];
  if (input && plan.ok && profile && emitter?.cnpj && blockers.length === 0) {
    const providerMunicipality = findMunicipalityByCode(
      profile.municipalityCode,
    );
    const place =
      input.servicePlace === "provider"
        ? providerMunicipality
        : context.customer.address.municipality;
    if (!place) {
      blockers.push({
        code: "place_municipality_unknown",
        message:
          input.servicePlace === "customer"
            ? "O município do cliente não foi reconhecido: confira a cidade e a UF no cadastro do cliente, que precisam ser as da tabela do IBGE."
            : DPS_PROBLEM_MESSAGES.provider_municipality_unknown,
      });
    } else if (
      nfseCompetenceRequiresIbsCbs(input.competenceDate) &&
      input.competenceDate <= brasiliaDay(now) &&
      ibsCbsGaps[input.servicePlace].length > 0
    ) {
      blockers.push(ibsCbsSettingsIncomplete(ibsCbsGaps[input.servicePlace]));
    } else {
      for (const note of plan.notes) {
        const operationCode = nfseIbsCbsOperationFor(
          note.codes,
          input.servicePlace,
        );
        const declaresGroup =
          nfseCompetenceRequiresIbsCbs(input.competenceDate) &&
          operationCode !== null &&
          note.codes.ibsCbsCst !== null &&
          note.codes.ibsCbsClassCode !== null;
        const draft: NfseDpsDraft = {
          environment: profile.environment,
          competenceDate: input.competenceDate,
          servicePlace: input.servicePlace,
          provider: {
            cnpj: normalizeCnpj(emitter.cnpj),
            legalName: emitter.legalName,
            municipalityCode: profile.municipalityCode,
            municipalityName: municipalityLabel(providerMunicipality),
            municipalRegistration: textOrNull(profile.municipalRegistration),
            simplesOption: profile.simplesOption,
            simplesTaxRegime: profile.simplesTaxRegime,
            ibsCbsSimplesRegime:
              profile.simplesOption === "me_epp"
                ? profile.ibsCbsSimplesRegime
                : null,
            specialTaxRegime: profile.specialTaxRegime,
            phone: textOrNull(emitter.phone),
            email: textOrNull(emitter.email),
          },
          customer: {
            taxId: context.customer.taxId ?? "",
            name: context.customer.name,
            address: draftAddress(context),
            email: context.customer.email,
          },
          service: {
            placeMunicipalityCode: place.code,
            placeMunicipalityName: municipalityLabel(place),
            nationalTaxCode: note.codes.nationalTaxCode,
            municipalTaxCode: note.codes.municipalTaxCode,
            nbsCode: note.codes.nbsCode,
            simplesActivityCode:
              profile.simplesOption === "me_epp"
                ? note.codes.simplesActivityCode
                : null,
            description: note.description,
          },
          amounts: {
            serviceCents: note.serviceCents,
            unconditionalDiscountCents: note.unconditionalDiscountCents,
          },
          iss: {
            retention: note.codes.issRetention,
            rateBps: note.codes.issRateBps,
          },
          approximateTaxBps: profile.approximateTaxBps,
          ibsCbs:
            declaresGroup &&
            operationCode !== null &&
            note.codes.ibsCbsCst !== null &&
            note.codes.ibsCbsClassCode !== null
              ? {
                  operationCode,
                  cst: note.codes.ibsCbsCst,
                  classCode: note.codes.ibsCbsClassCode,
                }
              : null,
        };
        const problems = findDpsProblems(
          dpsInputFromDraft(draft, {
            issuedAt: now,
            series: profile.dpsSeries,
            number: 1,
            readings,
          }),
        );
        for (const problem of problems) {
          if (blockers.some((blocker) => blocker.code === problem)) continue;
          blockers.push({
            code: problem,
            message: DPS_PROBLEM_MESSAGES[problem],
          });
        }
        drafts.push({ note, draft });
      }
    }
  }

  return {
    environment,
    blockers,
    drafts: blockers.length > 0 ? [] : drafts,
    ibsCbsGaps,
  };
}

function dpsInputFromDraft(
  draft: NfseDpsDraft,
  assigned: {
    issuedAt: Date;
    series: number;
    number: number;
    readings: DpsReadings;
  },
): DpsInput {
  return {
    environment: draft.environment,
    issuedAt: assigned.issuedAt,
    series: assigned.series,
    number: assigned.number,
    competenceDate: draft.competenceDate,
    provider: draft.provider,
    customer: draft.customer,
    service: draft.service,
    amounts: draft.amounts,
    iss: draft.iss,
    approximateTaxBps: draft.approximateTaxBps,
    ibsCbs: draft.ibsCbs,
    readings: assigned.readings,
  };
}

function draftAddsIbsCbsToTotal(draft: NfseDpsDraft): boolean {
  return (
    draft.ibsCbs !== null &&
    draft.provider.simplesOption === "me_epp" &&
    nfseIbsCbsAddsToTotal(draft.provider.ibsCbsSimplesRegime)
  );
}

function dpsNumberTaken(series: number, number: number) {
  return conflict(
    "nfse_dps_number_taken",
    `A série ${series}, número ${number}, já foi usada por outra declaração deste CNPJ neste laboratório (outra unidade com o mesmo CNPJ e município, ou uma série usada antes). Nada foi enviado. Em Configurações → NFS-e, escolha para esta unidade uma série que nenhuma outra usa, ou avance o próximo número, e confirme de novo.`,
  );
}

function cannotIssue(blockers: IssueBlocker[]) {
  return unprocessable(
    "nfse_cannot_issue",
    blockers.map((blocker) => blocker.message).join(" "),
    { details: { blockers } },
  );
}

export async function checkNfseIssue(
  o: OrgDb,
  member: MemberData,
  billingDocumentId: number,
  now = new Date(),
  env: NfseDpsReadingEnv = {},
) {
  const context = await loadIssueContext(o, member, billingDocumentId);
  const evaluation = evaluateIssue(context, null, now, dpsReadingsAt(env, now));
  const profile = context.settings.profile;
  const plan = planNfse({
    lines: context.lines,
    documentDiscountCents: context.document.discountCents,
    documentTotalCents: context.document.totalCents,
  });
  return {
    canIssue: evaluation.blockers.length === 0,
    environment: evaluation.environment,
    noteCount: plan.ok ? plan.notes.length : 0,
    blockers: evaluation.blockers,
    ibsCbs: {
      requiredFrom: NFSE_IBSCBS_REQUIRED_FROM,
      gapsAtLab: evaluation.ibsCbsGaps.provider,
      gapsOnSite: evaluation.ibsCbsGaps.customer,
      addsToTotal:
        profile?.simplesOption === "me_epp" &&
        nfseIbsCbsAddsToTotal(profile.ibsCbsSimplesRegime),
    },
    erpIssuingNotes: context.erpIssuingNotes,
  };
}

export async function prepareNfseDrafts(
  ctx: Pick<OrgContext, "o" | "org" | "actor">,
  member: MemberData,
  input: PrepareNfseInput,
  now = new Date(),
  env: NfseDpsReadingEnv = {},
) {
  await lockBillingDocument(ctx.o, ctx.org, input.billingDocumentId);
  const context = await loadIssueContext(
    ctx.o,
    member,
    input.billingDocumentId,
  );
  const evaluation = evaluateIssue(
    context,
    input,
    now,
    dpsReadingsAt(env, now),
  );
  if (evaluation.blockers.length > 0) throw cannotIssue(evaluation.blockers);

  const status = NFSE_DOCUMENT_MACHINE.requireTransition(
    null,
    "prepare",
    "DRAFT",
  );
  const created = [];
  for (const { note, draft } of evaluation.drafts) {
    const [row] = await ctx.o
      .insert(nfseDocument)
      .values({
        organizationId: ctx.org,
        unitId: context.document.unitId,
        billingDocumentId: context.document.id,
        source: "issued",
        status,
        environment: draft.environment,
        competenceDate: calendarDateFromKey(draft.competenceDate),
        nationalTaxCode: draft.service.nationalTaxCode,
        description: draft.service.description,
        serviceAmountCents: draft.amounts.serviceCents,
        netAmountCents:
          draft.amounts.serviceCents - draft.amounts.unconditionalDiscountCents,
        customerTaxId:
          customerRegistration(draft.customer.taxId)?.value ?? null,
        customerName: draft.customer.name,
        dpsDraft: draft,
        createdBy: ctx.actor.userId,
      })
      .returning();
    if (!row) throw new Error("nfse_document insert failed");
    const lines = note.lines.map((line) => ({
      organizationId: ctx.org,
      nfseDocumentId: row.id,
      billingDocumentItemId: line.itemId,
      amountCents: line.amountCents,
    }));
    try {
      await ctx.o.insert(nfseDocumentLine).values(lines);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict(
          "nfse_line_already_invoiced",
          "Uma das linhas deste documento acaba de receber uma NFS-e. Recarregue a página.",
        );
      }
      throw error;
    }
    await ctx.o.insert(financialAuditLog).values({
      organizationId: ctx.org,
      entityType: "nfse_document",
      entityId: String(row.id),
      action: "nfse.prepared",
      changes: {
        billingDocumentId: row.billingDocumentId,
        environment: draft.environment,
        nationalTaxCode: draft.service.nationalTaxCode,
        serviceAmountCents: draft.amounts.serviceCents,
        billingDocumentItemIds: note.lines.map((line) => line.itemId),
        ibsCbs: draft.ibsCbs,
      },
      performedBy: ctx.actor.userId,
    });
    created.push(
      toNfseDocumentDto(
        row,
        note.lines.map((line) => ({
          billingDocumentItemId: line.itemId,
          amountCents: line.amountCents,
        })),
      ),
    );
  }
  return created;
}

async function linesOfRecord(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  nfseDocumentId: number,
) {
  return o
    .select({
      billingDocumentItemId: nfseDocumentLine.billingDocumentItemId,
      amountCents: nfseDocumentLine.amountCents,
    })
    .from(nfseDocumentLine)
    .where(
      and(
        eq(nfseDocumentLine.organizationId, organizationId),
        eq(nfseDocumentLine.nfseDocumentId, nfseDocumentId),
      ),
    );
}

async function lockRecord(
  ctx: Pick<OrgContext, "o" | "org">,
  member: MemberData,
  id: number,
) {
  const [row] = await ctx.o
    .select()
    .from(nfseDocument)
    .where(
      and(eq(nfseDocument.id, id), eq(nfseDocument.organizationId, ctx.org)),
    )
    .limit(1)
    .for("update");
  if (!row) throw notFound("nfse_document_not_found", "NFS-e não encontrada");
  requireDocumentInUnitScope(member, row.unitId);
  return row;
}

export async function confirmNfseDraft(
  ctx: Pick<OrgContext, "o" | "org" | "actor" | "emit">,
  member: MemberData,
  id: number,
  openCredential: (unitId: number) => Promise<NfseCredential>,
  now = new Date(),
  options: { acceptIbsCbsOnTop?: boolean; env?: NfseDpsReadingEnv } = {},
) {
  const [target] = await ctx.o
    .select({ billingDocumentId: nfseDocument.billingDocumentId })
    .from(nfseDocument)
    .where(
      and(eq(nfseDocument.id, id), eq(nfseDocument.organizationId, ctx.org)),
    )
    .limit(1);
  if (!target) {
    throw notFound("nfse_document_not_found", "NFS-e não encontrada");
  }
  const locked = await lockBillingDocument(
    ctx.o,
    ctx.org,
    target.billingDocumentId,
  );
  const row = await lockRecord(ctx, member, id);
  if (row.status !== "DRAFT") {
    throw conflict(
      "nfse_not_draft",
      "Esta NFS-e já foi confirmada; ela não é mais um rascunho.",
    );
  }
  if (!locked) {
    throw notFound("billing_document_not_found", "Documento nao encontrado");
  }
  requireIssuedBillingDocument(locked);
  if (locked.currency !== "BRL") {
    throw conflict(
      "nfse_draft_stale",
      "O documento de cobrança não está em reais. Descarte este rascunho.",
    );
  }
  if (await hasLiveLinkedNfse(ctx.o, ctx.org, row.billingDocumentId)) {
    throw conflict(
      "nfse_already_linked",
      "Este documento recebeu uma NFS-e vinculada, emitida fora do sistema, depois que este rascunho foi preparado. Enviar este rascunho geraria uma segunda nota: descarte-o.",
    );
  }
  const erp = await loadErpIssuingNotes(ctx.o, ctx.org, locked.unitId);
  if (erp) {
    throw unprocessable("nfse_cannot_issue", erpIssuesNotesMessage(erp));
  }
  const parsed = NfseDpsDraftSchema.safeParse(row.dpsDraft);
  if (!parsed.success) {
    throw conflict(
      "nfse_draft_stale",
      "Este rascunho não pode mais ser enviado. Descarte-o e prepare a NFS-e de novo.",
    );
  }
  const draft = parsed.data;
  const onTop = draftAddsIbsCbsToTotal(draft);
  if (onTop && options.acceptIbsCbsOnTop !== true) {
    throw unprocessable(
      "nfse_ibscbs_on_top_not_accepted",
      "Nesta nota o IBS e a CBS são pagos fora do Simples Nacional e somam-se ao valor cobrado: o total da nota será maior que o documento de cobrança. Confirme que é isso mesmo antes de enviar; a cobrança não é alterada pelo sistema.",
    );
  }

  const document = await requireLabDocument(
    ctx.o,
    member,
    row.billingDocumentId,
  );
  requireIssuedBillingDocument(document);

  const [profile] = await ctx.o
    .select()
    .from(nfseFiscalProfile)
    .where(
      and(
        eq(nfseFiscalProfile.organizationId, ctx.org),
        eq(nfseFiscalProfile.unitId, row.unitId),
      ),
    )
    .limit(1)
    .for("update");
  if (!profile) {
    throw conflict(
      "nfse_settings_incomplete",
      "As configurações da NFS-e desta unidade não existem mais.",
    );
  }
  if (profile.environment !== draft.environment) {
    throw conflict(
      "nfse_draft_stale",
      "O ambiente da NFS-e mudou depois que este rascunho foi preparado. Descarte-o e prepare a nota de novo.",
    );
  }
  if (profile.environment === "production" && !profile.productionEnabledAt) {
    throw conflict(
      "nfse_production_not_confirmed",
      "A unidade está em produção sem a confirmação de um administrador. Confirme o ambiente em Configurações → NFS-e.",
    );
  }

  const credential = await openCredential(row.unitId);
  const dpsInput = dpsInputFromDraft(draft, {
    issuedAt: now,
    series: profile.dpsSeries,
    number: profile.nextDpsNumber,
    readings: dpsReadingsAt(options.env ?? {}, now),
  });
  const problems = findDpsProblems(dpsInput);
  if (problems.length > 0) {
    throw unprocessable(
      "nfse_cannot_issue",
      problems.map((problem) => DPS_PROBLEM_MESSAGES[problem]).join(" "),
    );
  }
  const dpsId = dpsIdOf({
    municipalityCode: draft.provider.municipalityCode,
    providerCnpj: draft.provider.cnpj,
    series: profile.dpsSeries,
    number: profile.nextDpsNumber,
  });
  const [taken] = await ctx.o
    .select({ id: nfseDocument.id })
    .from(nfseDocument)
    .where(
      and(
        eq(nfseDocument.organizationId, ctx.org),
        eq(nfseDocument.dpsId, dpsId),
      ),
    )
    .limit(1);
  if (taken) throw dpsNumberTaken(profile.dpsSeries, profile.nextDpsNumber);
  const signed = buildSignedDps(dpsInput, credential);
  if (!verifyDpsSignature(signed.xml)) {
    throw new Error("The signed DPS does not verify against its certificate");
  }

  await ctx.o
    .update(nfseFiscalProfile)
    .set({ nextDpsNumber: profile.nextDpsNumber + 1 })
    .where(
      and(
        eq(nfseFiscalProfile.id, profile.id),
        eq(nfseFiscalProfile.organizationId, ctx.org),
      ),
    );

  const status = NFSE_DOCUMENT_MACHINE.requireTransition(
    row.status,
    "send",
    "SENT",
  );
  let sent: typeof nfseDocument.$inferSelect | undefined;
  try {
    [sent] = await ctx.o
      .update(nfseDocument)
      .set({
        status,
        dpsSeries: profile.dpsSeries,
        dpsNumber: profile.nextDpsNumber,
        dpsId: signed.dpsId,
        dpsXml: signed.xml,
        sentBy: ctx.actor.userId,
        sentAt: now,
        lastError: null,
      })
      .where(
        and(
          eq(nfseDocument.id, row.id),
          eq(nfseDocument.organizationId, ctx.org),
          eq(nfseDocument.status, "DRAFT"),
        ),
      )
      .returning();
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw dpsNumberTaken(profile.dpsSeries, profile.nextDpsNumber);
    }
    throw error;
  }
  if (!sent) {
    throw conflict(
      "nfse_not_draft",
      "Esta NFS-e já foi confirmada; ela não é mais um rascunho.",
    );
  }

  await ctx.o.insert(financialAuditLog).values({
    organizationId: ctx.org,
    entityType: "nfse_document",
    entityId: String(row.id),
    action: "nfse.sent",
    changes: {
      billingDocumentId: row.billingDocumentId,
      environment: draft.environment,
      dpsId: signed.dpsId,
      dpsSeries: profile.dpsSeries,
      dpsNumber: profile.nextDpsNumber,
      serviceAmountCents: draft.amounts.serviceCents,
      ...(onTop ? { ibsCbsOnTopAccepted: true } : {}),
    },
    performedBy: ctx.actor.userId,
  });
  await ctx.emit({
    type: "NFSE_ISSUE",
    nfseDocumentId: row.id,
    organizationId: ctx.org,
    userId: ctx.actor.userId,
  });

  return toNfseDocumentDto(sent, await linesOfRecord(ctx.o, ctx.org, row.id));
}

export async function resendNfse(
  ctx: Pick<OrgContext, "o" | "org" | "actor" | "emit">,
  member: MemberData,
  id: number,
) {
  const row = await lockRecord(ctx, member, id);
  if (row.status !== "SENT") {
    throw conflict(
      "nfse_not_sent",
      "Só uma NFS-e que aguarda o sistema nacional pode ser reenviada.",
    );
  }
  await ctx.o.insert(financialAuditLog).values({
    organizationId: ctx.org,
    entityType: "nfse_document",
    entityId: String(row.id),
    action: "nfse.resent",
    changes: { dpsId: row.dpsId, sendAttempts: row.sendAttempts },
    performedBy: ctx.actor.userId,
  });
  await ctx.emit({
    type: "NFSE_ISSUE",
    nfseDocumentId: row.id,
    organizationId: ctx.org,
    userId: ctx.actor.userId,
  });
  return toNfseDocumentDto(row, await linesOfRecord(ctx.o, ctx.org, row.id));
}
