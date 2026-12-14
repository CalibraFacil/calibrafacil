/** @jsxImportSource react */
import {
  accreditationNumberText,
  resolveAccreditationScheme,
} from "@calibra-facil/shared/accreditation";

import {
  AccreditationSealSvg,
  AccreditationTextMark,
} from "@calibra-facil/accreditation-seal";
import { CERTIFICATE_PAGE_STYLES } from "./certificate-styles.js";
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

function ResultTable({ table }: { table: CertificateResultTable }) {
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
            <th>Ponto</th>
            {showReference ? <th className="num">VVC{unit}</th> : null}
            {showIndication ? <th className="num">Indicação{unit}</th> : null}
            <th className="num">Erro{unit}</th>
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

function RepeatabilityTable({ data }: { data: CertificateRepeatability }) {
  const columns = Math.max(...data.rows.map((row) => row.readings.length), 0);
  const unit = data.unit ? <span className="unit">{data.unit}</span> : null;
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>Condição</th>
            {Array.from({ length: columns }, (_, index) => (
              <th className="num" key={index}>
                Leitura {index + 1}
                {unit}
              </th>
            ))}
            <th className="num">Repetibilidade{unit}</th>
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

function EccentricityBlock({ data }: { data: CertificateEccentricity }) {
  const unit = data.unit ? <span className="unit">{data.unit}</span> : null;
  return (
    <>
      <div className="ecc">
        <div className="ecc__table">
          <table>
            <thead>
              <tr>
                <th>Posição</th>
                <th className="num">Antes do ajuste{unit}</th>
                <th className="num">Depois do ajuste{unit}</th>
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
          Maior desvio de excentricidade: {data.maxDeviationText}
        </p>
      ) : null}
      {data.note ? <p className="table-note">{data.note}</p> : null}
    </>
  );
}

