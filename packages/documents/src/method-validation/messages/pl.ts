import type { MethodValidationRecordMessages } from "./types.js";

export const pl: MethodValidationRecordMessages = {
  title: "Zapis walidacji metody",
  laboratory: "Laboratorium",
  method: "Metoda",
  version: "Wersja",
  status: "Status",
  statuses: {
    DRAFT: "Projekt",
    PENDING_APPROVAL: "Oczekuje na przegląd techniczny",
    TECHNICAL_REVIEWED: "Po przeglądzie technicznym",
    PUBLISHED: "Opublikowana",
    ARCHIVED: "Zarchiwizowana",
  },
  template: "Szablon źródłowy",
  templateAwaits:
    "Szablon jest projektem napisanym i sprawdzonym przez agentów AI, bez przeglądu metrologa; czeka na walidację przez samo laboratorium.",
  noTemplate: "Brak: metoda napisana przez laboratorium",
  accredited: "W zakresie akredytacji",
  scopeStatement: {
    inside: (at, lines) =>
      `Tak, ${at}: obowiązujące pozycje zakresu, które obejmują tę metodę: ${lines}; walidacja tej wersji przez laboratorium jest zarejestrowana. To stwierdzenie na ten moment; każde wzorcowanie jest sprawdzane punkt po punkcie względem zakresu przy wystawieniu.`,
    lab_not_accredited: (at) =>
      `Nie, ${at}: laboratorium nie miało obowiązującej akredytacji. To stwierdzenie na ten moment.`,
    not_validated: (at) =>
      `Nie, ${at}: walidacja tej wersji przez laboratorium nie jest zarejestrowana. To stwierdzenie na ten moment.`,
    no_scope_line: (at) =>
      `Nie, ${at}: żadna obowiązująca pozycja zakresu nie obejmuje tej metody. To stwierdzenie na ten moment.`,
  },
  yes: "Tak",
  no: "Nie",
  basis: "Zapisany dowód",
  bases: { publication: "Publikacja", technical_review: "Przegląd techniczny" },
  identityTitle:
    "1. Identyfikacja oprogramowania (ISO/IEC 17025 6.4.13 i 7.11.2)",
  applicationRelease: "Wersja aplikacji przy publikacji",
  notRecorded: "niezapisana",
  engine: "Silnik obliczeniowy (wersja i kontrakt)",
  moduleSha256: "SHA-256 modułu silnika",
  methodFingerprint: "Odcisk metody",
  publicationFingerprint: "Odcisk publikacji",
  verify:
    "Aby sprawdzić: oblicz SHA-256 pliku packages/math-engine/wasm/calibra_math_engine.wasm w powyższej wersji aplikacji i porównaj z wydrukowaną wartością, którą zapisuje też dossier walidacji silnika (validation/math-engine/v<wersja>); odcisk metody to SHA-256 znormalizowanej definicji przechowywanej z tą wersją, a każde wzorcowanie wykonane z nią zapisuje ten sam odcisk.",
  procedureTitle:
    "2. Zastosowana procedura walidacji (ISO/IEC 17025 7.2.2.4 a)",
  procedure: [
    "Silnik ocenił każdy poniższy scenariusz podglądu w arytmetyce dokładnej: prawo propagacji niepewności GUM (JCGM 100), efektywną liczbę stopni swobody według Welcha–Satterthwaite’a i współczynnik rozszerzenia z rozkładu t-Studenta przy zadeklarowanym prawdopodobieństwie.",
    "Dla każdego wyniku silnik sprawdził, czy człon drugiego rzędu GUM (JCGM 100, zmiana 1) jest istotny i czy dominuje udział prostokątny, trójkątny lub w kształcie U; gdzie jedna z tych diagnoz podważa przedział pierwszego rzędu, zatwierdzenie wymaga walidacji metodą Monte Carlo (JCGM 101, rozdział 8), która nie pokazuje przedziału GUM krótszym.",
    "Kompilator sprawdził wymiary każdego wzoru i modelu, role tabel i kolumn oraz to, że metoda wypełnia świadectwo; publikacja odrzuca to, co zawodzi.",
    "Silnik ma własne dossier walidacji; ten zapis obejmuje to, co laboratorium nim skonfigurowało, i nie zastępuje porównania z wynikiem odniesienia, które laboratorium zapisuje w części 8.",
  ],
  measuresTitle: "3. Co mierzy metoda (ISO/IEC 17025 7.2.2.4 b)",
  measurand: "Wielkość mierzona",
  measurementFunction: "Funkcja pomiaru",
  unit: "Jednostka",
  table: "Tabela",
  phase: "Faza",
  phases: { before: "przed adiustacją", after: "po adiustacji" },
  coverage: "Rozszerzenie",
  coverageProbability: (probability) =>
    `prawdopodobieństwo rozszerzenia ${probability}`,
  coverageFactor: (factor, probability) =>
    `stały współczynnik rozszerzenia k = ${factor}, zadeklarowany dla prawdopodobieństwa ${probability}`,
  degreesOfFreedomRule: {
    truncated: "k przyjęte przy obciętej efektywnej liczbie stopni swobody",
    fractional:
      "k przyjęte przy efektywnej liczbie stopni swobody z częścią ułamkową",
    none: "reguła stopni swobody niezadeklarowana",
  },
  dominantContribution: {
    distribution_factor:
      "dominujący udział nienormalny: współczynnik rozkładu dominującego z pozostałymi udziałami",
    student_t: "dominujący udział nienormalny: współczynnik rozkładu t",
    none: "postępowanie z dominującym udziałem niezadeklarowane",
  },
  dominantTaken: (quantity, distribution, k) =>
    `Udział dominujący: ${quantity} (${distribution}); k = ${k}, z jego rozkładu z pozostałymi udziałami.`,
  enlargedQuantities: (quantities) =>
    `Udziały powiększone własnym współczynnikiem t: ${quantities}.`,
  noCoverage: "niezadeklarowane",
  quantities: "Wielkości wejściowe",
  symbol: "Symbol",
  quantity: "Wielkość",
  source: "Pochodzenie",
  sources: {
    column: (table, column) => `kolumna ${column} tabeli ${table}`,
    input: (key) => `pole ${key}`,
    formula: (key) => `wzór ${key}`,
    constant: (value) => `stała ${value}`,
    observations: "powtarzane obserwacje",
  },
  evaluation: "Ocena",
  evaluations: {
    standard: "Niepewność standardowa",
    typeA: "Typ A",
    normal: "Normalny (U i k)",
    rectangular: "Prostokątny",
    triangular: "Trójkątny",
    uShaped: "W kształcie U",
    custom: "Zadeklarowany dzielnik",
    typeAStated: "Typ A, z rozrzutu pojedynczego odczytu",
    typeAPooled: "Typ A, połączona powtarzalność",
    trapezoidal: "Trapezowy",
    curvilinearTrapezoid: "Trapezowy krzywoliniowy (niedokładne granice)",
    influences: "Wcześniejszy wynik, przez jego wpływy",
    measurementModel: "Wynik wcześniejszego modelu",
  },
  parameters: {
    standardUncertainty: "u",
    expandedUncertainty: "U",
    coverageFactor: "k",
    halfWidth: "połowa szerokości",
    lower: "granica dolna",
    upper: "granica górna",
    divisor: "dzielnik",
    observations: "obserwacje",
    variance: "wariancja",
    standardDeviation: "s",
    averagedReadings: "uśrednione odczyty",
    beta: "β",
    limitHalfWidth: "niepewność każdej granicy",
  },
  degreesOfFreedom: "Stopnie swobody",
  formulasTitle: "Wzory arkusza",
  key: "Klucz",
  expression: "Wyrażenie",
  decisionRuleTitle: "Zasada podejmowania decyzji (ISO/IEC 17025 7.8.6)",
  noDecisionRule:
    "Metoda nie deklaruje zasady podejmowania decyzji ani granic tolerancji.",
  decisionRules: {
    simple_acceptance: "Prosta akceptacja",
    guarded_acceptance: "Akceptacja z pasmem ochronnym",
    guarded_rejection: "Odrzucenie z pasmem ochronnym",
    non_binary: "Stwierdzenie niebinarne",
  },
  specification: "Specyfikacja",
  guardBand: (multiplier) => `pasmo ochronne w = ${multiplier} · U`,
  conformanceOnCertificate:
    "świadectwo podaje prawdopodobieństwo zgodności każdego punktu",
  scenariosTitle:
    "4. Ocenione scenariusze, wyniki i budżety (ISO/IEC 17025 7.2.2.4 c i d)",
  digitsNote:
    "Liczby pochodzą z silnika, z sześcioma cyframi znaczącymi; przechowywany dowód zachowuje wszystkie cyfry.",
  inputs: "Dane wejściowe scenariusza",
  name: "Nazwa",
  value: "Wartość",
  point: (row) => `punkt ${row}`,
  result: "Wynik",
  combinedUncertainty: "u_c",
  effectiveDegreesOfFreedom: "ν_eff",
  coverageFactorTaken: "k (stopnie swobody, przy których je przyjęto)",
  expandedUncertainty: "U",
  budget: "Budżet niepewności",
  estimate: "Estymata",
  standardUncertainty: "u(xᵢ)",
  sensitivity: "cᵢ",
  share: "Udział w u_c²",
  diagnostics: "Diagnozy",
  noDiagnostics: "Brak diagnoz.",
  diagnosticActions: {
    monte_carlo:
      "podważa przedział pierwszego rzędu: zwalidowane metodą Monte Carlo (część 5)",
    shown_at_review:
      "pokazane w przeglądzie technicznym; produkt nie wymaga innego działania",
  },
  diagnosticNames: {
    DIAG_ZERO_COMBINED_UNCERTAINTY: "Zerowa niepewność złożona",
    DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE:
      "Efektywna liczba stopni swobody poniżej jednego",
    DIAG_EXPLICIT_SENSITIVITY:
      "Podany współczynnik wrażliwości zastąpił obliczony",
    DIAG_NON_SMOOTH_MODEL:
      "Model używa funkcji bez pochodnej; wielkości w niej przyjmują podaną wrażliwość",
    DIAG_COVARIANCE_TERMS_INCLUDED:
      "Zadeklarowane korelacje lub kowariancje weszły do niepewności złożonej",
    DIAG_DEGREES_OF_FREEDOM_CORRELATED:
      "Przy wielkościach skorelowanych efektywna liczba stopni swobody to liczba z uogólnienia dla skorelowanych wielkości wejściowych",
    DIAG_COVERAGE_FACTOR_FIXED:
      "Współczynnik rozszerzenia jest tym, który ustala model",
    DIAG_TYPE_A_ESTIMATE_GIVEN:
      "Wielkość typu A ma własną estymatę, a nie średnią swoich odczytów",
    DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION: "Dominujący udział nienormalny",
    DIAG_SECOND_ORDER_SIGNIFICANT: "Istotny człon drugiego rzędu",
    DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE:
      "Model przestaje być określony w odległości jednej niepewności standardowej od estymaty",
    DIAG_SECOND_ORDER_CORRELATED_INPUTS:
      "Przy zadeklarowanych korelacjach ocena drugiego rzędu przyjęła powiązane wielkości jako łącznie normalne",
    DIAG_SECOND_ORDER_KURTOSIS_ASSUMED:
      "Ocena drugiego rzędu przyjęła normalną kurtozę dla niektórych wielkości wejściowych",
    DIAG_SECOND_ORDER_UNAVAILABLE:
      "Oceny drugiego rzędu nie można było wykonać",
    DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT:
      "Niektóre wielkości pominięto w ocenie drugiego rzędu",
    DIAG_SECOND_ORDER_VARIANCE_NEGATIVE: "Ujemna wariancja drugiego rzędu",
    DIAG_SECOND_ORDER_RATIO_UNDEFINED:
      "Przy zerowej niepewności złożonej stosunek drugiego rzędu nie istnieje",
    DIAG_MONTE_CARLO_NOT_VALIDATED:
      "Symulacja Monte Carlo nie zwalidowała przedziału",
    DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE:
      "Symulacja Monte Carlo nie mogła rozstrzygnąć walidacji",
    DIAG_MONTE_CARLO_NOT_STABILIZED:
      "Adaptacyjna symulacja Monte Carlo nie ustabilizowała się",
    DIAG_MONTE_CARLO_MOMENTS_UNDEFINED:
      "Niektóre momenty wyniku Monte Carlo nie istnieją (wielkość wejściowa z małą liczbą stopni swobody)",
    DIAG_MONTE_CARLO_UNDEFINED_DRAWS:
      "Model był nieokreślony w niektórych próbach Monte Carlo",
    DIAG_MONTE_CARLO_NORMAL_MARGINALS:
      "Monte Carlo losowało skorelowane wielkości z rozkładu normalnego, a nie z zadeklarowanego",
    DIAG_FIT_SHARED_DEGREES_OF_FREEDOM:
      "Niepewności obserwacji dopasowania pochodzą z jednego resztowego odchylenia standardowego",
    DIAG_FIT_QUANTITIES_OMITTED:
      "Dopasowanie ma zbyt wiele punktów, aby podać jego obserwacje i parametry jako wielkości",
    DIAG_MONTE_CARLO_UNAVAILABLE:
      "Nie można było podać żadnej symulacji Monte Carlo",
  },
  formulaResults: "Wyniki wzorów",
  monteCarloTitle: "5. Walidacja metodą Monte Carlo (JCGM 101, rozdział 8)",
  noMonteCarlo:
    "Nie było walidacji metodą Monte Carlo: żadna diagnoza nie podważyła przedziału pierwszego rzędu albo jej nie przeprowadzono.",
  linkedMonteCarlo: (models) =>
    `${models} odczytują wyniki innych modeli metody i są obliczane razem z nimi w jednym wspólnym żądaniu, które podaje też kowariancję wyników (zapisywaną przy każdym wykonaniu). Symulacja Monte Carlo takiego modelu losuje tylko jego model złożony, czyli wzór z rozpisanymi modelami, które odczytuje: model z jedną wielkością wyjściową, tak jak traktuje go JCGM 101. Wspólnej symulacji wielu wielkości mierzonych (JCGM 102, rozdział 7) nie wykonuje się: każda wielkość losuje te same liczby w każdym modelu, który ją zawiera, więc wspólna symulacja dałaby każdemu wynikowi tę samą symulację i dodałaby tylko ich kowariancję z próby.`,
  monteCarloRanBy: (verdict, by, at) =>
    `Wynik: ${verdict}. Przeprowadził(a) ${by}, ${at}.`,
  verdicts: {
    validated: "zwalidowany",
    conservative: "zachowawczy (przedział GUM jest szerszy)",
    optimistic: "optymistyczny (przedział GUM jest krótszy)",
    optimisticTypeA: "optymistyczny tylko przez rozkład t oceny typu A",
    inconclusive: "nierozstrzygnięty",
    notComparable: "porównanie niemożliwe",
    incomplete: "niepełny",
    unavailable: "niedostępny",
    refused: "odrzucony przez silnik",
  },
  scenario: "Scenariusz",
  model: "Model",
  outcome: "Wynik",
  gumInterval: "Przedział y ± U",
  monteCarloInterval: "Przedział Monte Carlo",
  trials: "Losowania",
  trialCap: (cap) => `najwyżej ${cap}`,
  fitsHeading: "Dopasowane krzywe",
  fitParameter: "Parametr",
  fitStandardUncertainty: "Niepewność standardowa",
  fitPoints: (count, low, high) => `Punkty: ${count}, x od ${low} do ${high}.`,
  fitStatedTest: (chi, nu) =>
    `Punkty mają wagi według u_c swoich modeli. Test chi-kwadrat podanych niepewności (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${chi} wobec ν = ${nu}, zaliczony.`,
  fitRefitted: (firstChi, nu, s, chi) =>
    `Punkty mają wagi według u_c swoich modeli. Test chi-kwadrat podanych niepewności (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${firstChi} wobec ν = ${nu}, niespełniony: punkty rozpraszają się wokół krzywej bardziej, niż wyjaśniają to ich niepewności. Odchylenie standardowe dopasowania z reszt, s = ${s}, połączono kwadratowo z u_c każdego punktu i ponownie dopasowano krzywą z tymi wagami (C2.2-18b, C2.2-18c): χ²obs = ${chi}, co spełnia test. W niepewności rozszerzonej krzywej część pochodząca z s liczy się ze współczynnikiem t dla liczby stopni swobody ${nu}.`,
  fitResiduals: (s, nu) =>
    `Równe wagi; niepewność oszacowana z reszt: s = ${s}, liczba stopni swobody: ${nu} (GUM H.3).`,
  fitShared: (share) =>
    `Do ${share} % wariancji punktu pochodzi z wpływów wspólnych dla punktów; dopasowanie uogólnioną metodą najmniejszych kwadratów przyjmuje je jako w pełni skorelowane między punktami (EURAMET cg-18 v4.0 C2.2-3b), a każdy punkt waży według części, która jest tylko jego.`,
  toleranceHeading: "Tolerancja δ",
  endpointsHeading: "Granice y ± U",
  deltaBasis: {
    gum: "z u_c wyniku GUM",
    secondOrder: "z u oceny drugiego rzędu",
    monteCarlo: "z u(y) symulacji (u_c jest zerowa)",
  },
  endpointText: (end, direction, difference, state) =>
    `${end === "low" ? "Dolna" : "Górna"}: ${
      direction === "equal"
        ? "równa"
        : `${direction === "wider" ? "szersza" : "węższa"} o ${difference}`
    }, ${
      state === "within"
        ? "w granicach δ"
        : state === "beyond"
          ? "poza δ"
          : "nierozstrzygnięta przez losowania"
    }`,
  typeAQuantity: (symbol, readings, degreesOfFreedom, series) =>
    series === "observations"
      ? `${symbol} (odczyty: ${readings}, stopnie swobody: ${degreesOfFreedom})`
      : readings === "1"
        ? `${symbol} (odchylenie standardowe jednego odczytu, stopnie swobody: ${degreesOfFreedom})`
        : `${symbol} (odchylenie standardowe o stopniach swobody: ${degreesOfFreedom}, uśrednione z odczytów: ${readings})`,
  typeAExplained: (point, quantities, asNormal) =>
    `${point}: y ± U nie sięga przedziału Monte Carlo tylko przez ocenę typu A wielkości ${quantities}. Z tą samą niepewnością standardową podaną jako wejście normalne symulacja daje: ${asNormal}.`,
  typeAReading:
    "Ocenie typu A z niewielu odczytów JCGM 101:2008 (6.4.9) przypisuje przeskalowany i przesunięty rozkład t o n − 1 stopniach swobody: jego przedział 95 % jest znacznie szerszy niż przedział rozkładu normalnego o odchyleniu standardowym s/√n, a jego wariancja, (n − 1)/(n − 3)·s²/n, nie istnieje przy trzech odczytach lub mniej. GUM (4.2.3, G.4), EA-4/02 M:2022 i NIT-DICLA-021, reguły, według których ocenia akredytacja, przyjmują u = s/√n i przenoszą niewiele odczytów przez efektywne stopnie swobody i współczynnik rozszerzenia. Oba dokumenty różnią się tu z założenia, a świadectwo idzie za GUM. Więcej odczytów albo połączona powtarzalność z historii samego laboratorium o większej liczbie stopni swobody (GUM 4.2.4; EA-4/02 M:2022 3.2.2 b) zmniejszają różnicę.",
  typeAConfirmed: (by, at) =>
    `Tę różnicę potwierdzono przy zatwierdzeniu (${by}, ${at}).`,
  typeAUnconfirmed:
    "Nikt jeszcze nie potwierdził tej różnicy przy zatwierdzeniu; zatwierdzenie tego wymaga.",
  optimisticConfirmed: (by, at) =>
    `Przeczytanie tego optymistycznego wyniku, którego diagnostyka metody nie wymagała, potwierdzono przy zatwierdzeniu (${by}, ${at}).`,
  optimisticUnconfirmed:
    "Nikt jeszcze nie potwierdził tego optymistycznego wyniku przy zatwierdzeniu; zatwierdzenie tego wymaga, choć diagnostyka metody nie wymagała walidacji.",
  changesTitle:
    "6. Co zmieniło się od poprzedniej wersji (ISO/IEC 17025 7.2.2.2 i 7.11.2)",
  firstVersion: "To pierwsza wersja metody.",
  parentUnavailable: (version) =>
    `Poprzednia wersja (${version}) nie ma definicji, którą można ocenić.`,
  comparedWith: (version) =>
    `Scenariusze tej wersji oceniono także w wersji ${version}, tym samym silnikiem; podano tylko liczby, które się zmieniły.`,
  sameDefinition: "Znormalizowana definicja się nie zmieniła.",
  noChange: "Żaden wynik się nie zmienił.",
  before: "Poprzednia wersja",
  after: "Ta wersja",
  changedQuantities: {
    value: "wartość",
    u_c: "u_c",
    nu_eff: "ν_eff",
    k: "k",
    U: "U",
  },
  unevaluated: (scenario, reason) =>
    `Scenariusza ${scenario} nie udało się ocenić w poprzedniej wersji: ${reason}`,
  transitionsTitle: "7. Osoby i daty",
  action: "Działanie",
  person: "Osoba",
  date: "Data",
  actions: {
    create: "Utworzenie",
    new_version: "Nowa wersja",
    update: "Zmiana",
    request_approval: "Wniosek o zatwierdzenie",
    technical_review: "Przegląd techniczny",
    quality_approve: "Zatwierdzenie przez dział jakości",
    publish: "Publikacja",
    return_to_draft: "Powrót do projektu",
    archive: "Archiwizacja",
    monte_carlo_validation: "Walidacja metodą Monte Carlo",
    laboratory_validation: "Walidacja przez laboratorium",
  },
  laboratoryTitle:
    "8. Walidacja przez laboratorium i stwierdzenie przydatności (ISO/IEC 17025 7.2.2.4 b, d i e)",
  laboratoryMissing:
    "Laboratorium nie zapisało swojej walidacji tej wersji: zamierzonego zastosowania, wymagań, porównania z wybranym wynikiem odniesienia i stwierdzenia przydatności. Dopóki tego nie zrobi, ten zapis nie stwierdza przydatności metody do użycia.",
  intendedUse: "Zamierzone zastosowanie",
  requirements: "Wymagania",
  reference: "Wynik odniesienia i jego pochodzenie",
  comparisons: "Porównanie z odniesieniem",
  referenceValue: "Odniesienie",
  difference: "Różnica",
  normalizedError: "Eₙ",
  agrees: "|Eₙ| ≤ 1",
  statement: "Stwierdzenie przydatności",
  recordedBy: (by, at) => `Zapisał(a) ${by}, ${at}.`,
  footer: (version) =>
    `Wygenerowano z przechowywanego dowodu wersji ${version}; wygenerowany ponownie daje ten sam dokument.`,
};
