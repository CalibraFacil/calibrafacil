# NFS-e issuance for labs without an ERP: research

Research only, no product code. Every source was read on **2026-12-13**; the source list at the end
gives each one an id (`[S1]`...). Only public pages were used: no account, no sandbox credentials.
Claims I could not confirm from a primary source are marked **Unconfirmed**. Nothing here is tax
advice: section 6 lists what a lab's accountant has to decide.

## Executive summary

- **The rules changed on 1 November 2026.** Since then every Simples Nacional ME/EPP must issue its
  NFS-e through the national system (Emissor Nacional, web or API), whatever its municipality; MEIs
  have had to since 1 September 2023. Municipal systems are barred from authorising those notes.
  Small labs without an ERP are mostly in that group, so one integration now reaches them nationwide.
- **The national API is free, synchronous and needs only the lab's ICP-Brasil A1 certificate**, which
  a Calibra Fácil instance already stores. No per-note fee, no third-party account, and the private
  key stays on the lab's own server.
- **It is not complete coverage.** A lab outside the Simples still issues in its municipality's own
  system wherever the city has not enabled the national emitters: 2,021 of 5,569 listed
  municipalities (36% of the listed population), including Fortaleza, Salvador, Campinas and
  Guarulhos. Those labs need an aggregator or stay on the web emitter.
- **Aggregators** (Focus NFe, NFE.io, PlugNotas, Nota Gateway) cover 2,000 to 3,700 municipalities,
  cost roughly R$ 90 to R$ 190 a month at the low end, and take custody of the lab's certificate.
  Each lab would need its own account.
- **Recommendation: national API first, behind one provider interface; an aggregator adapter second.**
  Ship in steps: fiscal settings and manual linking of notes, then read-only import of issued notes,
  then issuance with a person confirming each note.
- **Main costs:** the layout moves fast (v1.01 to v1.02 within 2026; CBS/IBS fields for the Simples in
  2027), the software must render the DANFSe itself, and one NFS-e carries one service code while a
  billing document can mix calibration, repair and parts.
- **The accountant decides** service codes, regime fields, retentions, competence date and CBS/IBS
  classification. The software must never guess them.

## 1. The national system

### 1.1 What it is

The Sistema Nacional NFS-e is the national standard for the service invoice, created by a convênio
between the Receita Federal and the municipalities and run by the Comitê Gestor (CGNFS-e); Serpro
operates the platform [S19]. Its parts, as the official manuals name them [S5][S6][S15]:

| Part                                 | Role                                                                                                                 |
| :----------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| **DPS**                              | The declaration the taxpayer signs and sends. The system validates it and turns it into the NFS-e.                   |
| **Sefin Nacional**                   | The national authoriser. Its API receives the DPS and the event requests.                                            |
| **Emissores Públicos Nacionais**     | The three public channels onto Sefin Nacional: web portal, mobile app, API.                                          |
| **ADN** (Ambiente de Dados Nacional) | The national repository. Every NFS-e lands there, including those issued by municipal systems. Distributes by NSU.   |
| **CNC**                              | National register of taxpayers, maintained by each municipality.                                                     |
| **Parâmetros Municipais**            | Per-municipality settings (rates, retentions, benefits, whether the national emitters are enabled), readable by API. |
| **Calculadora de Tributos**          | Receita Federal service that computes CBS/IBS for the note.                                                          |
| **DANFSe**                           | The printable auxiliary document. The XML is the fiscal document; the DANFSe is only its picture.                    |

LC 214/2025 art. 62 is the legal anchor. From 1 January 2026 until 31 December 2032 each municipality
must either authorise the national-standard NFS-e in the national environment or, if it keeps its
own emitter, send every document to the national data environment; a municipality that does not
loses voluntary federal transfers (art. 62 §1, §2, §7) [S1].

### 1.2 The issuing API

From the taxpayer manual v1.0 [S5]:

| Call                                               | What it does                                                                                                      |
| :------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| `POST /nfse`                                       | "Geração síncrona": receives a DPS, returns the NFS-e XML or the rejection. Also performs substitution (see 1.5). |
| `GET /nfse/{chaveAcesso}`                          | Returns the NFS-e.                                                                                                |
| `GET /dps/{id}`                                    | Returns the access key of the NFS-e generated from a DPS id; only for a party named in the note.                  |
| `HEAD /dps/{id}`                                   | Says whether an NFS-e was generated from that DPS id, without the key.                                            |
| `POST /nfse/{chaveAcesso}/eventos`                 | Registers an event (cancellation, manifestation...). Synchronous.                                                 |
| `GET /nfse/{chaveAcesso}/eventos[/{tipo}[/{seq}]]` | Reads events.                                                                                                     |
| `GET /parametros_municipais/{codigoMunicipio}/...` | Convênio parameters, rates per service, retentions and benefits per taxpayer.                                     |

The ADN manual v1.1 adds the distribution API: `GET /DFe/{NSU}` returns the documents in which the
taxpayer is provider, customer or intermediary (up to 50 per call; there is no push), and
`GET /NFSe/{ChaveAcesso}/Eventos` [S6][S15 §19.2, §6.7].

Message format: JSON envelope, with the fiscal document as signed XML, GZip-compressed and
base64-encoded; UTF-8; no namespace prefixes; validated against the XSD (reception rules E1225,
E1228, E1229, E1235) [S7]. The official FAQ confirms batches of up to 50 notes per send [S15 §17.7].

**Unconfirmed:** the exact JSON field names (third-party code uses `dpsXmlGZipB64`) and the base
paths. The official Swagger pages answered **403 Forbidden** without a client certificate when I
tried them, so they cannot be read without a certificate [S3]. Field names and the host/path detail
come from third-party repositories and guides only [S40].

### 1.3 Authentication and signature

Two uses of an ICP-Brasil certificate, checked separately [S7]:

- **Connection (mTLS), the "certificado de transmissão".** Rejected unless it is an ICP-Brasil
  certificate, version 3, not a CA certificate, within validity, with a reachable CRL, not revoked,
  with key usage that allows client authentication, and carrying the CNPJ or CPF extension (errors
  E1200 to E1209).
- **XML signature of the DPS.** Mandatory on the API (E0717). The certificate must allow "Assinatura
  Digital" and "Não Recusa" and carry the CNPJ (OID 2.16.76.1.3.3) or CPF (OID 2.16.76.1.3.1)
  extension (E0716). It must be the emitter's own, or a valid representation must exist (E0718):
  same CNPJ root (head office and branches), the legal representative of the CNPJ signing with their
  e-CPF, an MEI's own CPF, or an electronic procuração.

The FAQ states the combined requirement as: ICP-Brasil v3, A1 or A3, key usage "Assinatura Digital"
plus "Não Recusa" plus "Autenticação de Cliente" [S15 §17.1]. The signature is enveloped, on the
element that carries the `Id` attribute [S15 §17.1].

**Sources disagree on the signature algorithm.** The official XSD package ships the generic
`xmldsig-core-schema.xsd` and fixes no algorithm [S10]. One open-source implementation signs with
RSA-SHA1, others with RSA-SHA256 [S40][S41]. Treat it as something to establish in produção restrita.

