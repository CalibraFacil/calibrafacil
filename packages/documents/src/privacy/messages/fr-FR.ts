import type { PrivacyDocumentMessages } from "./types.js";

export const frFR: PrivacyDocumentMessages = {
  templateBanner:
    "Template. Not legal advice: have it reviewed by a lawyer before you sign or publish it.",
  generatedOn: (date) => `Generated on ${date}`,
  notProvided: "[fill in]",
  dpa: {
    title: "Data processing agreement (template)",
    intro:
      "This agreement describes how the processor handles personal data on behalf of the controller while providing the laboratory management system.",
    selfHostedNote:
      "If the laboratory runs the system on its own infrastructure, it is both controller and processor: use this template with its hosting provider and with each sub-processor listed below.",
    partiesTitle: "Parties",
    controller: "Controller",
    processor: "Processor",
    processorPlaceholder: "[processor name, address and identifier]",
    lawTitle: "Applicable law",
    law: (lawName) => `This agreement follows ${lawName}.`,
    subjectTitle: "Subject matter and duration",
    subjectText:
      "Processing of personal data needed to run the laboratory management system, for the term of the service agreement and until the data is returned or deleted.",
    natureTitle: "Nature and purpose",
    natureText:
      "Storing, organising, retrieving, sending by e-mail and generating documents (calibration records, certificates, quotes, service orders, billing documents and the customer portal).",
    dataTitle: "Types of data",
    dataItems: [
      "Contact details of customer staff: name, e-mail, phone and job title.",
      "Customer portal accounts: e-mail, name and sign-in events.",
      "Laboratory staff accounts: name, e-mail, signature and competences.",
      "Names on technical records, certificates and in the audit trail.",
    ],
    subjectsTitle: "Data subjects",
    subjectsItems: [
      "Contacts of the laboratory's customers.",
      "Customer portal users.",
      "Laboratory staff.",
    ],
    obligationsTitle: "Processor obligations",
    obligationsItems: [
      "Process the data only on the controller's documented instructions.",
      "Ensure that the people authorised to process the data are bound to confidentiality.",
      "Keep technical and organisational security measures appropriate to the risk.",
      "Engage sub-processors only with the controller's authorisation and under the same obligations as this agreement.",
      "Help the controller answer data-subject requests.",
      "Help the controller with security, breach notification and impact assessments.",
      "Notify the controller of any personal data breach without undue delay.",
      "At the end of the service, return or delete the data unless the law requires it to be kept.",
      "Make available the information needed to demonstrate compliance and allow audits.",
    ],
    subprocessorsTitle: "Annex 1: sub-processors",
    retentionTitle: "Annex 2: retention periods",
    retentionIntro:
      "Periods configured by the laboratory on the date of this document. Regulated records are never deleted before their minimum period.",
    transfersTitle: "International transfers",
    transfersText:
      "[Describe the transfer mechanism if any sub-processor is outside the laboratory's country or region.]",
    contactTitle: "Privacy contact",
    signaturesTitle: "Signatures",
    signatureName: "Name and title",
    signatureDate: "Date",
  },
  subprocessors: {
    title: "Sub-processors",
    intro:
      "Services that process personal data in this installation, according to the server's current configuration and the laboratory's active integrations.",
    empty: "No third-party service is configured.",
    service: "Service",
    purpose: "Purpose",
    provider: "Provider",
    location: "Address",
    hosting: "Hosting",
    selfHosted: "Self-hosted (no third party)",
    thirdParty: "Third party",
    purposes: {
      object_storage: "File and PDF storage",
      email: "Sending e-mail",
      pdf_rendering: "PDF generation",
      erp: "ERP integration",
    },
    notListed:
      "The provider hosting the server and the database is not visible in the configuration: add it.",
  },
  retention: {
    recordClass: "Record class",
    period: "Period",
    minimum: "Minimum",
    basis: "Basis",
    years: (count) => (count === 1 ? "1 year" : `${count} years`),
    none: "—",
    classes: {
      calibration_records: "Calibration records and certificates",
      raw_data: "Raw data",
      billing_documents: "Billing and tax documents",
      quotes: "Quotes",
      service_orders: "Service orders",
      customer_contacts: "Customer contacts",
      audit_trail: "Audit trail",
      portal_accounts: "Portal accounts",
      communications: "E-mails and notifications",
    },
    bases: {
      legal_minimum: "Legal period",
      accreditation: "Accreditation",
      lab_policy: "Laboratory policy",
      storage_limitation: "Storage limitation",
    },
  },
  officer: {
    name: "Name",
    title: "Title",
    email: "E-mail",
    phone: "Phone",
  },
  noticeTemplate: (input) =>
    [
      `Privacy notice of ${input.labName}`,
      "",
      `Who handles your data: ${input.labName}, ${input.address}.`,
      "",
      "Data we handle: name, e-mail, phone and job title of our customers' contact people, and customer portal sign-in data.",
      "",
      "What we use it for: performing the calibration services you order, issuing certificates, quotes, service orders and billing documents, running the customer portal, and meeting legal and accreditation obligations.",
      "",
      input.marketingOptIn
        ? "Marketing messages: we send them only with your consent, which you can withdraw at any time."
        : "Marketing messages: you can object at any time, through the link in each message or the contact below.",
      "",
      "How long we keep it: for the laboratory's retention periods. Certificates, tax documents and the audit trail are kept for as long as the law and accreditation require.",
      "",
      "Who we share it with: the providers that host the system and send e-mail, and the ERP we use, always under contract.",
      "",
      `Your rights: access, correction, erasure, portability and objection. Contact: ${input.contact}.`,
      "",
      `Applicable law: ${input.lawName}. You may also complain to ${input.authority}.`,
    ].join("\n"),
  dataExport: {
    title: "Personal data",
    intro:
      "A copy of the personal data the laboratory holds about the data subject below, on the date shown.",
    laboratory: "Laboratory",
    subject: "Data subject",
    generatedAt: "Generated on",
    sections: {
      contact: "Contact",
      consent: "Consent to marketing messages",
      portalAccess: "Portal access",
      invitations: "Portal invitations",
      serviceOrders: "Service orders",
      requests: "Data-subject requests",
    },
    none: "No records.",
    keptTitle: "Records kept",
    keptIntro:
      "These records are not deleted by an erasure request, for the reason shown:",
    keptReasons: {
      legal_hold: "Active legal hold",
      issued_certificates: "Issued certificates are regulated records",
      issued_billing_documents: "Issued billing documents have a legal period",
      audit_trail: "The audit trail is never altered",
      service_order_record: "The service order is part of the technical record",
      other_laboratories:
        "The portal account is also used by another laboratory",
    },
  },
};
