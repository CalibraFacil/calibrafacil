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
  eccentricityDiagramLabel: "Position des Anzeigegeräts",
  positionFallback: "Position {n}",

  sectionUncertainty: "Messunsicherheit",
  coverageProbabilityApproximate:
    "einer Überdeckungswahrscheinlichkeit von etwa {percent} %",
  coverageProbabilityPerPoint:
    "einer für jeden Messpunkt in der Berechnung festgehaltenen Überdeckungswahrscheinlichkeit",
  coverageNoFactor:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem für jeden Messpunkt in der Ergebnistabelle angegebenen Erweiterungsfaktor k ergibt; dies entspricht {probability}.",
  coveragePerPointStudent:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem für jeden Messpunkt in der Ergebnistabelle angegebenen Erweiterungsfaktor k ergibt, der bei einer t-Verteilung mit der in der Ergebnistabelle angegebenen effektiven Anzahl der Freiheitsgrade ν(eff) {probability} entspricht.",
  coveragePerPointNormal:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem für jeden Messpunkt in der Ergebnistabelle angegebenen Erweiterungsfaktor k ergibt, der {probability} entspricht.",
  coverageNormal:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} ergibt, der bei einer Normalverteilung {probability} entspricht.",
  coverageStudent:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} ergibt, der bei einer t-Verteilung {probability} entspricht.",
  coverageInfiniteDof:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} bei ν(eff) = ∞ effektiven Freiheitsgraden ergibt, der bei einer Normalverteilung {probability} entspricht.",
  coverageStudentDof:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} ergibt, der bei einer t-Verteilung mit ν(eff) = {dof} effektiven Freiheitsgraden {probability} entspricht.",
  coverageStudentPerPointDof:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} ergibt, der bei einer t-Verteilung mit der für jeden Messpunkt in der Ergebnistabelle angegebenen effektiven Anzahl der Freiheitsgrade ν(eff) {probability} entspricht.",
  coverageFactorStated:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = {k} ergibt.",
  coverageFactorPerPoint:
    "Angegeben ist die erweiterte Messunsicherheit, die sich aus der kombinierten Standardunsicherheit durch Multiplikation mit dem für jeden Messpunkt in der Ergebnistabelle angegebenen Erweiterungsfaktor k ergibt.",

  sectionMethodDeviations: "Abweichungen vom Verfahren",
  sectionConformity: "Konformitätsaussage",
  fieldConformityVerdict: "Ergebnis",
  fieldConformityAppliesTo: "Gilt für",
  fieldConformitySpecification: "Spezifikation",
  fieldConformityDecisionRule: "Entscheidungsregel",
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