### 1.4 Can a third-party application call it for a taxpayer?

Yes, two ways, both documented [S15 §17.7, §28.2][S6]:

1. **With the taxpayer's own certificate.** This is the Calibra Fácil case: the lab's instance holds
   the lab's A1 and signs and connects as the lab. Nothing to register.
2. **With the integrator's certificate plus a procuração eletrônica.** Since 31 October 2026 [S4] the
   taxpayer can grant a procuração for the NFS-e service in the Portal de Serviços da Receita Federal
   ("Nova Autorização"). The integrator then connects and signs with its own e-CNPJ; the DPS still
   names the client as emitter. It covers issuance, cancellation, substitution, manifestation and
   the distribution queries, and works in produção restrita.

Route 2 is how a hosted integrator works. A self-hosted open-source project has no central entity to
hold procurações, so route 1 is the natural one.

Issuing without a certificate (gov.br login) exists only for individuals and MEIs typing notes by
hand on the web or the app; any API issuance needs a certificate [S15 §17.7].

### 1.5 Numbering, idempotency, cancellation, substitution, events

- **DPS identity.** `id` = "DPS" + municipality (7) + type of registration (1) + CNPJ/CPF (14) +
  série (5) + number (15). The série for an application must be 00001 to 49999; 70000+ belongs to
  the web portal (error E0010) [S7][S15 §18.1].
- **Duplicates are refused.** A DPS whose série, number, municipality and CNPJ already produced an
  NFS-e is rejected with E0014 [S7]. With `GET`/`HEAD /dps/{id}` this gives a safe retry: resend the
  same DPS, and if the answer is E0014 fetch the key.
- **The NFS-e number is the system's.** `nNFSe` is assigned by Sefin Nacional. On a timeout a
  reserved number is discarded, so gaps are normal, and a number is never reused, even for a
  cancelled note [S15 §18.5, §18.6].
- **Dates.** `dhEmi` cannot be later than the processing time (E0008); `dCompet` (the date of the
  service) cannot be later than `dhEmi` (E0015) [S7].
- **Cancellation** is event 101101, with a reason code (1 error in issuance, 2 service not rendered,
  9 other) and a text of 15 to 255 characters [S8]. **The window is each municipality's**: if the
  city sets none, the system applies 730 days. The city may also cap the value, forbid cancelling a
  note with no customer identified, or forbid cancelling once the tax was paid (E0827). After the
  window the only path is a "Solicitação de Análise Fiscal para Cancelamento", which the city grants
  or denies [S8][S15 §9.2, §9.4].
- **Substitution** is a new DPS that carries the key of the note it replaces (`chSubstda`) and one of
  six reason codes; the system cancels the old note and links the two. For a Simples Nacional
  provider the substitute cannot change the customer's identification, the competence date or the
  service value (E0061); outside the Simples it cannot change the competence date, the service code
  or the place of service [S7][S15 §10.1, §10.4]. So for a Simples lab, a wrong amount means cancel
  and reissue, not substitute.
- **Events** also include the customer's confirmation or rejection of a note. A rejection does not
  cancel anything by itself [S8][S15 §25].

### 1.6 DANFSe

The government API that generated the DANFSe PDF was **suspended on 3 August 2026**. Each issuing
software must now render the PDF from the authorised XML, following Nota Técnica 008 (v1.03,
2 December 2026): the fixed layout of its Annex I, minimum fonts, a QR code pointing to
`https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=<chave>`, a "CANCELADA" or "SUBSTITUÍDA"
watermark, "NFS-e SEM VALIDADE JURÍDICA" for test notes, and nothing that is not in the XML
[S12][S15 §17.8].

### 1.7 Environments, versions, limits

- **Produção restrita** is the test environment (`sefin.producaorestrita.nfse.gov.br`,
  `adn.producaorestrita.nfse.gov.br`); `tpAmb` 2 marks a test DPS. The same certificate rules apply
  there, so testing needs a real ICP-Brasil certificate [S3][S15 §17.2].
