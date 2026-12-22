import {
  CUSTOMER_TAX_TREATMENTS,
  PARTY_KINDS,
} from "@calibra-facil/shared/tax";
import { translateUiText, uiText } from "@calibra-facil/shared/ui-text";
import { isIsoCurrencyCode } from "@calibra-facil/shared/currency";
import {
  isValidWindowSet,
  parseMonthDay,
} from "@calibra-facil/shared/legal-due-date";
import {
  GUARD_BAND_BASES,
  decisionRuleProblem,
} from "@calibra-facil/shared/decision-rule";
import { CountryCodeSchema, PartyIdentifiersInputSchema } from "./parties";
import {
  CERTIFICATE_SECTION_DISPLAYS,
  ECCENTRICITY_INDICATOR_VARIANTS,
  ENVIRONMENT_FIELDS,
  FORMULA_REPORTING_GROUPS,
  FORMULA_REPORTING_ROLES,
  MEASUREMENT_MODEL_REPORTING_ROLES,
  REPORTING_PHASES,
  DEGREES_OF_FREEDOM_RULES,
  DOMINANT_CONTRIBUTION_COVERAGES,
  isDecimalStrictlyBetweenZeroAndOne,
  isPositiveDecimal,
  isStrictDecimalText,
  MASS_COMPOSITION_OPTION_SOURCES,
  MASS_COMPOSITION_QUANTITY_MODES,
  MASS_COMPOSITION_REFERENCE_BASES,
  MASS_COMPOSITION_UNCERTAINTY_MODES,
  MASS_UNITS,
  METHOD_COLUMN_PHASES,
  METHOD_INPUT_FIELD_SOURCES,
  METHOD_INPUT_FIELD_TYPES,
  METHOD_TABLE_COLUMN_ROLES,
  METHOD_TABLE_ROLES,
  METHOD_QUANTITY_KINDS,
  METHOD_TABLE_COLUMN_TYPES,
  METHOD_VALIDATION_OPERATORS,
  METHOD_VALIDATION_SEVERITIES,
  STANDARD_CHANNEL_PROPERTIES,
  TABLE_STATISTICS,
  UNCERTAINTY_DISTRIBUTIONS,
} from "@calibra-facil/shared";
import { NOTIFICATION_TYPES } from "./notification-types";
import {
  CALIBRATION_LOCATION_TYPES,
  CALIBRATION_PHASE_MODES,
} from "@calibra-facil/shared/calibration-record";
import { z } from "zod";
import { calendarDayInputSchema } from "./calendar-day";
import {
  CorrectiveActionCategorySchema,
  CorrectiveActionSeveritySchema,
  CorrectiveActionSourceSchema,
  CorrectiveActionTypeSchema,
  NonConformanceTypeSchema,
  RootCauseAnalysisMethodSchema,
} from "./quality";
import { queryFlag } from "./query-flag";
import { VISIT_STATUSES } from "./machines/visits";
import { COMPETENCE_STATUSES, TRAINING_STATUSES } from "./machines/people";
import {
  CORRECTIVE_ACTION_STATUSES,
  NON_CONFORMANCE_STATUSES,
} from "./machines/quality";
import { REFERENCE_STANDARD_STATUSES } from "./machines/inventory";
import { METHOD_STATUSES } from "./machines/calibration-method";
import {
  CALIBRATION_REQUEST_CHANNELS,
  LAB_CALIBRATION_REQUEST_CHANNELS,
} from "./machines/calibration-request";
import { JobStatusSchema } from "./job-status";
import { ReferenceStandardKindSchema } from "./reference-standard-kind";
export * from "./background-jobs";
export * from "./calendar-day";
export * from "./legal-metrology";
export * from "./privacy";
export * from "./notification-types";
export * from "./notification-payloads";
export * from "./calibration-record";
export * from "./execution-performed-at";
export * from "./standard-validity";
export * from "./standards-judgement";
export * from "./job-transitions";
export * from "./certificate-lifecycle";
export * from "./sync-status";
export * from "./organization-lifecycle";
export * from "./organization-profile";
export * from "./laboratory-accreditation";
export * from "./integrations";
export * from "./portal-fleet";
export * from "./signing-policy";
export * from "./printing";
export * from "./proficiency-tests";
export * from "./quality";
export * from "./reference-standard-kind";
export * from "./reference-standard-kind-map";
export * from "./service-orders";
export * from "./query-flag";
export * from "./units";
export * from "./nfse";
export * from "./parties";
import { AddressSchema } from "./address";
import { CertificateLanguageSchema } from "./certificate-language";
import { AssetStatusSchema, MetrologyRegimeSchema } from "./asset-query";
import { CreateCalibrationRequestSchema } from "./calibration-request-input";
import { isValidDateString } from "./visit-reschedule";
import {
  DigestFrequencySchema,
  NotificationChannelPreferenceSchema,
  NotificationPrioritySchema,
  NotificationStatusSchema,
} from "./notification-preferences";
export { AddressSchema } from "./address";
export { CertificateLanguageSchema } from "./certificate-language";
export {
  AssetStatusSchema,
  ListAssetsQuerySchema,
  MetrologyRegimeSchema,
  SetCalibrationIntervalSchema,
  type MetrologyRegime,
} from "./asset-query";
export {
  CalibrationRequestDeliveryMethodSchema,
  CalibrationRequestStatusSchema,
  CreateCalibrationRequestSchema,
  ListCalibrationRequestsQuerySchema,
} from "./calibration-request-input";
export {
  PortalVisitRescheduleRequestSchema,
  VisitReschedulePreferredPeriodSchema,
} from "./visit-reschedule";
export {
  DigestFrequencySchema,
  MarkNotificationsReadSchema,
  NotificationPrioritySchema,
  PortalListNotificationsQuerySchema,
  PortalUpdateNotificationPreferencesSchema,
} from "./notification-preferences";

export const CreateCustomerSchema = z.object({
  name: z.string().min(2, uiText("Nome deve ter pelo menos 2 caracteres")),
  tradeName: z.string().optional(),
  email: z
    .string()
    .email(uiText("Email inválido"))
    .optional()
    .or(z.literal("")),
  phone: z.string().optional(),
  address: AddressSchema.optional(),
  country: CountryCodeSchema.nullable().optional(),
  identifiers: PartyIdentifiersInputSchema.optional(),
  groupId: z.number().int().positive().nullable().optional(),
  certificateLanguage: CertificateLanguageSchema.nullable().optional(),
  partyKind: z.enum(PARTY_KINDS).nullable().optional(),
  taxTreatment: z.enum(CUSTOMER_TAX_TREATMENTS).optional(),
  taxExemptionReason: z.string().trim().max(300).nullable().optional(),
  buyerReference: z.string().trim().max(200).nullable().optional(),
  einvoiceEndpoint: z
    .string()
    .trim()
    .regex(/^$|^(?:[0-9]{4}|EM):\S.*$/i, {
      message: uiText(
        "Informe o endereço Peppol como esquema:identificador, por exemplo 0208:0123456789",
      ),
    })
    .nullable()
    .optional(),
});

export const CreateCustomerGroupSchema = z.object({
  name: z.string().min(2, uiText("Nome deve ter pelo menos 2 caracteres")),
  email: z
    .string()
    .email(uiText("Email inválido"))
    .optional()
    .or(z.literal("")),
});

export const AssignCustomerGroupBranchSchema = z.object({
  customerId: z.number().int().positive(),
});

export type CreateCustomerInput = z.infer<typeof CreateCustomerSchema>;

export const UpdateCustomerSchema = CreateCustomerSchema.partial();

export const ListCustomersQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  query: z.string().optional(),
});

export const CreatePortalInvitationSchema = z.object({
  email: z.string().email(uiText("Email invalido")),
});

export const QualificationStatusSchema = z.enum([
  "pending",
  "qualified",
  "suspended",
  "expired",
]);

const CustomerComplianceSchema = z.object({
  qualificationStatus: QualificationStatusSchema.optional(),
  qualificationDate: z.string().optional(),
  qualificationExpiresAt: z.string().optional(),
  contractAgreementId: z.number().int().positive().optional(),
  contractNumber: z.string().optional(),
  contractSignedAt: z.string().optional(),
  contractExpiresAt: z.string().optional(),
  qualityRequirementsAcknowledged: z.boolean().optional(),
  notes: z.string().optional(),
});

export const UpdateComplianceSchema = z.object({
  compliance: CustomerComplianceSchema,
  reason: z
    .string()
    .min(1, uiText("Motivo e obrigatorio para alteracoes de conformidade")),
});

export const AuditLogQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(50),
});

export const CertificateSequenceResetScopeSchema = z.enum([
  "never",
  "year",
  "month",
  "project",
]);

export const CertificateNumberingConfigSchema = z.object({
  labCode: z
    .string()
    .trim()
    .min(1, uiText("Codigo do laboratorio e obrigatorio"))
    .max(32, uiText("Codigo do laboratorio deve ter no maximo 32 caracteres"))
    .default("CAL"),
  projectCode: z
    .string()
    .trim()
    .max(32, uiText("Codigo do projeto deve ter no maximo 32 caracteres"))
    .nullable()
    .optional()
    .or(z.literal("")),
  numberTemplate: z
    .string()
    .trim()
    .min(1, uiText("Formato do numero e obrigatorio"))
    .max(160, uiText("Formato do numero deve ter no maximo 160 caracteres"))
    .default("{labCode}-{yyyy}-{seq}"),
  certificateNameTemplate: z
    .string()
    .trim()
    .min(1, uiText("Convencao de nome e obrigatoria"))
    .max(200, uiText("Convencao de nome deve ter no maximo 200 caracteres"))
    .default("Certificado {number}"),
  sequence: z
    .object({
      resetScope: CertificateSequenceResetScopeSchema.default("year"),
      startAt: z.coerce.number().int().min(0).max(999999999).default(1),
      increment: z.coerce.number().int().min(1).max(1000).default(1),
      padding: z.coerce.number().int().min(1).max(12).default(4),
    })
    .default({
      resetScope: "year",
      startAt: 1,
      increment: 1,
      padding: 4,
    }),
});

export const UpdateCertificateNumberingProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, uiText("Nome do perfil e obrigatorio"))
    .max(120, uiText("Nome do perfil deve ter no maximo 120 caracteres"))
    .default("Padrao"),
  config: CertificateNumberingConfigSchema,
});

export const AssetTypeFieldSchema = z.object({
  key: z.string().min(1, uiText("Chave é obrigatória")),
  label: z.string().min(1, uiText("Rótulo é obrigatório")),
  type: z.enum(["text", "number", "select", "weighing_ranges"]),
  options: z.array(z.string()).optional(),
  unit: z.string().optional(),
  required: z.boolean().optional(),
});

export const ListAssetTypesQuerySchema = z.object({
  query: z.string().optional(),
});

export type AssetStatus = z.infer<typeof AssetStatusSchema>;

export const MeasurementUnitSchema = z.enum([
  "mg",
  "g",
  "kg",
  "µm",
  "mm",
  "cm",
  "m",
  "°C",
  "°F",
  "K",
  "Pa",
  "kPa",
  "MPa",
  "bar",
  "psi",
  "kgf/cm²",
  "mmHg",
  "inHg",
  "µL",
  "mL",
  "L",
  "m³",
  "ms",
  "s",
  "min",
  "h",
  "N·m",
  "kgf·m",
  "%RH",
  "N",
  "kN",
  "kgf",
  "µV",
  "mV",
  "V",
  "kV",
  "µA",
  "mA",
  "A",
  "Ω",
  "kΩ",
  "MΩ",
  "Hz",
  "kHz",
  "MHz",
  "rpm",
]);
export type MeasurementUnit = z.infer<typeof MeasurementUnitSchema>;

export const CreateAssetSchema = z.object({
  customerId: z.coerce.number().min(1, uiText("Cliente é obrigatório")),
  assetTypeId: z.coerce
    .number()
    .min(1, uiText("Tipo de instrumento é obrigatório")),
  name: z.string().min(2, uiText("Nome deve ter pelo menos 2 caracteres")),
  manufacturer: z.string().optional(),
  model: z.string().optional(),
  modelId: z.string().min(1).max(200).nullable().optional(),
  serialNumber: z.string().min(1, uiText("Número de série é obrigatório")),
  tag: z.string().min(1, uiText("Tag é obrigatória")),
  status: AssetStatusSchema.optional().default("ACTIVE"),
  baseMeasurementUnit: MeasurementUnitSchema.optional().nullable(),
  lastCalibrationDate: z.string().optional(),
  installedAt: z.string().optional(),
  comments: z.string().optional(),
  specifications: z.record(z.string(), z.unknown()).optional(),
  metrologyRegime: z.lazy(() => MetrologyRegimeSchema).optional(),
  regulatedInterval: z
    .lazy(() => RegulatedIntervalSchema)
    .nullable()
    .optional(),
});

export type CreateAssetInput = z.infer<typeof CreateAssetSchema>;

export const UpdateAssetSchema = CreateAssetSchema.partial()
  .omit({
    customerId: true,
    assetTypeId: true,
    baseMeasurementUnit: true,
  })
  .extend({ status: AssetStatusSchema.optional() });

export type UpdateAssetInput = z.infer<typeof UpdateAssetSchema>;

const regulatedMonths = () =>
  z
    .number()
    .int(uiText("A periodicidade deve ser um número inteiro de meses"))
    .min(1, uiText("A periodicidade deve ser de pelo menos 1 mês"))
    .max(600, uiText("A periodicidade deve ser de no máximo 600 meses"));

const regulatedIntervalBase = {
  regulationReference: z
    .string()
    .trim()
    .min(1, uiText("A referência do regulamento (Portaria) é obrigatória")),
  operationalizedByDelegate: z.boolean(),
  presetId: z.string().trim().min(1).max(80).optional(),
  sourceUrl: z
    .string()
    .trim()
    .max(500)
    .regex(/^https:\/\/\S+$/, uiText("Use um endereço https://"))
    .optional(),
  confirmWithAuthority: z.boolean().optional(),
};

const verificationWindowSchema = z.object({
  from: z
    .string()
    .refine((value) => parseMonthDay(value) !== null, uiText("Use MM-DD")),
  to: z
    .string()
    .refine((value) => parseMonthDay(value) !== null, uiText("Use MM-DD")),
});

export const RegulatedIntervalSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("fixed_months"),
    valueMonths: regulatedMonths(),
    anchor: z.enum(["last_verification", "calendar_year"]),
    ...regulatedIntervalBase,
  }),
  z.object({
    kind: z.literal("max_months_from_install"),
    valueMonths: regulatedMonths(),
    anchor: z.literal("install_year"),
    ...regulatedIntervalBase,
  }),
  z.object({
    kind: z.literal("per_technology"),
    technology: z
      .string()
      .trim()
      .min(1, uiText("A tecnologia do instrumento é obrigatória")),
    valueMonths: regulatedMonths(),
    anchor: z.enum(["last_verification", "first_verification"]),
    ...regulatedIntervalBase,
  }),
  z.object({
    kind: z.literal("not_nationally_fixed"),
    note: z.string().trim().optional(),
    ...regulatedIntervalBase,
  }),
  z.object({
    kind: z.literal("years_after_calendar_year"),
    valueYears: z
      .number()
      .int(uiText("A periodicidade deve ser um número inteiro de anos"))
      .min(1, uiText("A periodicidade deve ser de pelo menos 1 ano"))
      .max(50, uiText("A periodicidade deve ser de no máximo 50 anos")),
    ...regulatedIntervalBase,
  }),
  z.object({
    kind: z.literal("ends_on_december_31"),
    valueMonths: regulatedMonths(),
    continueLatePeriod: z.boolean(),
    ...regulatedIntervalBase,
  }),
  z.object({
    kind: z.literal("window"),
    windows: z
      .array(verificationWindowSchema)
      .min(1)
      .max(12)
      .refine(
        (windows) => isValidWindowSet(windows),
        uiText("As janelas devem estar em ordem e não podem se sobrepor"),
      ),
    ...regulatedIntervalBase,
  }),
]);

export type RegulatedInterval = z.infer<typeof RegulatedIntervalSchema>;

export const CalibrationRequestChannelSchema = z.enum(
  CALIBRATION_REQUEST_CHANNELS,
);

export const LabCreateCalibrationRequestSchema =
  CreateCalibrationRequestSchema.extend({
    customerId: z.coerce.number().int().min(1, uiText("Selecione um cliente")),
    channel: z.enum(LAB_CALIBRATION_REQUEST_CHANNELS),
  });
export type LabCreateCalibrationRequestInput = z.input<
  typeof LabCreateCalibrationRequestSchema
>;

export const ReviewCalibrationRequestSchema = z.object({
  internalNotes: z.string().trim().max(2000).optional(),
});

export const ApproveCalibrationRequestSchema = z.object({
  internalNotes: z.string().trim().max(2000).optional(),
});

export const RejectCalibrationRequestSchema = z.object({
  reason: z.string().trim().min(3, uiText("Motivo e obrigatorio")),
  internalNotes: z.string().trim().max(2000).optional(),
});

const ConvertCalibrationRequestItemSchema = z.object({
  itemId: z.coerce.number().min(1, uiText("Item invalido")),
  serviceId: z.coerce.number().min(1, uiText("Servico e obrigatorio")),
  technicianId: z.string().optional().nullable(),
  dueDate: z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message: uiText("Data prevista invalida"),
    })
    .optional()
    .nullable(),
});

export const ConvertCalibrationRequestSchema = z.object({
  items: z
    .array(ConvertCalibrationRequestItemSchema)
    .min(1, uiText("Informe ao menos um item para conversao"))
    .max(100, uiText("Converta no maximo 100 itens por vez"))
    .refine(
      (items) =>
        new Set(items.map((item) => item.itemId)).size === items.length,
      {
        message: uiText("Nao repita itens na conversao"),
      },
    ),
  visit: z
    .object({
      scheduledAt: z
        .string()
        .refine((value) => !Number.isNaN(new Date(value).getTime()), {
          message: uiText("Data da visita invalida"),
        })
        .optional()
        .nullable(),
      technicianId: z.string().optional().nullable(),
    })
    .optional()
    .nullable(),
});

const VisitStatusSchema = z.enum(VISIT_STATUSES);

export const RescheduleVisitSchema = z.object({
  scheduledAt: z
    .string()
    .refine(isValidDateString, { message: uiText("Data da visita invalida") })
    .optional()
    .nullable(),
  scheduledEndAt: z
    .string()
    .refine(isValidDateString, { message: uiText("Data da visita invalida") })
    .optional()
    .nullable(),
  address: AddressSchema.optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const ConfirmVisitSchema = z.object({
  scheduledAt: z
    .string()
    .refine(isValidDateString, { message: uiText("Data da visita invalida") })
    .optional()
    .nullable(),
  technicianId: z.string().optional().nullable(),
});

export const AssignVisitTechnicianSchema = z.object({
  technicianId: z.string().min(1, uiText("Técnico é obrigatório")),
});

export const CancelVisitSchema = z.object({
  reason: z.string().trim().max(1000).optional().nullable(),
});

export const ListVisitsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  status: VisitStatusSchema.optional(),
  technicianId: z.string().optional(),
  mine: queryFlag.optional(),
  rescheduleRequested: queryFlag.optional(),
});

export const AcceptVisitRescheduleRequestSchema = z.object({
  scheduledAt: z
    .string()
    .refine(isValidDateString, { message: uiText("Data da visita invalida") }),
  scheduledEndAt: z
    .string()
    .refine(isValidDateString, { message: uiText("Data da visita invalida") })
    .optional()
    .nullable(),
  resolutionNote: z.string().trim().max(1000).optional().nullable(),
});

