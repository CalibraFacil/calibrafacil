import { describe, expect, it } from "vitest";
import { RETENTION_RECORD_CLASSES } from "@calibra-facil/shared/country/privacy-vocabulary";

import {
  renderDataSubjectExportHtml,
  renderDpaHtml,
  renderPrivacyNoticeTemplate,
  renderSubprocessorsHtml,
  type PrivacyDocumentInput,
} from "./PrivacyDocumentsHtml.js";
import {
  PRIVACY_DOCUMENT_LANGUAGES,
  PRIVACY_DOCUMENT_MESSAGES,
} from "./messages/index.js";

const CLAUSE_NUMBER =
  /§|\bart\.|\bartigo\b|\bartículo\b|\barticle\s+\d|\bArtikel\b|\bartykuł\b|\bsection\s+\d|\bclause\s+\d/i;

const INPUT: PrivacyDocumentInput = {
  lab: {
    name: "Laboratório Exemplo <Ltda>",
    address: "Rua A, 10, Porto Alegre",
    identifiers: ["CNPJ 11.222.333/0001-81"],
  },
  officer: {
    name: "Ana Souza",
    title: "Encarregada",
    email: "privacidade@example.com",
    phone: null,
  },
  lawName: "a Lei Geral de Proteção de Dados Pessoais (LGPD)",
  subprocessors: [
    {
      service: "Object storage",
      purpose: "object_storage",
      provider: "Cloudflare R2",
      host: "example.r2.cloudflarestorage.com",
      selfHosted: false,
    },
    {
      service: "Gotenberg",
      purpose: "pdf_rendering",
      provider: "Gotenberg",
      host: "gotenberg",
      selfHosted: true,
    },
  ],
  retention: RETENTION_RECORD_CLASSES.map((recordClass) => ({
    recordClass,
    years: 10,
    minimumYears: recordClass === "billing_documents" ? 5 : null,
    basis: "lab_policy",
  })),
  generatedOn: "2026-12-15",
};

function text(html: string): string {
  return html.replace(/<[^>]+>/g, " ");
}

describe("privacy documents", { timeout: 60_000 }, () => {
  it.each(PRIVACY_DOCUMENT_LANGUAGES)(
    "the DPA in %s is marked as a template, lists the sub-processors and every retention class, and escapes lab data",
    (language) => {
      const html = renderDpaHtml(INPUT, language);
      const messages = PRIVACY_DOCUMENT_MESSAGES[language];
      expect(html.startsWith("<!doctype html>")).toBe(true);
      expect(html).toContain(`lang="${language}"`);
      expect(html).toContain(messages.templateBanner);
      expect(html).toContain("Cloudflare R2");
      expect(html).toContain("Laboratório Exemplo &lt;Ltda&gt;");
      for (const recordClass of RETENTION_RECORD_CLASSES) {
        expect(html).toContain(messages.retention.classes[recordClass]);
      }
      expect(text(html)).not.toMatch(CLAUSE_NUMBER);
    },
  );

  it.each(PRIVACY_DOCUMENT_LANGUAGES)(
    "the sub-processor list in %s says which services run on the lab's own servers",
    (language) => {
      const html = renderSubprocessorsHtml(INPUT, language);
      const messages = PRIVACY_DOCUMENT_MESSAGES[language].subprocessors;
      expect(html).toContain(messages.selfHosted);
      expect(html).toContain(messages.thirdParty);
    },
  );

  it.each(PRIVACY_DOCUMENT_LANGUAGES)(
    "the privacy notice template in %s fills the lab's identity and contact and names no article",
    (language) => {
      const notice = renderPrivacyNoticeTemplate(
        {
          labName: "Lab X",
          address: "Street 1",
          contact: "privacy@example.com",
          authority: "Authority Y",
          lawName: "Law Z",
          marketingOptIn: true,
        },
        language,
      );
      expect(notice).toContain("Lab X");
      expect(notice).toContain("privacy@example.com");
      expect(notice).toContain("Authority Y");
      expect(notice).toContain("Law Z");
      expect(notice).not.toMatch(CLAUSE_NUMBER);
    },
  );

  it("every language translates the template banner, not just copies English", () => {
    const banners = new Set(
      PRIVACY_DOCUMENT_LANGUAGES.map(
        (language) => PRIVACY_DOCUMENT_MESSAGES[language].templateBanner,
      ),
    );
    expect(banners.size).toBe(PRIVACY_DOCUMENT_LANGUAGES.length);
  });

  it("the data export lists each section, says when one is empty and gives the reason a record is kept", () => {
    const html = renderDataSubjectExportHtml(
      {
        labName: "Lab X",
        subjectLabel: "Ana <ana@example.com>",
        generatedOn: "2026-12-15",
        sections: [
          {
            key: "contact",
            rows: [{ name: "Ana", email: "ana@example.com", primary: true }],
          },
          { key: "consent", rows: [] },
        ],
        kept: [
          {
            record: "issued_certificates",
            count: 3,
            reason: "issued_certificates",
          },
        ],
      },
      "en",
    );
    expect(html).toContain("ana@example.com");
    expect(html).toContain("Ana &lt;ana@example.com&gt;");
    expect(html).toContain("No records.");
    expect(html).toContain("Issued certificates are regulated records");
  });
});
