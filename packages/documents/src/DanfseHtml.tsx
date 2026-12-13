/** @jsxImportSource react */
import type { ReactNode } from "react";

/**
 * DANFSe: Documento Auxiliar da NFS-e, the standard model of Nota Técnica
 * nº 008 v1.03 (SE/CGNFS-e, 2 December 2026), Anexo I. Rendered to PDF via
 * Gotenberg, one A4 page, portrait.
 *
 * What the note fixes, and this template follows:
 *   - one page; margins of 0,15 to 0,20 cm; a page border of 1 pt and block
 *     dividers of 0,5 pt; light grey (5%) behind the header, the block titles
 *     and the fields "Emitente da NFS-e" and "Valor Líquido da NFS-e +
 *     IBS/CBS" (items 2.2.1 to 2.2.3);
 *   - Arial for titles and labels, Microsoft Sans Serif for contents, solid
 *     black: block titles 7 pt bold upper case, field labels 6 pt bold,
 *     contents 7 pt (the labels of the identification block 7 pt bold upper
 *     case) (item 2.4);
 *   - the header: the NFS-e logo, "DANFSe v2.1" and "Documento Auxiliar da
 *     NFS-e" (9 pt bold), the emitter's municipality and the two
 *     environments; "NFS-e SEM VALIDADE JURÍDICA" in red for a test note
 *     (item 2.4.3);
 *   - the QR code of the public consultation, at least 1,52 cm, with its
 *     three-line caption (item 2.4.3);
 *   - the suppressions the note allows (item 2.3) and their fixed sentences;
 *   - the "CANCELADA" / "SUBSTITUÍDA" watermark, diagonal, at least 50 pt,
 *     Arial, grey K35 (item 2.5).
 *
 * Every value is given already formatted by the reader of the NFS-e XML
 * (`readDanfseFields`, @calibra-facil/nfse): nothing is printed that the note
 * does not carry. The optional receipt stub (canhoto) is not printed.
 */

export type DanfsePartyData = {
  taxId: string;
  municipalRegistration: string;
  phone: string;
  name: string;
  municipality: string;
  ibgeAndCep: string;
  address: string;
  email: string;
};

export type DanfseDocumentData = {
  accessKey: string;
  testEnvironment: boolean;
  header: {
    municipality: string | null;
    generatingEnvironment: string;
    environmentType: string;
  };
  identification: {
    number: string;
    competence: string;
    issuedAt: string;
    dpsNumber: string;
    dpsSeries: string;
    dpsIssuedAt: string;
    emitter: string;
    situation: string;
    purpose: string;
  };
  provider: DanfsePartyData & {
    simples: string;
    simplesRegime: string;
    simplesIbsCbsRegime: string;
    inSimples: boolean;
  };
  customer: DanfsePartyData | null;
  recipient: DanfsePartyData | "same" | null;
  intermediary: DanfsePartyData | null;
  service: {
    taxCodes: string;
    nbs: string;
    place: string;
    taxCodeDescription: string;
    description: string;
  };
  municipalTax: {
    taxation: string;
    incidencePlace: string;
    specialRegime: string;
    immunity: string;
    suspension: string;
    suspensionProcess: string;
    benefit: string;
    benefitAmount: string;
    adjustments: string;
    unconditionalDiscount: string;
    base: string;
    rate: string;
    retention: string;
    amount: string;
  } | null;
  federalTax: {
    irrf: string;
    socialSecurity: string;
    socialContributions: string;
    pisCofins: { pis: string; cofins: string; description: string } | null;
  };
  ibsCbs: {
    cstAndClass: string;
    operation: string;
    baseAdjustments: string;
    base: string;
    rateReductions: string;
    rates: string;
    municipalEffectiveRate: string;
    municipalAmount: string;
    stateEffectiveRate: string;
    stateAmount: string;
    ibsTotal: string;
    cbsRate: string;
    cbsEffectiveRate: string;
    cbsTotal: string;
  };
  simplesNacional: {
    grossRevenue: string;
    ibsRate: string;
    ibsAmount: string;
    cbsRate: string;
    cbsAmount: string;
  };
  totals: {
    service: string;
    unconditionalDiscount: string;
    conditionalDiscount: string;
    retentions: string;
    net: string;
    ibsCbs: string;
    netWithIbsCbs: string;
  };
  complementaryInformation: string[];
};