export const DeclineVisitRescheduleRequestSchema = z.object({
  resolutionNote: z.string().trim().max(1000).optional().nullable(),
});

export const AddVisitJobSchema = z.object({
  assetId: z
    .number()
    .int()
    .positive(uiText("assetId deve ser inteiro positivo")),
  serviceId: z
    .number()
    .int()
    .positive(uiText("serviceId deve ser inteiro positivo")),
});

const MethodStatusSchema = z.enum(METHOD_STATUSES);

const MethodTableColumnRoleSchema = z.enum(METHOD_TABLE_COLUMN_ROLES);

const MassCompositionConfigSchema = z.object({
  targetUnit: z.enum(MASS_UNITS).optional(),
  optionSource: z.enum(MASS_COMPOSITION_OPTION_SOURCES).optional(),
  targetColumns: z
    .object({
      certifiedValue: z.string().optional(),
      compositionLabel: z.string().optional(),
      expandedUncertainty: z.string().optional(),
      standardUncertainty: z.string().optional(),
      maxError: z.string().optional(),
      drift: z.string().optional(),
      buoyancy: z.string().optional(),
    })
    .optional(),
  uncertaintyMode: z.enum(MASS_COMPOSITION_UNCERTAINTY_MODES).optional(),
  quantityMode: z.enum(MASS_COMPOSITION_QUANTITY_MODES).optional(),
  referenceBasis: z.enum(MASS_COMPOSITION_REFERENCE_BASES).optional(),
});

const StandardValueConfigSchema = z.object({
  matchBy: z.enum(["nominal"]).optional(),
  targetColumns: z
    .object({
      value: z.string().optional(),
      expandedUncertainty: z.string().optional(),
      coverageFactor: z.string().optional(),
      drift: z.string().optional(),
    })
    .optional(),
});

const MethodTableColumnSchema = z.object({
  key: z
    .string()
    .min(1, uiText("Chave é obrigatória"))
    .regex(
      /^[a-zA-Z][a-zA-Z0-9_]*$/,
      uiText(
        "Chave deve começar com letra e conter apenas letras, números e underscore",
      ),
    ),
  label: z.string().min(1, uiText("Rótulo é obrigatório")),
  type: z.enum(METHOD_TABLE_COLUMN_TYPES),
  unit: z.string().optional(),
  role: MethodTableColumnRoleSchema.optional(),
  quantityKind: z.enum(METHOD_QUANTITY_KINDS).optional(),
  phase: z.enum(METHOD_COLUMN_PHASES).optional(),
  massComposition: MassCompositionConfigSchema.optional(),
  standardValue: StandardValueConfigSchema.optional(),
});

const MethodInputSourceSchema = z.enum(METHOD_INPUT_FIELD_SOURCES);

const EccentricityIndicatorVariantSchema = z.enum(
  ECCENTRICITY_INDICATOR_VARIANTS,
);

const EccentricityIndicatorConfigSchema = z.object({
  enabled: z.boolean().optional().default(true),
  variant:
    EccentricityIndicatorVariantSchema.optional().default("circular_platform"),
});

export const WeighingRangeResolverConfigSchema = z.object({
  enabled: z.boolean().optional().default(true),
  assetSpecKey: z.string().min(1).optional(),
  pointUnit: MeasurementUnitSchema.optional(),
  targetColumns: z
    .object({
      rangeLabel: z.string().optional(),
      rangeMin: z.string().optional(),
      rangeMax: z.string().optional(),
      rangeUnit: z.string().optional(),
      resolution: z.string().optional(),
      resolutionUnit: z.string().optional(),
    })
    .optional(),
});

export const MethodInputFieldSchema = z
  .object({
    key: z
      .string()
      .min(1, uiText("Chave é obrigatória"))
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_]*$/,
        uiText(
          "Chave deve começar com letra e conter apenas letras, números e underscore",
        ),
      ),
    label: z.string().min(1, uiText("Rótulo é obrigatório")),
    type: z.enum(METHOD_INPUT_FIELD_TYPES),
    unit: z.string().optional(),
    quantityKind: z.enum(METHOD_QUANTITY_KINDS).optional(),
    required: z.boolean().optional().default(false),
    options: z.array(z.string()).optional(),
    defaultValue: z.union([z.string(), z.number()]).optional(),
    columns: z.array(MethodTableColumnSchema).optional(),
    source: MethodInputSourceSchema.optional().default("manual"),
    assetSpecKey: z.string().optional(),
    allowOverride: z.boolean().optional().default(false),
    phaseBlockKey: z.string().optional(),
    phaseBlockLabel: z.string().optional(),
    tableRole: z.enum(METHOD_TABLE_ROLES).optional(),
    pointColumn: z.string().min(1).optional(),
    minRows: z.number().int().min(0).optional(),
    maxRows: z.number().int().min(1).optional(),
    eccentricityIndicator: EccentricityIndicatorConfigSchema.optional(),
    weighingRangeResolver: WeighingRangeResolverConfigSchema.optional(),
  })
  .refine(
    (data) => {
      if (
        data.type === "select" &&
        (!data.options || data.options.length === 0)
      ) {
        return false;
      }
      return true;
    },
    { message: uiText("Opções são obrigatórias para campos do tipo 'select'") },
  )
  .refine(
    (data) => {
      if (
        data.type === "table" &&
        (!data.columns || data.columns.length === 0)
      ) {
        return false;
      }
      return true;
    },
    { message: uiText("Colunas são obrigatórias para campos do tipo 'table'") },
  )
  .refine(
    (data) => {
      if (data.source !== "asset_spec") {
        return true;
      }
      return Boolean(data.assetSpecKey?.trim());
    },
    {
      message: uiText(
        "Chave da especificação do instrumento é obrigatória para campos do instrumento",
      ),
      path: ["assetSpecKey"],
    },
  )
  .refine((data) => data.source !== "asset_spec" || data.type !== "table", {
    message: uiText(
      "Campos de especificação do instrumento não podem ser tabela",
    ),
    path: ["type"],
  })
  .refine(
    (data) =>
      data.pointColumn === undefined ||
      (data.columns ?? []).some((column) => column.key === data.pointColumn),
    {
      message: uiText(
        "A coluna que identifica o ponto precisa ser uma coluna da tabela",
      ),
      path: ["pointColumn"],
    },
  )
  .refine((data) => data.tableRole === undefined || data.type === "table", {
    message: uiText("Só uma tabela declara o que ela registra"),
    path: ["tableRole"],
  })
  .refine((data) => data.source !== "asset_spec" || !data.columns, {
    message: uiText(
      "Campos de especificação do instrumento não aceitam colunas",
    ),
    path: ["columns"],
  });

export type MethodInputField = z.infer<typeof MethodInputFieldSchema>;

const MethodFormulaReportingSchema = z.object({
  includeInCertificate: z.boolean().optional(),
  role: z.enum(FORMULA_REPORTING_ROLES).optional(),
  group: z.enum(FORMULA_REPORTING_GROUPS).optional(),
  phase: z.enum(REPORTING_PHASES).optional(),
});

const MethodMeasurementModelReportingSchema = z
  .object({
    includeInCertificate: z.boolean().optional(),
    role: z.enum(MEASUREMENT_MODEL_REPORTING_ROLES).optional(),
    phase: z.enum(REPORTING_PHASES).optional(),
  })
  .strict();

export const MethodFormulaSchema = z.object({
  outputKey: z
    .string()
    .min(1, uiText("Chave de saida é obrigatória"))
    .regex(
      /^[a-zA-Z][a-zA-Z0-9_]*$/,
      uiText(
        "Chave deve começar com letra e conter apenas letras, números e underscore",
      ),
    ),
  expression: z.string().min(1, uiText("Expressão é obrigatória")),
  scope: z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("scalar") }),
      z.object({
        kind: z.literal("table_row"),
        tableKey: z.string().min(1, uiText("Tabela é obrigatória")),
      }),
    ])
    .optional(),
  label: z.string().optional(),
  unit: z.string().optional(),
  reporting: MethodFormulaReportingSchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type MethodFormula = z.infer<typeof MethodFormulaSchema>;

export const MethodMeasurementModelSchema = z
  .object({
    key: z
      .string()
      .min(1, uiText("Chave é obrigatória"))
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_]*$/,
        uiText(
          "Chave deve começar com letra e conter apenas letras, números e underscore",
        ),
      ),
    label: z.string().min(1, uiText("Rótulo é obrigatório")),
    scope: z
      .discriminatedUnion("kind", [
        z.object({ kind: z.literal("scalar") }),
        z.object({
          kind: z.literal("table_row"),
          tableKey: z.string().min(1, uiText("Tabela é obrigatória")),
        }),
      ])
      .optional(),
    measurand: z.string().min(1, uiText("Mensurando é obrigatório")),
    expression: z.string().min(1, uiText("Expressão é obrigatória")),
    quantities: z.array(z.unknown()).default([]),
    relationships: z.array(z.unknown()).optional(),
    coverageProbability: z
      .union([z.string(), z.number()])
      .refine(isDecimalStrictlyBetweenZeroAndOne, {
        message: uiText(
          "Probabilidade de abrangência deve ser um decimal entre 0 e 1",
        ),
      })
      .optional(),
    degreesOfFreedomRule: z.enum(DEGREES_OF_FREEDOM_RULES).optional(),
    dominantContributionCoverage: z
      .enum(DOMINANT_CONTRIBUTION_COVERAGES)
      .optional(),
    coverageFactor: z.union([z.string().min(1), z.number()]).optional(),
    coverageFactorProbability: z
      .union([z.string(), z.number()])
      .refine(isDecimalStrictlyBetweenZeroAndOne, {
        message: uiText(
          "Probabilidade de abrangência deve ser um decimal entre 0 e 1",
        ),
      })
      .optional(),
    outputUnit: z.string().optional(),
    reporting: MethodMeasurementModelReportingSchema.optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .strict()
  .refine(
    (model) =>
      (model.coverageProbability === undefined) !==
      (model.coverageFactor === undefined),
    {
      message: uiText(
        "Informe a probabilidade de abrangência ou o fator de abrangência, um dos dois",
      ),
      path: ["coverageProbability"],
    },
  )
  .refine(
    (model) =>
      (model.coverageFactor === undefined) ===
      (model.coverageFactorProbability === undefined),
    {
      message: uiText(
        "Um fator de abrangência fixo declara a probabilidade de abrangência que ele dá",
      ),
      path: ["coverageFactorProbability"],
    },
  )
  .refine(
    (model) =>
      model.coverageFactor === undefined ||
      (model.degreesOfFreedomRule === undefined &&
        model.dominantContributionCoverage === undefined),
    {
      message: uiText(
        "Um fator de abrangência fixo não toma graus de liberdade nem trata uma contribuição dominante: essas escolhas acompanham a probabilidade de abrangência",
      ),
      path: ["degreesOfFreedomRule"],
    },
  );

