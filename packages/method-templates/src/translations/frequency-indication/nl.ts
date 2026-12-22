import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Kalibratie van toerentellers op basis van de aanwijsfout",
  description:
    "Kalibratie van toerentellers door directe vergelijking van het aangewezen toerental met een referentie (rpm). Aanwijsfout E = gemiddelde aflezing − referentiewaarde; uitgebreide meetonzekerheid uit herhaalbaarheid (type A), resolutie van het instrument, de bijdrage van het normaal (U uit het certificaat ÷ de k van dat certificaat), drift/veroudering van het normaal en afleesresolutie van het normaal, kwadratisch gesommeerd (EA-4/02). Dekkingsfactor k via Welch–Satterthwaite + Student-t bij 95,45 % (EA-4/02 Bijlage E). Er is geen specifieke vakrichtlijn voor frequentie/toerental — alleen de generieke EA-4/02. Concept in afwachting van metrologische beoordeling.",
  "field.pontos_rotacao.label": "Kalibratiepunten voor toerental",
  "field.pontos_rotacao.column.valor_referencia.label":
    "Referentietoerental (conventionele waarde)",
  "field.pontos_rotacao.column.incerteza_referencia.label":
    "Uitgebreide meetonzekerheid van het normaal (U)",
  "field.pontos_rotacao.column.k_referencia.label":
    "Factor k uit het certificaat van het normaal",
  "field.pontos_rotacao.column.resolucao.label": "Resolutie van het instrument",
  "field.pontos_rotacao.column.deriva_padrao.label":
    "Drift-/verouderingsgrens van het referentienormaal (± grootste verandering)",
  "field.pontos_rotacao.column.u_resolucao_referencia.label":
    "Onzekerheid door de afleesresolutie van het normaal",
  "field.pontos_rotacao.column.leitura_1.label": "Aflezing 1",
  "field.pontos_rotacao.column.leitura_2.label": "Aflezing 2",
  "field.pontos_rotacao.column.leitura_3.label": "Aflezing 3",
  "model.erro_rotacao.label": "Aanwijsfout (E)",
  "model.erro_rotacao.quantity.n_i.label":
    "Gemiddelde aanwijzing van de toerenteller",
  "model.erro_rotacao.quantity.n_ref.label": "Referentietoerental",
  "model.erro_rotacao.quantity.dn_res.label": "Resolutie van de toerenteller",
  "model.erro_rotacao.quantity.dn_deriva.label":
    "Drift en veroudering van de referentiestandaard",
  "model.erro_rotacao.quantity.dn_res_ref.label":
    "Afleesresolutie van de referentiestandaard",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "De kalibratie wordt uitgevoerd door directe vergelijking van het referentietoerental met de aanwijzing van de toerenteller. De aanwijsfout is E = gemiddelde aanwijzing − referentiewaarde.",
  "certificate.section.1.title": "SYMBOLEN",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Conventionele waarde van het referentietoerental.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition": "Aanwijsfout (aanwijzing − VC).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Uitgebreide meetonzekerheid (U = k·u_c), met k vermeld bij het resultaat.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Dekkingsfactor via Student-t bij ≈95,45 % (Welch–Satterthwaite); varieert met het effectieve aantal vrijheidsgraden.",
  "certificate.section.2.title": "MEETONZEKERHEID",
  "certificate.section.2.paragraph.0":
    "De gecombineerde standaardonzekerheid is bepaald volgens EA-4/02 (§4.1), door kwadratische sommatie van de bijdragen van herhaalbaarheid (type A), resolutie van het instrument, referentienormaal, drift/veroudering van het normaal en afleesresolutie van het normaal.",
  "certificate.section.2.paragraph.1":
    "De uitgebreide meetonzekerheid is U = k·u_c, waarbij de dekkingsfactor k is bepaald uit het effectieve aantal vrijheidsgraden (Welch–Satterthwaite) en de Student-t-verdeling voor een dekkingswaarschijnlijkheid van ongeveer 95,45 % (EA-4/02 Bijlage E). Omdat de proef 3 aflezingen gebruikt (minder dan 10 waarnemingen), is een vaste k = 2 niet van toepassing (EA-4/02 §5.3): k nadert 2 wanneer de type B-termen overheersen en neemt toe wanneer de herhaalbaarheid overheerst. Waar een rechthoekige bijdrage overheerst (de overige samen ten hoogste 0,3 maal die bijdrage), is k de factor van de rechthoekige verdeling, 1,65 voor 95 % (EA-4/02 §S9.14). De methode neemt de factor van de verdeling alleen wanneer het interval dat hij geeft de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt (voor een rechthoekige bijdrage bij 95,45 %, wanneer de overige samen hoogstens 0,114 ervan bedragen); anders houdt ze de factor van Student, en het certificaat zegt dat het interval meer dan de opgegeven waarschijnlijkheid dekt.",
  "certificate.section.2.paragraph.2":
    "Herleidbaarheid: het referentietoerental is herleidbaar naar het SI (seconde / hertz) via de kalibratieketen van het referentienormaal die in het certificaat daarvan is vermeld; deze methode voegt geen eigen tijd-/frequentienormaal toe. Er is geen specifieke vakrichtlijn voor toerental/frequentie — de generieke EA-4/02 is van toepassing, die mogelijk een vakspecifieke aanvulling nodig heeft (§1.1).",
  "certificate.section.2.paragraph.3":
    "Niet gemodelleerde vakspecifieke bijdragen (reproduceerbaarheid van montage/hoek, tijdbasis/gate-time, kwantisering van de stroboscoop bij optische tegenover contactopname) worden door het laboratorium meegenomen wanneer zij van toepassing zijn — zie de lijst “Weggelaten componenten” van de methode, die aangeeft waar en wanneer elk ervan van toepassing is.",
  "certificate.section.3.item.0":
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde instrument, op het moment van de kalibratie.",
  "certificate.section.3.item.1":
    "Dit certificaat is niet geldig voor doeleinden van de wettelijke metrologie.",
  "scenario.ponto_1500rpm.label":
    "Punt van 1500 rpm, U_normaal 1,0 rpm (k=2), resolutie 1 rpm",
  "scenario.ponto_1500rpm_repeti_domina.label":
    "Punt van 1500 rpm met U_normaal 0,02 rpm — herhaalbaarheid overheerst",
  "governance.summary":
    "Kalibratie van een toerenteller op basis van de aanwijsfout (rpm) door directe vergelijking met een referentietoerental. CONCEPT in afwachting van metrologische beoordeling: modelleert herhaalbaarheid, resolutie, referentienormaal, drift/veroudering van het normaal en afleesresolutie van het normaal; vakspecifieke bijdragen (reproduceerbaarheid, tijdbasis, kwantisering van de stroboscoop) zijn situatieafhankelijk (zie Weggelaten componenten). Er is geen specifieke vakrichtlijn — alleen de generieke EA-4/02.",
  "governance.measurand": "E = gemiddelde aflezing − referentiewaarde (rpm)",
  "governance.source.0.section": "Bijlage E (vgl. E.1 + Tabel E.1)",
  "governance.source.0.title": "EA-4/02",
  "governance.source.0.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 (kwadratische sommatie)",
  "governance.conformance.0.note":
    "De bijdragen worden kwadratisch gesommeerd (RSS) en de uitgebreide meetonzekerheid is U = k·u_c. Dit sjabloon sommeert herhaalbaarheid, resolutie, referentienormaal, drift/veroudering van het normaal en afleesresolutie van het normaal op deze wijze; k wordt berekend, niet op 2 vastgezet.",
  "governance.conformance.1.ref":
    "EA-4/02 M:2022 (onzekerheid van het normaal)",
  "governance.conformance.1.note":
    "De bijdrage van het referentienormaal neemt de standaardonzekerheid over ZOALS GEGEVEN door het certificaat: de uitgebreide meetonzekerheid uit het certificaat gedeeld door de factor k van DAT certificaat. Daarom geldt u_referencia = incerteza_referencia / k_referencia (k wordt ingevoerd, niet aangenomen).",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (resolutie)",
  "governance.conformance.2.note":
    "De resolutie van het instrument wordt behandeld als een rechthoekige verdeling met halve breedte resolutie/2, gedeeld door √3. Daarom geldt u_resolucao = (resolucao/2)/√3.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Bijlage E",
  "governance.conformance.3.note":
    "Een vaste k = 2 vereist dat geen enkele type A-term uit minder dan tien waarnemingen komt. Omdat de proef 3 aflezingen gebruikt (ν = n−1 = 2), wordt k verkregen via ν_eff volgens Welch–Satterthwaite (vgl. E.1) en Student-t bij 95,45 % (Tabel E.1); type B-termen hebben ν=∞.",
  "governance.conformance.4.ref": "EA-4/02 M:2022 (herleidbaarheid)",
  "governance.conformance.4.note":
    "Het referentietoerental is herleidbaar naar het SI (seconde / hertz) via de kalibratieketen van het normaal, vermeld in het certificaat van het normaal; deze methode voegt geen eigen tijd-/frequentienormaal toe. Er is geen specifieke vakrichtlijn voor toerental/frequentie: de generieke EA-4/02 is van toepassing, die mogelijk een vakspecifieke aanvulling nodig heeft.",
  "governance.conformance.5.ref":
    "EA-4/02 en NIT-DICLA-021 (vrijheidsgraden van k)",
  "governance.conformance.5.note":
    "Verklaarde regel voor de vrijheidsgraden van de dekkingsfactor: afgekapt. De factor k van de t-verdeling wordt genomen bij de effectieve vrijheidsgraden, afgekapt tot het naastlagere gehele getal, zoals EA-4/02 en NIT-DICLA-021 voorschrijven voor het aflezen van hun tabel van dekkingsfactoren en zoals de GUM toestaat; het certificaat drukt dat gehele getal af. Deze methode is geschreven voor laboratoria die volgens de regels van EA of Cgcre geaccrediteerd zijn; daarbuiten staat de GUM ook de fractionele regel toe, die het laboratorium in de methode kan verklaren.",
  "governance.conformance.6.ref":
    "EA-4/02 en EURAMET cg-18 (dominante bijdrage)",
  "governance.conformance.6.note":
    "Verklaarde keuze wanneer één rechthoekige, driehoekige of U-vormige bijdrage domineert (de overige samen ten hoogste 0,3 maal die bijdrage): de factor van die verdeling. De uitkomst is dan in wezen verdeeld zoals die bijdrage en de methode van de effectieve vrijheidsgraden is niet van toepassing; k is de factor van de verdeling voor de verklaarde waarschijnlijkheid (1,65 voor de rechthoekige bij 95 %), en het certificaat vermeldt uit welke verdeling hij komt. De motor herkent de dominante bijdrage; het beoordelingsscherm toont haar. De methode neemt de factor van de verdeling alleen wanneer het interval dat hij geeft de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt (voor een rechthoekige bijdrage bij 95,45 %, wanneer de overige samen hoogstens 0,114 ervan bedragen); anders houdt ze de factor van Student, en het certificaat zegt dat het interval meer dan de opgegeven waarschijnlijkheid dekt.",
  "governance.verificar.0.ref": "EA-4/02 M:2022 (referentienormaal)",
  "governance.verificar.0.item":
    "De conventionele waarde, de uitgebreide meetonzekerheid U en de factor k van het referentienormaal worden automatisch ingevuld vanuit het geselecteerde referentienormaal (bewerkbaar); controleer ze vóór uitgifte aan de hand van het certificaat van het normaal.",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (drift van het normaal)",
  "governance.verificar.1.item":
    "De drift-/verouderingsgrens van het referentienormaal (deriva_padrao), de grootste verwachte verandering ± tussen kalibraties, wordt rechthoekig ingevoerd, u = grens/√3; ze wordt automatisch ingevuld vanuit het geselecteerde referentienormaal wanneer het normaal een driftgrens vermeldt (bewerkbaar); 0 bij gebrek aan historie — controleer ze aan de hand van het certificaat.",
  "governance.verificar.2.ref":
    "EA-4/02 M:2022 (afleesresolutie van het normaal)",
  "governance.verificar.2.item":
    "In te voeren WAARDE: standaardonzekerheid van de AFLEESresolutie van het normaal (u_resolucao_referencia), wanneer de referentie wordt AFGELEZEN (stroboscoop/teller) in plaats van een gecertificeerde conventionele waarde. Gebruik 0 wanneer de referentie een gecertificeerd instelpunt is; vul anders de decimale positie van uw normaal in.",
  "governance.verificar.3.ref": "EA-4/02 M:2022 (herhaalbaarheid)",
  "governance.verificar.3.item":
    "Herhaalbaarheid (type A) gebruikt de standaardonzekerheid van het GEMIDDELDE = s/√n (n=3). Als het resultaat op een enkele aflezing betrekking heeft in plaats van op het gemiddelde, wordt s rechtstreeks gebruikt — beslispunt voor de beoordeling.",
  "governance.verificar.4.ref": "EA-4/02 M:2022 (geen vakrichtlijn)",
  "governance.verificar.4.item":
    "Er is geen specifieke EURAMET cg voor toerental/frequentie — alleen de generieke EA-4/02. De kalibratieprocedure, de opnamemethode (optisch tegenover contact) en de herleidbaarheid naar het SI (seconde/hertz) moeten door de metroloog worden bevestigd; vul de werkelijke procedurecode van het laboratorium in.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (vakspecifieke bijdragen)",
  "governance.verificar.5.item":
    "De vakspecifieke bijdragen (reproduceerbaarheid van montage/hoek, tijdbasis/gate-time, kwantisering van de stroboscoop) zitten NIET in het model; tel ze op wanneer het gebruik valt onder het geval dat in Weggelaten componenten is aangegeven.",
  "governance.omitted.0.appliesWhen":
    "gebruik met een andere montage/afleeshoek dan bij de kalibratie; tel de component op door meetseries op verschillende posities te herhalen",
  "governance.omitted.0.ref":
    "EA-4/02 M:2022 (reproduceerbaarheid van de montage)",
  "governance.omitted.0.component":
    "Reproduceerbaarheid van montage/opnamehoek — variatie bij het herpositioneren van de sensor op de as tussen meetseries",
  "governance.omitted.1.appliesWhen":
    "aflezing door pulstelling met een kort tijdvenster, waarbij de kwantisering van de tijdbasis relevant is ten opzichte van de resolutie",
  "governance.omitted.1.ref": "EA-4/02 M:2022 (tijdbasis)",
  "governance.omitted.1.component":
    "Tijdbasis / gate-time — telvenster van de frequentieteller van het normaal of van het instrument",
  "governance.omitted.2.appliesWhen":
    "optische opname met een stroboscoop (in plaats van een contactopnemer); tel de scanstap op als rechthoekig",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (stroboscoop)",
  "governance.omitted.2.component":
    "Kwantisering van de stroboscoop — frequentiestap van de scan bij optische opname met een stroboscoop",
  "governance.workedExample.source":
    "Onafhankelijk herberekend: packages/method-templates/reference/independent-reference.py (exacte breuken en mpmath, zonder code van het product) uit de formules en de invoer van het voorbeeld; de test toetst elk opgegeven getal eraan",
};
