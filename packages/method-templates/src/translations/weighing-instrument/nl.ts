import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Kalibratie van niet-automatische weegwerktuigen (NAWI) op basis van de aanwijsfout",
  description:
    "Kalibratie van niet-automatische weegwerktuigen (elektronische balansen) op basis van de aanwijsfout E = aanwijzing − m_ref (conventionele massa van de referentiegewichten), volgens EURAMET cg-18. Onzekerheid uit herhaalbaarheid (type A), afronding bij nul en bij belasting, excentriciteit, onzekerheid van de referentiegewichten, luchtopwaartse kracht en drift, kwadratisch gesommeerd; dekkingsfactor k via Welch–Satterthwaite + Student-t bij 95,45 % (Bijlage B3). Convectie uitgesteld ({{verify}}). Concept in afwachting van metrologische beoordeling.",
  "field.pontos_pesagem.label": "Kalibratiepunten voor de weging",
  "field.pontos_pesagem.column.carga_nominal.label":
    "Nominale belasting van het punt",
  "field.pontos_pesagem.column.m_ref.label":
    "Conventionele massa van de referentiegewichten (m_ref)",
  "field.pontos_pesagem.column.indicacao.label":
    "Aanwijzing in de foutproef (I)",
  "field.pontos_pesagem.column.incerteza_padrao.label":
    "Uitgebreide meetonzekerheid van de referentiegewichten (U)",
  "field.pontos_pesagem.column.k_referencia.label":
    "Factor k uit het certificaat van het normaal",
  "field.pontos_pesagem.column.resolucao.label":
    "Resolutie / afleeseenheid (d)",
  "field.pontos_pesagem.column.u_empuxo.label":
    "Onzekerheid door luchtopwaartse kracht (u(δm_B))",
  "field.pontos_pesagem.column.deriva.label":
    "Driftgrens van de referentiegewichten (D)",
  "model.erro_indicacao.label": "Aanwijsfout (E)",
  "curveFit.aproximacao_erro.label":
    "Aanwijsfout benaderd door een rechte door de oorsprong (E_appr)",
  "model.erro_indicacao.quantity.I.label": "Aanwijzing bij de foutproef",
  "model.erro_indicacao.quantity.m_ref.label":
    "Conventionele massa van de standaarden",
  "model.erro_indicacao.quantity.dI_dig0.label": "Afronding bij nul",
  "model.erro_indicacao.quantity.dI_digL.label": "Afronding onder belasting",
  "model.erro_indicacao.quantity.dI_rep.label":
    "Herhaalbaarheid van één aanwijzing",
  "model.erro_indicacao.quantity.dI_ecc.label": "Excentriciteit",
  "model.erro_indicacao.quantity.dm_B.label": "Opwaartse kracht van de lucht",
  "model.erro_indicacao.quantity.dm_D.label": "Drift van de standaarden",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "De kalibratie wordt uitgevoerd door vergelijking van de conventionele massa van de referentiegewichten met de aanwijzing van het instrument. De aanwijsfout is E = aanwijzing − m_ref (EURAMET cg-18 §7.1-1).",
  "certificate.section.1.title": "SYMBOLEN",
  "certificate.section.1.item.0.term": "m_ref",
  "certificate.section.1.item.0.definition":
    "Conventionele massa van de referentiegewichten.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Aanwijsfout (aanwijzing − m_ref).",
  "certificate.section.1.item.2.term": "d",
  "certificate.section.1.item.2.definition": "Resolutie / afleeseenheid.",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Uitgebreide meetonzekerheid (U = k·u_c).",
  "certificate.section.2.title": "MEETONZEKERHEID",
  "certificate.section.2.paragraph.0":
    "De gecombineerde standaardonzekerheid is bepaald volgens EA-4/02 / cg-18 §7.1.3, door kwadratische sommatie van de herhaalbaarheid (type A), de afronding bij nul en bij belasting, de excentriciteit, de onzekerheid van de referentiegewichten, de luchtopwaartse kracht en de drift.",
  "certificate.section.2.paragraph.1":
    "De uitgebreide meetonzekerheid is U = k·u_c, waarbij de dekkingsfactor k is bepaald uit het effectieve aantal vrijheidsgraden (Welch–Satterthwaite) en de Student-t-verdeling voor een dekkingswaarschijnlijkheid van ongeveer 95,45 % (cg-18 Bijlage B3). k nadert 2 wanneer de type B-bijdragen overheersen en neemt toe (bijv. ~2,87 bij nulbelasting) wanneer de herhaalbaarheid overheerst. Waar een rechthoekige bijdrage overheerst (de overige samen ten hoogste 0,3 maal die bijdrage), is k de factor van de rechthoekige verdeling, 1,65 voor 95 % (EA-4/02 §S9.14). De methode neemt de factor van de verdeling alleen wanneer het interval dat hij geeft de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt (voor een rechthoekige bijdrage bij 95,45 %, wanneer de overige samen hoogstens 0,114 ervan bedragen); anders houdt ze de factor van Student, en het certificaat zegt dat het interval meer dan de opgegeven waarschijnlijkheid dekt.",
  "certificate.section.2.paragraph.2":
    "{{verify}} De bijdrage van convectie (§7.1.2.4) is niet meegenomen (relevant voor klasse F1 of beter).",
  "certificate.section.3.item.0":
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde instrument, op het moment van de kalibratie.",
  "certificate.section.3.item.1":
    "Dit certificaat is niet geldig voor doeleinden van de wettelijke metrologie.",
  "scenario.ponto_100g_h1.label":
    "Punt 100 g (cg-18 Bijlage H1, klasse E2, optie 1)",
  "scenario.aproximacao_h1.label":
    "Vier belastingen en de benadering van de fout door een rechte door de oorsprong (cg-18 Bijlage H1, luchtopwaartse kracht uit de temperatuurvariatie, H1.4/A)",
  "governance.summary":
    "Generiek massasjabloon, gebaseerd op een richtlijn (EURAMET cg-18): kalibratie van een balans/NAWI op basis van de aanwijsfout, met het onzekerheidsbudget gevalideerd tegen voorbeeld H1 van de richtlijn. Concept in afwachting van metrologische beoordeling.",
  "governance.measurand": "E = aanwijzing − m_ref (cg-18)",
  "governance.source.0.title": "EURAMET cg-18",
  "governance.source.0.edition": "v4.0",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.source.2.section": "Tabel 2",
  "governance.source.2.title": "UKAS LAB 14",
  "governance.source.2.edition": "ed.8 (dec. 2025)",
  "governance.conformance.0.ref": "cg-18 (aanwijsfout)",
  "governance.conformance.0.note":
    "E = I − m_ref, waarbij I de aanwijzing van de FOUTPROEF is (netto-aflezing belast − onbelast) en m_ref de conventionele massa van de referentiegewichten. De standaarddeviatie van de herhaalbaarheid s komt uit een AFZONDERLIJKE proef met ≥5 belastingen — hier gescheiden gehouden.",
  "governance.conformance.1.ref": "cg-18 (onzekerheid van de aanwijzing)",
  "governance.conformance.1.note":
    "u²(I) = d₀²/12 + d_L²/12 + u²(δI_rep) + u²(δI_ecc): afronding van de aflezingen bij nul EN bij belasting (elk rechthoekig d/(2√3)), herhaalbaarheid (type A, s) en excentriciteit. In een punt zonder gewicht (referentiemassa nul) is de aanwijzing de nul zelf: alleen de afronding bij nul en de herhaalbaarheid dragen bij, zoals in het voorbeeld van de gids, en de afronding bij belasting telt niet mee.",
  "governance.conformance.2.ref": "cg-18 (onzekerheid van de referentiemassa)",
  "governance.conformance.2.note":
    "u²(m_ref) = u²(δm_c) + u²(δm_B) + u²(δm_D) [+ u²(δm_conv)]: gecertificeerde waarde U/k, luchtopwaartse kracht en drift.",
  "governance.conformance.3.ref": "cg-18 (gecombineerde standaardonzekerheid)",
  "governance.conformance.3.note":
    "Kwadratische sommatie (RSS), ongecorreleerde ingangsgrootheden.",
  "governance.conformance.4.ref":
    "EA-4/02 en NIT-DICLA-021 (vrijheidsgraden van k)",
  "governance.conformance.4.note":
    "Verklaarde regel voor de vrijheidsgraden van de dekkingsfactor: afgekapt. De factor k van de t-verdeling wordt genomen bij de effectieve vrijheidsgraden, afgekapt tot het naastlagere gehele getal, zoals EA-4/02 en NIT-DICLA-021 voorschrijven voor het aflezen van hun tabel van dekkingsfactoren en zoals de GUM toestaat; het certificaat drukt dat gehele getal af. Deze methode is geschreven voor laboratoria die volgens de regels van EA of Cgcre geaccrediteerd zijn; daarbuiten staat de GUM ook de fractionele regel toe, die het laboratorium in de methode kan verklaren.",
  "governance.conformance.5.ref":
    "EA-4/02 en EURAMET cg-18 (dominante bijdrage)",
  "governance.conformance.5.note":
    "Verklaarde keuze wanneer één rechthoekige, driehoekige of U-vormige bijdrage domineert (de overige samen ten hoogste 0,3 maal die bijdrage): de factor van die verdeling. De uitkomst is dan in wezen verdeeld zoals die bijdrage en de methode van de effectieve vrijheidsgraden is niet van toepassing; k is de factor van de verdeling voor de verklaarde waarschijnlijkheid (1,65 voor de rechthoekige bij 95 %), en het certificaat vermeldt uit welke verdeling hij komt. De motor herkent de dominante bijdrage; het beoordelingsscherm toont haar. De methode neemt de factor van de verdeling alleen wanneer het interval dat hij geeft de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt (voor een rechthoekige bijdrage bij 95,45 %, wanneer de overige samen hoogstens 0,114 ervan bedragen); anders houdt ze de factor van Student, en het certificaat zegt dat het interval meer dan de opgegeven waarschijnlijkheid dekt.",
  "governance.verificar.0.item":
    "De luchtopwaartse kracht u(δm_B) wordt ingevoerd als standaardonzekerheid (u_empuxo); bereken deze met de vergelijkingen voor de luchtopwaartse kracht uit de cg-18, uit de luchtdichtheid of uit de maximaal toelaatbare fout van de gewichtsklasse. Bij E2/E1-gewichten OVERHEERST de luchtopwaartse kracht meestal het budget — gebruik geen 0. De driftgrens D van de gewichten (deriva: D = k_D·U met k_D tussen 1 en 3, of zonder historie de maximaal toelaatbare fout van de klasse, volgens de cg-18) wordt rechthoekig ingevoerd, u(δm_D) = D/√3; ze wordt automatisch ingevuld vanuit het geselecteerde referentienormaal wanneer het normaal een driftgrens vermeldt (bewerkbaar); controleer ze aan de hand van het certificaat. Dit sjabloon neemt de luchtopwaartse kracht als standaardonzekerheid met een normale verdeling; de balansmethode met massa-evenwicht neemt hem als rechthoekig met gegeven halve breedte. Met de opwaartse kracht dominant volgt k hier Student (ongeveer 2,00) en kan het daar de rechthoekige factor 1,65 zijn, wat voor hetzelfde budget een U van ongeveer 17 % kleiner geeft (in het voorbeeld van 150 g uit de gids: 0,00221 g tegen 0,00267 g).",
  "governance.verificar.1.item":
    "Convectie is situatieafhankelijk — relevant voor klasse F1 of beter en afhankelijk van de acclimatisatie; tel u(δm_conv)=Δm_conv/√3 op wanneer dit van toepassing is.",
  "governance.verificar.2.item":
    "De deler voor de herhaalbaarheid is s (enkele aanwijzing van de foutproef); gebruik s/√N alleen als de gerapporteerde aanwijzing het gemiddelde van N aflezingen is. Hier is indicacao een enkele aflezing, dus wordt s gebruikt.",
  "governance.verificar.3.item":
    "De conventionele massa m_ref, de uitgebreide meetonzekerheid U en de factor k van het referentiegewicht worden automatisch ingevuld vanuit het geselecteerde referentienormaal (bewerkbaar); controleer ze vóór uitgifte aan de hand van het certificaat van het normaal (cg-18: u(δm_c) = U/k; op de meeste certificaten k=2). Tel bij een belasting uit meerdere gewichten de δm_c per gewicht REKENKUNDIG op (gecorreleerd), niet kwadratisch (cg-18; UKAS LAB 14) — de rekenkundige som ≥ de kwadratische som, dus is dit de CONSERVATIEVE benadering.",
  "governance.verificar.4.item":
    "BEVESTIGD (audit tegen cg-18 Bijlage B3 + EA-4/02 Tabel E.1): de dekkingsfactor k wordt BEREKEND (ν_eff via Welch–Satterthwaite + tweezijdige Student-t bij 95,45 %) en reproduceert tabel H1 van de richtlijn (ν_eff≈15538, k=2,00 in het punt 100 g). De dekkingsformules zijn ongewijzigd gebleven. ν_rep = n−1 = 4 geldt voor precies 5 herhaalbaarheidsaflezingen; type B-termen met ν=∞.",
  "governance.omitted.0.appliesWhen":
    "klasse F1 of beter; afhankelijk van de acclimatisatie",
  "governance.omitted.0.ref": "cg-18 (convectie)",
  "governance.omitted.0.component": "Convectie u(δm_conv) = Δm_conv/√3",
  "governance.omitted.1.appliesWhen":
    "instrument met meerdere intervallen / meerdere weegbereiken (d varieert met de belasting)",
  "governance.omitted.1.ref": "cg-18 (afleeseenheid)",
  "governance.omitted.1.component":
    "Eén afleeseenheid: het sjabloon gebruikt één d (kolom resolucao) zowel bij nul (d₀) als bij belasting (d_L) en veronderstelt dus d₀ = d_L. Bij een instrument met meerdere intervallen varieert d_I met de belasting (opmerking in de cg-18 over instrumenten met meerdere intervallen) — vul voor elk punt de d van het betreffende interval in.",
  "governance.workedExample.source":
    "EURAMET cg-18 v4.0, Bijlage H1/A, optie 1, belasting van 99,9999 g; de cijfers die de gids afdrukt (fout, bijdragen, u(E), ν(eff), k en U(E)) en de overige opgegeven getallen worden getoetst aan de onafhankelijke referentie packages/method-templates/reference/independent-reference.py",
  "field.repetibilidade.label": "Herhaalbaarheidsproef",
  "field.repetibilidade.column.carga.label": "Proefbelasting",
  "field.repetibilidade.column.leitura_1.label": "Aflezing 1",
  "field.repetibilidade.column.leitura_2.label": "Aflezing 2",
  "field.repetibilidade.column.leitura_3.label": "Aflezing 3",
  "field.repetibilidade.column.leitura_4.label": "Aflezing 4",
  "field.repetibilidade.column.leitura_5.label": "Aflezing 5",
  "field.excentricidade.label": "Excentriciteitsproef",
  "field.excentricidade.column.posicao.label": "Positie van de belasting",
  "field.excentricidade.column.indicacao.label":
    "Aanwijzing op de positie (I_Li)",
  "field.indicacao_centro.label":
    "Aanwijzing met de belasting in het midden (I_L1)",
  "field.carga_excentricidade.label":
    "Belasting van de excentriciteitsproef (L_ecc)",
  "formula.media_repetibilidade.label":
    "Gemiddelde van de herhaalbaarheidsproef",
  "formula.variancia.label": "Variantie van één aanwijzing (s²)",
  "formula.desvio_padrao.label": "Standaardafwijking van één aanwijzing (s)",
  "formula.maior_variancia.label":
    "Grootste variantie van de herhaalbaarheidsproef (s²)",
  "formula.diferenca_excentricidade.label":
    "Verschil met de aanwijzing in het midden (ΔI_ecc)",
  "formula.diferenca_excentricidade_abs.label":
    "Absoluut verschil met de aanwijzing in het midden",
  "formula.maior_diferenca_excentricidade.label":
    "Grootste excentriciteitsverschil (|ΔI_ecc|max)",
  "certificate.section.2.paragraph.3":
    "De vermelde standaardafwijking van de herhaalbaarheid geldt voor één aanwijzing, en de grootste ervan telt mee in de onzekerheid van elk punt (EURAMET cg-18 §7.1.1.3, §8.3). De excentriciteit wordt vermeld als het verschil ΔI_ecc tussen de aanwijzing op elke positie en de aanwijzing met de belasting in het midden, en als het grootste van die verschillen, dat evenredig met de belasting meetelt in de onzekerheid (cg-18 §6.3, §7.1.1.4; DOQ-CGCRE-097 10.4.1).",
  "governance.omitted.2.ref": "cg-18 (onzekerheid bij gebruik)",
  "governance.omitted.2.component":
    'Onzekerheid van een weegresultaat bij gebruik: het is geen kalibratieresultaat. cg-18 staat het toe als informatie bij het certificaat "zonder er deel van uit te maken", en het hangt af van gebruiksomstandigheden die de kalibratie niet meet (temperatuurverandering op de locatie, opwaartse kracht van de lucht op de gewogen voorwerpen, tijd tussen afregelingen, bedrijfsmodus).',
  "governance.omitted.2.appliesWhen":
    "wanneer de klant om de onzekerheid bij gebruik vraagt; bereken die met de gebruiksomstandigheden die hij opgeeft",
};
