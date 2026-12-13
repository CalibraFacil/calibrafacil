/** @jsxImportSource react */
import {
  accreditationNumberText,
  resolveAccreditationScheme,
} from "@calibra-facil/shared/accreditation";

import {
  AccreditationSealSvg,
  AccreditationTextMark,
} from "@calibra-facil/accreditation-seal";
import { DEFAULT_CERTIFICATE_LANGUAGE } from "@calibra-facil/shared/certificate-language";
import {
  CERTIFICATE_LANGUAGE_STYLES,
  CERTIFICATE_PAGE_STYLES,
} from "./certificate-styles.js";
import {
  certificateMessages,
  fillMessage,
  type CertificateMessages,
} from "./messages/index.js";
import type {
  CalibrationCertificateData,
  CertificateEccentricity,
  CertificateRepeatability,
  CertificateResultTable,
  CertificateStandard,
} from "./types.js";

function Section(props: {
  index: number;
  title: string;
  keepTogether?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={props.keepTogether ? "section section--keep" : "section"}
    >
      <h2>
        {props.index}. {props.title}
      </h2>
      {props.children}
    </section>
  );
}

function FieldRow(props: {
  label: string;
  value?: string | null;
  mono?: boolean;
  wide?: boolean;
}) {
  if (!props.value) return null;
  return (
    <div className={props.wide ? "field field--wide" : "field"}>
      <span className="field__label">{props.label}</span>
      <span
        className={
          props.mono ? "field__value field__value--mono" : "field__value"
        }
      >
        {props.value}
      </span>
    </div>
  );
}

function ResultTable({
  table,
  m,
}: {
  table: CertificateResultTable;
  m: CertificateMessages;
}) {
  const unit = table.unit ? <span className="unit">{table.unit}</span> : null;
  const has = (pick: (row: (typeof table.rows)[number]) => unknown) =>
    table.rows.some((row) => Boolean(pick(row)));

  const showReference = has((row) => row.referenceValue);
  const showIndication = has((row) => row.indication);
  const showK = has((row) => row.coverageFactor);
  const showVeff = has((row) => row.effectiveDegreesOfFreedom);

  return (
    <>
      <table>
        <thead>
          <tr>
            <th>{m.columnPoint}</th>
            {showReference ? (
              <th className="num">
                {m.columnReferenceValue}
                {unit}
              </th>
            ) : null}
            {showIndication ? (
              <th className="num">
                {m.columnIndication}
                {unit}
              </th>
            ) : null}
            <th className="num">
              {m.columnError}
              {unit}
            </th>
            <th className="num">U{unit}</th>
            {showK ? <th className="num no-caps">k</th> : null}
            {showVeff ? <th className="num no-caps">ν(eff)</th> : null}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => (
            <tr key={`${row.point}-${index}`}>
              <td>{row.point}</td>
              {showReference ? (
                <td className="num">{row.referenceValue ?? "—"}</td>
              ) : null}
              {showIndication ? (
                <td className="num">{row.indication ?? "—"}</td>
              ) : null}
              <td className="num">{row.error ?? "—"}</td>
              <td className="num">{row.expandedUncertainty ?? "—"}</td>
              {showK ? (
                <td className="num">{row.coverageFactor ?? "—"}</td>
              ) : null}
              {showVeff ? (
                <td className="num">{row.effectiveDegreesOfFreedom ?? "—"}</td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      {table.note ? <p className="table-note">{table.note}</p> : null}
    </>
  );
}

function RepeatabilityTable({
  data,
  m,
}: {
  data: CertificateRepeatability;
  m: CertificateMessages;
}) {
  const columns = Math.max(...data.rows.map((row) => row.readings.length), 0);
  const unit = data.unit ? <span className="unit">{data.unit}</span> : null;
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>{m.columnCondition}</th>
            {Array.from({ length: columns }, (_, index) => (
              <th className="num" key={index}>
                {m.columnReadingPrefix}
                {index + 1}
                {unit}
              </th>
            ))}
            <th className="num">
              {m.columnRepeatability}
              {unit}
            </th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row.phase}>
              <td>{row.phase}</td>
              {Array.from({ length: columns }, (_, index) => (
                <td className="num" key={index}>
                  {row.readings[index] ?? "—"}
                </td>
              ))}
              <td className="num">{row.value ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.note ? <p className="table-note">{data.note}</p> : null}
    </>
  );
}

function EccentricityBlock({
  data,
  m,
}: {
  data: CertificateEccentricity;
  m: CertificateMessages;
}) {
  const unit = data.unit ? <span className="unit">{data.unit}</span> : null;
  return (
    <>
      <div className="ecc">
        <div className="ecc__table">
          <table>
            <thead>
              <tr>
                <th>{m.columnPosition}</th>
                <th className="num">
                  {m.columnBeforeAdjustment}
                  {unit}
                </th>
                <th className="num">
                  {m.columnAfterAdjustment}
                  {unit}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.position}>
                  <td>{row.position}</td>
                  <td className="num">{row.before ?? "—"}</td>
                  <td className="num">{row.after ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.indicatorSvg ? (
          <div
            className="ecc__diagram"
            dangerouslySetInnerHTML={{ __html: data.indicatorSvg }}
          />
        ) : null}
      </div>
      {data.maxDeviationText ? (
        <p className="table-note">
          {m.maxEccentricityPrefix}
          {data.maxDeviationText}
        </p>
      ) : null}
      {data.note ? <p className="table-note">{data.note}</p> : null}
    </>
  );
}

