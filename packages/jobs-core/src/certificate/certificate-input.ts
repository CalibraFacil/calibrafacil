import {
  assembleCertificateJobData,
  buildCertificateInput,
  certificateInputSha256,
  freezeIdentifiers,
  freezeSignatory,
  freezeSigning,
  imageDataUrl,
  pickSignatoryRecord,
  postalAddressOf,
  brazilianCnpjDisplay,
  brazilianPrintAddress,
  primaryIdentifierDisplay,
  withBrazilianPrintKeys,
  resolveCalibratingBody,
  type CertificateInput,
  type CertificateJobData,
  type CertificateJobSource,
  type FrozenIdentifier,
  type FrozenSigning,
} from "@calibra-facil/certificate-data";
import type { CertificateLayoutGap } from "@calibra-facil/contracts/certificate-render-failure";
import type { CoverageFactorOf } from "@calibra-facil/shared/decimal";
import {
  buildCertificateLayoutData,
  certificateResultGaps,
  frozenLayoutOptions,
} from "./layout-data";
import { withStatedCoverage } from "./stated-coverage";
import { resolveCertificateLanguage } from "@calibra-facil/shared/certificate-language";
import type { CertificateLanguage } from "@calibra-facil/shared/certificate-language";
import { getLogoKeyFromUrl } from "@calibra-facil/shared/storage-keys";
import { resolveLabTimeZone } from "@calibra-facil/shared/calendar-date";
import { resolvePaperSize } from "@calibra-facil/shared/country";
import { summarizeMarkNumbers } from "@calibra-facil/shared/country/marks";
import { resolveSigningProfile } from "@calibra-facil/shared/signing-profile";
import {
  applicableAccreditations,
  freezeAccreditation,
} from "./accreditations";
import { and, asc, desc, eq, isNotNull, isNull, or } from "drizzle-orm";
import type { db } from "@calibra-facil/db";
import { NO_LAB_ACCREDITATION } from "@calibra-facil/db/primary-accreditation";
import {
  accreditedScopeLine,
  asset,
  authorizedSignatory,
  calibrationJob,
  calibrationMethod,
  certificateInput,
  customer,
  laboratoryAccreditation,
  markEntry,
  organization,
  organizationUnit,
  partyIdentifier,
  serviceOrder,
  serviceOrderCertificateLink,
  user,
} from "@calibra-facil/db/schema";

export type CertificateImageReader = (
  key: string,
) => Promise<Uint8Array | null>;

type JobRow = typeof calibrationJob.$inferSelect;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function lockJobForApproval(
  tx: Transaction,
  params: {
    jobId: number;
    organizationId: string;
    status: JobRow["status"];
  },
): Promise<boolean> {
  const [locked] = await tx
    .select({ id: calibrationJob.id })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.id, params.jobId),
        eq(calibrationJob.organizationId, params.organizationId),
        eq(calibrationJob.status, params.status),
      ),
    )
    .limit(1)
    .for("update");
  if (!locked) return false;

  await discardUnreleasedCertificateInput(tx, params);
  return true;
}

export async function discardUnreleasedCertificateInput(
  tx: Transaction,
  params: { jobId: number; organizationId: string },
): Promise<void> {
  await tx
    .delete(certificateInput)
    .where(
      and(
        eq(certificateInput.jobId, params.jobId),
        eq(certificateInput.organizationId, params.organizationId),
      ),
    );
}

function certificateView<T>(snapshot: unknown): T {
  const copy: T = JSON.parse(JSON.stringify(snapshot));
  return copy;
}

type PrefetchedImage = { key: string; bytes: Uint8Array | null };

export type PrefetchedImages = {
  logo: PrefetchedImage | null;
  marks?: readonly PrefetchedImage[];
};

export class CertificateImagesChangedError extends Error {
  constructor(readonly slot: "logo" | "mark") {
    super(`The certificate ${slot} changed while the approval was prepared`);
    this.name = "CertificateImagesChangedError";
  }
}

