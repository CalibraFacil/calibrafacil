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
  "certificate.section.2.title": "MEETONZEKERHEID",
  "certificate.section.3.item.0":
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde instrument, op het moment van de kalibratie.",
  "certificate.section.3.item.1":
    "Dit certificaat is niet geldig voor doeleinden van de wettelijke metrologie.",
  "scenario.envelope_agua_fria_5C.label":
    "Grensgeval: water van 5 °C (bevestigt dat er geen DOMAIN/EXPONENT error optreedt)",
  "governance.summary":
    "Gravimetrische kalibratie van volumetrisch glaswerk (maatkolf / pipet) bij de referentietemperatuur t0 = 20 °C. De meetvergelijking is uit de geciteerde richtlijn overgenomen en klopt; de onzekerheid wordt door de GUM-rekenmotor voortgeplant (zonder met de hand afgeleide gevoeligheidscoëfficiënten). CONCEPT in afwachting van metrologische beoordeling.",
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
  "governance.conformance.5.ref":
    "EA-4/02 en NIT-DICLA-021 (vrijheidsgraden van k)",
  "governance.conformance.5.note":
    "Verklaarde regel voor de vrijheidsgraden van de dekkingsfactor: afgekapt. De factor k van de t-verdeling wordt genomen bij de effectieve vrijheidsgraden, afgekapt tot het naastlagere gehele getal, zoals EA-4/02 en NIT-DICLA-021 voorschrijven voor het aflezen van hun tabel van dekkingsfactoren en zoals de GUM toestaat; het certificaat drukt dat gehele getal af. Deze methode is geschreven voor laboratoria die volgens de regels van EA of Cgcre geaccrediteerd zijn; daarbuiten staat de GUM ook de fractionele regel toe, die het laboratorium in de methode kan verklaren.",
  "governance.conformance.6.ref":
    "EA-4/02 en EURAMET cg-18 (dominante bijdrage)",
  "governance.conformance.6.note":
    "Verklaarde keuze wanneer één rechthoekige, driehoekige of U-vormige bijdrage domineert (de overige samen ten hoogste 0,3 maal die bijdrage): de factor van die verdeling. De uitkomst is dan in wezen verdeeld zoals die bijdrage en de methode van de effectieve vrijheidsgraden is niet van toepassing; k is de factor van de verdeling voor de verklaarde waarschijnlijkheid (1,65 voor de rechthoekige bij 95 %), en het certificaat vermeldt uit welke verdeling hij komt. De motor herkent de dominante bijdrage; het beoordelingsscherm toont haar. De methode neemt de factor van de verdeling alleen wanneer het interval dat hij geeft de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt (voor een rechthoekige bijdrage bij 95,45 %, wanneer de overige samen hoogstens 0,114 ervan bedragen); anders houdt ze de factor van Student, en het certificaat zegt dat het interval meer dan de opgegeven waarschijnlijkheid dekt.",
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
  "field.determinacoes.column.t_a.label": "Luchttemperatuur (t_A0)",
  "field.determinacoes.column.amplitude_t_w.label":
    "Grootste temperatuurverschil in het water (t_max − t_min)",
  "field.determinacoes.column.pureza_agua.label":
    "Grens van het dichtheidsverschil door de zuiverheid van het water (ppm)",
  "field.determinacoes.column.u_evaporacao.label":
    "Standaardonzekerheid van de verdamping (u(δV_evap))",
  "model.volume_v0.quantity.dt_w.label":
    "Inhomogeniteit van de watertemperatuur",
  "model.volume_v0.quantity.dt_s.label":
    "Temperatuurverschil tussen het water en het instrument",
  "model.volume_v0.quantity.drho_w_form.label":
    "Formule van de waterdichtheid (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Zuiverheid van het water",
  "model.volume_v0.quantity.dv_evap.label": "Verdamping",
  "scenario.balao_1000mL_cg19.label":
    "Maatkolf van 1000 mL (EURAMET cg-19 v4.1, voorbeeld 1)",
  "certificate.section.2.paragraph.0":
    "De gecombineerde standaardonzekerheid wordt volgens EA-4/02 voortgeplant uit de onzekerheden van de ingangsgrootheden van vergelijking (5) van EURAMET cg-19: de wegingen, de watertemperatuur, de inhomogeniteit daarvan en het verschil met de temperatuur van het instrument (cg-19 §6.3.2), de waterdichtheid met de onzekerheid van de formule van Tanaka en die van de zuiverheid van het water (§6.3.3), de luchtdichtheid met die van de CIPM-formule (§6.3.4), de dichtheid van de referentiegewichten, de uitzettingscoëfficiënt, en de termen voor de meniscusaflezing (§6.3.7.1), de verdamping (§6.3.8) en de herhaalbaarheid (§6.3.9).",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W(t_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep (ISO 4787 / cg-19 Eq. 5 en Eq. 16)",
  "governance.conformance.7.ref": "cg-19 (termen van vergelijking 5)",
  "governance.conformance.7.note":
    "Vergelijking 5 van cg-19 bevat termen die het model opneemt: δt_W, de inhomogeniteit van de watertemperatuur, rechthoekig met halve breedte (t_max − t_min)/2; δt_s, het verschil tussen de temperatuur van het water en die van het instrument, rechthoekig met halve breedte |t_A0 − t_W|/8 (de behoedzame aanpak van de gids); δρ_W,form, de onzekerheid van de formule van Tanaka, 4,5 × 10⁻⁷ g/mL, die volgens de gids moet worden opgeteld; δρ_W, de zuiverheid van het water, rechthoekig met de grens in ppm die het laboratorium opgeeft (van enkele ppm voor zuiver water met beheerste samenstelling tot 20 ppm); ΔV_evap, de verdamping. De onzekerheid van de CIPM-formule van de luchtdichtheid (2,4 × 10⁻⁴ relatief) zit al in u(ρ_A), zoals in vergelijking 12 van de gids.",
  "governance.conformance.8.ref": "cg-19 (voorbeeld 1)",
  "governance.conformance.8.note":
    "Het voorbeeld van de maatkolf van 1000 mL wordt gereproduceerd in de gedrukte cijfers van u (0,017 mL), ν_eff (19) en U (0,036 mL). Twee verschillen hebben hun oorzaak in de gids zelf: het volume komt uit op 999,622 mL en niet op 999,628 mL, omdat de waterdichtheid volgens Tanaka bij 19,11 °C 0,998386 g/mL is en het gedrukte volume zonder uitleg 0,998381 g/mL veronderstelt; en k komt uit op 2,14 en niet op 2,15, omdat de rekenkern k neemt bij ν = 19, het gehele getal direct onder ν_eff, terwijl de gids de rij ν = 18 van de tabel leest. De temperatuuronzekerheid telt één keer mee, via de formule van Tanaka en de uitzettingsterm; de gids telt u(ρ_W,t) = 1,24 × 10⁻⁶ g/mL op waar zijn vergelijking 10 met zijn eigen u(t_W) = 0,0045 °C 8,86 × 10⁻⁷ g/mL geeft.",
  "governance.verificar.8.ref": "cg-19 (temperatuur, zuiverheid en verdamping)",
  "governance.verificar.8.item":
    "Geef per bepaling de luchttemperatuur (voor het verschil tussen het water en het instrument), het grootste in het water gemeten temperatuurverschil, de zuiverheidsgrens van het water in ppm en de standaardonzekerheid van de verdamping op (nul wanneer de weging direct volgt op het instellen van de meniscus of het instrument is afgesloten).",
  "governance.omitted.1.ref": "cg-19 (correlatie tussen de wegingen)",
  "governance.omitted.1.component":
    "de correlatie r(I_L, I_E) tussen de wegingen van het volle en het lege vat, die de gids zwak en mogelijk verwaarloosbaar noemt zonder er een waarde voor te geven",
  "governance.omitted.1.appliesWhen":
    "wanneer het laboratorium haar heeft geschat: leg haar vast als correlatie tussen I_L en I_E in het model",
  "governance.omitted.2.ref": "cg-19 (massa)",
  "governance.omitted.2.component":
    "δm, invloeden op de massa die u(I_L) en u(I_E) niet dekken en waarvoor de gids geen waarde geeft",
  "governance.omitted.2.appliesWhen": "wanneer het laboratorium ze vaststelt",
  "certificate.section.1.item.3.definition":
    "Uitgebreide meetonzekerheid U = k·u_c, met k afgeleid uit het effectieve aantal vrijheidsgraden volgens Welch–Satterthwaite (Student-t, 95,45 %).",
  "certificate.section.2.paragraph.1":
    "De dekkingsfactor k is niet op 2 vastgezet: het effectieve aantal vrijheidsgraden wordt geschat met de formule van Welch–Satterthwaite (cg-19 §6.7 Vgl. 28 / EA-4/02 Bijlage E) en daaruit wordt de k van Student-t voor 95,45 % afgeleid; de herhaalbaarheidscomponent, met een eindig aantal vrijheidsgraden (ν = n − 1), maakt ν_eff eindig (vgl. cg-19 §7.1.5).",
  "governance.conformance.4.note":
    "Dekkingsfactor k NIET op 2 vastgezet: ν_eff geschat via Welch–Satterthwaite en de k van Student-t voor 95,45 % afgeleid door de rekenmotor, zoals in de tabel met dekkingsfactoren van EA-4/02 en in het voorbeeld van cg-19. De component ΔV_rep, met eindige ν, maakt ν_eff eindig → k > 2 (vgl. het voorbeeld uit de cg-19: ν_eff = 19 → k = 2,14).",
  "governance.workedExample.source":
    "Onafhankelijk herberekend: packages/method-templates/reference/independent-reference.py (exacte breuken en mpmath, zonder code van het product) uit de formules en de invoer van het voorbeeld; de test toetst elk opgegeven getal eraan; k uit de Student-t-verdeling bij 95,45 % met de ν_eff volgens Welch–Satterthwaite, afgekapt tot het naastlagere gehele getal",
};
