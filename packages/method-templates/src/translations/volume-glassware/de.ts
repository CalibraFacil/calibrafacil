import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Gravimetrische Volumenkalibrierung (Volumenmessgeräte aus Glas)",
  description:
    "Gravimetrische Kalibrierung von Volumenmessgeräten aus Glas mit einer Marke (Messkolben, Pipetten) bei 20 °C: Bei jeder Füllung wird das Gefäß leer und mit Wasser gefüllt gewogen; die Wassermasse wird mit der Gleichung nach ISO 4787 / EURAMET cg-19 Gl. (1) in das Volumen umgerechnet, mit der Dichte des Wassers nach der Tanaka-Formel (Gl. 2). Das Ergebnis ist der Mittelwert der Füllungen, mit der Wiederholpräzision s(V₀)/√n der Füllungen selbst; die Unsicherheiten der Waage, des Thermometers, des Meniskus, der Dichten von Luft und Gewichten und des Ausdehnungskoeffizienten sind Daten der Kalibrierung. Die Messunsicherheit wird vom GUM-Rechenkern fortgepflanzt (EA-4/02 / cg-19). Entwurf, metrologische Prüfung ausstehend.",
  "field.ponto.label": "Kalibriertes Volumen",
  "field.ponto.column.volume_nominal.label":
    "Nennvolumen des Volumenmessgeräts",
  "field.determinacoes.label": "Füllungen (mindestens zwei)",
  "field.determinacoes.column.I_L.label": "Wägung des gefüllten Gefäßes (I_L)",
  "field.determinacoes.column.I_E.label": "Wägung des leeren Gefäßes (I_E)",
  "field.determinacoes.column.t_w.label": "Wassertemperatur (t_w)",
  "field.t_a.label": "Lufttemperatur (t_A0)",
  "field.amplitude_t_w.label":
    "Größte Temperaturdifferenz im Wasser (t_max − t_min)",
  "field.pureza_agua.label":
    "Grenze der Dichteabweichung durch die Wasserreinheit (ppm)",
  "field.u_evaporacao.label":
    "Standardunsicherheit der Verdunstung (u(δV_evap))",
  "field.rho_a.label": "Luftdichte (ρ_A)",
  "field.rho_b.label": "Dichte der Referenzgewichte (ρ_B)",
  "field.gamma.label": "Kubischer Ausdehnungskoeffizient des Werkstoffs (γ)",
  "field.u_balanca.label":
    "Standardunsicherheit einer Wägung (Kalibrierung und Auflösung der Waage)",
  "field.u_termometro.label":
    "Standardunsicherheit der Wassertemperatur (Kalibrierung und Auflösung des Thermometers)",
  "field.u_rho_a.label": "Standardunsicherheit der Luftdichte (u(ρ_A))",
  "field.u_rho_b.label":
    "Standardunsicherheit der Dichte der Gewichte (u(ρ_B))",
  "field.gamma_semiamplitude.label":
    "Halbbreite des Ausdehnungskoeffizienten (rechteckverteilt)",
  "field.menisco_semiamplitude.label":
    "Halbbreite der Meniskuseinstellung dieses Geräts (rechteckverteilt)",
  "formula.volume_enchimento.label": "Volumen bei 20 °C jeder Füllung",
  "formula.media_I_L.label": "Mittelwert der Wägungen des gefüllten Gefäßes",
  "formula.media_I_E.label": "Mittelwert der Wägungen des leeren Gefäßes",
  "formula.media_t_w.label": "Mittelwert der Wassertemperatur",
  "formula.desvio_v0.label":
    "Standardabweichung der Volumina der Füllungen (s(V₀))",
  "formula.n_enchimentos.label": "Anzahl der Füllungen (n)",
  "model.volume_v0.label": "Volumen bei 20 °C (V₀), Mittelwert der Füllungen",
  "model.volume_v0.quantity.I_L.label":
    "Mittelwert der Wägungen des gefüllten Gefäßes",
  "model.volume_v0.quantity.I_E.label":
    "Mittelwert der Wägungen des leeren Gefäßes",
  "model.volume_v0.quantity.t_w.label": "Mittelwert der Wassertemperatur",
  "model.volume_v0.quantity.dt_w.label": "Inhomogenität der Wassertemperatur",
  "model.volume_v0.quantity.dt_s.label":
    "Temperaturdifferenz zwischen Wasser und Messgerät",
  "model.volume_v0.quantity.drho_w_form.label":
    "Formel der Wasserdichte (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Reinheit des Wassers",
  "model.volume_v0.quantity.rho_a.label": "Luftdichte",
  "model.volume_v0.quantity.rho_b.label": "Dichte der Referenzgewichte",
  "model.volume_v0.quantity.gamma.label": "Kubischer Ausdehnungskoeffizient",
  "model.volume_v0.quantity.dv_men.label": "Meniskuseinstellung",
  "model.volume_v0.quantity.dv_evap.label": "Verdunstung",
  "model.volume_v0.quantity.dv_rep.label":
    "Wiederholpräzision des Mittelwerts der Füllungen",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Gravimetrisches Verfahren (EURAMET cg-19 §6.1 Gl. 5 / §6.4 Gl. 16 / ISO 4787): Bei jeder Füllung wird die enthaltene oder abgegebene Wassermasse in das Volumen bei 20 °C umgerechnet, mit der Dichte des Wassers nach der Tanaka-Formel (Gl. 2). Das angegebene Volumen ist der Mittelwert der n Füllungen; die Standardabweichung s(V₀) der Volumina der Füllungen und n werden mit ihm angegeben (cg-19 §6.3.9, Anmerkung 1).",
  "certificate.section.1.title": "BEZEICHNUNGEN",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volumen bei der Bezugstemperatur von 20 °C, Mittelwert der Füllungen.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Dichte des Wassers (Tanaka, cg-19 Gl. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Dichte der Referenzgewichte (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Erweiterte Messunsicherheit U = k·u_c, mit k aus den effektiven Freiheitsgraden nach Welch–Satterthwaite abgeleitet (Student-t, 95,45 %).",
  "certificate.section.2.title": "MESSUNSICHERHEIT",
  "certificate.section.2.paragraph.0":
    "Die kombinierte Standardunsicherheit wird nach EA-4/02 aus den Unsicherheiten der Eingangsgrößen der Gleichung (5) der EURAMET cg-19 fortgepflanzt, jede die der Kalibrierung selbst: die Wägungen (Waage), die Wassertemperatur (Thermometer), die Inhomogenität dieser Temperatur und ihr Unterschied zu der des Geräts (cg-19 §6.3.2), die Dichte des Wassers mit der Unsicherheit der Tanaka-Formel und der Reinheit des Wassers (§6.3.3), die Luftdichte (§6.3.4), die Dichte der Referenzgewichte, der Ausdehnungskoeffizient, die Meniskuseinstellung dieses Geräts (§6.3.7.1), die Verdunstung (§6.3.8) und die Wiederholpräzision des Mittelwerts der Füllungen, u(δV_rep) = s(V₀)/√n (§6.3.9, Gl. 15).",
  "certificate.section.2.paragraph.1":
    "Der Erweiterungsfaktor k ist nicht auf 2 festgelegt: Die effektiven Freiheitsgrade werden mit der Welch-Satterthwaite-Formel geschätzt (cg-19 §6.7 Gl. 28 / EA-4/02 Anhang E), mit ν = n − 1 für die Wiederholpräzision, und der Student-t-Faktor k für 95,45 % wird daraus abgeleitet; bei wenigen Füllungen liegt k deutlich über 2.",
  "certificate.section.3.item.0":
    "Die Ergebnisse beziehen sich ausschließlich auf das kalibrierte Messgerät zum Zeitpunkt der Kalibrierung.",
  "certificate.section.3.item.1":
    "Dieser Kalibrierschein gilt nicht für Zwecke des gesetzlichen Messwesens.",
  "scenario.pipeta_10mL_tres_enchimentos.label":
    "Vollpipette 10 mL, Klasse A, drei Füllungen, Waage mit 0,1 mg",
  "scenario.envelope_agua_fria_5C.label":
    "Grenzfall: Wasser bei 5 °C (bestätigt, dass kein DOMAIN/EXPONENT error auftritt)",
  "governance.summary":
    "Gravimetrische Kalibrierung von Volumenmessgeräten aus Glas mit einer Marke (Messkolben / Pipette) bei der Bezugstemperatur t0 = 20 °C. Das Ergebnis ist der Mittelwert der Füllungen, wie in der cg-19, mit der Wiederholpräzision der Füllungen selbst; die Unsicherheit wird vom GUM-Rechenkern fortgepflanzt (ohne von Hand abgeleitete Sensitivitätskoeffizienten). ENTWURF, metrologische Prüfung ausstehend.",
  "governance.measurand":
    "V0 = (Ī_L − Ī_E)·[1/(ρ_W(t̄_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t̄_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep, mit den Mittelwerten der n Füllungen (ISO 4787 / cg-19 Gl. 5 und Gl. 16)",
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
  "governance.conformance.0.ref": "cg-19 (Volumengleichung)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_evap + ΔV_rep, wobei Δm der Mittelwert von I_L − I_E über die Füllungen ist, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). Die Terme ΔV haben den Erwartungswert null: Sie tragen nur eine Standardunsicherheit und eigene Freiheitsgrade.",
  "governance.conformance.1.ref": "cg-19 (Dichte des Wassers)",
  "governance.conformance.1.note":
    "Dichte des Wassers ρ_W nach der Tanaka-Formel mit den Koeffizienten a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL. In den Ausdruck für V0 eingebettet, damit sich die Unsicherheit der Temperatur über ρ_W und über den Term γ fortpflanzt; die Unsicherheit der Formel selbst, 4,5 × 10⁻⁷ g/mL, ist die des Leitfadens und hängt nicht vom Labor ab.",
  "governance.conformance.2.ref": "cg-19 (Wiederholpräzision)",
  "governance.conformance.2.note":
    "Das angegebene Volumen ist der Mittelwert der n Füllungen der Tabelle, und u(δV_rep) = s(V₀)/√n kommt aus den Volumina der Füllungen selbst, mit ν = n − 1; die Tabelle verlangt mindestens zwei. Der Kalibrierschein gibt s(V₀) und n an, damit wer nur eine Messung macht s(V₀) und nicht s(V₀)/√n nimmt. Ein Labor mit einer gepoolten Wiederholpräzision aus seiner Historie kann sie in der Methode angeben und statt s(V₀) verwenden.",
  "governance.conformance.3.ref": "cg-19 (Meniskus)",
  "governance.conformance.3.note":
    "Die Meniskuseinstellung hängt vom Gerät ab: mit Skala ist die Halbbreite die Hälfte der Auflösung der Skala; mit einer Marke ist u = u_p·E, die Unsicherheit der Lage des tiefsten Punkts des Meniskus mal die Fläche des Querschnitts, in dem er liegt, einzugeben als rechteckige Halbbreite √3·u. Das Beispiel des Leitfadens (Messkolben 1000 mL) verwendet 0,015 mL; eine 10-mL-Pipette mit 3,5 mm Schaft und u_p = 0,05 mm ergibt etwa 0,0008 mL.",
  "governance.conformance.4.ref":
    "EA-4/02 und NIT-DICLA-021 (Freiheitsgrade von k)",
  "governance.conformance.4.note":
    "Festgelegte Regel für die Freiheitsgrade des Erweiterungsfaktors: abgeschnitten. Der k-Faktor der t-Verteilung wird bei den effektiven Freiheitsgraden genommen, auf die nächstkleinere ganze Zahl abgeschnitten, wie EA-4/02 und NIT-DICLA-021 es für das Ablesen ihrer Tabelle der Erweiterungsfaktoren vorschreiben und wie der GUM es zulässt; der Kalibrierschein druckt diese ganze Zahl. Mit drei Füllungen liegt ν_eff nahe 2 und k nahe 4,5.",
  "governance.conformance.5.ref":
    "EA-4/02 und EURAMET cg-18 (dominierender Beitrag)",
  "governance.conformance.5.note":
    "Erklärte Wahl, wenn ein rechteckiger, dreieckiger oder U-förmiger Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon): der Faktor dieser Verteilung. Die Ausgangsgröße ist dann im Wesentlichen wie dieser Beitrag verteilt, und das Verfahren der effektiven Freiheitsgrade ist nicht anwendbar; k ist der Faktor der Verteilung für die erklärte Wahrscheinlichkeit (1,65 für die Rechteckverteilung bei 95 %), und das Zertifikat nennt die Verteilung, aus der er stammt. Der Rechenkern erkennt den dominierenden Beitrag; die Prüfansicht zeigt ihn. Die Methode nimmt den Faktor der Verteilung nur, wenn das Intervall, das er ergibt, die angegebene Wahrscheinlichkeit auf höchstens 0,5 Prozentpunkte genau überdeckt (bei einem rechteckigen Beitrag und 95,45 %, wenn die übrigen zusammen höchstens das 0,114-Fache davon ergeben); sonst behält sie den Student-Faktor, und der Kalibrierschein sagt, dass das Intervall mehr als die angegebene Wahrscheinlichkeit überdeckt.",
  "governance.conformance.6.ref": "cg-19 (Terme der Gleichung 5)",
  "governance.conformance.6.note":
    "Gleichung 5 der cg-19 enthält Terme, die das Modell aufnimmt: δt_W, die Inhomogenität der Wassertemperatur, rechteckverteilt mit Halbbreite (t_max − t_min)/2; δt_s, der Unterschied zwischen der Temperatur des Wassers und der des Geräts, rechteckverteilt mit Halbbreite |t_A0 − t_W|/8 (der konservative Ansatz des Leitfadens); δρ_W,form, die Unsicherheit der Tanaka-Formel; δρ_W, die Reinheit des Wassers, rechteckverteilt mit der vom Labor angegebenen ppm-Grenze; ΔV_evap, die Verdunstung. Die Unsicherheit der CIPM-Formel für die Luftdichte ist bereits in u(ρ_A) enthalten, wie in Gleichung 12 des Leitfadens.",
  "governance.conformance.7.ref": "cg-19 (Beispiel 1)",
  "governance.conformance.7.note":
    "Das Beispiel des 1000-mL-Messkolbens wird in einem Test mit den Daten des Leitfadens geprüft, den Mittelwerten der Tabelle 1 und dem s(V₀) = 0,044 mL von n = 10 Füllungen, angegeben als gepoolte Wiederholpräzision (der Leitfaden druckt die Füllungen nicht): u, ν_eff und U auf die gedruckten Stellen. Zwei Abweichungen haben ihre Ursache im Leitfaden selbst: Das Volumen ergibt 999,622 mL und nicht 999,628 mL, weil die Dichte des Wassers nach der Tanaka-Formel bei 19,11 °C 0,998386 g/mL beträgt und das gedruckte Volumen 0,998381 g/mL annimmt; und k ergibt 2,14, nicht 2,15, weil der Rechenkern k bei ν = 19 nimmt, der nächstkleineren ganzen Zahl von ν_eff, während der Leitfaden die Zeile ν = 18 der Tabelle liest.",
  "governance.verificar.0.ref": "cg-19 (Luftdichte)",
  "governance.verificar.0.item":
    "ρ_A und seine Unsicherheit stammen aus der Messung von Temperatur, Druck und Feuchte der Luft während der Kalibrierung (CIPM-Formel, cg-19); geben Sie die Werte Ihrer eigenen Messung ein.",
  "governance.verificar.1.ref": "cg-19 (Dichte der Gewichte)",
  "governance.verificar.1.item":
    "ρ_B und seine Unsicherheit stammen aus dem Kalibrierschein des Gewichtssatzes oder aus der Klasse nach OIML R 111-1.",
  "governance.verificar.2.ref": "cg-19 (Waage und Thermometer)",
  "governance.verificar.2.item":
    "u_balanca vereint die Kalibrierung und die Auflösung der Waage für eine Wägung; u_termometro die Kalibrierung und die Auflösung des Thermometers: Sie stammen aus den Kalibrierscheinen Ihrer Geräte.",
  "governance.verificar.3.item":
    "Die Kennung des Gerätetyps ist 'pipeta' — sie gilt auch für Messkolben.",
  "governance.verificar.4.ref": "cg-19 (kubische Ausdehnung)",
  "governance.verificar.4.item":
    "Kubischer Ausdehnungskoeffizient = 3 × linearer (cg-19, Anmerkung); die Halbbreite ist die des Herstellers oder, ohne Angabe, ±5 % davon.",
  "governance.verificar.5.ref": "cg-19 (Korrelationen)",
  "governance.verificar.5.item":
    "Keine Korrelationen zwischen den Eingangsgrößen modelliert (z. B. Wasserdichte/Temperatur über das eingebettete ρ_W(t_w) behandelt).",
  "governance.verificar.6.ref": "cg-19 (Temperatur, Reinheit und Verdunstung)",
  "governance.verificar.6.item":
    "Geben Sie die Lufttemperatur (für den Unterschied zwischen Wasser und Gerät), den größten im Wasser gemessenen Temperaturunterschied, die Reinheitsgrenze des Wassers in ppm und die Standardunsicherheit der Verdunstung ein (null, wenn die Wägung unmittelbar auf die Meniskuseinstellung folgt oder das Gerät verschlossen ist).",
  "governance.omitted.0.appliesWhen":
    "Kolbenhubpipetten oder relevante Streuung durch die Handhabung",
  "governance.omitted.0.ref": "cg-19 (Handhabung)",
  "governance.omitted.0.component":
    "Handhabung des Messgeräts (Kolbenhubpipetten)",
  "governance.omitted.1.appliesWhen":
    "wenn das Labor sie geschätzt hat: als Korrelation zwischen I_L und I_E im Modell angeben",
  "governance.omitted.1.ref": "cg-19 (Korrelation zwischen den Wägungen)",
  "governance.omitted.1.component":
    "die Korrelation r(I_L, I_E) zwischen den Wägungen des gefüllten und des leeren Gefäßes, die der Leitfaden schwach und möglicherweise vernachlässigbar nennt, ohne einen Wert anzugeben",
  "governance.omitted.2.appliesWhen": "wenn das Labor sie feststellt",
  "governance.omitted.2.ref": "cg-19 (Masse)",
  "governance.omitted.2.component":
    "δm, Einflüsse auf die Masse, die u(I_L) und u(I_E) nicht abdecken und für die der Leitfaden keinen Wert angibt",
  "governance.omitted.3.appliesWhen":
    "graduierte Geräte: eine Methode mit einer Tabelle der Füllungen je Punkt",
  "governance.omitted.3.ref": "cg-19 (graduierte Glasgeräte)",
  "governance.omitted.3.component":
    "mehrere Punkte einer graduierten Bürette oder eines Messzylinders, jeder mit seinen Füllungen",
  "governance.workedExample.source":
    "Unabhängig nachgerechnet: packages/method-templates/reference/independent-reference.py (exakte Brüche und mpmath, ohne Produktcode) aus den Formeln und Eingaben des Beispiels; der Test prüft jede angegebene Zahl daran; k aus der Student-t-Verteilung für 95,45 % mit dem ν_eff nach Welch–Satterthwaite, abgeschnitten auf die nächstkleinere ganze Zahl",
};