export type MethodMeasurementModel = z.infer<
  typeof MethodMeasurementModelSchema
>;

const MethodValidationOperatorSchema = z.enum(METHOD_VALIDATION_OPERATORS);
type MethodValidationOperator = z.infer<typeof MethodValidationOperatorSchema>;

const StructuredMethodValidationSchema = z.object({
  leftExpression: z.string().min(1, uiText("Expressão esquerda é obrigatória")),
  operator: MethodValidationOperatorSchema,
  rightExpression: z.string().min(1, uiText("Expressão direita é obrigatória")),
  message: z.string().min(1, uiText("Mensagem é obrigatória")),
  severity: z.enum(METHOD_VALIDATION_SEVERITIES),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type MethodValidation = z.infer<typeof StructuredMethodValidationSchema>;

const LegacyMethodValidationSchema = z
  .object({
    expression: z.string().min(1, uiText("Expressão é obrigatória")),
    message: z.string().min(1, uiText("Mensagem é obrigatória")),
    severity: z.enum(METHOD_VALIDATION_SEVERITIES),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .transform((validation) =>
    normalizeLegacyMethodValidationExpression(validation),
  );

const MethodValidationSchema = z.union([
  StructuredMethodValidationSchema,
  LegacyMethodValidationSchema,
]);

const MethodVariableBindingSchema = z.discriminatedUnion("source", [
  z.object({
    key: z
      .string()
      .min(1, uiText("Chave é obrigatória"))
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_]*$/,
        uiText(
          "Chave deve começar com letra e conter apenas letras, números e underscore",
        ),
      ),
    label: z.string().optional(),
    source: z.literal("data_field"),
    fieldKey: z.string().min(1, uiText("Campo é obrigatório")),
  }),
  z.object({
    key: z
      .string()
      .min(1, uiText("Chave é obrigatória"))
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_]*$/,
        uiText(
          "Chave deve começar com letra e conter apenas letras, números e underscore",
        ),
      ),
    label: z.string().optional(),
    source: z.literal("table_column"),
    fieldKey: z.string().min(1, uiText("Tabela é obrigatória")),
    columnKey: z.string().min(1, uiText("Coluna é obrigatória")),
  }),
  z.object({
    key: z
      .string()
      .min(1, uiText("Chave é obrigatória"))
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_]*$/,
        uiText(
          "Chave deve começar com letra e conter apenas letras, números e underscore",
        ),
      ),
    label: z.string().optional(),
    source: z.literal("table_statistic"),
    fieldKey: z.string().min(1, uiText("Tabela é obrigatória")),
    columnKey: z.string().min(1, uiText("Coluna é obrigatória")),
    statistic: z.enum(TABLE_STATISTICS),
  }),
  z.object({
    key: z
      .string()
      .min(1, uiText("Chave é obrigatória"))
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_]*$/,
        uiText(
          "Chave deve começar com letra e conter apenas letras, números e underscore",
        ),
      ),
    label: z.string().optional(),
    source: z.literal("environment"),
    field: z.enum(ENVIRONMENT_FIELDS),
  }),
  z.object({
    key: z
      .string()
      .min(1, uiText("Chave é obrigatória"))
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_]*$/,
        uiText(
          "Chave deve começar com letra e conter apenas letras, números e underscore",
        ),
      ),
    label: z.string().optional(),
    source: z.literal("standard"),
    standardId: z.number().int().positive().optional(),
    valueKey: z.string().min(1, uiText("Valor do padrão é obrigatório")),
  }),
  z.object({
    key: z
      .string()
      .min(1, uiText("Chave é obrigatória"))
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_]*$/,
        uiText(
          "Chave deve começar com letra e conter apenas letras, números e underscore",
        ),
      ),
    label: z.string().optional(),
    source: z.literal("standard_channel"),
    standardId: z.number().int().positive().optional(),
    channelKey: z.string().min(1, uiText("Canal do padrão é obrigatório")),
    property: z.enum(STANDARD_CHANNEL_PROPERTIES),
  }),
]);
export type MethodVariableBinding = z.infer<typeof MethodVariableBindingSchema>;

function normalizeMethodValidationInput(validation: unknown): MethodValidation {
  return MethodValidationSchema.parse(validation);
}

export function normalizeMethodValidationsInput(
  validations: unknown,
): MethodValidation[] {
  if (!Array.isArray(validations)) return [];
  return validations.map((validation) =>
    normalizeMethodValidationInput(validation),
  );
}

function normalizeLegacyMethodValidationExpression(validation: {
  expression: string;
  message: string;
  severity: "error" | "warning";
  metadata?: Record<string, unknown>;
}): MethodValidation {
  const match = validation.expression.match(
    /^\s*(.+?)\s*(<=|>=|==|!=|<|>)\s*(.+?)\s*$/,
  );

  return {
    leftExpression: match?.[1]?.trim() || validation.expression,
    operator: parseMethodValidationOperator(match?.[2]),
    rightExpression: match?.[3]?.trim() || "0",
    message: validation.message,
    severity: validation.severity,
    metadata: validation.metadata,
  };
}

function parseMethodValidationOperator(
  operator: string | undefined,
): MethodValidationOperator {
  switch (operator) {
    case "<=":
    case ">":
    case ">=":
    case "==":
    case "!=":
      return operator;
    default:
      return "!=";
  }
}

const MethodTypeBComponentSchema = z.object({
  name: z.string().min(1, uiText("Nome é obrigatório")),
  value: z.number().positive(uiText("Valor deve ser positivo")),
  distribution: z.enum(UNCERTAINTY_DISTRIBUTIONS),
  coverageFactor: z.number().positive().optional(),
  divisor: z.number().positive().optional(),
  degreesOfFreedom: z.number().positive().optional().default(50),
});

export type MethodTypeBComponent = z.infer<typeof MethodTypeBComponentSchema>;

const MethodCertificateContentSectionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("paragraphs"),
    title: z.string().trim(),
    paragraphs: z.array(z.string().trim()).default([]),
  }),
  z.object({
    kind: z.literal("definition_list"),
    title: z.string().trim(),
    items: z
      .array(
        z.object({
          term: z.string().trim(),
          definition: z.string().trim(),
        }),
      )
      .default([]),
  }),
  z.object({
    kind: z.literal("bullets"),
    title: z.string().trim().optional(),
    items: z.array(z.string().trim()).default([]),
  }),
]);

const decisionRuleBase = {
  specification: z.string().trim().min(1).max(2000),
  conformanceProbabilityOnCertificate: z.boolean(),
};

const MethodGuardBandSchema = z.object({
  basis: z.enum(GUARD_BAND_BASES),
  multiplier: z.string().refine(isPositiveDecimal),
});

export const MethodDecisionRuleSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("simple_acceptance"), ...decisionRuleBase }),
    z.object({
      kind: z.enum(["guarded_acceptance", "guarded_rejection", "non_binary"]),
      guardBand: MethodGuardBandSchema,
      ...decisionRuleBase,
    }),
  ])
  .refine((rule) => decisionRuleProblem(rule) === null, {
    message: uiText(
      "O multiplicador da banda de guarda não está entre os valores da ILAC-G8 para esta regra",
    ),
  });

export const MethodCertificateContentSchema = z.object({
  procedureCode: z.string().trim().optional(),
  referenceStandards: z.array(z.string().trim()).default([]),
  certifiedValuesDisplay: z.enum(CERTIFICATE_SECTION_DISPLAYS).optional(),
  massCompositionDisplay: z.enum(CERTIFICATE_SECTION_DISPLAYS).optional(),
  uncertaintyBudgetDisplay: z.enum(CERTIFICATE_SECTION_DISPLAYS).optional(),
  decisionRule: MethodDecisionRuleSchema.optional(),
  sections: z.array(MethodCertificateContentSectionSchema).default([]),
});

export type MethodCertificateContent = z.infer<
  typeof MethodCertificateContentSchema
>;

export const MethodCoverageSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("probability"),
    probability: z.string().refine(isDecimalStrictlyBetweenZeroAndOne, {
      message: uiText(
        "Probabilidade de abrangência deve ser um decimal entre 0 e 1",
      ),
    }),
    degreesOfFreedomRule: z.enum(DEGREES_OF_FREEDOM_RULES).optional(),
  }),
  z.object({
    kind: z.literal("factor"),
    factor: z.string().refine(isPositiveDecimal),
    probability: z.string().refine(isDecimalStrictlyBetweenZeroAndOne, {
      message: uiText(
        "Probabilidade de abrangência deve ser um decimal entre 0 e 1",
      ),
    }),
  }),
]);

export type MethodCoverage = z.infer<typeof MethodCoverageSchema>;