function StandardsTable({
  standards,
  m,
}: {
  standards: CertificateStandard[];
  m: CertificateMessages;
}) {
  return (
    <table>
      <thead>
        <tr>
          <th>{m.columnStandard}</th>
          <th>{m.columnStandardCertificate}</th>
          <th>{m.columnTraceability}</th>
          <th>{m.columnValidUntil}</th>
        </tr>
      </thead>
      <tbody>
        {standards.map((standard, index) => (
          <tr key={`${standard.certificateNumber}-${index}`}>
            <td>{standard.name}</td>
            <td>{standard.certificateNumber}</td>
            <td>{standard.issuer ?? "—"}</td>
            <td>{standard.validUntilText ?? "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CalibrationCertificateHtml({
  data,
}: {
  data: CalibrationCertificateData;
}) {
  const accreditationScheme = resolveAccreditationScheme(data.lab);
  const accreditationText = accreditationNumberText(data.lab);
  const showSeal = data.accredited && Boolean(accreditationText);
  const language = data.language ?? DEFAULT_CERTIFICATE_LANGUAGE;
  const m = certificateMessages(language);
  const pt = certificateMessages(DEFAULT_CERTIFICATE_LANGUAGE);
  const translated = language !== DEFAULT_CERTIFICATE_LANGUAGE;

  let sectionNumber = 0;
  // oxlint-disable-next-line react/immutability
  const next = () => (sectionNumber += 1);

  return (
    <html lang={language} data-pdf-layout="certificate">
      <head>
        <meta charSet="utf-8" />
        <title>
          {fillMessage(m.htmlTitle, { number: data.certificateNumber })}
        </title>
        <style dangerouslySetInnerHTML={{ __html: CERTIFICATE_PAGE_STYLES }} />
        {translated ? (
          <style
            dangerouslySetInnerHTML={{ __html: CERTIFICATE_LANGUAGE_STYLES }}
          />
        ) : null}
      </head>
      <body>
        <header className="masthead">
          <div className="masthead__lab">
            {data.lab.logoDataUrl ? (
              <img
                className="masthead__logo"
                src={data.lab.logoDataUrl}
                alt=""
              />
            ) : null}
            <p className="masthead__name">{data.lab.name}</p>
            <div className="masthead__meta">
              {data.lab.cnpj ? <div>CNPJ {data.lab.cnpj}</div> : null}
              {data.lab.addressText ? <div>{data.lab.addressText}</div> : null}
              <div>
                {[data.lab.phone, data.lab.email, data.lab.website]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
          </div>
          {showSeal && accreditationScheme.kind === "cgcre" ? (
            <div className="masthead__seal">
              <AccreditationSealSvg
                accreditationNumber={data.lab.accreditationNumber}
              />
            </div>
          ) : null}
          {showSeal && accreditationScheme.kind === "text" ? (
            <AccreditationTextMark
              bodyName={accreditationScheme.bodyName}
              numberText={accreditationText}
              style={{ flex: "0 0 auto", width: "38mm", fontSize: "7pt" }}
            />
          ) : null}
        </header>

        <div className="title-block">
          <h1 className="title">{m.documentTitle}</h1>
          <div className="title__number">{data.certificateNumber}</div>
          {data.supersedesText ? (
            <div className="title__pages">{data.supersedesText}</div>
          ) : null}
        </div>

        <Section index={next()} title={m.sectionCustomer} keepTogether>
          <div className="fields">
            <FieldRow
              label={m.fieldCustomerName}
              value={data.customer.name}
              wide
            />
            <FieldRow label={m.fieldTaxId} value={data.customer.taxId} mono />
            <FieldRow
              label={m.fieldAddress}
              value={data.customer.addressText}
              wide
            />
          </div>
        </Section>

        <Section index={next()} title={m.sectionItem} keepTogether>
          <div className="fields">
            <FieldRow
              label={m.fieldDescription}
              value={data.item.description}
              wide
            />
            <FieldRow
              label={m.fieldManufacturer}
              value={data.item.manufacturer}
            />
            <FieldRow label={m.fieldModel} value={data.item.model} />
            <FieldRow
              label={m.fieldSerialNumber}
              value={data.item.serialNumber}
              mono
            />
            <FieldRow label={m.fieldTag} value={data.item.tag} mono />
            <FieldRow label={m.fieldCapacity} value={data.item.capacityText} />
            <FieldRow label={m.fieldDivision} value={data.item.divisionText} />
            <FieldRow
              label={m.fieldInmetroRegistration}
              value={data.item.inmetroRegistration}
              mono
            />
            <FieldRow
              label={m.fieldConditionOnReceipt}
              value={data.item.conditionOnReceipt}
              wide
            />
            <FieldRow
              label={m.fieldAccessories}
              value={data.item.accessories}
              wide
            />
          </div>
        </Section>

        <Section index={next()} title={m.sectionDatesAndPlace} keepTogether>
          <div className="fields">
            <FieldRow
              label={m.fieldReceivedAt}
              value={data.dates.receivedAtText}
              mono
            />
            <FieldRow
              label={m.fieldPerformedAt}
              value={data.dates.performedAtText}
              mono
            />
            <FieldRow
              label={m.fieldIssuedAt}
              value={data.dates.issuedAtText}
              mono
            />
            <FieldRow
              label={m.fieldCalibratingBody}
              value={data.calibratingBody?.legalName}
              wide
            />
            <FieldRow
              label={m.fieldCalibratingBodyTaxId}
              value={data.calibratingBody?.cnpj}
              mono
            />
            <FieldRow
              label={m.fieldCalibratingBodyAddress}
              value={data.calibratingBody?.addressText}
              wide
            />
            <FieldRow label={m.fieldLocation} value={data.locationText} wide />
          </div>
        </Section>

        <Section index={next()} title={m.sectionMethod} keepTogether>
          <div className="fields">
            <FieldRow label={m.fieldMethod} value={data.method.name} wide />
            <FieldRow
              label={m.fieldProcedure}
              value={data.method.procedureCode}
              mono
            />
            <FieldRow
              label={m.fieldVersion}
              value={
                data.method.version === null ||
                data.method.version === undefined
                  ? null
                  : String(data.method.version)
              }
              mono
            />
            <FieldRow
              label={m.fieldReferences}
              value={data.method.referenceStandards?.join(" · ") ?? null}
              wide
            />
          </div>
        </Section>

        {data.environment ? (
          <Section index={next()} title={m.sectionEnvironment} keepTogether>
            <div className="fields">
              <FieldRow
                label={m.fieldTemperature}
                value={data.environment.temperatureText}
                mono
              />
              <FieldRow
                label={m.fieldHumidity}
                value={data.environment.humidityText}
                mono
              />
              <FieldRow
                label={m.fieldPressure}
                value={data.environment.pressureText}
                mono
              />
            </div>
            {data.environment.outOfLimitsJustification ? (
              <div className="callout">
                <div className="callout__label">{m.environmentOutOfLimits}</div>
                <p className="prose">
                  {data.environment.outOfLimitsJustification}
                </p>
              </div>
            ) : null}
          </Section>
        ) : null}

        <Section index={next()} title={m.sectionStandards}>
          <StandardsTable standards={data.standards} m={m} />
          {data.traceabilityStatementText ? (
            <p className="table-note">{data.traceabilityStatementText}</p>
          ) : null}
        </Section>

        {data.verificationUrl ? (
          <div className="verify">
            {data.qrCodeDataUrl ? (
              <img className="verify__qr" src={data.qrCodeDataUrl} alt="" />
            ) : null}
            <div className="verify__body">
              <div className="verify__label">{m.verificationLabel}</div>
              <p className="verify__hint">{m.verificationHint}</p>
              <div className="verify__url">{data.verificationUrl}</div>
            </div>
          </div>
        ) : null}

        {data.resultTables.map((table) => (
          <Section
            key={table.title}
            index={next()}
            title={table.title}
            keepTogether
          >
            <ResultTable table={table} m={m} />
          </Section>
        ))}

        {data.repeatability ? (
          <Section index={next()} title={m.sectionRepeatability} keepTogether>
            <RepeatabilityTable data={data.repeatability} m={m} />
          </Section>
        ) : null}

        {data.eccentricity ? (
          <Section index={next()} title={m.sectionEccentricity} keepTogether>
            <EccentricityBlock data={data.eccentricity} m={m} />
          </Section>
        ) : null}

        <Section index={next()} title={m.sectionUncertainty} keepTogether>
          <p className="prose">{data.uncertaintyStatement}</p>
        </Section>

        {data.methodDeviations ? (
          <Section
            index={next()}
            title={m.sectionMethodDeviations}
            keepTogether
          >
            <p className="prose">{data.methodDeviations}</p>
          </Section>
        ) : null}

        {data.conformity ? (
          <Section index={next()} title={m.sectionConformity} keepTogether>
            <div className="fields fields--single">
              <FieldRow
                label={m.fieldConformityVerdict}
                value={data.conformity.verdict}
              />
              <FieldRow
                label={m.fieldConformityAppliesTo}
                value={data.conformity.appliesTo}
              />
              <FieldRow
                label={m.fieldConformitySpecification}
                value={data.conformity.specification}
              />
              <FieldRow
                label={m.fieldConformityDecisionRule}
                value={data.conformity.decisionRule}
              />
            </div>
          </Section>
        ) : null}

        {data.observations ? (
          <Section index={next()} title={m.sectionObservations} keepTogether>
            <p className="prose">{data.observations}</p>
          </Section>
        ) : null}

        <div className="signature">
          {data.signatory.placeAndDateText ? (
            <div className="signature__place">
              {data.signatory.placeAndDateText}
            </div>
          ) : null}
          {data.signatory.signatureImageDataUrl ? (
            <img
              className="signature__image"
              src={data.signatory.signatureImageDataUrl}
              alt=""
            />
          ) : null}
          <div className="signature__rule" />
          <div className="signature__name">{data.signatory.name}</div>
          {data.signatory.role ? (
            <div className="signature__role">{data.signatory.role}</div>
          ) : null}
        </div>

        <div className="declarations">
          <ul>
            <li>{m.declarationResultsScope}</li>
            <li>{m.declarationReproduction}</li>
            <li>{m.declarationLegalMetrology}</li>
            {accreditationScheme.kind === "text" ? (
              showSeal ? null : (
                <li>
                  {accreditationScheme.bodyName
                    ? `Os resultados deste certificado não estão cobertos pela acreditação do laboratório (${accreditationScheme.bodyName}).`
                    : "Os resultados deste certificado não estão cobertos pela acreditação do laboratório."}
                </li>
              )
            ) : showSeal ? (
              translated ? (
                <li>
                  <span lang={DEFAULT_CERTIFICATE_LANGUAGE}>
                    {pt.declarationCgcreIlacMra}
                  </span>
                  <span className="prescribed-translation" lang={language}>
                    {fillMessage(m.prescribedTranslation, {
                      text: m.declarationCgcreIlacMra,
                    })}
                  </span>
                </li>
              ) : (
                <li>{m.declarationCgcreIlacMra}</li>
              )
            ) : (
              <li>{m.declarationNotAccredited}</li>
            )}
          </ul>
          {data.provenance ? (
            <div className="provenance">
              {[
                data.provenance.engineVersion
                  ? fillMessage(m.provenanceEngine, {
                      version: data.provenance.engineVersion,
                    })
                  : null,
                data.provenance.methodFingerprint
                  ? fillMessage(m.provenanceMethod, {
                      fingerprint: data.provenance.methodFingerprint,
                    })
                  : null,
                data.provenance.resultFingerprint
                  ? fillMessage(m.provenanceResult, {
                      fingerprint: data.provenance.resultFingerprint,
                    })
                  : null,
              ]
                .filter(Boolean)
                .join("  ·  ")}
            </div>
          ) : null}
        </div>

        <div className="end-mark">{m.endOfCertificate}</div>
      </body>
    </html>
  );
}
