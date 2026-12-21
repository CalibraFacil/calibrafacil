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
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k = {k}, che è stato ricavato dalla distribuzione {distribution} del contributo che domina l’incertezza composta, per {probability}.",
  coverageDominantPerPoint:
    "L’incertezza di misura riportata è l’incertezza estesa, ottenuta moltiplicando l’incertezza tipo composta per il fattore di copertura k, indicato per ciascun punto nella tabella dei risultati, che, nei punti in cui un contributo rettangolare, triangolare o a U domina l’incertezza composta, è stato ricavato dalla distribuzione di quel contributo e, negli altri, da una distribuzione t con i gradi di libertà effettivi ν(eff) indicati nella tabella dei risultati, per {probability}.",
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
