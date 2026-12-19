import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Kalibratie van multimeters (gelijkspanning) op basis van de aanwijsfout",
  description:
    "Kalibratie van digitale multimeters in gelijkspanning (DC) door directe vergelijking van de aanwijzing met een referentiebron/-kalibrator. Aanwijsfout E = gemiddelde aflezing − aangelegde waarde (EA-4/02, vgl. S9.1); onzekerheid door kwadratische sommatie van herhaalbaarheid/kortetermijninstabiliteit (type A), resolutie (rechthoekig, ½·resolutie/√3, EA-4/02) en het normaal (uitgebreide U uit het certificaat gedeeld door de k van dat certificaat, EA-4/02). Bij een DMM met lage resolutie wordt het budget overheerst door de resolutie (in wezen rechthoekig): de methode met het effectieve aantal vrijheidsgraden uit Bijlage E is NIET van toepassing (EA-4/02) en de door de cg-15 aanbevolen factor k=2 wordt aangehouden. Alleen DC; AC uitgesteld. Concept in afwachting van metrologische beoordeling.",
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
  "formula.media.label": "Gemiddelde aanwijzing",
  "formula.erro.label": "Aanwijsfout (E)",
  "formula.desvio_padrao.label": "Experimentele standaarddeviatie",
  "formula.u_repetibilidade.label": "Onzekerheid door herhaalbaarheid (type A)",
  "formula.u_resolucao.label": "Onzekerheid door de resolutie",
  "formula.u_referencia.label": "Onzekerheid van het referentienormaal",
  "formula.u_combinada.label": "Gecombineerde standaardonzekerheid",
  "formula.u_expandida.label": "Uitgebreide meetonzekerheid (U)",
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
    "Uitgebreide meetonzekerheid (U = k·u_c), met k = 2.",
  "certificate.section.2.title": "MEETONZEKERHEID",
  "certificate.section.2.paragraph.0":
    "De gecombineerde standaardonzekerheid is bepaald volgens EA-4/02, door kwadratische sommatie van de bijdragen van herhaalbaarheid/kortetermijninstabiliteit, resolutie (rechthoekige component met halve breedte ½·resolutie, EA-4/02 §S9.7) en het referentienormaal (EA-4/02 §S9.6); de drie gerapporteerde bijdragen volgen cg-15 §5.1.5.1.",
  "certificate.section.2.paragraph.1":
    "Bij een multimeter met lage resolutie wordt het budget overheerst door de resolutie en is de resulterende verdeling in wezen rechthoekig. In dat geval is de methode met het effectieve aantal vrijheidsgraden uit Bijlage E van EA-4/02 niet van toepassing (EA-4/02 §S9.11). De uitgebreide meetonzekerheid is vermeld als de standaardonzekerheid vermenigvuldigd met een dekkingsfactor k = 2, wat overeenkomt met een dekkingswaarschijnlijkheid van ten minste 95 % — de factor die de cg-15 §5.1.5.4 in het algemeen aanbeveelt; deze plaatst k tussen 1,65 (wanneer het rechthoekige deel overheerst) en 2 (wanneer het normale deel overheerst) en geeft aan dat er geen gesloten formule voor k bestaat.",
  "certificate.section.2.paragraph.2":
    "Opmerking: voor het specifieke voorbeeld van 100 V uit EA-4/02 §S9.12, dat door de resolutie wordt overheerst, rapporteert de richtlijn k = 1,65 (rechthoekige verdeling). Deze methode houdt k = 2 aan volgens de algemene aanbeveling van cg-15 §5.1.5.4 — door de metroloog per gebruiksbereik te bevestigen.",
  "certificate.section.2.paragraph.3":
    "Alleen van toepassing op gelijkspanning; AC uitgesteld. Situatieafhankelijke bijdragen (drift, offset/niet-lineariteit/versterking, omgevingstemperatuur en netspanning van de kalibrator — EA-4/02 §S9.8; thermische EMK — cg-15 §3.4.6.1) worden door het laboratorium meegenomen wanneer zij van toepassing zijn (zie de lijst “Weggelaten componenten” van de methode).",
  "certificate.section.3.item.0":
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde instrument, op het moment van de kalibratie (cg-15 §5.1.6.1).",
  "certificate.section.3.item.1":
    "Dit certificaat is niet geldig voor doeleinden van de wettelijke metrologie.",
  "scenario.ponto_10V.label":
    "Punt van 10 V DC, U_normaal 5 mV (k=2), resolutie 1 mV",
  "governance.summary":
    "Kalibratie van een digitale multimeter in gelijkspanning op basis van de aanwijsfout. CONCEPT in afwachting van metrologische beoordeling: kwadratische sommatie (RSS) van herhaalbaarheid/instabiliteit (type A), resolutie (rechthoekig ½·resolutie/√3, EA-4/02) en het normaal (U uit het certificaat ÷ de k van dat certificaat, EA-4/02). Omdat het budget door de resolutie wordt overheerst (in wezen rechthoekig), is Bijlage E van EA-4/02 niet van toepassing en wordt de door de cg-15 aanbevolen factor k=2 aangehouden.",
  "governance.measurand":
    "E = gemiddelde aflezing − aangelegde waarde (EA-4/02, vgl. S9.1)",
  "governance.source.0.section":
    "OPMERKING over de factor k voor een DMM met lage resolutie",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v2.0 (03/2011)",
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
    "Bij een DMM met lage resolutie wordt het budget overheerst door de resolutie: de resulterende verdeling is in wezen rechthoekig, dus de methode met het effectieve aantal vrijheidsgraden uit Bijlage E is NIET van toepassing (EA-4/02). De cg-15 plaatst de factor voor 95 % tussen 1,65 (rechthoekig deel overheerst) en 2 (normaal deel overheerst), stelt dat er geen gesloten formule voor k bestaat en BEVEELT in het algemeen k=2 AAN. Vandaar U = 2·u_c — een geciteerde beslissing, niet de weg via Bijlage E die voor kracht/frequentie/weging wordt gebruikt.",
  "governance.conformance.5.ref": "cg-15 (vermelding van de onzekerheid)",
  "governance.conformance.5.note":
    "Standaardzin voor de vermelding van de uitgebreide meetonzekerheid: U is de standaardonzekerheid vermenigvuldigd met k = 2 (≈95 %).",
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
    "Geciteerde BESLISSING (geen openstaand punt): bij een DMM met lage resolutie wordt het budget overheerst door de resolutie (in wezen rechthoekig) — Bijlage E van EA-4/02 is niet van toepassing en de cg-15 beveelt in het algemeen k=2 aan. Voor het voorbeeld van 100 V rapporteert EA-4/02 k=1,65 (zuiver rechthoekig); bevestig per gebruiksbereik dat de resolutiecomponent werkelijk overheerst voordat u k=2 vastzet.",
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
