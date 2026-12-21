import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Kalibratie van kracht op basis van de aanwijsfout",
  description:
    "Kalibratie van krachtmeetinstrumenten (krachtmeters/krachtopnemers) door directe vergelijking met een referentiekracht. Aanwijsfout E = gemiddelde aflezing − referentiewaarde; uitgebreide meetonzekerheid uit herhaalbaarheid (type A), resolutie (tweemaal meegeteld → driehoekig r/√6), de bijdrage van het normaal (W_cal/2 met de k uit het certificaat), drift van de gevoeligheid en temperatuur, kwadratisch gesommeerd (EURAMET cg-04 vgl. 26). Dekkingsfactor k via Welch–Satterthwaite + Student-t bij 95,45 % (EA-4/02 Bijlage E). Concept in afwachting van metrologische beoordeling.",
  "field.pontos_forca.label": "Kalibratiepunten voor kracht",
  "field.pontos_forca.column.valor_referencia.label":
    "Referentiekracht (conventionele waarde)",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Uitgebreide meetonzekerheid van het normaal (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Factor k uit het certificaat van het normaal",
  "field.pontos_forca.column.resolucao.label": "Resolutie van het instrument",
  "field.pontos_forca.column.u_deriva.label":
    "Onzekerheid door drift van de gevoeligheid (u_drift)",
  "field.pontos_forca.column.u_temperatura.label":
    "Onzekerheid door temperatuurinvloed (u_TCS)",
  "field.pontos_forca.column.leitura_1.label": "Aflezing 1",
  "field.pontos_forca.column.leitura_2.label": "Aflezing 2",
  "field.pontos_forca.column.leitura_3.label": "Aflezing 3",
  "model.erro_forca.label": "Aanwijsfout (E)",
  "model.erro_forca.quantity.F_i.label":
    "Gemiddelde aanwijzing van het instrument",
  "model.erro_forca.quantity.F_ref.label": "Referentiekracht",
  "model.erro_forca.quantity.dF_res_zero.label": "Resolutie van de nulaflezing",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Resolutie van de aflezing onder belasting",
  "model.erro_forca.quantity.dF_deriva.label": "Drift van de gevoeligheid",
  "model.erro_forca.quantity.dF_temperatura.label":
    "Invloed van de temperatuur",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "De kalibratie wordt uitgevoerd door directe vergelijking van de aangebrachte referentiekracht met de aanwijzing van het instrument. De aanwijsfout is E = gemiddelde aanwijzing − referentiewaarde (EURAMET cg-04 §6 / ISO 376).",
  "certificate.section.1.title": "SYMBOLEN",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Conventionele waarde van de referentiekracht.",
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
    "De gecombineerde standaardonzekerheid is bepaald volgens EURAMET cg-04 §7.1 (vgl. 26) en EA-4/02, door kwadratische sommatie van de bijdragen van herhaalbaarheid (type A), resolutie (meegeteld bij nul en bij belasting), referentienormaal, drift van de gevoeligheid en temperatuurinvloed.",
  "certificate.section.2.paragraph.1":
    "De uitgebreide meetonzekerheid is U = k·u_c, waarbij de dekkingsfactor k is bepaald uit het effectieve aantal vrijheidsgraden (Welch–Satterthwaite) en de Student-t-verdeling voor een dekkingswaarschijnlijkheid van ongeveer 95,45 % (EA-4/02 Bijlage E). Omdat de proef 3 aflezingen gebruikt (minder dan 10 waarnemingen), is een vaste k = 2 niet van toepassing (EA-4/02 §5.3): k nadert 2 wanneer de type B-termen overheersen en neemt toe wanneer de herhaalbaarheid overheerst. Waar een rechthoekige bijdrage overheerst (de overige samen ten hoogste 0,3 maal die bijdrage), is k de factor van de rechthoekige verdeling, 1,65 voor 95 % (EA-4/02 §S9.14).",
  "certificate.section.2.paragraph.2":
    "Situatieafhankelijke bijdragen uit EURAMET cg-04 §7.1 (omkeerbaarheid/hysterese, eindbelasting, parasitaire componenten/reproduceerbaarheid, tijd-belastingsprofiel, benaderingen van de interpolatievergelijking, vervangende aanwijsinrichting, dynamische kracht en elektromagnetische effecten) worden door het laboratorium meegenomen wanneer zij van toepassing zijn — zie de lijst “Weggelaten componenten” van de methode, die aangeeft waar en wanneer elk ervan van toepassing is.",
  "certificate.section.3.item.0":
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde instrument, op het moment van de kalibratie.",
  "certificate.section.3.item.1":
    "Dit certificaat is niet geldig voor doeleinden van de wettelijke metrologie.",
  "scenario.ponto_1kN.label":
    "Punt van 1 kN, U_normaal 0,5 N (k=2), resolutie 0,1 N",
  "scenario.ponto_1kN_repeti_domina.label":
    "Punt van 1 kN met U_normaal 0,01 N — herhaalbaarheid overheerst",
  "governance.summary":
    "Kalibratie van kracht op basis van de aanwijsfout (krachtmeter / krachtopnemer) door directe vergelijking met een referentiekracht. CONCEPT in afwachting van metrologische beoordeling: modelleert herhaalbaarheid, resolutie (bij nul en bij belasting), referentienormaal, drift en temperatuur; de overige bijdragen uit de cg-04 zijn situatieafhankelijk (zie Weggelaten componenten).",
  "governance.measurand": "E = gemiddelde aflezing − referentiekracht",
  "governance.source.0.section": "vgl. (26) + Bijlage A vgl. (19) + Bijlage B",
  "governance.source.0.title": "EURAMET cg-04",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Bijlage E (vgl. E.1 + Tabel E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "cg-04 v3.0 vgl. (26)",
  "governance.conformance.0.note":
    "De bijdragen worden kwadratisch gesommeerd (RSS) en de uitgebreide meetonzekerheid is W = k·w_c. Dit sjabloon sommeert herhaalbaarheid, resolutie, referentienormaal, drift van de gevoeligheid en temperatuur op deze wijze; k wordt berekend, niet op 2 vastgezet.",
  "governance.conformance.1.ref": 'cg-04 v3.0 ("Calibration uncertainty")',
  "governance.conformance.1.note":
    "De bijdrage van het referentienormaal is W_cal/2 — de helft van de uitgebreide meetonzekerheid uit Sectie 6, dat wil zeggen de uitgebreide meetonzekerheid uit het certificaat gedeeld door de factor k van DAT certificaat. Daarom geldt u_referencia = incerteza_referencia / k_referencia (k wordt ingevoerd, niet aangenomen).",
  "governance.conformance.2.ref":
    "cg-04 v3.0 Bijlage A vgl. (19) + Bijlage B (w_res)",
  "governance.conformance.2.note":
    "De resolutie van de aanwijsinrichting wordt TWEEMAAL meegeteld (aflezing bij nul EN bij belasting), elk deel rechthoekig r/(2√3), kwadratisch gesommeerd — wat overeenkomt met een driehoekige verdeling r/√6. Daarom geldt u_resolucao = resolucao/√6 (niet resolucao/√12).",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Bijlage E",
  "governance.conformance.3.note":
    "Een vaste k = 2 vereist dat geen enkele type A-term uit minder dan tien waarnemingen komt. Omdat de proef 3 aflezingen gebruikt (ν = n−1 = 2), wordt k verkregen via ν_eff volgens Welch–Satterthwaite (vgl. E.1) en Student-t bij 95,45 % (Tabel E.1); type B-termen hebben ν=∞.",
  "governance.conformance.4.ref": "cg-04 v3.0 / ISO 376",
  "governance.conformance.4.note":
    "Het model van de aanwijsfout E = gemiddelde aanwijzing − referentiewaarde volgt de kalibratie van krachtmeetinstrumenten (ISO 376) zoals beschreven in Sectie 6.",
  "governance.conformance.5.ref":
    "EA-4/02 en NIT-DICLA-021 (vrijheidsgraden van k)",
  "governance.conformance.5.note":
    "Verklaarde regel voor de vrijheidsgraden van de dekkingsfactor: afgekapt. De factor k van de t-verdeling wordt genomen bij de effectieve vrijheidsgraden, afgekapt tot het naastlagere gehele getal, zoals EA-4/02 en NIT-DICLA-021 voorschrijven voor het aflezen van hun tabel van dekkingsfactoren en zoals de GUM toestaat; het certificaat drukt dat gehele getal af. Deze methode is geschreven voor laboratoria die volgens de regels van EA of Cgcre geaccrediteerd zijn; daarbuiten staat de GUM ook de fractionele regel toe, die het laboratorium in de methode kan verklaren.",
  "governance.conformance.6.ref":
    "EA-4/02 en EURAMET cg-18 (dominante bijdrage)",
  "governance.conformance.6.note":
    "Verklaarde keuze wanneer één rechthoekige, driehoekige of U-vormige bijdrage domineert (de overige samen ten hoogste 0,3 maal die bijdrage): de factor van die verdeling. De uitkomst is dan in wezen verdeeld zoals die bijdrage en de methode van de effectieve vrijheidsgraden is niet van toepassing; k is de factor van de verdeling voor de verklaarde waarschijnlijkheid (1,65 voor de rechthoekige bij 95 %), en het certificaat vermeldt uit welke verdeling hij komt. De motor herkent de dominante bijdrage; het beoordelingsscherm toont haar.",
  "governance.verificar.0.ref": "cg-04 v3.0 (w_drift)",
  "governance.verificar.0.item":
    "In te voeren WAARDE: standaardonzekerheid van de drift van de gevoeligheid (u_deriva). Rechthoekig, ± de grootste variatie tussen opeenvolgende kalibraties gedeeld door √3. Gebruik alleen 0 als er geen drifthistorie is; vul anders de waarde van uw instrument in.",
  "governance.verificar.1.ref": "cg-04 v3.0 vgl. (29) (w_TCS)",
  "governance.verificar.1.item":
    "In te voeren WAARDE: standaardonzekerheid door de temperatuurinvloed op de gevoeligheid (u_temperatura), vgl. 29, rechthoekig. Gebruik 0 bij gebruik op de kalibratietemperatuur; daarbuiten vult u de waarde in op basis van de TCS-coëfficiënt van uw sensor.",
  "governance.verificar.2.ref":
    'cg-04 v3.0 ("Calibration uncertainty" = W_cal/2)',
  "governance.verificar.2.item":
    "De conventionele waarde, de uitgebreide meetonzekerheid U en de factor k van het referentienormaal worden automatisch ingevuld vanuit het geselecteerde referentienormaal (bewerkbaar); controleer ze vóór uitgifte aan de hand van het certificaat van het normaal.",
  "governance.verificar.3.ref": "cg-04 v3.0 / ISO 376",
  "governance.verificar.3.item":
    "Herhaalbaarheid (type A) gebruikt de standaardonzekerheid van het GEMIDDELDE = s/√n (n=3). Als het resultaat op een enkele aflezing betrekking heeft in plaats van op het gemiddelde, wordt s rechtstreeks gebruikt — beslispunt voor de beoordeling.",
  "governance.verificar.4.ref": "cg-04 v3.0 (situatieafhankelijke bijdragen)",
  "governance.verificar.4.item":
    "De situatieafhankelijke bijdragen uit de cg-04 (omkeerbaarheid, eindbelasting, parasitaire componenten/reproduceerbaarheid, tijd-belastingsprofiel, benaderingen van de interpolatie, vervangende aanwijsinrichting, dynamische kracht, elektromagnetische effecten) zitten NIET in het model; tel ze op wanneer het gebruik valt onder het geval dat in Weggelaten componenten is aangegeven.",
  "governance.omitted.0.appliesWhen":
    "gebruik bij metingen met afnemende kracht, zonder correctie op basis van de kalibratiegegevens",
  "governance.omitted.0.ref": "cg-04 v3.0 vgl. (27)",
  "governance.omitted.0.component":
    "Omkeerbaarheid / hysterese — w_rev = v/(100%·√3) (rechthoekig), v = relatieve omkeerfout (ISO 376)",
  "governance.omitted.1.appliesWhen":
    "gebruik op druk buiten de condities van de belastingsproef uit ISO 376, of gebruik op trek",
  "governance.omitted.1.ref": "cg-04 v3.0 (eindbelasting)",
  "governance.omitted.1.component":
    "Condities van de eindbelasting (end-loading) — proef met de bearing pad uit ISO 376",
  "governance.omitted.2.appliesWhen":
    "gebruik met grotere parasitaire krachten dan bij de kalibratie; tel de component op door het instrument tussen de meetseries om zijn as te draaien",
  "governance.omitted.2.ref":
    "cg-04 v3.0 (parasitaire componenten / reproduceerbaarheid)",
  "governance.omitted.2.component":
    "Parasitaire componenten / reproduceerbaarheid (rotatie/herpositionering) — de reproduceerbaarheid geldt alleen voor het gemiddelde van 3 meetseries in de kalibratiemachine",
  "governance.omitted.3.appliesWhen":
    "instrument gevoelig voor de belastingsduur; tel op wanneer kruip/drift het effect niet dekken",
  "governance.omitted.3.ref": "cg-04 v3.0 (tijd-belastingsprofiel)",
  "governance.omitted.3.component":
    "Tijd-belastingsprofiel — verschil tussen de wachttijd van 30 s uit ISO 376 en het latere gebruik (bijv. ISO 7500-1)",
  "governance.omitted.4.appliesWhen":
    "gebruik van lineaire interpolatie tussen punten in de aanwijsinrichting in plaats van de kalibratievergelijking uit het certificaat",
  "governance.omitted.4.ref": "cg-04 v3.0 (benaderingen van de vergelijking)",
  "governance.omitted.4.component":
    "Lineaire benaderingen van de interpolatievergelijking / kalibratievergelijking",
  "governance.omitted.5.appliesWhen":
    "opnemer gebruikt met een andere aanwijsinrichting dan bij de kalibratie",
  "governance.omitted.5.ref": "cg-04 v3.0 (vervangende aanwijsinrichting)",
  "governance.omitted.5.component":
    "Effect van een vervangende aanwijsinrichting — afwijking tussen de aanwijsinrichting van de kalibratie en die van het gebruik",
  "governance.omitted.6.appliesWhen":
    "gebruik onder dynamische condities (frequentierespons)",
  "governance.omitted.6.ref": "cg-04 v3.0 (dynamische kracht)",
  "governance.omitted.6.component":
    "Dynamisch karakter van de gemeten kracht — vereist een analyse van dynamische meting (niet uitgewerkt in de cg-04)",
  "governance.omitted.7.appliesWhen":
    "gebruik in een omgeving met relevante elektromagnetische storing",
  "governance.omitted.7.ref": "cg-04 v3.0 (elektromagnetische effecten)",
  "governance.omitted.7.component":
    "Elektromagnetische effecten (EMC) — kunnen de meting aanzienlijk beïnvloeden",
  "governance.workedExample.source":
    "Onafhankelijk herberekend: packages/method-templates/reference/independent-reference.py (exacte breuken en mpmath, zonder code van het product) uit de formules en de invoer van het voorbeeld; de test toetst elk opgegeven getal eraan",
};
