import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Gravimetrische Volumenkalibrierung (Volumenmessgeräte aus Glas)",
  description:
    "Gravimetrische Kalibrierung von Volumenmessgeräten aus Glas (Messkolben, Pipetten, Büretten) bei 20 °C: Das Gefäß wird leer und mit Wasser gefüllt gewogen; die Wassermasse wird mit der Gleichung nach ISO 4787 / EURAMET cg-19 Gl. (1) in das Volumen umgerechnet, mit der Dichte des Wassers nach der Tanaka-Formel (Gl. 2). Die Messunsicherheit wird vom GUM-Rechenkern aus den Unsicherheiten der Eingangsgrößen fortgepflanzt (EA-4/02 / cg-19). Entwurf, metrologische Prüfung ausstehend.",
  "field.determinacoes.label": "Gravimetrische Bestimmungen",
  "field.determinacoes.column.volume_nominal.label":
    "Nennvolumen des Volumenmessgeräts",
  "field.determinacoes.column.I_L.label": "Wägung des gefüllten Gefäßes (I_L)",
  "field.determinacoes.column.I_E.label": "Wägung des leeren Gefäßes (I_E)",
  "field.determinacoes.column.t_w.label": "Wassertemperatur (t_w)",
  "field.determinacoes.column.rho_a.label": "Luftdichte (ρ_A)",
  "field.determinacoes.column.rho_b.label": "Dichte der Referenzgewichte (ρ_B)",
  "field.determinacoes.column.gamma.label":
    "Kubischer Ausdehnungskoeffizient des Werkstoffs (γ)",
  "model.volume_v0.label": "Volumen bei 20 °C (V₀)",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Gravimetrisches Verfahren (EURAMET cg-19 §6.1 Gl. 5 / §6.4 Gl. 16 / ISO 4787): Die enthaltene bzw. abgegebene Wassermasse wird in das Volumen bei 20 °C umgerechnet, mit der Dichte des Wassers nach der Tanaka-Formel (Gl. 2) und der Dichte der Referenzgewichte (ρ_B) als Eingangsgröße. Das Modell addiert Hilfsterme mit dem Erwartungswert null für die Meniskusablesung (ΔV_men) und für die Wiederholpräzision (ΔV_rep).",
  "certificate.section.1.title": "BEZEICHNUNGEN",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volumen bei der Bezugstemperatur von 20 °C.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Dichte des Wassers (Tanaka, cg-19 Gl. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Dichte der Referenzgewichte (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.2.title": "MESSUNSICHERHEIT",
  "certificate.section.3.item.0":
    "Die Ergebnisse beziehen sich ausschließlich auf das kalibrierte Messgerät zum Zeitpunkt der Kalibrierung.",
  "certificate.section.3.item.1":
    "Dieser Kalibrierschein gilt nicht für Zwecke des gesetzlichen Messwesens.",
  "scenario.envelope_agua_fria_5C.label":
    "Grenzfall: Wasser bei 5 °C (bestätigt, dass kein DOMAIN/EXPONENT error auftritt)",
  "governance.summary":
    "Gravimetrische Kalibrierung von Volumenmessgeräten aus Glas (Messkolben / Pipette) bei der Bezugstemperatur t0 = 20 °C. Die Modellgleichung wurde aus dem zitierten Leitfaden übernommen und stimmt überein; die Messunsicherheit wird vom GUM-Rechenkern fortgepflanzt (ohne von Hand abgeleitete Sensitivitätskoeffizienten). ENTWURF, metrologische Prüfung ausstehend.",
  "governance.source.0.title": "EURAMET cg-19",
  "governance.source.0.edition": "v4.1 (12/2025)",
  "governance.source.1.section":
    "Quelle der Volumengleichung, auf die die cg-19 verweist",
  "governance.source.1.title": "ISO 4787",
  "governance.source.1.edition": "2010",
  "governance.source.2.section":
    "Anhang E (E.1 Welch–Satterthwaite + Tabelle E.1)",
  "governance.source.2.title": "EA-4/02",
  "governance.source.2.edition": "M:2022",
  "governance.conformance.0.ref": "cg-19 Gl. (5) und Gl. (16)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_rep, mit Δm = I_L − I_E, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). Die Terme ΔV haben den Erwartungswert null: Sie tragen nur eine Standardunsicherheit und eigene Freiheitsgrade.",
  "governance.conformance.1.ref": "cg-19 Gl. (2)",
  "governance.conformance.1.note":
    "Dichte des Wassers ρ_W nach der Tanaka-Formel mit den Koeffizienten a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL (wörtliche Übernahme von S. 6). In den Ausdruck für V0 eingebettet, damit sich die Unsicherheit der Temperatur über ρ_W und über den Term γ fortpflanzt (korrekt korreliert).",
  "governance.conformance.2.ref": "cg-19 (Dichte der Gewichte)",
  "governance.conformance.2.note":
    "ρ_B (Dichte der Referenzgewichte) als Eingangsgröße geführt, aus dem Kalibrierschein des Gewichtssatzes oder aus der Klasse nach OIML R 111-1 (Standardwert der cg-19 = 8,0 g/mL); t0 = 20 °C.",
  "governance.conformance.3.ref": "cg-19 (Wiederholpräzision und Meniskus)",
  "governance.conformance.3.note":
    "ΔV_rep (Wiederholpräzision, Typ A, u = s(V0)/√n, ν = n − 1) und ΔV_men (Meniskusablesung, Typ B, ν = ∞). Das Beispiel der cg-19 und die ISO 4787 verwenden n = 10 Befüllungen → ν = 9.",
  "governance.conformance.4.ref": "cg-19 Gl. (28) / EA-4/02 Anhang E",
  "governance.conformance.5.ref":
    "EA-4/02 und NIT-DICLA-021 (Freiheitsgrade von k)",
  "governance.conformance.5.note":
    "Erklärte Regel für die Freiheitsgrade des Erweiterungsfaktors: abgeschnitten. Der Faktor k der t-Verteilung wird bei den effektiven Freiheitsgraden genommen, abgeschnitten auf die nächstkleinere ganze Zahl, wie EA-4/02 und NIT-DICLA-021 es für das Ablesen ihrer Tabelle der Erweiterungsfaktoren vorschreiben und der GUM es zulässt; das Zertifikat druckt diese ganze Zahl. Diese Methode ist für Laboratorien geschrieben, die nach den Regeln der EA oder der Cgcre akkreditiert sind; außerhalb davon lässt der GUM auch die gebrochene Regel zu, die das Laboratorium in der Methode erklären kann.",
  "governance.conformance.6.ref":
    "EA-4/02 und EURAMET cg-18 (dominierender Beitrag)",
  "governance.conformance.6.note":
    "Erklärte Wahl, wenn ein rechteckiger, dreieckiger oder U-förmiger Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon): der Faktor dieser Verteilung. Die Ausgangsgröße ist dann im Wesentlichen wie dieser Beitrag verteilt, und das Verfahren der effektiven Freiheitsgrade ist nicht anwendbar; k ist der Faktor der Verteilung für die erklärte Wahrscheinlichkeit (1,65 für die Rechteckverteilung bei 95 %), und das Zertifikat nennt die Verteilung, aus der er stammt. Der Rechenkern erkennt den dominierenden Beitrag; die Prüfansicht zeigt ihn. Die Methode nimmt den Faktor der Verteilung nur, wenn das Intervall, das er ergibt, die angegebene Wahrscheinlichkeit auf höchstens 0,5 Prozentpunkte genau überdeckt (bei einem rechteckigen Beitrag und 95,45 %, wenn die übrigen zusammen höchstens das 0,114-Fache davon ergeben); sonst behält sie den Student-Faktor, und der Kalibrierschein sagt, dass das Intervall mehr als die angegebene Wahrscheinlichkeit überdeckt.",
  "governance.verificar.0.ref":
    "cg-19 / CIPM (Unsicherheiten der Eingangsgrößen)",
  "governance.verificar.0.item":
    "Die STANDARDUNSICHERHEITEN der Eingangsgrößen sind REPRÄSENTATIVE Werte aus dem ausgearbeiteten Beispiel der cg-19 v4.1 (Tabelle 2). Der Metrologe muss sie durch die Werte aus den eigenen Kalibrierscheinen (Waage, Thermometer, Gewichtssatz, Luftdichte) und durch die Messreihe zur Wiederholpräzision des Labors ersetzen.",
  "governance.verificar.1.ref": "cg-19 (Luftdichte)",
  "governance.verificar.1.item":
    "ρ_A wird als Eingangsgröße übernommen; die cg-19 leitet sie aus Temperatur/Druck/relativer Feuchte der Umgebung ab (CIPM). In dieser Version direkt eingegeben.",
  "governance.verificar.2.ref": "cg-19 (Dichte der Gewichte)",
  "governance.verificar.2.item":
    "ρ_B (Dichte der Referenzgewichte) stammt aus dem Kalibrierschein des Gewichtssatzes oder aus der Klasse nach OIML R 111-1; der Standardwert 8,0 g/mL ist nur repräsentativ.",
  "governance.verificar.3.ref": "cg-19 / ISO 4787 (Wiederholpräzision)",
  "governance.verificar.3.item":
    "ΔV_rep (Wiederholpräzision): vorläufiger Betrag; das Labor legt u = s(V0)/√n aus seiner eigenen Messreihe fest. Die Freiheitsgrade ν = n − 1 (n = 10 Befüllungen → ν = 9) machen ν_eff endlich und lassen den Rechenkern k > 1,96 ableiten.",
  "governance.verificar.4.ref": "cg-19 (Meniskus)",
  "governance.verificar.4.item":
    "ΔV_men (Meniskusablesung): vorläufiger Betrag, Rechteckverteilung (Divisor √3) oder Dreieckverteilung (Divisor √6) je nach optischer Anordnung; das Labor gibt die bereits reduzierte Standardunsicherheit an.",
  "governance.verificar.5.item":
    "Die Kennung (Slug) des Gerätetyps ist „pipeta“ – sie gilt auch für Messkolben / Bürette.",
  "governance.verificar.6.ref": "cg-19 (kubische Ausdehnung)",
  "governance.verificar.6.item":
    "Kubischer Ausdehnungskoeffizient = 3 × linearer Ausdehnungskoeffizient (cg-19, Anmerkung).",
  "governance.verificar.7.ref": "cg-19 (Korrelationen)",
  "governance.verificar.7.item":
    "Keine Korrelationen zwischen den Eingangsgrößen modelliert (z. B. Wasserdichte/Temperatur über das eingebettete ρ_W(t_w) behandelt).",
  "governance.omitted.0.appliesWhen":
    "Kolbenhubpipetten oder relevante Streuung durch die Handhabung",
  "governance.omitted.0.ref": "cg-19 (Handhabung)",
  "governance.omitted.0.component":
    "Handhabung des Messgeräts (Kolbenhubpipetten)",
  "field.determinacoes.column.t_a.label": "Lufttemperatur (t_A0)",
  "field.determinacoes.column.amplitude_t_w.label":
    "Größte Temperaturdifferenz im Wasser (t_max − t_min)",
  "field.determinacoes.column.pureza_agua.label":
    "Grenze der Dichteabweichung durch die Wasserreinheit (ppm)",
  "field.determinacoes.column.u_evaporacao.label":
    "Standardunsicherheit der Verdunstung (u(δV_evap))",
  "model.volume_v0.quantity.dt_w.label": "Inhomogenität der Wassertemperatur",
  "model.volume_v0.quantity.dt_s.label":
    "Temperaturdifferenz zwischen Wasser und Messgerät",
  "model.volume_v0.quantity.drho_w_form.label":
    "Formel der Wasserdichte (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Reinheit des Wassers",
  "model.volume_v0.quantity.dv_evap.label": "Verdunstung",
  "scenario.balao_1000mL_cg19.label":
    "Messkolben 1000 mL (EURAMET cg-19 v4.1, Beispiel 1)",
  "certificate.section.2.paragraph.0":
    "Die kombinierte Standardunsicherheit wird nach EA-4/02 aus den Unsicherheiten der Eingangsgrößen der Gleichung (5) der EURAMET cg-19 fortgepflanzt: die Wägungen, die Wassertemperatur, deren Inhomogenität und ihre Differenz zur Temperatur des Messgeräts (cg-19 §6.3.2), die Wasserdichte mit der Unsicherheit der Tanaka-Formel und der der Wasserreinheit (§6.3.3), die Luftdichte mit der der CIPM-Formel (§6.3.4), die Dichte der Referenzgewichte, der Ausdehnungskoeffizient sowie die Terme für die Meniskusablesung (§6.3.7.1), die Verdunstung (§6.3.8) und die Wiederholbarkeit (§6.3.9).",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W(t_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep (ISO 4787 / cg-19 Eq. 5 und Eq. 16)",
  "governance.conformance.7.ref": "cg-19 (Terme der Gleichung 5)",
  "governance.conformance.7.note":
    "Gleichung 5 der cg-19 enthält Terme, die das Modell aufnimmt: δt_W, die Inhomogenität der Wassertemperatur, rechteckig mit der Halbbreite (t_max − t_min)/2; δt_s, die Differenz zwischen Wasser- und Gerätetemperatur, rechteckig mit der Halbbreite |t_A0 − t_W|/8 (der konservative Ansatz des Leitfadens); δρ_W,form, die Unsicherheit der Tanaka-Formel, 4,5 × 10⁻⁷ g/mL, die nach dem Leitfaden hinzuzufügen ist; δρ_W, die Reinheit des Wassers, rechteckig mit der vom Labor angegebenen Grenze in ppm (von wenigen ppm bei reinem Wasser kontrollierter Zusammensetzung bis 20 ppm); ΔV_evap, die Verdunstung. Die Unsicherheit der CIPM-Formel der Luftdichte (2,4 × 10⁻⁴ relativ) ist bereits in u(ρ_A) enthalten, wie in Gleichung 12 des Leitfadens.",
  "governance.conformance.8.ref": "cg-19 (Beispiel 1)",
  "governance.conformance.8.note":
    "Das Beispiel des 1000-mL-Kolbens wird in den gedruckten Stellen von u (0,017 mL), ν_eff (19) und U (0,036 mL) reproduziert. Zwei Abweichungen haben ihre Ursache im Leitfaden selbst: Das Volumen ergibt 999,622 mL statt 999,628 mL, weil die Wasserdichte nach Tanaka bei 19,11 °C 0,998386 g/mL beträgt und das gedruckte Volumen ohne Begründung 0,998381 g/mL voraussetzt; und k ergibt 2,14 statt 2,15, weil der Rechenkern k bei ν = 19 nimmt, der nächstkleineren ganzen Zahl unter ν_eff, während der Leitfaden die Zeile ν = 18 der Tabelle liest. Die Temperaturunsicherheit geht einmal ein, über die Tanaka-Formel und den Ausdehnungsterm; der Leitfaden addiert u(ρ_W,t) = 1,24 × 10⁻⁶ g/mL, wo seine Gleichung 10 mit seinem eigenen u(t_W) = 0,0045 °C 8,86 × 10⁻⁷ g/mL ergibt.",
  "governance.verificar.8.ref": "cg-19 (Temperatur, Reinheit und Verdunstung)",
  "governance.verificar.8.item":
    "Geben Sie je Bestimmung die Lufttemperatur (für die Differenz zwischen Wasser und Messgerät), die größte im Wasser gemessene Temperaturdifferenz, die Reinheitsgrenze des Wassers in ppm und die Standardunsicherheit der Verdunstung an (null, wenn die Wägung direkt auf das Einstellen des Meniskus folgt oder das Gerät verschlossen ist).",
  "governance.omitted.1.ref": "cg-19 (Korrelation zwischen den Wägungen)",
  "governance.omitted.1.component":
    "die Korrelation r(I_L, I_E) zwischen den Wägungen des gefüllten und des leeren Gefäßes, die der Leitfaden schwach und möglicherweise vernachlässigbar nennt, ohne einen Wert anzugeben",
  "governance.omitted.1.appliesWhen":
    "wenn das Labor sie geschätzt hat: als Korrelation zwischen I_L und I_E im Modell angeben",
  "governance.omitted.2.ref": "cg-19 (Masse)",
  "governance.omitted.2.component":
    "δm, Einflüsse auf die Masse, die u(I_L) und u(I_E) nicht abdecken und für die der Leitfaden keinen Wert angibt",
  "governance.omitted.2.appliesWhen": "wenn das Labor sie feststellt",
  "certificate.section.1.item.3.definition":
    "Erweiterte Messunsicherheit U = k·u_c, mit k aus den effektiven Freiheitsgraden nach Welch–Satterthwaite abgeleitet (Student-t, 95,45 %).",
  "certificate.section.2.paragraph.1":
    "Der Erweiterungsfaktor k ist nicht auf 2 festgelegt: Die effektiven Freiheitsgrade werden mit der Welch–Satterthwaite-Formel geschätzt (cg-19 §6.7 Gl. 28 / EA-4/02 Anhang E), und daraus wird das k der Student-t-Verteilung für 95,45 % abgeleitet; der Term der Wiederholpräzision mit endlichen Freiheitsgraden (ν = n − 1) macht ν_eff endlich (vgl. cg-19 §7.1.5).",
  "governance.conformance.4.note":
    "Erweiterungsfaktor k NICHT auf 2 festgelegt: ν_eff nach Welch–Satterthwaite geschätzt und k der Student-t-Verteilung für 95,45 % vom Rechenkern abgeleitet, wie in der Tabelle der Erweiterungsfaktoren der EA-4/02 und im Beispiel der cg-19. Der Term ΔV_rep mit endlichem ν macht ν_eff endlich → k > 2 (vgl. das Beispiel der cg-19: ν_eff = 19 → k = 2,14).",
  "governance.workedExample.source":
    "Unabhängig nachgerechnet: packages/method-templates/reference/independent-reference.py (exakte Brüche und mpmath, ohne Produktcode) aus den Formeln und Eingaben des Beispiels; der Test prüft jede angegebene Zahl daran; k aus der Student-t-Verteilung für 95,45 % mit dem ν_eff nach Welch–Satterthwaite, abgeschnitten auf die nächstkleinere ganze Zahl",
};
