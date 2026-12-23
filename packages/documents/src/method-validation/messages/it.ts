import type { MethodValidationRecordMessages } from "./types.js";

export const it: MethodValidationRecordMessages = {
  title: "Registro di validazione del metodo",
  laboratory: "Laboratorio",
  method: "Metodo",
  version: "Versione",
  status: "Stato",
  statuses: {
    DRAFT: "Bozza",
    PENDING_APPROVAL: "In attesa di revisione tecnica",
    TECHNICAL_REVIEWED: "Revisionato tecnicamente",
    PUBLISHED: "Pubblicato",
    ARCHIVED: "Archiviato",
  },
  template: "Modello di origine",
  templateAwaits:
    "Il modello è una bozza scritta e revisionata da agenti di IA, senza revisione di un metrologo; attende la validazione del laboratorio stesso.",
  noTemplate: "Nessuno: metodo scritto dal laboratorio",
  accredited: "Nel campo di accreditamento",
  scopeStatement: {
    inside: (at, lines) =>
      `Sì, il ${at}: righe del campo vigente che coprono questo metodo: ${lines}; la validazione di questa versione da parte del laboratorio è registrata. È una dichiarazione in quel momento; ogni taratura è verificata punto per punto rispetto al campo all’emissione.`,
    lab_not_accredited: (at) =>
      `No, il ${at}: il laboratorio non aveva un accreditamento vigente. È una dichiarazione in quel momento.`,
    not_validated: (at) =>
      `No, il ${at}: la validazione di questa versione da parte del laboratorio non è registrata. È una dichiarazione in quel momento.`,
    no_scope_line: (at) =>
      `No, il ${at}: nessuna riga del campo vigente copre questo metodo. È una dichiarazione in quel momento.`,
  },
  yes: "Sì",
  no: "No",
  basis: "Evidenza registrata",
  bases: {
    publication: "Pubblicazione",
    technical_review: "Revisione tecnica",
  },
  identityTitle:
    "1. Identificazione del software (ISO/IEC 17025 6.4.13 e 7.11.2)",
  applicationRelease: "Versione dell’applicazione alla pubblicazione",
  notRecorded: "non registrata",
  engine: "Motore di calcolo (versione e contratto)",
  moduleSha256: "SHA-256 del modulo del motore",
  methodFingerprint: "Impronta del metodo",
  publicationFingerprint: "Impronta della pubblicazione",
  verify:
    "Per verificare: calcola lo SHA-256 di packages/math-engine/wasm/calibra_math_engine.wasm nella versione dell’applicazione indicata e confrontalo con il valore stampato, che anche il dossier di validazione del motore (validation/math-engine/v<versione>) registra; l’impronta del metodo è lo SHA-256 della definizione normalizzata conservata con questa versione, e ogni taratura fatta con essa registra la stessa impronta.",
  procedureTitle: "2. Procedura di validazione usata (ISO/IEC 17025 7.2.2.4 a)",
  procedure: [
    "Il motore ha valutato ogni scenario di anteprima seguente in aritmetica esatta: la legge di propagazione dell’incertezza della GUM (JCGM 100), i gradi di libertà effettivi con Welch–Satterthwaite e il fattore di copertura dalla distribuzione t di Student alla probabilità dichiarata.",
    "Per ogni risultato il motore ha verificato se il termine del secondo ordine della GUM (JCGM 100, emendamento 1) è significativo e se domina un contributo rettangolare, triangolare o a U; dove una di queste diagnosi mette in dubbio l’intervallo del primo ordine, l’approvazione richiede una validazione Monte Carlo (JCGM 101, clausola 8) che non mostri più corto l’intervallo della GUM.",
    "Il compilatore ha controllato le dimensioni di ogni formula e modello, i ruoli delle tabelle e delle colonne e che il metodo compili un certificato; la pubblicazione rifiuta ciò che fallisce.",
    "Il motore ha il proprio dossier di validazione; questo registro copre ciò che il laboratorio ha configurato con esso e non sostituisce il confronto con un risultato di riferimento che il laboratorio registra nella sezione 8.",
  ],
  measuresTitle: "3. Che cosa misura il metodo (ISO/IEC 17025 7.2.2.4 b)",
  measurand: "Misurando",
  measurementFunction: "Funzione di misura",
  unit: "Unità",
  table: "Tabella",
  phase: "Fase",
  phases: { before: "prima della regolazione", after: "dopo la regolazione" },
  coverage: "Copertura",
  coverageProbability: (probability) =>
    `probabilità di copertura ${probability}`,
  coverageFactor: (factor, probability) =>
    `fattore di copertura fisso k = ${factor}, dichiarato per la probabilità ${probability}`,
  degreesOfFreedomRule: {
    truncated: "k preso ai gradi di libertà effettivi troncati",
    fractional: "k preso ai gradi di libertà effettivi con la frazione",
    none: "regola dei gradi di libertà non dichiarata",
  },
  dominantContribution: {
    distribution_factor:
      "contributo non normale dominante: fattore della distribuzione dominante con gli altri contributi",
    student_t:
      "contributo non normale dominante: fattore della distribuzione t",
    none: "trattamento del contributo dominante non dichiarato",
  },
  dominantTaken: (quantity, distribution, k) =>
    `Contributo dominante: ${quantity} (${distribution}); k = ${k}, dalla sua distribuzione con gli altri contributi.`,
  enlargedQuantities: (quantities) =>
    `Contributi ampliati con il proprio fattore t: ${quantities}.`,
  noCoverage: "non dichiarata",
  quantities: "Grandezze d’ingresso",
  symbol: "Simbolo",
  quantity: "Grandezza",
  source: "Origine",
  sources: {
    column: (table, column) => `colonna ${column} della tabella ${table}`,
    input: (key) => `campo ${key}`,
    formula: (key) => `formula ${key}`,
    constant: (value) => `costante ${value}`,
    observations: "osservazioni ripetute",
  },
  evaluation: "Valutazione",
  evaluations: {
    standard: "Incertezza tipo",
    typeA: "Categoria A",
    normal: "Normale (U e k)",
    rectangular: "Rettangolare",
    triangular: "Triangolare",
    uShaped: "A U",
    custom: "Divisore dichiarato",
    typeAStated: "Categoria A, dalla dispersione di una lettura",
    typeAPooled: "Categoria A, ripetibilità combinata",
    trapezoidal: "Trapezoidale",
    curvilinearTrapezoid: "Trapezoidale curvilinea (limiti inesatti)",
    influences: "Risultato precedente, tramite le sue influenze",
    measurementModel: "Risultato di un modello precedente",
  },
  parameters: {
    standardUncertainty: "u",
    expandedUncertainty: "U",
    coverageFactor: "k",
    halfWidth: "semiampiezza",
    lower: "limite inferiore",
    upper: "limite superiore",
    divisor: "divisore",
    observations: "osservazioni",
    variance: "varianza",
    standardDeviation: "s",
    averagedReadings: "letture mediate",
    beta: "β",
    limitHalfWidth: "incertezza di ciascun limite",
  },
  degreesOfFreedom: "Gradi di libertà",
  formulasTitle: "Formule del foglio di calcolo",
  key: "Chiave",
  expression: "Espressione",
  decisionRuleTitle: "Regola decisionale (ISO/IEC 17025 7.8.6)",
  noDecisionRule:
    "Il metodo non dichiara una regola decisionale né limiti di tolleranza.",
  decisionRules: {
    simple_acceptance: "Accettazione semplice",
    guarded_acceptance: "Accettazione con banda di guardia",
    guarded_rejection: "Rifiuto con banda di guardia",
    non_binary: "Dichiarazione non binaria",
  },
  specification: "Specifica",
  guardBand: (multiplier) => `banda di guardia w = ${multiplier} · U`,
  conformanceOnCertificate:
    "il certificato dichiara la probabilità di conformità di ogni punto",
  scenariosTitle:
    "4. Scenari valutati, risultati e budget (ISO/IEC 17025 7.2.2.4 c e d)",
  digitsNote:
    "I numeri sono quelli del motore, con sei cifre significative; l’evidenza conservata mantiene tutte le cifre.",
  inputs: "Ingressi dello scenario",
  name: "Nome",
  value: "Valore",
  point: (row) => `punto ${row}`,
  result: "Risultato",
  combinedUncertainty: "u_c",
  effectiveDegreesOfFreedom: "ν_eff",
  coverageFactorTaken: "k (gradi di libertà a cui è preso)",
  expandedUncertainty: "U",
  budget: "Budget di incertezza",
  estimate: "Stima",
  standardUncertainty: "u(xᵢ)",
  sensitivity: "cᵢ",
  share: "Quota di u_c²",
  diagnostics: "Diagnosi",
  noDiagnostics: "Nessuna diagnosi.",
  diagnosticActions: {
    monte_carlo:
      "mette in dubbio l’intervallo del primo ordine: validato con Monte Carlo (sezione 5)",
    shown_at_review:
      "mostrata nella revisione tecnica; il prodotto non richiede altre azioni",
  },
  diagnosticNames: {
    DIAG_ZERO_COMBINED_UNCERTAINTY: "Incertezza composta nulla",
    DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE:
      "Gradi di libertà effettivi inferiori a uno",
    DIAG_EXPLICIT_SENSITIVITY:
      "Un coefficiente di sensibilità indicato ha sostituito quello calcolato",
    DIAG_NON_SMOOTH_MODEL:
      "Il modello usa una funzione senza derivata; le grandezze in essa prendono la sensibilità indicata",
    DIAG_COVARIANCE_TERMS_INCLUDED:
      "Correlazioni o covarianze dichiarate sono entrate nell’incertezza composta",
    DIAG_DEGREES_OF_FREEDOM_CORRELATED:
      "Con grandezze correlate, i gradi di libertà effettivi sono quelli della generalizzazione per ingressi correlati",
    DIAG_COVERAGE_FACTOR_FIXED:
      "Il fattore di copertura è quello fissato dal modello",
    DIAG_TYPE_A_ESTIMATE_GIVEN:
      "Una grandezza di categoria A ha una stima propria, non la media delle sue letture",
    DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION: "Contributo non normale dominante",
    DIAG_SECOND_ORDER_SIGNIFICANT: "Termine del secondo ordine significativo",
    DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE:
      "Il modello cessa di essere definito entro un’incertezza tipo da una stima",
    DIAG_SECOND_ORDER_CORRELATED_INPUTS:
      "Con correlazioni dichiarate, la valutazione del secondo ordine ha preso le grandezze correlate come congiuntamente normali",
    DIAG_SECOND_ORDER_KURTOSIS_ASSUMED:
      "La valutazione del secondo ordine ha preso la curtosi normale per alcuni ingressi",
    DIAG_SECOND_ORDER_UNAVAILABLE:
      "La valutazione del secondo ordine non è stata possibile",
    DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT:
      "Alcune grandezze sono rimaste fuori dalla valutazione del secondo ordine",
    DIAG_SECOND_ORDER_VARIANCE_NEGATIVE: "Varianza del secondo ordine negativa",
    DIAG_SECOND_ORDER_RATIO_UNDEFINED:
      "Con incertezza composta nulla, il rapporto del secondo ordine non esiste",
    DIAG_MONTE_CARLO_NOT_VALIDATED:
      "La simulazione Monte Carlo non ha validato l’intervallo",
    DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE:
      "La simulazione Monte Carlo non ha potuto decidere la validazione",
    DIAG_MONTE_CARLO_NOT_STABILIZED:
      "La simulazione Monte Carlo adattiva non si è stabilizzata",
    DIAG_MONTE_CARLO_MOMENTS_UNDEFINED:
      "Alcuni momenti dell’uscita Monte Carlo non esistono (un ingresso con pochi gradi di libertà)",
    DIAG_MONTE_CARLO_UNDEFINED_DRAWS:
      "Il modello è risultato indefinito in alcune prove Monte Carlo",
    DIAG_MONTE_CARLO_NORMAL_MARGINALS:
      "Il Monte Carlo ha estratto le grandezze correlate da una distribuzione normale, non da quella dichiarata",
    DIAG_FIT_SHARED_DEGREES_OF_FREEDOM:
      "Le incertezze delle osservazioni dell’adattamento provengono da un’unica deviazione standard residua",
    DIAG_FIT_QUANTITIES_OMITTED:
      "L’adattamento ha troppi punti per dare le sue osservazioni e i suoi parametri come grandezze",
    DIAG_MONTE_CARLO_UNAVAILABLE:
      "Non è stato possibile riportare alcuna simulazione Monte Carlo",
  },
  formulaResults: "Risultati delle formule",
  monteCarloTitle: "5. Validazione Monte Carlo (JCGM 101, clausola 8)",
  noMonteCarlo:
    "Non c’è stata validazione Monte Carlo: nessuna diagnosi ha messo in dubbio l’intervallo del primo ordine, oppure non è stata eseguita.",
  linkedMonteCarlo: (models) =>
    `${models} leggono il risultato di altri modelli del metodo e sono valutati con essi in un’unica richiesta congiunta, che dà anche la covarianza dei risultati (registrata con ogni esecuzione). La simulazione Monte Carlo di un tale modello campiona solo il suo modello composto, la formula con i modelli che legge scritti per esteso: un modello a una uscita, come lo tratta la JCGM 101. Una simulazione congiunta di più misurandi (JCGM 102, sezione 7) non è eseguita: ogni grandezza estrae gli stessi numeri in ogni modello che la contiene, e la simulazione congiunta darebbe a ciascun risultato la stessa simulazione e aggiungerebbe solo la loro covarianza campionaria.`,
  monteCarloRanBy: (verdict, by, at) =>
    `Esito: ${verdict}. Eseguita da ${by} il ${at}.`,
  verdicts: {
    validated: "validato",
    conservative: "conservativo (l’intervallo della GUM è il più ampio)",
    optimistic: "ottimistico (l’intervallo della GUM è più corto)",
    optimisticTypeA:
      "ottimistico solo per la distribuzione t di una valutazione di tipo A",
    inconclusive: "non conclusivo",
    notComparable: "nessun confronto possibile",
    incomplete: "incompleto",
    unavailable: "non disponibile",
    refused: "rifiutato dal motore",
  },
  scenario: "Scenario",
  model: "Modello",
  outcome: "Esito",
  gumInterval: "Intervallo y ± U",
  monteCarloInterval: "Intervallo Monte Carlo",
  trials: "Prove",
  trialCap: (cap) => `al massimo ${cap}`,
  fitsHeading: "Curve adattate",
  fitParameter: "Parametro",
  fitStandardUncertainty: "Incertezza tipo",
  fitPoints: (count, low, high) => `${count} punti, x da ${low} a ${high}.`,
  fitStatedTest: (chi, nu) =>
    `I punti pesano secondo la u_c dei loro modelli. Test del chi quadrato delle incertezze dichiarate (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${chi} contro ν = ${nu}, superato.`,
  fitRefitted: (firstChi, nu, s, chi) =>
    `I punti pesano secondo la u_c dei loro modelli. Test del chi quadrato delle incertezze dichiarate (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${firstChi} contro ν = ${nu}, non soddisfatto: i punti si disperdono attorno alla curva più di quanto spieghino le loro incertezze. Lo scarto tipo dell’adattamento dai residui, s = ${s}, è stato combinato in quadratura con la u_c di ciascun punto e la curva è stata adattata di nuovo con questi pesi (C2.2-18b, C2.2-18c): χ²obs = ${chi}, che soddisfa il test. Nell’incertezza estesa della curva la parte che viene da s conta con il fattore t di ${nu} gradi di libertà.`,
  fitResiduals: (s, nu) =>
    `Pesi uguali; l’incertezza è stimata dai residui: s = ${s}, con ${nu} gradi di libertà (GUM H.3).`,
  fitShared: (share) =>
    `Fino al ${share} % della varianza di un punto viene da influenze che i punti condividono; l’adattamento con i minimi quadrati generalizzati le prende come completamente correlate tra i punti (EURAMET cg-18 v4.0 C2.2-3b), e ogni punto pesa per la parte che è solo sua.`,
  toleranceHeading: "Tolleranza δ",
  endpointsHeading: "Estremi di y ± U",
  deltaBasis: {
    gum: "dalla u_c del risultato GUM",
    secondOrder: "dalla u della valutazione del secondo ordine",
    monteCarlo: "dalla u(y) della simulazione (u_c è nulla)",
  },
  endpointText: (end, direction, difference, state) =>
    `${end === "low" ? "Inferiore" : "Superiore"}: ${
      direction === "equal"
        ? "uguale"
        : `${direction === "wider" ? "più largo" : "più corto"} di ${difference}`
    }, ${
      state === "within"
        ? "entro δ"
        : state === "beyond"
          ? "oltre δ"
          : "non deciso dalle estrazioni"
    }`,
  typeAQuantity: (symbol, readings, degreesOfFreedom, series) =>
    series === "observations"
      ? `${symbol} (${readings} letture, ${degreesOfFreedom} gradi di libertà)`
      : readings === "1"
        ? `${symbol} (la deviazione standard di una lettura, con ${degreesOfFreedom} gradi di libertà)`
        : `${symbol} (una deviazione standard con ${degreesOfFreedom} gradi di libertà, mediata su ${readings} letture)`,
  typeAExplained: (point, quantities, asNormal) =>
    `${point}: y ± U resta al di sotto dell’intervallo Monte Carlo solo per la valutazione di tipo A di ${quantities}. Con la stessa incertezza tipo data come ingresso normale, la simulazione dà: ${asNormal}.`,
  typeAReading:
    "Per una valutazione di tipo A da poche letture, la JCGM 101:2008 (6.4.9) assegna una distribuzione t scalata e traslata con n − 1 gradi di libertà: il suo intervallo al 95 % è molto più largo di quello di una distribuzione normale di deviazione standard s/√n, e la sua varianza, (n − 1)/(n − 3)·s²/n, non esiste con tre letture o meno. La GUM (4.2.3, G.4), l’EA-4/02 M:2022 e la NIT-DICLA-021, le regole con cui valuta l’accreditamento, prendono u = s/√n e portano le poche letture attraverso i gradi di libertà effettivi e il fattore di copertura. I due documenti differiscono qui per impostazione, e il certificato segue la GUM. Più letture, o una ripetibilità combinata dallo storico del laboratorio con più gradi di libertà (GUM 4.2.4; EA-4/02 M:2022 3.2.2 b), riducono la differenza.",
  typeAConfirmed: (by, at) =>
    `${by} ha confermato questa differenza all’approvazione, il ${at}.`,
  typeAUnconfirmed:
    "Nessuno ha ancora confermato questa differenza all’approvazione; l’approvazione la richiede.",
  optimisticConfirmed: (by, at) =>
    `${by} ha confermato all’approvazione, il ${at}, di aver letto questo risultato ottimistico, che le diagnosi del metodo non richiedevano.`,
  optimisticUnconfirmed:
    "Nessuno ha ancora confermato questo risultato ottimistico all’approvazione; l’approvazione lo richiede, anche se le diagnosi del metodo non richiedevano la validazione.",
  changesTitle:
    "6. Che cosa è cambiato dalla versione precedente (ISO/IEC 17025 7.2.2.2 e 7.11.2)",
  firstVersion: "Questa è la prima versione del metodo.",
  parentUnavailable: (version) =>
    `La versione precedente (${version}) non ha una definizione valutabile.`,
  comparedWith: (version) =>
    `Gli scenari di questa versione sono stati valutati anche sulla versione ${version}, con lo stesso motore; compaiono solo i numeri cambiati.`,
  sameDefinition: "La definizione normalizzata non è cambiata.",
  noChange: "Nessun risultato è cambiato.",
  before: "Versione precedente",
  after: "Questa versione",
  changedQuantities: {
    value: "valore",
    u_c: "u_c",
    nu_eff: "ν_eff",
    k: "k",
    U: "U",
  },
  unevaluated: (scenario, reason) =>
    `Lo scenario ${scenario} non è stato valutabile sulla versione precedente: ${reason}`,
  transitionsTitle: "7. Persone e date",
  action: "Azione",
  person: "Persona",
  date: "Data",
  actions: {
    create: "Creazione",
    new_version: "Nuova versione",
    update: "Modifica",
    request_approval: "Richiesta di approvazione",
    technical_review: "Revisione tecnica",
    quality_approve: "Approvazione della qualità",
    publish: "Pubblicazione",
    return_to_draft: "Ritorno alla bozza",
    archive: "Archiviazione",
    monte_carlo_validation: "Validazione Monte Carlo",
    laboratory_validation: "Validazione del laboratorio",
  },
  laboratoryTitle:
    "8. Validazione da parte del laboratorio e dichiarazione di idoneità (ISO/IEC 17025 7.2.2.4 b, d ed e)",
  laboratoryMissing:
    "Il laboratorio non ha registrato la propria validazione di questa versione: l’uso previsto, i requisiti, il confronto con un risultato di riferimento scelto e la dichiarazione di idoneità. Finché non lo fa, questo registro non dichiara il metodo idoneo all’uso.",
  intendedUse: "Uso previsto",
  requirements: "Requisiti",
  reference: "Risultato di riferimento e sua origine",
  comparisons: "Confronto con il riferimento",
  referenceValue: "Riferimento",
  difference: "Differenza",
  normalizedError: "Eₙ",
  agrees: "|Eₙ| ≤ 1",
  statement: "Dichiarazione di idoneità",
  recordedBy: (by, at) => `Registrata da ${by} il ${at}.`,
  footer: (version) =>
    `Generato dall’evidenza conservata della versione ${version}; generato di nuovo, dà lo stesso documento.`,
};
