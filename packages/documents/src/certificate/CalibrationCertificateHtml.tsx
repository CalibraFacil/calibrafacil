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
  certificatePageStylesFor,
} from "./certificate-styles.js";
import { certificateText, type CertificateText } from "./certificate-text.js";
import {
  certificateMessages,
  fillMessage,
  type CertificateMessages,
} from "./messages/index.js";
import type {
  CalibrationCertificateData,
  CertificateAccreditationBlock,
  CertificateCurveFit,
  CertificateEccentricity,
  CertificateRepeatability,
  CertificateResultTable,
  CertificateStandard,
} from "./types.js";

function Section(props: {
  index: number;
  title: React.ReactNode;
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
  label: React.ReactNode;
  value?: React.ReactNode;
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
  t,
  outsideNote,
}: {
  table: CertificateResultTable;
  t: CertificateText;
  outsideNote?: ReadonlyArray<{ text: string; lang?: string }> | null;
}) {
  const unit = table.unit ? <span className="unit">{table.unit}</span> : null;
  const has = (pick: (row: (typeof table.rows)[number]) => unknown) =>
    table.rows.some((row) => Boolean(pick(row)));

  const showReference = has((row) => row.referenceValue);
  const showIndication = has((row) => row.indication);
  const showMeasured = has((row) => row.measuredValue);
  const showError = has((row) => row.error);
  const showK = has((row) => row.coverageFactor);
  const showVeff = has((row) => row.effectiveDegreesOfFreedom);

  return (
    <>
      <table>
        <thead>
          <tr>
            <th>{t.tx("columnPoint")}</th>
            {showReference ? (
              <th className="num">
                {t.tx("columnReferenceValue")}
                {unit}
              </th>
            ) : null}
            {showIndication ? (
              <th className="num">
                {t.tx("columnIndication")}
                {unit}
              </th>
            ) : null}
            {showMeasured ? (
              <th className="num">
                {t.tx("columnMeasuredValue")}
                {unit}
              </th>
            ) : null}
            {showError ? (
              <th className="num">
                {t.tx("columnError")}
                {unit}
              </th>
            ) : null}
            <th className="num">U{unit}</th>
            {showK ? <th className="num no-caps">k</th> : null}
            {showVeff ? <th className="num no-caps">ν(eff)</th> : null}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => (
            <tr key={`${row.point}-${index}`}>
              <td>
                {row.point}
                {row.outsideScope ? <sup>*</sup> : null}
              </td>
              {showReference ? (
                <td className="num">{row.referenceValue ?? "—"}</td>
              ) : null}
              {showIndication ? (
                <td className="num">{row.indication ?? "—"}</td>
              ) : null}
              {showMeasured ? (
                <td className="num">{row.measuredValue ?? "—"}</td>
              ) : null}
              {showError ? <td className="num">{row.error ?? "—"}</td> : null}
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
      {outsideNote && table.rows.some((row) => row.outsideScope) ? (
        <p className="table-note">
          {outsideNote.map((line) => (
            <span key={line.text} lang={line.lang} style={{ display: "block" }}>
              {line.text}
            </span>
          ))}
        </p>
      ) : null}
    </>
  );
}

function CurveFitBlock({
  data,
  t,
}: {
  data: CertificateCurveFit;
  t: CertificateText;
}) {
  const unit = data.unit ? <span className="unit">{data.unit}</span> : null;
  const xUnit = data.xUnit ? <span className="unit">{data.xUnit}</span> : null;
  return (
    <>
      {data.statements.map((statement, index) => (
        <p className="prose" key={statement}>
          {t.both(statement, data.secondaryStatements?.[index])}
        </p>
      ))}
      <table>
        <thead>
          <tr>
            <th>{t.tx("columnFitParameter")}</th>
            <th className="num">{t.tx("columnFitValue")}</th>
            <th className="num">{t.tx("columnFitStandardUncertainty")}</th>
          </tr>
        </thead>
        <tbody>
          {data.parameters.map((parameter) => (
            <tr key={parameter.symbol}>
              <td className="no-caps">{parameter.symbol}</td>
              <td className="num">{parameter.value}</td>
              <td className="num">{parameter.standardUncertainty}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table>
        <thead>
          <tr>
            <th className="num">
              {data.xLabel}
              {xUnit}
            </th>
            <th className="num">
              {t.tx("columnFitApproximated")}
              {unit}
            </th>
            <th className="num">U{unit}</th>
          </tr>
        </thead>
        <tbody>
          {data.points.map((point, index) => (
            <tr key={`${point.x}-${index}`}>
              <td className="num">{point.x}</td>
              <td className="num">{point.value}</td>
              <td className="num">{point.expandedUncertainty ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function RepeatabilityTable({
  data,
  t,
}: {
  data: CertificateRepeatability;
  t: CertificateText;
}) {
  const columns = Math.max(...data.rows.map((row) => row.readings.length), 0);
  const unit = data.unit ? <span className="unit">{data.unit}</span> : null;
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>{t.tx("columnCondition")}</th>
            {Array.from({ length: columns }, (_, index) => (
              <th className="num" key={index}>
                {t.m.columnReadingPrefix}
                {index + 1}
                {t.m2 ? (
                  <span className="l2" lang={t.lang2 ?? undefined}>
                    {t.m2.columnReadingPrefix}
                    {index + 1}
                  </span>
                ) : null}
                {unit}
              </th>
            ))}
            <th className="num">
              {t.tx("columnRepeatability")}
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
  t,
}: {
  data: CertificateEccentricity;
  t: CertificateText;
}) {
  const unit = data.unit ? <span className="unit">{data.unit}</span> : null;
  return (
    <>
      <div className="ecc">
        <div className="ecc__table">
          {data.single ? (
            <table>
              <thead>
                <tr>
                  <th>{t.tx("columnPosition")}</th>
                  <th className="num">
                    {t.tx("columnIndication")}
                    {unit}
                  </th>
                  <th className="num">
                    {t.tx("columnEccentricityDifference")}
                    {unit}
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.position}>
                    <td>{row.position}</td>
                    <td className="num">{row.reading ?? "—"}</td>
                    <td className="num">{row.difference ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>{t.tx("columnPosition")}</th>
                  <th className="num">
                    {t.tx("columnBeforeAdjustment")}
                    {unit}
                  </th>
                  <th className="num">
                    {t.tx("columnAfterAdjustment")}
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
          )}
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
          {t.m.maxEccentricityPrefix}
          {data.maxDeviationText}
          {t.m2 ? (
            <span className="l2" lang={t.lang2 ?? undefined}>
              {t.m2.maxEccentricityPrefix}
              {data.maxDeviationText}
            </span>
          ) : null}
        </p>
      ) : null}
      {data.note ? <p className="table-note">{data.note}</p> : null}
    </>
  );
}

function StandardsTable({
  standards,
  t,
}: {
  standards: CertificateStandard[];
  t: CertificateText;
}) {
  return (
    <table>
      <thead>
        <tr>
          <th>{t.tx("columnStandard")}</th>
          <th>{t.tx("columnStandardCertificate")}</th>
          <th>{t.tx("columnTraceability")}</th>
          <th>{t.tx("columnValidUntil")}</th>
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

function AccreditationMasthead({
  block,
  seal,
  textMark,
}: {
  block: CertificateAccreditationBlock;
  seal: React.ReactNode;
  textMark: React.ReactNode;
}) {
  return (
    <div
      data-accreditation-block=""
      style={{
        flex: "0 0 auto",
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: "1.2mm",
        maxWidth: "105mm",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "3mm" }}>
        {seal ? (
          <div className="masthead__seal">{seal}</div>
        ) : block.markImageDataUrl ? (
          <img
            src={block.markImageDataUrl}
            alt=""
            style={{ display: "block", maxHeight: "24mm", maxWidth: "34mm" }}
          />
        ) : (
          textMark
        )}
        {block.combinedMarkImageDataUrl ? (
          <img
            src={block.combinedMarkImageDataUrl}
            alt=""
            style={{ display: "block", maxHeight: "24mm", maxWidth: "34mm" }}
          />
        ) : null}
      </div>
      {block.legend.length > 0 ? (
        <div
          style={{
            fontSize: "7pt",
            lineHeight: 1.35,
            textAlign: "right",
            color: "#111111",
          }}
        >
          {block.legend.map((line, index) => (
            <div
              key={`${index}-${line.text}`}
              lang={line.lang}
              style={{ whiteSpace: "nowrap" }}
            >
              {line.text}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function provenanceText(
  m: CertificateMessages,
  provenance: NonNullable<CalibrationCertificateData["provenance"]>,
): string {
  return [
    provenance.engineVersion
      ? fillMessage(m.provenanceEngine, {
          version: provenance.engineVersion,
        })
      : null,
    provenance.engineModuleSha256
      ? fillMessage(
          provenance.engineModuleVerified === true
            ? m.provenanceModule
            : m.provenanceModuleUnverified,
          { sha256: provenance.engineModuleSha256 },
        )
      : null,
    provenance.methodFingerprint
      ? fillMessage(m.provenanceMethod, {
          fingerprint: provenance.methodFingerprint,
        })
      : null,
    provenance.resultFingerprint
      ? fillMessage(m.provenanceResult, {
          fingerprint: provenance.resultFingerprint,
        })
      : null,
  ]
    .filter(Boolean)
    .join("  ·  ");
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
  const t = certificateText(language, data.textRevision ?? "current");
  const { m, m2 } = t;
  const second = data.secondary ?? null;
  const pt = certificateMessages(DEFAULT_CERTIFICATE_LANGUAGE);
  const translated = language !== DEFAULT_CERTIFICATE_LANGUAGE;

  let sectionNumber = 0;
  // oxlint-disable-next-line react/immutability
  const next = () => (sectionNumber += 1);

  return (
    <html
      lang={t.lang}
      data-pdf-layout="certificate"
      data-bilingual={m2 ? "" : undefined}
    >
      <head>
        <meta charSet="utf-8" />
        <title>
          {fillMessage(m.htmlTitle, { number: data.certificateNumber })}
        </title>
        <style
          dangerouslySetInnerHTML={{
            __html: certificatePageStylesFor(data.paper),
          }}
        />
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
              {data.lab.identifiers?.map((identifier) => (
                <div key={`${identifier.label}-${identifier.display}`}>
                  {identifier.label} {identifier.display}
                </div>
              ))}
              {data.lab.addressText ? <div>{data.lab.addressText}</div> : null}
              <div>
                {[data.lab.phone, data.lab.email, data.lab.website]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
          </div>
          {showSeal &&
          !data.accreditationBlock &&
          accreditationScheme.kind === "cgcre" ? (
            <div className="masthead__seal">
              <AccreditationSealSvg
                accreditationNumber={data.lab.accreditationNumber}
              />
            </div>
          ) : null}
          {showSeal &&
          !data.accreditationBlock &&
          accreditationScheme.kind === "text" ? (
            <AccreditationTextMark
              bodyName={accreditationScheme.bodyName}
              numberText={accreditationText}
              numberLabel={
                m2
                  ? `${m.accreditationMarkNumberLabel} / ${m2.accreditationMarkNumberLabel}`
                  : m.accreditationMarkNumberLabel
              }
              style={{ flex: "0 0 auto", width: "38mm", fontSize: "7pt" }}
            />
          ) : null}
          {showSeal && data.accreditationBlock ? (
            <AccreditationMasthead
              block={data.accreditationBlock}
              seal={
                accreditationScheme.kind === "cgcre" ? (
                  <AccreditationSealSvg
                    accreditationNumber={data.lab.accreditationNumber}
                  />
                ) : null
              }
              textMark={
                <AccreditationTextMark
                  bodyName={
                    accreditationScheme.kind === "text"
                      ? accreditationScheme.bodyName
                      : null
                  }
                  numberText={
                    data.accreditationBlock.numbersText ?? accreditationText
                  }
                  numberLabel={
                    m2
                      ? `${m.accreditationMarkNumberLabel} / ${m2.accreditationMarkNumberLabel}`
                      : m.accreditationMarkNumberLabel
                  }
                  style={{ flex: "0 0 auto", width: "38mm", fontSize: "7pt" }}
                />
              }
            />
          ) : null}
        </header>

        <div className="title-block">
          <h1 className="title">{t.tx("documentTitle")}</h1>
          <div className="title__number">{data.certificateNumber}</div>
          {data.supersedesText ? (
            <div className="title__pages">
              {t.both(data.supersedesText, second?.supersedesText)}
            </div>
          ) : null}
        </div>

        <Section
          index={next()}
          title={t.tx("sectionCustomer", "inline")}
          keepTogether
        >
          <div className="fields">
            <FieldRow
              label={t.tx("fieldCustomerName")}
              value={data.customer.name}
              wide
            />
            <FieldRow
              label={data.customer.taxIdLabel ?? t.tx("fieldTaxId")}
              value={data.customer.taxId}
              mono
            />
            <FieldRow
              label={t.tx("fieldAddress")}
              value={data.customer.addressText}
              wide
            />
          </div>
        </Section>

        <Section
          index={next()}
          title={t.tx("sectionItem", "inline")}
          keepTogether
        >
          <div className="fields">
            <FieldRow
              label={t.tx("fieldDescription")}
              value={data.item.description}
              wide
            />
            <FieldRow
              label={t.tx("fieldManufacturer")}
              value={data.item.manufacturer}
            />
            <FieldRow label={t.tx("fieldModel")} value={data.item.model} />
            <FieldRow
              label={t.tx("fieldSerialNumber")}
              value={data.item.serialNumber}
              mono
            />
            <FieldRow label={t.tx("fieldTag")} value={data.item.tag} mono />
            <FieldRow
              label={t.tx("fieldCapacity")}
              value={data.item.capacityText}
            />
            <FieldRow
              label={t.tx("fieldDivision")}
              value={data.item.divisionText}
            />
            <FieldRow
              label={t.tx("fieldInmetroRegistration")}
              value={data.item.inmetroRegistration}
              mono
            />
            <FieldRow
              label={t.tx("fieldConditionOnReceipt")}
              value={data.item.conditionOnReceipt}
              wide
            />
            <FieldRow
              label={t.tx("fieldAccessories")}
              value={data.item.accessories}
              wide
            />
          </div>
        </Section>

        <Section
          index={next()}
          title={t.tx("sectionDatesAndPlace", "inline")}
          keepTogether
        >
          <div className="fields">
            <FieldRow
              label={t.tx("fieldReceivedAt")}
              value={data.dates.receivedAtText}
              mono
            />
            <FieldRow
              label={t.tx("fieldPerformedAt")}
              value={data.dates.performedAtText}
              mono
            />
            <FieldRow
              label={t.tx("fieldIssuedAt")}
              value={data.dates.issuedAtText}
              mono
            />
            <FieldRow
              label={t.tx("fieldCalibratingBody")}
              value={data.calibratingBody?.legalName}
              wide
            />
            <FieldRow
              label={t.tx("fieldCalibratingBodyTaxId")}
              value={data.calibratingBody?.cnpj}
              mono
            />
            {data.calibratingBody?.identifiers?.map((identifier) => (
              <FieldRow
                key={`${identifier.label}-${identifier.display}`}
                label={t.both(
                  fillMessage(t.m.fieldCalibratingBodyIdentifier, {
                    label: identifier.label,
                  }),
                  t.m2
                    ? fillMessage(t.m2.fieldCalibratingBodyIdentifier, {
                        label: identifier.label,
                      })
                    : null,
                )}
                value={identifier.display}
                mono
              />
            ))}
            <FieldRow
              label={t.tx("fieldCalibratingBodyAddress")}
              value={data.calibratingBody?.addressText}
              wide
            />
            <FieldRow
              label={t.tx("fieldLocation")}
              value={data.locationText}
              wide
            />
          </div>
        </Section>

        <Section
          index={next()}
          title={t.tx("sectionMethod", "inline")}
          keepTogether
        >
          <div className="fields">
            <FieldRow
              label={t.tx("fieldMethod")}
              value={data.method.name}
              wide
            />
            <FieldRow
              label={t.tx("fieldProcedure")}
              value={data.method.procedureCode}
              mono
            />
            <FieldRow
              label={t.tx("fieldVersion")}
              value={
                data.method.version === null ||
                data.method.version === undefined
                  ? null
                  : String(data.method.version)
              }
              mono
            />
            <FieldRow
              label={t.tx("fieldReferences")}
              value={data.method.referenceStandards?.join(" · ") ?? null}
              wide
            />
          </div>
        </Section>

        {data.environment ? (
          <Section
            index={next()}
            title={t.tx("sectionEnvironment", "inline")}
            keepTogether
          >
            <div className="fields">
              <FieldRow
                label={t.tx("fieldTemperature")}
                value={data.environment.temperatureText}
                mono
              />
              <FieldRow
                label={t.tx("fieldHumidity")}
                value={data.environment.humidityText}
                mono
              />
              <FieldRow
                label={t.tx("fieldPressure")}
                value={data.environment.pressureText}
                mono
              />
            </div>
            {data.environment.outOfLimitsJustification ? (
              <div className="callout">
                <div className="callout__label">
                  {t.tx("environmentOutOfLimits", "inline")}
                </div>
                <p className="prose">
                  {data.environment.outOfLimitsJustification}
                </p>
              </div>
            ) : null}
          </Section>
        ) : null}

        <Section index={next()} title={t.tx("sectionStandards", "inline")}>
          <StandardsTable standards={data.standards} t={t} />
          {data.traceabilityStatementText ? (
            <p className="table-note">
              {t.both(
                data.traceabilityStatementText,
                second?.traceabilityStatementText,
              )}
            </p>
          ) : null}
        </Section>

        {data.verificationUrl ? (
          <div className="verify">
            {data.qrCodeDataUrl ? (
              <img className="verify__qr" src={data.qrCodeDataUrl} alt="" />
            ) : null}
            <div className="verify__body">
              <div className="verify__label">
                {t.tx("verificationLabel", "inline")}
              </div>
              <p className="verify__hint">{t.tx("verificationHint")}</p>
              <div className="verify__url">{data.verificationUrl}</div>
            </div>
          </div>
        ) : null}

        {data.resultTables.map((table, tableIndex) => (
          <Section
            key={table.title}
            index={next()}
            title={t.both(
              table.title,
              second?.resultTableTitles[tableIndex],
              "inline",
            )}
            keepTogether
          >
            <ResultTable
              table={table}
              t={t}
              outsideNote={data.outsideScopeNote}
            />
          </Section>
        ))}

        {data.repeatability ? (
          <Section
            index={next()}
            title={t.tx("sectionRepeatability", "inline")}
            keepTogether
          >
            <RepeatabilityTable data={data.repeatability} t={t} />
          </Section>
        ) : null}

        {data.eccentricity ? (
          <Section
            index={next()}
            title={t.tx("sectionEccentricity", "inline")}
            keepTogether
          >
            <EccentricityBlock data={data.eccentricity} t={t} />
          </Section>
        ) : null}

        {(data.curveFits ?? []).map((fit) => (
          <Section
            key={fit.title}
            index={next()}
            title={fit.title}
            keepTogether
          >
            <CurveFitBlock data={fit} t={t} />
          </Section>
        ))}

        <Section
          index={next()}
          title={t.tx("sectionUncertainty", "inline")}
          keepTogether
        >
          {data.uncertaintyStatements &&
          data.uncertaintyStatements.length > 1 ? (
            data.uncertaintyStatements.map((statement, index) => (
              <p className="prose" key={statement}>
                {t.both(statement, second?.uncertaintyStatements?.[index])}
              </p>
            ))
          ) : (
            <p className="prose">
              {t.both(data.uncertaintyStatement, second?.uncertaintyStatement)}
            </p>
          )}
        </Section>

        {data.methodDeviations ? (
          <Section
            index={next()}
            title={t.tx("sectionMethodDeviations", "inline")}
            keepTogether
          >
            <p className="prose">{data.methodDeviations}</p>
          </Section>
        ) : null}

        {data.conformity ? (
          <Section
            index={next()}
            title={t.tx("sectionConformity", "inline")}
            keepTogether
          >
            <div className="fields fields--single">
              <FieldRow
                label={t.tx("fieldConformityVerdict")}
                value={t.both(
                  data.conformity.verdict,
                  second?.conformity?.verdict,
                )}
              />
              <FieldRow
                label={t.tx("fieldConformityAppliesTo")}
                value={t.both(
                  data.conformity.appliesTo,
                  second?.conformity?.appliesTo,
                )}
              />
              <FieldRow
                label={t.tx("fieldConformitySpecification")}
                value={data.conformity.specification}
              />
              <FieldRow
                label={t.tx("fieldConformityDecisionRule")}
                value={t.both(
                  data.conformity.decisionRule,
                  second?.conformity?.decisionRule,
                )}
              />
              {data.conformity.conformanceProbability ? (
                <FieldRow
                  label={t.tx("fieldConformanceProbability")}
                  value={t.both(
                    data.conformity.conformanceProbability,
                    second?.conformity?.conformanceProbability,
                  )}
                />
              ) : null}
            </div>
          </Section>
        ) : null}

        {data.observations ? (
          <Section
            index={next()}
            title={t.tx("sectionObservations", "inline")}
            keepTogether
          >
            <p className="prose">{data.observations}</p>
          </Section>
        ) : null}

        <div className="signature">
          {data.signatory.placeAndDateText ? (
            <div className="signature__place">
              {t.both(
                data.signatory.placeAndDateText,
                second?.placeAndDateText,
              )}
            </div>
          ) : null}
          <div className="signature__rule" />
          <div className="signature__name">{data.signatory.name}</div>
          {data.signatory.role ? (
            <div className="signature__role">{data.signatory.role}</div>
          ) : null}
        </div>

        <div className="declarations">
          <ul>
            <li>{t.tx("declarationResultsScope")}</li>
            <li>{t.tx("declarationReproduction")}</li>
            <li>{t.tx("declarationLegalMetrology")}</li>
            {!showSeal &&
            data.accreditationDeclaration === "none" ? null : !showSeal &&
              data.accreditationDeclaration === "outside_scope" ? (
              <li>{t.tx("declarationOutsideScope")}</li>
            ) : accreditationScheme.kind === "text" ? (
              showSeal ? null : (
                <li>
                  {accreditationScheme.bodyName
                    ? t.both(
                        fillMessage(m.declarationNotCoveredBody, {
                          body: accreditationScheme.bodyName,
                        }),
                        m2
                          ? fillMessage(m2.declarationNotCoveredBody, {
                              body: accreditationScheme.bodyName,
                            })
                          : null,
                      )
                    : t.tx("declarationNotCovered")}
                </li>
              )
            ) : showSeal ? (
              translated ? (
                <li>
                  <span lang={DEFAULT_CERTIFICATE_LANGUAGE}>
                    {pt.declarationCgcreIlacMra}
                  </span>
                  <span className="prescribed-translation" lang={t.lang}>
                    {fillMessage(m.prescribedTranslation, {
                      text: m.declarationCgcreIlacMra,
                    })}
                  </span>
                  {m2 ? (
                    <span
                      className="prescribed-translation"
                      lang={t.lang2 ?? undefined}
                    >
                      {fillMessage(m2.prescribedTranslation, {
                        text: m2.declarationCgcreIlacMra,
                      })}
                    </span>
                  ) : null}
                </li>
              ) : (
                <li>{t.tx("declarationCgcreIlacMra")}</li>
              )
            ) : (
              <li>{t.tx("declarationNotAccredited")}</li>
            )}
          </ul>
          {data.provenance ? (
            <div className="provenance">
              {provenanceText(m, data.provenance)}
            </div>
          ) : null}
          {data.provenance && m2 ? (
            <div className="provenance" lang={t.lang2 ?? undefined}>
              {provenanceText(m2, data.provenance)}
            </div>
          ) : null}
        </div>

        <div className="end-mark">{t.tx("endOfCertificate", "inline")}</div>
      </body>
    </html>
  );
}