export const MethodPooledRepeatabilitySchema = z
  .object({
    key: z
      .string()
      .min(1, uiText("Chave é obrigatória"))
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_]*$/,
        uiText(
          "Chave deve começar com letra e conter apenas letras, números e underscore",
        ),
      ),
    label: z.string().min(1, uiText("Rótulo é obrigatório")),
    unit: z.string().optional(),
    standardDeviation: z.union([z.string().min(1), z.number()]),
    degreesOfFreedom: z.union([z.string().min(1), z.number()]),
    basis: z
      .string()
      .min(
        1,
        uiText(
          "Diga de onde vem a repetibilidade combinada: as séries, quantas leituras cada uma e quando",
        ),
      ),
  })
  .strict();

export type MethodPooledRepeatability = z.infer<
  typeof MethodPooledRepeatabilitySchema
>;

const CurveFitKeySchema = z
  .string()
  .min(1, uiText("Chave é obrigatória"))
  .regex(
    /^[a-zA-Z][a-zA-Z0-9_]*$/,
    uiText(
      "Chave deve começar com letra e conter apenas letras, números e underscore",
    ),
  );

function curveFitSourceSchema(message: string) {
  return z.discriminatedUnion(
    "kind",
    [
      z
        .object({ kind: z.literal("column"), columnKey: CurveFitKeySchema })
        .strict(),
      z.object({ kind: z.literal("formula"), key: CurveFitKeySchema }).strict(),
      z.object({ kind: z.literal("model"), key: CurveFitKeySchema }).strict(),
    ],
    { error: message },
  );
}

export const MethodCurveFitSchema = z
  .object({
    key: CurveFitKeySchema,
    label: z.string().min(1, uiText("Rótulo é obrigatório")),
    tableKey: CurveFitKeySchema,
    x: curveFitSourceSchema(uiText("Escolha de onde vem o x da curva")),
    y: curveFitSourceSchema(uiText("Escolha de onde vem o y da curva")),
    uncertainty: z.enum(["stated", "residuals"], {
      error: uiText("Escolha como a incerteza de y entra no ajuste"),
    }),
    degree: z
      .number({ error: uiText("Informe o grau do polinômio, de 0 a 10") })
      .int()
      .min(0, uiText("O grau vai de 0 a 10"))
      .max(10, uiText("O grau vai de 0 a 10")),
    intercept: z.boolean({
      error: uiText("Diga se a curva tem termo constante ou passa pela origem"),
    }),
    center: z.union([z.string().min(1), z.number()]).optional(),
    evaluateAt: z.array(z.union([z.string().min(1), z.number()])).optional(),
    coverageProbability: z.union([z.string().min(1), z.number()]),
    degreesOfFreedomRule: z.enum(DEGREES_OF_FREEDOM_RULES),
    sharedQuantities: z.array(CurveFitKeySchema).optional(),
    xUnit: z.string().optional(),
    outputUnit: z.string().optional(),
    reporting: z
      .object({ includeInCertificate: z.boolean() })
      .strict()
      .optional(),
    metadata: z
      .record(
        z.string(),
        z.union([z.string(), z.number(), z.boolean(), z.null()]),
      )
      .optional(),
  })
  .strict();

export type MethodCurveFit = z.infer<typeof MethodCurveFitSchema>;

export const CreateMethodSchema = z.object({
  assetTypeId: z.coerce.number().nullable().optional(),
  name: z.string().min(2, uiText("Nome deve ter pelo menos 2 caracteres")),
  description: z.string().nullable().optional(),
  dataFields: z
    .array(MethodInputFieldSchema)
    .min(1, uiText("Defina pelo menos um campo de entrada")),
  variableBindings: z.array(MethodVariableBindingSchema).default([]),
  formulas: z.array(MethodFormulaSchema).default([]),
  measurementModels: z.array(MethodMeasurementModelSchema).default([]),
  coverage: MethodCoverageSchema.nullable().optional(),
  pooledRepeatabilities: z.array(MethodPooledRepeatabilitySchema).default([]),
  curveFits: z.array(MethodCurveFitSchema).default([]),
  validations: z.array(MethodValidationSchema).default([]),
  uncertaintyParams: z.array(MethodTypeBComponentSchema).default([]),
  certificateContent: MethodCertificateContentSchema.nullable().optional(),
});

export const UpdateMethodSchema = CreateMethodSchema.partial().extend({
  variableBindings: z.array(MethodVariableBindingSchema).optional(),
  formulas: z.array(MethodFormulaSchema).optional(),
  measurementModels: z.array(MethodMeasurementModelSchema).optional(),
  pooledRepeatabilities: z.array(MethodPooledRepeatabilitySchema).optional(),
  curveFits: z.array(MethodCurveFitSchema).optional(),
  validations: z.array(MethodValidationSchema).optional(),
  uncertaintyParams: z.array(MethodTypeBComponentSchema).optional(),
});

export const METHOD_TEMPLATE_LANGUAGES = [
  "pt-BR",
  "en",
  "fr-CA",
  "es",
  "de",
  "fr-FR",
  "it",
  "nl",
  "pl",
  "pt-PT",
] as const;

export type MethodTemplateLanguage = (typeof METHOD_TEMPLATE_LANGUAGES)[number];

export const MethodTemplateLanguageSchema = z.enum(METHOD_TEMPLATE_LANGUAGES);

export function isMethodTemplateLanguage(
  value: unknown,
): value is MethodTemplateLanguage {
  return METHOD_TEMPLATE_LANGUAGES.some((language) => language === value);
}

export const MethodTemplatesQuerySchema = z.object({
  language: MethodTemplateLanguageSchema.optional(),
});

export const FromTemplateSchema = z.object({
  templateKey: z.string().min(1, uiText("templateKey é obrigatório")),
  language: MethodTemplateLanguageSchema.optional(),
  assetTypeId: z.coerce.number().nullable().optional(),
  name: z
    .string()
    .min(2, uiText("Nome deve ter pelo menos 2 caracteres"))
    .optional(),
  acknowledgements: z.object({
    readVerificarAndOmitted: z.literal(true),
    acceptsVerificationDuty: z.literal(true),
    understandsDraftGate: z.literal(true),
    acknowledgedAt: z.string(),
    templateVersion: z.number(),
    acceptedVerificarRefs: z.array(z.string()),
  }),
});

export const ListMethodsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  status: MethodStatusSchema.optional(),
  assetTypeId: z.coerce.number().optional(),
  query: z.string().optional(),
  includeArchived: queryFlag.optional().default(false),
});

export const ReturnMethodToDraftSchema = z.object({
  reason: z.string().trim().min(3, uiText("Motivo é obrigatório")),
});

const LaboratoryValidationDecimalSchema = z
  .string()
  .trim()
  .refine(isStrictDecimalText, {
    message: uiText("Escreva o valor como um número decimal, com ponto"),
  });

export const LaboratoryMethodValidationComparisonSchema = z.object({
  scenarioKey: z.string().trim().min(1, uiText("Escolha o cenário comparado")),
  resultKey: z.string().trim().min(1, uiText("Escolha o resultado comparado")),
  row: z
    .number()
    .int()
    .min(
      0,
      uiText(
        "A linha do resultado comparado é contada a partir de 0: a primeira linha da tabela do cenário é 0",
      ),
    )
    .nullable(),
  referenceValue: LaboratoryValidationDecimalSchema,
  referenceExpandedUncertainty: LaboratoryValidationDecimalSchema.nullable(),
});

export const LaboratoryMethodValidationSchema = z.object({
  intendedUse: z
    .string()
    .trim()
    .min(
      1,
      uiText(
        "Descreva o uso pretendido: o que o método mede, em que faixa e para quê",
      ),
    ),
  requirements: z
    .string()
    .trim()
    .min(
      1,
      uiText(
        "Descreva os requisitos que o método precisa cumprir, como a incerteza alvo",
      ),
    ),
  reference: z
    .string()
    .trim()
    .min(
      1,
      uiText(
        "Diga com que resultado de referência o laboratório comparou o método e de onde ele vem",
      ),
    ),
  comparisons: z
    .array(LaboratoryMethodValidationComparisonSchema)
    .min(
      1,
      uiText("Registre ao menos uma comparação com o resultado de referência"),
    ),
  statement: z
    .string()
    .trim()
    .min(
      1,
      uiText(
        "Declare se o método é adequado ao uso pretendido, e com que limites",
      ),
    ),
});

export type LaboratoryMethodValidation = z.infer<
  typeof LaboratoryMethodValidationSchema
>;

export const CurrencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(isIsoCurrencyCode, {
    error: uiText("Moeda inválida. Use um código ISO 4217, como BRL ou CAD"),
  });

export const CreateServiceSchema = z.object({
  name: z.string().min(2, uiText("Nome deve ter pelo menos 2 caracteres")),
  description: z.string().optional(),
  methodId: z.coerce.number().optional().nullable(),
  assetTypeId: z.coerce.number().optional().nullable(),
  price: z.coerce
    .number()
    .int(uiText("Preço deve ser um número inteiro (centavos)"))
    .min(0, uiText("Preço não pode ser negativo"))
    .optional()
    .nullable(),
  currency: CurrencyCodeSchema.optional(),
  tat: z.coerce
    .number()
    .int(uiText("Prazo deve ser um número inteiro"))
    .min(1, uiText("Prazo deve ser pelo menos 1 dia"))
    .optional()
    .nullable(),
  isActive: z.boolean().optional().default(true),
});

export type CreateServiceInput = z.infer<typeof CreateServiceSchema>;

export const UpdateServiceSchema = CreateServiceSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export type UpdateServiceInput = z.infer<typeof UpdateServiceSchema>;

export const ListServicesQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  query: z.string().optional(),
  assetTypeId: z.coerce.number().optional(),
  methodId: z.coerce.number().optional(),
  isActive: queryFlag.optional(),
});