export async function prefetchCertificateImages(
  executor: Pick<typeof db, "select">,
  params: { organizationId: string },
  readImage: CertificateImageReader,
): Promise<PrefetchedImages> {
  const keys = await findCertificateImageKeys(executor, params);
  return readCertificateImages(keys, readImage);
}

export type CertificateImageKeys = {
  logoKey: string | null;
  markKeys?: readonly string[];
};

export async function findCertificateImageKeys(
  executor: Pick<typeof db, "select">,
  params: { organizationId: string },
): Promise<CertificateImageKeys> {
  const [lab] = await executor
    .select({ logo: organization.logo })
    .from(organization)
    .where(eq(organization.id, params.organizationId))
    .limit(1);
  const marks = await executor
    .select({
      mark: laboratoryAccreditation.markImageKey,
      combined: laboratoryAccreditation.combinedMarkImageKey,
    })
    .from(laboratoryAccreditation)
    .where(
      and(
        eq(laboratoryAccreditation.organizationId, params.organizationId),
        eq(laboratoryAccreditation.active, true),
        or(
          isNotNull(laboratoryAccreditation.markImageKey),
          isNotNull(laboratoryAccreditation.combinedMarkImageKey),
        ),
      ),
    );

  return {
    logoKey: getLogoKeyFromUrl(lab?.logo ?? null),
    markKeys: [
      ...new Set(
        marks.flatMap((row) =>
          [row.mark, row.combined].filter((key): key is string => Boolean(key)),
        ),
      ),
    ].sort(),
  };
}

export async function readCertificateImages(
  keys: CertificateImageKeys,
  readImage: CertificateImageReader,
): Promise<PrefetchedImages> {
  const { logoKey } = keys;
  const markKeys = keys.markKeys ?? [];
  const [logoBytes, markBytes] = await Promise.all([
    logoKey ? readImage(logoKey) : null,
    Promise.all(markKeys.map((key) => readImage(key))),
  ]);
  return {
    logo: logoKey ? { key: logoKey, bytes: logoBytes } : null,
    marks: markKeys.map((key, index) => ({
      key,
      bytes: markBytes[index] ?? null,
    })),
  };
}

function prefetchedBytes(
  slot: "logo",
  prefetched: PrefetchedImage | null,
  key: string | null,
): Uint8Array | null {
  if ((prefetched?.key ?? null) !== key) {
    throw new CertificateImagesChangedError(slot);
  }
  return prefetched?.bytes ?? null;
}

function prefetchedMark(
  images: PrefetchedImages,
  key: string | null,
  contentType: string | null,
): string | null {
  if (!key) return null;
  const found = (images.marks ?? []).find((image) => image.key === key);
  if (!found) throw new CertificateImagesChangedError("mark");
  return found.bytes ? imageDataUrl(found.bytes, contentType) : null;
}

async function readFrozenAccreditations(
  tx: Transaction,
  params: {
    organizationId: string;
    unitId: number | null;
    matchedScopeLineIds: readonly number[] | null;
    images: PrefetchedImages;
  },
) {
  const rows = await tx
    .select()
    .from(laboratoryAccreditation)
    .where(eq(laboratoryAccreditation.organizationId, params.organizationId))
    .orderBy(
      asc(laboratoryAccreditation.position),
      asc(laboratoryAccreditation.id),
    );
  if (rows.length === 0) return null;
  const scopeLines =
    params.unitId === null
      ? []
      : await tx
          .select({
            id: accreditedScopeLine.id,
            accreditationId: accreditedScopeLine.accreditationId,
          })
          .from(accreditedScopeLine)
          .where(
            and(
              eq(accreditedScopeLine.organizationId, params.organizationId),
              eq(accreditedScopeLine.unitId, params.unitId),
            ),
          );
  const applicable = applicableAccreditations({
    accreditations: rows,
    unitId: params.unitId,
    scopeLines,
    matchedScopeLineIds: params.matchedScopeLineIds,
  });
  const first = applicable[0];
  if (!first) return null;
  return {
    active: first.active,
    frozen: applicable.map((row) =>
      freezeAccreditation(row, {
        mark: prefetchedMark(
          params.images,
          row.markImageKey,
          row.markImageContentType,
        ),
        combined: row.combinedMarkAuthorized
          ? prefetchedMark(
              params.images,
              row.combinedMarkImageKey,
              row.combinedMarkImageContentType,
            )
          : null,
      }),
    ),
  };
}

