import type { CertificateMessages } from "./pt-BR.js";

export const frFR: CertificateMessages = {
  documentTitle: "Certificat d’étalonnage",
  htmlTitle: "Certificat d’étalonnage {number}",
  endOfCertificate: "Fin du certificat",
  runningHeaderAccredited:
    "Laboratoire d’étalonnage accrédité par la Cgcre selon la norme ABNT NBR ISO/IEC 17025, sous le numéro {number}",
  runningHeaderAccreditedBody:
    "Laboratoire d’étalonnage accrédité selon la norme {standard} par l’organisme d’accréditation {body}, sous le numéro {number}",
  runningHeaderAccreditedUnnamedBody:
    "Laboratoire d’étalonnage accrédité selon la norme {standard}, sous le numéro {number}",
  runningFooterPage: "Page {page} sur {pages}",

  sectionCustomer: "Client",
  fieldCustomerName: "Raison sociale",
  fieldTaxId: "Identifiant fiscal",
  fieldAddress: "Adresse",

  sectionItem: "Objet étalonné",
  fieldDescription: "Désignation",
  fieldManufacturer: "Fabricant",
  fieldModel: "Modèle",
  fieldSerialNumber: "Numéro de série",
  fieldTag: "Identification",
  fieldCapacity: "Portée maximale",
  fieldDivision: "Échelon",
  fieldInmetroRegistration: "Enregistrement Inmetro",
  fieldConditionOnReceipt: "État à réception",
  fieldAccessories: "Accessoires",

  sectionDatesAndPlace: "Dates et lieu",
  fieldReceivedAt: "Réception",
  fieldPerformedAt: "Étalonnage",
  fieldIssuedAt: "Émission",
  fieldCalibratingBody: "Laboratoire d’étalonnage",
  fieldCalibratingBodyTaxId: "CNPJ du laboratoire",
  fieldCalibratingBodyIdentifier: "{label} du laboratoire",
  fieldCalibratingBodyAddress: "Adresse du laboratoire",
  fieldLocation: "Lieu",
  placeAndDate: "{place}, le {date}",

  sectionMethod: "Méthode",
  fieldMethod: "Méthode",
  fieldProcedure: "Procédure",
  fieldVersion: "Version",
  fieldReferences: "Références",

  sectionEnvironment: "Conditions ambiantes",
  fieldTemperature: "Température",
  fieldHumidity: "Humidité relative",
  fieldPressure: "Pression",
  environmentOutOfLimits: "Conditions hors limites — justification",

  sectionStandards: "Étalons et traçabilité",
  columnStandard: "Étalon",
  columnStandardCertificate: "Certificat",
  columnTraceability: "Traçabilité",
  columnValidUntil: "Valide jusqu’au",
  traceabilityVerified:
    "Les mesures effectuées sont métrologiquement traçables au Système international d’unités (SI) par l’intermédiaire des étalons énumérés dans ce certificat, étalonnés par des laboratoires accrédités : {laboratories}.",
  traceabilityProvider: "{name} (accréditation {number})",

  verificationLabel: "Vérification d’authenticité",
  verificationHint:
    "Vérifiez la validité et le contenu de ce certificat, et comparez le fichier reçu avec celui émis par le laboratoire, à l’adresse :",

  resultsTableBefore: "Résultats avant ajustage",
  resultsTableAfter: "Résultats après ajustage",
  resultsTableSingle: "Résultats de l’étalonnage",
  columnPoint: "Point",
  columnReferenceValue: "Valeur conventionnelle",
  columnIndication: "Indication",
  columnError: "Erreur",
  columnMeasuredValue: "Valeur mesurée",
  pointFallback: "Point {n}",

  sectionRepeatability: "Répétabilité",
  columnCondition: "Condition",
  columnReadingPrefix: "Lecture ",
  columnRepeatability: "Répétabilité",
  conditionFallback: "Condition {n}",
  sectionEccentricity: "Excentration",
  columnPosition: "Position",
  columnBeforeAdjustment: "Avant ajustage",
  columnAfterAdjustment: "Après ajustage",
  maxEccentricityPrefix: "Plus grand écart d’excentration : ",
  eccentricityDiagramLabel: "Position de l’indicateur",
  positionFallback: "Position {n}",

  sectionUncertainty: "Incertitude de mesure",
  coverageProbabilityApproximate:
    "une probabilité de couverture d’environ {percent} %",
  coverageProbabilityPerPoint:
    "une probabilité de couverture enregistrée pour chaque point dans le calcul",
  coveragePerPointStudent:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k, indiqué pour chaque point dans le tableau des résultats, qui, pour une loi de Student avec les degrés de liberté effectifs ν(eff) indiqués dans le tableau des résultats, correspond à {probability}.",
  coveragePerPointNormal:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k, indiqué pour chaque point dans le tableau des résultats, qui, pour une loi normale, correspond à {probability}.",
  coverageInfiniteDof:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k = {k}, avec ν(eff) = ∞ degrés de liberté effectifs, qui, pour une loi normale, correspond à {probability}.",
  coverageStudentDof:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k = {k}, qui, pour une loi de Student à ν(eff) = {dof} degrés de liberté effectifs, correspond à {probability}.",
  coverageStudentDofAbove:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k = {k}, qui, pour une loi de Student à plus de {cap} degrés de liberté effectifs (ν(eff) > {cap}), correspond à {probability}.",
  coverageStudentPerPointDof:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k = {k}, qui, pour une loi de Student avec les degrés de liberté effectifs ν(eff) indiqués pour chaque point dans le tableau des résultats, correspond à {probability}.",
  coverageFactorStated:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k = {k}, de sorte que la probabilité de couverture corresponde à environ {percent} %.",
  coverageFactorPerPoint:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k, indiqué pour chaque point dans le tableau des résultats, de sorte que la probabilité de couverture corresponde à environ {percent} %.",
  coverageDominantDistribution:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k = {k}, qui a été déduit de la loi {distribution} de la contribution qui domine l’incertitude composée, pour {probability}.",
  coverageDominantPerPoint:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k, indiqué pour chaque point dans le tableau des résultats, qui, aux points où une contribution rectangulaire, triangulaire ou en U domine l’incertitude composée, a été déduit de la loi de cette contribution et, aux autres, d’une loi de Student avec les degrés de liberté effectifs ν(eff) indiqués dans le tableau des résultats, pour {probability}.",
  coverageDominantKeptStudent:
    "Là où une contribution de loi {distribution} domine l’incertitude composée, le facteur de la loi de Student est plus grand que celui de cette loi, et la probabilité de couverture de l’intervalle est supérieure à environ {percent} %.",
  distributionRectangular: "rectangulaire",
  distributionTriangular: "triangulaire",
  distributionUShaped: "en U",
  coverageEvaluationGuide:
    "L’incertitude-type de mesure a été déterminée conformément à la publication EA-4/02.",
  coverageStatementForTable: "{table} : {statement}",

  sectionMethodDeviations: "Écarts par rapport à la méthode",
  sectionConformity: "Déclaration de conformité",
  fieldConformityVerdict: "Résultat",
  fieldConformityAppliesTo: "S’applique à",
  fieldConformitySpecification: "Spécification",
  fieldConformityDecisionRule: "Règle de décision",
  sectionObservations: "Observations",

  supersedes: "Ce certificat annule et remplace le certificat {original}.",
  supersedesWithReason:
    "Ce certificat annule et remplace le certificat {original} ({reason}).",

  declarationResultsScope:
    "Les résultats ne se rapportent qu’à l’objet étalonné, dans l’état et dans les conditions où il a été reçu.",
  declarationReproduction:
    "La reproduction de ce certificat n’est autorisée que sous sa forme intégrale. Toute reproduction partielle exige l’autorisation écrite du laboratoire.",
  declarationLegalMetrology:
    "Ce certificat n’a aucune valeur au titre de la métrologie légale et n’autorise pas l’utilisation de l’instrument dans les transactions avec les consommateurs.",
  prescribedTranslation: "Traduction : {text}",
  declarationCgcreIlacMra:
    "La Cgcre est signataire de l’Arrangement de reconnaissance mutuelle de l’ILAC.",
  declarationNotAccredited:
    "Les résultats de ce certificat ne sont pas couverts par l’accréditation Cgcre/Inmetro.",
  declarationNotCoveredBody:
    "Les résultats de ce certificat ne sont pas couverts par l’accréditation du laboratoire ({body}).",
  declarationNotCovered:
    "Les résultats de ce certificat ne sont pas couverts par l’accréditation du laboratoire.",
  declarationOutsideScope:
    "Ce certificat est émis hors de la portée d’accréditation du laboratoire.",
  outsideScopePointsNote:
    "Les points marqués d’un * sont hors de la portée d’accréditation du laboratoire.",
  accreditationMarkNumberLabel: "Accréditation n°",

  provenanceEngine: "moteur {version}",
  provenanceMethod: "méthode {fingerprint}",
  provenanceResult: "résultat {fingerprint}",
  provenanceModule: "module SHA-256 {sha256}",
  provenanceModuleUnverified: "module SHA-256 {sha256} (non vérifié)",
};
