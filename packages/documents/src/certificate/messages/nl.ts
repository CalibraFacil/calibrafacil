import type { CertificateMessages } from "./pt-BR.js";

export const nl: CertificateMessages = {
  documentTitle: "Kalibratiecertificaat",
  htmlTitle: "Kalibratiecertificaat {number}",
  endOfCertificate: "Einde van het certificaat",
  runningHeaderAccredited:
    "Kalibratielaboratorium, door de Cgcre geaccrediteerd volgens ABNT NBR ISO/IEC 17025 onder nummer {number}",
  runningHeaderAccreditedBody:
    "Kalibratielaboratorium, geaccrediteerd volgens {standard} door de accreditatie-instelling {body} onder nummer {number}",
  runningHeaderAccreditedUnnamedBody:
    "Kalibratielaboratorium, geaccrediteerd volgens {standard} onder nummer {number}",
  runningFooterPage: "Pagina {page} van {pages}",

  sectionCustomer: "Opdrachtgever",
  fieldCustomerName: "Statutaire naam",
  fieldTaxId: "Fiscaal nummer",
  fieldAddress: "Adres",

  sectionItem: "Kalibratieobject",
  fieldDescription: "Omschrijving",
  fieldManufacturer: "Fabrikant",
  fieldModel: "Type",
  fieldSerialNumber: "Serienummer",
  fieldTag: "Identificatie",
  fieldCapacity: "Maximaal weegvermogen",
  fieldDivision: "Werkelijke afleeseenheid",
  fieldInmetroRegistration: "Inmetro-registratie",
  fieldConditionOnReceipt: "Staat bij ontvangst",
  fieldAccessories: "Toebehoren",

  sectionDatesAndPlace: "Data en plaats",
  fieldReceivedAt: "Ontvangst",
  fieldPerformedAt: "Kalibratie",
  fieldIssuedAt: "Uitgifte",
  fieldCalibratingBody: "Kalibratielaboratorium",
  fieldCalibratingBodyTaxId: "CNPJ van het laboratorium",
  fieldCalibratingBodyIdentifier: "{label} van het laboratorium",
  fieldCalibratingBodyAddress: "Adres van het laboratorium",
  fieldLocation: "Plaats",
  placeAndDate: "{place}, {date}",

  sectionMethod: "Methode",
  fieldMethod: "Methode",
  fieldProcedure: "Procedure",
  fieldVersion: "Versie",
  fieldReferences: "Referenties",

  sectionEnvironment: "Omgevingscondities",
  fieldTemperature: "Temperatuur",
  fieldHumidity: "Relatieve vochtigheid",
  fieldPressure: "Luchtdruk",
  environmentOutOfLimits: "Condities buiten de grenzen — motivering",

  sectionStandards: "Normalen en herleidbaarheid",
  columnStandard: "Normaal",
  columnStandardCertificate: "Certificaat",
  columnTraceability: "Herleidbaarheid",
  columnValidUntil: "Geldig tot",
  traceabilityVerified:
    "De uitgevoerde metingen zijn metrologisch herleidbaar naar het Internationale Stelsel van Eenheden (SI) via de in dit certificaat vermelde normalen, gekalibreerd door geaccrediteerde laboratoria: {laboratories}.",
  traceabilityProvider: "{name} (accreditatie {number})",

  verificationLabel: "Echtheidscontrole",
  verificationHint:
    "Controleer de geldigheid en de inhoud van dit certificaat, en vergelijk het ontvangen bestand met het bestand dat het laboratorium heeft uitgegeven, op:",

  resultsTableBefore: "Resultaten vóór justering",
  resultsTableAfter: "Resultaten na justering",
  resultsTableSingle: "Kalibratieresultaten",
  columnPoint: "Meetpunt",
  columnReferenceValue: "Conventionele waarde",
  columnIndication: "Aanwijzing",
  columnError: "Meetfout",
  columnMeasuredValue: "Meetwaarde",
  pointFallback: "Meetpunt {n}",

  sectionRepeatability: "Herhaalbaarheid",
  columnCondition: "Conditie",
  columnReadingPrefix: "Aflezing ",
  columnRepeatability: "Herhaalbaarheid",
  conditionFallback: "Conditie {n}",
  sectionEccentricity: "Excentriciteit",
  columnPosition: "Positie",
  columnBeforeAdjustment: "Vóór justering",
  columnAfterAdjustment: "Na justering",
  maxEccentricityPrefix: "Grootste excentriciteitsafwijking: ",
  columnEccentricityDifference: "Verschil met het midden (ΔI_ecc)",
  columnFitParameter: "Parameter",
  columnFitValue: "Waarde",
  columnFitStandardUncertainty: "Standaardonzekerheid",
  columnFitApproximated: "Benaderde waarde",
  curveFitStated:
    "De benadering {equation}, met de kleinste-kwadratenmethode aangepast aan de {count} kalibratiepunten, elk gewogen met het omgekeerde van het kwadraat van zijn standaardonzekerheid, geldt voor {x} van {low} tot {high}.",
  curveFitResiduals:
    "De benadering {equation}, met de kleinste-kwadratenmethode aangepast aan de {count} kalibratiepunten, met de onzekerheid geschat uit de spreiding van de punten rond de curve ({dof} vrijheidsgraden), geldt voor {x} van {low} tot {high}.",
  curveFitCoverage:
    "De uitgebreide onzekerheid van de benaderde waarde in elk punt is U = k·u, met k = {k}, voor een dekkingswaarschijnlijkheid van ongeveer {percent} %; ze omvat niet de onzekerheid van de aflezing waarbij de benadering wordt gebruikt.",
  curveFitShared:
    "De kalibratiepunten delen {quantities}, die tot {share} % van de variantie van een punt uitmaken; de aanpassing weegt de punten als onafhankelijk, en de onzekerheden van de benadering tellen dat gedeelde deel opnieuw op als volledig gecorreleerd tussen de punten, zonder de verkleining die de aanpassing het geeft, zodat ze niet te klein zijn.",
  curveFitScatter:
    "De punten spreiden meer rond de benadering dan hun standaardonzekerheden verklaren; de standaardafwijking van die spreiding, s = {s}, is daarom kwadratisch gecombineerd met de standaardonzekerheid van elk punt, en de benadering is opnieuw aangepast met de resulterende onzekerheden.",
  eccentricityDiagramLabel: "Positie van de aanwijsinrichting",
  positionFallback: "Positie {n}",

  sectionUncertainty: "Meetonzekerheid",
  coverageProbabilityApproximate:
    "een dekkingswaarschijnlijkheid van ongeveer {percent} %",
  coverageProbabilityPerPoint:
    "een voor elk meetpunt in de berekening vastgelegde dekkingswaarschijnlijkheid",
  coveragePerPointStudent:
    "De vermelde meetonzekerheid is de uitgebreide meetonzekerheid, verkregen door de gecombineerde standaardonzekerheid te vermenigvuldigen met de dekkingsfactor k die voor elk meetpunt in de resultatentabel is vermeld en die voor een t-verdeling met het in de resultatentabel vermelde effectieve aantal vrijheidsgraden ν(eff) overeenkomt met {probability}.",
  coveragePerPointNormal:
    "De vermelde meetonzekerheid is de uitgebreide meetonzekerheid, verkregen door de gecombineerde standaardonzekerheid te vermenigvuldigen met de dekkingsfactor k die voor elk meetpunt in de resultatentabel is vermeld en die voor een normale verdeling overeenkomt met {probability}.",
  coverageInfiniteDof:
    "De vermelde meetonzekerheid is de uitgebreide meetonzekerheid, verkregen door de gecombineerde standaardonzekerheid te vermenigvuldigen met de dekkingsfactor k = {k}, bij ν(eff) = ∞ effectieve vrijheidsgraden, die voor een normale verdeling overeenkomt met {probability}.",
  coverageStudentDof:
    "De vermelde meetonzekerheid is de uitgebreide meetonzekerheid, verkregen door de gecombineerde standaardonzekerheid te vermenigvuldigen met de dekkingsfactor k = {k}, die voor een t-verdeling met ν(eff) = {dof} effectieve vrijheidsgraden overeenkomt met {probability}.",
  coverageStudentDofAbove:
    "De vermelde meetonzekerheid is de uitgebreide meetonzekerheid, verkregen door de gecombineerde standaardonzekerheid te vermenigvuldigen met de dekkingsfactor k = {k}, die voor een t-verdeling met meer dan {cap} effectieve vrijheidsgraden (ν(eff) > {cap}) overeenkomt met {probability}.",
  coverageStudentPerPointDof:
    "De vermelde meetonzekerheid is de uitgebreide meetonzekerheid, verkregen door de gecombineerde standaardonzekerheid te vermenigvuldigen met de dekkingsfactor k = {k}, die voor een t-verdeling met het voor elk meetpunt in de resultatentabel vermelde effectieve aantal vrijheidsgraden ν(eff) overeenkomt met {probability}.",
  coverageFactorStated:
    "De vermelde meetonzekerheid is de uitgebreide meetonzekerheid, verkregen door de gecombineerde standaardonzekerheid te vermenigvuldigen met de dekkingsfactor k = {k}, zodanig dat de dekkingswaarschijnlijkheid overeenkomt met ongeveer {percent} %.",
  coverageFactorPerPoint:
    "De vermelde meetonzekerheid is de uitgebreide meetonzekerheid, verkregen door de gecombineerde standaardonzekerheid te vermenigvuldigen met de dekkingsfactor k die voor elk meetpunt in de resultatentabel is vermeld, zodanig dat de dekkingswaarschijnlijkheid overeenkomt met ongeveer {percent} %.",
  coverageDominantDistribution:
    "De vermelde meetonzekerheid is de uitgebreide meetonzekerheid, verkregen door de gecombineerde standaardonzekerheid te vermenigvuldigen met de dekkingsfactor k = {k}, die is afgeleid uit de {distribution} verdeling van de bijdrage die de gecombineerde onzekerheid domineert, samen met de overige bijdragen, voor {probability}.",
  coverageDominantPerPoint:
    "De vermelde meetonzekerheid is de uitgebreide meetonzekerheid, verkregen door de gecombineerde standaardonzekerheid te vermenigvuldigen met de dekkingsfactor k die voor elk meetpunt in de resultatentabel is vermeld en die, op de punten waar een rechthoekige, driehoekige of U-vormige bijdrage de gecombineerde onzekerheid domineert, is afgeleid uit de verdeling van die bijdrage samen met de overige bijdragen en, op de andere punten, uit een t-verdeling met het in de resultatentabel vermelde effectieve aantal vrijheidsgraden ν(eff), voor {probability}.",
  coverageDominantKeptStudent:
    "Waar een bijdrage met een {distribution} verdeling de gecombineerde onzekerheid domineert, is de factor van de t-verdeling groter dan die van die verdeling, en is de dekkingswaarschijnlijkheid van het interval groter dan ongeveer {percent} %.",
  distributionRectangular: "rechthoekige",
  distributionTriangular: "driehoekige",
  distributionUShaped: "U-vormige",
  coverageEvaluationGuide:
    "De standaardmeetonzekerheid is bepaald volgens publicatie EA-4/02.",
  coverageStatementForTable: "{table}: {statement}",

  sectionMethodDeviations: "Afwijkingen van de methode",
  sectionConformity: "Conformiteitsverklaring",
  fieldConformityVerdict: "Uitkomst",
  fieldConformityAppliesTo: "Van toepassing op",
  fieldConformitySpecification: "Specificatie",
  fieldConformityDecisionRule: "Beslisregel",
  fieldConformanceProbability: "Conformiteitswaarschijnlijkheid",
  conformityVerdictAll: "Conform in alle punten",
  conformityOutcomePass: "Conform",
  conformityOutcomeConditionalPass: "Voorwaardelijk conform",
  conformityOutcomeConditionalFail: "Voorwaardelijk niet conform",
  conformityOutcomeFail: "Niet conform",
  conformityOutcomeUndetermined: "Niet bepaald",
  conformityOutcomeAt: "{outcome} in {points}",
  conformityListSeparator: "; ",
  conformityAppliesTo: "{result} ({table}), in de punten {points}",
  conformityRuleSimple:
    "Eenvoudige acceptatie (ILAC-G8:09/2019, 4.2.1; JCGM 106:2012, 8.2): een resultaat is conform wanneer de meetwaarde in het tolerantie-interval ligt, de grenzen inbegrepen.",
  conformityRuleGuardedAcceptance:
    "Acceptatie met beschermingsband w = {multiplier} × U (ILAC-G8:09/2019, 4.2.2; JCGM 106:2012, 8.3.2): een resultaat is conform wanneer de meetwaarde in het tolerantie-interval en ten minste w van elke grens ligt.",
  conformityRuleGuardedRejection:
    "Verwerping met beschermingsband w = {multiplier} × U (JCGM 106:2012, 8.3.3): een resultaat is niet conform wanneer de meetwaarde meer dan w buiten het tolerantie-interval ligt.",
  conformityRuleNonBinary:
    "Niet-binaire regel met beschermingsband w = {multiplier} × U (ILAC-G8:09/2019, 4.2.3): conform wanneer de meetwaarde in het tolerantie-interval en ten minste w van elke grens ligt; voorwaardelijk conform wanneer zij in het interval binnen w van een grens ligt; voorwaardelijk niet conform wanneer zij ten hoogste w buiten het interval ligt; niet conform wanneer zij meer dan w buiten het interval ligt.",
  conformityRuleCustomerAgreed:
    "De vermenigvuldigingsfactor van de beschermingsband is met de klant overeengekomen.",
  conformityRiskFalseAccept:
    "In geen enkel punt is de kans dat een geaccepteerd item niet conform is groter dan {bound} %, de grens die ILAC-G8:09/2019 (tabel 1) aan deze beschermingsband verbindt; de kans is in elk geaccepteerd punt berekend met de verdeling van het resultaat, met elke tolerantiegrens meegeteld.",
  conformityRiskFalseReject:
    "In geen enkel punt is de kans dat een verworpen item conform is groter dan {bound} %, de grens die ILAC-G8:09/2019 (tabel 1) aan deze beschermingsband verbindt; de kans is in elk verworpen punt berekend met de verdeling van het resultaat, met elke tolerantiegrens meegeteld.",
  conformityRiskNotClaimed:
    "De risicogrens die ILAC-G8:09/2019 (tabel 1) aan deze beschermingsband verbindt, veronderstelt één tolerantiegrens en een normale verdeling van de meetresultaten; het risico, in elk punt berekend met de verdeling van het resultaat en met elke tolerantiegrens meegeteld, blijft niet in elk punt van dit certificaat binnen die grens; daarom wordt de conformiteitswaarschijnlijkheid van elk punt vermeld.",
  conformanceProbabilityAt: "{point}: {percent} %",
  conformanceProbabilityBasis:
    "Dit is de kans dat de waarde van de meetgrootheid in het tolerantie-interval ligt (JCGM 106:2012, 7.1), berekend met de verdeling van elk resultaat: de t-verdeling bij de vrijheidsgraden waarbij de dekkingsfactor is bepaald, of de verdeling van de bijdrage die de gecombineerde standaardonzekerheid domineert (EA-4/02 M:2022, S9.14).",
  sectionObservations: "Opmerkingen",

  supersedes: "Dit certificaat vervangt certificaat {original}.",
  supersedesWithReason:
    "Dit certificaat vervangt certificaat {original} ({reason}).",

  declarationResultsScope:
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde object, in de staat en onder de condities waarin het is ontvangen.",
  declarationReproduction:
    "Dit certificaat mag uitsluitend in zijn geheel worden gereproduceerd. Gedeeltelijke reproductie vereist de schriftelijke toestemming van het laboratorium.",
  declarationLegalMetrology:
    "Dit certificaat vervangt geen keuring, heeft geen geldigheid voor de wettelijke metrologie en geeft geen toestemming voor het gebruik van het meetinstrument in transacties met consumenten.",
  prescribedTranslation: "Vertaling: {text}",
  declarationCgcreIlacMra:
    "De Cgcre heeft de overeenkomst voor wederzijdse erkenning van ILAC (ILAC MRA) ondertekend.",
  declarationNotAccredited:
    "De resultaten in dit certificaat vallen niet onder de accreditatie door Cgcre/Inmetro.",
  declarationNotCoveredBody:
    "De resultaten in dit certificaat vallen niet onder de accreditatie van het laboratorium ({body}).",
  declarationNotCovered:
    "De resultaten in dit certificaat vallen niet onder de accreditatie van het laboratorium.",
  declarationOutsideScope:
    "Dit certificaat wordt uitgegeven buiten de accreditatiescope van het laboratorium.",
  outsideScopePointsNote:
    "De met * gemarkeerde meetpunten vallen buiten de accreditatiescope van het laboratorium.",
  accreditationMarkNumberLabel: "Accreditatienr.",

  provenanceEngine: "rekenkern {version}",
  provenanceMethod: "methode {fingerprint}",
  provenanceResult: "resultaat {fingerprint}",
  provenanceModule: "module SHA-256 {sha256}",
  provenanceModuleUnverified: "module SHA-256 {sha256} (niet geverifieerd)",
};