type PartyIdentifiers = {
  organization: FrozenIdentifier[];
  unit: FrozenIdentifier[];
  customer: FrozenIdentifier[];
};

async function readPartyIdentifiers(
  tx: Transaction,
  params: {
    organizationId: string;
    unitId: number | null;
    customerId: number;
  },
): Promise<PartyIdentifiers> {
  const owners = [
    eq(partyIdentifier.ownerKind, "organization"),
    and(
      eq(partyIdentifier.ownerKind, "customer"),
      eq(partyIdentifier.customerId, params.customerId),
    ),
    ...(params.unitId === null
      ? []
      : [
          and(
            eq(partyIdentifier.ownerKind, "unit"),
            eq(partyIdentifier.unitId, params.unitId),
          ),
        ]),
  ];
  const rows = await tx
    .select({
      ownerKind: partyIdentifier.ownerKind,
      scheme: partyIdentifier.scheme,
      display: partyIdentifier.display,
      issuingCountry: partyIdentifier.issuingCountry,
      isPrimary: partyIdentifier.isPrimary,
    })
    .from(partyIdentifier)
    .where(
      and(
        eq(partyIdentifier.organizationId, params.organizationId),
        or(...owners),
      ),
    )
    .orderBy(asc(partyIdentifier.id));
  const of = (kind: (typeof rows)[number]["ownerKind"]) =>
    freezeIdentifiers(rows.filter((row) => row.ownerKind === kind));
  return {
    organization: of("organization"),
    unit: of("unit"),
    customer: of("customer"),
  };
}

