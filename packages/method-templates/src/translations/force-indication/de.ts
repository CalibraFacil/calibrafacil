import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Kalibrierung eines Kraftmessgeräts im industriellen Einsatz durch direkten Vergleich",
  description:
    "Kalibrierung eines Kraftmessgeräts im industriellen Einsatz (Dynamometer, Kraftaufnehmer mit Anzeige, Kraftanzeige einer Prüfmaschine) durch direkten Vergleich mit steigenden Kräften gegen eine Referenzkraft (Kraftnormalmesseinrichtung oder kalibriertes Transfernormal) in drei Messreihen, wie EURAMET cg-4 v3.0 die Kalibrierung von Prüfmaschinen nach ISO 7500-1 behandelt (Anhang B). Messabweichung der Anzeige E = Mittelwert der drei Messreihen − Referenzkraft. Messunsicherheit nach Gleichung (30) des cg-4: Wiederholpräzision (Standardabweichung des Mittelwerts der Messreihen), Auflösung bei Nulllast und bei der aufgebrachten Kraft sowie die Beiträge des Normals (Kalibrierung, Temperatur, Drift und Näherung an die Interpolationsgleichung, Gleichung (32)). Es ist nicht die Klassifizierung eines Transfernormals nach ISO 376, die diese Methode nicht vornimmt. Erweiterungsfaktor k nach Welch–Satterthwaite und Student-t bei 95,45 %. Entwurf, metrologische Prüfung ausstehend.",
  "field.pontos_forca.label": "Kalibrierpunkte der Kraft",
  "field.pontos_forca.column.valor_referencia.label": "Referenzkraft",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Erweiterte Messunsicherheit der Referenzkraft (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Erweiterungsfaktor k aus dem Kalibrierschein des Normals",
  "field.pontos_forca.column.resolucao_zero.label":
    "Auflösung der Anzeige bei Nulllast",
  "field.pontos_forca.column.resolucao.label":
    "Auflösung der Anzeige bei der aufgebrachten Kraft",
  "field.pontos_forca.column.u_aproximacao.label":
    "Standardunsicherheit der Näherung an die Interpolationsgleichung des Normals",
  "field.pontos_forca.column.leitura_1.label": "Anzeige in Messreihe 1",
  "field.pontos_forca.column.leitura_2.label": "Anzeige in Messreihe 2",
  "field.pontos_forca.column.leitura_3.label": "Anzeige in Messreihe 3",
  "field.deriva_padrao.label":
    "Größte relative Änderung der Empfindlichkeit des Normals zwischen zwei aufeinanderfolgenden Kalibrierungen",
  "field.coef_temperatura_padrao.label":
    "Temperaturkoeffizient der Empfindlichkeit des Normals",
  "field.diferenca_temperatura.label":
    "Differenz zwischen der Temperatur dieser Kalibrierung und der Temperatur bei der Kalibrierung des Normals",
  "model.erro_forca.label": "Messabweichung der Anzeige (E)",
  "model.erro_forca.quantity.F_i.label":
    "Mittelwert der Anzeigen in den drei Messreihen",
  "model.erro_forca.quantity.F_ref.label": "Referenzkraft",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Auflösung der Anzeige bei Nulllast",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Auflösung der Anzeige bei der aufgebrachten Kraft",
  "model.erro_forca.quantity.dF_temperatura.label": "Temperatur des Normals",
  "model.erro_forca.quantity.dF_deriva.label":
    "Drift der Empfindlichkeit des Normals",
  "model.erro_forca.quantity.dF_aproximacao.label":
    "Näherung an die Interpolationsgleichung des Normals",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Die Kalibrierung erfolgt durch direkten Vergleich zwischen der Referenzkraft und der Anzeige des Messgeräts mit steigenden Kräften in drei Messreihen. Die Messabweichung der Anzeige ist E = Mittelwert der Anzeigen in den drei Messreihen − Referenzkraft, wie EURAMET cg-4 v3.0 die Kalibrierung von Kraftmessgeräten im industriellen Einsatz behandelt (Abschnitt 7.2 und Anhang B). Diese Kalibrierung klassifiziert das Messgerät nicht nach ISO 376.",
  "certificate.section.1.title": "BEZEICHNUNGEN",
  "certificate.section.1.item.0.term": "F_ref",
  "certificate.section.1.item.0.definition": "Referenzkraft.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Messabweichung der Anzeige (Mittelwert der Anzeigen − F_ref).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Erweiterte Messunsicherheit (U = k·u_c), mit dem zusammen mit dem Ergebnis angegebenen k.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Erweiterungsfaktor aus der Student-t-Verteilung bei ≈95,45 % (Welch–Satterthwaite); er ändert sich mit den effektiven Freiheitsgraden.",
  "certificate.section.2.title": "MESSUNSICHERHEIT",
  "certificate.section.2.paragraph.0":
    "Die kombinierte Standardunsicherheit wurde nach EURAMET cg-4 v3.0, Gleichungen (30) bis (32), und EA-4/02 bestimmt, indem die Wiederholpräzision (Standardabweichung des Mittelwerts der drei Messreihen), die Auflösung der Anzeige bei Nulllast und bei der aufgebrachten Kraft, die Unsicherheit der Referenzkraft (U/k aus dem Kalibrierschein des Normals), der Temperatureinfluss und die Drift der Empfindlichkeit des Normals sowie die Näherung an seine Interpolationsgleichung quadratisch addiert wurden.",
  "certificate.section.2.paragraph.1":
    "Die erweiterte Messunsicherheit ist U = k·u_c; der Erweiterungsfaktor k wird aus den effektiven Freiheitsgraden (Welch–Satterthwaite) und der Student-t-Verteilung für eine Überdeckungswahrscheinlichkeit von etwa 95,45 % bestimmt (EA-4/02 Anhang E). Da die Wiederholpräzision aus drei Messreihen stammt (weniger als zehn Beobachtungen), ist ein fester Wert k = 2 nicht anwendbar (EA-4/02 §5.3): k geht gegen 2, wenn die Typ-B-Beiträge überwiegen, und steigt, wenn die Wiederholpräzision überwiegt. Wenn ein rechteckverteilter Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon), ist k der Faktor der Rechteckverteilung, 1,65 für 95 % (EA-4/02 §S9.14). Die Methode nimmt den Faktor der Verteilung nur, wenn das Intervall, das er ergibt, die angegebene Wahrscheinlichkeit auf höchstens 0,5 Prozentpunkte genau überdeckt (bei einem rechteckigen Beitrag und 95,45 %, wenn die übrigen zusammen höchstens das 0,114-Fache davon ergeben); sonst behält sie den Student-Faktor, und der Kalibrierschein sagt, dass das Intervall mehr als die angegebene Wahrscheinlichkeit überdeckt.",
  "certificate.section.2.paragraph.2":
    "Die Ergebnisse gelten für steigende Kräfte und für die Belastungsart (Zug oder Druck) der Kalibrierung. Die Beiträge aus dem späteren Einsatz des Messgeräts (Umkehrspanne bei fallenden Kräften, Krafteinleitungsbedingungen, parasitäre Komponenten, Zeit-Last-Profil, Ersatzanzeigegerät, dynamische Kraft, elektromagnetische Einflüsse; EURAMET cg-4 Abschnitt 7.1) sind nicht Teil dieser Kalibrierunsicherheit.",
  "certificate.section.3.item.0":
    "Die Ergebnisse beziehen sich ausschließlich auf das kalibrierte Messgerät zum Zeitpunkt der Kalibrierung.",
  "certificate.section.3.item.1":
    "Dieser Kalibrierschein gilt nicht für Zwecke des gesetzlichen Messwesens.",
  "scenario.ponto_2kN_cg4_anexo_b.label":
    "Punkt 2 kN aus EURAMET cg-4 Anhang B: die Abweichungen der drei Messreihen des Leitfadens (0,43 %, 0,41 % und 0,49 %), mittlere Abweichung 0,443 % (der Leitfaden gibt 0,44 % an) und Wiederholpräzision 0,024 %",
  "scenario.ponto_1kN_repeti_domina.label":
    "Punkt 1 kN mit U des Normals von 0,01 N und Normal ohne Drift und Temperatureinfluss: die Wiederholpräzision dominiert",
  "governance.summary":
    "Kalibrierung eines Kraftmessgeräts im industriellen Einsatz durch direkten Vergleich mit steigenden Kräften in drei Messreihen, wie EURAMET cg-4 v3.0 die Kalibrierung nach ISO 7500-1 behandelt (Gleichungen 30 bis 32, Anhang B). Das Budget reproduziert das aus Anhang B des Leitfadens. Es deckt nicht die Klassifizierung von Transfernormalen nach ISO 376 ab. ENTWURF, metrologische Prüfung ausstehend.",
  "governance.measurand":
    "E = Mittelwert der Anzeigen in den drei Messreihen − Referenzkraft (EURAMET cg-4 v3.0)",
  "governance.source.0.section": "Gleichungen (30) bis (32); Anhang B",
  "governance.source.0.title": "EURAMET cg-4",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Anhang E (Gl. E.1 + Tabelle E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref":
    "cg-4 v3.0, Abschnitte 6 und 7 (welche Kalibrierung)",
  "governance.conformance.0.note":
    "Der cg-4 behandelt zwei Fälle der Kalibrierung von Messgeräten. Die Kalibrierung eines Transfernormals nach ISO 376 umfasst sechs Messreihen mit Drehungen um 120°, fallende Messreihen, eine Kriechprüfung, die Nullpunktabweichung und die angepasste Interpolationsgleichung; ihre Messunsicherheit addiert acht Komponenten (Gleichung 15), mit k = 2 gestützt auf mindestens 32 Ausschläge. Die Kalibrierung eines Messgeräts im industriellen Einsatz gegen eine Referenzkraft (ISO 7500-1, Anhang B) umfasst drei steigende Messreihen und die Messunsicherheit nach Gleichung (30). Diese Methode ist der zweite Fall.",
  "governance.conformance.1.ref": "cg-4 v3.0 Gl. (30) und (31)",
  "governance.conformance.1.note":
    "W = k·√(w_rep² + w_res² + w_std²). w_rep ist die Standardabweichung des Mittelwerts der Abweichung in den drei Messreihen (Typ A, ν = 2). w_res addiert die Auflösung bei Nulllast und bei der aufgebrachten Kraft, jeweils geteilt durch √12 (Rechteckverteilung mit Halbbreite r/2).",
  "governance.conformance.2.ref": "cg-4 v3.0 Gl. (32)",
  "governance.conformance.2.note":
    "w_std = √(w_cal² + w_temp² + w_drift² + w_approx²): die Unsicherheit der Referenzkraft (U/k aus dem Kalibrierschein des Normals), der Temperatureinfluss (Temperaturkoeffizient des Normals mal Differenz zur Temperatur seiner Kalibrierung, rechteckverteilt), die Drift (größte Änderung der Empfindlichkeit des Normals zwischen zwei aufeinanderfolgenden Kalibrierungen, rechteckverteilt) und die Näherung an die Interpolationsgleichung des Normals (null, wenn die Anzeige die Kalibriergleichung des Kalibrierscheins verwendet).",
  "governance.conformance.3.ref": "cg-4 v3.0, Anhang B",
  "governance.conformance.3.note":
    "Das Beispiel der Methode ist der Punkt 2 kN aus Anhang B des Leitfadens, mit den Anzeigen, die die drei vom Leitfaden angegebenen Abweichungen der Messreihen ergeben (0,43 %, 0,41 % und 0,49 % von 2000 N: 2008,6 N, 2008,2 N und 2009,8 N): die mittlere Abweichung ist 0,443 % (der Leitfaden gibt 0,44 % an) und die Wiederholpräzision 0,024 %, und das Budget reproduziert w_res 0,204 %, w_cal 0,160 %, w_temp 0,003 %, w_drift 0,058 %, w_c 0,267 % und W 0,534 % (11 N) mit k = 2. Die Referenzkräfte jeder Messreihe in Anhang B stammen aus den Kalibrierkoeffizienten des Transfernormals, die der Leitfaden nicht angibt; jede Messreihe nimmt daher die Nennkraft als Referenz. Die neun Punkte des Anhangs werden in einem Test geprüft.",
  "governance.conformance.4.ref": "cg-4 v3.0 Gl. (30) und EA-4/02",
  "governance.conformance.4.note":
    "Anhang B verdoppelt w_c (k = 2). Gleichung (30) lässt k offen, und EA-4/02 lässt k = 2 nur zu, wenn kein Typ-A-Beitrag aus weniger als zehn Beobachtungen stammt; bei drei Messreihen ist ν = 2, daher nimmt diese Methode k aus der t-Verteilung bei den effektiven Freiheitsgraden (Welch–Satterthwaite). Im Beispiel aus Anhang B ist die Wiederholpräzision klein und k = 2,00; wenn sie dominiert, erreicht k 4,5.",
  "governance.conformance.5.ref": "cg-4 v3.0 (gepoolte Wiederholpräzision)",
  "governance.conformance.5.note":
    "Die Wiederholpräzision stammt aus den drei Messreihen jedes Punkts, wie in Anhang B; der Leitfaden entnimmt sie nicht der Historie des Messgeräts, und die Methode deklariert keine gepoolte Wiederholpräzision.",
  "governance.conformance.6.ref":
    "EA-4/02 und NIT-DICLA-021 (Freiheitsgrade von k)",
  "governance.conformance.6.note":
    "Erklärte Regel für die Freiheitsgrade des Erweiterungsfaktors: abgeschnitten. Der Faktor k der t-Verteilung wird bei den effektiven Freiheitsgraden genommen, abgeschnitten auf die nächstkleinere ganze Zahl, wie EA-4/02 und NIT-DICLA-021 es für das Ablesen ihrer Tabelle der Erweiterungsfaktoren vorschreiben und der GUM es zulässt; das Zertifikat druckt diese ganze Zahl. Diese Methode ist für Laboratorien geschrieben, die nach den Regeln der EA oder der Cgcre akkreditiert sind; außerhalb davon lässt der GUM auch die gebrochene Regel zu, die das Laboratorium in der Methode erklären kann.",
  "governance.conformance.7.ref":
    "EA-4/02 und EURAMET cg-18 (dominierender Beitrag)",
  "governance.conformance.7.note":
    "Erklärte Wahl, wenn ein rechteckiger, dreieckiger oder U-förmiger Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon): der Faktor dieser Verteilung. Die Ausgangsgröße ist dann im Wesentlichen wie dieser Beitrag verteilt, und das Verfahren der effektiven Freiheitsgrade ist nicht anwendbar; k ist der Faktor der Verteilung für die erklärte Wahrscheinlichkeit (1,65 für die Rechteckverteilung bei 95 %), und das Zertifikat nennt die Verteilung, aus der er stammt. Der Rechenkern erkennt den dominierenden Beitrag; die Prüfansicht zeigt ihn. Die Methode nimmt den Faktor der Verteilung nur, wenn das Intervall, das er ergibt, die angegebene Wahrscheinlichkeit auf höchstens 0,5 Prozentpunkte genau überdeckt (bei einem rechteckigen Beitrag und 95,45 %, wenn die übrigen zusammen höchstens das 0,114-Fache davon ergeben); sonst behält sie den Student-Faktor, und der Kalibrierschein sagt, dass das Intervall mehr als die angegebene Wahrscheinlichkeit überdeckt.",
  "governance.verificar.0.ref": "cg-4 v3.0 Gl. (32) (w_cal)",
  "governance.verificar.0.item":
    "Die Referenzkraft, die erweiterte Messunsicherheit U und der Erweiterungsfaktor k des Normals werden aus dem ausgewählten Normal übernommen (bearbeitbar). Bei einem Transfernormal ist U die Unsicherheit der mit seiner Interpolationsgleichung berechneten Kraft am Kraftpunkt (die aus seinem Kalibrierschein); prüfen Sie sie vor der Ausstellung anhand des Kalibrierscheins.",
  "governance.verificar.1.ref": "cg-4 v3.0 (w_drift)",
  "governance.verificar.1.item":
    "Einzugebender WERT: die größte relative Änderung der Empfindlichkeit des Normals zwischen zwei aufeinanderfolgenden Kalibrierungen in %, als Halbbreite einer Rechteckverteilung. Ohne Historie empfiehlt der cg-4, sie aus dem Verhalten ähnlicher Normale abzuschätzen; setzen Sie 0 nur bei einer Totlastmaschine.",
  "governance.verificar.2.ref": "cg-4 v3.0 Gl. (29) (w_temp)",
  "governance.verificar.2.item":
    "Einzugebender WERT: der Temperaturkoeffizient der Empfindlichkeit des Normals (%/K, aus der Herstellerspezifikation; Gl. 29 gibt ihn je 10 K an) und die Differenz zwischen der Temperatur dieser Kalibrierung und der bei der Kalibrierung des Normals.",
  "governance.verificar.3.ref": "cg-4 v3.0 (Auflösung)",
  "governance.verificar.3.item":
    "Die Auflösung bei Nulllast und bei der aufgebrachten Kraft ist die der Anzeige; schwankt die Ablesung um mehr als die Auflösung, verwenden Sie die halbe Schwankungsbreite.",
  "governance.verificar.4.ref": "cg-4 v3.0 (Näherung an die Gleichung)",
  "governance.verificar.4.item":
    "u_aproximacao ist null, wenn die Anzeige des Normals die Kalibriergleichung seines Kalibrierscheins verwendet; interpoliert sie linear zwischen Punkten, geben Sie die Standardunsicherheit dieser Näherung ein.",
  "governance.omitted.0.appliesWhen":
    "Kalibrierung eines Transfernormals zur Klassifizierung nach ISO 376",
  "governance.omitted.0.ref": "cg-4 v3.0 (ISO 376)",
  "governance.omitted.0.component":
    "Klassifizierung eines Transfernormals nach ISO 376: Vergleichpräzision in um 120° gedrehten Messreihen (w₂), Wiederholpräzision in einer Einbaulage (w₃), Kriechen (w₅), Nullpunktdrift (w₆) und Interpolation (w₈), mit angepasster Interpolationsgleichung und über den Bereich angepasster w_c-Kurve. Die Methode wertet jeden Punkt für sich aus und passt weder eine Interpolationsgleichung noch eine Unsicherheitskurve an: der Rechenkern liefert ein skalares Ergebnis je Punkt.",
  "governance.omitted.1.appliesWhen":
    "wenn der Kunde fallende Kräfte verlangt; die Methode kalibriert nur steigende Kräfte",
  "governance.omitted.1.ref": "cg-4 v3.0 Gl. (27)",
  "governance.omitted.1.component":
    "Umkehrspanne — w_rev = v/(100 %·√3), aus einer fallenden Messreihe",
  "governance.omitted.2.appliesWhen":
    "Normal, dessen Auflösung gegenüber seiner Unsicherheit nicht vernachlässigbar ist; addieren Sie sie in u_aproximacao oder in der Unsicherheit des Normals",
  "governance.omitted.2.ref": "cg-4 v3.0 (Auflösung des Normals)",
  "governance.omitted.2.component":
    "Auflösung der Anzeige des Transfernormals, die Anhang B nicht berücksichtigt (vernachlässigbar bei Ablesung auf 10⁻⁵ mV/V)",
  "governance.omitted.3.appliesWhen":
    "Messunsicherheit im Einsatz, die der Kunde mit den Einsatzbedingungen berechnet; sie ist kein Ergebnis dieser Kalibrierung",
  "governance.omitted.3.ref": "cg-4 v3.0 (späterer Einsatz)",
  "governance.omitted.3.component":
    "Krafteinleitungsbedingungen, parasitäre Komponenten, Zeit-Last-Profil, Ersatzanzeigegerät, dynamische Kraft und elektromagnetische Einflüsse beim späteren Einsatz des Messgeräts",
  "governance.workedExample.source":
    "EURAMET cg-4 v3.0, Anhang B, Nennkraft 2 kN, mit den Abweichungen der drei Messreihen, die der Leitfaden angibt; die Beiträge, w_c und W wie angegeben (mit dem Faktor 2 des Leitfadens) und die übrigen angegebenen Zahlen werden mit der unabhängigen Referenz packages/method-templates/reference/independent-reference.py geprüft",
};
