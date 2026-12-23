import type { CertificateMessages } from "./pt-BR.js";

export const it: CertificateMessages = {
  documentTitle: "Certificato di taratura",
  htmlTitle: "Certificato di taratura {number}",
  endOfCertificate: "Fine del certificato",
  runningHeaderAccredited:
    "Laboratorio di taratura accreditato dalla Cgcre secondo la ABNT NBR ISO/IEC 17025, con il numero {number}",
  runningHeaderAccreditedBody:
    "Laboratorio di taratura accreditato secondo la {standard} dall’organismo di accreditamento {body}, con il numero {number}",
  runningHeaderAccreditedUnnamedBody:
    "Laboratorio di taratura accreditato secondo la {standard}, con il numero {number}",
  runningFooterPage: "Pagina {page} di {pages}",

  sectionCustomer: "Cliente",
  fieldCustomerName: "Ragione sociale",
  fieldTaxId: "Identificativo fiscale",
  fieldAddress: "Indirizzo",

  sectionItem: "Oggetto della taratura",
  fieldDescription: "Descrizione",
  fieldManufacturer: "Costruttore",
  fieldModel: "Modello",
  fieldSerialNumber: "Matricola",
  fieldTag: "Identificazione",
  fieldCapacity: "Portata",
  fieldDivision: "Divisione",
  fieldInmetroRegistration: "Registrazione Inmetro",
  fieldConditionOnReceipt: "Stato al ricevimento",
  fieldAccessories: "Accessori",

  sectionDatesAndPlace: "Date e luogo",
  fieldReceivedAt: "Ricevimento",
  fieldPerformedAt: "Taratura",
  fieldIssuedAt: "Emissione",
  fieldCalibratingBody: "Laboratorio di taratura",
  fieldCalibratingBodyTaxId: "CNPJ del laboratorio",
  fieldCalibratingBodyIdentifier: "{label} del laboratorio",
  fieldCalibratingBodyAddress: "Indirizzo del laboratorio",
  fieldLocation: "Luogo",
  placeAndDate: "{place}, {date}",

  sectionMethod: "Metodo",
  fieldMethod: "Metodo",
  fieldProcedure: "Procedura",
  fieldVersion: "Versione",
  fieldReferences: "Riferimenti",

  sectionEnvironment: "Condizioni ambientali",
  fieldTemperature: "Temperatura",
  fieldHumidity: "Umidità relativa",
  fieldPressure: "Pressione",
  environmentOutOfLimits: "Condizioni fuori dai limiti — giustificazione",

  sectionStandards: "Campioni e riferibilità",
  columnStandard: "Campione",
  columnStandardCertificate: "Certificato",
  columnTraceability: "Riferibilità",
  columnValidUntil: "Valido fino al",
  traceabilityVerified:
    "Le misure eseguite sono metrologicamente riferibili al Sistema internazionale di unità (SI) mediante i campioni elencati in questo certificato, tarati da laboratori accreditati: {laboratories}.",
  traceabilityProvider: "{name} (accreditamento {number})",

  verificationLabel: "Verifica di autenticità",
  verificationHint:
    "Controlla la validità e il contenuto di questo certificato, e confronta il file ricevuto con quello emesso dal laboratorio, all’indirizzo:",

  resultsTableBefore: "Risultati prima della regolazione",
  resultsTableAfter: "Risultati dopo la regolazione",
  resultsTableSingle: "Risultati della taratura",
  columnPoint: "Punto",
  columnReferenceValue: "Valore convenzionale",
  columnIndication: "Indicazione",
  columnError: "Errore",
  columnMeasuredValue: "Valore misurato",
  pointFallback: "Punto {n}",

  sectionRepeatability: "Ripetibilità",
  columnCondition: "Condizione",
  columnReadingPrefix: "Lettura ",
  columnRepeatability: "Ripetibilità",
  conditionFallback: "Condizione {n}",
  sectionEccentricity: "Eccentricità",
  columnPosition: "Posizione",
  columnBeforeAdjustment: "Prima della regolazione",
  columnAfterAdjustment: "Dopo la regolazione",
  maxEccentricityPrefix: "Massimo scostamento di eccentricità: ",
  columnEccentricityDifference: "Differenza dal centro (ΔI_ecc)",
  columnFitParameter: "Parametro",
  columnFitValue: "Valore",
  columnFitStandardUncertainty: "Incertezza tipo",
  columnFitApproximated: "Valore approssimato",
  curveFitStated:
    "L’approssimazione {equation}, adattata con i minimi quadrati ai {count} punti di taratura, pesati con le loro incertezze tipo, vale per {x} da {low} a {high}.",
  curveFitResiduals:
    "L’approssimazione {equation}, adattata con i minimi quadrati ai {count} punti di taratura, con l’incertezza stimata dalla dispersione dei punti attorno alla curva ({dof} gradi di libertà), vale per {x} da {low} a {high}.",
  curveFitCoverage:
    "L’incertezza estesa del valore approssimato in ciascun punto è U = k·u, con k = {k}, per una probabilità di copertura di circa il {percent} %; non include l’incertezza della lettura in cui l’approssimazione è usata.",
  curveFitShared:
    "I punti di taratura condividono {quantities}, che rappresentano fino al {share} % della varianza di un punto; l’adattamento prende questa parte come completamente correlata tra i punti, e le incertezze dell’approssimazione la comprendono per intero.",
  curveFitScatter:
    "I punti si disperdono attorno all’approssimazione più di quanto spieghino le loro incertezze tipo; lo scarto tipo di questa dispersione, s = {s}, è stato quindi combinato in quadratura con l’incertezza tipo di ciascun punto, e l’approssimazione è stata adattata di nuovo con le incertezze risultanti. Nell’incertezza estesa, la parte che viene da questa dispersione conta con il fattore della distribuzione t per {dof} gradi di libertà.",
  eccentricityDiagramLabel: "Posizione dell’indicatore",
  positionFallback: "Posizione {n}",

  sectionUncertainty: "Incertezza di misura",
  coverageProbabilityApproximate:
    "una probabilità di copertura di circa il {percent} %",
  coverageProbabilityPerPoint:
    "una probabilità di copertura registrata per ciascun punto nel calcolo",
  coveragePerPointStudent:
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k, indicato per ciascun punto nella tabella dei risultati, che per una distribuzione t con i gradi di libertà effettivi ν(eff) indicati nella tabella dei risultati corrisponde a {probability}.",
  coveragePerPointNormal:
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k, indicato per ciascun punto nella tabella dei risultati, che per una distribuzione normale corrisponde a {probability}.",
  coverageInfiniteDof:
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k = {k}, con ν(eff) = ∞ gradi di libertà effettivi, che per una distribuzione normale corrisponde a {probability}.",
  coverageStudentDof:
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k = {k}, che per una distribuzione t con ν(eff) = {dof} gradi di libertà effettivi corrisponde a {probability}.",
  coverageStudentDofAbove:
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k = {k}, che per una distribuzione t con più di {cap} gradi di libertà effettivi (ν(eff) > {cap}) corrisponde a {probability}.",
  coverageStudentPerPointDof:
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k = {k}, che per una distribuzione t con i gradi di libertà effettivi ν(eff) indicati per ciascun punto nella tabella dei risultati corrisponde a {probability}.",
  coverageFactorStated:
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k = {k}, in modo che la probabilità di copertura corrisponda a circa il {percent} %.",
  coverageFactorPerPoint:
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k, indicato per ciascun punto nella tabella dei risultati, in modo che la probabilità di copertura corrisponda a circa il {percent} %.",
  coverageDominantDistribution:
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k = {k}, che è stato ricavato dalla distribuzione {distribution} del contributo che domina l’incertezza composta, insieme agli altri contributi, per {probability}.",
  coverageDominantPerPoint:
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k, indicato per ciascun punto nella tabella dei risultati, che, nei punti in cui un contributo rettangolare, triangolare o a U domina l’incertezza composta, è stato ricavato dalla distribuzione di quel contributo insieme agli altri contributi e, negli altri punti, da una distribuzione t con i gradi di libertà effettivi ν(eff) indicati nella tabella dei risultati, per {probability}.",
  coverageDominantKeptStudent:
    "Dove un contributo con distribuzione {distribution} domina l’incertezza composta, il fattore della distribuzione t è maggiore di quello di quella distribuzione, e la probabilità di copertura dell’intervallo è maggiore di circa il {percent} %.",
  distributionRectangular: "rettangolare",
  distributionTriangular: "triangolare",
  distributionUShaped: "a U",
  coverageEvaluationGuide:
    "L’incertezza tipo di misura è stata determinata in conformità alla pubblicazione EA-4/02.",
  coverageStatementForTable: "{table}: {statement}",

  sectionMethodDeviations: "Scostamenti dal metodo",
  sectionConformity: "Dichiarazione di conformità",
  fieldConformityVerdict: "Esito",
  fieldConformityAppliesTo: "Si applica a",
  fieldConformitySpecification: "Specifica",
  fieldConformityDecisionRule: "Regola decisionale",
  fieldConformanceProbability: "Probabilità di conformità",
  conformityVerdictAll: "Conforme in tutti i punti",
  conformityOutcomePass: "Conforme",
  conformityOutcomeConditionalPass: "Conforme condizionato",
  conformityOutcomeConditionalFail: "Non conforme condizionato",
  conformityOutcomeFail: "Non conforme",
  conformityOutcomeUndetermined: "Non determinato",
  conformityOutcomeAt: "{outcome} nei punti {points}",
  conformityListSeparator: "; ",
  conformityAppliesTo: "{result} ({table}), nei punti {points}",
  conformityRuleSimple:
    "Accettazione semplice (ILAC-G8:09/2019, 4.2.1; JCGM 106:2012, 8.2): un risultato è conforme quando il valore misurato è nell’intervallo di tolleranza, limiti compresi.",
  conformityRuleGuardedAcceptance:
    "Accettazione con banda di guardia w = {multiplier} × U (ILAC-G8:09/2019, 4.2.2; JCGM 106:2012, 8.3.2): un risultato è conforme quando il valore misurato è nell’intervallo di tolleranza e ad almeno w da ciascun limite.",
  conformityRuleGuardedRejection:
    "Rifiuto con banda di guardia w = {multiplier} × U (JCGM 106:2012, 8.3.3): un risultato non è conforme quando il valore misurato è fuori dall’intervallo di tolleranza di più di w.",
  conformityRuleNonBinary:
    "Regola non binaria con banda di guardia w = {multiplier} × U (ILAC-G8:09/2019, 4.2.3): conforme quando il valore misurato è nell’intervallo di tolleranza e ad almeno w da ciascun limite; conforme condizionato quando è nell’intervallo a meno di w da un limite; non conforme condizionato quando è fuori dall’intervallo di non più di w; non conforme quando è fuori di più di w.",
  conformityRuleCustomerAgreed:
    "Il moltiplicatore della banda di guardia è stato concordato con il cliente.",
  conformityRiskFalseAccept:
    "In nessun punto la probabilità che un elemento accettato non sia conforme supera il {bound} %, il limite che la ILAC-G8:09/2019 (tabella 1) associa a questa banda di guardia; la probabilità è stata calcolata in ciascun punto accettato, con la distribuzione del suo risultato e contando ciascun limite di tolleranza.",
  conformityRiskFalseReject:
    "In nessun punto la probabilità che un elemento rifiutato sia conforme supera il {bound} %, il limite che la ILAC-G8:09/2019 (tabella 1) associa a questa banda di guardia; la probabilità è stata calcolata in ciascun punto rifiutato, con la distribuzione del suo risultato e contando ciascun limite di tolleranza.",
  conformityRiskNotClaimed:
    "Il limite di rischio che la ILAC-G8:09/2019 (tabella 1) associa a questa banda di guardia presuppone un solo limite di tolleranza e una distribuzione normale dei risultati di misura; il rischio calcolato in ciascun punto, con la distribuzione del suo risultato e contando ciascun limite di tolleranza, non resta entro tale limite in tutti i punti di questo certificato; per questo si dichiara la probabilità di conformità di ciascun punto.",
  conformanceProbabilityAt: "{point}: {percent} %",
  conformanceProbabilityBasis:
    "È la probabilità che il valore del misurando sia nell’intervallo di tolleranza (JCGM 106:2012, 7.1), calcolata con la distribuzione di ciascun risultato: la distribuzione t ai gradi di libertà a cui è stato preso il fattore di copertura, o la distribuzione del contributo che domina l’incertezza tipo composta (EA-4/02 M:2022, S9.14).",
  sectionObservations: "Note",

  supersedes: "Il presente certificato sostituisce il certificato {original}.",
  supersedesWithReason:
    "Il presente certificato sostituisce il certificato {original} ({reason}).",

  declarationResultsScope:
    "I risultati si riferiscono esclusivamente all’oggetto tarato, nello stato e nelle condizioni in cui è stato ricevuto.",
  declarationReproduction:
    "Il presente certificato non può essere riprodotto se non integralmente. La riproduzione parziale richiede l’autorizzazione scritta del laboratorio.",
  declarationLegalMetrology:
    "Il presente certificato non sostituisce la verificazione periodica, non ha validità ai fini della metrologia legale e non autorizza l’uso dello strumento nei rapporti con i consumatori.",
  prescribedTranslation: "Traduzione: {text}",
  declarationCgcreIlacMra:
    "La Cgcre è firmataria dell’Accordo di mutuo riconoscimento dell’ILAC (ILAC MRA).",
  declarationNotAccredited:
    "I risultati del presente certificato non sono coperti dall’accreditamento Cgcre/Inmetro.",
  declarationNotCoveredBody:
    "I risultati del presente certificato non sono coperti dall’accreditamento del laboratorio ({body}).",
  declarationNotCovered:
    "I risultati del presente certificato non sono coperti dall’accreditamento del laboratorio.",
  declarationOutsideScope:
    "Il presente certificato è emesso al di fuori dello scopo di accreditamento del laboratorio.",
  outsideScopePointsNote:
    "I punti contrassegnati con * sono al di fuori dello scopo di accreditamento del laboratorio.",
  accreditationMarkNumberLabel: "Accreditamento n.",

  provenanceEngine: "motore {version}",
  provenanceMethod: "metodo {fingerprint}",
  provenanceResult: "risultato {fingerprint}",
  provenanceModule: "modulo SHA-256 {sha256}",
  provenanceModuleUnverified: "modulo SHA-256 {sha256} (non verificato)",
};
