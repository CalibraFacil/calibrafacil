import type { MethodValidationRecordMessages } from "./types.js";

export const nl: MethodValidationRecordMessages = {
  title: "Validatieregistratie van de methode",
  laboratory: "Laboratorium",
  method: "Methode",
  version: "Versie",
  status: "Status",
  statuses: {
    DRAFT: "Concept",
    PENDING_APPROVAL: "Wacht op technische beoordeling",
    TECHNICAL_REVIEWED: "Technisch beoordeeld",
    PUBLISHED: "Gepubliceerd",
    ARCHIVED: "Gearchiveerd",
  },
  template: "Oorspronkelijke sjabloon",
  templateAwaits:
    "De sjabloon is een concept, geschreven en beoordeeld door AI-agents, zonder beoordeling door een metroloog; ze wacht op de validatie door het laboratorium zelf.",
  noTemplate: "Geen: door het laboratorium geschreven methode",
  accredited: "Binnen de geaccrediteerde scope",
  scopeStatement: {
    inside: (at, lines) =>
      `Ja, op ${at}: geldende scoperegels die deze methode dekken: ${lines}; de validatie van deze versie door het laboratorium is vastgelegd. Het is een verklaring op dat moment; elke kalibratie wordt bij uitgifte punt voor punt aan de scope getoetst.`,
    lab_not_accredited: (at) =>
      `Nee, op ${at}: het laboratorium had geen geldende accreditatie. Het is een verklaring op dat moment.`,
    not_validated: (at) =>
      `Nee, op ${at}: de validatie van deze versie door het laboratorium is niet vastgelegd. Het is een verklaring op dat moment.`,
    no_scope_line: (at) =>
      `Nee, op ${at}: geen geldende scoperegel dekt deze methode. Het is een verklaring op dat moment.`,
  },
  yes: "Ja",
  no: "Nee",
  basis: "Vastgelegd bewijs",
  bases: {
    publication: "Publicatie",
    technical_review: "Technische beoordeling",
  },
  identityTitle:
    "1. Identificatie van de software (ISO/IEC 17025 6.4.13 en 7.11.2)",
  applicationRelease: "Versie van de toepassing bij publicatie",
  notRecorded: "niet vastgelegd",
  engine: "Rekenkern (versie en contract)",
  moduleSha256: "SHA-256 van de rekenmodule",
  methodFingerprint: "Vingerafdruk van de methode",
  publicationFingerprint: "Vingerafdruk van de publicatie",
  verify:
    "Ter controle: bereken de SHA-256 van packages/math-engine/wasm/calibra_math_engine.wasm in de bovenstaande versie van de toepassing en vergelijk die met de afgedrukte waarde, die ook het validatiedossier van de rekenkern (validation/math-engine/v<versie>) vastlegt; de vingerafdruk van de methode is de SHA-256 van de genormaliseerde definitie die met deze versie is bewaard, en elke kalibratie ermee legt dezelfde vingerafdruk vast.",
  procedureTitle: "2. Gebruikte validatieprocedure (ISO/IEC 17025 7.2.2.4 a)",
  procedure: [
    "De rekenkern evalueerde elk voorbeeldscenario hieronder in exacte rekenkunde: de wet van voortplanting van onzekerheid van de GUM (JCGM 100), de effectieve vrijheidsgraden volgens Welch–Satterthwaite en de dekkingsfactor uit de t-verdeling van Student bij de opgegeven waarschijnlijkheid.",
    "Bij elk resultaat controleerde de rekenkern of de tweede-ordeterm van de GUM (JCGM 100, wijziging 1) significant is en of een rechthoekige, driehoekige of U-vormige bijdrage domineert; waar een van die diagnoses het eerste-orde-interval in twijfel trekt, vereist de goedkeuring een Monte-Carlovalidatie (JCGM 101, hoofdstuk 8) die het GUM-interval niet korter toont.",
    "De compiler controleerde de dimensies van elke formule en elk model, de rollen van de tabellen en kolommen en dat de methode een certificaat vult; de publicatie weigert wat faalt.",
    "De rekenkern heeft een eigen validatiedossier; deze registratie dekt wat het laboratorium ermee heeft geconfigureerd en vervangt niet de vergelijking met een referentieresultaat die het laboratorium in sectie 8 vastlegt.",
  ],
  measuresTitle: "3. Wat de methode meet (ISO/IEC 17025 7.2.2.4 b)",
  measurand: "Meetgrootheid",
  measurementFunction: "Meetfunctie",
  unit: "Eenheid",
  table: "Tabel",
  phase: "Fase",
  phases: { before: "vóór de justering", after: "na de justering" },
  coverage: "Dekking",
  coverageProbability: (probability) =>
    `dekkingswaarschijnlijkheid ${probability}`,
  coverageFactor: (factor, probability) =>
    `vaste dekkingsfactor k = ${factor}, opgegeven voor de waarschijnlijkheid ${probability}`,
  degreesOfFreedomRule: {
    truncated: "k genomen bij de afgekapte effectieve vrijheidsgraden",
    fractional: "k genomen bij de effectieve vrijheidsgraden met de breuk",
    none: "regel van de vrijheidsgraden niet opgegeven",
  },
  dominantContribution: {
    distribution_factor:
      "dominante niet-normale bijdrage: factor van de dominante verdeling met de overige bijdragen",
    student_t: "dominante niet-normale bijdrage: factor van de t-verdeling",
    none: "behandeling van een dominante bijdrage niet opgegeven",
  },
  dominantTaken: (quantity, distribution, k) =>
    `Dominante bijdrage: ${quantity} (${distribution}); k = ${k}, uit haar verdeling met de overige bijdragen.`,
  enlargedQuantities: (quantities) =>
    `Bijdragen vergroot met hun eigen t-factor: ${quantities}.`,
  noCoverage: "niet opgegeven",
  quantities: "Ingangsgrootheden",
  symbol: "Symbool",
  quantity: "Grootheid",
  source: "Herkomst",
  sources: {
    column: (table, column) => `kolom ${column} van tabel ${table}`,
    input: (key) => `veld ${key}`,
    formula: (key) => `formule ${key}`,
    constant: (value) => `constante ${value}`,
    observations: "herhaalde waarnemingen",
  },
  evaluation: "Bepaling",
  evaluations: {
    standard: "Standaardonzekerheid",
    typeA: "Type A",
    normal: "Normaal (U en k)",
    rectangular: "Rechthoekig",
    triangular: "Driehoekig",
    uShaped: "U-vormig",
    custom: "Opgegeven deler",
    typeAStated: "Type A, uit de spreiding van één aflezing",
    typeAPooled: "Type A, gepoolde herhaalbaarheid",
    trapezoidal: "Trapeziumvormig",
    curvilinearTrapezoid: "Kromlijnig trapezium (onnauwkeurige grenzen)",
    influences: "Eerder resultaat, via zijn invloeden",
    measurementModel: "Resultaat van een eerder model",
  },
  parameters: {
    standardUncertainty: "u",
    expandedUncertainty: "U",
    coverageFactor: "k",
    halfWidth: "halve breedte",
    lower: "ondergrens",
    upper: "bovengrens",
    divisor: "deler",
    observations: "waarnemingen",
    variance: "variantie",
    standardDeviation: "s",
    averagedReadings: "gemiddelde aflezingen",
    beta: "β",
    limitHalfWidth: "onzekerheid van elke grens",
  },
  degreesOfFreedom: "Vrijheidsgraden",
  formulasTitle: "Formules van het rekenblad",
  key: "Sleutel",
  expression: "Uitdrukking",
  decisionRuleTitle: "Beslisregel (ISO/IEC 17025 7.8.6)",
  noDecisionRule:
    "De methode geeft geen beslisregel en geen tolerantiegrenzen op.",
  decisionRules: {
    simple_acceptance: "Eenvoudige aanvaarding",
    guarded_acceptance: "Aanvaarding met schutband",
    guarded_rejection: "Afwijzing met schutband",
    non_binary: "Niet-binaire verklaring",
  },
  specification: "Specificatie",
  guardBand: (multiplier) => `schutband w = ${multiplier} · U`,
  conformanceOnCertificate:
    "het certificaat vermeldt de conformiteitswaarschijnlijkheid van elk punt",
  scenariosTitle:
    "4. Geëvalueerde scenario’s, resultaten en budgetten (ISO/IEC 17025 7.2.2.4 c en d)",
  digitsNote:
    "De getallen zijn die van de rekenkern, met zes significante cijfers; het bewaarde bewijs houdt alle cijfers.",
  inputs: "Invoer van het scenario",
  name: "Naam",
  value: "Waarde",
  point: (row) => `punt ${row}`,
  result: "Resultaat",
  combinedUncertainty: "u_c",
  effectiveDegreesOfFreedom: "ν_eff",
  coverageFactorTaken: "k (vrijheidsgraden waarbij het is genomen)",
  expandedUncertainty: "U",
  budget: "Onzekerheidsbudget",
  estimate: "Schatting",
  standardUncertainty: "u(xᵢ)",
  sensitivity: "cᵢ",
  share: "Aandeel in u_c²",
  diagnostics: "Diagnoses",
  noDiagnostics: "Geen diagnose.",
  diagnosticActions: {
    monte_carlo:
      "trekt het eerste-orde-interval in twijfel: gevalideerd met Monte Carlo (sectie 5)",
    shown_at_review:
      "getoond bij de technische beoordeling; het product vraagt geen andere actie",
  },
  diagnosticNames: {
    DIAG_ZERO_COMBINED_UNCERTAINTY: "Gecombineerde onzekerheid nul",
    DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE:
      "Effectieve vrijheidsgraden onder één",
    DIAG_EXPLICIT_SENSITIVITY:
      "Een opgegeven gevoeligheidscoëfficiënt heeft de berekende vervangen",
    DIAG_NON_SMOOTH_MODEL:
      "Het model gebruikt een functie zonder afgeleide; de grootheden erin nemen hun opgegeven gevoeligheid",
    DIAG_COVARIANCE_TERMS_INCLUDED:
      "Opgegeven correlaties of covarianties zijn in de gecombineerde onzekerheid meegenomen",
    DIAG_DEGREES_OF_FREEDOM_CORRELATED:
      "Bij gecorreleerde grootheden zijn de effectieve vrijheidsgraden die van de veralgemening voor gecorreleerde ingangsgrootheden",
    DIAG_COVERAGE_FACTOR_FIXED:
      "De dekkingsfactor is die welke het model vastlegt",
    DIAG_TYPE_A_ESTIMATE_GIVEN:
      "Een grootheid van type A heeft een eigen schatting, niet het gemiddelde van haar aflezingen",
    DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION: "Dominante niet-normale bijdrage",
    DIAG_SECOND_ORDER_SIGNIFICANT: "Significante tweede-ordeterm",
    DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE:
      "Het model is binnen één standaardonzekerheid van een schatting niet meer gedefinieerd",
    DIAG_SECOND_ORDER_CORRELATED_INPUTS:
      "Bij opgegeven correlaties nam de tweede-ordebeoordeling de verbonden grootheden als gezamenlijk normaal verdeeld",
    DIAG_SECOND_ORDER_KURTOSIS_ASSUMED:
      "De tweede-ordebeoordeling nam voor sommige ingangsgrootheden de normale kurtosis aan",
    DIAG_SECOND_ORDER_UNAVAILABLE:
      "De tweede-ordebeoordeling kon niet worden gemaakt",
    DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT:
      "Sommige grootheden zijn buiten de tweede-ordebeoordeling gelaten",
    DIAG_SECOND_ORDER_VARIANCE_NEGATIVE: "Negatieve tweede-ordevariantie",
    DIAG_SECOND_ORDER_RATIO_UNDEFINED:
      "Bij een gecombineerde onzekerheid nul bestaat de tweede-ordeverhouding niet",
    DIAG_MONTE_CARLO_NOT_VALIDATED:
      "De Monte Carlo-simulatie heeft het interval niet gevalideerd",
    DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE:
      "De Monte Carlo-simulatie kon de validatie niet beslissen",
    DIAG_MONTE_CARLO_NOT_STABILIZED:
      "De adaptieve Monte Carlo-simulatie is niet gestabiliseerd",
    DIAG_MONTE_CARLO_MOMENTS_UNDEFINED:
      "Sommige momenten van de Monte Carlo-uitgang bestaan niet (een ingangsgrootheid met weinig vrijheidsgraden)",
    DIAG_MONTE_CARLO_UNDEFINED_DRAWS:
      "Het model was in sommige Monte Carlo-trekkingen niet gedefinieerd",
    DIAG_MONTE_CARLO_NORMAL_MARGINALS:
      "De Monte-Carlosimulatie trok de gecorreleerde grootheden uit een normale verdeling, niet uit de opgegeven verdeling",
    DIAG_FIT_SHARED_DEGREES_OF_FREEDOM:
      "De onzekerheden van de waarnemingen van de aanpassing komen uit één residuele standaardafwijking",
    DIAG_FIT_QUANTITIES_OMITTED:
      "De aanpassing heeft te veel punten om haar waarnemingen en parameters als grootheden te geven",
    DIAG_MONTE_CARLO_UNAVAILABLE:
      "Er kon geen Monte Carlo-simulatie worden gerapporteerd",
  },
  formulaResults: "Resultaten van de formules",
  monteCarloTitle: "5. Monte-Carlovalidatie (JCGM 101, hoofdstuk 8)",
  noMonteCarlo:
    "Er was geen Monte-Carlovalidatie: geen diagnose trok het eerste-orde-interval in twijfel, of ze werd niet uitgevoerd.",
  linkedMonteCarlo: (models) =>
    `${models} lezen het resultaat van andere modellen van de methode en worden samen met die modellen in één gezamenlijk verzoek geëvalueerd, dat ook de covariantie van de resultaten geeft (bij elke uitvoering vastgelegd). De Monte Carlo-simulatie van zo'n model trekt alleen het samengestelde model, de formule met de gelezen modellen uitgeschreven: een model met één uitgangsgrootheid, zoals JCGM 101 het behandelt. Een gezamenlijke simulatie van meerdere meetgrootheden (JCGM 102, hoofdstuk 7) wordt niet uitgevoerd: elke grootheid trekt dezelfde getallen in elk model dat haar bevat, zodat ze elk resultaat dezelfde simulatie zou geven en alleen hun steekproefcovariantie zou toevoegen.`,
  monteCarloRanBy: (verdict, by, at) =>
    `Uitkomst: ${verdict}. Uitgevoerd door ${by} op ${at}.`,
  verdicts: {
    validated: "gevalideerd",
    conservative: "conservatief (het GUM-interval is het bredere)",
    optimistic: "optimistisch (het GUM-interval is korter)",
    optimisticTypeA:
      "optimistisch alleen door de t-verdeling van een type A-evaluatie",
    inconclusive: "niet doorslaggevend",
    notComparable: "geen vergelijking mogelijk",
    incomplete: "onvolledig",
    unavailable: "niet beschikbaar",
    refused: "geweigerd door de rekenkern",
  },
  scenario: "Scenario",
  model: "Model",
  outcome: "Uitkomst",
  gumInterval: "Interval y ± U",
  monteCarloInterval: "Monte-Carlo-interval",
  trials: "Trekkingen",
  trialCap: (cap) => `ten hoogste ${cap}`,
  fitsHeading: "Aangepaste curven",
  fitParameter: "Parameter",
  fitStandardUncertainty: "Standaardonzekerheid",
  fitPoints: (count, low, high) => `${count} punten, x van ${low} tot ${high}.`,
  fitStatedTest: (chi, nu) =>
    `De punten wegen naar de u_c van hun modellen. Chikwadraattoets van de opgegeven onzekerheden (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${chi} tegen ν = ${nu}, geslaagd.`,
  fitRefitted: (firstChi, nu, s, chi) =>
    `De punten wegen naar de u_c van hun modellen. Chikwadraattoets van de opgegeven onzekerheden (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${firstChi} tegen ν = ${nu}, niet voldaan: de punten spreiden meer rond de curve dan hun onzekerheden verklaren. De standaardafwijking van de aanpassing uit de residuen, s = ${s}, is kwadratisch gecombineerd met de u_c van elk punt en de curve is met die gewichten opnieuw aangepast (C2.2-18b, C2.2-18c): χ²obs = ${chi}, waarmee aan de toets is voldaan. In de uitgebreide onzekerheid van de curve telt het deel dat van s komt met de t-factor voor ${nu} vrijheidsgraden.`,
  fitResiduals: (s, nu) =>
    `Gelijke gewichten; de onzekerheid wordt geschat uit de residuen: s = ${s}, met ${nu} vrijheidsgraden (GUM H.3).`,
  fitShared: (share) =>
    `Tot ${share} % van de variantie van een punt komt van invloeden die de punten delen; de aanpassing met de gegeneraliseerde kleinste-kwadratenmethode neemt ze als volledig gecorreleerd tussen de punten (EURAMET cg-18 v4.0 C2.2-3b), en elk punt weegt naar het deel dat alleen van dat punt is.`,
  toleranceHeading: "Tolerantie δ",
  endpointsHeading: "Grenzen van y ± U",
  deltaBasis: {
    gum: "uit u_c van het GUM-resultaat",
    secondOrder: "uit u van de tweede-ordebeoordeling",
    monteCarlo: "uit u(y) van de simulatie (u_c is nul)",
  },
  endpointText: (end, direction, difference, state) =>
    `${end === "low" ? "Onder" : "Boven"}: ${
      direction === "equal"
        ? "gelijk"
        : `${direction === "wider" ? "ruimer" : "krapper"} met ${difference}`
    }, ${
      state === "within"
        ? "binnen δ"
        : state === "beyond"
          ? "voorbij δ"
          : "niet beslist door de trekkingen"
    }`,
  typeAQuantity: (symbol, readings, degreesOfFreedom, series) =>
    series === "observations"
      ? `${symbol} (${readings} aflezingen, ${degreesOfFreedom} vrijheidsgraden)`
      : readings === "1"
        ? `${symbol} (de standaardafwijking van één aflezing, met ${degreesOfFreedom} vrijheidsgraden)`
        : `${symbol} (een standaardafwijking met ${degreesOfFreedom} vrijheidsgraden, gemiddeld over ${readings} aflezingen)`,
  typeAExplained: (point, quantities, asNormal) =>
    `${point}: y ± U blijft alleen door de type A-evaluatie van ${quantities} achter bij het Monte-Carlo-interval. Met dezelfde standaardonzekerheid als normaal verdeelde invoer geeft de simulatie: ${asNormal}.`,
  typeAReading:
    "Voor een type A-evaluatie uit weinig aflezingen kent JCGM 101:2008 (6.4.9) een geschaalde en verschoven t-verdeling met n − 1 vrijheidsgraden toe: haar 95 %-interval is veel ruimer dan dat van een normale verdeling met standaardafwijking s/√n, en haar variantie, (n − 1)/(n − 3)·s²/n, bestaat niet bij drie aflezingen of minder. De GUM (4.2.3, G.4), EA-4/02 M:2022 en NIT-DICLA-021, de regels waartegen de accreditatie beoordeelt, nemen u = s/√n en dragen de weinige aflezingen via de effectieve vrijheidsgraden en de dekkingsfactor. De twee documenten verschillen hier bewust, en het certificaat volgt de GUM. Meer aflezingen, of een samengevoegde herhaalbaarheid uit de eigen geschiedenis van het laboratorium met meer vrijheidsgraden (GUM 4.2.4; EA-4/02 M:2022 3.2.2 b), verkleinen het verschil.",
  typeAConfirmed: (by, at) =>
    `${by} heeft dit verschil bij de goedkeuring bevestigd, op ${at}.`,
  typeAUnconfirmed:
    "Nog niemand heeft dit verschil bij de goedkeuring bevestigd; de goedkeuring vraagt erom.",
  optimisticConfirmed: (by, at) =>
    `${by} heeft bij de goedkeuring op ${at} bevestigd dit optimistische resultaat gelezen te hebben, dat de diagnoses van de methode niet vereisten.`,
  optimisticUnconfirmed:
    "Nog niemand heeft dit optimistische resultaat bij de goedkeuring bevestigd; de goedkeuring vraagt erom, hoewel de diagnoses van de methode de validatie niet vereisten.",
  changesTitle:
    "6. Wat er sinds de vorige versie veranderde (ISO/IEC 17025 7.2.2.2 en 7.11.2)",
  firstVersion: "Dit is de eerste versie van de methode.",
  parentUnavailable: (version) =>
    `De vorige versie (${version}) heeft geen evalueerbare definitie.`,
  comparedWith: (version) =>
    `De scenario’s van deze versie zijn ook op versie ${version} geëvalueerd, met dezelfde rekenkern; alleen de gewijzigde getallen staan erbij.`,
  sameDefinition: "De genormaliseerde definitie is niet veranderd.",
  noChange: "Geen enkel resultaat is veranderd.",
  before: "Vorige versie",
  after: "Deze versie",
  changedQuantities: {
    value: "waarde",
    u_c: "u_c",
    nu_eff: "ν_eff",
    k: "k",
    U: "U",
  },
  unevaluated: (scenario, reason) =>
    `Scenario ${scenario} kon niet op de vorige versie worden geëvalueerd: ${reason}`,
  transitionsTitle: "7. Personen en data",
  action: "Actie",
  person: "Persoon",
  date: "Datum",
  actions: {
    create: "Aanmaak",
    new_version: "Nieuwe versie",
    update: "Wijziging",
    request_approval: "Goedkeuring aangevraagd",
    technical_review: "Technische beoordeling",
    quality_approve: "Goedkeuring door kwaliteit",
    publish: "Publicatie",
    return_to_draft: "Terug naar concept",
    archive: "Archivering",
    monte_carlo_validation: "Monte-Carlovalidatie",
    laboratory_validation: "Validatie door het laboratorium",
  },
  laboratoryTitle:
    "8. Validatie door het laboratorium en geschiktheidsverklaring (ISO/IEC 17025 7.2.2.4 b, d en e)",
  laboratoryMissing:
    "Het laboratorium heeft zijn validatie van deze versie niet vastgelegd: het beoogde gebruik, de eisen, de vergelijking met een gekozen referentieresultaat en de geschiktheidsverklaring. Zolang het dat niet doet, verklaart deze registratie de methode niet geschikt voor gebruik.",
  intendedUse: "Beoogd gebruik",
  requirements: "Eisen",
  reference: "Referentieresultaat en herkomst",
  comparisons: "Vergelijking met de referentie",
  referenceValue: "Referentie",
  difference: "Verschil",
  normalizedError: "Eₙ",
  agrees: "|Eₙ| ≤ 1",
  statement: "Geschiktheidsverklaring",
  recordedBy: (by, at) => `Vastgelegd door ${by} op ${at}.`,
  footer: (version) =>
    `Gemaakt uit het bewaarde bewijs van versie ${version}; opnieuw gemaakt geeft het hetzelfde document.`,
};