export type DanfseProps = {
  data: DanfseDocumentData;
  /** What happened to the note after it was authorised: its watermark. */
  state?: "authorized" | "canceled" | "substituted";
  /** The QR code of the public consultation, as an SVG or image data URL. */
  qrCodeDataUrl: string;
  /** The official NFS-e logo (item 2.4.3), as a data URL. */
  logoDataUrl: string;
};

const EMPTY = "-";

const pageStyles = `
  @page { size: A4 portrait; margin: 2mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #000; }
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; font-family: "Microsoft Sans Serif", "MS Sans Serif", Arial, Helvetica, sans-serif; font-size: 7pt; line-height: 1.15; }
  .page { position: relative; width: 206mm; height: 292mm; border: 1pt solid #000; overflow: hidden; display: flex; flex-direction: column; }
  .row { display: grid; grid-template-columns: repeat(4, 1fr); border-bottom: 0.5pt solid #000; }
  .cell { min-height: 6.3mm; padding: 0.5mm 1mm; overflow: hidden; }
  .cell + .cell { border-left: 0.5pt solid #000; }
  .span-2 { grid-column: span 2; }
  .span-3 { grid-column: span 3; }
  .span-4 { grid-column: span 4; }
  .shade { background: #f2f2f2; }
  .label { font-family: Arial, Helvetica, sans-serif; font-size: 6pt; font-weight: 700; }
  .value { font-size: 7pt; overflow-wrap: anywhere; }
  .block-title { font-family: Arial, Helvetica, sans-serif; font-size: 7pt; font-weight: 700; text-transform: uppercase; display: flex; align-items: center; }
  .notice { min-height: 3.2mm; padding: 0.5mm 1mm; border-bottom: 0.5pt solid #000; font-family: Arial, Helvetica, sans-serif; font-size: 7pt; font-weight: 700; text-transform: uppercase; }
  .header { display: grid; grid-template-columns: 51mm 1fr 51mm; min-height: 11.6mm; border-bottom: 0.5pt solid #000; }
  .header > div { padding: 1mm 1.5mm; display: flex; flex-direction: column; justify-content: center; }
  .header > div + div { border-left: 0.5pt solid #000; }
  .logo { height: 8.5mm; width: 40mm; object-fit: contain; object-position: left center; }
  .header-title { align-items: center; text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 9pt; font-weight: 700; }
  .no-legal-value { color: #ff0000; }
  .header-city { font-size: 8pt; }
  .header-environment { font-size: 6pt; }
  .identification { display: grid; grid-template-columns: 3fr 1fr; border-bottom: 0.5pt solid #000; }
  .identification .row:last-child { border-bottom: 0; }
  .identification .row { grid-template-columns: repeat(3, 1fr); }
  .identification .label { font-size: 7pt; text-transform: uppercase; }
  .access-key { font-size: 9pt; letter-spacing: 0.2pt; }
  .qr { border-left: 0.5pt solid #000; padding: 1mm; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.8mm; }
  .qr img { width: 17mm; height: 17mm; }
  .qr-caption { font-size: 6pt; text-align: center; max-width: 47mm; }
  .grow { flex: 1 1 auto; min-height: 9mm; }
  .free-text { white-space: pre-wrap; overflow-wrap: anywhere; }
  .watermark { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; }
  .watermark span { font-family: Arial, Helvetica, sans-serif; font-size: 96pt; color: #a6a6a6; opacity: 0.55; transform: rotate(-45deg); white-space: nowrap; }
`;

function Field({
  label,
  children,
  span,
  shade = false,
}: {
  label: string;
  children: ReactNode;
  span?: 2 | 3 | 4;
  shade?: boolean;
}) {
  const classes = ["cell", span ? `span-${span}` : "", shade ? "shade" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={classes}>
      <div className="label">{label}</div>
      <div className="value">{children}</div>
    </div>
  );
}

function BlockTitle({ children }: { children: ReactNode }) {
  return <div className="cell shade block-title">{children}</div>;
}

