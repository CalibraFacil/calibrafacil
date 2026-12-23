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
    "Les mesures effectuées sont métrologiquement traçables au Système international d’unités (SI) par l’intermédiaire des étalons énumérés dans ce certificat, étalonnés par des laboratoires accrédités\u00a0: {laboratories}.",
  traceabilityProvider: "{name} (accréditation {number})",

  verificationLabel: "Vérification d’authenticité",
  verificationHint:
    "Vérifiez la validité et le contenu de ce certificat, et comparez le fichier reçu avec celui émis par le laboratoire, à l’adresse\u00a0:",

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
  maxEccentricityPrefix: "Plus grand écart d’excentration\u00a0: ",
  columnEccentricityDifference: "Écart au centre (ΔI_ecc)",
  columnFitParameter: "Paramètre",
  columnFitValue: "Valeur",
  columnFitStandardUncertainty: "Incertitude-type",
  columnFitApproximated: "Valeur approchée",
  curveFitStated:
    "L’approximation {equation}, ajustée par moindres carrés aux {count} points d’étalonnage, chacun pondéré par l’inverse du carré de son incertitude-type, vaut pour {x} de {low} à {high}.",
  curveFitResiduals:
    "L’approximation {equation}, ajustée par moindres carrés aux {count} points d’étalonnage, avec l’incertitude estimée d’après la dispersion des points autour de la courbe ({dof} degrés de liberté), vaut pour {x} de {low} à {high}.",
  curveFitCoverage:
    "L’incertitude élargie de la valeur approchée en chaque point est U = k·u, avec k = {k}, pour une probabilité de couverture d’environ {percent} % ; elle n’inclut pas l’incertitude de la lecture à laquelle l’approximation est utilisée.",
  curveFitShared:
    "Les points d’étalonnage partagent {quantities}, qui représentent jusqu’à {share} % de la variance d’un point ; l’ajustement pondère les points comme indépendants, et les incertitudes de l’approximation rajoutent cette part partagée comme entièrement corrélée entre les points, sans la réduction que l’ajustement lui donne, de sorte qu’elles ne sont pas sous-estimées.",
  curveFitScatter:
    "Les points se dispersent autour de l’approximation davantage que ne l’expliquent leurs incertitudes-types ; l’écart-type de cette dispersion, s = {s}, a donc été combiné quadratiquement avec l’incertitude-type de chaque point, et l’approximation a été ajustée de nouveau avec les incertitudes qui en résultent.",
  eccentricityDiagramLabel: "Position de l’indicateur",
  positionFallback: "Position {n}",

  sectionUncertainty: "Incertitude de mesure",
  coverageProbabilityApproximate:
    "une probabilité de couverture d’environ {percent}\u00a0%",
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
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k = {k}, de sorte que la probabilité de couverture corresponde à environ {percent}\u00a0%.",
  coverageFactorPerPoint:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k, indiqué pour chaque point dans le tableau des résultats, de sorte que la probabilité de couverture corresponde à environ {percent}\u00a0%.",
  coverageDominantDistribution:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k = {k}, qui a été déduit de la loi {distribution} de la contribution qui domine l’incertitude composée, avec les autres contributions, pour {probability}.",
  coverageDominantPerPoint:
    "L’incertitude de mesure déclarée est l’incertitude élargie, obtenue en multipliant l’incertitude-type composée par le facteur d’élargissement k, indiqué pour chaque point dans le tableau des résultats, qui, aux points où une contribution rectangulaire, triangulaire ou en U domine l’incertitude composée, a été déduit de la loi de cette contribution avec les autres contributions et, aux autres points, d’une loi de Student avec les degrés de liberté effectifs ν(eff) indiqués dans le tableau des résultats, pour {probability}.",
  coverageDominantKeptStudent:
    "Là où une contribution de loi {distribution} domine l’incertitude composée, le facteur de la loi de Student est plus grand que celui de cette loi, et la probabilité de couverture de l’intervalle est supérieure à environ {percent}\u00a0%.",
  distributionRectangular: "rectangulaire",
  distributionTriangular: "triangulaire",
  distributionUShaped: "en U",
  coverageEvaluationGuide:
    "L’incertitude-type de mesure a été déterminée conformément à la publication EA-4/02.",
  coverageStatementForTable: "{table}\u202f: {statement}",

  sectionMethodDeviations: "Écarts par rapport à la méthode",
  sectionConformity: "Déclaration de conformité",
  fieldConformityVerdict: "Résultat",
  fieldConformityAppliesTo: "S’applique à",
  fieldConformitySpecification: "Spécification",
  fieldConformityDecisionRule: "Règle de décision",
  fieldConformanceProbability: "Probabilité de conformité",
  conformityVerdictAll: "Conforme en tous les points",
  conformityOutcomePass: "Conforme",
  conformityOutcomeConditionalPass: "Conforme sous condition",
  conformityOutcomeConditionalFail: "Non conforme sous condition",
  conformityOutcomeFail: "Non conforme",
  conformityOutcomeUndetermined: "Non déterminé",
  conformityOutcomeAt: "{outcome} aux points {points}",
  conformityListSeparator: "\u202f; ",
  conformityAppliesTo: "{result} ({table}), aux points {points}",
  conformityRuleSimple:
    "Acceptation simple (ILAC-G8:09/2019, 4.2.1\u202f; JCGM 106:2012, 8.2)\u00a0: un résultat est conforme lorsque la valeur mesurée se trouve dans l’intervalle de tolérance, limites comprises.",
  conformityRuleGuardedAcceptance:
    "Acceptation avec bande de garde w = {multiplier} × U (ILAC-G8:09/2019, 4.2.2\u202f; JCGM 106:2012, 8.3.2)\u00a0: un résultat est conforme lorsque la valeur mesurée se trouve dans l’intervalle de tolérance et à au moins w de chaque limite.",
  conformityRuleGuardedRejection:
    "Rejet avec bande de garde w = {multiplier} × U (JCGM 106:2012, 8.3.3)\u00a0: un résultat est non conforme lorsque la valeur mesurée se trouve hors de l’intervalle de tolérance de plus de w.",
  conformityRuleNonBinary:
    "Règle non binaire avec bande de garde w = {multiplier} × U (ILAC-G8:09/2019, 4.2.3)\u00a0: conforme lorsque la valeur mesurée se trouve dans l’intervalle de tolérance et à au moins w de chaque limite\u202f; conforme sous condition lorsqu’elle se trouve dans l’intervalle à moins de w d’une limite\u202f; non conforme sous condition lorsqu’elle se trouve hors de l’intervalle d’au plus w\u202f; non conforme lorsqu’elle s’en écarte de plus de w.",
  conformityRuleCustomerAgreed:
    "Le multiplicateur de la bande de garde a été convenu avec le client.",
  conformityRiskFalseAccept:
    "En aucun point la probabilité qu’un article accepté soit non conforme ne dépasse {bound}\u00a0%, la limite que l’ILAC-G8:09/2019 (tableau 1) associe à cette bande de garde\u202f; la probabilité a été calculée en chaque point accepté, avec la distribution de son résultat et en comptant chaque limite de tolérance.",
  conformityRiskFalseReject:
    "En aucun point la probabilité qu’un article rejeté soit conforme ne dépasse {bound}\u00a0%, la limite que l’ILAC-G8:09/2019 (tableau 1) associe à cette bande de garde\u202f; la probabilité a été calculée en chaque point rejeté, avec la distribution de son résultat et en comptant chaque limite de tolérance.",
  conformityRiskNotClaimed:
    "La limite de risque que l’ILAC-G8:09/2019 (tableau 1) associe à cette bande de garde suppose une seule limite de tolérance et une distribution normale des résultats de mesure\u202f; le risque calculé en chaque point, avec la distribution de son résultat et en comptant chaque limite de tolérance, ne reste pas sous cette limite en tous les points de ce certificat\u202f; la probabilité de conformité de chaque point est donc indiquée.",
  conformanceProbabilityAt: "{point}\u00a0: {percent}\u00a0%",
  conformanceProbabilityBasis:
    "C’est la probabilité que la valeur du mesurande se trouve dans l’intervalle de tolérance (JCGM 106:2012, 7.1), calculée avec la distribution de chaque résultat\u00a0: la loi de Student au nombre de degrés de liberté auquel le facteur d’élargissement a été pris, ou la distribution de la contribution qui domine l’incertitude-type composée (EA-4/02 M:2022, S9.14).",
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
  prescribedTranslation: "Traduction\u00a0: {text}",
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