function StandardsTable({ standards }: { standards: CertificateStandard[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Padrão</th>
          <th>Certificado</th>
          <th>Rastreabilidade</th>
          <th>Validade</th>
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

  let sectionNumber = 0;
  // oxlint-disable-next-line react/immutability
  const next = () => (sectionNumber += 1);

  return (
    <html lang="pt-BR" data-pdf-layout="certificate">
      <head>
        <meta charSet="utf-8" />
        <title>{`Certificado de Calibração ${data.certificateNumber}`}</title>
        <style dangerouslySetInnerHTML={{ __html: CERTIFICATE_PAGE_STYLES }} />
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
          <h1 className="title">Certificado de Calibração</h1>
          <div className="title__number">{data.certificateNumber}</div>
          {data.supersedesText ? (
            <div className="title__pages">{data.supersedesText}</div>
          ) : null}
        </div>

        <Section index={next()} title="Cliente" keepTogether>
          <div className="fields">
            <FieldRow label="Razão social" value={data.customer.name} wide />
            <FieldRow label="CNPJ / CPF" value={data.customer.taxId} mono />
            <FieldRow label="Endereço" value={data.customer.addressText} wide />
          </div>
        </Section>

        <Section index={next()} title="Item calibrado" keepTogether>
          <div className="fields">
            <FieldRow label="Descrição" value={data.item.description} wide />
            <FieldRow label="Fabricante" value={data.item.manufacturer} />
            <FieldRow label="Modelo" value={data.item.model} />
            <FieldRow label="Nº de série" value={data.item.serialNumber} mono />
            <FieldRow label="Identificação" value={data.item.tag} mono />
            <FieldRow label="Capacidade" value={data.item.capacityText} />
            <FieldRow label="Divisão" value={data.item.divisionText} />
            <FieldRow
              label="Registro Inmetro"
              value={data.item.inmetroRegistration}
              mono
            />
            <FieldRow
              label="Estado na entrada"
              value={data.item.conditionOnReceipt}
              wide
            />
            <FieldRow label="Acessórios" value={data.item.accessories} wide />
          </div>
        </Section>

        <Section index={next()} title="Datas e local" keepTogether>
          <div className="fields">
            <FieldRow
              label="Recebimento"
              value={data.dates.receivedAtText}
              mono
            />
            <FieldRow
              label="Calibração"
              value={data.dates.performedAtText}
              mono
            />
            <FieldRow label="Emissão" value={data.dates.issuedAtText} mono />
            <FieldRow
              label="Laboratório calibrador"
              value={data.calibratingBody?.legalName}
              wide
            />
            <FieldRow
              label="CNPJ do laboratório"
              value={data.calibratingBody?.cnpj}
              mono
            />
            <FieldRow
              label="Endereço do laboratório"
              value={data.calibratingBody?.addressText}
              wide
            />
            <FieldRow label="Local" value={data.locationText} wide />
          </div>
        </Section>

        <Section index={next()} title="Método" keepTogether>
          <div className="fields">
            <FieldRow label="Método" value={data.method.name} wide />
            <FieldRow
              label="Procedimento"
              value={data.method.procedureCode}
              mono
            />
            <FieldRow
              label="Versão"
              value={
                data.method.version === null ||
                data.method.version === undefined
                  ? null
                  : String(data.method.version)
              }
              mono
            />
            <FieldRow
              label="Referências"
              value={data.method.referenceStandards?.join(" · ") ?? null}
              wide
            />
          </div>
        </Section>

        {data.environment ? (
          <Section index={next()} title="Condições ambientais" keepTogether>
            <div className="fields">
              <FieldRow
                label="Temperatura"
                value={data.environment.temperatureText}
                mono
              />
              <FieldRow
                label="Umidade relativa"
                value={data.environment.humidityText}
                mono
              />
              <FieldRow
                label="Pressão"
                value={data.environment.pressureText}
                mono
              />
            </div>
            {data.environment.outOfLimitsJustification ? (
              <div className="callout">
                <div className="callout__label">
                  Condições fora dos limites — justificativa
                </div>
                <p className="prose">
                  {data.environment.outOfLimitsJustification}
                </p>
              </div>
            ) : null}
          </Section>
        ) : null}

        <Section index={next()} title="Padrões e rastreabilidade">
          <StandardsTable standards={data.standards} />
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
              <div className="verify__label">Verificação de autenticidade</div>
              <p className="verify__hint">
                Confira a validade e o conteúdo deste certificado, e compare o
                arquivo recebido com o emitido pelo laboratório, em:
              </p>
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
            <ResultTable table={table} />
          </Section>
        ))}

        {data.repeatability ? (
          <Section index={next()} title="Repetibilidade" keepTogether>
            <RepeatabilityTable data={data.repeatability} />
          </Section>
        ) : null}

        {data.eccentricity ? (
          <Section index={next()} title="Excentricidade" keepTogether>
            <EccentricityBlock data={data.eccentricity} />
          </Section>
        ) : null}

        <Section index={next()} title="Incerteza de medição" keepTogether>
          <p className="prose">{data.uncertaintyStatement}</p>
        </Section>

        {data.methodDeviations ? (
          <Section
            index={next()}
            title="Desvios em relação ao método"
            keepTogether
          >
            <p className="prose">{data.methodDeviations}</p>
          </Section>
        ) : null}

        {data.conformity ? (
          <Section
            index={next()}
            title="Declaração de conformidade"
            keepTogether
          >
            <div className="fields fields--single">
              <FieldRow label="Resultado" value={data.conformity.verdict} />
              <FieldRow label="Aplica-se a" value={data.conformity.appliesTo} />
              <FieldRow
                label="Especificação"
                value={data.conformity.specification}
              />
              <FieldRow
                label="Regra de decisão"
                value={data.conformity.decisionRule}
              />
            </div>
          </Section>
        ) : null}

        {data.observations ? (
          <Section index={next()} title="Observações" keepTogether>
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
            <li>
              Os resultados referem-se exclusivamente ao item calibrado, no
              estado e nas condições em que foi recebido.
            </li>
            <li>
              Este certificado só pode ser reproduzido integralmente.
              Reproduções parciais dependem de autorização por escrito do
              laboratório.
            </li>
            <li>
              Este certificado não tem valor para fins de metrologia legal e não
              autoriza o uso do instrumento em relações de consumo.
            </li>
            {accreditationScheme.kind === "text" ? (
              showSeal ? null : (
                <li>
                  {accreditationScheme.bodyName
                    ? `Os resultados deste certificado não estão cobertos pela acreditação do laboratório (${accreditationScheme.bodyName}).`
                    : "Os resultados deste certificado não estão cobertos pela acreditação do laboratório."}
                </li>
              )
            ) : showSeal ? (
              <li>
                A Cgcre é signatária do Acordo de Reconhecimento Mútuo da ILAC.
              </li>
            ) : (
              <li>
                Os resultados deste certificado não estão cobertos pela
                acreditação Cgcre/Inmetro.
              </li>
            )}
          </ul>
          {data.provenance ? (
            <div className="provenance">
              {[
                data.provenance.engineVersion
                  ? `motor ${data.provenance.engineVersion}`
                  : null,
                data.provenance.methodFingerprint
                  ? `método ${data.provenance.methodFingerprint}`
                  : null,
                data.provenance.resultFingerprint
                  ? `resultado ${data.provenance.resultFingerprint}`
                  : null,
              ]
                .filter(Boolean)
                .join("  ·  ")}
            </div>
          ) : null}
        </div>

        <div className="end-mark">Fim do certificado</div>
      </body>
    </html>
  );
}
