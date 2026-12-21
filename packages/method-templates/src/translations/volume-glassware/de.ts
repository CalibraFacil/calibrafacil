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
  "certificate.section.1.item.3.definition":
    "Erweiterte Messunsicherheit U = k·u_c, mit k aus den effektiven Freiheitsgraden nach Welch–Satterthwaite abgeleitet (Student-t, 95 %).",
  "certificate.section.2.title": "MESSUNSICHERHEIT",
  "certificate.section.2.paragraph.0":
    "Die kombinierte Standardunsicherheit wird nach EA-4/02 aus den Unsicherheiten der Eingangsgrößen (Masse, Temperatur, Luftdichte, Dichte der Referenzgewichte, Ausdehnungskoeffizient) fortgepflanzt, ergänzt um die Hilfsterme für die Meniskusablesung (cg-19 §6.3.7.1) und für die Wiederholpräzision (cg-19 §6.3.9).",
  "certificate.section.2.paragraph.1":
    "Der Erweiterungsfaktor k ist nicht auf 2 festgelegt: Die effektiven Freiheitsgrade werden mit der Welch–Satterthwaite-Formel geschätzt (cg-19 §6.7 Gl. 28 / EA-4/02 Anhang E), und daraus wird das k der Student-t-Verteilung für 95 % abgeleitet; der Term der Wiederholpräzision mit endlichen Freiheitsgraden (ν = n − 1) macht ν_eff endlich (vgl. cg-19 §7.1.5).",
  "certificate.section.3.item.0":
    "Die Ergebnisse beziehen sich ausschließlich auf das kalibrierte Messgerät zum Zeitpunkt der Kalibrierung.",
  "certificate.section.3.item.1":
    "Dieser Kalibrierschein gilt nicht für Zwecke des gesetzlichen Messwesens.",
  "scenario.balao_100mL_20C.label": "Messkolben ~100 mL bei 20 °C",
  "scenario.envelope_agua_fria_5C.label":
    "Grenzfall: Wasser bei 5 °C (bestätigt, dass kein DOMAIN/EXPONENT error auftritt)",
  "governance.summary":
    "Gravimetrische Kalibrierung von Volumenmessgeräten aus Glas (Messkolben / Pipette) bei der Bezugstemperatur t0 = 20 °C. Die Modellgleichung wurde aus dem zitierten Leitfaden übernommen und stimmt überein; die Messunsicherheit wird vom GUM-Rechenkern fortgepflanzt (ohne von Hand abgeleitete Sensitivitätskoeffizienten). ENTWURF, metrologische Prüfung ausstehend.",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t − t0)] + ΔV_men + ΔV_rep (ISO 4787 / cg-19 Gl. 5 und Gl. 16)",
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
  "governance.conformance.4.note":
    "Erweiterungsfaktor k NICHT auf 2 festgelegt: ν_eff nach Welch–Satterthwaite geschätzt und k der Student-t-Verteilung für 95 % vom Rechenkern abgeleitet. Der Term ΔV_rep mit endlichem ν macht ν_eff endlich → k > 1,96 (vgl. das Beispiel der cg-19: ν_eff = 19 → k ≈ 2,15).",
  "governance.conformance.5.ref":
    "EA-4/02 und NIT-DICLA-021 (Freiheitsgrade von k)",
  "governance.conformance.5.note":
    "Erklärte Regel für die Freiheitsgrade des Erweiterungsfaktors: abgeschnitten. Der Faktor k der t-Verteilung wird bei den effektiven Freiheitsgraden genommen, abgeschnitten auf die nächstkleinere ganze Zahl, wie EA-4/02 und NIT-DICLA-021 es für das Ablesen ihrer Tabelle der Erweiterungsfaktoren vorschreiben und der GUM es zulässt; das Zertifikat druckt diese ganze Zahl. Diese Methode ist für Laboratorien geschrieben, die nach den Regeln der EA oder der Cgcre akkreditiert sind; außerhalb davon lässt der GUM auch die gebrochene Regel zu, die das Laboratorium in der Methode erklären kann.",
  "governance.conformance.6.ref":
    "EA-4/02 und EURAMET cg-18 (dominierender Beitrag)",
  "governance.conformance.6.note":
    "Erklärte Wahl, wenn ein rechteckiger, dreieckiger oder U-förmiger Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon): der Faktor dieser Verteilung. Die Ausgangsgröße ist dann im Wesentlichen wie dieser Beitrag verteilt, und das Verfahren der effektiven Freiheitsgrade ist nicht anwendbar; k ist der Faktor der Verteilung für die erklärte Wahrscheinlichkeit (1,65 für die Rechteckverteilung bei 95 %), und das Zertifikat nennt die Verteilung, aus der er stammt. Der Rechenkern erkennt den dominierenden Beitrag; die Prüfansicht zeigt ihn.",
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
  "governance.omitted.1.appliesWhen":
    "längere Exposition oder Waage ohne Verdunstungsschutz",
  "governance.omitted.1.ref": "cg-19 (Verdunstung)",
  "governance.omitted.1.component": "Verdunstung",
  "governance.workedExample.source":
    "Unabhängig nachgerechnet: packages/method-templates/reference/independent-reference.py (exakte Brüche und mpmath, ohne Produktcode) aus den Formeln und Eingaben des Beispiels; der Test prüft jede angegebene Zahl daran; k aus der Student-t-Verteilung für 95 % mit dem ν_eff nach Welch–Satterthwaite, abgeschnitten auf die nächstkleinere ganze Zahl",
};