export const CreateMaterialSchema = z.object({
  name: z.string().min(2, uiText("Nome deve ter pelo menos 2 caracteres")),
  description: z.string().optional().nullable(),
  sku: z
    .string()
    .trim()
    .min(1, uiText("Código não pode ser vazio"))
    .max(64, uiText("Código deve ter no máximo 64 caracteres"))
    .optional()
    .nullable(),
  unit: z.string().trim().min(1).max(32).default("un"),
  unitCostCents: z.coerce
    .number()
    .int(uiText("Custo deve ser um número inteiro (centavos)"))
    .min(0, uiText("Custo não pode ser negativo"))
    .optional()
    .nullable(),
  unitPriceCents: z.coerce
    .number()
    .int(uiText("Preço deve ser um número inteiro (centavos)"))
    .min(0, uiText("Preço não pode ser negativo"))
    .optional()
    .nullable(),
  controlsStock: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});

export type CreateMaterialInput = z.infer<typeof CreateMaterialSchema>;

export const UpdateMaterialSchema = CreateMaterialSchema.partial().extend({
  unit: z.string().trim().min(1).max(32).optional(),
  controlsStock: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export type UpdateMaterialInput = z.infer<typeof UpdateMaterialSchema>;

export const ListMaterialsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  query: z.string().optional(),
  controlsStock: queryFlag.optional(),
  isActive: queryFlag.optional(),
});

export const AdjustMaterialStockSchema = z.object({
  quantityOnHand: z.coerce
    .number()
    .min(0, uiText("Quantidade não pode ser negativa"))
    .finite(),
});

export const ReferenceStandardStatusSchema = z.enum(
  REFERENCE_STANDARD_STATUSES,
);

export type ReferenceStandardStatus = z.infer<
  typeof ReferenceStandardStatusSchema
>;

export const UncertaintyDistributionSchema = z.enum(["normal", "rectangular"]);

export type UncertaintyDistribution = z.infer<
  typeof UncertaintyDistributionSchema
>;

const ReferenceStandardMetrologyPointSchema = z.object({
  reference: z.coerce.number().nullable().optional(),
  indication: z.coerce.number().nullable().optional(),
  meanReading: z.coerce.number().nullable().optional(),
  correction: z.coerce.number().nullable().optional(),
  uncertainty: z.coerce.number().positive().nullable().optional(),
  unit: z.string().min(1, uiText("Unidade é obrigatória")),
  coverageFactor: z.coerce.number().positive().nullable().optional(),
  degreesOfFreedom: z.coerce.number().positive().nullable().optional(),
  degreesOfFreedomOperator: z
    .enum(["exact", "greater_than", "infinity"])
    .default("exact"),
  repeatability: z.coerce.number().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const ReferenceStandardMetrologyChannelSchema = z.object({
  key: z.string().min(1, uiText("Canal é obrigatório")),
  label: z.string().min(1, uiText("Nome do canal é obrigatório")),
  quantity: z.string().min(1, uiText("Grandeza é obrigatória")),
  value: z.coerce.number().nullable().optional(),
  correction: z.coerce.number().nullable().optional(),
  uncertainty: z.coerce.number().positive().nullable().optional(),
  unit: z.string().min(1, uiText("Unidade é obrigatória")),
  coverageFactor: z.coerce.number().positive().nullable().optional(),
  drift: z.coerce.number().nullable().optional(),
  notes: z.string().nullable().optional(),
  points: z.array(ReferenceStandardMetrologyPointSchema).default([]),
});

const ReferenceStandardMassValueSchema = z.object({
  nominal: z.string().min(1, uiText("Valor nominal é obrigatório")),
  authentication: z.string().nullable().optional(),
  value: z.coerce.number({
    message: uiText("Valor certificado é obrigatório"),
  }),
  uncertainty: z.coerce
    .number()
    .positive(uiText("Incerteza deve ser positiva")),
  unit: z.string().min(1, uiText("Unidade é obrigatória")),
  maxError: z.coerce.number().nullable().optional(),
  drift: z.coerce.number().nullable().optional(),
  buoyancy: z.coerce.number().nullable().optional(),
  coverageFactor: z.coerce.number().positive().nullable().optional(),
});

const ReferenceStandardCompositionProfileSchema = z.object({
  profileKey: z.string().min(1, uiText("Perfil é obrigatório")),
  profileClass: z.string().nullable().optional(),
  nominal: z.string().min(1, uiText("Valor nominal é obrigatório")),
  value: z.coerce.number({
    message: uiText("Valor certificado é obrigatório"),
  }),
  uncertainty: z.coerce
    .number()
    .positive(uiText("Incerteza deve ser positiva")),
  unit: z.string().min(1, uiText("Unidade é obrigatória")),
  maxError: z.coerce.number().nullable().optional(),
  drift: z.coerce.number().nullable().optional(),
  buoyancy: z.coerce.number().nullable().optional(),
  coverageFactor: z.coerce.number().positive().nullable().optional(),
  quantityAvailable: z.coerce.number().nullable().optional(),
});

export const MassCompositionProfileCreateSchema = z.object({
  profileKey: z.string().trim().min(1, uiText("Perfil é obrigatório")),
  profileClass: z.string().trim().min(1, uiText("Classe é obrigatória")),
  nominal: z.string().trim().min(1, uiText("Valor nominal é obrigatório")),
  nominalG: z.coerce.number().positive(uiText("Nominal (g) deve ser positivo")),
  value: z.coerce.number({ message: uiText("Valor é obrigatório") }),
  uncertainty: z.coerce
    .number()
    .positive(uiText("Incerteza deve ser positiva")),
  unit: z.string().trim().min(1, uiText("Unidade é obrigatória")).default("g"),
  maxError: z.coerce.number().nullable().optional(),
  drift: z.coerce.number().nullable().optional(),
  buoyancy: z.coerce.number().nullable().optional(),
  coverageFactor: z.coerce.number().positive().nullable().optional(),
  quantityAvailable: z.coerce
    .number()
    .int()
    .nonnegative()
    .nullable()
    .optional(),
});

export const MassCompositionProfileUpdateSchema =
  MassCompositionProfileCreateSchema.partial().extend({
    unit: z.string().trim().min(1, uiText("Unidade é obrigatória")).optional(),
  });

const ReferenceStandardMetrologyDataSchema = z
  .object({
    version: z.literal(1).default(1),
    channels: z.array(ReferenceStandardMetrologyChannelSchema).default([]),
    massValues: z.array(ReferenceStandardMassValueSchema).default([]),
    compositionProfiles: z
      .array(ReferenceStandardCompositionProfileSchema)
      .default([]),
    notes: z.string().nullable().optional(),
  })
  .default({
    version: 1,
    channels: [],
    massValues: [],
    compositionProfiles: [],
  });

const ReferenceStandardCertificateDocumentSchema = z.object({
  documentId: z.number(),
  r2Key: z.string(),
  fileName: z.string(),
  fileSize: z.number(),
  sha256: z.string(),
  uploadedAt: z.string().or(z.date()),
  certificateNumber: z.string(),
  calibrationDate: z.string().or(z.date()),
  nextCalibrationDate: z.string().or(z.date()),
});

const CertifiedValueSchema = z.object({
  nominal: z.string().min(1, uiText("Valor nominal e obrigatorio")),
  authentication: z.string().nullable().optional(),
  value: z.coerce.number({
    message: uiText("Valor certificado e obrigatorio"),
  }),
  uncertainty: z.coerce
    .number()
    .positive(uiText("Incerteza deve ser positiva")),
  unit: z.string().min(1, uiText("Unidade e obrigatoria")),
  maxError: z.coerce.number().nullable().optional(),
  drift: z.coerce.number().nullable().optional(),
  buoyancy: z.coerce.number().nullable().optional(),
  coverageFactor: z.coerce.number().positive().nullable().optional(),
  compositionProfile: z.boolean().optional(),
  profileKey: z.string().nullable().optional(),
  profileClass: z.string().nullable().optional(),
  profileQuantityAvailable: z.coerce.number().nullable().optional(),
});

const CalibrationProviderFields = {
  calibrationProviderAccreditationNumber: z
    .string()
    .trim()
    .max(60)
    .optional()
    .nullable(),
  calibrationProviderMraRecognized: z.boolean().optional(),
};

export function providerAccreditationIssue(input: {
  calibrationProviderAccreditationNumber?: string | null;
  calibrationProviderMraRecognized?: boolean;
}): string | null {
  return input.calibrationProviderMraRecognized === true &&
    !input.calibrationProviderAccreditationNumber?.trim()
    ? translateUiText(
        uiText(
          "Informe o número de acreditação do laboratório que calibrou o padrão",
        ),
      )
    : null;
}

export const CreateReferenceStandardSchema = z
  .object({
    name: z.string().min(2, uiText("Nome deve ter pelo menos 2 caracteres")),
    kind: ReferenceStandardKindSchema.default("generic_scalar"),
    type: z.string().optional(),
    serialNumber: z.string().min(1, uiText("Número de série é obrigatório")),
    manufacturer: z.string().optional(),
    model: z.string().optional(),
    certificateNumber: z
      .string()
      .min(1, uiText("Número do certificado é obrigatório")),
    calibratedBy: z.string().optional(),
    ...CalibrationProviderFields,
    calibrationDate: z
      .string()
      .min(1, uiText("Data de calibração é obrigatória")),
    nextCalibrationDate: z
      .string()
      .min(1, uiText("Próxima calibração é obrigatória")),
    referenceValue: z.coerce.number().optional().nullable(),
    uncertainty: z.coerce.number().positive().optional().nullable(),
    uncertaintyUnit: z.string().optional().nullable(),
    coverageFactor: z.coerce.number().positive().default(2.0),
    distribution: UncertaintyDistributionSchema.default("normal"),
    drift: z.coerce.number().optional().nullable(),
    certifiedValues: z.array(CertifiedValueSchema).optional().nullable(),
    metrologyData: ReferenceStandardMetrologyDataSchema.optional().nullable(),
    status: ReferenceStandardStatusSchema.default("ACTIVE"),
  })
  .refine(
    (data) => {
      const hasSingleValue =
        data.referenceValue != null && data.uncertainty != null;
      const hasMultiValue =
        data.certifiedValues && data.certifiedValues.length > 0;
      const hasTypedMetrology =
        (data.metrologyData?.channels.length ?? 0) > 0 ||
        (data.metrologyData?.massValues.length ?? 0) > 0 ||
        (data.metrologyData?.compositionProfiles.length ?? 0) > 0;
      return hasSingleValue || hasMultiValue || hasTypedMetrology;
    },
    {
      message: uiText(
        "Informe os dados metrológicos do padrão, como canais, valores de massa ou valor de referência",
      ),
    },
  )
  .refine((data) => providerAccreditationIssue(data) === null, {
    message: uiText(
      "Informe o número de acreditação do laboratório que calibrou o padrão",
    ),
    path: ["calibrationProviderAccreditationNumber"],
  });

export type CreateReferenceStandardInput = z.infer<
  typeof CreateReferenceStandardSchema
>;

export const UpdateReferenceStandardSchema = z.object({
  name: z.string().min(2).optional(),
  type: z.string().optional().nullable(),
  kind: ReferenceStandardKindSchema.optional(),
  serialNumber: z.string().min(1).optional(),
  manufacturer: z.string().optional().nullable(),
  model: z.string().optional().nullable(),
  certificateNumber: z.string().min(1).optional(),
  calibratedBy: z.string().optional().nullable(),
  ...CalibrationProviderFields,
  calibrationDate: z.string().optional(),
  nextCalibrationDate: z.string().optional(),
  referenceValue: z.coerce.number().optional().nullable(),
  uncertainty: z.coerce.number().positive().optional().nullable(),
  uncertaintyUnit: z.string().optional().nullable(),
  coverageFactor: z.coerce.number().positive().optional(),
  distribution: UncertaintyDistributionSchema.optional(),
  drift: z.coerce.number().optional().nullable(),
  certifiedValues: z.array(CertifiedValueSchema).optional().nullable(),
  metrologyData: ReferenceStandardMetrologyDataSchema.optional().nullable(),
  status: ReferenceStandardStatusSchema.optional(),
});

export type UpdateReferenceStandardInput = z.infer<
  typeof UpdateReferenceStandardSchema
>;

export const RenewCertificateSchema = z
  .object({
    certificateNumber: z
      .string()
      .min(1, uiText("Número do certificado é obrigatório")),
    calibratedBy: z.string().optional(),
    ...CalibrationProviderFields,
    calibrationDate: z
      .string()
      .min(1, uiText("Data de calibração é obrigatória")),
    nextCalibrationDate: z
      .string()
      .min(1, uiText("Próxima calibração é obrigatória")),
    referenceValue: z.coerce.number().optional().nullable(),
    uncertainty: z.coerce.number().positive().optional().nullable(),
    uncertaintyUnit: z.string().optional().nullable(),
    coverageFactor: z.coerce.number().positive().optional(),
    certifiedValues: z.array(CertifiedValueSchema).optional().nullable(),
    metrologyData: ReferenceStandardMetrologyDataSchema.optional().nullable(),
    reason: z.string().min(1, uiText("Motivo da renovação é obrigatório")),
  })
  .refine((data) => providerAccreditationIssue(data) === null, {
    message: uiText(
      "Informe o número de acreditação do laboratório que calibrou o padrão",
    ),
    path: ["calibrationProviderAccreditationNumber"],
  })
  .refine((data) => renewalCarriesValues(data), {
    message: uiText(
      "Informe os valores do novo certificado (incerteza, valores certificados ou canais)",
    ),
    path: ["uncertainty"],
  })
  .refine(
    (data) =>
      !data.calibrationDate ||
      !data.nextCalibrationDate ||
      data.nextCalibrationDate.slice(0, 10) >=
        data.calibrationDate.slice(0, 10),
    {
      message: uiText(
        "A próxima calibração não pode ser anterior à data de calibração",
      ),
      path: ["nextCalibrationDate"],
    },
  );

function renewalCarriesValues(data: {
  uncertainty?: number | null;
  certifiedValues?: ReadonlyArray<unknown> | null;
  metrologyData?: {
    channels?: ReadonlyArray<unknown>;
    massValues?: ReadonlyArray<unknown>;
    compositionProfiles?: ReadonlyArray<unknown>;
  } | null;
}): boolean {
  return (
    (data.uncertainty !== undefined && data.uncertainty !== null) ||
    (data.certifiedValues?.length ?? 0) > 0 ||
    (data.metrologyData?.channels?.length ?? 0) > 0 ||
    (data.metrologyData?.massValues?.length ?? 0) > 0 ||
    (data.metrologyData?.compositionProfiles?.length ?? 0) > 0
  );
}

export type RenewCertificateInput = z.infer<typeof RenewCertificateSchema>;

export const ListReferenceStandardsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  query: z.string().optional(),
  status: ReferenceStandardStatusSchema.optional(),
  expiringWithinDays: z.coerce.number().optional(),
});