async function loadCertificateJobSource(
  tx: Transaction,
  job: JobRow,
  images: PrefetchedImages,
  matchedScopeLineIds: readonly number[] | null,
): Promise<{
  source: CertificateJobSource;
  language: CertificateLanguage;
  paper: ReturnType<typeof resolvePaperSize>;
  signing: FrozenSigning;
}> {
  const organizationId = job.organizationId;

  const [lab] = await tx
    .select()
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!lab) throw new Error(`Organization ${organizationId} not found`);

  const [customerRow] = await tx
    .select()
    .from(customer)
    .where(
      and(
        eq(customer.id, job.customerId),
        eq(customer.labOrganizationId, organizationId),
      ),
    )
    .limit(1);
  if (!customerRow) throw new Error(`Customer ${job.customerId} not found`);

  const [assetRow] = await tx
    .select()
    .from(asset)
    .where(
      and(
        eq(asset.id, job.assetId),
        eq(asset.labOrganizationId, organizationId),
      ),
    )
    .limit(1);
  if (!assetRow) throw new Error(`Asset ${job.assetId} not found`);

  const [approver] = job.approvedBy
    ? await tx
        .select({ name: user.name })
        .from(user)
        .where(eq(user.id, job.approvedBy))
        .limit(1)
    : [];

  const signatoryRecords = job.approvedBy
    ? await tx
        .select({
          id: authorizedSignatory.id,
          assetTypeId: authorizedSignatory.assetTypeId,
          title: authorizedSignatory.title,
          scopeDescription: authorizedSignatory.scopeDescription,
          authorizedAt: authorizedSignatory.authorizedAt,
          expiresAt: authorizedSignatory.expiresAt,
        })
        .from(authorizedSignatory)
        .where(
          and(
            eq(authorizedSignatory.organizationId, organizationId),
            eq(authorizedSignatory.userId, job.approvedBy),
            eq(authorizedSignatory.status, "ACTIVE"),
            isNull(authorizedSignatory.deletedAt),
          ),
        )
    : [];
  const signatoryRecord = pickSignatoryRecord(
    signatoryRecords,
    assetRow.assetTypeId ?? null,
    job.approvedAt ?? new Date(),
    resolveLabTimeZone(lab.timeZone),
  );

  const [unitRow] = job.unitId
    ? await tx
        .select()
        .from(organizationUnit)
        .where(
          and(
            eq(organizationUnit.id, job.unitId),
            eq(organizationUnit.organizationId, organizationId),
          ),
        )
        .limit(1)
    : [];

  const [original] = job.supersedesId
    ? await tx
        .select({
          jobId: calibrationJob.jobId,
          approvedAt: calibrationJob.approvedAt,
        })
        .from(calibrationJob)
        .where(
          and(
            eq(calibrationJob.id, job.supersedesId),
            eq(calibrationJob.organizationId, organizationId),
          ),
        )
        .limit(1)
    : [];

  const [linkedServiceOrder] = await tx
    .select({
      id: serviceOrder.id,
      receivedAt: serviceOrder.openedAt,
      intakeCondition: serviceOrder.intakeCondition,
      accessories: serviceOrder.accessories,
    })
    .from(serviceOrderCertificateLink)
    .innerJoin(
      serviceOrder,
      and(
        eq(serviceOrder.id, serviceOrderCertificateLink.serviceOrderId),
        eq(serviceOrder.organizationId, organizationId),
      ),
    )
    .where(
      and(
        eq(serviceOrderCertificateLink.certificateJobId, job.id),
        eq(serviceOrderCertificateLink.organizationId, organizationId),
      ),
    )
    .orderBy(desc(serviceOrderCertificateLink.linkedAt))
    .limit(1);
  const serviceOrderLink = linkedServiceOrder
    ? {
        receivedAt: linkedServiceOrder.receivedAt,
        intakeCondition: linkedServiceOrder.intakeCondition,
        accessories: linkedServiceOrder.accessories,
        inmetroRepairMarkNumber:
          summarizeMarkNumbers(
            await tx
              .select({
                action: markEntry.action,
                markType: markEntry.markType,
                numberText: markEntry.numberText,
              })
              .from(markEntry)
              .where(
                and(
                  eq(markEntry.organizationId, organizationId),
                  eq(markEntry.serviceOrderId, linkedServiceOrder.id),
                  isNull(markEntry.revertedAt),
                ),
              )
              .orderBy(asc(markEntry.performedAt), asc(markEntry.id)),
          ).repair.join(", ") || null,
      }
    : null;

  const [method] = await tx
    .select({ accreditedScope: calibrationMethod.accreditedScope })
    .from(calibrationMethod)
    .where(
      and(
        eq(calibrationMethod.id, job.methodSnapshot.methodId),
        eq(calibrationMethod.organizationId, organizationId),
      ),
    )
    .limit(1);

  const identifiers = await readPartyIdentifiers(tx, {
    organizationId,
    unitId: unitRow?.id ?? null,
    customerId: customerRow.id,
  });
  const labAddress = postalAddressOf(lab.country, lab);
  const labPrint = brazilianPrintAddress(lab);
  const labCnpj = brazilianCnpjDisplay(identifiers.organization);
  const unitPrint = unitRow ? brazilianPrintAddress(unitRow) : null;

  const logoKey = getLogoKeyFromUrl(lab.logo);
  const logoBytes = prefetchedBytes("logo", images.logo, logoKey);

  const accreditations = await readFrozenAccreditations(tx, {
    organizationId,
    unitId: job.unitId,
    matchedScopeLineIds,
    images,
  });
  const certificateAccreditation = accreditations?.frozen[0] ?? null;

  const language = resolveCertificateLanguage({
    job: job.certificateLanguage,
    customer: customerRow.certificateLanguage,
    laboratory: lab.certificateLanguage,
  });

  const source: CertificateJobSource = {
    jobId: job.jobId,
    verificationToken: job.verificationToken,
    certificateName: job.certificateName,
    organizationId,
    organizationSlug: lab.slug,
    unitId: job.unitId,
    performedAt: job.performedAt,
    approvedAt: job.approvedAt,
    methodSnapshot: certificateView(job.methodSnapshot),
    methodAccreditedScopeCurrent: method?.accreditedScope ?? null,
    assetSnapshot: job.assetSnapshot
      ? certificateView(job.assetSnapshot)
      : null,
    standardsSnapshot: job.standardsSnapshot,
    environmentalSnapshot: job.environmentalSnapshot,
    calibrationLocationSnapshot: job.calibrationLocationSnapshot,
    calibrationPhaseSnapshot: job.calibrationPhaseSnapshot,
    data: job.data,
    results: job.results,
    scopeOverrideJustification: job.scopeOverrideJustification,
    methodDeviations: job.methodDeviations,
    supersedesId: job.supersedesId,
    supersededById: job.supersededById,
    amendmentNumber: job.amendmentNumber,
    amendmentReason: job.amendmentReason,
    lab: {
      name: lab.name,
      cnpj: labCnpj,
      ...(certificateAccreditation
        ? {
            accreditationNumber: certificateAccreditation.number || null,
            accreditationBodyCode: certificateAccreditation.bodyCode,
            accreditationBody: certificateAccreditation.bodyName,
            accreditationActive: accreditations?.active ?? false,
            accreditationValidFrom: certificateAccreditation.validFrom,
            accreditationValidUntil: certificateAccreditation.validUntil,
          }
        : NO_LAB_ACCREDITATION),
      ...(accreditations ? { accreditations: accreditations.frozen } : {}),
      street: lab.street,
      number: lab.number,
      complement: lab.complement,
      neighbourhood: labPrint.neighbourhood,
      city: lab.city,
      state: labPrint.state,
      cep: labPrint.cep,
      phone: lab.phone,
      email: lab.email,
      website: lab.website,
      logo: logoKey && logoBytes ? imageDataUrl(logoBytes, null) : lab.logo,
      technicalManagerName: lab.technicalManagerName,
      technicalManagerTitle: lab.technicalManagerTitle,
      timeZone: resolveLabTimeZone(lab.timeZone),
      country: lab.country,
      address: labAddress,
      identifiers: identifiers.organization,
    },
    customer: {
      name: customerRow.name,
      taxId: primaryIdentifierDisplay(identifiers.customer),
      phone: customerRow.phone,
      email: customerRow.email,
      address: customerRow.address
        ? withBrazilianPrintKeys(customerRow.address)
        : null,
      country: customerRow.country,
      identifiers: identifiers.customer,
    },
    asset: {
      name: assetRow.name,
      serialNumber: assetRow.serialNumber,
      tag: assetRow.tag,
      model: assetRow.model,
      manufacturer: assetRow.manufacturer,
    },
    approver: {
      name: approver?.name ?? null,
    },
    signatory:
      signatoryRecord && approver?.name
        ? freezeSignatory(signatoryRecord, approver.name)
        : null,
    calibratingBody: resolveCalibratingBody({
      organization: {
        name: lab.name,
        legalName: null,
        cnpj: labCnpj,
        street: lab.street,
        number: lab.number,
        complement: lab.complement,
        city: lab.city,
        ...labPrint,
        country: lab.country,
        address: labAddress,
        identifiers: identifiers.organization,
      },
      unit: unitRow
        ? {
            id: unitRow.id,
            name: unitRow.name,
            legalName: unitRow.legalName,
            cnpj: brazilianCnpjDisplay(identifiers.unit),
            street: unitRow.street,
            number: unitRow.number,
            complement: unitRow.complement,
            city: unitRow.city,
            neighbourhood: unitPrint?.neighbourhood ?? null,
            state: unitPrint?.state ?? null,
            cep: unitPrint?.cep ?? null,
            country: unitRow.country,
            address: postalAddressOf(unitRow.country ?? lab.country, unitRow),
            identifiers: identifiers.unit,
          }
        : null,
    }),
    original: original
      ? { jobId: original.jobId, approvedAt: original.approvedAt }
      : null,
    serviceOrder: serviceOrderLink,
  };
  return {
    source,
    language,
    paper: resolvePaperSize({ paperSize: lab.paperSize, country: lab.country }),
    signing: freezeSigning({
      profile: resolveSigningProfile({
        country: lab.country,
        signingProfile: lab.signingProfile,
      }),
      approvedBy: job.approvedBy,
      approverName: approver?.name ?? null,
      approvedAt: job.approvedAt,
    }),
  };
}

