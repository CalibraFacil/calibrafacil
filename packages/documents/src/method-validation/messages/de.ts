import type { MethodValidationRecordMessages } from "./types.js";

export const de: MethodValidationRecordMessages = {
  title: "Validierungsaufzeichnung der Methode",
  laboratory: "Laboratorium",
  method: "Methode",
  version: "Version",
  status: "Status",
  statuses: {
    DRAFT: "Entwurf",
    PENDING_APPROVAL: "Wartet auf fachliche Prüfung",
    TECHNICAL_REVIEWED: "Fachlich geprüft",
    PUBLISHED: "Veröffentlicht",
    ARCHIVED: "Archiviert",
  },
  template: "Ursprungsvorlage",
  templateAwaits:
    "Die Vorlage ist ein Entwurf, von KI-Agenten geschrieben und geprüft, ohne Prüfung durch einen Metrologen; sie wartet auf die Validierung durch das Laboratorium selbst.",
  noTemplate: "Keine: vom Laboratorium geschriebene Methode",
  accredited: "Im akkreditierten Bereich",
  scopeStatement: {
    inside: (at, lines) =>
      `Ja, am ${at}: geltende Zeilen des Akkreditierungsumfangs, die diese Methode abdecken: ${lines}; die Validierung dieser Version durch das Labor ist erfasst. Es ist eine Aussage zu diesem Zeitpunkt; jede Kalibrierung wird bei der Ausstellung Punkt für Punkt gegen den Umfang geprüft.`,
    lab_not_accredited: (at) =>
      `Nein, am ${at}: das Labor hatte keine geltende Akkreditierung. Es ist eine Aussage zu diesem Zeitpunkt.`,
    not_validated: (at) =>
      `Nein, am ${at}: die Validierung dieser Version durch das Labor ist nicht erfasst. Es ist eine Aussage zu diesem Zeitpunkt.`,
    no_scope_line: (at) =>
      `Nein, am ${at}: keine geltende Zeile des Akkreditierungsumfangs deckt diese Methode ab. Es ist eine Aussage zu diesem Zeitpunkt.`,
  },
  yes: "Ja",
  no: "Nein",
  basis: "Aufgezeichneter Nachweis",
  bases: {
    publication: "Veröffentlichung",
    technical_review: "Fachliche Prüfung",
  },
  identityTitle:
    "1. Identifikation der Software (ISO/IEC 17025 6.4.13 und 7.11.2)",
  applicationRelease: "Version der Anwendung bei der Veröffentlichung",
  notRecorded: "nicht aufgezeichnet",
  engine: "Berechnungsmodul (Version und Vertrag)",
  moduleSha256: "SHA-256 des Rechenmoduls",
  methodFingerprint: "Fingerabdruck der Methode",
  publicationFingerprint: "Fingerabdruck der Veröffentlichung",
  verify:
    "Zur Prüfung: Berechnen Sie den SHA-256 von packages/math-engine/wasm/calibra_math_engine.wasm in der obigen Version der Anwendung und vergleichen Sie ihn mit dem gedruckten Wert, den auch das Validierungsdossier des Moduls (validation/math-engine/v<Version>) aufzeichnet; der Fingerabdruck der Methode ist der SHA-256 der mit dieser Version gespeicherten normalisierten Definition, und jede damit durchgeführte Kalibrierung zeichnet denselben Fingerabdruck auf.",
  procedureTitle:
    "2. Angewandtes Validierungsverfahren (ISO/IEC 17025 7.2.2.4 a)",
  procedure: [
    "Das Modul hat jedes der folgenden Vorschauszenarien in exakter Arithmetik ausgewertet: das Fortpflanzungsgesetz der Unsicherheit des GUM (JCGM 100), die effektiven Freiheitsgrade nach Welch–Satterthwaite und den Erweiterungsfaktor aus der Student-t-Verteilung bei der erklärten Wahrscheinlichkeit.",
    "Für jedes Ergebnis hat das Modul geprüft, ob der Term zweiter Ordnung des GUM (JCGM 100, Änderung 1) signifikant ist und ob ein rechteckiger, dreieckiger oder U-förmiger Beitrag dominiert; wo eine dieser Diagnosen das Intervall erster Ordnung in Zweifel zieht, verlangt die Freigabe eine Monte-Carlo-Validierung (JCGM 101, Abschnitt 8), die das GUM-Intervall nicht kürzer zeigt.",
    "Der Compiler hat die Dimensionen jeder Formel und jedes Modells, die Rollen der Tabellen und Spalten und das Füllen eines Kalibrierscheins geprüft; die Veröffentlichung lehnt ab, was scheitert.",
    "Das Modul hat sein eigenes Validierungsdossier; diese Aufzeichnung deckt ab, was das Laboratorium damit konfiguriert hat, und ersetzt nicht den Vergleich mit einem Referenzergebnis, den das Laboratorium in Abschnitt 8 aufzeichnet.",
  ],
  measuresTitle: "3. Was die Methode misst (ISO/IEC 17025 7.2.2.4 b)",
  measurand: "Messgröße",
  measurementFunction: "Modellfunktion",
  unit: "Einheit",
  table: "Tabelle",
  phase: "Phase",
  phases: { before: "vor der Justierung", after: "nach der Justierung" },
  coverage: "Erweiterung",
  coverageProbability: (probability) =>
    `Überdeckungswahrscheinlichkeit ${probability}`,
  coverageFactor: (factor, probability) =>
    `fester Erweiterungsfaktor k = ${factor}, erklärt für die Wahrscheinlichkeit ${probability}`,
  degreesOfFreedomRule: {
    truncated: "k bei den abgeschnittenen effektiven Freiheitsgraden",
    fractional: "k bei den effektiven Freiheitsgraden mit Bruchteil",
    none: "Regel der Freiheitsgrade nicht erklärt",
  },
  dominantContribution: {
    distribution_factor:
      "dominierender nicht normaler Beitrag: Faktor der dominierenden Verteilung mit den übrigen Beiträgen",
    student_t: "dominierender nicht normaler Beitrag: Faktor der t-Verteilung",
    none: "Behandlung eines dominierenden Beitrags nicht erklärt",
  },
  dominantTaken: (quantity, distribution, k) =>
    `Dominierender Beitrag: ${quantity} (${distribution}); k = ${k}, aus seiner Verteilung mit den übrigen Beiträgen.`,
  enlargedQuantities: (quantities) =>
    `Mit dem eigenen t-Faktor vergrößerte Beiträge: ${quantities}.`,
  noCoverage: "nicht erklärt",
  quantities: "Eingangsgrößen",
  symbol: "Symbol",
  quantity: "Größe",
  source: "Herkunft",
  sources: {
    column: (table, column) => `Spalte ${column} der Tabelle ${table}`,
    input: (key) => `Feld ${key}`,
    formula: (key) => `Formel ${key}`,
    constant: (value) => `Konstante ${value}`,
    observations: "wiederholte Beobachtungen",
  },
  evaluation: "Ermittlung",
  evaluations: {
    standard: "Standardunsicherheit",
    typeA: "Typ A",
    normal: "Normal (U und k)",
    rectangular: "Rechteckig",
    triangular: "Dreieckig",
    uShaped: "U-förmig",
    custom: "Erklärter Divisor",
    typeAStated: "Typ A, aus der Streuung einer Ablesung",
    typeAPooled: "Typ A, gepoolte Wiederholpräzision",
    trapezoidal: "Trapezförmig",
    curvilinearTrapezoid: "Krummliniges Trapez (unscharfe Grenzen)",
    influences: "Früheres Ergebnis, über seine Einflussgrößen",
    measurementModel: "Ergebnis eines früheren Modells",
  },
  parameters: {
    standardUncertainty: "u",
    expandedUncertainty: "U",
    coverageFactor: "k",
    halfWidth: "halbe Breite",
    lower: "untere Grenze",
    upper: "obere Grenze",
    divisor: "Divisor",
    observations: "Beobachtungen",
    variance: "Varianz",
    standardDeviation: "s",
    averagedReadings: "gemittelte Ablesungen",
    beta: "β",
    limitHalfWidth: "Unsicherheit jeder Grenze",
  },
  degreesOfFreedom: "Freiheitsgrade",
  formulasTitle: "Formeln des Arbeitsblatts",
  key: "Schlüssel",
  expression: "Ausdruck",
  decisionRuleTitle: "Entscheidungsregel (ISO/IEC 17025 7.8.6)",
  noDecisionRule:
    "Die Methode erklärt weder eine Entscheidungsregel noch Toleranzgrenzen.",
  decisionRules: {
    simple_acceptance: "Einfache Annahme",
    guarded_acceptance: "Annahme mit Schutzband",
    guarded_rejection: "Ablehnung mit Schutzband",
    non_binary: "Nicht binäre Aussage",
  },
  specification: "Spezifikation",
  guardBand: (multiplier) => `Schutzband w = ${multiplier} · U`,
  conformanceOnCertificate:
    "der Kalibrierschein nennt die Konformitätswahrscheinlichkeit jedes Punkts",
  scenariosTitle:
    "4. Ausgewertete Szenarien, Ergebnisse und Budgets (ISO/IEC 17025 7.2.2.4 c und d)",
  digitsNote:
    "Die Zahlen sind die des Moduls, mit sechs signifikanten Stellen; der gespeicherte Nachweis behält alle Stellen.",
  inputs: "Eingaben des Szenarios",
  name: "Name",
  value: "Wert",
  point: (row) => `Punkt ${row}`,
  result: "Ergebnis",
  combinedUncertainty: "u_c",
  effectiveDegreesOfFreedom: "ν_eff",
  coverageFactorTaken: "k (Freiheitsgrade, bei denen es genommen wurde)",
  expandedUncertainty: "U",
  budget: "Messunsicherheitsbudget",
  estimate: "Schätzwert",
  standardUncertainty: "u(xᵢ)",
  sensitivity: "cᵢ",
  share: "Anteil an u_c²",
  diagnostics: "Diagnosen",
  noDiagnostics: "Keine Diagnose.",
  diagnosticActions: {
    monte_carlo:
      "zieht das Intervall erster Ordnung in Zweifel: durch Monte Carlo validiert (Abschnitt 5)",
    shown_at_review:
      "bei der fachlichen Prüfung angezeigt; das Produkt verlangt keine weitere Maßnahme",
  },
  diagnosticNames: {
    DIAG_ZERO_COMBINED_UNCERTAINTY: "Kombinierte Unsicherheit null",
    DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE:
      "Effektive Freiheitsgrade unter eins",
    DIAG_EXPLICIT_SENSITIVITY:
      "Ein angegebener Sensitivitätskoeffizient hat den berechneten ersetzt",
    DIAG_NON_SMOOTH_MODEL:
      "Das Modell verwendet eine Funktion ohne Ableitung; die Größen darin übernehmen ihre angegebene Sensitivität",
    DIAG_COVARIANCE_TERMS_INCLUDED:
      "Erklärte Korrelationen oder Kovarianzen sind in die kombinierte Unsicherheit eingegangen",
    DIAG_DEGREES_OF_FREEDOM_CORRELATED:
      "Bei korrelierten Größen sind die effektiven Freiheitsgrade die der Verallgemeinerung für korrelierte Eingangsgrößen",
    DIAG_COVERAGE_FACTOR_FIXED:
      "Der Erweiterungsfaktor ist der vom Modell festgelegte",
    DIAG_TYPE_A_ESTIMATE_GIVEN:
      "Eine Größe vom Typ A hat einen eigenen Schätzwert, nicht den Mittelwert ihrer Ablesungen",
    DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION:
      "Dominierender nicht normaler Beitrag",
    DIAG_SECOND_ORDER_SIGNIFICANT: "Signifikanter Term zweiter Ordnung",
    DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE:
      "Das Modell ist innerhalb einer Standardunsicherheit eines Schätzwerts nicht mehr definiert",
    DIAG_SECOND_ORDER_CORRELATED_INPUTS:
      "Bei erklärten Korrelationen nahm die Bewertung zweiter Ordnung die verknüpften Größen als gemeinsam normalverteilt an",
    DIAG_SECOND_ORDER_KURTOSIS_ASSUMED:
      "Die Bewertung zweiter Ordnung hat für einige Eingangsgrößen die normale Kurtosis angenommen",
    DIAG_SECOND_ORDER_UNAVAILABLE:
      "Die Bewertung zweiter Ordnung konnte nicht durchgeführt werden",
    DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT:
      "Einige Größen blieben bei der Bewertung zweiter Ordnung außen vor",
    DIAG_SECOND_ORDER_VARIANCE_NEGATIVE: "Negative Varianz zweiter Ordnung",
    DIAG_SECOND_ORDER_RATIO_UNDEFINED:
      "Bei kombinierter Unsicherheit null gibt es das Verhältnis zweiter Ordnung nicht",
    DIAG_MONTE_CARLO_NOT_VALIDATED:
      "Die Monte-Carlo-Simulation hat das Intervall nicht validiert",
    DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE:
      "Die Monte-Carlo-Simulation konnte die Validierung nicht entscheiden",
    DIAG_MONTE_CARLO_NOT_STABILIZED:
      "Die adaptive Monte-Carlo-Simulation hat sich nicht stabilisiert",
    DIAG_MONTE_CARLO_MOMENTS_UNDEFINED:
      "Einige Momente der Monte-Carlo-Ausgangsgröße existieren nicht (eine Eingangsgröße mit wenigen Freiheitsgraden)",
    DIAG_MONTE_CARLO_UNDEFINED_DRAWS:
      "Das Modell war in einigen Monte-Carlo-Ziehungen nicht definiert",
    DIAG_MONTE_CARLO_NORMAL_MARGINALS:
      "Die Monte-Carlo-Simulation zog die korrelierten Größen aus einer Normalverteilung, nicht aus der erklärten",
    DIAG_FIT_SHARED_DEGREES_OF_FREEDOM:
      "Die Unsicherheiten der Beobachtungen der Anpassung stammen aus einer einzigen Reststandardabweichung",
    DIAG_FIT_QUANTITIES_OMITTED:
      "Die Anpassung hat zu viele Punkte, um ihre Beobachtungen und Parameter als Größen anzugeben",
    DIAG_MONTE_CARLO_UNAVAILABLE:
      "Es konnte keine Monte-Carlo-Simulation angegeben werden",
  },
  formulaResults: "Ergebnisse der Formeln",
  monteCarloTitle: "5. Monte-Carlo-Validierung (JCGM 101, Abschnitt 8)",
  noMonteCarlo:
    "Es gab keine Monte-Carlo-Validierung: keine Diagnose hat das Intervall erster Ordnung in Zweifel gezogen, oder sie wurde nicht durchgeführt.",
  linkedMonteCarlo: (models) =>
    `${models} lesen die Ergebnisse anderer Modelle des Verfahrens und werden mit ihnen in einer gemeinsamen Anfrage ausgewertet, die auch die Kovarianz der Ergebnisse angibt (mit jeder Ausführung gespeichert). Die Monte-Carlo-Simulation eines solchen Modells zieht nur sein zusammengesetztes Modell, die Formel mit den ausgeschriebenen Modellen, die es liest: ein Modell mit einer Ausgangsgröße, wie JCGM 101 es behandelt. Eine gemeinsame Simulation mehrerer Messgrößen (JCGM 102, Abschnitt 7) wird nicht durchgeführt: Jede Größe zieht in jedem Modell, das sie enthält, dieselben Zahlen, sodass sie jedem Ergebnis dieselbe Simulation gäbe und nur deren Stichprobenkovarianz hinzufügte.`,
  monteCarloRanBy: (verdict, by, at) =>
    `Ergebnis: ${verdict}. Durchgeführt von ${by} am ${at}.`,
  verdicts: {
    validated: "validiert",
    conservative: "konservativ (das GUM-Intervall ist das breitere)",
    optimistic: "optimistisch (das GUM-Intervall ist kürzer)",
    optimisticTypeA:
      "optimistisch nur durch die t-Verteilung einer Typ-A-Ermittlung",
    inconclusive: "nicht schlüssig",
    notComparable: "kein Vergleich möglich",
    incomplete: "unvollständig",
    unavailable: "nicht verfügbar",
    refused: "vom Modul abgelehnt",
  },
  scenario: "Szenario",
  model: "Modell",
  outcome: "Ergebnis",
  gumInterval: "Intervall y ± U",
  monteCarloInterval: "Monte-Carlo-Intervall",
  trials: "Durchläufe",
  trialCap: (cap) => `höchstens ${cap}`,
  fitsHeading: "Angepasste Kurven",
  fitParameter: "Parameter",
  fitStandardUncertainty: "Standardunsicherheit",
  fitPoints: (count, low, high) => `${count} Punkte, x von ${low} bis ${high}.`,
  fitStatedTest: (chi, nu) =>
    `Die Punkte werden nach der u_c ihrer Modelle gewichtet. Chi-Quadrat-Test der angegebenen Unsicherheiten (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${chi} gegen ν = ${nu}, bestanden.`,
  fitRefitted: (firstChi, nu, s, chi) =>
    `Die Punkte werden nach der u_c ihrer Modelle gewichtet. Chi-Quadrat-Test der angegebenen Unsicherheiten (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${firstChi} gegen ν = ${nu}, nicht erfüllt: Die Punkte streuen stärker um die Kurve, als ihre Unsicherheiten erklären. Die Standardabweichung der Anpassung aus den Residuen, s = ${s}, wurde quadratisch mit der u_c jedes Punktes kombiniert und die Kurve mit diesen Gewichten erneut angepasst (C2.2-18b, C2.2-18c): χ²obs = ${chi}, womit der Test erfüllt ist. In der erweiterten Unsicherheit der Kurve zählt der Anteil aus s mit dem t-Faktor für ${nu} Freiheitsgrade.`,
  fitResiduals: (s, nu) =>
    `Gleiche Gewichte; die Unsicherheit wird aus den Residuen geschätzt: s = ${s}, mit ${nu} Freiheitsgraden (GUM H.3).`,
  fitShared: (share) =>
    `Bis zu ${share} % der Varianz eines Punktes stammen aus Einflüssen, die die Punkte teilen; die Anpassung nach der verallgemeinerten Methode der kleinsten Quadrate nimmt sie als zwischen den Punkten vollständig korreliert (EURAMET cg-18 v4.0 C2.2-3b), und jeder Punkt wird nach seinem eigenen Anteil gewichtet.`,
  toleranceHeading: "Toleranz δ",
  endpointsHeading: "Grenzen von y ± U",
  deltaBasis: {
    gum: "aus u_c des GUM-Ergebnisses",
    secondOrder: "aus u der Bewertung zweiter Ordnung",
    monteCarlo: "aus u(y) der Simulation (u_c ist null)",
  },
  endpointText: (end, direction, difference, state) =>
    `${end === "low" ? "Untere" : "Obere"}: ${
      direction === "equal"
        ? "gleich"
        : `${direction === "wider" ? "weiter" : "enger"} um ${difference}`
    }, ${
      state === "within"
        ? "innerhalb von δ"
        : state === "beyond"
          ? "jenseits von δ"
          : "durch die Ziehungen nicht entschieden"
    }`,
  typeAQuantity: (symbol, readings, degreesOfFreedom, series) =>
    series === "observations"
      ? `${symbol} (${readings} Ablesungen, ${degreesOfFreedom} Freiheitsgrade)`
      : readings === "1"
        ? `${symbol} (die Standardabweichung einer Ablesung, mit ${degreesOfFreedom} Freiheitsgraden)`
        : `${symbol} (eine Standardabweichung mit ${degreesOfFreedom} Freiheitsgraden, gemittelt über ${readings} Ablesungen)`,
  typeAExplained: (point, quantities, asNormal) =>
    `${point}: y ± U bleibt nur durch die Typ-A-Ermittlung von ${quantities} hinter dem Monte-Carlo-Intervall zurück. Mit derselben Standardunsicherheit als normalverteilte Eingangsgröße ergibt die Simulation: ${asNormal}.`,
  typeAReading:
    "Einer Typ-A-Ermittlung aus wenigen Ablesungen ordnet JCGM 101:2008 (6.4.9) eine skalierte und verschobene t-Verteilung mit n − 1 Freiheitsgraden zu: Ihr 95-%-Intervall ist viel weiter als das einer Normalverteilung mit der Standardabweichung s/√n, und ihre Varianz, (n − 1)/(n − 3)·s²/n, existiert bei drei Ablesungen oder weniger nicht. Der GUM (4.2.3, G.4), EA-4/02 M:2022 und NIT-DICLA-021, nach denen die Akkreditierung begutachtet, nehmen u = s/√n und führen die wenigen Ablesungen über die effektiven Freiheitsgrade und den Erweiterungsfaktor. Die beiden Dokumente unterscheiden sich hier bewusst, und das Zertifikat folgt dem GUM. Mehr Ablesungen oder eine zusammengefasste Wiederholbarkeit aus der eigenen Historie des Labors mit mehr Freiheitsgraden (GUM 4.2.4; EA-4/02 M:2022 3.2.2 b) verringern den Unterschied.",
  typeAConfirmed: (by, at) =>
    `${by} hat diesen Unterschied bei der Freigabe am ${at} bestätigt.`,
  typeAUnconfirmed:
    "Noch hat niemand bei der Freigabe diesen Unterschied bestätigt; die Freigabe verlangt es.",
  optimisticConfirmed: (by, at) =>
    `${by} hat bei der Freigabe am ${at} bestätigt, dieses optimistische Ergebnis gelesen zu haben, das die Diagnosen der Methode nicht verlangten.`,
  optimisticUnconfirmed:
    "Noch hat niemand bei der Freigabe dieses optimistische Ergebnis bestätigt; die Freigabe verlangt es, obwohl die Diagnosen der Methode die Validierung nicht verlangten.",
  changesTitle:
    "6. Was sich seit der vorigen Version geändert hat (ISO/IEC 17025 7.2.2.2 und 7.11.2)",
  firstVersion: "Dies ist die erste Version der Methode.",
  parentUnavailable: (version) =>
    `Die vorige Version (${version}) hat keine auswertbare Definition.`,
  comparedWith: (version) =>
    `Die Szenarien dieser Version wurden auch mit Version ${version} ausgewertet, mit demselben Modul; nur die geänderten Zahlen sind aufgeführt.`,
  sameDefinition: "Die normalisierte Definition hat sich nicht geändert.",
  noChange: "Kein Ergebnis hat sich geändert.",
  before: "Vorige Version",
  after: "Diese Version",
  changedQuantities: {
    value: "Wert",
    u_c: "u_c",
    nu_eff: "ν_eff",
    k: "k",
    U: "U",
  },
  unevaluated: (scenario, reason) =>
    `Szenario ${scenario} konnte mit der vorigen Version nicht ausgewertet werden: ${reason}`,
  transitionsTitle: "7. Personen und Daten",
  action: "Aktion",
  person: "Person",
  date: "Datum",
  actions: {
    create: "Erstellung",
    new_version: "Neue Version",
    update: "Änderung",
    request_approval: "Freigabe beantragt",
    technical_review: "Fachliche Prüfung",
    quality_approve: "Freigabe durch die Qualität",
    publish: "Veröffentlichung",
    return_to_draft: "Zurück zum Entwurf",
    archive: "Archivierung",
    monte_carlo_validation: "Monte-Carlo-Validierung",
    laboratory_validation: "Validierung durch das Laboratorium",
  },
  laboratoryTitle:
    "8. Validierung durch das Laboratorium und Eignungserklärung (ISO/IEC 17025 7.2.2.4 b, d und e)",
  laboratoryMissing:
    "Das Laboratorium hat seine Validierung dieser Version nicht aufgezeichnet: den vorgesehenen Verwendungszweck, die Anforderungen, den Vergleich mit einem gewählten Referenzergebnis und die Eignungserklärung. Solange es das nicht tut, erklärt diese Aufzeichnung die Methode nicht als geeignet.",
  intendedUse: "Vorgesehener Verwendungszweck",
  requirements: "Anforderungen",
  reference: "Referenzergebnis und seine Herkunft",
  comparisons: "Vergleich mit der Referenz",
  referenceValue: "Referenz",
  difference: "Differenz",
  normalizedError: "Eₙ",
  agrees: "|Eₙ| ≤ 1",
  statement: "Eignungserklärung",
  recordedBy: (by, at) => `Aufgezeichnet von ${by} am ${at}.`,
  footer: (version) =>
    `Aus dem gespeicherten Nachweis der Version ${version} erzeugt; erneut erzeugt, ergibt es dasselbe Dokument.`,
};
