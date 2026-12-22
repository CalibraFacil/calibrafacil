import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Kalibratie van multimeters (gelijkspanning) op basis van de aanwijsfout",
  description:
    "Kalibratie van digitale multimeters in gelijkspanning (DC) door directe vergelijking van de aanwijzing met een referentiebron/-kalibrator. Aanwijsfout E = gemiddelde aflezing − aangelegde waarde (EA-4/02, vgl. S9.1); onzekerheid door kwadratische sommatie van herhaalbaarheid/kortetermijninstabiliteit (type A), resolutie (rechthoekig, ½·resolutie/√3, EA-4/02) en het normaal (uitgebreide U uit het certificaat gedeeld door de k van dat certificaat, EA-4/02). De dekkingsfactor k volgt uit de t-verdeling van Student met het effectieve aantal vrijheidsgraden (Welch–Satterthwaite) voor ongeveer 95,45 %, zoals de cg-15 v3.0 aanbeveelt: bij 3 aflezingen is de herhaalbaarheid een type-A-bepaling op basis van minder dan tien waarnemingen, en een vaste k = 2 kan een dekkingswaarschijnlijkheid onder 95 % geven (EA-4/02). Alleen DC; AC uitgesteld. Concept in afwachting van metrologische beoordeling.",
  "field.pontos_tensao.label": "Kalibratiepunten voor gelijkspanning",
  "field.pontos_tensao.column.valor_referencia.label":
    "Aangelegde referentiespanning (conventionele waarde)",
  "field.pontos_tensao.column.incerteza_referencia.label":
    "Uitgebreide meetonzekerheid van het normaal (U)",
  "field.pontos_tensao.column.k_referencia.label":
    "Factor k uit het certificaat van het normaal",
  "field.pontos_tensao.column.resolucao.label": "Resolutie van het instrument",
  "field.pontos_tensao.column.leitura_1.label": "Aflezing 1",
  "field.pontos_tensao.column.leitura_2.label": "Aflezing 2",
  "field.pontos_tensao.column.leitura_3.label": "Aflezing 3",
  "model.erro_tensao.label": "Aanwijsfout (E)",
  "model.erro_tensao.quantity.V_i.label":
    "Gemiddelde aanwijzing van de multimeter",
  "model.erro_tensao.quantity.V_S.label":
    "Door de standaard aangelegde spanning",
  "model.erro_tensao.quantity.dV_res.label": "Resolutie van de multimeter",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "De kalibratie wordt uitgevoerd door directe vergelijking van de aangelegde referentiegelijkspanning (bron/kalibrator) met de aanwijzing van de multimeter. De aanwijsfout is E = gemiddelde aflezing − aangelegde waarde (EA-4/02 §S9.3, vgl. S9.1).",
  "certificate.section.1.title": "SYMBOLEN",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Conventionele waarde van de aangelegde referentiespanning.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition": "Aanwijsfout (aanwijzing − VC).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Uitgebreide meetonzekerheid (U = k·u_c), met k vermeld bij het resultaat.",
  "certificate.section.2.title": "MEETONZEKERHEID",
  "certificate.section.2.paragraph.0":
    "De gecombineerde standaardonzekerheid is bepaald volgens EA-4/02, door kwadratische sommatie van de bijdragen van herhaalbaarheid/kortetermijninstabiliteit, resolutie (rechthoekige component met halve breedte ½·resolutie, EA-4/02 §S9.7) en het referentienormaal (EA-4/02 §S9.6); de drie gerapporteerde bijdragen volgen cg-15 v3.0 §5.2.3.1.",
  "certificate.section.2.paragraph.1":
    "De dekkingsfactor k is die van de t-verdeling van Student met het effectieve aantal vrijheidsgraden ν(eff) van de gecombineerde standaardonzekerheid (formule van Welch–Satterthwaite, EA-4/02 Bijlage E), voor een dekkingswaarschijnlijkheid van ongeveer 95 %, zoals de cg-15 v3.0 §5.2.3.4 (Opmerking) aanbeveelt. Bij 3 aflezingen is de herhaalbaarheid een type-A-bepaling op basis van minder dan tien waarnemingen, en aan het betrouwbaarheidscriterium van EA-4/02 §5.3 voor k = 2 is niet voldaan: waar de herhaalbaarheid in het budget meeweegt, zou k = 2 een dekkingswaarschijnlijkheid onder 95 % geven (EA-4/02 §5.4).",
  "certificate.section.2.paragraph.2":
    "Waar de resolutie overheerst (de overige bijdragen samen ten hoogste 0,3 maal die bijdrage), is de resulterende verdeling in wezen rechthoekig en is de methode van de effectieve vrijheidsgraden niet van toepassing (EA-4/02 §S9.11 en §S9.14): k is dan die van de rechthoekige verdeling, 1,65 voor 95 % (EA-4/02 §S9.12), en de onzekerheidsverklaring vermeldt dat hij uit die verdeling komt. De methode neemt de factor van de verdeling alleen wanneer het interval dat hij geeft de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt (voor een rechthoekige bijdrage bij 95,45 %, wanneer de overige samen hoogstens 0,114 ervan bedragen); anders houdt ze de factor van Student, en het certificaat zegt dat het interval meer dan de opgegeven waarschijnlijkheid dekt.",
  "certificate.section.2.paragraph.3":
    "Alleen van toepassing op gelijkspanning; AC uitgesteld. Situatieafhankelijke bijdragen (drift, offset/niet-lineariteit/versterking, omgevingstemperatuur en netspanning van de kalibrator — EA-4/02 §S9.8; thermische EMK — cg-15 v3.0 §3.4.2.1) worden door het laboratorium meegenomen wanneer zij van toepassing zijn (zie de lijst “Weggelaten componenten” van de methode).",
  "certificate.section.3.item.0":
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde instrument, op het moment van de kalibratie (cg-15 v3.0 §5.2.4.1).",
  "certificate.section.3.item.1":
    "Dit certificaat is niet geldig voor doeleinden van de wettelijke metrologie.",
  "scenario.ponto_10V.label":
    "Punt van 10 V DC, U_normaal 5 mV (k=2), resolutie 1 mV",
  "scenario.ponto_10V_repeti_domina.label":
    "Punt van 10 V DC waarin de herhaalbaarheid overheerst: U_normaal 0,2 mV (k=2), resolutie 0,01 mV",
  "governance.summary":
    "Kalibratie van een digitale multimeter bij gelijkspanning via de aanwijsfout. CONCEPT in afwachting van metrologische beoordeling: kwadratische som (RSS) van herhaalbaarheid/instabiliteit (type A), resolutie (rechthoekig ½·resolutie/√3, EA-4/02) en de normaal (U van het certificaat ÷ de eigen k van dat certificaat, EA-4/02). De factor k volgt uit de t-verdeling met het effectieve aantal vrijheidsgraden (Welch–Satterthwaite), zoals de cg-15 v3.0 aanbeveelt: bij 3 aflezingen kan een vaste k = 2 U onderschatten waar de herhaalbaarheid meeweegt.",
  "governance.measurand":
    "E = gemiddelde aflezing − aangelegde waarde (EA-4/02, vgl. S9.1)",
  "governance.source.0.section":
    "OPMERKING over de resolutie van de DMM en de dekkingsfactor",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v3.0 (02/2015)",
  "governance.source.1.section": "Supplement 2",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 vgl. (S9.1)",
  "governance.conformance.0.note":
    "Het model van de aanwijsfout E = aflezing − aangelegde waarde volgt vgl. (S9.1): E_X = Vi_X − V_S (+ correcties). De cg-15 geeft alleen de kolomkoppen van het certificaat, niet het model.",
  "governance.conformance.1.ref": "cg-15 (onzekerheidscomponenten)",
  "governance.conformance.1.note":
    "De gerapporteerde onzekerheid houdt rekening met de resolutie en de kortetermijninstabiliteit van het instrument, kwadratisch opgeteld bij de component van het normaal (kalibratie). Dit zijn de drie hier gemodelleerde componenten.",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (resolutie)",
  "governance.conformance.2.note":
    "De correctie voor de resolutie heeft grenzen van ½ van het minst significante cijfer (½·resolutie) ⇒ RECHTHOEKIGE component u = (resolutie/2)/√3. (De OPMERKING in de cg-15 gaat over de dekkingsfactor, niet over de deler voor de resolutie.)",
  "governance.conformance.3.ref":
    "EA-4/02 M:2022 (onzekerheid van de kalibrator)",
  "governance.conformance.3.note":
    "Het certificaat van de kalibrator vermeldt zijn EIGEN dekkingsfactor (k=2 in het voorbeeld uit EA-4/02). Daarom geldt u_referencia = incerteza_referencia / k_referencia — k wordt ingevoerd, niet op 2 vastgezet.",
  "governance.conformance.4.ref": "cg-15 + EA-4/02 (factor k)",
  "governance.conformance.4.note":
    "De cg-15 v3.0 plaatst de factor voor 95 % tussen 1,65 (rechthoekige component overheerst) en 2 (normale component overheerst), stelt dat er geen gesloten formule voor k bestaat en BEVEELT AAN k te kiezen uit de t-verdeling met het effectieve aantal vrijheidsgraden ν_eff. De EA-4/02 staat een vaste k = 2 alleen toe als geen bijdrage afkomstig is van een type-A-bepaling op basis van minder dan tien waarnemingen; hier zijn het 3 aflezingen. Vandaar k = t(ν_eff) volgens Welch–Satterthwaite, dezelfde weg als bij kracht/frequentie/weging.",
  "governance.conformance.5.ref": "cg-15 (vermelding van de onzekerheid)",
  "governance.conformance.5.note":
    "Standaardverklaring van de uitgebreide meetonzekerheid: U is de standaardonzekerheid vermenigvuldigd met de dekkingsfactor k, zodanig dat de dekkingswaarschijnlijkheid overeenkomt met ongeveer 95 %.",
  "governance.conformance.6.ref":
    "EA-4/02 en NIT-DICLA-021 (vrijheidsgraden van k)",
  "governance.conformance.6.note":
    "Verklaarde regel voor de vrijheidsgraden van de dekkingsfactor: afgekapt. De factor k van de t-verdeling wordt genomen bij de effectieve vrijheidsgraden, afgekapt tot het naastlagere gehele getal, zoals EA-4/02 en NIT-DICLA-021 voorschrijven voor het aflezen van hun tabel van dekkingsfactoren en zoals de GUM toestaat; het certificaat drukt dat gehele getal af. Deze methode is geschreven voor laboratoria die volgens de regels van EA of Cgcre geaccrediteerd zijn; daarbuiten staat de GUM ook de fractionele regel toe, die het laboratorium in de methode kan verklaren.",
  "governance.conformance.7.ref":
    "EA-4/02 en EURAMET cg-18 (dominante bijdrage)",
  "governance.conformance.7.note":
    "Verklaarde keuze wanneer één rechthoekige, driehoekige of U-vormige bijdrage domineert (de overige samen ten hoogste 0,3 maal die bijdrage): de factor van die verdeling. De uitkomst is dan in wezen verdeeld zoals die bijdrage en de methode van de effectieve vrijheidsgraden is niet van toepassing; k is de factor van de verdeling voor de verklaarde waarschijnlijkheid (1,65 voor de rechthoekige bij 95 %), en het certificaat vermeldt uit welke verdeling hij komt. De motor herkent de dominante bijdrage; het beoordelingsscherm toont haar. De methode neemt de factor van de verdeling alleen wanneer het interval dat hij geeft de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt (voor een rechthoekige bijdrage bij 95,45 %, wanneer de overige samen hoogstens 0,114 ervan bedragen); anders houdt ze de factor van Student, en het certificaat zegt dat het interval meer dan de opgegeven waarschijnlijkheid dekt.",
  "governance.verificar.0.ref": "cg-15 Tabellen 1–2",
  "governance.verificar.0.item":
    "TOEPASSINGSGEBIED: alleen gelijkspanning (de cg-15 behandelt ook gelijkstroom, weerstand en wisselspanning/-stroom — Tabellen 1–2). AC UITGESTELD naar v1. Gelijkstroom en weerstand gebruiken hetzelfde model van aanwijsfout + RSS met hun eigen eenheden (afzonderlijke sjablonen, toe te voegen na beoordeling).",
  "governance.verificar.1.ref":
    "EA-4/02 M:2022 (onzekerheid van de kalibrator)",
  "governance.verificar.1.item":
    "De UITGEBREIDE meetonzekerheid U uit het certificaat van de kalibrator (incerteza_referencia) wordt automatisch ingevuld vanuit het geselecteerde referentienormaal (bewerkbaar) en hieronder teruggerekend naar de standaardonzekerheid met de k van dat certificaat; controleer deze aan de hand van het certificaat.",
  "governance.verificar.2.ref": "cg-15 (kortetermijninstabiliteit)",
  "governance.verificar.2.item":
    "3 herhaalde aflezingen; rekenkundig gemiddelde. De cg-15 behandelt de kortetermijninstabiliteit van de aflezing als component van het budget.",
  "governance.verificar.3.item":
    "n=3 vast om overeen te komen met de 3 aflezingskolommen.",
  "governance.verificar.4.item":
    "Standaardonzekerheid van het GEMIDDELDE = s/√n (n=3). Als het gerapporteerde resultaat op een enkele aflezing betrekking heeft, zou EA-4/02 s rechtstreeks gebruiken.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (referentienormaal)",
  "governance.verificar.5.item":
    "De conventionele waarde, de uitgebreide meetonzekerheid U en de factor k van de kalibrator/het referentienormaal worden automatisch ingevuld vanuit het geselecteerde referentienormaal (bewerkbaar); controleer ze vóór uitgifte aan de hand van het certificaat van de kalibrator.",
  "governance.verificar.6.ref":
    "EA-4/02 M:2022 + cg-15 (situatieafhankelijke bijdragen)",
  "governance.verificar.6.item":
    "Tel situatieafhankelijke componenten op wanneer de opstelling dat vereist: de correcties van de kalibrator uit EA-4/02 (drift sinds de laatste kalibratie, offset/niet-lineariteit/versterking, omgevingstemperatuur, netspanning, ingangsbelasting) en de thermische EMK (niet-genulde nul, cg-15). Niet gemodelleerd — zie Weggelaten componenten.",
  "governance.verificar.7.ref": "cg-15 + EA-4/02 (factor k)",
  "governance.verificar.7.item":
    "Onderbouwd BESLUIT (geen open punt): k volgt uit de t-verdeling met ν_eff, zoals de cg-15 v3.0 aanbeveelt, behalve waar de resolutie overheerst (de overige bijdragen samen ten hoogste 0,3 maal die bijdrage): de uitkomst is dan in wezen rechthoekig, de methode van de effectieve vrijheidsgraden is niet van toepassing en k is die van de rechthoekige verdeling, 1,65 bij 95 %, zoals EA-4/02 doet in het voorbeeld van 100 V. De motor herkent dat geval en het beoordelingsscherm toont het. De methode neemt de factor van de verdeling alleen wanneer het interval dat hij geeft de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt (voor een rechthoekige bijdrage bij 95,45 %, wanneer de overige samen hoogstens 0,114 ervan bedragen); anders houdt ze de factor van Student, en het certificaat zegt dat het interval meer dan de opgegeven waarschijnlijkheid dekt.",
  "governance.omitted.0.appliesWhen":
    "kalibrator buiten het kalibratievenster of met een relevante drifthistorie",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (drift van de kalibrator)",
  "governance.omitted.0.component":
    "Drift van de kalibrator sinds de laatste kalibratie — rechthoekige component van de correctie δV_S (niet gemodelleerd; de grootte wordt door het laboratorium ingevoerd).",
  "governance.omitted.1.appliesWhen":
    "gebruik buiten de condities van de nauwkeurigheidsspecificatie van de kalibrator, of een punt ver van de justeerpunten",
  "governance.omitted.1.ref":
    "EA-4/02 M:2022 (offset, niet-lineariteit en versterking)",
  "governance.omitted.1.component":
    "Effect van offset, niet-lineariteit en versterkingsverschillen van de kalibrator — rechthoekige component van de correctie δV_S.",
  "governance.omitted.2.appliesWhen":
    "omgevingstemperatuur buiten het bereik van de specificatie van de kalibrator (bijv. 18 °C tot 23 °C)",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (omgevingstemperatuur)",
  "governance.omitted.2.component":
    "Afwijking van de omgevingstemperatuur buiten het gespecificeerde bereik van de kalibrator — rechthoekige component van de correctie δV_S.",
  "governance.omitted.3.appliesWhen":
    "netspanning buiten het bereik van de specificatie van de kalibrator (bijv. 210 V tot 250 V)",
  "governance.omitted.3.ref": "EA-4/02 M:2022 (netspanning)",
  "governance.omitted.3.component":
    "Afwijking van de netspanning die de kalibrator voedt buiten het gespecificeerde bereik — rechthoekige component van de correctie δV_S.",
  "governance.omitted.4.appliesWhen":
    "belastingsweerstand op de klemmen van de kalibrator onder het gespecificeerde minimum (bijv. < 100 kΩ)",
  "governance.omitted.4.ref": "EA-4/02 M:2022 (ingangsbelasting)",
  "governance.omitted.4.component":
    "Effect van de ingangsbelasting door de eindige ingangsweerstand van de DMM — component van de correctie δV_S.",
  "governance.omitted.5.appliesWhen": "niet-genulde nul volgens cg-15",
  "governance.omitted.5.ref": "cg-15 (thermische EMK)",
  "governance.omitted.5.component":
    "Thermische elektromotorische kracht (EMK) — niet-genulde nul.",
  "governance.omitted.6.appliesWhen":
    "kalibratie in wisselstroom/-spanning (AC)",
  "governance.omitted.6.ref": "cg-15 Tabellen 1–2",
  "governance.omitted.6.component":
    "Wisselspanning/-stroom, reactantie en fase — methode alleen voor DC; AC uitgesteld naar v1.",
  "governance.workedExample.source":
    "Onafhankelijk herberekend: packages/method-templates/reference/independent-reference.py (exacte breuken en mpmath, zonder code van het product) uit de formules en de invoer van het voorbeeld; de test toetst elk opgegeven getal eraan",
};