export class CertificateLayoutRefusedError extends Error {
  constructor(readonly gaps: readonly CertificateLayoutGap[]) {
    super(
      `The certificate cannot state these results: ${JSON.stringify(gaps)}`,
    );
    this.name = "CertificateLayoutRefusedError";
  }
}

export function checkedCertificateInput(
  job: CertificateJobData,
  seal: Parameters<typeof buildCertificateInput>[1],
  options: Parameters<typeof buildCertificateInput>[2],
  coverageFactorOf: CoverageFactorOf,
): CertificateInput {
  const checked = withStatedCoverage(job, coverageFactorOf);
  if (!checked.ok) throw new CertificateLayoutRefusedError(checked.gaps);
  const input = buildCertificateInput(checked.job, seal, options);
  const dryRun = buildCertificateLayoutData(
    input.job,
    frozenLayoutOptions(input, true),
  );
  if (!dryRun.ok) throw new CertificateLayoutRefusedError(dryRun.reasons);
  return input;
}

export function certificateResultGapsOfJob(
  job: Pick<JobRow, "methodSnapshot" | "data" | "results" | "assetSnapshot">,
  coverageFactorOf: CoverageFactorOf,
): CertificateLayoutGap[] {
  return certificateResultGaps(
    {
      methodSnapshot: certificateView(job.methodSnapshot),
      data: job.data ?? null,
      results: job.results ?? null,
      assetSnapshot: job.assetSnapshot
        ? certificateView(job.assetSnapshot)
        : null,
    },
    coverageFactorOf,
  );
}