export {
  CERTIFICATE_ISSUED_JOB_STATUSES,
  IN_FLIGHT_JOB_STATUSES,
  JOB_STATUS,
  JobStatusSchema,
  OPEN_JOB_STATUSES,
  type JobStatus,
} from "./job-status";

export const CreateJobSchema = z.object({
  assetId: z.coerce.number().min(1, uiText("Instrumento é obrigatório")),
  serviceId: z.coerce.number().min(1, uiText("Serviço é obrigatório")),
  technicianId: z.string().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  sourceServiceOrderId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .nullable(),
});

export type CreateJobInput = z.infer<typeof CreateJobSchema>;

export const UpdateJobSchema = z.object({
  technicianId: z.string().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  status: JobStatusSchema.optional(),
});

export const AssignTechnicianSchema = z.object({
  technicianId: z.string().min(1, uiText("Técnico é obrigatório")),
});

const EnvironmentReadingSchema = z
  .string()
  .refine(isStrictDecimalText)
  .nullable();

const EnvironmentalDataSchema = z.object({
  temperature: EnvironmentReadingSchema,
  humidity: EnvironmentReadingSchema,
  pressure: EnvironmentReadingSchema,
});

export type EnvironmentalDataInput = z.infer<typeof EnvironmentalDataSchema>;

const CalibrationLocationTypeSchema = z.enum(CALIBRATION_LOCATION_TYPES);

const CalibrationLocationInputSchema = z.object({
  type: CalibrationLocationTypeSchema,
  addressText: z
    .string()
    .trim()
    .min(1, uiText("Local da calibração é obrigatório")),
  notes: z.string().trim().optional().nullable(),
});

export type CalibrationLocationInput = z.infer<
  typeof CalibrationLocationInputSchema
>;

const CalibrationPhaseModeSchema = z.enum(CALIBRATION_PHASE_MODES);

const CalibrationPhaseInputSchema = z.object({
  blocks: z.record(
    z.string(),
    z.object({
      mode: CalibrationPhaseModeSchema,
      reason: z.string().trim().optional().nullable(),
    }),
  ),
});

export type CalibrationPhaseInput = z.infer<typeof CalibrationPhaseInputSchema>;

export const SubmitForReviewSchema = z.object({
  selectedStandardIds: z.array(z.number()).optional(),
  data: z.record(z.string(), z.unknown()),
  results: z.record(z.string(), z.unknown()).optional(),
  environment: EnvironmentalDataSchema.optional(),
  performedAt: z.string().datetime().optional(),
  backdateReason: z.string().trim().min(1).optional(),
  calibrationLocation: CalibrationLocationInputSchema.optional(),
  calibrationPhases: CalibrationPhaseInputSchema.optional(),
});

export const ApproveJobSchema = z.object({
  reason: z.string().optional(),
  environmentalJustification: z.string().optional(),
  scopeOverrideJustification: z.string().max(1000).optional(),
  outsideScopeConfirmed: z.boolean().optional(),
  unexaminedDoubtsConfirmed: z.boolean().optional(),
});

export const RejectJobSchema = z.object({
  reason: z.string().min(1, uiText("Motivo da rejeição é obrigatório")),
});

export const CancelJobSchema = z.object({
  reason: z.string().min(1, uiText("Motivo do cancelamento é obrigatório")),
});

export const AmendJobSchema = z.object({
  reason: z
    .string()
    .min(10, uiText("Motivo da retificação deve ter pelo menos 10 caracteres")),
  certificateLanguage: CertificateLanguageSchema.optional(),
});

export const StandardSnapshotSchema = z.object({
  id: z.number(),
  name: z.string(),
  kind: ReferenceStandardKindSchema.optional(),
  type: z.string().nullable().optional(),
  certificateNumber: z.string(),
  calibratedBy: z.string().nullable().optional(),
  calibrationDate: z.string(),
  nextCalibrationDate: z.string().nullable().optional(),
  uncertainty: z.number().nullable(),
  uncertaintyUnit: z.string().nullable(),
  coverageFactor: z.number(),
  distribution: UncertaintyDistributionSchema,
  drift: z.number().nullable(),
  certifiedValues: z.array(CertifiedValueSchema).nullable(),
  metrologyData: ReferenceStandardMetrologyDataSchema.nullable().optional(),
  certificateDocument:
    ReferenceStandardCertificateDocumentSchema.nullable().optional(),
});

export const EnvironmentalLimitsSchema = z.object({
  assetTypeId: z.number().nullable(),
  temperatureMin: z.number().nullable(),
  temperatureMax: z.number().nullable(),
  humidityMin: z.number().nullable(),
  humidityMax: z.number().nullable(),
  pressureMin: z.number().nullable(),
  pressureMax: z.number().nullable(),
});

export const QuantityKindSchema = z.enum([
  "mass",
  "length",
  "temperature",
  "pressure",
  "volume",
  "time",
  "torque",
  "humidity",
  "force",
  "voltage",
  "current",
  "resistance",
  "frequency",
]);

export const CmcTypeSchema = z.enum(["fixed", "linear"]);

