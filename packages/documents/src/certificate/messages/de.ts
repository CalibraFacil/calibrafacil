import type { CertificateMessages } from "./pt-BR.js";

export const de: CertificateMessages = {
  documentTitle: "Kalibrierschein",
  htmlTitle: "Kalibrierschein {number}",
  endOfCertificate: "Ende des Kalibrierscheins",
  runningHeaderAccredited:
    "Kalibrierlaboratorium, akkreditiert durch die Cgcre nach ABNT NBR ISO/IEC 17025 unter der Nummer {number}",
  runningHeaderAccreditedBody:
    "Kalibrierlaboratorium, akkreditiert nach {standard} durch die Akkreditierungsstelle {body} unter der Nummer {number}",
  runningHeaderAccreditedUnnamedBody:
    "Kalibrierlaboratorium, akkreditiert nach {standard} unter der Nummer {number}",
  runningFooterPage: "Seite {page} von {pages}",

  sectionCustomer: "Auftraggeber",
  fieldCustomerName: "Firmenname",
  fieldTaxId: "Steuer-ID",
  fieldAddress: "Anschrift",

  sectionItem: "Kalibriergegenstand",
  fieldDescription: "Bezeichnung",
  fieldManufacturer: "Hersteller",
  fieldModel: "Typ",
  fieldSerialNumber: "Seriennummer",
  fieldTag: "Kennzeichnung",
  fieldCapacity: "Höchstlast",
  fieldDivision: "Teilungswert",
  fieldInmetroRegistration: "Inmetro-Registrierung",
  fieldConditionOnReceipt: "Zustand bei Eingang",
  fieldAccessories: "Zubehör",

  sectionDatesAndPlace: "Daten und Ort",
  fieldReceivedAt: "Eingang",
  fieldPerformedAt: "Kalibrierung",
  fieldIssuedAt: "Ausstellung",
  fieldCalibratingBody: "Kalibrierlaboratorium",
  fieldCalibratingBodyTaxId: "CNPJ des Labors",
  fieldCalibratingBodyIdentifier: "{label} des Labors",
  fieldCalibratingBodyAddress: "Anschrift des Labors",
  fieldLocation: "Ort",
  placeAndDate: "{place}, {date}",

  sectionMethod: "Kalibrierverfahren",
  fieldMethod: "Methode",
  fieldProcedure: "Verfahrensanweisung",
  fieldVersion: "Version",
  fieldReferences: "Referenzdokumente",

  sectionEnvironment: "Umgebungsbedingungen",
  fieldTemperature: "Temperatur",
  fieldHumidity: "Relative Luftfeuchte",
  fieldPressure: "Luftdruck",
  environmentOutOfLimits: "Bedingungen außerhalb der Grenzen — Begründung",

  sectionStandards: "Normale und Rückführung",
  columnStandard: "Normal",
  columnStandardCertificate: "Kalibrierschein",
  columnTraceability: "Rückführung",
  columnValidUntil: "Gültig bis",
  traceabilityVerified:
    "Die durchgeführten Messungen sind metrologisch rückgeführt auf das Internationale Einheitensystem (SI), über die in diesem Kalibrierschein aufgeführten Normale, die von akkreditierten Laboratorien kalibriert wurden: {laboratories}.",
  traceabilityProvider: "{name} (Akkreditierung {number})",

  verificationLabel: "Echtheitsprüfung",
  verificationHint:
    "Prüfen Sie die Gültigkeit und den Inhalt dieses Kalibrierscheins und vergleichen Sie die erhaltene Datei mit der vom Labor ausgestellten unter:",

  resultsTableBefore: "Ergebnisse vor der Justierung",
  resultsTableAfter: "Ergebnisse nach der Justierung",
  resultsTableSingle: "Kalibrierergebnisse",
  columnPoint: "Messpunkt",
  columnReferenceValue: "Konventioneller Wert",
  columnIndication: "Anzeige",
  columnError: "Messabweichung",
  columnMeasuredValue: "Messwert",
  pointFallback: "Messpunkt {n}",

  sectionRepeatability: "Wiederholpräzision",
  columnCondition: "Bedingung",
  columnReadingPrefix: "Ablesung ",
  columnRepeatability: "Wiederholpräzision",
  conditionFallback: "Bedingung {n}",
  sectionEccentricity: "Außermittige Belastung",
  columnPosition: "Position",
  columnBeforeAdjustment: "Vor der Justierung",
  columnAfterAdjustment: "Nach der Justierung",
  maxEccentricityPrefix: "Größte Abweichung bei außermittiger Belastung: ",
  columnEccentricityDifference: "Differenz zur Mitte (ΔI_ecc)",
  columnFitParameter: "Parameter",
  columnFitValue: "Wert",
  columnFitStandardUncertainty: "Standardunsicherheit",
  columnFitApproximated: "Angenäherter Wert",
  curveFitStated:
    "Die Näherung {equation}, nach der Methode der kleinsten Quadrate an die {count} Kalibrierpunkte angepasst, jeder mit dem Kehrwert des Quadrats seiner Standardunsicherheit gewichtet, gilt für {x} von {low} bis {high}.",
  curveFitResiduals:
    "Die Näherung {equation}, nach der Methode der kleinsten Quadrate an die {count} Kalibrierpunkte angepasst, mit der aus der Streuung der Punkte um die Kurve geschätzten Unsicherheit ({dof} Freiheitsgrade), gilt für {x} von {low} bis {high}.",
  curveFitCoverage:
    "Die erweiterte Unsicherheit des angenäherten Werts an jedem Punkt ist U = k·u mit k = {k} für eine Überdeckungswahrscheinlichkeit von etwa {percent} %; sie enthält nicht die Unsicherheit der Ablesung, bei der die Näherung verwendet wird.",
  curveFitShared:
    "Die Kalibrierpunkte teilen {quantities}, die bis zu {share} % der Varianz eines Punktes ausmachen; die Ausgleichsrechnung gewichtet die Punkte als unabhängig, und die Unsicherheiten der Näherung fügen diesen gemeinsamen Anteil als zwischen den Punkten vollständig korreliert wieder hinzu, ohne die Verringerung, die die Ausgleichsrechnung ihm gibt, sodass sie nicht zu klein angegeben sind.",
  curveFitScatter:
    "Die Punkte streuen stärker um die Näherung, als ihre Standardunsicherheiten erklären; die Standardabweichung dieser Streuung, s = {s}, wurde daher quadratisch mit der Standardunsicherheit jedes Punktes kombiniert, und die Näherung wurde mit den so erhaltenen Unsicherheiten erneut angepasst.",
  eccentricityDiagramLabel: "Position des Anzeigegeräts",
  positionFallback: "Position {n}",

  sectionUncertainty: "Messunsicherheit",
  coverageProbabilityApproximate:
    "einer Überdeckungswahrscheinlichkeit von etwa {percent} %",
  coverageProbabilityPerPoint:
    "einer für jeden Messpunkt in der Berechnung festgehaltenen Überdeckungswahrscheinlichkeit",
  coveragePerPointStudent:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem für jeden Messpunkt in der Ergebnistabelle angegebenen Erweiterungsfaktor k ergibt, der bei einer t-Verteilung mit der in der Ergebnistabelle angegebenen effektiven Anzahl der Freiheitsgrade ν(eff) {probability} entspricht.",
  coveragePerPointNormal:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem für jeden Messpunkt in der Ergebnistabelle angegebenen Erweiterungsfaktor k ergibt, der bei einer Normalverteilung {probability} entspricht.",
  coverageInfiniteDof:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} bei ν(eff) = ∞ effektiven Freiheitsgraden ergibt, der bei einer Normalverteilung {probability} entspricht.",
  coverageStudentDof:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} ergibt, der bei einer t-Verteilung mit ν(eff) = {dof} effektiven Freiheitsgraden {probability} entspricht.",
  coverageStudentDofAbove:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} ergibt, der bei einer t-Verteilung mit mehr als {cap} effektiven Freiheitsgraden (ν(eff) > {cap}) {probability} entspricht.",
  coverageStudentPerPointDof:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} ergibt, der bei einer t-Verteilung mit der für jeden Messpunkt in der Ergebnistabelle angegebenen effektiven Anzahl der Freiheitsgrade ν(eff) {probability} entspricht.",
  coverageFactorStated:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} ergibt, sodass die Überdeckungswahrscheinlichkeit etwa {percent} % beträgt.",
  coverageFactorPerPoint:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem für jeden Messpunkt in der Ergebnistabelle angegebenen Erweiterungsfaktor k ergibt, sodass die Überdeckungswahrscheinlichkeit etwa {percent} % beträgt.",
  coverageDominantDistribution:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} ergibt, der aus der {distribution} Verteilung des Beitrags, der die kombinierte Unsicherheit dominiert, zusammen mit den übrigen Beiträgen abgeleitet wurde und {probability} entspricht.",
  coverageDominantPerPoint:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem für jeden Messpunkt in der Ergebnistabelle angegebenen Erweiterungsfaktor k ergibt, der an den Punkten, an denen ein rechteckiger, dreieckiger oder U-förmiger Beitrag die kombinierte Unsicherheit dominiert, aus der Verteilung dieses Beitrags zusammen mit den übrigen Beiträgen und an den anderen Punkten aus einer t-Verteilung mit der in der Ergebnistabelle angegebenen effektiven Anzahl der Freiheitsgrade ν(eff) abgeleitet wurde und {probability} entspricht.",
  coverageDominantKeptStudent:
    "Wo ein Beitrag mit {distribution} Verteilung die kombinierte Unsicherheit dominiert, ist der Faktor der t-Verteilung größer als der dieser Verteilung, und die Überdeckungswahrscheinlichkeit des Intervalls ist größer als etwa {percent} %.",
  distributionRectangular: "rechteckigen",
  distributionTriangular: "dreieckigen",
  distributionUShaped: "U-förmigen",
  coverageEvaluationGuide:
    "Die Standardmessunsicherheit wurde gemäß der Veröffentlichung EA-4/02 ermittelt.",
  coverageStatementForTable: "{table}: {statement}",

  sectionMethodDeviations: "Abweichungen vom Verfahren",
  sectionConformity: "Konformitätsaussage",
  fieldConformityVerdict: "Ergebnis",
  fieldConformityAppliesTo: "Gilt für",
  fieldConformitySpecification: "Spezifikation",
  fieldConformityDecisionRule: "Entscheidungsregel",
  fieldConformanceProbability: "Konformitätswahrscheinlichkeit",
  conformityVerdictAll: "An allen Punkten konform",
  conformityOutcomePass: "Konform",
  conformityOutcomeConditionalPass: "Bedingt konform",
  conformityOutcomeConditionalFail: "Bedingt nicht konform",
  conformityOutcomeFail: "Nicht konform",
  conformityOutcomeUndetermined: "Nicht bestimmt",
  conformityOutcomeAt: "{outcome} bei {points}",
  conformityListSeparator: "; ",
  conformityAppliesTo: "{result} ({table}), an den Punkten {points}",
  conformityRuleSimple:
    "Einfache Akzeptanz (ILAC-G8:09/2019, 4.2.1; JCGM 106:2012, 8.2): Ein Ergebnis ist konform, wenn der Messwert im Toleranzintervall liegt, die Grenzen eingeschlossen.",
  conformityRuleGuardedAcceptance:
    "Akzeptanz mit Schutzband w = {multiplier} × U (ILAC-G8:09/2019, 4.2.2; JCGM 106:2012, 8.3.2): Ein Ergebnis ist konform, wenn der Messwert im Toleranzintervall und mindestens w von jeder Grenze entfernt liegt.",
  conformityRuleGuardedRejection:
    "Zurückweisung mit Schutzband w = {multiplier} × U (JCGM 106:2012, 8.3.3): Ein Ergebnis ist nicht konform, wenn der Messwert um mehr als w außerhalb des Toleranzintervalls liegt.",
  conformityRuleNonBinary:
    "Nicht binäre Regel mit Schutzband w = {multiplier} × U (ILAC-G8:09/2019, 4.2.3): konform, wenn der Messwert im Toleranzintervall und mindestens w von jeder Grenze entfernt liegt; bedingt konform, wenn er im Intervall näher als w an einer Grenze liegt; bedingt nicht konform, wenn er höchstens w außerhalb des Intervalls liegt; nicht konform, wenn er mehr als w außerhalb liegt.",
  conformityRuleCustomerAgreed:
    "Der Faktor des Schutzbands wurde mit dem Kunden vereinbart.",
  conformityRiskFalseAccept:
    "An keinem Punkt übersteigt die Wahrscheinlichkeit, dass ein angenommener Gegenstand nicht konform ist, {bound} %, die Grenze, die ILAC-G8:09/2019 (Tabelle 1) diesem Schutzband zuordnet; die Wahrscheinlichkeit wurde an jedem angenommenen Punkt mit der Verteilung seines Ergebnisses und unter Berücksichtigung jeder Toleranzgrenze berechnet.",
  conformityRiskFalseReject:
    "An keinem Punkt übersteigt die Wahrscheinlichkeit, dass ein zurückgewiesener Gegenstand konform ist, {bound} %, die Grenze, die ILAC-G8:09/2019 (Tabelle 1) diesem Schutzband zuordnet; die Wahrscheinlichkeit wurde an jedem zurückgewiesenen Punkt mit der Verteilung seines Ergebnisses und unter Berücksichtigung jeder Toleranzgrenze berechnet.",
  conformityRiskNotClaimed:
    "Die Risikogrenze, die ILAC-G8:09/2019 (Tabelle 1) diesem Schutzband zuordnet, setzt eine einzige Toleranzgrenze und eine Normalverteilung der Messergebnisse voraus; das an jedem Punkt mit der Verteilung seines Ergebnisses und unter Berücksichtigung jeder Toleranzgrenze berechnete Risiko hält diese Grenze nicht an jedem Punkt dieses Kalibrierscheins ein; deshalb wird die Konformitätswahrscheinlichkeit jedes Punktes angegeben.",
  conformanceProbabilityAt: "{point}: {percent} %",
  conformanceProbabilityBasis:
    "Sie ist die Wahrscheinlichkeit, dass der Wert der Messgröße im Toleranzintervall liegt (JCGM 106:2012, 7.1), berechnet mit der Verteilung jedes Ergebnisses: der t-Verteilung bei den Freiheitsgraden, bei denen der Erweiterungsfaktor bestimmt wurde, oder der Verteilung des Beitrags, der die kombinierte Unsicherheit dominiert (EA-4/02 M:2022, S9.14).",
  sectionObservations: "Bemerkungen",

  supersedes: "Dieser Kalibrierschein ersetzt den Kalibrierschein {original}.",
  supersedesWithReason:
    "Dieser Kalibrierschein ersetzt den Kalibrierschein {original} ({reason}).",

  declarationResultsScope:
    "Die Ergebnisse beziehen sich ausschließlich auf den kalibrierten Gegenstand in dem Zustand und unter den Bedingungen, in denen er eingegangen ist.",
  declarationReproduction:
    "Dieser Kalibrierschein darf nur vollständig wiedergegeben werden. Eine auszugsweise Wiedergabe bedarf der schriftlichen Genehmigung des Labors.",
  declarationLegalMetrology:
    "Dieser Kalibrierschein ersetzt keine Eichung, hat keine Gültigkeit für Zwecke des gesetzlichen Messwesens und berechtigt nicht zur Verwendung des Messgeräts im Geschäftsverkehr mit Verbrauchern.",
  prescribedTranslation: "Übersetzung: {text}",
  declarationCgcreIlacMra:
    "Die Cgcre ist Unterzeichnerin des gegenseitigen Anerkennungsabkommens der ILAC (ILAC MRA).",
  declarationNotAccredited:
    "Die Ergebnisse dieses Kalibrierscheins sind nicht von der Akkreditierung durch Cgcre/Inmetro abgedeckt.",
  declarationNotCoveredBody:
    "Die Ergebnisse dieses Kalibrierscheins sind nicht von der Akkreditierung des Labors ({body}) abgedeckt.",
  declarationNotCovered:
    "Die Ergebnisse dieses Kalibrierscheins sind nicht von der Akkreditierung des Labors abgedeckt.",
  declarationOutsideScope:
    "Dieser Kalibrierschein wird außerhalb des Akkreditierungsumfangs des Labors ausgestellt.",
  outsideScopePointsNote:
    "Die mit * gekennzeichneten Messpunkte liegen außerhalb des Akkreditierungsumfangs des Labors.",
  accreditationMarkNumberLabel: "Akkreditierungs-Nr.",

  provenanceEngine: "Rechenkern {version}",
  provenanceMethod: "Methode {fingerprint}",
  provenanceResult: "Ergebnis {fingerprint}",
  provenanceModule: "Modul SHA-256 {sha256}",
  provenanceModuleUnverified: "Modul SHA-256 {sha256} (nicht geprüft)",
};