export async function freezeCertificateInput(
  tx: Transaction,
  job: JobRow,
  images: PrefetchedImages,
  scope: {
    pointsTotal?: number | null;
    matchedScopeLineIds?: readonly number[] | null;
  },
  coverageFactorOf: CoverageFactorOf,
): Promise<{ sha256: string; input: CertificateInput }> {
  const { source, language, paper, signing } = await loadCertificateJobSource(
    tx,
    job,
    images,
    scope.matchedScopeLineIds ?? null,
  );
  const input = checkedCertificateInput(
    assembleCertificateJobData(source),
    job.scopeComplianceStatus
      ? {
          status: job.scopeComplianceStatus,
          findings: job.scopeComplianceFindings,
          ...(scope.pointsTotal != null
            ? { pointsTotal: scope.pointsTotal }
            : {}),
        }
      : null,
    { language, paper, signing },
    coverageFactorOf,
  );
  const sha256 = certificateInputSha256(input);

  await tx.insert(certificateInput).values({
    organizationId: job.organizationId,
    jobId: job.id,
    schemaVersion: input.schemaVersion,
    input,
    sha256,
    layoutKey: input.layout.key,
    layoutVersion: input.layout.version,
    engineVersion: input.engine?.engineVersion ?? null,
    engineModuleSha256: input.engine?.moduleSha256 ?? null,
    engineModuleVerified: input.engine?.moduleVerified ?? null,
    language,
  });

  return { sha256, input };
}