- **Two layout versions run in production side by side**: v1.01 (NT 004 + NT 007) and v1.02
  (NT 009), each with its own endpoint (`/SefinNacional` and `/v2`) [S2][S3]. NT 009 reached
  production on 7 or 8 December 2026 (the Receita's notice says the 7th, the change log the 8th)
  [S4][S19]. The page gives no date for switching v1.01 off, but layout versions do expire (rule
  E1260, "prazo de aceitação da versão do leiaute expirou") [S8].
- **Pace of change.** The official change log has twelve entries between March and December 2026,
  eight in production and four in produção restrita, including renumbered error codes and
  repositioned XML elements [S4].
- **Rate limits: Unconfirmed.** None of the manuals, the FAQ or the change log I read states one.

### 1.8 Adoption now

| Fact                                                                                                                  | Source     |
| :-------------------------------------------------------------------------------------------------------------------- | :--------- |
| All 5,571 federated entities have joined the platform; 5,546 municipalities are active.                               | [S16][S19] |
| More than 2.8 billion notes received in 2026, up to 27 November.                                                      | [S19]      |
| Municipalities with their own emitter have had to share every note with the ADN since 1 January 2026.                 | [S1][S15]  |
| **MEI**: national system mandatory since 1 September 2023 (Resolução CGSN 169/2022), whatever the municipality.       | [S21][S15] |
| **Simples Nacional ME/EPP**: national emitter (web or API) mandatory since 1 November 2026 (Resolução CGSN 191/2026). | [S17][S18] |
| The Simples date was first 1 September 2026 (Resolução CGSN 189/2026, revoked). Older pages still show it.            | [S17]      |

The Simples rule is strict: for service dates from 1 November 2026 the municipal system must block
these taxpayers, and a note that slips through is rejected at the ADN; "even companies whose ERP
already talks to the prefeitura must repoint the integration to the Emissor Nacional API"
[S18][S15 §20.1].

**Who still issues in a municipal system.** A taxpayer that is neither MEI nor Simples uses the
national emitters only where the municipality enabled them (`aderenteEmissorNacional = 1` in the
Parâmetros Municipais API); elsewhere it stays on the city's own system and webservice
[S15 §19.6]. From the official list of 24 November 2026 [S16] (my own count over the file):

- 3,548 municipalities have the national emitters enabled, 2,021 do not. By the population column
  of the same file that is 63.8% against 36.2%.
- Of the 158 municipalities with 200,000 inhabitants or more, 91 have them enabled.
- Enabled: São Paulo, Rio de Janeiro, Brasília, Belo Horizonte, Manaus, Curitiba, Recife, Goiânia,
  Porto Alegre. Not enabled: Fortaleza, Salvador, Belém, Guarulhos, Campinas, Maceió, Campo Grande,
  Teresina, João Pessoa, São Bernardo do Campo, Sorocaba, Ribeirão Preto.

**Caveat.** The flag does not say that every taxpayer of the city may use the national emitters. A
city can adopt them in phases and authorise taxpayers one by one in the CNC
(`situacaoEmissaoPadraoContribuintesRFB = 0`) [S15 §5.2, §19.6]. São Paulo is flagged as enabled in
the list while its own guidance of December 2025 still describes issuance in its own system with two
layouts [S22]; that page predates the Simples rule and I found no newer statement from the city. The
integration must ask the Parâmetros Municipais API per lab, never assume from a list.

### 1.9 CBS/IBS: what the layout requires in 2026 and 2027

Corrected on 2026-12-14 against Ato Conjunto RFB/CGIBS nº 7 of 11 November 2026 [S42], which amends
nº 4 [S20]; the earlier text of this section gave 1 December 2026 for the specific cases and left the
Simples scope open.

- **Schedule** (Ato Conjunto nº 4, art. 1, III, as amended by nº 7) [S20][S42]: NFS-e for services in
  general subject to ISS (alínea "d", which covers 17.09) from **1 October 2026**, unchanged; the
  specific cases of alíneas "a"–"c" (platforms, subitems 1.03, 1.05, 1.09, 16.01) from **1 March
  2027**, and alíneas "e"–"h" (intangibles, condominiums, leases, residual) from **1 January 2027**.
- **Simples Nacional optants** (new § 1º of art. 1) [S42]: from **1 January 2027** for alíneas
  "d"–"h" (calibration included) and 1 March 2027 for the others. This covers every Simples optant
  (ME, EPP and MEI), not only those who chose something in the September 2026 window. The FAQ wording
  that tied the date to optants "que optarem pelo destaque na janela de setembro/2026" [S15 §15.1]
  predates Ato nº 7 and contradicts the FAQ's own answers 15.4, 15.5 and 20.4; the act's text
  settles it.
- **2026 rates do not reach Simples optants**: LC 214/2025, art. 348, III, "c" [S43].
- **2026 is tolerant.** Rule E0855 of Anexo I v1.02 rejects a DPS without the IBSCBS group from
  competence 1 October 2026, but until 31 December 2026 the omission is not rejected; it counts as
  "desconformidade", subject to sanctions. A note that does fill the group has it fully validated
  [S15 §15.1, §15.2][S19]. No official text confirms that E0855 starts rejecting on 1 January 2027;
  plan for it.
- **Simples labs in 2026**: the national emitter is mandatory (from 1 November 2026 for ME/EPP), the
  IBSCBS group is not. The layout says "para optantes do Simples Nacional, os grupos IBSCBS só serão
  obrigatórios a partir de 2027" [S7][S15 §20.4].
- **Simples labs in 2027.** NT 009 v1.02, item 2.4, and its Anexo VI v1.04.02 [S11][S44] add
  `prest/regTrib/regApIBSCBSSN` (1 IBS and CBS inside the Simples; 2 CBS inside, IBS under the regular
  regime; 3 both under the regular regime), `serv/cServ/cAtvSN` (the LC 123 activity: 07–14, 90) and
  `opSimpNac = 4` (pending), and in the NFS-e `vReceitaBrutaSN` and `gTribSN`. Anexo VI makes
  `regApIBSCBSSN` and `cAtvSN` **mandatory whenever `opSimpNac` is 3 or 4, with no date condition**,
  and adds rule E0960 (`gIBSCBS` required when the class is taxed). These ship in **"Release 4", on
  24 December 2026 in both environments** [S45]; the XSD v1.02 of 8 December 2026 does not carry them
  yet. The Receita says the Calculadora computes for Simples companies from January 2027 and "basta a
  nota enviar as informações básicas da operação" [S19].
- **Codes for calibration** (Anexo VIII v1.02.00) [S46]: item 17.09, NBS 1.1404.42.00 and
  1.1404.43.00, `cAtvSN` 9 (fator R, Anexo III or V), `cIndOp` 050101 at the provider's
  establishment and 050102 away from it, `cClassTrib` 000001 (CST 000). 14.01/14.02: `cAtvSN` 7.
- **Non-Simples labs** must already carry the IBSCBS group (since 1 October 2026): the operation
  indicator `cIndOp`, the tax situation code and `cClassTrib`, plus the NBS code (rule E0322)
  [S7][S11][S14].
- **Totals.** During 2026 `vTotNF = vLiq`. From 1 January 2027 the total adds CBS and IBS for the
  regular regime and for a Simples provider with `regApIBSCBSSN` 3; with 2 it adds IBS; with 1 it
  stays `vLiq` (the taxes are inside the DAS) [S15 §15.5][S44].
- **New in v1.02**: alphanumeric CNPJ (all CNPJ fields became text) [S11]. Calibra Fácil stores tax
  ids as text already, but any digits-only validation would break.
- **What Calibra Fácil does** (December 2026): it declares the group for a Simples note with a
  competence from 1 January 2027, sends `regApIBSCBSSN` and `cAtvSN` from 24 December 2026 (a switch
  for operators), and refuses a 2027 note whose IBS/CBS settings are incomplete; see
  [nfse.md](./nfse.md).

## 2. Aggregators

All four publish a REST/JSON API that hides the municipal differences. Facts are from each vendor's
own pages; prices are list prices on the access date.

### 2.1 Focus NFe

- **Coverage:** "mais de 3.500 municípios"; a new municipality costs R$ 199 and takes 15 days.
  Separate endpoints for municipal NFS-e (`/v2/nfse`) and the national standard (`/v2/nfsen`); the
  vendor's docs already route MEI and Simples to the national environment [S30][S31].
- **Authentication of the lab:** the lab's **A1 certificate is uploaded** (base64 PFX plus password),
  e-CNPJ or e-CPF; A3 is not accepted. API calls use HTTP Basic with a per-company token [S30][S31].
- **API:** synchronous pre-validation, asynchronous authorisation; a caller-supplied `ref` is the
  unique reference; webhooks with retries for up to 48 hours; 100 requests per minute per token;
  homologação needs a real CNPJ and a valid A1 [S31].
- **Price:** Solo R$ 94.90/month (1 CNPJ, 100 documents, R$ 0.11 per extra); Start R$ 119.90
  (3 CNPJs); Growth R$ 572 (unlimited CNPJs, 4,000 documents). No setup fee, no lock-in, 30-day
  trial. A notice says prices will be presented differently in 2027 [S30].
- **Terms (23/09/2025):** the contracting party is the registered user; a reseller plan exists in
  which the end companies are the reseller's clients and the reseller pays for all of them; the
  vendor stores the certificate and password encrypted; it "não realiza, em hipótese alguma, cálculo
  de tributos"; it disclaims liability for failure to issue; XML kept at least 5 years while the
  service is active; support by ticket and e-mail only [S32].

### 2.2 NFE.io

- **Coverage:** a list of integrated prefeituras; no count on the pages read. **Unconfirmed:**
  national-standard support (the getting-started page does not mention it) [S34].
- **Authentication of the lab:** A1 `.pfx` uploaded per company; some cities also need the
  prefeitura's webservice login [S34].
- **API:** API key in the `Authorization` header; asynchronous; a free test mode that simulates the
  prefeitura and needs no certificate; SDKs for Node, Python, PHP, Ruby [S34].
- **Price:** Inicial R$ 1,075/year (up to 100 notes a month, 2 CNPJs, API not listed); Base
  R$ 190/month (250 notes); Crescimento R$ 265 (500); Escala R$ 375 (1,000). No overage price
  published; going to production goes through the sales team. The page's metadata is dated April
  2025, so the prices may be stale [S33][S34].

### 2.3 PlugNotas (TecnoSpeed)

- **Coverage:** "mais de 2 mil cidades homologadas" with one layout; states readiness for the
  national model and reading received notes from the ADN [S35].
- **Audience:** software houses first ("o PlugNotas é para o seu ERP"); white-label printing [S35].
- **Price:** not published; a quote through a sales form [S35]. Third-party comparisons describe a
  monthly minimum, per-CNPJ licensing and annual terms, but those are competitors' pages:
  **Unconfirmed** [S38].
- The documentation site renders client-side and returned no text to my fetch, so authentication,
  sandbox and webhook details are **Unconfirmed** here.

### 2.4 eNotas and Nota Gateway

- **eNotas** today is a ready-made emitter for online sellers; its pricing page requires a Hotmart
  account and one subscription covers one CNPJ. It is not an API product for third-party software
  [S37].
- **Nota Gateway** is the former "eNotas Gateway" (the site says so; its footer names Virtual NFE
  Desenvolvimento de Softwares, Belo Horizonte). REST/JSON with an API key, "mais de 3.700 cidades",
  one call whether the city uses its own system, a third-party provider or the Emissor Nacional, and
  issuance without a certificate in more than 1,000 cities. Aimed at ERPs and large companies.
  **No public prices**: sales contact only. The page I read was labelled a preview [S36].

### 2.5 Others

- **Nuvem Fiscal**: its domain did not resolve from this machine on the access date, so I could not
  assess it. **Unconfirmed** either way.
- **Notaas, FiscalAPI** and similar newer vendors publish per-note prices (R$ 0.07 to R$ 0.15 in
  their own comparisons) [S38]. I read only their marketing pages and did not assess them.
- **Open-source libraries** for the national API appeared during 2026, in TypeScript, PHP and
  Python, most under MIT, all young: created between May and November 2026, between 0 and 16 stars
  [S41]. They show the work is feasible and are useful reading, but none is a dependency to lean a
  fiscal feature on yet.

### 2.6 What matters for a self-hosted open-source product

- **Each lab needs its own account** and pays the vendor directly. The project cannot be the
  reseller: a reseller pays for every end company and answers for the terms [S32], and there is no
  company behind Calibra Fácil to do that.
- **The certificate leaves the lab's server.** Every aggregator that signs for the lab holds a copy
  of its A1 and password. Focus NFe's own terms note that with an A1 nobody can guarantee what other
  copies exist [S32].
- **Webhooks assume a reachable server.** A self-hosted instance may sit behind NAT, so polling must
  work on its own, within the vendor's rate limit.
- **The integration is small** compared with the national API: JSON in, status and PDF out, the
  vendor absorbs layout changes and renders the DANFSe.

## 3. The certificate

**What Calibra Fácil holds.** Each unit has a wallet of ICP-Brasil A1 certificates
(`organization_signing_certificate`: encrypted PKCS#12, encrypted password, `subject_identifier`,
validity), one of them the default that signs calibration certificates. Upload accepts a certificate
whose chain reaches an ICP-Brasil root and whose key usage has digital signature **or**
non-repudiation (`packages/signing/src/credential-validation.ts`). Nothing restricts it to an
e-CNPJ: a lab may have uploaded the company's e-CNPJ or a person's e-CPF.

**Would it work for the national API?**

| Wallet certificate                                           | XML signature of the DPS                                                                                                  | mTLS connection                                   |
| :----------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------ |
| e-CNPJ of the lab (same CNPJ, or same 8-digit root)          | Accepted: it is the emitter's own, or head office/branch [S7].                                                            | Accepted if it meets the transmission rules [S7]. |
| e-CPF of the company's legal representative at the Receita   | Accepted without procuração: "representante legal do CNPJ" [S7].                                                          | Same.                                             |
| e-CPF of the technical manager, not the legal representative | **Rejected (E0718)** unless the lab grants that CPF a procuração eletrônica for the NFS-e service [S7][S15 §17.2, §28.2]. | The reception rules list no ownership check [S7]. |

Three things to verify on each certificate, which today's upload check does not:

1. Key usage must have digital signature **and** non-repudiation (the wallet accepts either).
2. It must allow client authentication.
3. The CNPJ or CPF in the certificate must stand in one of the accepted relations to the unit's CNPJ.

ICP-Brasil A1 certificates for people and companies normally carry all three usages, and the FAQ
says there is "no restriction against RFB e-CNPJ certificates" [S15 §17.1]. I did not check this
against the ICP-Brasil profile documents: **Unconfirmed** as a general statement; the product should
inspect each certificate and say what is missing.

**Which kind labs actually upload is not established by any source.** ISO/IEC 17025 certificates are
authorised by a named person, so a signatory's e-CPF is plausible. Ask the labs (section 7). A fiscal
certificate setting separate from the calibration-signing default is the safe design: same wallet,
its own choice.

One practical point: the national server checks the certificate's revocation list itself and fails
with E1206 when it cannot [S15 §17.3]. That check is on the government's side, but the lab's server
needs outbound access to `sefin.nfse.gov.br` and `adn.nfse.gov.br`.

## 4. Calibration-lab specifics

### 4.1 Service item and national code

**The LC 116 list has no item that names calibration or metrology.** I searched the official
national service list (Anexo B) for "calibr", "aferi" and "metrolog" and found nothing [S9]. The
candidates, with their national tax codes [S9][S23]:

| Subitem (cTribNac)   | Text                                                                             | Typical argument for a lab                                 |
| :------------------- | :------------------------------------------------------------------------------- | :--------------------------------------------------------- |
| **17.09** (`170901`) | "Perícias, laudos, exames técnicos e análises técnicas."                         | Calibration ends in a certificate with measured results.   |
| **14.01** (`140101`) | Maintenance, "revisão", repair and conservation of machines, devices, equipment. | Adjustment and repair of instruments; parts go under ICMS. |
| **14.02** (`140201`) | "Assistência técnica."                                                           | Technical visits and diagnosis.                            |

I found **no municipal ruling on calibration**. Secondary guides report labs using each of the three
and tell the reader to ask the municipality [S39]. This is the accountant's call, per municipality,
and it may differ per service (calibration against repair).

The choice has consequences beyond the ISS rate. The official correlation table (Anexo VIII) maps
17.09 to Simples activity code 9 ("sujeitos ao Fator R, Anexo III ou V") and 14.01/14.02 to code 7
("tributados exclusivamente pelo Anexo III"); it maps 17.09 to NBS 1.1404.4x ("análise e exames
técnicos", e.g. 1.1404.42.00 physical properties, 1.1404.43.00 electrical and mechanical systems)
and 14.01 to NBS 1.2001.x (1.2001.82.00 covers repair of "instrumentos ... de precisão"); for both
it gives operation indicators 050101 (service at the provider's establishment) and 050102
(elsewhere), and `cClassTrib` 000001 (fully taxed) [S14]. The table calls itself "apenas um trabalho
inicial" with no validation rules built on it, so it is a guide, not a rule [S13].

Municipalities may also require their own complementary code (`cTribMun`, 3 digits) [S7]; the
Parâmetros Municipais API returns a city's rates and regimes per service subitem [S5].

### 4.2 Where the ISS is due, and retention

- **Place.** The general rule of LC 116 art. 3 applies: the provider's establishment. Subitems
  14.01, 14.02 and 17.09 are not among the exceptions of incisos I to XXV [S23]. The official
  incidence table agrees: all three are marked only for the provider's establishment [S7]. So an
  on-site calibration at a customer in another city still owes ISS to the lab's city. The national
  system computes the municipality of incidence from the service code; the emitter does not choose
  it [S15 §7.2].
- **Retention by the customer.** LC 116 art. 6 §2 II makes the customer responsible only for a
  closed list of subitems (3.05, 7.02, 7.04, 7.05, 7.09, 7.10, 7.12, 7.16, 7.17, 7.19, 11.02, 17.05,
  17.10), which excludes 14.01, 14.02 and 17.09. Beyond that list, retention needs a municipal law
  under the caput of art. 6 [S23]. The national system refuses "retained by the customer" when the
  municipality of incidence is not the customer's own (rule E0031) [S15 §7.9]. In practice
  retention arises for a lab mostly when the customer is in the lab's own city and that city's law
  makes the customer a substitute.
- **Simples Nacional and retention.** LC 123 art. 21 §4 lets a customer retain ISS from a Simples
  provider only where LC 116 art. 3 allows, at the effective rate the provider prints on the note;
  a note silent on the rate is retained at 5%. I read this through summaries of the law, not the
  Planalto text: **Unconfirmed** in its exact wording [S24].
- **Federal retentions** (IRRF, PIS/COFINS/CSLL, INSS) exist as fields in the DPS (`tribFed`). When
  they apply to a lab's services, and that Simples providers are generally outside them, are
  questions I did not research to a primary source: for the accountant.

### 4.3 Regimes of small labs

- **Simples Nacional ME/EPP** (`opSimpNac = 3`). The DPS also asks `regApTribSN` (taxes computed
  inside the Simples or, above the sub-limit, ISS outside). With taxes inside the Simples the system
  **blocks the ISS rate and amount fields**: the note shows no ISS, by design, because the tax is
  paid in the monthly PGDAS-D [S15 §20.2]. `pTotTribSN`, the approximate tax percentage, takes the
  nominal rate of the lab's bracket, or the lab opts out with `indTotTrib = 0` [S15 §20.5].
- **MEI** (`opSimpNac = 2`). Cannot inform retention values at all [S15 §15.5]. A calibration lab as
  an MEI is unlikely but possible for a one-person business.
- **Lucro Presumido or Real** (`opSimpNac = 1`). ISS at the municipal rate (2% to 5% [S23]), federal
  retentions when applicable, and the IBSCBS group since 1 October 2026 (section 1.9).

### 4.4 2026 points specific to this business

- **Parts are not service.** Item 14.01 excludes "peças e partes empregadas, que ficam sujeitas ao
  ICMS" [S23], and the Simples rules forbid an NFS-e for an operation subject only to ICMS
  [S15 §20.1]. A service order that bills parts from the materials catalog cannot go whole onto an
  NFS-e; the parts need an NF-e (goods invoice), which is outside this research.
- **One service code per note.** In the DPS the service group and `cTribNac` occur exactly once
  [S7]. A billing document that mixes calibration (say 17.09) and repair (14.01) needs two notes, or
  a decision by the accountant to bill under one code.
- **The competence date is the date of the service**, "a mesma que a data do fato gerador" [S7], not
  the billing date. A lab that bills a month's calibrations in one document has to decide which date
  to declare; for Simples labs it also decides which system issues (the 1 November cut-over was by
  competence date [S18]).

## 5. What it would take in Calibra Fácil

Outline only: integration points and risks, no design.

### 5.1 Where it attaches

Today `apps/docs/content/docs/financeiro/visao-geral.mdx` says the Finance module "does not issue tax
invoices". Billing produces a `billing_document` (one per service order, or per group of standalone
calibrations) with `billing_document_item` lines; issuing it gives it a number and one installment;
"Send to ERP" pushes it to Conta Azul or the generic connector, and Conta Azul's fiscal documents
come back read-only into `integration_object_link` rows with target `remote_document`
(`apps/api/src/domains/finance/integrations/`). An NFS-e would be a new fiscal record attached to an
**issued** billing document, issued by an explicit action next to "Send to ERP".

### 5.2 Data the lab configures once (per unit)

A unit can be its own establishment (`organization_unit.cnpj`, `legal_name`, address), so fiscal
settings belong to the unit, like the certificate wallet.

| Setting                                                                         | Have it today?                                                          |
| :------------------------------------------------------------------------------ | :---------------------------------------------------------------------- |
| CNPJ, legal name, address of the emitter                                        | Yes (`organization.cnpj`, `organization_unit.*`).                       |
| IBGE municipality code of the emitter (`cLocEmi`)                               | No: only city and state as text.                                        |
| Inscrição municipal (`IM`, optional in the layout)                              | No.                                                                     |
| Simples situation and regime (`opSimpNac`, `regApTribSN`, `regEspTrib`)         | No.                                                                     |
| DPS série (00001 to 49999) and next number                                      | No.                                                                     |
| Environment (produção restrita or produção)                                     | No.                                                                     |
| Fiscal certificate (which wallet entry)                                         | The wallet exists; the choice and the extra checks of section 3 do not. |
| Approximate-tax setting (`pTotTribSN` or opt out)                               | No.                                                                     |
| From 2027 or for non-Simples: `regApIBSCBSSN`, `cAtvSN`, `cIndOp`, `cClassTrib` | No.                                                                     |

### 5.3 Data per service

`service` has name, method, price and currency, no fiscal fields. Each service needs the accountant's
`cTribNac`, optionally `cTribMun` and NBS, and a description template. Quote items and the evaluation
fee are free text today, so they need a default code too.

### 5.4 Data per note, and where it comes from

| DPS field                                            | Source in the model                                                                                                          |
| :--------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- |
| Customer CNPJ/CPF (`toma`)                           | `customer.tax_id`. Already a billing blocker when missing (`evaluateOrderBlockers`).                                         |
| Customer name                                        | `customer.name` (razão social).                                                                                              |
| Customer address                                     | `customer.address` (CEP, street, number, complement, neighbourhood, city, state). **No IBGE code**: needs a lookup from CEP. |
| Customer e-mail                                      | `customer.email`.                                                                                                            |
| Service value (`vServ`), discount                    | `billing_document.subtotal_cents`, `discount_cents`. Amounts are integer cents; the DPS wants decimals with two places.      |
| Service description (`xDescServ`, up to 2,000 chars) | `billing_document_item.description`, calibration codes, certificate numbers.                                                 |
| Service code                                         | From the items' services (5.3). One code per note (4.4).                                                                     |
| Place of service (`cLocPrestacao`)                   | The unit's municipality, or the customer's site for on-site work (`visits`).                                                 |
| Competence date (`dCompet`)                          | Not stored as such. Candidates: certificate approval date, delivery date. The accountant's rule (4.4).                       |
| Retention (`tpRetISSQN`), federal taxes              | Not modelled. Accountant's rule per customer.                                                                                |

The system checks the customer's municipality against the Receita's CNPJ register in some cases
(rules 312 and 313 apply to the "destinatário") and the FAQ documents CEP and register mismatches as
a common rejection [S7][S15 §4]. Customer records typed by hand will hit this.

### 5.5 Idempotency and failure handling

A fiscal document must be issued at most once per billing document, and never lost.

- Reserve the DPS number in the same transaction that creates the fiscal record, persist the signed
  XML, then send. The DPS id is the idempotency key the government itself enforces (E0014).
- On timeout or unknown outcome, never issue a new number: resend the same DPS, or ask
  `HEAD`/`GET /dps/{id}` and fetch the note by key (section 1.5).
- The background queue already gives at-least-once delivery with lease fencing and idempotency
  receipts (`docs/operations/queue-idempotency.md`); the receipt ledger fails open, so the DPS id,
  not the receipt, must be the guard.
- Rejections are data errors with official codes; keep the code and the message, show them in
  Portuguese, and do not retry automatically.
- The lifecycle needs a state machine under the repo's rule (`packages/schemas/src/machines/`, with
  the generated Postgres guard): roughly draft, sent, authorised, rejected, cancellation requested,
  cancelled, substituted.
- Store the authorised XML permanently (it is the fiscal document) and treat it as evidence: tenant
  table with row-level security, hand-written migration, retention class.
- Clock: `dhEmi` later than the server's processing time is rejected (E0008). A self-hosted server
  with a drifting clock will fail.
- Mutual exclusion with the ERP path: a lab with Conta Azul or Omie issues its NFS-e there. Native
  issuance must be off, or refuse, when an ERP integration issues notes, or the lab issues twice.

### 5.6 Cancellation

"Void document" today asks for a reason of 3 characters and frees the service order for a new
charge. With an authorised NFS-e attached, voiding must first cancel the note (reason code plus 15 to
255 characters), and the cancellation can be refused: window expired, tax already paid, city block
(section 1.5). The billing void and the fiscal cancellation are two outcomes that can diverge, and
the screen has to show that state rather than hide it.

### 5.7 Handing the DANFSe and XML to the customer

The portal already has the slot. `PortalServiceOrderFinancialSummary.documents` carries rows of kind
`fiscal_document`, resolved from `integration_object_link` (`nfse:<chave>:xml`) into signed storage
links (`apps/api/src/domains/service-orders/portal-financial-summary.ts`), and
`apps/portal/src/features/service-orders/financial-summary-card.tsx` renders them. Two changes are
needed: the summary is hidden unless a financial integration is "connected", which a lab issuing
natively does not have; and only the XML link exists today, so the DANFSe PDF has to be rendered
(Gotenberg and `packages/documents` are there; NT 008 is strict about layout) and offered next to it.
The customer can also verify any note on the public consultation page by its access key [S12].

### 5.8 New technical ground

- XML signature (XMLDSig, canonicalisation) and XSD validation: the repo has `node-forge` and
  `pkijs` for PAdES, nothing for XML. A new dependency under the supply-chain rules.
- mTLS with a client key taken from the wallet's PKCS#12, from the Bun runtime of the API and worker.
- Testing: produção restrita needs a real ICP-Brasil certificate and a real CNPJ, so CI cannot call
  it. Tests need recorded fixtures plus a manual check by someone with a certificate.
- Cloud-only: issuance stays out of the desktop offline mode (data-policy registry).
- Outbound calls go to fixed government hosts, unlike the generic connector's lab-typed URL.

### 5.9 Risks

| Risk                                                                                          | Why it matters                                                                  |
| :-------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| Layout churn (two versions live, v1.01 expiry undated, 2027 Simples fields, undated changes). | A self-hosted lab on an old release stops issuing. Needs a release discipline.  |
| Wrong fiscal data issued under the lab's name.                                                | The note is a tax confession (LC 214 art. 60 §1 [S1]); fixes are limited (1.5). |
| Mixed billing documents (parts, two service codes).                                           | Cannot be one NFS-e.                                                            |
| Certificate mismatch (e-CPF of a non-representative).                                         | Rejected until a procuração is granted.                                         |
| No readable API contract without a certificate.                                               | Field names and algorithm must be learned in produção restrita.                 |
| DANFSe rendered by us.                                                                        | A wrong PDF misleads customers; the XML prevails [S15 §17.8].                   |
| Non-Simples labs in cities without the national emitters.                                     | Not covered by the national API at all.                                         |

## 6. Options compared, and the recommendation

### 6.1 Comparison

| Criterion                                | National API, direct                                   | Aggregator (Focus NFe as reference)                                    | Web emitter by hand (today) |
| :--------------------------------------- | :----------------------------------------------------- | :--------------------------------------------------------------------- | :-------------------------- |
| Simples ME/EPP and MEI, any city         | Yes (mandatory channel since 1 Nov 2026)               | Yes, the vendor routes to the national environment                     | Yes                         |
| Non-Simples, city with national emitters | Yes                                                    | Yes                                                                    | Yes                         |
| Non-Simples, city without them           | **No**                                                 | Yes, where the city is integrated (2,000 to 3,700 cities by vendor)    | City's own portal           |
| Cost to the lab                          | None                                                   | About R$ 95/month for 1 CNPJ and 100 notes; others R$ 190+ or by quote | None                        |
| Account outside the lab's server         | None                                                   | One per lab, contract with the vendor                                  | gov.br or certificate login |
| Custody of the A1                        | Stays on the lab's server                              | Copied to the vendor                                                   | The lab's                   |
| Processing                               | Synchronous                                            | Asynchronous; webhook or polling                                       | Manual                      |
| DANFSe                                   | We render it (NT 008)                                  | Vendor returns the PDF                                                 | Portal prints it            |
| CBS/IBS in 2027                          | We follow each layout change; the Calculadora computes | Vendor follows the layout; the lab still supplies the classification   | Portal computes             |
| Build effort                             | High: XML, XSD, signature, mTLS, events, DANFSe        | Low to medium: JSON adapter, polling, settings                         | None                        |
| Upkeep                                   | Continuous, tied to government releases                | Low; depends on one vendor's API, prices and terms                     | None                        |
| Fits self-hosted open source             | Well: no intermediary, no fee, nothing central         | Acceptable as an option; each lab contracts by itself                  | n/a                         |

### 6.2 Recommendation

**National API first, behind one provider interface, with an aggregator as a second adapter.**

Why the national API first:

1. **It is where the target labs must issue anyway.** A lab without an ERP is typically a small
   Simples company, and since 1 November 2026 its only lawful channels are the national web emitter
   and the national API. An aggregator would only be a paid relay to the same endpoint.
2. **It fits the deployment model.** Each lab runs its own instance and already keeps its A1 in it.
   Direct issuance needs no account, no contract, no fee, and no secret leaving the server.
3. **One integration, one layout,** instead of a vendor dependency in the middle of a fiscal flow of
   an open-source project nobody is paid to keep.

Why still an interface, and an aggregator later: labs outside the Simples in the 2,021 cities
without the national emitters cannot use the national API, and some labs may prefer to pay a vendor
to absorb the churn. The interface also keeps the fiscal record, the state machine, the portal
hand-off and the settings independent of the transport. The price of the direct route is the upkeep
in 5.9; if the project cannot commit to tracking government releases, the aggregator adapter is the
fallback, with its cost and custody trade-off stated to the lab.

### 6.3 What could ship first, safely

1. **Fiscal settings and manual linking.** Per-unit fiscal profile, per-service codes, and a
   "fiscal data" view of each issued billing document with exactly what the lab types into the web
   emitter. The lab records the note's access key and attaches the XML and PDF, and the portal hands
   them to the customer. No transmission, no fiscal risk, and it produces the data model everything
   else needs.
2. **Read-only import.** With the lab's certificate, read the ADN distribution API and match notes
   the lab issued on the web emitter to billing documents by customer and amount. It exercises mTLS
   and XML parsing without being able to issue anything wrong.
3. **Issuance for Simples ME/EPP**, one service code per note, in produção restrita first, then
   production: a person reviews and confirms each note; cancellation included; no automatic
   issuance, even where "Automatic sending" bills by itself.
4. **Later:** substitution, non-Simples with the IBSCBS group, splitting mixed documents, the
   aggregator adapter, automatic issuance.

Step 3 should not start before a lab volunteers a certificate for produção restrita and the 2027
Simples layout questions (section 1.9) are settled, since it would otherwise ship days before a
layout change.

### 6.4 What stays a human decision (the lab's accountant)

- The service code (`cTribNac`, `cTribMun`, NBS) of each service, per municipality.
- The regime fields: Simples situation, `regApTribSN`, special municipal regime, and from 2027 the
  CBS/IBS regime inside or outside the Simples.
- Whether and how much is retained, per customer: ISS, IRRF, PIS/COFINS/CSLL, INSS.
- The competence date rule, and how consolidated billing maps to notes.
- How parts and mixed service orders are invoiced (NF-e for goods).
- The CBS/IBS classification (`cClassTrib`, `cIndOp`) when it becomes mandatory for the lab.
- Every cancellation and substitution.

The software's part is to refuse to issue while any of these is unset, to show exactly what will be
declared before it is sent, and to keep who confirmed it in the audit trail.

## 7. Open questions

### For the lab owner

1. Which tax regime are you in: MEI, Simples Nacional (ME/EPP), Lucro Presumido or Real?
2. How do you issue NFS-e today: national web emitter, prefeitura portal, your accountant, an ERP?
   How many notes a month?
3. Which certificate is in your "Certificados ICP" wallet: the company's e-CNPJ or a person's e-CPF?
   Is that person the legal representative at the Receita Federal?
4. Do you bill parts or repair together with calibration on the same service order?
5. Do you bill each service order on its own or several in one monthly invoice?
6. Is your server reachable from the internet, and may it call government hosts directly?
7. Would you pay about R$ 100 a month to a third party that holds your certificate, if the direct
   route did not cover your city?
8. Would you lend your certificate for tests in the government's test environment?

### For an accountant

1. Under which LC 116 subitem should calibration be invoiced in the lab's municipality: 17.09, 14.01
   or 14.02? Does the answer differ for repair, adjustment and on-site calibration? Is there a
   municipal complementary code?
2. Which NBS code applies (1.1404.42.00, 1.1404.43.00, 1.1404.49.00, 1.2001.82.00)?
3. Does the choice of subitem change the lab's Simples annex (Anexo III against the Fator R rule)?
4. When must a customer retain ISS from the lab, and at what rate for a Simples provider? Which
   federal retentions apply to calibration invoiced to companies and to public bodies?
5. What is the competence date of a calibration: execution, certificate issue or delivery?
6. From 1 January 2027, must a Simples lab fill the IBSCBS group on every note, or only if it opted
   for it in September 2026? Which `cClassTrib` and `cIndOp` apply?
7. How should parts on a repair order be invoiced, and does the lab need to issue NF-e?
8. Which cancellation window and conditions does the lab's municipality set?

### For the project (to establish in produção restrita)

1. The exact JSON contract of `POST /nfse` and of the events call, per version (`/SefinNacional`
   and `/v2`).
2. The accepted signature and digest algorithms.
3. Whether a rate limit exists.
4. The date v1.01 stops being accepted.

## Sources

All read on 2026-12-13. "Extracted locally" means I downloaded the public file and read its text.

**Law and official notices**

- [S1] Lei Complementar 214/2025, arts. 60 to 62. https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm
- [S17] Receita Federal, "Simples Nacional: NFS-e Nacional será obrigatória para ME e EPP a partir de 1º de novembro de 2026" (14/08/2026). https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/agosto/simples-nacional-nfs-e-nacional-sera-obrigatoria-para-me-e-epp-a-partir-de-1o-de-novembro-de-2026
- [S18] Portal NFS-e, "Diretrizes sobre a obrigatoriedade da emissão da NFS-e Nacional para optantes do Simples Nacional" (29/10/2026). https://www.gov.br/nfse/pt-br/noticias/nfs-e-informa-diretrizes-sobre-a-obrigatoriedade-da-emissao-da-nfs-e-nacional-para-optantes-do-simples-nacional
- [S19] Receita Federal, "Nota fiscal de serviço nacional ganha novo modelo em dezembro com regras da reforma tributária" (07/12/2026). https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/dezembro/nota-fiscal-de-servico-nacional-ganha-novo-modelo-em-dezembro-com-regras-da-reforma-tributaria
- [S20] Receita Federal, schedule of the Ato Conjunto RFB/CGIBS nº 4 of 30/07/2026 (31/07/2026). The act's own text was not opened. https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/julho/receita-federal-e-comite-gestor-do-ibs-publicam-o-cronograma-de-implementacao-dos-documentos-fiscais-eletronicos-da-reforma-tributaria-do-consumo
- [S21] Portal NFS-e, "Resolução CGSN nº 169 traz novos benefícios ao MEI" (29/07/2022, updated 16/06/2026). https://www.gov.br/nfse/pt-br/noticias/resolucao-cgsn-no-169-traz-novos-beneficios-ao-mei/
- [S22] Prefeitura de São Paulo, "Orientações sobre a emissão de NFS-e a partir de 1º de janeiro de 2026" (15/12/2025). https://prefeitura.sp.gov.br/web/fazenda/w/nfs-e_orientacoes
- [S23] Lei Complementar 116/2003, arts. 3, 6, 8, 8-A and list items 14.01, 14.02, 17.01, 17.09. https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm
- [S24] Lei Complementar 123/2006, art. 21 §4, read only through search-result summaries of consolidated copies (SEFAZ-MT) and the SEF-SC retention manual; not opened. https://app1.sefaz.mt.gov.br/Sistema/legislacao/LeisComplFederais.nsf/0/9cd00f8f8145dc050425724a006d0782 and https://www.sef.sc.gov.br/api-portal/Documento/ver/1792

**National system: technical documentation (gov.br/nfse)**

- [S2] "Documentação Atual (Produção)", updated 10/12/2026. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual
- [S3] "APIs - Produção Restrita e Produção", updated 08/12/2026. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/apis-prod-restrita-e-producao (the Swagger hosts it links returned 403 without a certificate)
- [S4] "Atualizações e Implantações", updated 08/12/2026. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/atualizacoes-e-implantacoes
- [S5] Manual dos Contribuintes, APIs do Emissor Público Nacional, v1.0 (17/03/2025), extracted locally. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/manual-contribuintes-emissor-publico-api-snnfse-v1.0-20250317.pdf
- [S6] Manual dos Contribuintes, APIs do ADN, v1.1 (03/11/2026), extracted locally. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/manual-contribuintes-api-adn-snnfse-v1-1-20261103.pdf
- [S7] Anexo I, leiaute e regras de negócio DPS/NFS-e v1.02 (10/12/2026), extracted locally: sheets RN_RECEP_DPS, LEIAUTE DPS_NFS-e 1.02, RN DPS_NFS-e 1.02, MUN.INCID_INFO.SERV_ISSQN. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo_i-sefin_adn-dps_nfse-snnfse-v1-02-20261210.xlsx
- [S8] Anexo II, eventos v1.02 (08/12/2026), extracted locally. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo-ii-sefin-adn-pedregevt-evt-snnfse-v1.02-20261208.xlsx
- [S9] Anexo B, lista de serviço nacional e NBS v1.01 (22/01/2026), extracted locally. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo-b-nbs2-lista-servico-nacional-snnfse-v1.01-20260122.xlsx
- [S10] Esquemas XSD v1.02 (08/12/2026), extracted locally. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/esquemas-xsd-v1.02-20261208.zip
- [S11] Nota Técnica SE/CGNFS-e nº 009 v1.02 (23/10/2026), extracted locally. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/nt-009-se-cgnfse-v1-02.pdf
- [S12] Nota Técnica SE/CGNFS-e nº 008 v1.03, DANFSe (02/12/2026), extracted locally. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/nt-008-se-cgnfse-danfse-v1-03.pdf
- [S13] "RTC" document index, updated 11/12/2026. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc
- [S14] Anexo VIII, correlação item de serviço, NBS, cClassTrib e cIndOp v1.02.00 (26/10/2026), extracted locally. https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/anexo_viii-tabela-correlacao-v01-02-00-20261026.xlsx
- [S15] "Perguntas Frequentes da NFS-e", version 1.5 of 23/11/2026, page text extracted locally; cited by question number. https://www.gov.br/nfse/pt-br/perguntas-frequentes
- [S16] "Monitoramento das Adesões à NFS-e" and its list `municipios-aderentes-20261124.xlsx`, extracted locally; the counts are my own computation over the file. https://www.gov.br/nfse/pt-br/municipios/monitoramento-adesoes

**Aggregators (vendors' own pages)**

- [S30] Focus NFe, prices. https://focusnfe.com.br/precos/
- [S31] Focus NFe, documentation: autenticação, ambiente, rate limit, "os três cenários de emissão", "processamento e ambientes", "como cadastrar uma empresa", webhooks, "emitir" (NFSe Nacional), "criar empresa". https://doc.focusnfe.com.br/
- [S32] Focus NFe, terms of use (updated 23/09/2025). https://focusnfe.com.br/termos-de-uso/
- [S33] NFE.io, NFS-e prices (page metadata April 2025). https://nfe.io/precos/
- [S34] NFE.io, NFS-e getting started. https://nfe.io/docs/documentacao/nota-fiscal-servico-eletronica/primeiros-passos/
- [S35] TecnoSpeed, PlugNotas landing page. https://pages.tecnospeed.com.br/api-emissao-de-notas-plugnotas
- [S36] Nota Gateway (former eNotas Gateway), home page and documentation index. https://notagateway.com.br/ and https://docs.notagateway.com.br/docs/sobre-a-api
- [S37] eNotas, prices page. https://enotas.com.br/precos/

**Secondary and third-party (lower weight)**

- [S38] Competitor comparisons of fiscal APIs, read as search-result summaries: https://fiscalapi.com.br/comparar/apis-emissao-nfse-nacional/ and https://www.notaas.com.br/blog/post/plugnotas-api-preco-tecnospeed-alternativa-comparativo-notaas-erp-software-house-2026/
- [S39] Guides on LC 116 subitems 14.01, 14.02 and 17.09, read as search-result summaries: https://buscadorncm.com.br/lc116/17-09 , https://buscadorncm.com.br/lc116/14-01 , https://beevix.com.br/lista-de-servicos/14/14-02
- [S40] Third-party descriptions of the Sefin Nacional API, read as search-result summaries: https://github.com/heviane/nfse-nacional-api , https://github.com/viniciusstosti/emissor-nfse-nacional , https://www.tax360.com.br/conteudo/nfse-manual-api-adn
- [S41] Open-source libraries for the national API, repository metadata from the public GitHub API (licence, creation date, stars) and README summaries: https://github.com/brasil-fiscal/nfse , https://github.com/chapzin/open-nfse , https://github.com/marciotisouza/nfse-nacional , https://github.com/strateo/nfse , https://github.com/arijs/nfse-nacional-php

**Not reachable or not readable on the access date**

- The official Swagger pages (`sefin.producaorestrita.nfse.gov.br`, `sefin.nfse.gov.br/v2`): 403 without a client certificate.
- `nuvemfiscal.com.br`: the domain did not resolve.
- `docs.plugnotas.com.br`: rendered client-side, no text returned.
- The gov.br Power BI panel of municipal adhesion: not opened; the downloadable list was used instead.
- [S42] Ato Conjunto RFB/CGIBS nº 7, de 11/11/2026 (amends nº 4): https://cgibs.gov.br/upload/arquivos/202611/13061456-ato-conjunto-7-rfb-cgibs-alteracao-ato-4.pdf
- [S43] Lei Complementar 214/2025, art. 348 (Planalto): https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm
- [S44] Anexo VI LeiautesRN_RTC_IBSCBS v1.04.02-NT009: https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/anexovi-leiautesrn_rtc_ibscbs-v1-04-02-nt009.xlsx
- [S45] Cronograma das releases da NT 009 (updated 09/12/2026): https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/atualizacoes-e-implantacoes/cronograma-das-releases-da-nota-tecnica-009
- [S46] Anexo VIII, correlation item × NBS × cAtvSN × cIndOp × cClassTrib v01.02.00 (26/10/2026): https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/anexo_viii-tabela-correlacao-v01-02-00-20261026.xlsx
