import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Gravimetrische kalibratie van volume (glaswerk)",
  description:
    "Gravimetrische kalibratie van volumetrisch glaswerk (maatkolven, pipetten, buretten) bij 20 °C: het vat wordt leeg en gevuld met water gewogen; de watermassa wordt omgerekend naar volume met de vergelijking uit ISO 4787 / EURAMET cg-19 Vgl. (1), met de waterdichtheid volgens de formule van Tanaka (Vgl. 2). De onzekerheid wordt door de GUM-rekenmotor voortgeplant vanuit de ingangsonzekerheden (EA-4/02 / cg-19). Concept in afwachting van metrologische beoordeling.",
  "field.determinacoes.label": "Gravimetrische bepalingen",
  "field.determinacoes.column.volume_nominal.label":
    "Nominaal volume van het glaswerk",
  "field.determinacoes.column.I_L.label": "Weging van het gevulde vat (I_L)",
  "field.determinacoes.column.I_E.label": "Weging van het lege vat (I_E)",
  "field.determinacoes.column.t_w.label": "Watertemperatuur (t_w)",
  "field.determinacoes.column.rho_a.label": "Luchtdichtheid (ρ_A)",
  "field.determinacoes.column.rho_b.label":
    "Dichtheid van de referentiegewichten (ρ_B)",
  "field.determinacoes.column.gamma.label":
    "Kubieke uitzettingscoëf. van het materiaal (γ)",
  "model.volume_v0.label": "Volume bij 20 °C (V₀)",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Gravimetrische methode (EURAMET cg-19 §6.1 Vgl. 5 / §6.4 Vgl. 16 / ISO 4787): de bevatte/afgeleverde watermassa wordt omgerekend naar volume bij 20 °C, met de waterdichtheid volgens de formule van Tanaka (Vgl. 2) en de dichtheid van de referentiegewichten (ρ_B) als ingangsgrootheid. Het model telt hulpcomponenten met verwachtingswaarde nul op voor de aflezing van de meniscus (ΔV_men) en voor de herhaalbaarheid (ΔV_rep).",
  "certificate.section.1.title": "SYMBOLEN",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volume bij de referentietemperatuur van 20 °C.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Waterdichtheid (Tanaka, cg-19 Vgl. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Dichtheid van de referentiegewichten (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Uitgebreide meetonzekerheid U = k·u_c, met k afgeleid uit het effectieve aantal vrijheidsgraden volgens Welch–Satterthwaite (Student-t, 95 %).",
  "certificate.section.2.title": "MEETONZEKERHEID",
  "certificate.section.2.paragraph.0":
    "De gecombineerde standaardonzekerheid wordt volgens EA-4/02 voortgeplant vanuit de onzekerheden van de ingangsgrootheden (massa, temperatuur, luchtdichtheid, dichtheid van de referentiegewichten, uitzettingscoëfficiënt), aangevuld met de hulpcomponenten voor de aflezing van de meniscus (cg-19 §6.3.7.1) en voor de herhaalbaarheid (cg-19 §6.3.9).",
  "certificate.section.2.paragraph.1":
    "De dekkingsfactor k is niet op 2 vastgezet: het effectieve aantal vrijheidsgraden wordt geschat met de formule van Welch–Satterthwaite (cg-19 §6.7 Vgl. 28 / EA-4/02 Bijlage E) en daaruit wordt de k van Student-t voor 95 % afgeleid; de herhaalbaarheidscomponent, met een eindig aantal vrijheidsgraden (ν = n − 1), maakt ν_eff eindig (vgl. cg-19 §7.1.5).",
  "certificate.section.3.item.0":
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde instrument, op het moment van de kalibratie.",
  "certificate.section.3.item.1":
    "Dit certificaat is niet geldig voor doeleinden van de wettelijke metrologie.",
  "scenario.balao_100mL_20C.label": "Maatkolf ~100 mL bij 20 °C",
  "scenario.envelope_agua_fria_5C.label":
    "Grensgeval: water van 5 °C (bevestigt dat er geen DOMAIN/EXPONENT error optreedt)",
  "governance.summary":
    "Gravimetrische kalibratie van volumetrisch glaswerk (maatkolf / pipet) bij de referentietemperatuur t0 = 20 °C. De meetvergelijking is uit de geciteerde richtlijn overgenomen en klopt; de onzekerheid wordt door de GUM-rekenmotor voortgeplant (zonder met de hand afgeleide gevoeligheidscoëfficiënten). CONCEPT in afwachting van metrologische beoordeling.",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t − t0)] + ΔV_men + ΔV_rep (ISO 4787 / cg-19 Vgl. 5 en Vgl. 16)",
  "governance.source.0.title": "EURAMET cg-19",
  "governance.source.0.edition": "v4.1 (12/2025)",
  "governance.source.1.section":
    "bron van de volumevergelijking, waarnaar de cg-19 verwijst",
  "governance.source.1.title": "ISO 4787",
  "governance.source.1.edition": "2010",
  "governance.source.2.section":
    "Bijlage E (E.1 Welch–Satterthwaite + Tabel E.1)",
  "governance.source.2.title": "EA-4/02",
  "governance.source.2.edition": "M:2022",
  "governance.conformance.0.ref": "cg-19 Vgl. (5) en Vgl. (16)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_rep, met Δm = I_L − I_E, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). De ΔV-componenten hebben verwachtingswaarde nul: zij dragen alleen een standaardonzekerheid en een eigen aantal vrijheidsgraden.",
  "governance.conformance.1.ref": "cg-19 Vgl. (2)",
  "governance.conformance.1.note":
    "Waterdichtheid ρ_W volgens de formule van Tanaka met de coëfficiënten a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL (letterlijke overname van p.6). Opgenomen in de uitdrukking van V0 zodat de onzekerheid van de temperatuur via ρ_W en via de γ-term wordt voortgeplant (correct gecorreleerd).",
  "governance.conformance.2.ref": "cg-19 (dichtheid van de gewichten)",
  "governance.conformance.2.note":
    "ρ_B (dichtheid van de referentiegewichten) als ingangsgrootheid opgenomen, afkomstig uit het certificaat van de gewichtenset of uit de klasse volgens OIML R 111-1 (standaardwaarde cg-19 = 8,0 g/mL); t0 = 20 °C.",
  "governance.conformance.3.ref": "cg-19 (herhaalbaarheid en meniscus)",
  "governance.conformance.3.note":
    "ΔV_rep (herhaalbaarheid, type A, u = s(V0)/√n, ν = n − 1) en ΔV_men (aflezing van de meniscus, type B, ν = ∞). Het voorbeeld uit de cg-19 en ISO 4787 gebruiken n = 10 vullingen → ν = 9.",
  "governance.conformance.4.ref": "cg-19 Vgl. (28) / EA-4/02 Bijlage E",
  "governance.conformance.4.note":
    "Dekkingsfactor k NIET op 2 vastgezet: ν_eff geschat via Welch–Satterthwaite en de k van Student-t voor 95 % afgeleid door de rekenmotor. De component ΔV_rep, met eindige ν, maakt ν_eff eindig → k > 1,96 (vgl. het voorbeeld uit de cg-19: ν_eff = 19 → k ≈ 2,15).",
  "governance.verificar.0.ref": "cg-19 / CIPM (ingangsonzekerheden)",
  "governance.verificar.0.item":
    "De STANDAARDONZEKERHEDEN van de ingangsgrootheden zijn REPRESENTATIEVE waarden, overgenomen uit het uitgewerkte voorbeeld van cg-19 v4.1 (Tabel 2). De metroloog moet ze vervangen door die uit de eigen certificaten (balans, thermometer, gewichtenset, luchtdichtheid) en door de herhaalbaarheidsreeks van het laboratorium.",
  "governance.verificar.1.ref": "cg-19 (luchtdichtheid)",
  "governance.verificar.1.item":
    "ρ_A wordt als ingangsgrootheid genomen; de cg-19 leidt deze af uit de omgevings-T/p/RV (CIPM). In deze versie rechtstreeks ingevoerd.",
  "governance.verificar.2.ref": "cg-19 (dichtheid van de gewichten)",
  "governance.verificar.2.item":
    "ρ_B (dichtheid van de referentiegewichten) komt uit het certificaat van de gewichtenset of uit de klasse volgens OIML R 111-1; de standaardwaarde 8,0 g/mL is alleen representatief.",
  "governance.verificar.3.ref": "cg-19 / ISO 4787 (herhaalbaarheid)",
  "governance.verificar.3.item":
    "ΔV_rep (herhaalbaarheid): voorlopige grootte; het laboratorium bepaalt u = s(V0)/√n uit de eigen reeks. Het aantal vrijheidsgraden ν = n − 1 (n = 10 vullingen → ν = 9) is wat ν_eff eindig maakt en de rekenmotor k > 1,96 laat afleiden.",
  "governance.verificar.4.ref": "cg-19 (meniscus)",
  "governance.verificar.4.item":
    "ΔV_men (aflezing van de meniscus): voorlopige grootte, rechthoekige verdeling (deler √3) of driehoekige verdeling (deler √6) afhankelijk van de optische opstelling; het laboratorium voert de al teruggerekende standaardonzekerheid in.",
  "governance.verificar.5.item":
    "De slug van het instrumenttype is ‘pipeta’ — geldt ook voor maatkolf / buret.",
  "governance.verificar.6.ref": "cg-19 (kubieke uitzetting)",
  "governance.verificar.6.item":
    "Kubieke uitzettingscoëfficiënt = 3 × lineaire (cg-19, opmerking).",
  "governance.verificar.7.ref": "cg-19 (correlaties)",
  "governance.verificar.7.item":
    "Geen correlaties gemodelleerd tussen de ingangsgrootheden (bijv. waterdichtheid/temperatuur behandeld via de ingebouwde ρ_W(t_w)).",
  "governance.omitted.0.appliesWhen":
    "zuigerinstrumenten of relevante variatie in de hantering",
  "governance.omitted.0.ref": "cg-19 (hantering)",
  "governance.omitted.0.component":
    "hantering van het instrument (zuigerpipetten)",
  "governance.omitted.1.appliesWhen":
    "langdurige blootstelling of balans zonder afscherming",
  "governance.omitted.1.ref": "cg-19 (verdamping)",
  "governance.omitted.1.component": "verdamping",
  "governance.workedExample.source":
    "Onafhankelijk herberekend: packages/method-templates/reference/independent-reference.py (exacte breuken en mpmath, zonder code van het product) uit de formules en de invoer van het voorbeeld; de test toetst elk opgegeven getal eraan; k uit de Student-t-verdeling bij 95 % met de werkelijke ν_eff volgens Welch–Satterthwaite",
};
