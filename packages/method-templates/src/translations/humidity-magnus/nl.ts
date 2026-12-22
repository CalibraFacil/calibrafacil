import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Kalibratie van een hygrometer (RV) door vergelijking in een klimaatkast",
  description:
    "Kalibratie van hygrometers en thermohygrometers in relatieve vochtigheid door vergelijking in een klimaatkast, tegen een standaardthermometer en een standaard-dauwpunthygrometer, zoals de richtlijn DKD-R 5-8 (PTB/DKD, 2019) haar beschrijft en berekent in het klimaatkastvoorbeeld van haar bijlage A. Vier gekoppelde modellen: de gastemperatuur in de klimaatkast, het dauwpunt in de klimaatkast, de referentie-RV berekend met de vergelijking voor de verzadigingsdampdruk boven water op de ITS-90-schaal (Hardy, 1998) en de aanwijsfout E = aangewezen RV − referentie-RV. Elk telt het certificaat, de resolutie, de interpolatie en de drift van zijn standaard, de homogeniteit en de stabiliteit van de klimaatkast en, voor het instrument, de resolutie, de hysterese, de warmteafvoer en de zelfopwarming. Dekkingsfactor k via Welch–Satterthwaite en Student-t bij 95,45 %. Concept in afwachting van metrologische beoordeling.",
  "field.pontos_umidade.label": "Kalibratiepunten voor vochtigheid",
  "field.pontos_umidade.column.ur_nominal.label":
    "Punt van relatieve vochtigheid",
  "field.pontos_umidade.column.temperatura.label":
    "Gemiddelde temperatuur van de standaardthermometer",
  "field.pontos_umidade.column.s_temperatura.label":
    "Standaardafwijking van de aflezingen van de standaardthermometer",
  "field.pontos_umidade.column.n_temperatura.label":
    "Aantal aflezingen van de standaardthermometer",
  "field.pontos_umidade.column.correcao_termometro.label":
    "Correctie uit het certificaat van de standaardthermometer",
  "field.pontos_umidade.column.incerteza_termometro.label":
    "Uitgebreide onzekerheid uit het certificaat van de standaardthermometer (U)",
  "field.pontos_umidade.column.k_termometro.label":
    "Dekkingsfactor k uit het certificaat van de standaardthermometer",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Gemiddeld dauw- (of rijp)punt van de referentie-dauwpunthygrometer",
  "field.pontos_umidade.column.s_orvalho.label":
    "Standaardafwijking van de aflezingen van de dauwpunthygrometer",
  "field.pontos_umidade.column.n_orvalho.label":
    "Aantal aflezingen van de dauwpunthygrometer",
  "field.pontos_umidade.column.correcao_espelho.label":
    "Correctie uit het certificaat van de dauwpunthygrometer",
  "field.pontos_umidade.column.incerteza_espelho.label":
    "Uitgebreide onzekerheid uit het certificaat van de dauwpunthygrometer (U)",
  "field.pontos_umidade.column.k_espelho.label":
    "Dekkingsfactor k uit het certificaat van de dauwpunthygrometer",
  "field.pontos_umidade.column.inomogeneidade_t.label":
    "Ruimtelijke inhomogeniteit van de temperatuur in de klimaatkast (halve breedte)",
  "field.pontos_umidade.column.instabilidade_t.label":
    "Temporele instabiliteit van de temperatuur in de klimaatkast (halve breedte)",
  "field.pontos_umidade.column.radiacao.label":
    "Invloed van straling op de temperatuur (halve breedte)",
  "field.pontos_umidade.column.inomogeneidade_td.label":
    "Ruimtelijke inhomogeniteit van het dauwpunt in de klimaatkast (halve breedte)",
  "field.pontos_umidade.column.instabilidade_td.label":
    "Temporele instabiliteit van het dauwpunt in de klimaatkast (halve breedte)",
  "field.pontos_umidade.column.leitura_ur.label":
    "Gemiddelde aangewezen relatieve vochtigheid",
  "field.pontos_umidade.column.s_ur.label":
    "Standaardafwijking van de aflezingen van het instrument",
  "field.pontos_umidade.column.n_ur.label":
    "Aantal aflezingen van het instrument",
  "field.pontos_umidade.column.histerese_ur.label":
    "Verschil tussen de dalende en stijgende aanwijzing (0 zonder hysteresesequentie)",
  "field.resolucao_termometro.label": "Resolutie van de standaardthermometer",
  "field.interpolacao_termometro.label":
    "Interpolatie tussen de kalibratiepunten van de standaardthermometer (halve breedte)",
  "field.deriva_termometro.label":
    "Drift van de standaardthermometer sinds de kalibratie (halve breedte)",
  "field.conexao_termometro.label":
    "Aansluittechniek van de standaardthermometer (halve breedte)",
  "field.termoeletrica_termometro.label":
    "Parasitaire thermospanningen van de standaardthermometer (halve breedte)",
  "field.dissipacao_termometro.label":
    "Warmteafvoer van de standaardthermometer (halve breedte)",
  "field.autoaquecimento_termometro.label":
    "Zelfopwarming van de standaardthermometer (halve breedte)",
  "field.histerese_termometro.label":
    "Hysterese van de standaardthermometer (halve breedte)",
  "field.resolucao_espelho.label": "Resolutie van de dauwpunthygrometer",
  "field.interpolacao_espelho.label":
    "Interpolatie tussen de kalibratiepunten van de dauwpunthygrometer (halve breedte)",
  "field.deriva_espelho.label":
    "Drift van de dauwpunthygrometer sinds de kalibratie (halve breedte)",
  "field.repetibilidade_espelho.label":
    "Herhaalbaarheid van de dauwpunthygrometer (halve breedte)",
  "field.coef_ambiente_espelho.label":
    "Afhankelijkheid van het gemeten dauwpunt van de omgevingstemperatuur van de meetkop",
  "field.faixa_ambiente_espelho.label":
    "Bereik van de omgevingstemperatuur dat de kalibratie van de meetkop dekt (halve breedte)",
  "field.perda_pressao.label":
    "Drukverlies in de bemonsteringsleiding van de dauwpunthygrometer",
  "field.incerteza_perda_pressao.label":
    "Onzekerheid van het drukverlies (halve breedte)",
  "field.sensibilidade_pressao.label":
    "Gevoeligheid van het dauwpunt voor de druk aan de spiegel",
  "field.resolucao_ur.label":
    "Resolutie van de vochtigheidsaanwijzing van het instrument",
  "field.dissipacao_item.label":
    "Warmteafvoer van de sensor van het instrument (halve breedte)",
  "field.autoaquecimento_item.label":
    "Zelfopwarming van de sensor van het instrument (halve breedte)",
  "field.aproximacao_formula.label":
    "Fout van de dampdrukvergelijking en afronding van de berekende RV (halve breedte)",
  "formula.ur_referencia.label": "Referentie-RV",
  "model.temperatura_gas.label": "Gastemperatuur in de klimaatkast (T_S)",
  "model.temperatura_gas.quantity.T_i.label":
    "Gemiddelde van de aflezingen van de standaardthermometer",
  "model.temperatura_gas.quantity.dT_cal.label":
    "Kalibratie van de standaardthermometer",
  "model.temperatura_gas.quantity.dT_res.label":
    "Resolutie van de standaardthermometer",
  "model.temperatura_gas.quantity.dT_int.label":
    "Interpolatie tussen de kalibratiepunten",
  "model.temperatura_gas.quantity.dT_dri.label":
    "Drift van de standaardthermometer",
  "model.temperatura_gas.quantity.dT_con.label": "Aansluittechniek",
  "model.temperatura_gas.quantity.dT_thv.label": "Parasitaire thermospanningen",
  "model.temperatura_gas.quantity.dT_htd.label":
    "Warmteafvoer van de standaardthermometer",
  "model.temperatura_gas.quantity.dT_sht.label":
    "Zelfopwarming van de standaardthermometer",
  "model.temperatura_gas.quantity.dT_hys.label":
    "Hysterese van de standaardthermometer",
  "model.temperatura_gas.quantity.dT_inho.label":
    "Ruimtelijke inhomogeniteit van de temperatuur in de klimaatkast",
  "model.temperatura_gas.quantity.dT_rad.label": "Invloed van straling",
  "model.temperatura_gas.quantity.dT_insta.label":
    "Temporele instabiliteit van de temperatuur in de klimaatkast",
  "model.ponto_orvalho_camara.label": "Dauwpunt in de klimaatkast (T_d,S)",
  "model.ponto_orvalho_camara.quantity.Td_i.label":
    "Gemiddelde van de aflezingen van de dauwpunthygrometer",
  "model.ponto_orvalho_camara.quantity.dTd_cal.label":
    "Kalibratie van de dauwpunthygrometer",
  "model.ponto_orvalho_camara.quantity.dTd_res.label":
    "Resolutie van de dauwpunthygrometer",
  "model.ponto_orvalho_camara.quantity.dTd_int.label":
    "Interpolatie tussen de kalibratiepunten",
  "model.ponto_orvalho_camara.quantity.dTd_dri.label":
    "Drift van de dauwpunthygrometer",
  "model.ponto_orvalho_camara.quantity.dTd_rep.label":
    "Herhaalbaarheid van de dauwpunthygrometer",
  "model.ponto_orvalho_camara.quantity.c_amb.label":
    "Afhankelijkheid van de omgevingstemperatuur van de meetkop",
  "model.ponto_orvalho_camara.quantity.dT_amb.label":
    "Omgevingstemperatuur van de meetkop",
  "model.ponto_orvalho_camara.quantity.c_p.label":
    "Gevoeligheid van het dauwpunt voor de druk",
  "model.ponto_orvalho_camara.quantity.dp_linha.label":
    "Drukverlies in de bemonsteringsleiding",
  "model.ponto_orvalho_camara.quantity.dTd_inho.label":
    "Ruimtelijke inhomogeniteit van het dauwpunt in de klimaatkast",
  "model.ponto_orvalho_camara.quantity.dTd_inst.label":
    "Temporele instabiliteit van het dauwpunt in de klimaatkast",
  "model.ur_camara.label": "Referentie-RV in de klimaatkast (U_w,S)",
  "model.ur_camara.quantity.T_S.label": "Gastemperatuur in de klimaatkast",
  "model.ur_camara.quantity.Td_S.label": "Dauwpunt in de klimaatkast",
  "model.ur_camara.quantity.dU_formula.label":
    "Dampdrukvergelijking en afronding",
  "model.erro_ur.label": "Aanwijsfout van de RV (E)",
  "model.erro_ur.quantity.U_i.label":
    "Gemiddelde van de aanwijzingen van het instrument",
  "model.erro_ur.quantity.dU_res.label":
    "Resolutie van de aanwijzing van het instrument",
  "model.erro_ur.quantity.dU_hys.label": "Hysterese van het instrument",
  "model.erro_ur.quantity.dT_htd_x.label":
    "Warmteafvoer van de sensor van het instrument",
  "model.erro_ur.quantity.dT_sht_x.label":
    "Zelfopwarming van de sensor van het instrument",
  "model.erro_ur.quantity.T_S.label": "Gastemperatuur in de klimaatkast",
  "model.erro_ur.quantity.Td_S.label": "Dauwpunt in de klimaatkast",
  "model.erro_ur.quantity.dU_formula.label":
    "Dampdrukvergelijking en afronding",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Het instrument wordt gekalibreerd door vergelijking in een klimaatkast, samen met een standaardthermometer en een standaard-dauwpunthygrometer, volgens de richtlijn DKD-R 5-8. De referentie-RV wordt berekend uit de gastemperatuur en het dauwpunt in de klimaatkast, gecorrigeerd met de certificaten van de standaarden en, voor het dauwpunt, met het drukverlies in de bemonsteringsleiding, met de vergelijking voor de verzadigingsdampdruk boven water op de ITS-90-schaal (Hardy, 1998): RV = 100 · e_w(T_d) / e_w(T). De aanwijsfout is E = aangewezen RV − referentie-RV. Onder een dauwpunt van 0 °C kan de spiegel dauw of rijp dragen; de operator geeft aan welke, en de dampdruk in de teller is die van Hardy boven water of boven ijs, e_i(T_f), volgens die laag (DKD-R 5-8, 5.3.3); de relatieve vochtigheid verwijst naar verzadiging boven water.",
  "certificate.section.1.title": "SYMBOLEN",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Verzadigingsdampdruk boven water (Hardy, 1998, ITS-90-schaal).",
  "certificate.section.1.item.1.term": "T",
  "certificate.section.1.item.1.definition":
    "Gastemperatuur in de klimaatkast.",
  "certificate.section.1.item.2.term": "T_d",
  "certificate.section.1.item.2.definition": "Dauwpunt in de klimaatkast.",
  "certificate.section.1.item.3.term": "E",
  "certificate.section.1.item.3.definition":
    "Aanwijsfout van de RV (aangewezen − referentie).",
  "certificate.section.1.item.4.term": "U",
  "certificate.section.1.item.4.definition":
    "Uitgebreide meetonzekerheid (U = k·u_c), met k vermeld bij het resultaat.",
  "certificate.section.2.title": "MEETONZEKERHEID",
  "certificate.section.2.paragraph.0":
    "De gecombineerde standaardonzekerheid is bepaald volgens de richtlijn DKD-R 5-8 en EA-4/02, door de onzekerheden van de gastemperatuur en het dauwpunt in de klimaatkast (gemiddelde van de aflezingen van de standaarden, certificaten, resolutie, interpolatie, drift en overige invloeden van de standaarden, ruimtelijke homogeniteit en temporele stabiliteit van de klimaatkast, straling, omgevingsafhankelijkheid en drukverlies van de dauwpunthygrometer) via de RV-vergelijking voort te planten en de onzekerheid van de dampdrukvergelijking en de bijdragen van het instrument (gemiddelde van de aflezingen, resolutie, hysterese, warmteafvoer en zelfopwarming) op te tellen.",
  "certificate.section.2.paragraph.1":
    "De uitgebreide onzekerheid is U = k·u_c, waarbij de dekkingsfactor k wordt bepaald uit de effectieve vrijheidsgraden (Welch–Satterthwaite) en de Student-t-verdeling voor een dekkingswaarschijnlijkheid van ongeveer 95,45 % (EA-4/02 bijlage E). Met veel aflezingen is k gelijk aan 2,00, de factor die DKD-R 5-8 gebruikt; met weinig aflezingen neemt k toe, zoals de richtlijn vraagt voor tien aflezingen of minder.",
  "certificate.section.2.paragraph.2":
    "De hysterese van het instrument telt alleen mee wanneer de kalibratiesequentie haar onderzoekt (stijgende en dalende punten); de gebruikte sequentie is die welke op het certificaat staat.",
  "certificate.section.3.item.0":
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde instrument, op het moment van de kalibratie.",
  "certificate.section.3.item.1":
    "Dit certificaat is niet geldig voor doeleinden van de wettelijke metrologie.",
  "scenario.camara_80ur_dkd_r_5_8.label":
    "DKD-R 5-8, bijlage A, klimaatkast: 80 %rh bij 20 °C, 60 aflezingen van elk instrument",
  "scenario.camara_80ur_tres_leituras.label":
    "Hetzelfde punt met drie aflezingen van het instrument en een standaardafwijking van 1,2 %rh: k komt uit de t-verdeling",
  "governance.summary":
    "Kalibratie van een hygrometer in relatieve vochtigheid door vergelijking in een klimaatkast tegen een standaardthermometer en een standaard-dauwpunthygrometer, zoals de richtlijn DKD-R 5-8 haar beschrijft; het budget reproduceert het klimaatkastvoorbeeld van haar bijlage A. De richtlijn van de Cgcre voor temperatuur en vochtigheid (DOQ-CGCRE-009) vraagt om een klimaatkast of een vochtgenerator en geeft geen vochtigheidsvoorbeeld. CONCEPT in afwachting van metrologische beoordeling.",
  "governance.measurand":
    "E = aangewezen RV − referentie-RV; referentie-RV = 100·e_w(T_d,S)/e_w(T_S), met T_S en T_d,S de gastemperatuur en het dauwpunt in de klimaatkast (DKD-R 5-8)",
  "governance.source.0.section":
    "bijlage A, kalibratie in een klimaatkast (tabellen 4 tot en met 7); kalibratie-inrichting; elektronische kalibratie-objecten; kalibratiesequenties",
  "governance.source.0.title": "DKD-R 5-8",
  "governance.source.0.edition":
    "10/2019, revisie 0 (PTB, DOI 10.7795/550.20190214EN)",
  "governance.source.1.section":
    "hygrometers gekalibreerd in een klimaatkast of vochtgenerator; condensatiehygrometer als referentie; beoordeling van de verdeling en stabiliteit van de kast",
  "governance.source.1.title": "DOQ-CGCRE-009",
  "governance.source.1.edition": "revisie 07 (apr. 2020)",
  "governance.source.2.section":
    "verzadigingsdampdruk boven water, ITS-90-coëfficiënten g0 tot en met g7",
  "governance.source.2.title":
    "Hardy, ITS-90 formulations for vapor pressure, frostpoint temperature, dewpoint temperature, and enhancement factors in the range −100 to +100 °C",
  "governance.source.2.edition":
    "Third International Symposium on Humidity & Moisture, 1998",
  "governance.source.3.section": "bijlage E (vgl. E.1 + tabel E.1)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "DKD-R 5-8, bijlage A (model)",
  "governance.conformance.0.note":
    "De richtlijn rekent in vier stappen, elk met een eigen budget: de gastemperatuur in de klimaatkast (tabel 4), het dauwpunt in de klimaatkast (tabel 5), de daaruit berekende referentie-RV (tabel 6) en de aanwijsfout van het instrument (tabel 7). De methode heeft één meetmodel per stap, en de laatste twee lezen de eerdere: de rekenkern beoordeelt ze samen, met de covarianties, zodat de onzekerheid van de fout de voortplanting van alle basisbijdragen is.",
  "governance.conformance.1.ref": "DKD-R 5-8 (klimaatkast)",
  "governance.conformance.1.note":
    "De ruimtelijke homogeniteit en de temporele stabiliteit van de klimaatkast tellen apart mee voor de temperatuur en voor het dauwpunt, elk rechthoekig met het grootste verschil met het referentiepunt in het kalibratievolume en de grootste variatie over 30 min in de stationaire toestand; straling telt mee via het verschil tussen thermometers met verschillende emissiviteit. Het zijn waarden uit de karakterisering van de kast, per punt.",
  "governance.conformance.2.ref": "DKD-R 5-8 (standaarden)",
  "governance.conformance.2.note":
    "Standaardthermometer: gemiddelde van de aflezingen (type A), certificaat (correctie en U/k), resolutie, interpolatie tussen kalibratiepunten, drift, aansluittechniek, thermospanningen, warmteafvoer, zelfopwarming en hysterese. Dauwpunthygrometer: gemiddelde, certificaat, resolutie, interpolatie, drift, herhaalbaarheid, afhankelijkheid van de omgevingstemperatuur van de meetkop en drukverlies in de bemonsteringsleiding, gecorrigeerd en met zijn onzekerheid.",
  "governance.conformance.3.ref": "DKD-R 5-8 en Hardy (1998) (RV-vergelijking)",
  "governance.conformance.3.note":
    "De referentie-RV is 100·e_w(T_d)/e_w(T), met de vergelijking van Wexler voor de verzadigingsdampdruk boven water en de ITS-90-coëfficiënten van Hardy (1998). Daarmee geeft het voorbeeld van de richtlijn 79,28 %rh, zoals tabel 6 vermeldt; de Magnus-formule die de methode gebruikte gaf 79,31 %rh. De verrijkingsfactor valt weg in de verhouding bij gelijke druk (de richtlijn verwaarloost hem om dezelfde reden). De onzekerheid van de vergelijking en de afronding van de berekende RV tellen mee als één rechthoekige term, 0,1 %rh in het voorbeeld van de richtlijn. De gevoeligheden zijn de afgeleiden van de vergelijking in het punt: 4,91 en 5,06 %rh/K bij 19,94 °C, waar de richtlijn voor de temperatuur 4,92 %rh/K vermeldt, genomen bij 20 °C; de bijdragen (0,66 en 0,42 %rh) zijn die van de richtlijn.",
  "governance.conformance.4.ref": "DKD-R 5-8 (gecorreleerde temperaturen)",
  "governance.conformance.4.note":
    "In de methode komen de gastemperatuur en het dauwpunt van twee onafhankelijke instrumenten, zoals in de richtlijn. Wanneer dezelfde thermometer, of dezelfde kalibratie, in beide metingen voorkomt, is de gemeenschappelijke term een grootheid die beide modellen delen (de modeleditor laat toe haar als gedeeld te declareren), en de covariantie van de twee temperaturen telt mee in de referentie-RV.",
  "governance.conformance.5.ref": "DKD-R 5-8 (instrument)",
  "governance.conformance.5.note":
    "Van het instrument tellen mee: het gemiddelde van de aflezingen (type A, met het aantal aflezingen), de resolutie, de hysterese (halve breedte gelijk aan de helft van het verschil tussen de dalende en stijgende aanwijzing, wanneer de sequentie haar onderzoekt; nul bij sequenties die dat niet doen), en de warmteafvoer en zelfopwarming van de sensor, beide voortgeplant via de gevoeligheid van de RV voor de temperatuur.",
  "governance.conformance.6.ref": "DKD-R 5-8 en EA-4/02 (dekkingsfactor)",
  "governance.conformance.6.note":
    "De richtlijn neemt k = 2 met 60 aflezingen van elk instrument en zegt dat met tien aflezingen of minder een factor uit de t-verdeling nodig kan zijn. Met de aflezingen als gegevens geldt een vaste k = 2 niet meer bij weinig aflezingen (EA-4/02); de methode declareert de waarschijnlijkheid van 95,45 % en de afgekapte regel, en k komt uit de t-verdeling bij de effectieve vrijheidsgraden: 2,00 in het voorbeeld van de richtlijn, groter met drie aflezingen.",
  "governance.conformance.7.ref":
    "EA-4/02 en NIT-DICLA-021 (vrijheidsgraden van k)",
  "governance.conformance.7.note":
    "Verklaarde regel voor de vrijheidsgraden van de dekkingsfactor: afgekapt. De factor k van de t-verdeling wordt genomen bij de effectieve vrijheidsgraden, afgekapt tot het naastlagere gehele getal, zoals EA-4/02 en NIT-DICLA-021 voorschrijven voor het aflezen van hun tabel van dekkingsfactoren en zoals de GUM toestaat; het certificaat drukt dat gehele getal af. Deze methode is geschreven voor laboratoria die volgens de regels van EA of Cgcre geaccrediteerd zijn; daarbuiten staat de GUM ook de fractionele regel toe, die het laboratorium in de methode kan verklaren.",
  "governance.verificar.0.ref": "DKD-R 5-8 (klimaatkast)",
  "governance.verificar.0.item":
    "Per punt in te voeren WAARDEN: de ruimtelijke inhomogeniteit en de temporele instabiliteit van de temperatuur en van het dauwpunt en de invloed van straling, uit de karakterisering van de kast in het kalibratievolume. Gebruik niet de waarden van het voorbeeld.",
  "governance.verificar.1.ref": "DKD-R 5-8 (standaarden)",
  "governance.verificar.1.item":
    "De correcties en uitgebreide onzekerheden van de standaarden komen uit hun certificaten in het punt; de termen voor resolutie, interpolatie, drift en overige invloeden van de standaarden komen uit de geschiedenis en het onderzoek van het laboratorium.",
  "governance.verificar.2.ref": "DKD-R 5-8 (instrument)",
  "governance.verificar.2.item":
    "Zelfopwarming en warmteafvoer van de sensor: bepaal ze zoals de richtlijn beschrijft (aflezingen direct na inschakelen en na 30 min, of bij verschillende stroomsnelheden; geleidelijk uittrekken van de sensor). Met de sensor en 1 m kabel in de kast kan de warmteafvoer nul zijn.",
  "governance.verificar.3.ref": "DKD-R 5-8 (sequenties)",
  "governance.verificar.3.item":
    "Hysterese: voer het verschil tussen de dalende en stijgende aanwijzing in wanneer de sequentie haar onderzoekt; met het gemiddelde van beide richtingen als aanwijzing telt de helft van dat verschil mee als rechthoekige halve breedte. Voer bij sequenties zonder terugweg 0 in en vermeld de sequentie op het certificaat.",
  "governance.verificar.4.ref": "Hardy (1998)",
  "governance.verificar.4.item":
    "Met de spiegel tussen −36 °C en 0 °C kan er dauw (onderkoeld water) of rijp (ijs) op liggen: geef de laag op (1 of 2), en de referentievochtigheid gebruikt daarnaar de vergelijking van Hardy boven water of boven ijs, altijd betrokken op verzadiging boven water. Zorg voor de fase op de spiegel (bijvoorbeeld door hem onder −36 °C te koelen en daarna niet boven 0 °C te laten komen) of neem de mogelijke fout op in het budget.",
  "governance.verificar.5.item":
    "Het veld procedureCode gebruikt een streepje (—) als tijdelijke waarde; leg de procedurecode van het laboratorium vast in de certificaatinhoud.",
  "governance.omitted.0.appliesWhen":
    "dauwpunt tussen −36 °C en 0 °C zonder procedure die de fase verzekert",
  "governance.omitted.0.ref": "DKD-R 5-8 (dauw of rijp)",
  "governance.omitted.0.component":
    "Mogelijke fout van de vergelijking wanneer de fase op de spiegel niet verzekerd kan worden",
  "governance.omitted.1.appliesWhen":
    "kalibratie buiten een klimaatkast met thermometer en dauwpunthygrometer",
  "governance.omitted.1.ref": "DKD-R 5-8 (vochtgenerator)",
  "governance.omitted.1.component":
    "Referentie met een tweedruk- of mengstroomgenerator, of met RV-werkstandaarden, met de eigen termen van elk (bijlage A, tweede en derde voorbeeld)",
  "governance.omitted.2.appliesWhen":
    "verschillende drukken aan de spiegel en in de kast boven het gecorrigeerde drukverlies",
  "governance.omitted.2.ref": "DKD-R 5-8 (absolute druk)",
  "governance.omitted.2.component":
    "Absolute druk in de verrijkingsfactoren, die de richtlijn verwaarloost vanwege hun zeer kleine gevoeligheden",
  "governance.omitted.3.appliesWhen":
    "instrument afgelezen via de analoge uitgang",
  "governance.omitted.3.ref": "DKD-R 5-8 (analoge signalen)",
  "governance.omitted.3.component":
    "Multimeter en schaling van een instrument met analoge uitgang (4 mA tot 20 mA, 0 V tot 10 V)",
  "governance.workedExample.source":
    "DKD-R 5-8 (10/2019), bijlage A, kalibratie in een klimaatkast bij 80 %rh en 20 °C, tabellen 4 tot en met 7; de cijfers die de richtlijn vermeldt (temperatuur, dauwpunt, referentie-RV, hun onzekerheden, de fout, u en U) worden gecontroleerd met de onafhankelijke referentie packages/method-templates/reference/independent-reference.py",
  "field.camada_espelho.label":
    "Laag op de spiegel in de punten onder 0 °C (0 = niet opgegeven; 1 = dauw, water; 2 = rijp, ijs)",
  "formula.geada_ponto.label":
    "Rijp op de spiegel in dit punt (1 = rijp, 0 = dauw)",
  "formula.orvalho_corrigido.label":
    "Dauwpunt gecorrigeerd voor de spiegel en het drukverlies",
  "formula.temperatura_corrigida.label":
    "Gastemperatuur gecorrigeerd volgens het certificaat",
  "model.ur_camara.quantity.G.label": "Rijp op de spiegel (1) of dauw (0)",
  "model.erro_ur.quantity.G.label": "Rijp op de spiegel (1) of dauw (0)",
  "validation.camada_informada.message":
    "Er is een dauwpunt onder 0 °C: geef aan of de spiegel dauw, water (1), of rijp, ijs (2), droeg. Elke fase heeft haar eigen dampdrukvergelijking, en de verkeerde verschuift de referentievochtigheid met enkele procenten.",
  "validation.camada_valida.message":
    "De laag op de spiegel is 1 (dauw, water) of 2 (rijp, ijs).",
};
