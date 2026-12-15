/** @jsxImportSource react */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  RetentionBasis,
  RetentionKeptReason,
  RetentionRecordClass,
} from "@calibra-facil/shared/country/privacy-vocabulary";

import {
  PRIVACY_DOCUMENT_MESSAGES,
  type PrivacyDocumentLanguage,
  type PrivacyDocumentMessages,
  type PrivacyNoticeTemplateInput,
  type SubprocessorPurpose,
} from "./messages/index.js";

export type PrivacyLabParty = {
  name: string;
  address: string | null;
  identifiers: readonly string[];
};

export type PrivacyOfficerData = {
  name: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
};

export type SubprocessorRow = {
  service: string;
  purpose: SubprocessorPurpose;
  provider: string;
  host: string | null;
  selfHosted: boolean;
};

export type RetentionRow = {
  recordClass: RetentionRecordClass;
  years: number;
  minimumYears: number | null;
  basis: RetentionBasis;
};

export type PrivacyDocumentInput = {
  lab: PrivacyLabParty;
  officer: PrivacyOfficerData;
  lawName: string;
  subprocessors: readonly SubprocessorRow[];
  retention: readonly RetentionRow[];
  generatedOn: string;
};

export type DataExportValue = string | number | boolean | null;

export type DataExportSection = {
  key: keyof PrivacyDocumentMessages["dataExport"]["sections"];
  rows: readonly Record<string, DataExportValue>[];
};

export type DataExportInput = {
  labName: string;
  subjectLabel: string;
  generatedOn: string;
  sections: readonly DataExportSection[];
  kept: readonly {
    record: string;
    count: number;
    reason: RetentionKeptReason;
  }[];
};

const STYLES = `
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: "Geist", "Helvetica Neue", Arial, sans-serif; font-size: 10.5pt; color: #111; line-height: 1.45; }
  h1 { font-size: 16pt; margin: 0 0 6px; }
  h2 { font-size: 12pt; margin: 18px 0 6px; }
  .banner { border: 1px solid #b45309; background: #fffbeb; color: #78350f; padding: 8px 10px; margin: 0 0 14px; font-weight: 600; }
  .muted { color: #555; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0; }
  th, td { border: 1px solid #ccc; padding: 4px 6px; text-align: left; vertical-align: top; font-size: 9.5pt; }
  th { background: #f4f4f5; }
  ul { margin: 4px 0 4px 18px; padding: 0; }
  .signatures { display: flex; gap: 24px; margin-top: 12px; }
  .signature { flex: 1; border-top: 1px solid #111; padding-top: 4px; margin-top: 36px; }
  pre { white-space: pre-wrap; font-family: inherit; }
`;

function Page({
  language,
  title,
  children,
}: {
  language: PrivacyDocumentLanguage;
  title: string;
  children: ReactNode;
}) {
  return (
    <html lang={language}>
      <head>
        <meta charSet="utf-8" />
        <title>{title}</title>
        <style>{STYLES}</style>
      </head>
      <body>{children}</body>
    </html>
  );
}

function render(node: ReactNode): string {
  return `<!doctype html>${renderToStaticMarkup(node)}`;
}