export const AccreditedScopeLineSchema = z
  .object({
    id: z.number().optional(),
    quantityKind: QuantityKindSchema,
    rangeMin: z.number(),
    rangeMax: z.number(),
    rangeUnit: MeasurementUnitSchema,
    cmcType: CmcTypeSchema.default("fixed"),
    cmcA: z.number().nonnegative(uiText("CMC deve ser positiva")),
    cmcB: z.number().nonnegative().nullable().optional(),
    cmcUnit: MeasurementUnitSchema,
    coverageFactor: z.number().positive().optional(),
    description: z.string().max(500).nullable().optional(),
    validFrom: calendarDayInputSchema.nullable().optional(),
    validUntil: calendarDayInputSchema.nullable().optional(),
    assetTypeId: z.number().int().positive().nullable().optional(),
    methodRootIds: z
      .array(z.number().int().positive())
      .max(200)
      .nullable()
      .optional(),
    accreditationId: z.number().int().positive().nullable().optional(),
  })
  .refine((line) => line.rangeMax >= line.rangeMin, {
    message: uiText(
      "Faixa inválida: o limite superior deve ser maior que o inferior",
    ),
    path: ["rangeMax"],
  })
  .refine((line) => line.cmcType === "fixed" || line.cmcB != null, {
    message: uiText("CMC linear exige o coeficiente por unidade de leitura"),
    path: ["cmcB"],
  })
  .refine((line) => line.cmcType === "linear" || line.cmcA > 0, {
    message: uiText("CMC fixa deve ser maior que zero"),
    path: ["cmcA"],
  });

export const METHOD_DEVIATIONS_MAX_LENGTH = 2000;

export const ExecuteJobSchema = z.object({
  selectedStandardIds: z.array(z.number()).optional(),
  data: z.record(z.string(), z.unknown()),
  results: z.record(z.string(), z.unknown()).optional(),
  environment: EnvironmentalDataSchema.optional(),
  performedAt: z.string().datetime().optional(),
  calibrationLocation: CalibrationLocationInputSchema.optional(),
  calibrationPhases: CalibrationPhaseInputSchema.optional(),
  methodDeviations: z
    .string()
    .max(METHOD_DEVIATIONS_MAX_LENGTH)
    .optional()
    .nullable(),
});

export type ExecuteJobInput = z.input<typeof ExecuteJobSchema>;

export const ListJobsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  query: z.string().optional(),
  status: JobStatusSchema.optional(),
  customerId: z.coerce.number().optional(),
  assetId: z.coerce.number().optional(),
  serviceId: z.coerce.number().optional(),
  technicianId: z.string().optional(),
  dueSoon: queryFlag.optional(),
  overdue: queryFlag.optional(),
});

const NotificationTypeSchema = z.enum(NOTIFICATION_TYPES);

export const ListNotificationsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  status: NotificationStatusSchema.optional(),
  type: NotificationTypeSchema.optional(),
  priority: NotificationPrioritySchema.optional(),
});

const NotificationPreferencesMapSchema = z.record(
  z.string(),
  NotificationChannelPreferenceSchema,
);

export const UpdateNotificationPreferencesSchema = z.object({
  preferences: NotificationPreferencesMapSchema.optional(),
  emailEnabled: z.boolean().optional(),
  notifySelfActions: z.boolean().optional(),
  digestFrequency: DigestFrequencySchema.optional(),
});

export const NonConformanceDispositionSchema = z.enum([
  "rework",
  "scrap",
  "use_as_is",
  "concession",
]);

export const NonConformanceStatusSchema = z.enum(NON_CONFORMANCE_STATUSES);

export const SetDispositionSchema = z
  .object({
    disposition: NonConformanceDispositionSchema,
    justification: z.string().optional(),
  })
  .refine(
    (data) => {
      if (
        (data.disposition === "use_as_is" ||
          data.disposition === "concession") &&
        (!data.justification || data.justification.length < 10)
      ) {
        return false;
      }
      return true;
    },
    {
      message: uiText(
        "Justificativa com pelo menos 10 caracteres é obrigatória para disposição 'uso como esta' ou 'concessão'",
      ),
    },
  );

export const ResolveNonConformanceSchema = z.object({
  correctionTaken: z
    .string()
    .min(10, uiText("Correção tomada deve ter pelo menos 10 caracteres")),
});

export const EscalateToCapaSchema = z.object({
  rootCauseAnalysis: z.string().optional(),
  actionPlan: z.string().optional(),
  dueDate: z.string().optional().nullable(),
  responsibleId: z.string().optional().nullable(),
});

export const ListNonConformancesQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  query: z.string().optional(),
  status: NonConformanceStatusSchema.optional(),
  type: NonConformanceTypeSchema.optional(),
  jobId: z.coerce.number().optional(),
});

const CorrectiveActionStatusSchema = z.enum(CORRECTIVE_ACTION_STATUSES);

export const UpdateCorrectiveActionSchema = z.object({
  title: z.string().min(5).optional(),
  description: z.string().min(10).optional(),
  source: CorrectiveActionSourceSchema.optional(),
  sourceReference: z.string().optional().nullable(),
  type: CorrectiveActionTypeSchema.optional(),
  severity: CorrectiveActionSeveritySchema.optional(),
  category: CorrectiveActionCategorySchema.optional(),
  actionPlan: z.string().min(10).optional(),
  responsibleId: z.string().min(1).optional(),
  dueDate: z.string().optional().nullable(),
  rootCauseAnalysis: z.string().optional().nullable(),
  rootCauseAnalysisMethod: RootCauseAnalysisMethodSchema.optional().nullable(),
  preventiveMeasures: z.string().optional().nullable(),
});

export const ImplementCorrectiveActionSchema = z.object({
  implementationEvidence: z
    .string()
    .min(
      10,
      uiText("Evidencia de implementação deve ter pelo menos 10 caracteres"),
    ),
});

export const CAPA_INDEPENDENCE_JUSTIFICATION_MIN_LENGTH = 30;
const CAPA_INDEPENDENCE_JUSTIFICATION_MAX_LENGTH = 1000;

export const VerifyCorrectiveActionSchema = z.object({
  effectivenessConfirmed: z.boolean(),
  verificationNotes: z
    .string()
    .min(10, uiText("Notas de verificação devem ter pelo menos 10 caracteres")),
  independenceJustification: z
    .string()
    .trim()
    .min(
      CAPA_INDEPENDENCE_JUSTIFICATION_MIN_LENGTH,
      `A justificativa deve ter pelo menos ${CAPA_INDEPENDENCE_JUSTIFICATION_MIN_LENGTH} caracteres`,
    )
    .max(CAPA_INDEPENDENCE_JUSTIFICATION_MAX_LENGTH)
    .optional(),
});

export const CloseCorrectiveActionSchema = z.object({
  reason: z.string().optional(),
});

export const ListCorrectiveActionsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  query: z.string().optional(),
  status: CorrectiveActionStatusSchema.optional(),
  severity: CorrectiveActionSeveritySchema.optional(),
  category: CorrectiveActionCategorySchema.optional(),
  source: CorrectiveActionSourceSchema.optional(),
  type: CorrectiveActionTypeSchema.optional(),
  responsibleId: z.string().optional(),
  overdue: queryFlag.optional(),
});

const CompetenceStatusSchema = z.enum(COMPETENCE_STATUSES);

export const TrainingTypeSchema = z.enum([
  "internal",
  "external",
  "ojt",
  "proficiency_test",
]);

const TrainingStatusSchema = z.enum(TRAINING_STATUSES);

export const CreateCompetenceRequestSchema = z.object({
  userId: z.string().min(1, uiText("Técnico é obrigatório")),
  assetTypeId: z.coerce.number().optional().nullable(),
  scopeDescription: z
    .string()
    .min(5, uiText("Descrição do escopo deve ter pelo menos 5 caracteres")),
});

export const UpdatePersonnelCompetenceSchema = z.object({
  scopeDescription: z.string().min(5).optional(),
  notes: z.string().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
});

export const AssignTrainingSchema = z.object({
  trainingRecordIds: z
    .array(z.number())
    .min(1, uiText("Selecione pelo menos um treinamento")),
});

export const EvaluateCompetenceSchema = z.object({
  passed: z.boolean(),
  notes: z.string().optional().nullable(),
  qualifiedAt: z.string().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
});

export const CancelCompetenceSchema = z.object({
  notes: z.string().optional().nullable(),
});

export const ListPersonnelCompetenceQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  userId: z.string().optional(),
  assetTypeId: z.coerce.number().optional(),
  status: CompetenceStatusSchema.optional(),
  expiringWithinDays: z.coerce.number().optional(),
});

export const CreateTrainingRecordSchema = z.object({
  userId: z.string().min(1, uiText("Técnico é obrigatório")),
  competenceId: z.coerce.number().optional().nullable(),
  title: z.string().min(3, uiText("Título deve ter pelo menos 3 caracteres")),
  type: TrainingTypeSchema,
  provider: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  startDate: z.string().min(1, uiText("Data de início é obrigatória")),
  endDate: z.string().optional().nullable(),
  hoursCompleted: z.coerce.number().int().min(0).optional().nullable(),
  score: z.coerce.number().optional().nullable(),
  passingScore: z.coerce.number().optional().nullable(),
  passed: z.boolean().optional().nullable(),
});

export const UpdateTrainingRecordSchema = z.object({
  title: z.string().min(3).optional(),
  type: TrainingTypeSchema.optional(),
  status: TrainingStatusSchema.optional(),
  provider: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  startDate: z.string().optional(),
  endDate: z.string().optional().nullable(),
  hoursCompleted: z.coerce.number().int().min(0).optional().nullable(),
  score: z.coerce.number().optional().nullable(),
  passingScore: z.coerce.number().optional().nullable(),
  passed: z.boolean().optional().nullable(),
});

export const ListTrainingRecordsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  userId: z.string().optional(),
  competenceId: z.coerce.number().optional(),
  status: TrainingStatusSchema.optional(),
  type: TrainingTypeSchema.optional(),
});
