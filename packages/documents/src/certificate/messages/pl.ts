import type { CertificateMessages } from "./pt-BR.js";

export const pl: CertificateMessages = {
  documentTitle: "Świadectwo wzorcowania",
  htmlTitle: "Świadectwo wzorcowania {number}",
  endOfCertificate: "Koniec świadectwa",
  runningHeaderAccredited:
    "Laboratorium wzorcujące akredytowane przez Cgcre zgodnie z ABNT NBR ISO/IEC 17025, numer akredytacji {number}",
  runningHeaderAccreditedBody:
    "Laboratorium wzorcujące akredytowane zgodnie z {standard} przez jednostkę akredytującą {body}, numer akredytacji {number}",
  runningHeaderAccreditedUnnamedBody:
    "Laboratorium wzorcujące akredytowane zgodnie z {standard}, numer akredytacji {number}",
  runningFooterPage: "Strona {page} z {pages}",

  sectionCustomer: "Zleceniodawca",
  fieldCustomerName: "Nazwa firmy",
  fieldTaxId: "Numer identyfikacji podatkowej",
  fieldAddress: "Adres",

  sectionItem: "Przedmiot wzorcowania",
  fieldDescription: "Opis",
  fieldManufacturer: "Producent",
  fieldModel: "Typ",
  fieldSerialNumber: "Numer fabryczny",
  fieldTag: "Oznaczenie",
  fieldCapacity: "Obciążenie maksymalne",
  fieldDivision: "Działka elementarna",
  fieldInmetroRegistration: "Rejestracja Inmetro",
  fieldConditionOnReceipt: "Stan przy przyjęciu",
  fieldAccessories: "Wyposażenie dodatkowe",

  sectionDatesAndPlace: "Daty i miejsce",
  fieldReceivedAt: "Przyjęcie",
  fieldPerformedAt: "Wzorcowanie",
  fieldIssuedAt: "Wydanie",
  fieldCalibratingBody: "Laboratorium wzorcujące",
  fieldCalibratingBodyTaxId: "CNPJ laboratorium",
  fieldCalibratingBodyIdentifier: "{label} laboratorium",
  fieldCalibratingBodyAddress: "Adres laboratorium",
  fieldLocation: "Miejsce",
  placeAndDate: "{place}, {date}",

  sectionMethod: "Metoda",
  fieldMethod: "Metoda",
  fieldProcedure: "Procedura",
  fieldVersion: "Wersja",
  fieldReferences: "Dokumenty odniesienia",

  sectionEnvironment: "Warunki środowiskowe",
  fieldTemperature: "Temperatura",
  fieldHumidity: "Wilgotność względna",
  fieldPressure: "Ciśnienie",
  environmentOutOfLimits: "Warunki poza granicami — uzasadnienie",

  sectionStandards: "Wzorce i spójność pomiarowa",
  columnStandard: "Wzorzec",
  columnStandardCertificate: "Świadectwo",
  columnTraceability: "Spójność pomiarowa",
  columnValidUntil: "Ważne do",
  traceabilityVerified:
    "Wykonane pomiary mają spójność pomiarową z Międzynarodowym Układem Jednostek Miar (SI) poprzez wzorce wymienione w niniejszym świadectwie, wzorcowane przez akredytowane laboratoria: {laboratories}.",
  traceabilityProvider: "{name} (akredytacja {number})",

  verificationLabel: "Weryfikacja autentyczności",
  verificationHint:
    "Ważność i treść niniejszego świadectwa oraz zgodność otrzymanego pliku z plikiem wydanym przez laboratorium można zweryfikować pod adresem:",

  resultsTableBefore: "Wyniki przed adiustacją",
  resultsTableAfter: "Wyniki po adiustacji",
  resultsTableSingle: "Wyniki wzorcowania",
  columnPoint: "Punkt",
  columnReferenceValue: "Wartość umowna",
  columnIndication: "Wskazanie",
  columnError: "Błąd pomiaru",
  columnMeasuredValue: "Wartość zmierzona",
  pointFallback: "Punkt {n}",

  sectionRepeatability: "Powtarzalność",
  columnCondition: "Warunek",
  columnReadingPrefix: "Odczyt ",
  columnRepeatability: "Powtarzalność",
  conditionFallback: "Warunek {n}",
  sectionEccentricity: "Obciążenie mimośrodowe",
  columnPosition: "Położenie",
  columnBeforeAdjustment: "Przed adiustacją",
  columnAfterAdjustment: "Po adiustacji",
  maxEccentricityPrefix: "Największy błąd mimośrodowości: ",
  columnEccentricityDifference: "Różnica względem środka (ΔI_ecc)",
  columnFitParameter: "Parametr",
  columnFitValue: "Wartość",
  columnFitStandardUncertainty: "Niepewność standardowa",
  columnFitApproximated: "Wartość przybliżona",
  curveFitStated:
    "Przybliżenie {equation}, dopasowane metodą najmniejszych kwadratów do {count} punktów wzorcowania, z wagami według ich niepewności standardowych, obowiązuje dla {x} od {low} do {high}.",
  curveFitResiduals:
    "Przybliżenie {equation}, dopasowane metodą najmniejszych kwadratów do {count} punktów wzorcowania, z niepewnością oszacowaną z rozrzutu punktów wokół krzywej (liczba stopni swobody: {dof}), obowiązuje dla {x} od {low} do {high}.",
  curveFitCoverage:
    "Niepewność rozszerzona wartości przybliżonej w każdym punkcie wynosi U = k·u, przy k = {k}, dla prawdopodobieństwa rozszerzenia około {percent} %; nie obejmuje niepewności odczytu, przy którym przybliżenie jest stosowane.",
  curveFitShared:
    "Punkty wzorcowania mają wspólne {quantities}, które stanowią do {share} % wariancji punktu; dopasowanie przyjmuje tę część jako w pełni skorelowaną między punktami, a niepewności przybliżenia obejmują ją w całości.",
  curveFitScatter:
    "Punkty rozpraszają się wokół przybliżenia bardziej, niż wyjaśniają to ich niepewności standardowe; odchylenie standardowe tego rozrzutu, s = {s}, połączono więc kwadratowo z niepewnością standardową każdego punktu, a przybliżenie dopasowano ponownie z otrzymanymi niepewnościami. W niepewności rozszerzonej część pochodząca z tego rozrzutu liczy się ze współczynnikiem rozkładu t dla liczby stopni swobody {dof}.",
  eccentricityDiagramLabel: "Położenie urządzenia wskazującego",
  positionFallback: "Położenie {n}",

  sectionUncertainty: "Niepewność pomiaru",
  coverageProbabilityApproximate:
    "prawdopodobieństwu rozszerzenia wynoszącemu około {percent} %",
  coverageProbabilityPerPoint:
    "prawdopodobieństwu rozszerzenia zapisanemu w obliczeniach dla każdego punktu",
  coveragePerPointStudent:
    "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie niepewności standardowej złożonej przez współczynnik rozszerzenia k podany dla każdego punktu w tabeli wyników, który dla rozkładu t z efektywną liczbą stopni swobody ν(eff) podaną w tabeli wyników odpowiada {probability}.",
  coveragePerPointNormal:
    "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie niepewności standardowej złożonej przez współczynnik rozszerzenia k podany dla każdego punktu w tabeli wyników, który dla rozkładu normalnego odpowiada {probability}.",
  coverageInfiniteDof:
    "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie niepewności standardowej złożonej przez współczynnik rozszerzenia k = {k} przy efektywnej liczbie stopni swobody ν(eff) = ∞, który dla rozkładu normalnego odpowiada {probability}.",
  coverageStudentDof:
    "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie niepewności standardowej złożonej przez współczynnik rozszerzenia k = {k}, który dla rozkładu t z efektywną liczbą stopni swobody ν(eff) = {dof} odpowiada {probability}.",
  coverageStudentDofAbove:
    "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie niepewności standardowej złożonej przez współczynnik rozszerzenia k = {k}, który dla rozkładu t z efektywną liczbą stopni swobody większą niż {cap} (ν(eff) > {cap}) odpowiada {probability}.",
  coverageStudentPerPointDof:
    "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie niepewności standardowej złożonej przez współczynnik rozszerzenia k = {k}, który dla rozkładu t z efektywną liczbą stopni swobody ν(eff) podaną dla każdego punktu w tabeli wyników odpowiada {probability}.",
  coverageFactorStated:
    "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie niepewności standardowej złożonej przez współczynnik rozszerzenia k = {k}, tak że prawdopodobieństwo rozszerzenia wynosi około {percent} %.",
  coverageFactorPerPoint:
    "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie niepewności standardowej złożonej przez współczynnik rozszerzenia k podany dla każdego punktu w tabeli wyników, tak że prawdopodobieństwo rozszerzenia wynosi około {percent} %.",
  coverageDominantDistribution:
    "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie niepewności standardowej złożonej przez współczynnik rozszerzenia k = {k}, który wyznaczono z rozkładu {distribution} udziału dominującego w niepewności złożonej, łącznie z pozostałymi udziałami, dla {probability}.",
  coverageDominantPerPoint:
    "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie niepewności standardowej złożonej przez współczynnik rozszerzenia k podany dla każdego punktu w tabeli wyników, który w punktach, w których udział prostokątny, trójkątny lub w kształcie litery U dominuje w niepewności złożonej, wyznaczono z rozkładu tego udziału łącznie z pozostałymi udziałami, a w pozostałych punktach z rozkładu t z efektywną liczbą stopni swobody ν(eff) podaną w tabeli wyników, dla {probability}.",
  coverageDominantKeptStudent:
    "Tam, gdzie w niepewności złożonej dominuje udział o rozkładzie {distribution}, współczynnik rozkładu t jest większy niż współczynnik tego rozkładu, a prawdopodobieństwo rozszerzenia przedziału jest większe niż około {percent} %.",
  distributionRectangular: "prostokątnym",
  distributionTriangular: "trójkątnym",
  distributionUShaped: "w kształcie litery U",
  coverageEvaluationGuide:
    "Niepewność standardową pomiaru wyznaczono zgodnie z publikacją EA-4/02.",
  coverageStatementForTable: "{table}: {statement}",

  sectionMethodDeviations: "Odstępstwa od metody",
  sectionConformity: "Stwierdzenie zgodności",
  fieldConformityVerdict: "Wynik",
  fieldConformityAppliesTo: "Dotyczy",
  fieldConformitySpecification: "Specyfikacja",
  fieldConformityDecisionRule: "Zasada podejmowania decyzji",
  fieldConformanceProbability: "Prawdopodobieństwo zgodności",
  conformityVerdictAll: "Zgodny we wszystkich punktach",
  conformityOutcomePass: "Zgodny",
  conformityOutcomeConditionalPass: "Warunkowo zgodny",
  conformityOutcomeConditionalFail: "Warunkowo niezgodny",
  conformityOutcomeFail: "Niezgodny",
  conformityOutcomeUndetermined: "Nieokreślony",
  conformityOutcomeAt: "{outcome} w punktach {points}",
  conformityListSeparator: "; ",
  conformityAppliesTo: "{result} ({table}), w punktach {points}",
  conformityRuleSimple:
    "Prosta akceptacja (ILAC-G8:09/2019, 4.2.1; JCGM 106:2012, 8.2): wynik jest zgodny, gdy wartość zmierzona leży w przedziale tolerancji, łącznie z granicami.",
  conformityRuleGuardedAcceptance:
    "Akceptacja z pasmem ochronnym w = {multiplier} × U (ILAC-G8:09/2019, 4.2.2; JCGM 106:2012, 8.3.2): wynik jest zgodny, gdy wartość zmierzona leży w przedziale tolerancji i co najmniej w od każdej granicy.",
  conformityRuleGuardedRejection:
    "Odrzucenie z pasmem ochronnym w = {multiplier} × U (JCGM 106:2012, 8.3.3): wynik jest niezgodny, gdy wartość zmierzona leży poza przedziałem tolerancji o więcej niż w.",
  conformityRuleNonBinary:
    "Reguła niebinarna z pasmem ochronnym w = {multiplier} × U (ILAC-G8:09/2019, 4.2.3): zgodny, gdy wartość zmierzona leży w przedziale tolerancji i co najmniej w od każdej granicy; warunkowo zgodny, gdy leży w przedziale bliżej niż w od granicy; warunkowo niezgodny, gdy leży poza przedziałem o co najwyżej w; niezgodny, gdy leży poza nim o więcej niż w.",
  conformityRuleCustomerAgreed:
    "Mnożnik pasma ochronnego uzgodniono z klientem.",
  conformityRiskFalseAccept:
    "W żadnym punkcie prawdopodobieństwo, że przyjęty obiekt jest niezgodny, nie przekracza {bound} %, granicy, którą ILAC-G8:09/2019 (tabela 1) przypisuje temu pasmu ochronnemu; prawdopodobieństwo obliczono w każdym przyjętym punkcie przy rozkładzie jego wyniku, z uwzględnieniem każdej granicy tolerancji.",
  conformityRiskFalseReject:
    "W żadnym punkcie prawdopodobieństwo, że odrzucony obiekt jest zgodny, nie przekracza {bound} %, granicy, którą ILAC-G8:09/2019 (tabela 1) przypisuje temu pasmu ochronnemu; prawdopodobieństwo obliczono w każdym odrzuconym punkcie przy rozkładzie jego wyniku, z uwzględnieniem każdej granicy tolerancji.",
  conformityRiskNotClaimed:
    "Granica ryzyka, którą ILAC-G8:09/2019 (tabela 1) przypisuje temu pasmu ochronnemu, zakłada jedną granicę tolerancji i rozkład normalny wyników pomiaru; ryzyko obliczone w każdym punkcie przy rozkładzie jego wyniku, z uwzględnieniem każdej granicy tolerancji, nie mieści się w tej granicy we wszystkich punktach tego świadectwa; dlatego podaje się prawdopodobieństwo zgodności każdego punktu.",
  conformanceProbabilityAt: "{point}: {percent} %",
  conformanceProbabilityBasis:
    "Jest to prawdopodobieństwo, że wartość wielkości mierzonej leży w przedziale tolerancji (JCGM 106:2012, 7.1), obliczone przy rozkładzie każdego wyniku: rozkładzie t przy liczbie stopni swobody, przy której wyznaczono współczynnik rozszerzenia, lub rozkładzie składowej dominującej w niepewności standardowej złożonej (EA-4/02 M:2022, S9.14).",
  sectionObservations: "Uwagi",

  supersedes: "Niniejsze świadectwo zastępuje świadectwo {original}.",
  supersedesWithReason:
    "Niniejsze świadectwo zastępuje świadectwo {original} ({reason}).",

  declarationResultsScope:
    "Wyniki odnoszą się wyłącznie do wzorcowanego przedmiotu, w stanie i w warunkach, w jakich został przyjęty.",
  declarationReproduction:
    "Niniejsze świadectwo może być kopiowane wyłącznie w całości. Kopiowanie fragmentów wymaga pisemnej zgody laboratorium.",
  declarationLegalMetrology:
    "Niniejsze świadectwo nie zastępuje legalizacji, nie ma mocy w zakresie metrologii prawnej i nie uprawnia do stosowania przyrządu w obrocie z konsumentami.",
  prescribedTranslation: "Tłumaczenie: {text}",
  declarationCgcreIlacMra:
    "Cgcre jest sygnatariuszem Porozumienia ILAC o wzajemnym uznawaniu (ILAC MRA).",
  declarationNotAccredited:
    "Wyniki zawarte w niniejszym świadectwie nie są objęte akredytacją Cgcre/Inmetro.",
  declarationNotCoveredBody:
    "Wyniki zawarte w niniejszym świadectwie nie są objęte akredytacją laboratorium ({body}).",
  declarationNotCovered:
    "Wyniki zawarte w niniejszym świadectwie nie są objęte akredytacją laboratorium.",
  declarationOutsideScope:
    "Niniejsze świadectwo wydano poza zakresem akredytacji laboratorium.",
  outsideScopePointsNote:
    "Punkty oznaczone * znajdują się poza zakresem akredytacji laboratorium.",
  accreditationMarkNumberLabel: "Nr akredytacji",

  provenanceEngine: "silnik {version}",
  provenanceMethod: "metoda {fingerprint}",
  provenanceResult: "wynik {fingerprint}",
  provenanceModule: "moduł SHA-256 {sha256}",
  provenanceModuleUnverified: "moduł SHA-256 {sha256} (niezweryfikowany)",
};