function OfficerBlock({
  officer,
  messages,
}: {
  officer: PrivacyOfficerData;
  messages: PrivacyDocumentMessages;
}) {
  const rows: [string, string | null][] = [
    [messages.officer.name, officer.name],
    [messages.officer.title, officer.title],
    [messages.officer.email, officer.email],
    [messages.officer.phone, officer.phone],
  ];
  return (
    <table>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label}>
            <th>{label}</th>
            <td>{value ?? messages.notProvided}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SubprocessorTable({
  rows,
  messages,
}: {
  rows: readonly SubprocessorRow[];
  messages: PrivacyDocumentMessages;
}) {
  const m = messages.subprocessors;
  if (rows.length === 0) return <p>{m.empty}</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>{m.service}</th>
          <th>{m.purpose}</th>
          <th>{m.provider}</th>
          <th>{m.location}</th>
          <th>{m.hosting}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.purpose}:${row.service}`}>
            <td>{row.service}</td>
            <td>{m.purposes[row.purpose]}</td>
            <td>{row.provider}</td>
            <td>{row.host ?? "—"}</td>
            <td>{row.selfHosted ? m.selfHosted : m.thirdParty}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RetentionTable({
  rows,
  messages,
}: {
  rows: readonly RetentionRow[];
  messages: PrivacyDocumentMessages;
}) {
  const m = messages.retention;
  return (
    <table>
      <thead>
        <tr>
          <th>{m.recordClass}</th>
          <th>{m.period}</th>
          <th>{m.minimum}</th>
          <th>{m.basis}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.recordClass}>
            <td>{m.classes[row.recordClass]}</td>
            <td>{m.years(row.years)}</td>
            <td>
              {row.minimumYears === null ? m.none : m.years(row.minimumYears)}
            </td>
            <td>{m.bases[row.basis]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function renderDpaHtml(
  input: PrivacyDocumentInput,
  language: PrivacyDocumentLanguage,
): string {
  const messages = PRIVACY_DOCUMENT_MESSAGES[language];
  const m = messages.dpa;
  return render(
    <Page language={language} title={m.title}>
      <p className="banner">{messages.templateBanner}</p>
      <h1>{m.title}</h1>
      <p className="muted">{messages.generatedOn(input.generatedOn)}</p>
      <p>{m.intro}</p>
      <p className="muted">{m.selfHostedNote}</p>
      <h2>{m.partiesTitle}</h2>
      <table>
        <tbody>
          <tr>
            <th>{m.controller}</th>
            <td>
              <div>{input.lab.name}</div>
              <div>{input.lab.address ?? messages.notProvided}</div>
              {input.lab.identifiers.map((identifier) => (
                <div key={identifier}>{identifier}</div>
              ))}
            </td>
          </tr>
          <tr>
            <th>{m.processor}</th>
            <td>{m.processorPlaceholder}</td>
          </tr>
        </tbody>
      </table>
      <h2>{m.lawTitle}</h2>
      <p>{m.law(input.lawName)}</p>
      <h2>{m.subjectTitle}</h2>
      <p>{m.subjectText}</p>
      <h2>{m.natureTitle}</h2>
      <p>{m.natureText}</p>
      <h2>{m.dataTitle}</h2>
      <ul>
        {m.dataItems.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <h2>{m.subjectsTitle}</h2>
      <ul>
        {m.subjectsItems.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <h2>{m.obligationsTitle}</h2>
      <ul>
        {m.obligationsItems.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <h2>{m.transfersTitle}</h2>
      <p>{m.transfersText}</p>
      <h2>{m.contactTitle}</h2>
      <OfficerBlock officer={input.officer} messages={messages} />
      <h2>{m.subprocessorsTitle}</h2>
      <SubprocessorTable rows={input.subprocessors} messages={messages} />
      <p className="muted">{messages.subprocessors.notListed}</p>
      <h2>{m.retentionTitle}</h2>
      <p className="muted">{m.retentionIntro}</p>
      <RetentionTable rows={input.retention} messages={messages} />
      <h2>{m.signaturesTitle}</h2>
      <div className="signatures">
        <div className="signature">
          {m.controller}: {m.signatureName} · {m.signatureDate}
        </div>
        <div className="signature">
          {m.processor}: {m.signatureName} · {m.signatureDate}
        </div>
      </div>
    </Page>,
  );
}

export function renderSubprocessorsHtml(
  input: PrivacyDocumentInput,
  language: PrivacyDocumentLanguage,
): string {
  const messages = PRIVACY_DOCUMENT_MESSAGES[language];
  const m = messages.subprocessors;
  return render(
    <Page language={language} title={m.title}>
      <p className="banner">{messages.templateBanner}</p>
      <h1>{m.title}</h1>
      <p className="muted">
        {input.lab.name} · {messages.generatedOn(input.generatedOn)}
      </p>
      <p>{m.intro}</p>
      <SubprocessorTable rows={input.subprocessors} messages={messages} />
      <p className="muted">{m.notListed}</p>
      <h2>{messages.dpa.contactTitle}</h2>
      <OfficerBlock officer={input.officer} messages={messages} />
    </Page>,
  );
}

export function renderPrivacyNoticeTemplate(
  input: PrivacyNoticeTemplateInput,
  language: PrivacyDocumentLanguage,
): string {
  return PRIVACY_DOCUMENT_MESSAGES[language].noticeTemplate(input);
}

function formatValue(value: DataExportValue): string {
  if (value === null) return "—";
  if (typeof value === "boolean") return value ? "✓" : "✗";
  return String(value);
}

export function renderDataSubjectExportHtml(
  input: DataExportInput,
  language: PrivacyDocumentLanguage,
): string {
  const messages = PRIVACY_DOCUMENT_MESSAGES[language];
  const m = messages.dataExport;
  return render(
    <Page language={language} title={m.title}>
      <h1>{m.title}</h1>
      <p>{m.intro}</p>
      <table>
        <tbody>
          <tr>
            <th>{m.laboratory}</th>
            <td>{input.labName}</td>
          </tr>
          <tr>
            <th>{m.subject}</th>
            <td>{input.subjectLabel}</td>
          </tr>
          <tr>
            <th>{m.generatedAt}</th>
            <td>{input.generatedOn}</td>
          </tr>
        </tbody>
      </table>
      {input.sections.map((section) => {
        const columns = [
          ...new Set(section.rows.flatMap((row) => Object.keys(row))),
        ];
        return (
          <section key={section.key}>
            <h2>{m.sections[section.key]}</h2>
            {section.rows.length === 0 ? (
              <p className="muted">{m.none}</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    {columns.map((column) => (
                      <th key={column}>{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {section.rows.map((row) => (
                    <tr key={JSON.stringify(row)}>
                      {columns.map((column) => (
                        <td key={column}>{formatValue(row[column] ?? null)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        );
      })}
      {input.kept.length > 0 ? (
        <section>
          <h2>{m.keptTitle}</h2>
          <p>{m.keptIntro}</p>
          <ul>
            {input.kept.map((item) => (
              <li key={`${item.record}:${item.reason}`}>
                {item.record} ({item.count}): {m.keptReasons[item.reason]}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Page>,
  );
}
