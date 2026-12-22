import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Gravimetrische kalibratie van volume (glaswerk)",
  description:
    "Gravimetrische kalibratie van volumetrisch glaswerk met één merkstreep (maatkolven, pipetten) bij 20 °C: bij elke vulling wordt het vat leeg en met water gevuld gewogen, en de watermassa wordt omgerekend naar volume met de vergelijking van ISO 4787 / EURAMET cg-19 Vgl. (1), met de dichtheid van water volgens de formule van Tanaka (Vgl. 2). Het resultaat is het gemiddelde van de vullingen, met de herhaalbaarheid s(V₀)/√n van de vullingen zelf; de onzekerheden van de balans, de thermometer, de meniscus, de dichtheden van lucht en gewichten en de uitzettingscoëfficiënt zijn gegevens van de kalibratie. De onzekerheid wordt voortgeplant door de GUM-rekenkern (EA-4/02 / cg-19). Concept in afwachting van metrologische beoordeling.",
  "field.ponto.label": "Gekalibreerd volume",
  "field.ponto.column.volume_nominal.label": "Nominaal volume van het glaswerk",
  "field.determinacoes.label": "Vullingen (minstens twee)",
  "field.determinacoes.column.I_L.label": "Weging van het gevulde vat (I_L)",
  "field.determinacoes.column.I_E.label": "Weging van het lege vat (I_E)",
  "field.determinacoes.column.t_w.label": "Watertemperatuur (t_w)",
  "field.t_a.label": "Luchttemperatuur (t_A0)",
  "field.amplitude_t_w.label":
    "Grootste temperatuurverschil in het water (t_max − t_min)",
  "field.pureza_agua.label":
    "Grens van het dichtheidsverschil door de zuiverheid van het water (ppm)",
  "field.u_evaporacao.label":
    "Standaardonzekerheid van de verdamping (u(δV_evap))",
  "field.rho_a.label": "Luchtdichtheid (ρ_A)",
  "field.rho_b.label": "Dichtheid van de referentiegewichten (ρ_B)",
  "field.gamma.label": "Kubieke uitzettingscoëf. van het materiaal (γ)",
  "field.u_balanca.label":
    "Standaardonzekerheid van één weging (kalibratie en resolutie van de balans)",
  "field.u_termometro.label":
    "Standaardonzekerheid van de watertemperatuur (kalibratie en resolutie van de thermometer)",
  "field.u_rho_a.label": "Standaardonzekerheid van de luchtdichtheid (u(ρ_A))",
  "field.u_rho_b.label":
    "Standaardonzekerheid van de dichtheid van de gewichten (u(ρ_B))",
  "field.gamma_semiamplitude.label":
    "Halve breedte van de uitzettingscoëfficiënt (rechthoekig)",
  "field.menisco_semiamplitude.label":
    "Halve breedte van de meniscusinstelling van dit instrument (rechthoekig)",
  "formula.volume_enchimento.label": "Volume bij 20 °C van elke vulling",
  "formula.media_I_L.label": "Gemiddelde van de wegingen van het gevulde vat",
  "formula.media_I_E.label": "Gemiddelde van de wegingen van het lege vat",
  "formula.media_t_w.label": "Gemiddelde watertemperatuur",
  "formula.desvio_v0.label":
    "Standaardafwijking van de volumes van de vullingen (s(V₀))",
  "formula.n_enchimentos.label": "Aantal vullingen (n)",
  "model.volume_v0.label": "Volume bij 20 °C (V₀), gemiddelde van de vullingen",
  "model.volume_v0.quantity.I_L.label":
    "Gemiddelde van de wegingen van het gevulde vat",
  "model.volume_v0.quantity.I_E.label":
    "Gemiddelde van de wegingen van het lege vat",
  "model.volume_v0.quantity.t_w.label": "Gemiddelde watertemperatuur",
  "model.volume_v0.quantity.dt_w.label":
    "Inhomogeniteit van de watertemperatuur",
  "model.volume_v0.quantity.dt_s.label":
    "Temperatuurverschil tussen het water en het instrument",
  "model.volume_v0.quantity.drho_w_form.label":
    "Formule van de waterdichtheid (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Zuiverheid van het water",
  "model.volume_v0.quantity.rho_a.label": "Luchtdichtheid",
  "model.volume_v0.quantity.rho_b.label":
    "Dichtheid van de referentiegewichten",
  "model.volume_v0.quantity.gamma.label": "Kubieke uitzettingscoëfficiënt",
  "model.volume_v0.quantity.dv_men.label": "Meniscusinstelling",
  "model.volume_v0.quantity.dv_evap.label": "Verdamping",
  "model.volume_v0.quantity.dv_rep.label":
    "Herhaalbaarheid van het gemiddelde van de vullingen",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Gravimetrische methode (EURAMET cg-19 §6.1 Vgl. 5 / §6.4 Vgl. 16 / ISO 4787): bij elke vulling wordt de bevatte of afgegeven watermassa omgerekend naar volume bij 20 °C, met de dichtheid van water volgens de formule van Tanaka (Vgl. 2). Het vermelde volume is het gemiddelde van de n vullingen; de standaardafwijking s(V₀) van de volumes van de vullingen en n worden ermee vermeld (cg-19 §6.3.9, Opmerking 1).",
  "certificate.section.1.title": "SYMBOLEN",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volume bij de referentietemperatuur van 20 °C, gemiddelde van de vullingen.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Waterdichtheid (Tanaka, cg-19 Vgl. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Dichtheid van de referentiegewichten (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Uitgebreide meetonzekerheid U = k·u_c, met k afgeleid uit het effectieve aantal vrijheidsgraden volgens Welch–Satterthwaite (Student-t, 95,45 %).",
  "certificate.section.2.title": "MEETONZEKERHEID",
  "certificate.section.2.paragraph.0":
    "De samengestelde standaardonzekerheid wordt volgens EA-4/02 voortgeplant uit de onzekerheden van de ingangsgrootheden van vergelijking (5) van EURAMET cg-19, elk die van de kalibratie zelf: de wegingen (balans), de watertemperatuur (thermometer), de inhomogeniteit van die temperatuur en het verschil met die van het instrument (cg-19 §6.3.2), de dichtheid van water met de onzekerheid van de formule van Tanaka en die van de zuiverheid van het water (§6.3.3), de luchtdichtheid (§6.3.4), de dichtheid van de referentiegewichten, de uitzettingscoëfficiënt, de meniscusinstelling van dit instrument (§6.3.7.1), de verdamping (§6.3.8) en de herhaalbaarheid van het gemiddelde van de vullingen, u(δV_rep) = s(V₀)/√n (§6.3.9, Vgl. 15).",
  "certificate.section.2.paragraph.1":
    "De dekkingsfactor k is niet vastgezet op 2: de effectieve vrijheidsgraden worden geschat met de formule van Welch–Satterthwaite (cg-19 §6.7 Vgl. 28 / EA-4/02 Bijlage E), met ν = n − 1 voor de herhaalbaarheid, en de Student-t-factor k voor 95,45 % wordt daaruit afgeleid; bij weinig vullingen ligt k ruim boven 2.",
  "certificate.section.3.item.0":
    "De resultaten hebben uitsluitend betrekking op het gekalibreerde instrument, op het moment van de kalibratie.",
  "certificate.section.3.item.1":
    "Dit certificaat is niet geldig voor doeleinden van de wettelijke metrologie.",
  "scenario.pipeta_10mL_tres_enchimentos.label":
    "Volpipet van 10 mL, klasse A, drie vullingen, balans van 0,1 mg",
  "scenario.envelope_agua_fria_5C.label":
    "Grensgeval: water van 5 °C (bevestigt dat er geen DOMAIN/EXPONENT error optreedt)",
  "governance.summary":
    "Gravimetrische kalibratie van volumetrisch glaswerk met één merkstreep (maatkolf / pipet) bij de referentietemperatuur t0 = 20 °C. Het resultaat is het gemiddelde van de vullingen, zoals in de cg-19, met de herhaalbaarheid van de vullingen zelf; de onzekerheid wordt voortgeplant door de GUM-rekenkern (zonder met de hand afgeleide gevoeligheidscoëfficiënten). CONCEPT in afwachting van metrologische beoordeling.",
  "governance.measurand":
    "V0 = (Ī_L − Ī_E)·[1/(ρ_W(t̄_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t̄_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep, met de gemiddelden van de n vullingen (ISO 4787 / cg-19 Vgl. 5 en Vgl. 16)",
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
  "governance.conformance.0.ref": "cg-19 (volumevergelijking)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_evap + ΔV_rep, waarbij Δm het gemiddelde is van I_L − I_E over de vullingen, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). De termen ΔV hebben verwachtingswaarde nul: ze dragen alleen een standaardonzekerheid en eigen vrijheidsgraden.",
  "governance.conformance.1.ref": "cg-19 (dichtheid van water)",
  "governance.conformance.1.note":
    "Dichtheid van water ρ_W volgens de formule van Tanaka met de coëfficiënten a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL. Opgenomen in de uitdrukking voor V0 zodat de onzekerheid van de temperatuur zich via ρ_W en de term γ voortplant; de onzekerheid van de formule zelf, 4,5 × 10⁻⁷ g/mL, is die van de gids en hangt niet af van het laboratorium.",
  "governance.conformance.2.ref": "cg-19 (herhaalbaarheid)",
  "governance.conformance.2.note":
    "Het vermelde volume is het gemiddelde van de n vullingen van de tabel, en u(δV_rep) = s(V₀)/√n komt uit de volumes van de vullingen zelf, met ν = n − 1; de tabel vraagt er minstens twee. Het certificaat vermeldt s(V₀) en n, zodat wie één meting doet s(V₀) neemt en niet s(V₀)/√n. Een laboratorium met een gepoolde herhaalbaarheid uit zijn historie kan die in de methode opgeven en in plaats van s(V₀) gebruiken.",
  "governance.conformance.3.ref": "cg-19 (meniscus)",
  "governance.conformance.3.note":
    "De meniscusinstelling hangt af van het instrument: met een schaal is de halve breedte de helft van de resolutie van de schaal; met één merkstreep is u = u_p·E, de onzekerheid van de positie van het laagste punt van de meniscus maal de oppervlakte van de doorsnede waarin die ligt, in te voeren als rechthoekige halve breedte √3·u. Het voorbeeld van de gids (maatkolf van 1000 mL) gebruikt 0,015 mL; een pipet van 10 mL met een steel van 3,5 mm en u_p = 0,05 mm geeft ongeveer 0,0008 mL.",
  "governance.conformance.4.ref":
    "EA-4/02 en NIT-DICLA-021 (vrijheidsgraden van k)",
  "governance.conformance.4.note":
    "Vastgelegde regel voor de vrijheidsgraden van de dekkingsfactor: afgekapt. De k van de t-verdeling wordt genomen bij de effectieve vrijheidsgraden afgekapt tot het eerstvolgende lagere gehele getal, zoals EA-4/02 en NIT-DICLA-021 voorschrijven voor het aflezen van hun tabel van dekkingsfactoren en zoals de GUM toelaat; het certificaat drukt dat gehele getal af. Met drie vullingen ligt ν_eff dicht bij 2 en k dicht bij 4,5.",
  "governance.conformance.5.ref":
    "EA-4/02 en EURAMET cg-18 (dominante bijdrage)",
  "governance.conformance.5.note":
    "Verklaarde keuze wanneer één rechthoekige, driehoekige of U-vormige bijdrage domineert (de overige samen ten hoogste 0,3 maal die bijdrage): de factor van die verdeling. De uitkomst is dan in wezen verdeeld zoals die bijdrage en de methode van de effectieve vrijheidsgraden is niet van toepassing; k is de factor van de verdeling voor de verklaarde waarschijnlijkheid (1,65 voor de rechthoekige bij 95 %), en het certificaat vermeldt uit welke verdeling hij komt. De motor herkent de dominante bijdrage; het beoordelingsscherm toont haar. De methode neemt de factor van de verdeling alleen wanneer het interval dat hij geeft de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt (voor een rechthoekige bijdrage bij 95,45 %, wanneer de overige samen hoogstens 0,114 ervan bedragen); anders houdt ze de factor van Student, en het certificaat zegt dat het interval meer dan de opgegeven waarschijnlijkheid dekt.",
  "governance.conformance.6.ref": "cg-19 (termen van vergelijking 5)",
  "governance.conformance.6.note":
    "Vergelijking 5 van de cg-19 bevat termen die het model opneemt: δt_W, de inhomogeniteit van de watertemperatuur, rechthoekig met halve breedte (t_max − t_min)/2; δt_s, het verschil tussen de temperatuur van het water en die van het instrument, rechthoekig met halve breedte |t_A0 − t_W|/8 (de behoudende aanpak van de gids); δρ_W,form, de onzekerheid van de formule van Tanaka; δρ_W, de zuiverheid van het water, rechthoekig met de ppm-grens die het laboratorium opgeeft; ΔV_evap, de verdamping. De onzekerheid van de CIPM-formule voor de luchtdichtheid zit al in u(ρ_A), zoals in vergelijking 12 van de gids.",
  "governance.conformance.7.ref": "cg-19 (voorbeeld 1)",
  "governance.conformance.7.note":
    "Het voorbeeld van de maatkolf van 1000 mL wordt in een test gecontroleerd met de gegevens van de gids, de gemiddelden van tabel 1 en de s(V₀) = 0,044 mL van n = 10 vullingen, opgegeven als gepoolde herhaalbaarheid (de gids drukt de vullingen niet af): u, ν_eff en U op de afgedrukte cijfers. Twee verschillen hebben hun oorzaak in de gids zelf: het volume komt uit op 999,622 mL en niet op 999,628 mL, omdat de dichtheid van water volgens de formule van Tanaka bij 19,11 °C 0,998386 g/mL is en het afgedrukte volume 0,998381 g/mL veronderstelt; en k komt uit op 2,14, niet 2,15, omdat de rekenkern k neemt bij ν = 19, het eerstvolgende lagere gehele getal van ν_eff, terwijl de gids de rij ν = 18 van de tabel leest.",
  "governance.verificar.0.ref": "cg-19 (luchtdichtheid)",
  "governance.verificar.0.item":
    "ρ_A en zijn onzekerheid komen uit de meting van temperatuur, druk en vochtigheid van de lucht tijdens de kalibratie (CIPM-formule, cg-19); voer de waarden van uw eigen meting in.",
  "governance.verificar.1.ref": "cg-19 (dichtheid van de gewichten)",
  "governance.verificar.1.item":
    "ρ_B en zijn onzekerheid komen uit het certificaat van de gewichtenset of uit de klasse volgens OIML R 111-1.",
  "governance.verificar.2.ref": "cg-19 (balans en thermometer)",
  "governance.verificar.2.item":
    "u_balanca combineert de kalibratie en de resolutie van de balans voor één weging; u_termometro de kalibratie en de resolutie van de thermometer: ze komen uit de certificaten van uw apparatuur.",
  "governance.verificar.3.item":
    "De aanduiding van het apparatuurtype is 'pipeta' — die geldt ook voor maatkolven.",
  "governance.verificar.4.ref": "cg-19 (kubieke uitzetting)",
  "governance.verificar.4.item":
    "Kubieke uitzettingscoëfficiënt = 3 × lineaire (cg-19, opmerking); de halve breedte is die van de fabrikant of, zonder informatie, ±5 % ervan.",
  "governance.verificar.5.ref": "cg-19 (correlaties)",
  "governance.verificar.5.item":
    "Geen correlaties gemodelleerd tussen de ingangsgrootheden (bijv. waterdichtheid/temperatuur behandeld via de ingebouwde ρ_W(t_w)).",
  "governance.verificar.6.ref": "cg-19 (temperatuur, zuiverheid en verdamping)",
  "governance.verificar.6.item":
    "Voer de luchttemperatuur in (voor het verschil tussen het water en het instrument), het grootste temperatuurverschil gemeten in het water, de zuiverheidsgrens van het water in ppm en de standaardonzekerheid van de verdamping (nul wanneer de weging direct op de meniscusinstelling volgt of het instrument is afgesloten).",
  "governance.omitted.0.appliesWhen":
    "zuigerinstrumenten of relevante variatie in de hantering",
  "governance.omitted.0.ref": "cg-19 (hantering)",
  "governance.omitted.0.component":
    "hantering van het instrument (zuigerpipetten)",
  "governance.omitted.1.appliesWhen":
    "wanneer het laboratorium haar heeft geschat: leg haar vast als correlatie tussen I_L en I_E in het model",
  "governance.omitted.1.ref": "cg-19 (correlatie tussen de wegingen)",
  "governance.omitted.1.component":
    "de correlatie r(I_L, I_E) tussen de wegingen van het volle en het lege vat, die de gids zwak en mogelijk verwaarloosbaar noemt zonder er een waarde voor te geven",
  "governance.omitted.2.appliesWhen": "wanneer het laboratorium ze vaststelt",
  "governance.omitted.2.ref": "cg-19 (massa)",
  "governance.omitted.2.component":
    "δm, invloeden op de massa die u(I_L) en u(I_E) niet dekken en waarvoor de gids geen waarde geeft",
  "governance.omitted.3.appliesWhen":
    "gegradueerde instrumenten: een methode met een tabel van vullingen per punt",
  "governance.omitted.3.ref": "cg-19 (gegradueerd glaswerk)",
  "governance.omitted.3.component":
    "meerdere punten van een gegradueerde buret of maatcilinder, elk met eigen vullingen",
  "governance.workedExample.source":
    "Onafhankelijk herberekend: packages/method-templates/reference/independent-reference.py (exacte breuken en mpmath, zonder code van het product) uit de formules en de invoer van het voorbeeld; de test toetst elk opgegeven getal eraan; k uit de Student-t-verdeling bij 95,45 % met de ν_eff volgens Welch–Satterthwaite, afgekapt tot het naastlagere gehele getal",
};