/** The three lines every identified participant has. */
function PartyRows({
  title,
  party,
}: {
  title: string;
  party: DanfsePartyData;
}) {
  return (
    <>
      <div className="row">
        <BlockTitle>{title}</BlockTitle>
        <Field label="CNPJ / CPF / NIF">{party.taxId}</Field>
        <Field label="Indicador Municipal (Inscrição)">
          {party.municipalRegistration}
        </Field>
        <Field label="Telefone">{party.phone}</Field>
      </div>
      <div className="row">
        <Field label="Nome / Nome Empresarial" span={2}>
          {party.name}
        </Field>
        <Field label="Município / Sigla UF">{party.municipality}</Field>
        <Field label="Código IBGE / CEP">{party.ibgeAndCep}</Field>
      </div>
      <div className="row">
        <Field label="Endereço" span={2}>
          {party.address}
        </Field>
        <Field label="E-mail" span={2}>
          {party.email}
        </Field>
      </div>
    </>
  );
}

/** Whether any field of a line the note lets out when empty has data. */
function hasData(...values: string[]): boolean {
  return values.some((value) => value !== EMPTY);
}

const WATERMARKS = { canceled: "CANCELADA", substituted: "SUBSTITUÍDA" };

export function DanfseHtml({
  data,
  state = "authorized",
  qrCodeDataUrl,
  logoDataUrl,
}: DanfseProps) {
  const { identification, provider, service, totals, ibsCbs } = data;
  const municipal = data.municipalTax;
  const federal = data.federalTax;
  const simples = data.simplesNacional;
  // The second line of the Simples Nacional block may be left out when none
  // of its fields has data (note 6).
  const simplesHasRates = hasData(
    simples.ibsRate,
    simples.ibsAmount,
    simples.cbsRate,
    simples.cbsAmount,
  );

  return (
    <html lang="pt-BR" data-pdf-layout="full-page">
      <head>
        <meta charSet="utf-8" />
        <title>{`DANFSe ${data.accessKey}`}</title>
        <style>{pageStyles}</style>
      </head>
      <body>
        <div className="page">
          <div className="header shade">
            <div>
              <img className="logo" src={logoDataUrl} alt="NFS-e" />
            </div>
            <div className="header-title">
              <div>DANFSe v2.1</div>
              <div>Documento Auxiliar da NFS-e</div>
              {data.testEnvironment ? (
                <div className="no-legal-value">
                  NFS-e SEM VALIDADE JURÍDICA
                </div>
              ) : null}
            </div>
            <div>
              {data.header.municipality ? (
                <div className="header-city">{data.header.municipality}</div>
              ) : null}
              <div className="header-environment">
                Ambiente Gerador: {data.header.generatingEnvironment}
              </div>
              <div className="header-environment">
                Tipo de Ambiente: {data.header.environmentType}
              </div>
            </div>
          </div>

          <div className="identification">
            <div>
              <div className="row">
                <div className="cell span-3">
                  <div className="label">Chave de Acesso da NFS-e</div>
                  <div className="value access-key">{data.accessKey}</div>
                </div>
              </div>
              <div className="row">
                <Field label="Número da NFS-e">{identification.number}</Field>
                <Field label="Competência da NFS-e">
                  {identification.competence}
                </Field>
                <Field label="Data e Hora da Emissão da NFS-e">
                  {identification.issuedAt}
                </Field>
              </div>
              <div className="row">
                <Field label="Número da DPS">{identification.dpsNumber}</Field>
                <Field label="Série da DPS">{identification.dpsSeries}</Field>
                <Field label="Data e Hora da Emissão da DPS">
                  {identification.dpsIssuedAt}
                </Field>
              </div>
              <div className="row">
                <Field label="Emitente da NFS-e" shade>
                  {identification.emitter}
                </Field>
                <Field label="Situação da NFS-e">
                  {identification.situation}
                </Field>
                <Field label="Finalidade">{identification.purpose}</Field>
              </div>
            </div>
            <div className="qr">
              <img src={qrCodeDataUrl} alt="QR Code da consulta pública" />
              <div className="qr-caption">
                A autenticidade desta NFS-e pode ser verificada pela leitura
                deste código QR ou pela consulta da chave de acesso no portal
                nacional da NFS-e
              </div>
            </div>
          </div>

          <PartyRows title="Prestador / Fornecedor" party={provider} />
          <div className="row">
            <Field label="Simples Nacional na Data de Competência">
              {provider.simples}
            </Field>
            <Field label="Regime de Apuração Tributária pelo SN" span={2}>
              {provider.simplesRegime}
            </Field>
            <Field label="Reg. Apur. Tributária pelo SN para IBS/CBS">
              {provider.simplesIbsCbsRegime}
            </Field>
          </div>

          {data.customer ? (
            <PartyRows title="Tomador / Adquirente" party={data.customer} />
          ) : (
            <div className="notice">
              Tomador/Adquirente da operação não identificado na NFS-e
            </div>
          )}

          {data.recipient === "same" ? (
            <div className="notice">
              O destinatário é o próprio tomador/adquirente da operação
            </div>
          ) : data.recipient ? (
            <PartyRows
              title="Destinatário da Operação"
              party={data.recipient}
            />
          ) : (
            <div className="notice">
              Destinatário da operação não identificado na NFS-e
            </div>
          )}

          {data.intermediary ? (
            <PartyRows
              title="Intermediário da Operação"
              party={data.intermediary}
            />
          ) : (
            <div className="notice">
              Intermediário da operação não identificado na NFS-e
            </div>
          )}

          <div className="row">
            <BlockTitle>Serviço Prestado</BlockTitle>
            <Field label="Código de Tributação Nacional / Municipal">
              {service.taxCodes}
            </Field>
            <Field label="Código da NBS">{service.nbs}</Field>
            <Field label="Local da Prestação / Sigla UF / País">
              {service.place}
            </Field>
          </div>
          <div className="row">
            {/* The note prints this description without a label. */}
            <div className="cell span-4" style={{ minHeight: "3.8mm" }}>
              <div className="value">{service.taxCodeDescription}</div>
            </div>
          </div>
          <div className="row grow">
            <div className="cell span-4">
              <div className="label">Descrição do Serviço</div>
              <div className="value free-text">{service.description}</div>
            </div>
          </div>

          {municipal ? (
            <>
              <div className="row">
                <BlockTitle>Tributação Municipal (ISSQN)</BlockTitle>
                <Field label="Tipo de Tributação do ISSQN">
                  {municipal.taxation}
                </Field>
                <Field label="Município / Sigla UF / País da Incidência do ISSQN">
                  {municipal.incidencePlace}
                </Field>
                <Field label="Regime Especial de Tributação do ISSQN">
                  {municipal.specialRegime}
                </Field>
              </div>
              {/* Lines the note lets out when none of their fields has data (note 6). */}
              {hasData(
                municipal.immunity,
                municipal.suspension,
                municipal.suspensionProcess,
              ) ? (
                <div className="row">
                  <Field label="Tipo de Imunidade do ISSQN" span={2}>
                    {municipal.immunity}
                  </Field>
                  <Field label="Suspensão da Exigibilidade do ISSQN">
                    {municipal.suspension}
                  </Field>
                  <Field label="Número Processo Suspensão">
                    {municipal.suspensionProcess}
                  </Field>
                </div>
              ) : null}
              {hasData(
                municipal.benefit,
                municipal.benefitAmount,
                municipal.adjustments,
                municipal.unconditionalDiscount,
              ) ? (
                <div className="row">
                  <Field label="Benefício Municipal">{municipal.benefit}</Field>
                  <Field label="Cálculo do BM">{municipal.benefitAmount}</Field>
                  <Field label="Total de Ajustes (Deduções/Reduções)">
                    {municipal.adjustments}
                  </Field>
                  <Field label="Desconto Incondicionado">
                    {municipal.unconditionalDiscount}
                  </Field>
                </div>
              ) : null}
              <div className="row">
                <Field label="BC ISSQN">{municipal.base}</Field>
                <Field label="Alíquota Aplicada">{municipal.rate}</Field>
                <Field label="Retenção do ISSQN">{municipal.retention}</Field>
                <Field label="ISSQN Apurado">{municipal.amount}</Field>
              </div>
            </>
          ) : (
            <div className="notice">
              Tributação Municipal (ISSQN) - Operação não sujeita ao ISSQN
            </div>
          )}

          <div className="row">
            <BlockTitle>Tributação Federal (Exceto CBS)</BlockTitle>
            <Field label="IRRF">{federal.irrf}</Field>
            <Field label="Contribuição Previdenciária - Retida">
              {federal.socialSecurity}
            </Field>
            <Field label="Contribuições Sociais - Retidas">
              {federal.socialContributions}
            </Field>
          </div>
          {federal.pisCofins ? (
            <div className="row">
              <Field label="PIS - Débito Apuração Própria">
                {federal.pisCofins.pis}
              </Field>
              <Field label="COFINS - Débito Apuração Própria">
                {federal.pisCofins.cofins}
              </Field>
              <Field label="Descrição Contrib. Sociais - Retidas" span={2}>
                {federal.pisCofins.description}
              </Field>
            </div>
          ) : null}

          <div className="row">
            <BlockTitle>Tributação IBS / CBS</BlockTitle>
            <Field label="CST / cClassTrib">{ibsCbs.cstAndClass}</Field>
            <Field
              label="Indicador de Operação / Código IBGE Incidência / Município Incidência / Sigla UF"
              span={2}
            >
              {ibsCbs.operation}
            </Field>
          </div>
          <div className="row">
            <Field label="Ajustes da Base de Cálculo">
              {ibsCbs.baseAdjustments}
            </Field>
            <Field label="Base de Cálculo Após Ajustes">{ibsCbs.base}</Field>
            <Field label="Red. Alíquota IBS / Red. Alíquota CBS">
              {ibsCbs.rateReductions}
            </Field>
            <Field label="Alíquota - IBS UF / IBS Mun">{ibsCbs.rates}</Field>
          </div>
          <div className="row">
            <Field label="Alíq. Efetiva Municipal - IBS">
              {ibsCbs.municipalEffectiveRate}
            </Field>
            <Field label="Valor Apurado Municipal - IBS">
              {ibsCbs.municipalAmount}
            </Field>
            <Field label="Alíq. Efetiva Estadual - IBS">
              {ibsCbs.stateEffectiveRate}
            </Field>
            <Field label="Valor Apurado Estadual - IBS">
              {ibsCbs.stateAmount}
            </Field>
          </div>
          <div className="row">
            <Field label="Valor Total Apurado - IBS">{ibsCbs.ibsTotal}</Field>
            <Field label="Alíquota - CBS">{ibsCbs.cbsRate}</Field>
            <Field label="Alíquota Efetiva - CBS">
              {ibsCbs.cbsEffectiveRate}
            </Field>
            <Field label="Valor Total Apurado - CBS">{ibsCbs.cbsTotal}</Field>
          </div>

          {provider.inSimples ? (
            <>
              <div className="row">
                <BlockTitle>Simples Nacional</BlockTitle>
                <Field label="Receita Bruta no Simples Nacional" span={3}>
                  {simples.grossRevenue}
                </Field>
              </div>
              {simplesHasRates ? (
                <div className="row">
                  <Field label="Alíq. Total do IBS no Simples Nacional">
                    {simples.ibsRate}
                  </Field>
                  <Field label="Valor Apurado do IBS no Simples Nacional">
                    {simples.ibsAmount}
                  </Field>
                  <Field label="Alíq. da CBS no Simples Nacional">
                    {simples.cbsRate}
                  </Field>
                  <Field label="Valor Apurado da CBS no Simples Nacional">
                    {simples.cbsAmount}
                  </Field>
                </div>
              ) : null}
            </>
          ) : null}

          <div className="row">
            <BlockTitle>Valor Total da NFS-e</BlockTitle>
            <Field label="Valor da Operação / Serviço">{totals.service}</Field>
            <Field label="Desconto Incondicionado">
              {totals.unconditionalDiscount}
            </Field>
            <Field label="Desconto Condicionado">
              {totals.conditionalDiscount}
            </Field>
          </div>
          <div className="row">
            <Field label="Total das Retenções (ISSQN / Federais)">
              {totals.retentions}
            </Field>
            <Field label="Valor Líquido da NFS-e">{totals.net}</Field>
            <Field label="Total do IBS/CBS">{totals.ibsCbs}</Field>
            <Field label="Valor Líquido da NFS-e + IBS/CBS" shade>
              {totals.netWithIbsCbs}
            </Field>
          </div>

          <div className="row" style={{ borderBottom: 0 }}>
            <div className="cell shade block-title span-4">
              Informações Complementares
            </div>
          </div>
          <div className="row grow" style={{ borderBottom: 0 }}>
            <div className="cell span-4">
              <div className="value free-text">
                {data.complementaryInformation.join(" | ")}
              </div>
            </div>
          </div>

          {state === "authorized" ? null : (
            <div className="watermark">
              <span>{WATERMARKS[state]}</span>
            </div>
          )}
        </div>
      </body>
    </html>
  );
}
