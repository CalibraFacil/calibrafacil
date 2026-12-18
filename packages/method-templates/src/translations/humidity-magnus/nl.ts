import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Kalibratie van thermohygrometers (RV) op basis van de aanwijsfout",
  description:
    "Kalibratie van thermohygrometers in relatieve vochtigheid door vergelijking met een dauwpuntreferentie. De referentie-RV wordt berekend met RV = 100·e_w(t_d)/e_w(t) volgens de formule van Magnus (WMO CIMO Bijlage 4.B, boven water, geldig van −45 tot 60 °C); de aanwijsfout is E = aangewezen RV − referentie-RV. De gecombineerde standaardonzekerheid wordt door de GUM-rekenmotor via de exp()-termen voortgeplant (EA-4/02) en omvat een benaderingsterm van de formule van Magnus zelf (rechthoekige afwijkingsgrens). De dekkingsfactor is k = 2: omdat alle ingangsgrootheden van type B zijn, is ν_eff = ∞ (EA-4/02 Bijlage E) en geeft Tabel E.1 k = 2,00. Concept in afwachting van metrologische beoordeling.",
  "field.pontos_umidade.label": "Kalibratiepunten voor vochtigheid",
  "field.pontos_umidade.column.temperatura.label": "Luchttemperatuur (t)",
  "field.pontos_umidade.column.ponto_orvalho.label": "Referentiedauwpunt (t_d)",
  "field.pontos_umidade.column.leitura_ur.label":
    "Aangewezen relatieve vochtigheid",
  "formula.es_t.label": "Verzadigingsdampdruk bij de luchttemperatuur (e_w(t))",
  "formula.es_td.label": "Dampdruk bij het dauwpunt (e_w(t_d))",
  "formula.ur_referencia.label": "Referentie-RV",
  "model.erro_ur.label": "Aanwijsfout van de RV (E)",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "De referentie-RV wordt berekend uit het dauwpunt en de luchttemperatuur met de formule van Magnus (WMO CIMO Bijlage 4.B): RV = 100·e_w(t_d)/e_w(t), met e_w(T) = 6,112·exp(17,62·T/(243,12+T)) hPa. De aanwijsfout is E = aangewezen RV − referentie-RV. De formule boven water is geldig van −45 tot 60 °C (WMO Bijlage 4.B); onder 0 °C geldt de set boven ijs, die buiten het toepassingsgebied van deze methode valt.",
  "certificate.section.1.title": "SYMBOLEN",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Verzadigingsdampdruk boven water (Magnus, WMO Bijlage 4.B, geldig van −45 tot 60 °C).",
  "certificate.section.1.item.1.term": "t_d",
  "certificate.section.1.item.1.definition": "Referentiedauwpunt.",
  "certificate.section.1.item.2.term": "E",
  "certificate.section.1.item.2.definition":
    "Aanwijsfout van de RV (aangewezen − referentie).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Uitgebreide meetonzekerheid (U = k·u_c, k = 2).",
  "certificate.section.1.item.4.term": "k",
  "certificate.section.1.item.4.definition":
    "Dekkingsfactor gelijk aan 2 (alle ingangsgrootheden zijn van type B, ν_eff = ∞; EA-4/02 §5.1, Bijlage E, Tabel E.1).",
  "certificate.section.2.title": "MEETONZEKERHEID",
  "certificate.section.2.paragraph.0":
    "De gecombineerde standaardonzekerheid wordt volgens EA-4/02 voortgeplant vanuit de ingangsonzekerheden (aangewezen RV, temperatuur, dauwpunt) via de exp()-termen van de formule van Magnus, vermeerderd met de benaderingsonzekerheid van de formule zelf (afwijkingsgrens gemodelleerd als rechthoekige verdeling).",
  "certificate.section.2.paragraph.1":
    "De uitgebreide meetonzekerheid is U = k·u_c met k = 2. Omdat alle ingangsgrootheden van type B zijn, is het effectieve aantal vrijheidsgraden oneindig (EA-4/02 Bijlage E) en geeft Tabel E.1 k = 2,00, een situatie die verenigbaar is met §5.1 (normale verdeling en betrouwbare onzekerheid).",
  "certificate.section.3.item.0":
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde instrument, op het moment van de kalibratie.",
  "certificate.section.3.item.1":
    "Dit certificaat is niet geldig voor doeleinden van de wettelijke metrologie.",
  "scenario.ponto_23C_orvalho12C.label":
    "Punt: lucht 23 °C, dauwpunt 12 °C, aangewezen 50,5 %RH (binnen het domein, −45…60 °C)",
  "scenario.envelope_90C.label":
    "Grensgeval (BUITEN HET DOMEIN −45…60 °C): lucht 90 °C, dauwpunt 85 °C — alleen numerieke test van de rekenmotor",
  "governance.summary":
    "Kalibratie van een thermohygrometer (relatieve vochtigheid) op basis van de aanwijsfout tegen een dauwpuntreferentie, met de formule van Magnus voor de verzadigingsdampdruk (geldig van −45 tot 60 °C boven water). De standaardonzekerheid wordt voortgeplant via de exp()-termen van de GUM-rekenmotor (zonder met de hand afgeleide gevoeligheidscoëfficiënten) en omvat een benaderingsterm van de formule zelf. De factor k = 2 is een BESLISSING: alle ingangsgrootheden zijn van type B, dus ν_eff = ∞ en Tabel E.1 van EA-4/02 geeft k = 2,00. CONCEPT in afwachting van metrologische beoordeling.",
  "governance.measurand":
    "E = aangewezen RV − referentie-RV; UR_ref = 100·e_w(t_d)/e_w(t) volgens Magnus (WMO CIMO Bijlage 4.B, boven water, −45 tot 60 °C)",
  "governance.source.0.section":
    "Bijlage 4.B — verzadigingsdampdruk boven water e_w(t) = 6.112·exp(17.62·t/(243.12 + t)) hPa, geldig van −45 tot 60 °C; RH = 100·e'_w(p,t_d)/e'_w(p,t)",
  "governance.source.0.title": "WMO No. 8 (CIMO-gids)",
  "governance.source.0.edition": "ed. 2018 (Vol. I)",
  "governance.source.1.section":
    "officiële pagina van de gids (toegang tot de delen/hoofdstukken)",
  "governance.source.1.title": "WMO No. 8 (CIMO-gids) — programmapagina",
  "governance.source.1.edition": "WMO/CIMO",
  "governance.source.2.section":
    "maximale relatieve fout van 0,597 % van de set 6.112/17.62/243.12 boven water (−40 tot 50 °C) — bron van de benaderingsterm, NIET van de WMO",
  "governance.source.2.title":
    "Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601",
  "governance.source.2.edition": "Tabel III (set SA90)",
  "governance.source.3.section":
    "k=2 voor een normale en betrouwbare verdeling + Bijlage E (type B ⇒ ν=∞) + Tabel E.1 (ν=∞ ⇒ k=2,00)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "WMO No. 8 Bijlage 4.B",
  "governance.conformance.0.note":
    "Model: UR_ref = 100·e_w(t_d)/e_w(t) (werkelijke dampdruk bij het referentiedauwpunt t_d gedeeld door de verzadigingsdampdruk bij de luchttemperatuur t); E = UR_ind − UR_ref. De vermenigvuldiger 6,112 hPa en de verhogingsfactor f(p) vallen in de verhouding tegen elkaar weg.",
  "governance.conformance.1.ref": "WMO No. 8 Bijlage 4.B",
  "governance.conformance.1.note":
    "Geldigheidsdomein: de formule boven water geldt van −45 tot 60 °C (zuivere fase). Onder 0 °C bestaat een afzonderlijke set boven ijs (6,112·exp(22,46·t/(272,62 + t)), van −65 tot 0 °C), die hier niet is gemodelleerd.",
  "governance.conformance.2.ref": "Alduchov & Eskridge (1996) Tabel III",
  "governance.conformance.2.note":
    "De set 6,112/17,62/243,12 is die van Sonntag-1990 (SA90); de maximale relatieve fout is 0,597 % over −40 tot 50 °C (slechtste geval rond −35 °C). Het is een GRENS van de afwijking, gemodelleerd als rechthoekige halve breedte a = 0,597 % ⇒ u = a/√3 (ν = ∞) op de referentie-RV. Dit getal staat NIET in de bijlage van de WMO.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Bijlage E + Tabel E.1",
  "governance.conformance.3.note":
    "Dekkingsfactor als BESLISSING: omdat geen enkele ingangsgrootheid van type A is met weinig waarnemingen, beschouwt EA-4/02 de schatting als voldoende betrouwbaar; aangezien alle van type B zijn, is ν_eff = ∞ (Bijlage E) en geeft Tabel E.1 k = 2,00, verenigbaar met de k = 2 die EA-4/02 toestaat voor een normale en betrouwbare verdeling. Daarom is k in het model op 2 vastgezet.",
  "governance.conformance.4.ref": "EA-4/02 M:2022",
  "governance.conformance.4.note":
    "De standaardonzekerheid wordt vanuit de ingangsgrootheden (aangewezen RV, temperatuur, dauwpunt) voortgeplant via de exp()-termen van de formule van Magnus, vermeerderd met de benaderingsterm; de uitgebreide is U = k·u_c (symbolische gevoeligheden, zonder met de hand afgeleide coëfficiënten).",
  "governance.verificar.0.ref": "Alduchov & Eskridge (1996) Tabel III",
  "governance.verificar.0.item":
    "Te bevestigen WAARDE: de halve breedte van de Magnus-benaderingsterm (c_aprox). Standaard 0,597 % (maximale grens van −40 tot 50 °C, set SA90), rechthoekig ⇒ u = a/√3, ν = ∞. Bij gangbare gebruikspunten is de afwijking kleiner dan dit slechtste geval — de metroloog kan een kleinere waarde onderbouwen. Toegeschreven aan Alduchov & Eskridge, NIET aan de WMO.",
  "governance.verificar.1.ref": "WMO No. 8 Bijlage 4.B",
  "governance.verificar.1.item":
    "De Magnus-coëfficiënten (6,112 hPa, 17,62, 243,12 °C) komen EXACT overeen met de set boven water uit Bijlage 4.B — niet wijzigen.",
  "governance.verificar.2.ref": "WMO No. 8 Bijlage 4.B",
  "governance.verificar.2.item":
    "Geldigheidsdomein: deze methode bestrijkt alleen de fase boven water, van −45 tot 60 °C. Onder 0 °C wordt de set boven ijs gebruikt (buiten het toepassingsgebied). Houd de kalibratiepunten binnen −45 tot 60 °C.",
  "governance.verificar.3.item":
    "De standaardonzekerheden van de ingangsgrootheden zijn voorlopige representatieve waarden (leg ze vast op basis van de certificaten van de dauwpuntspiegel / thermometer / resolutie van het instrument).",
  "governance.verificar.4.ref": "EA-4/02 M:2022 Bijlage E",
  "governance.verificar.4.item":
    "k = 2 is een beslissing (alle ingangsgrootheden type B ⇒ ν_eff = ∞ ⇒ Tabel E.1 geeft 2,00), geen aanname. Komt er ooit een type A-term met weinig waarnemingen bij (bijv. een kolom met herhaalde aflezingen), verwijder dan de vaste coverageFactor zodat de rekenmotor k via Student-t (ν_eff) afleidt.",
  "governance.verificar.5.item":
    "Aanname t_d ≈ t_água; geen term voor een temperatuurgradiënt tussen de sensor en de referentie.",
  "governance.verificar.6.item":
    "Resolutie en kortetermijninstabiliteit van de aflezing van het instrument.",
  "governance.verificar.7.item":
    "Standaardonzekerheid van de referentiethermometer.",
  "governance.verificar.8.item":
    "Standaardonzekerheid van de referentiedauwpuntspiegel.",
  "governance.verificar.9.item":
    "Het veld procedureCode gebruikt een streepje (—) als tijdelijke waarde; leg de procedurecode van het laboratorium vast in de certificaatinhoud.",
  "governance.omitted.0.appliesWhen": "temperatuur onder 0 °C",
  "governance.omitted.0.ref": "WMO No. 8 Bijlage 4.B",
  "governance.omitted.0.component":
    "Magnus-coëfficiënten boven ijs (andere coëfficiëntenset)",
  "governance.omitted.1.appliesWhen":
    "relevante temperatuurgradiënt tussen de sensor en de referentie",
  "governance.omitted.1.ref": "WMO No. 8 Bijlage 4.B",
  "governance.omitted.1.component":
    "Term voor de temperatuurgradiënt (aanname t_d ≈ t_água)",
  "governance.workedExample.source":
    "Onafhankelijk herberekend: packages/method-templates/reference/independent-reference.py (exacte breuken en mpmath, zonder code van het product) uit de formules en de invoer van het voorbeeld; de test toetst elk opgegeven getal eraan",
};
