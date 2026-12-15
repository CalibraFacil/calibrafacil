import type {
  RetentionBasis,
  RetentionKeptReason,
  RetentionRecordClass,
} from "@calibra-facil/shared/country/privacy-vocabulary";

export const PRIVACY_DOCUMENT_LANGUAGES = [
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

export type PrivacyDocumentLanguage =
  (typeof PRIVACY_DOCUMENT_LANGUAGES)[number];

export type SubprocessorPurpose =
  | "object_storage"
  | "email"
  | "pdf_rendering"
  | "erp";

export type PrivacyNoticeTemplateInput = {
  labName: string;
  address: string;
  contact: string;
  authority: string;
  lawName: string;
  marketingOptIn: boolean;
};

export type PrivacyDocumentMessages = {
  templateBanner: string;
  generatedOn: (date: string) => string;
  notProvided: string;
  dpa: {
    title: string;
    intro: string;
    selfHostedNote: string;
    partiesTitle: string;
    controller: string;
    processor: string;
    processorPlaceholder: string;
    lawTitle: string;
    law: (lawName: string) => string;
    subjectTitle: string;
    subjectText: string;
    natureTitle: string;
    natureText: string;
    dataTitle: string;
    dataItems: readonly string[];
    subjectsTitle: string;
    subjectsItems: readonly string[];
    obligationsTitle: string;
    obligationsItems: readonly string[];
    subprocessorsTitle: string;
    retentionTitle: string;
    retentionIntro: string;
    transfersTitle: string;
    transfersText: string;
    contactTitle: string;
    signaturesTitle: string;
    signatureName: string;
    signatureDate: string;
  };
  subprocessors: {
    title: string;
    intro: string;
    empty: string;
    service: string;
    purpose: string;
    provider: string;
    location: string;
    hosting: string;
    selfHosted: string;
    thirdParty: string;
    purposes: Record<SubprocessorPurpose, string>;
    notListed: string;
  };
  retention: {
    recordClass: string;
    period: string;
    minimum: string;
    basis: string;
    years: (count: number) => string;
    none: string;
    classes: Record<RetentionRecordClass, string>;
    bases: Record<RetentionBasis, string>;
  };
  officer: {
    name: string;
    title: string;
    email: string;
    phone: string;
  };
  noticeTemplate: (input: PrivacyNoticeTemplateInput) => string;
  dataExport: {
    title: string;
    intro: string;
    laboratory: string;
    subject: string;
    generatedAt: string;
    sections: {
      contact: string;
      consent: string;
      portalAccess: string;
      invitations: string;
      serviceOrders: string;
      requests: string;
    };
    none: string;
    keptTitle: string;
    keptIntro: string;
    keptReasons: Record<RetentionKeptReason, string>;
  };
};
