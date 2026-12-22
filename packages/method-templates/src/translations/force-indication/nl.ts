import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Kalibratie van een krachtmeetinstrument in industrieel gebruik door directe vergelijking",
  description:
    "Kalibratie van een krachtmeetinstrument in industrieel gebruik (dynamometer, krachtopnemer met indicator, krachtindicator van een beproevingsmachine) door directe vergelijking met toenemende krachten tegen een referentiekracht (krachtmachine of gekalibreerd overdrachtsinstrument), in drie reeksen, zoals EURAMET cg-4 v3.0 de kalibratie van beproevingsmachines volgens ISO 7500-1 behandelt (bijlage B). Aanwijsfout E = gemiddelde van de drie reeksen − referentiekracht. Onzekerheid volgens vergelijking (30) van cg-4: herhaalbaarheid (standaardafwijking van het gemiddelde van de reeksen), resolutie bij nul en bij de aangebrachte kracht, en de bijdragen van de standaard (kalibratie, temperatuur, drift en benadering van de interpolatievergelijking, vergelijking (32)). Het is niet de classificatie van een overdrachtsinstrument volgens ISO 376, die deze methode niet uitvoert. Dekkingsfactor k via Welch–Satterthwaite en Student-t bij 95,45 %. Concept in afwachting van metrologische beoordeling.",
  "field.pontos_forca.label": "Kalibratiepunten voor kracht",
  "field.pontos_forca.column.valor_referencia.label": "Referentiekracht",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Uitgebreide onzekerheid van de referentiekracht (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Factor k uit het certificaat van het normaal",
  "field.pontos_forca.column.resolucao_zero.label":
    "Resolutie van de indicator bij nul",
  "field.pontos_forca.column.resolucao.label":
    "Resolutie van de indicator bij de aangebrachte kracht",
  "field.pontos_forca.column.u_aproximacao.label":
    "Standaardonzekerheid van de benadering van de interpolatievergelijking van de standaard",
  "field.pontos_forca.column.leitura_1.label": "Aanwijzing in reeks 1",
  "field.pontos_forca.column.leitura_2.label": "Aanwijzing in reeks 2",
  "field.pontos_forca.column.leitura_3.label": "Aanwijzing in reeks 3",
  "field.deriva_padrao.label":
    "Grootste relatieve verandering van de gevoeligheid van de standaard tussen twee opeenvolgende kalibraties",
  "field.coef_temperatura_padrao.label":
    "Temperatuurcoëfficiënt van de gevoeligheid van de standaard",
  "field.diferenca_temperatura.label":
    "Verschil tussen de temperatuur van deze kalibratie en die van de kalibratie van de standaard",
  "model.erro_forca.label": "Aanwijsfout (E)",
  "model.erro_forca.quantity.F_i.label":
    "Gemiddelde van de aanwijzingen in de drie reeksen",
  "model.erro_forca.quantity.F_ref.label": "Referentiekracht",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Resolutie van de indicator bij nul",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Resolutie van de indicator bij de aangebrachte kracht",
  "model.erro_forca.quantity.dF_temperatura.label":
    "Temperatuur van de standaard",
  "model.erro_forca.quantity.dF_deriva.label":
    "Drift van de gevoeligheid van de standaard",
  "model.erro_forca.quantity.dF_aproximacao.label":
    "Benadering van de interpolatievergelijking van de standaard",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "De kalibratie wordt uitgevoerd door directe vergelijking tussen de referentiekracht en de aanwijzing van het instrument, met toenemende krachten, in drie reeksen. De aanwijsfout is E = gemiddelde van de aanwijzingen in de drie reeksen − referentiekracht, zoals EURAMET cg-4 v3.0 de kalibratie van krachtinstrumenten in industrieel gebruik behandelt (paragraaf 7.2 en bijlage B). Deze kalibratie classificeert het instrument niet volgens ISO 376.",
  "certificate.section.1.title": "SYMBOLEN",
  "certificate.section.1.item.0.term": "F_ref",
  "certificate.section.1.item.0.definition": "Referentiekracht.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Aanwijsfout (gemiddelde van de aanwijzingen − F_ref).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Uitgebreide meetonzekerheid (U = k·u_c), met k vermeld bij het resultaat.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Dekkingsfactor via Student-t bij ≈95,45 % (Welch–Satterthwaite); varieert met het effectieve aantal vrijheidsgraden.",
  "certificate.section.2.title": "MEETONZEKERHEID",
  "certificate.section.2.paragraph.0":
    "De gecombineerde standaardonzekerheid is bepaald volgens EURAMET cg-4 v3.0, vergelijkingen (30) tot en met (32), en EA-4/02, door kwadratische optelling van de herhaalbaarheid (standaardafwijking van het gemiddelde van de drie reeksen), de resolutie van de indicator bij nul en bij de aangebrachte kracht, de onzekerheid van de referentiekracht (U/k uit het certificaat van de standaard), het effect van de temperatuur en de drift van de gevoeligheid van de standaard, en de benadering van zijn interpolatievergelijking.",
  "certificate.section.2.paragraph.1":
    "De uitgebreide onzekerheid is U = k·u_c, waarbij de dekkingsfactor k wordt bepaald uit de effectieve vrijheidsgraden (Welch–Satterthwaite) en de Student-t-verdeling voor een dekkingswaarschijnlijkheid van ongeveer 95,45 % (EA-4/02 bijlage E). Omdat de herhaalbaarheid uit drie reeksen komt (minder dan tien waarnemingen), is een vaste k = 2 niet van toepassing (EA-4/02 §5.3): k nadert 2 wanneer de type B-termen overheersen en neemt toe wanneer de herhaalbaarheid overheerst. Wanneer een rechthoekige bijdrage domineert (de overige samen ten hoogste 0,3 daarvan), is k de factor van de rechthoekige verdeling, 1,65 voor 95 % (EA-4/02 §S9.14). De methode neemt de factor van de verdeling alleen wanneer het interval dat hij geeft de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt (voor een rechthoekige bijdrage bij 95,45 %, wanneer de overige samen hoogstens 0,114 ervan bedragen); anders houdt ze de factor van Student, en het certificaat zegt dat het interval meer dan de opgegeven waarschijnlijkheid dekt.",
  "certificate.section.2.paragraph.2":
    "De resultaten gelden voor toenemende krachten en voor de belastingswijze (trek of druk) van de kalibratie. De bijdragen van het latere gebruik van het instrument (omkeerbaarheid bij afnemende krachten, krachtinleidingsomstandigheden, parasitaire componenten, tijd-belastingsprofiel, vervangende indicator, dynamische kracht, elektromagnetische effecten; EURAMET cg-4 paragraaf 7.1) maken geen deel uit van deze kalibratieonzekerheid.",
  "certificate.section.3.item.0":
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde instrument, op het moment van de kalibratie.",
  "certificate.section.3.item.1":
    "Dit certificaat is niet geldig voor doeleinden van de wettelijke metrologie.",
  "scenario.ponto_2kN_cg4_anexo_b.label":
    "Punt van 2 kN uit EURAMET cg-4 bijlage B: de fouten van de drie reeksen uit de richtlijn (0,43 %, 0,41 % en 0,49 %), gemiddelde fout van 0,443 % (de richtlijn vermeldt 0,44 %) en herhaalbaarheid van 0,024 %",
  "scenario.ponto_1kN_repeti_domina.label":
    "Punt van 1 kN met een U van de standaard van 0,01 N en een standaard zonder drift of temperatuureffect: de herhaalbaarheid domineert",
  "governance.summary":
    "Kalibratie van een krachtmeetinstrument in industrieel gebruik door directe vergelijking, met toenemende krachten en drie reeksen, zoals EURAMET cg-4 v3.0 de kalibratie volgens ISO 7500-1 behandelt (vergelijkingen 30 tot en met 32, bijlage B). Het budget reproduceert dat van bijlage B van de richtlijn. Het dekt niet de classificatie van overdrachtsinstrumenten volgens ISO 376. CONCEPT in afwachting van metrologische beoordeling.",
  "governance.measurand":
    "E = gemiddelde van de aanwijzingen in de drie reeksen − referentiekracht (EURAMET cg-4 v3.0)",
  "governance.source.0.section":
    "vergelijkingen (30) tot en met (32); bijlage B",
  "governance.source.0.title": "EURAMET cg-4",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "bijlage E (vgl. E.1 + tabel E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref":
    "cg-4 v3.0, paragrafen 6 en 7 (welke kalibratie)",
  "governance.conformance.0.note":
    "cg-4 behandelt twee gevallen van kalibratie van instrumenten. De kalibratie van een overdrachtsinstrument volgens ISO 376 omvat zes reeksen met rotaties van 120°, afnemende reeksen, een kruipproef, de nulfout en de aangepaste interpolatievergelijking, en de onzekerheid telt acht componenten op (vergelijking 15), met k = 2 gebaseerd op ten minste 32 uitslagen. De kalibratie van een instrument in industrieel gebruik tegen een referentiekracht (ISO 7500-1, bijlage B) omvat drie toenemende reeksen en de onzekerheid van vergelijking (30). Deze methode is het tweede geval.",
  "governance.conformance.1.ref": "cg-4 v3.0 vgl. (30) en (31)",
  "governance.conformance.1.note":
    "W = k·√(w_rep² + w_res² + w_std²). w_rep is de standaardafwijking van het gemiddelde van de fout in de drie reeksen (type A, ν = 2). w_res telt de resolutie bij nul en bij de aangebrachte kracht op, elk gedeeld door √12 (rechthoekig met halve breedte r/2).",
  "governance.conformance.2.ref": "cg-4 v3.0 vgl. (32)",
  "governance.conformance.2.note":
    "w_std = √(w_cal² + w_temp² + w_drift² + w_approx²): de onzekerheid van de referentiekracht (U/k uit het certificaat van de standaard), het effect van de temperatuur (temperatuurcoëfficiënt van de standaard maal het verschil met de temperatuur van zijn kalibratie, rechthoekig), de drift (de grootste verandering van de gevoeligheid van de standaard tussen twee opeenvolgende kalibraties, rechthoekig) en de benadering van de interpolatievergelijking van de standaard (nul wanneer de indicator de kalibratievergelijking van het certificaat gebruikt).",
  "governance.conformance.3.ref": "cg-4 v3.0, bijlage B",
  "governance.conformance.3.note":
    "Het voorbeeld van de methode is het punt van 2 kN uit bijlage B van de richtlijn, met de aanwijzingen die de fouten van de drie reeksen geven die de richtlijn vermeldt (0,43 %, 0,41 % en 0,49 % van 2000 N: 2008,6 N, 2008,2 N en 2009,8 N): de gemiddelde fout is 0,443 % (de richtlijn vermeldt 0,44 %) en de herhaalbaarheid 0,024 %, en het budget reproduceert w_res 0,204 %, w_cal 0,160 %, w_temp 0,003 %, w_drift 0,058 %, w_c 0,267 %, en W 0,534 % (11 N) met k = 2. De referentiekrachten van elke reeks in bijlage B komen uit de kalibratiecoëfficiënten van het overdrachtsinstrument, die de richtlijn niet vermeldt; elke reeks neemt daarom de nominale kracht als referentie. De negen punten van de bijlage worden in een test gecontroleerd.",
  "governance.conformance.4.ref": "cg-4 v3.0 vgl. (30) en EA-4/02",
  "governance.conformance.4.note":
    "Bijlage B verdubbelt w_c (k = 2). Vergelijking (30) laat k open, en EA-4/02 staat k = 2 alleen toe wanneer geen type A-term uit minder dan tien waarnemingen komt; met drie reeksen is ν = 2, dus neemt deze methode k uit de t-verdeling bij de effectieve vrijheidsgraden (Welch–Satterthwaite). In het voorbeeld van bijlage B is de herhaalbaarheid klein en k = 2,00; wanneer ze domineert, bereikt k 4,5.",
  "governance.conformance.5.ref": "cg-4 v3.0 (gepoolde herhaalbaarheid)",
  "governance.conformance.5.note":
    "De herhaalbaarheid komt uit de drie reeksen van elk punt, zoals in bijlage B; de richtlijn haalt ze niet uit de geschiedenis van het instrument, en de methode declareert geen gepoolde herhaalbaarheid.",
  "governance.conformance.6.ref":
    "EA-4/02 en NIT-DICLA-021 (vrijheidsgraden van k)",
  "governance.conformance.6.note":
    "Verklaarde regel voor de vrijheidsgraden van de dekkingsfactor: afgekapt. De factor k van de t-verdeling wordt genomen bij de effectieve vrijheidsgraden, afgekapt tot het naastlagere gehele getal, zoals EA-4/02 en NIT-DICLA-021 voorschrijven voor het aflezen van hun tabel van dekkingsfactoren en zoals de GUM toestaat; het certificaat drukt dat gehele getal af. Deze methode is geschreven voor laboratoria die volgens de regels van EA of Cgcre geaccrediteerd zijn; daarbuiten staat de GUM ook de fractionele regel toe, die het laboratorium in de methode kan verklaren.",
  "governance.conformance.7.ref":
    "EA-4/02 en EURAMET cg-18 (dominante bijdrage)",
  "governance.conformance.7.note":
    "Verklaarde keuze wanneer één rechthoekige, driehoekige of U-vormige bijdrage domineert (de overige samen ten hoogste 0,3 maal die bijdrage): de factor van die verdeling. De uitkomst is dan in wezen verdeeld zoals die bijdrage en de methode van de effectieve vrijheidsgraden is niet van toepassing; k is de factor van de verdeling voor de verklaarde waarschijnlijkheid (1,65 voor de rechthoekige bij 95 %), en het certificaat vermeldt uit welke verdeling hij komt. De motor herkent de dominante bijdrage; het beoordelingsscherm toont haar. De methode neemt de factor van de verdeling alleen wanneer het interval dat hij geeft de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt (voor een rechthoekige bijdrage bij 95,45 %, wanneer de overige samen hoogstens 0,114 ervan bedragen); anders houdt ze de factor van Student, en het certificaat zegt dat het interval meer dan de opgegeven waarschijnlijkheid dekt.",
  "governance.verificar.0.ref": "cg-4 v3.0 vgl. (32) (w_cal)",
  "governance.verificar.0.item":
    "De referentiekracht, de uitgebreide onzekerheid U en de dekkingsfactor k van de standaard worden ingevuld vanuit de gekozen standaard (bewerkbaar). Voor een overdrachtsinstrument is U de onzekerheid van de kracht berekend met zijn interpolatievergelijking bij de kracht van het punt (die van zijn certificaat); controleer haar aan het certificaat vóór uitgifte.",
  "governance.verificar.1.ref": "cg-4 v3.0 (w_drift)",
  "governance.verificar.1.item":
    "In te voeren WAARDE: de grootste relatieve verandering van de gevoeligheid van de standaard tussen twee opeenvolgende kalibraties, in %, als halve breedte van een rechthoekige verdeling. Zonder geschiedenis stelt cg-4 voor haar te schatten uit het gedrag van vergelijkbare standaarden; gebruik 0 alleen voor een machine met dode gewichten.",
  "governance.verificar.2.ref": "cg-4 v3.0 vgl. (29) (w_temp)",
  "governance.verificar.2.item":
    "In te voeren WAARDE: de temperatuurcoëfficiënt van de gevoeligheid van de standaard (%/K, uit de specificatie van de fabrikant; vgl. 29 geeft hem per 10 K) en het verschil tussen de temperatuur van deze kalibratie en die van de kalibratie van de standaard.",
  "governance.verificar.3.ref": "cg-4 v3.0 (resolutie)",
  "governance.verificar.3.item":
    "De resolutie bij nul en bij de aangebrachte kracht is die van de indicator; als de aflezing meer schommelt dan de resolutie, gebruik dan de helft van de schommelingsbreedte.",
  "governance.verificar.4.ref": "cg-4 v3.0 (benadering van de vergelijking)",
  "governance.verificar.4.item":
    "u_aproximacao is nul wanneer de indicator van de standaard de kalibratievergelijking van zijn certificaat gebruikt; wanneer hij lineair tussen punten interpoleert, voer dan de standaardonzekerheid van die benadering in.",
  "governance.omitted.0.appliesWhen":
    "kalibratie van een overdrachtsinstrument voor classificatie volgens ISO 376",
  "governance.omitted.0.ref": "cg-4 v3.0 (ISO 376)",
  "governance.omitted.0.component":
    "Classificatie van een overdrachtsinstrument volgens ISO 376: reproduceerbaarheid in over 120° gedraaide reeksen (w₂), herhaalbaarheid in één oriëntatie (w₃), kruip (w₅), nuldrift (w₆) en interpolatie (w₈), met de aangepaste interpolatievergelijking en de over het bereik aangepaste w_c-curve. De methode beoordeelt elk punt afzonderlijk en past geen interpolatievergelijking of onzekerheidscurve aan: de rekenkern geeft één scalair resultaat per punt.",
  "governance.omitted.1.appliesWhen":
    "wanneer de klant om afnemende krachten vraagt; de methode kalibreert alleen toenemende krachten",
  "governance.omitted.1.ref": "cg-4 v3.0 vgl. (27)",
  "governance.omitted.1.component":
    "Omkeerbaarheid — w_rev = v/(100 %·√3), uit een afnemende reeks",
  "governance.omitted.2.appliesWhen":
    "standaard afgelezen met een resolutie die niet verwaarloosbaar is ten opzichte van zijn onzekerheid; tel haar op in u_aproximacao of in de onzekerheid van de standaard",
  "governance.omitted.2.ref": "cg-4 v3.0 (resolutie van de standaard)",
  "governance.omitted.2.component":
    "Resolutie van de indicator van het overdrachtsinstrument, die bijlage B niet meetelt (verwaarloosbaar bij aflezing tot 10⁻⁵ mV/V)",
  "governance.omitted.3.appliesWhen":
    "gebruiksonzekerheid, die de klant met de gebruiksomstandigheden berekent; ze is geen resultaat van deze kalibratie",
  "governance.omitted.3.ref": "cg-4 v3.0 (later gebruik)",
  "governance.omitted.3.component":
    "Krachtinleidingsomstandigheden, parasitaire componenten, tijd-belastingsprofiel, vervangende indicator, dynamische kracht en elektromagnetische effecten bij het latere gebruik van het instrument",
  "governance.workedExample.source":
    "EURAMET cg-4 v3.0, bijlage B, nominale kracht van 2 kN, met de fouten van de drie reeksen die de richtlijn vermeldt; de bijdragen, w_c en W zoals vermeld (met de factor 2 van de richtlijn) en de overige opgegeven getallen worden gecontroleerd met de onafhankelijke referentie packages/method-templates/reference/independent-reference.py",
};
