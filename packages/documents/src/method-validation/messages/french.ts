import type { MethodValidationRecordMessages } from "./types.js";

const NBSP = "\u00a0";

export function frenchMessages(
  semicolon: string,
): MethodValidationRecordMessages {
  const colon = `${NBSP}:`;
  return {
    title: "Registre de validation de la méthode",
    laboratory: "Laboratoire",
    method: "Méthode",
    version: "Version",
    status: "Statut",
    statuses: {
      DRAFT: "Brouillon",
      PENDING_APPROVAL: "En attente de revue technique",
      TECHNICAL_REVIEWED: "Revue technique faite",
      PUBLISHED: "Publiée",
      ARCHIVED: "Archivée",
    },
    template: "Modèle d’origine",
    templateAwaits:
      "Le modèle est un brouillon écrit et revu par des agents d’IA, sans revue par un métrologue ; il attend la validation du laboratoire lui-même.".replace(
        " ;",
        semicolon,
      ),
    noTemplate: `Aucun${colon} méthode écrite par le laboratoire`,
    accredited: "Dans la portée d’accréditation",
    scopeStatement: {
      inside: (at, lines) =>
        `Oui, le ${at}${colon} lignes de la portée en vigueur qui couvrent cette méthode${colon} ${lines}${semicolon} la validation de cette version par le laboratoire est enregistrée. C’est une déclaration à ce moment-là${semicolon} chaque étalonnage est vérifié point par point par rapport à la portée à l’émission.`,
      lab_not_accredited: (at) =>
        `Non, le ${at}${colon} le laboratoire n’avait pas d’accréditation en vigueur. C’est une déclaration à ce moment-là.`,
      not_validated: (at) =>
        `Non, le ${at}${colon} la validation de cette version par le laboratoire n’est pas enregistrée. C’est une déclaration à ce moment-là.`,
      no_scope_line: (at) =>
        `Non, le ${at}${colon} aucune ligne de la portée en vigueur ne couvre cette méthode. C’est une déclaration à ce moment-là.`,
    },
    yes: "Oui",
    no: "Non",
    basis: "Preuve enregistrée",
    bases: { publication: "Publication", technical_review: "Revue technique" },
    identityTitle:
      "1. Identification du logiciel (ISO/IEC 17025 6.4.13 et 7.11.2)",
    applicationRelease: "Version de l’application à la publication",
    notRecorded: "non enregistrée",
    engine: "Moteur de calcul (version et contrat)",
    moduleSha256: "SHA-256 du module du moteur",
    methodFingerprint: "Empreinte de la méthode",
    publicationFingerprint: "Empreinte de la publication",
    verify: `Pour vérifier${colon} calculez le SHA-256 de packages/math-engine/wasm/calibra_math_engine.wasm dans la version de l’application ci-dessus et comparez-le à la valeur imprimée, que le dossier de validation du moteur (validation/math-engine/v<version>) enregistre aussi${semicolon} l’empreinte de la méthode est le SHA-256 de la définition normalisée conservée avec cette version, et chaque étalonnage fait avec elle enregistre la même empreinte.`,
    procedureTitle:
      "2. Procédure de validation utilisée (ISO/IEC 17025 7.2.2.4 a)",
    procedure: [
      `Le moteur a évalué chaque scénario d’aperçu ci-dessous en arithmétique exacte${colon} la loi de propagation de l’incertitude du GUM (JCGM 100), les degrés de liberté effectifs par Welch–Satterthwaite et le facteur d’élargissement de la loi de Student à la probabilité déclarée.`,
      `Pour chaque résultat, le moteur a vérifié si le terme du second ordre du GUM (JCGM 100, amendement 1) est significatif et si une contribution rectangulaire, triangulaire ou en U domine${semicolon} là où l’un de ces diagnostics met en doute l’intervalle du premier ordre, l’approbation exige une validation par Monte Carlo (JCGM 101, article 8) qui ne montre pas l’intervalle du GUM plus court.`,
      `Le compilateur a vérifié les dimensions de chaque formule et de chaque modèle, les rôles des tables et des colonnes et que la méthode remplit un certificat${semicolon} la publication refuse ce qui échoue.`,
      `Le moteur a son propre dossier de validation${semicolon} ce registre couvre ce que le laboratoire a configuré avec lui et ne remplace pas la comparaison avec un résultat de référence que le laboratoire enregistre à la section 8.`,
    ],
    measuresTitle: "3. Ce que mesure la méthode (ISO/IEC 17025 7.2.2.4 b)",
    measurand: "Mesurande",
    measurementFunction: "Fonction de mesure",
    unit: "Unité",
    table: "Table",
    phase: "Phase",
    phases: { before: "avant l’ajustage", after: "après l’ajustage" },
    coverage: "Élargissement",
    coverageProbability: (probability) =>
      `probabilité d’élargissement ${probability}`,
    coverageFactor: (factor, probability) =>
      `facteur d’élargissement fixe k = ${factor}, déclaré pour la probabilité ${probability}`,
    degreesOfFreedomRule: {
      truncated: "k pris aux degrés de liberté effectifs tronqués",
      fractional: "k pris aux degrés de liberté effectifs avec la fraction",
      none: "règle des degrés de liberté non déclarée",
    },
    dominantContribution: {
      distribution_factor: `contribution non normale dominante${colon} facteur de la loi dominante avec les autres contributions`,
      student_t: `contribution non normale dominante${colon} facteur de la loi t`,
      none: "traitement d’une contribution dominante non déclaré",
    },
    dominantTaken: (quantity, distribution, k) =>
      `Contribution dominante${colon} ${quantity} (${distribution})${semicolon} k = ${k}, de sa loi avec les autres contributions.`,
    enlargedQuantities: (quantities) =>
      `Contributions élargies par leur propre facteur t${colon} ${quantities}.`,
    noCoverage: "non déclaré",
    quantities: "Grandeurs d’entrée",
    symbol: "Symbole",
    quantity: "Grandeur",
    source: "Origine",
    sources: {
      column: (table, column) => `colonne ${column} de la table ${table}`,
      input: (key) => `champ ${key}`,
      formula: (key) => `formule ${key}`,
      constant: (value) => `constante ${value}`,
      observations: "observations répétées",
    },
    evaluation: "Évaluation",
    evaluations: {
      standard: "Incertitude-type",
      typeA: "Type A",
      normal: "Normale (U et k)",
      rectangular: "Rectangulaire",
      triangular: "Triangulaire",
      uShaped: "En U",
      custom: "Diviseur déclaré",
      typeAStated: "Type A, par la dispersion d’une lecture",
      typeAPooled: "Type A, répétabilité combinée",
      trapezoidal: "Trapézoïdale",
      curvilinearTrapezoid: "Trapézoïdale curviligne (limites inexactes)",
      influences: "Résultat antérieur, par ses influences",
      measurementModel: "Résultat d’un modèle antérieur",
    },
    parameters: {
      standardUncertainty: "u",
      expandedUncertainty: "U",
      coverageFactor: "k",
      halfWidth: "demi-étendue",
      lower: "limite inférieure",
      upper: "limite supérieure",
      divisor: "diviseur",
      observations: "observations",
      variance: "variance",
      standardDeviation: "s",
      averagedReadings: "lectures moyennées",
      beta: "β",
      limitHalfWidth: "incertitude de chaque limite",
    },
    degreesOfFreedom: "Degrés de liberté",
    formulasTitle: "Formules de la feuille de calcul",
    key: "Clé",
    expression: "Expression",
    decisionRuleTitle: "Règle de décision (ISO/IEC 17025 7.8.6)",
    noDecisionRule:
      "La méthode ne déclare ni règle de décision ni limites de tolérance.",
    decisionRules: {
      simple_acceptance: "Acceptation simple",
      guarded_acceptance: "Acceptation avec bande de garde",
      guarded_rejection: "Rejet avec bande de garde",
      non_binary: "Déclaration non binaire",
    },
    specification: "Spécification",
    guardBand: (multiplier) => `bande de garde w = ${multiplier} · U`,
    conformanceOnCertificate:
      "le certificat déclare la probabilité de conformité de chaque point",
    scenariosTitle:
      "4. Scénarios évalués, résultats et bilans (ISO/IEC 17025 7.2.2.4 c et d)",
    digitsNote: `Les nombres sont ceux du moteur, à six chiffres significatifs${semicolon} la preuve conservée garde tous les chiffres.`,
    inputs: "Entrées du scénario",
    name: "Nom",
    value: "Valeur",
    point: (row) => `point ${row}`,
    result: "Résultat",
    combinedUncertainty: "u_c",
    effectiveDegreesOfFreedom: "ν_eff",
    coverageFactorTaken: "k (degrés de liberté auxquels il est pris)",
    expandedUncertainty: "U",
    budget: "Bilan d’incertitude",
    estimate: "Estimation",
    standardUncertainty: "u(xᵢ)",
    sensitivity: "cᵢ",
    share: "Part de u_c²",
    diagnostics: "Diagnostics",
    noDiagnostics: "Aucun diagnostic.",
    diagnosticActions: {
      monte_carlo: `met en doute l’intervalle du premier ordre${colon} validé par Monte Carlo (section 5)`,
      shown_at_review: `montré lors de la revue technique${semicolon} le produit n’exige pas d’autre action`,
    },
    diagnosticNames: {
      DIAG_ZERO_COMBINED_UNCERTAINTY: "Incertitude composée nulle",
      DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE:
        "Nombre effectif de degrés de liberté inférieur à un",
      DIAG_EXPLICIT_SENSITIVITY:
        "Un coefficient de sensibilité indiqué a remplacé le coefficient calculé",
      DIAG_NON_SMOOTH_MODEL: `Le modèle utilise une fonction sans dérivée${semicolon} les grandeurs qu’elle contient prennent la sensibilité indiquée`,
      DIAG_COVARIANCE_TERMS_INCLUDED:
        "Des corrélations ou des covariances déclarées sont entrées dans l’incertitude composée",
      DIAG_DEGREES_OF_FREEDOM_CORRELATED:
        "Avec des grandeurs corrélées, le nombre effectif de degrés de liberté est celui de la généralisation aux entrées corrélées",
      DIAG_COVERAGE_FACTOR_FIXED:
        "Le facteur d’élargissement est celui que fixe le modèle",
      DIAG_TYPE_A_ESTIMATE_GIVEN:
        "Une grandeur de type A a une estimation propre, et non la moyenne de ses lectures",
      DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION:
        "Contribution non normale dominante",
      DIAG_SECOND_ORDER_SIGNIFICANT: "Terme du second ordre significatif",
      DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE:
        "Le modèle cesse d’être défini à moins d’une incertitude-type d’une estimation",
      DIAG_SECOND_ORDER_CORRELATED_INPUTS:
        "Avec des corrélations déclarées, l’évaluation du second ordre a pris les grandeurs liées comme conjointement normales",
      DIAG_SECOND_ORDER_KURTOSIS_ASSUMED:
        "L’évaluation du second ordre a pris le kurtosis normal pour certaines entrées",
      DIAG_SECOND_ORDER_UNAVAILABLE:
        "L’évaluation du second ordre n’a pas pu être faite",
      DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT:
        "Certaines grandeurs ont été laissées hors de l’évaluation du second ordre",
      DIAG_SECOND_ORDER_VARIANCE_NEGATIVE: "Variance du second ordre négative",
      DIAG_SECOND_ORDER_RATIO_UNDEFINED:
        "Avec une incertitude composée nulle, le rapport du second ordre n’existe pas",
      DIAG_MONTE_CARLO_NOT_VALIDATED:
        "La simulation de Monte-Carlo n’a pas validé l’intervalle",
      DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE:
        "La simulation de Monte-Carlo n’a pas pu trancher la validation",
      DIAG_MONTE_CARLO_NOT_STABILIZED:
        "La simulation de Monte-Carlo adaptative ne s’est pas stabilisée",
      DIAG_MONTE_CARLO_MOMENTS_UNDEFINED:
        "Certains moments de la sortie de Monte-Carlo n’existent pas (une entrée avec peu de degrés de liberté)",
      DIAG_MONTE_CARLO_UNDEFINED_DRAWS:
        "Le modèle a été indéfini dans certains tirages de Monte-Carlo",
      DIAG_MONTE_CARLO_NORMAL_MARGINALS:
        "Le Monte-Carlo a tiré les grandeurs corrélées d’une loi normale, et non de la loi déclarée",
      DIAG_FIT_SHARED_DEGREES_OF_FREEDOM:
        "Les incertitudes des observations de l’ajustement proviennent d’un seul écart-type résiduel",
      DIAG_FIT_QUANTITIES_OMITTED:
        "L’ajustement a trop de points pour donner ses observations et ses paramètres comme grandeurs",
      DIAG_MONTE_CARLO_UNAVAILABLE:
        "Aucune simulation de Monte-Carlo n’a pu être rapportée",
    },
    formulaResults: "Résultats des formules",
    monteCarloTitle: "5. Validation par Monte Carlo (JCGM 101, article 8)",
    noMonteCarlo: `Il n’y a pas eu de validation par Monte Carlo${colon} aucun diagnostic n’a mis en doute l’intervalle du premier ordre, ou elle n’a pas été faite.`,
    linkedMonteCarlo: (models) =>
      `${models} lisent le résultat d’autres modèles de la méthode et sont évalués avec eux en une seule requête conjointe, qui donne aussi la covariance des résultats (enregistrée avec chaque exécution). La simulation de Monte-Carlo d’un tel modèle échantillonne seulement son modèle composé, la formule où les modèles qu’il lit sont écrits en entier${colon} un modèle à une sortie, comme le traite le JCGM 101. Une simulation conjointe de plusieurs mesurandes (JCGM 102, article 7) n’est pas faite${colon} chaque grandeur tire les mêmes nombres dans tout modèle qui la contient, et la simulation conjointe donnerait à chaque résultat la même simulation et n’ajouterait que leur covariance d’échantillon.`,
    monteCarloRanBy: (verdict, by, at) =>
      `Résultat${colon} ${verdict}. Faite par ${by} le ${at}.`,
    verdicts: {
      validated: "validé",
      conservative: "prudent (l’intervalle du GUM est le plus large)",
      optimistic: "optimiste (l’intervalle du GUM est plus court)",
      optimisticTypeA:
        "optimiste seulement par la loi t d’une évaluation de type A",
      inconclusive: "non concluant",
      notComparable: "aucune comparaison possible",
      incomplete: "incomplet",
      unavailable: "indisponible",
      refused: "refusé par le moteur",
    },
    scenario: "Scénario",
    model: "Modèle",
    outcome: "Résultat",
    gumInterval: "Intervalle y ± U",
    monteCarloInterval: "Intervalle de Monte Carlo",
    trials: "Tirages",
    trialCap: (cap) => `au plus ${cap}`,
    fitsHeading: "Courbes ajustées",
    fitParameter: "Paramètre",
    fitStandardUncertainty: "Incertitude-type",
    fitPoints: (count, low, high) => `${count} points, x de ${low} à ${high}.`,
    fitStatedTest: (chi, nu) =>
      `Les points sont pondérés par la u_c de leurs modèles. Test du khi-deux des incertitudes déclarées (EURAMET cg-18 v4.0 C2.2-2a)${colon} χ²obs = ${chi} contre ν = ${nu}, réussi.`,
    fitRefitted: (firstChi, nu, s, chi) =>
      `Les points sont pondérés par la u_c de leurs modèles. Test du khi-deux des incertitudes déclarées (EURAMET cg-18 v4.0 C2.2-2a)${colon} χ²obs = ${firstChi} contre ν = ${nu}, non satisfait${colon} les points se dispersent autour de la courbe davantage que ne l’expliquent leurs incertitudes. L’écart-type de l’ajustement d’après les résidus, s = ${s}, a été combiné quadratiquement avec la u_c de chaque point et la courbe ajustée de nouveau avec ces poids (C2.2-18b, C2.2-18c)${colon} χ²obs = ${chi}, qui satisfait le test. Dans l’incertitude élargie de la courbe, la part qui vient de s compte avec le facteur t de ${nu} degrés de liberté.`,
    fitResiduals: (s, nu) =>
      `Poids égaux${semicolon} l’incertitude est estimée d’après les résidus${colon} s = ${s}, à ${nu} degrés de liberté (GUM H.3).`,
    fitShared: (share) =>
      `Jusqu’à ${share}${NBSP}% de la variance d’un point provient d’influences que les points partagent${semicolon} l’ajustement par moindres carrés généralisés les prend comme entièrement corrélées entre les points (EURAMET cg-18 v4.0 C2.2-3b), et chaque point pèse par la part qui n’est qu’à lui.`,
    toleranceHeading: "Tolérance δ",
    endpointsHeading: "Bornes de y ± U",
    deltaBasis: {
      gum: "à partir de u_c du résultat GUM",
      secondOrder: "à partir de u de l’évaluation du second ordre",
      monteCarlo: "à partir de u(y) de la simulation (u_c est nulle)",
    },
    endpointText: (end, direction, difference, state) =>
      `${end === "low" ? "Inférieure" : "Supérieure"}${colon} ${
        direction === "equal"
          ? "égale"
          : `${direction === "wider" ? "plus large" : "plus courte"} de ${difference}`
      }, ${
        state === "within"
          ? "dans δ"
          : state === "beyond"
            ? "au-delà de δ"
            : "non tranchée par les tirages"
      }`,
    typeAQuantity: (symbol, readings, degreesOfFreedom, series) =>
      series === "observations"
        ? `${symbol} (${readings} lectures, ${degreesOfFreedom} degrés de liberté)`
        : readings === "1"
          ? `${symbol} (l’écart-type d’une lecture, à ${degreesOfFreedom} degrés de liberté)`
          : `${symbol} (un écart-type à ${degreesOfFreedom} degrés de liberté, moyenné sur ${readings} lectures)`,
    typeAExplained: (point, quantities, asNormal) =>
      `${point}${colon} y ± U reste en deçà de l’intervalle de Monte-Carlo seulement par l’évaluation de type A de ${quantities}. Avec la même incertitude-type donnée comme entrée normale, la simulation donne${colon} ${asNormal}.`,
    typeAReading: `Pour une évaluation de type A sur peu de lectures, le JCGM 101:2008 (6.4.9) attribue une loi t mise à l’échelle et décalée à n − 1 degrés de liberté${colon} son intervalle à 95 % est bien plus large que celui d’une loi normale d’écart-type s/√n, et sa variance, (n − 1)/(n − 3)·s²/n, n’existe pas pour trois lectures ou moins. Le GUM (4.2.3, G.4), l’EA-4/02 M:2022 et la NIT-DICLA-021, les règles selon lesquelles l’accréditation évalue, prennent u = s/√n et portent les rares lectures par les degrés de liberté effectifs et le facteur d’élargissement. Les deux documents diffèrent ici par conception, et le certificat suit le GUM. Davantage de lectures, ou une répétabilité regroupée tirée de l’historique du laboratoire avec plus de degrés de liberté (GUM 4.2.4${semicolon} EA-4/02 M:2022 3.2.2 b), réduisent l’écart.`,
    typeAConfirmed: (by, at) =>
      `${by} a confirmé cet écart à l’approbation, le ${at}.`,
    typeAUnconfirmed: `Aucune personne n’a encore confirmé cet écart à l’approbation${semicolon} l’approbation le demande.`,
    optimisticConfirmed: (by, at) =>
      `${by} a confirmé à l’approbation, le ${at}, avoir lu ce résultat optimiste, que les diagnostics de la méthode n’exigeaient pas.`,
    optimisticUnconfirmed: `Aucune personne n’a encore confirmé ce résultat optimiste à l’approbation${semicolon} l’approbation le demande, bien que les diagnostics de la méthode n’aient pas exigé la validation.`,
    changesTitle:
      "6. Ce qui a changé depuis la version précédente (ISO/IEC 17025 7.2.2.2 et 7.11.2)",
    firstVersion: "C’est la première version de la méthode.",
    parentUnavailable: (version) =>
      `La version précédente (${version}) n’a pas de définition évaluable.`,
    comparedWith: (version) =>
      `Les scénarios de cette version ont aussi été évalués sur la version ${version}, avec le même moteur${semicolon} seuls les nombres qui ont changé figurent ici.`,
    sameDefinition: "La définition normalisée n’a pas changé.",
    noChange: "Aucun résultat n’a changé.",
    before: "Version précédente",
    after: "Cette version",
    changedQuantities: {
      value: "valeur",
      u_c: "u_c",
      nu_eff: "ν_eff",
      k: "k",
      U: "U",
    },
    unevaluated: (scenario, reason) =>
      `Le scénario ${scenario} n’a pas pu être évalué sur la version précédente${colon} ${reason}`,
    transitionsTitle: "7. Personnes et dates",
    action: "Action",
    person: "Personne",
    date: "Date",
    actions: {
      create: "Création",
      new_version: "Nouvelle version",
      update: "Modification",
      request_approval: "Demande d’approbation",
      technical_review: "Revue technique",
      quality_approve: "Approbation qualité",
      publish: "Publication",
      return_to_draft: "Retour au brouillon",
      archive: "Archivage",
      monte_carlo_validation: "Validation par Monte Carlo",
      laboratory_validation: "Validation du laboratoire",
    },
    laboratoryTitle:
      "8. Validation par le laboratoire et déclaration d’aptitude (ISO/IEC 17025 7.2.2.4 b, d et e)",
    laboratoryMissing: `Le laboratoire n’a pas enregistré sa validation de cette version${colon} l’usage prévu, les exigences, la comparaison avec un résultat de référence qu’il a choisi et la déclaration d’aptitude. Tant qu’il ne l’a pas fait, ce registre ne déclare pas la méthode apte à l’usage.`,
    intendedUse: "Usage prévu",
    requirements: "Exigences",
    reference: "Résultat de référence et son origine",
    comparisons: "Comparaison avec la référence",
    referenceValue: "Référence",
    difference: "Écart",
    normalizedError: "Eₙ",
    agrees: "|Eₙ| ≤ 1",
    statement: "Déclaration d’aptitude",
    recordedBy: (by, at) => `Enregistrée par ${by} le ${at}.`,
    footer: (version) =>
      `Produit à partir de la preuve conservée de la version ${version}${semicolon} produit à nouveau, il donne le même document.`,
  };
}
