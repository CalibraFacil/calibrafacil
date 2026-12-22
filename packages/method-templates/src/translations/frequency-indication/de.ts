import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Kalibrierung von Drehzahlmessern über die Messabweichung der Anzeige",
  description:
    "Kalibrierung von Drehzahlmessern durch direkten Vergleich der angezeigten Drehzahl mit einer Referenz (rpm). Messabweichung der Anzeige E = mittlere Ablesung − Referenzwert; erweiterte Messunsicherheit aus Wiederholpräzision (Typ A), Auflösung des Messgeräts, dem Beitrag des Normals (U aus dem Kalibrierschein ÷ das k dieses Kalibrierscheins), Drift/Alterung des Normals und Ableseauflösung des Normals, quadratisch addiert (EA-4/02). Erweiterungsfaktor k über Welch–Satterthwaite + Student-t-Verteilung bei 95,45 % (EA-4/02 Anhang E). Für Frequenz/Drehzahl gibt es keinen eigenen Fachleitfaden – nur die allgemeine EA-4/02. Entwurf, metrologische Prüfung ausstehend.",
  "field.pontos_rotacao.label": "Kalibrierpunkte der Drehzahl",
  "field.pontos_rotacao.column.valor_referencia.label":
    "Referenzdrehzahl (konventioneller Wert)",
  "field.pontos_rotacao.column.incerteza_referencia.label":
    "Erweiterte Messunsicherheit des Normals (U)",
  "field.pontos_rotacao.column.k_referencia.label":
    "Erweiterungsfaktor k aus dem Kalibrierschein des Normals",
  "field.pontos_rotacao.column.resolucao.label": "Auflösung des Messgeräts",
  "field.pontos_rotacao.column.deriva_padrao.label":
    "Drift-/Alterungsgrenze des Bezugsnormals (± größte Änderung)",
  "field.pontos_rotacao.column.u_resolucao_referencia.label":
    "Unsicherheit der Ableseauflösung des Normals",
  "field.pontos_rotacao.column.leitura_1.label": "Ablesung 1",
  "field.pontos_rotacao.column.leitura_2.label": "Ablesung 2",
  "field.pontos_rotacao.column.leitura_3.label": "Ablesung 3",
  "model.erro_rotacao.label": "Messabweichung der Anzeige (E)",
  "model.erro_rotacao.quantity.n_i.label":
    "Mittlere Anzeige des Drehzahlmessers",
  "model.erro_rotacao.quantity.n_ref.label": "Referenzdrehzahl",
  "model.erro_rotacao.quantity.dn_res.label": "Auflösung des Drehzahlmessers",
  "model.erro_rotacao.quantity.dn_deriva.label":
    "Drift und Alterung des Bezugsnormals",
  "model.erro_rotacao.quantity.dn_res_ref.label":
    "Ableseauflösung des Bezugsnormals",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Die Kalibrierung erfolgt durch direkten Vergleich der Referenzdrehzahl mit der Anzeige des Drehzahlmessers. Die Messabweichung der Anzeige ist E = mittlere Anzeige − Referenzwert.",
  "certificate.section.1.title": "BEZEICHNUNGEN",
  "certificate.section.1.item.0.term": "KW",
  "certificate.section.1.item.0.definition":
    "Konventioneller Wert der Referenzdrehzahl.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Messabweichung der Anzeige (Anzeige − KW).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Erweiterte Messunsicherheit (U = k·u_c), mit dem zusammen mit dem Ergebnis angegebenen k.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Erweiterungsfaktor aus der Student-t-Verteilung bei ≈95,45 % (Welch–Satterthwaite); er ändert sich mit den effektiven Freiheitsgraden.",
  "certificate.section.2.title": "MESSUNSICHERHEIT",
  "certificate.section.2.paragraph.0":
    "Die kombinierte Standardunsicherheit wurde nach EA-4/02 (§4.1) ermittelt, indem die Beiträge aus Wiederholpräzision (Typ A), Auflösung des Messgeräts, Bezugsnormal, Drift/Alterung des Normals und Ableseauflösung des Normals quadratisch addiert wurden.",
  "certificate.section.2.paragraph.1":
    "Die erweiterte Messunsicherheit ist U = k·u_c; der Erweiterungsfaktor k wird aus den effektiven Freiheitsgraden (Welch–Satterthwaite) und der Student-t-Verteilung für eine Überdeckungswahrscheinlichkeit von etwa 95,45 % bestimmt (EA-4/02 Anhang E). Da die Messung 3 Ablesungen umfasst (weniger als 10 Beobachtungen), ist ein fester Wert k = 2 nicht anwendbar (EA-4/02 §5.3): k geht gegen 2, wenn die Terme nach Typ B überwiegen, und steigt, wenn die Wiederholpräzision überwiegt. Wenn ein rechteckiger Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon), ist k der Faktor der Rechteckverteilung, 1,65 für 95 % (EA-4/02 §S9.14). Die Methode nimmt den Faktor der Verteilung nur, wenn das Intervall, das er ergibt, die angegebene Wahrscheinlichkeit auf höchstens 0,5 Prozentpunkte genau überdeckt (bei einem rechteckigen Beitrag und 95,45 %, wenn die übrigen zusammen höchstens das 0,114-Fache davon ergeben); sonst behält sie den Student-Faktor, und der Kalibrierschein sagt, dass das Intervall mehr als die angegebene Wahrscheinlichkeit überdeckt.",
  "certificate.section.2.paragraph.2":
    "Rückführung: Die Referenzdrehzahl ist über die im Kalibrierschein des Bezugsnormals angegebene Kalibrierkette auf das SI (Sekunde / Hertz) rückgeführt; diese Methode fügt kein eigenes Zeit-/Frequenznormal hinzu. Für Drehzahl/Frequenz gibt es keinen eigenen Fachleitfaden – es gilt die allgemeine EA-4/02, die eine fachspezifische Ergänzung erfordern kann (§1.1).",
  "certificate.section.2.paragraph.3":
    "Nicht modellierte fachspezifische Beiträge (Vergleichspräzision bei Montage/Winkel, Zeitbasis/Torzeit, Quantisierung des Stroboskops bei optischer gegenüber berührender Abtastung) berücksichtigt das Labor, wenn sie zutreffen – siehe die Liste „Nicht berücksichtigte Komponenten“ der Methode, die angibt, wo und wann jeder Beitrag gilt.",
  "certificate.section.3.item.0":
    "Die Ergebnisse beziehen sich ausschließlich auf das kalibrierte Messgerät zum Zeitpunkt der Kalibrierung.",
  "certificate.section.3.item.1":
    "Dieser Kalibrierschein gilt nicht für Zwecke des gesetzlichen Messwesens.",
  "scenario.ponto_1500rpm.label":
    "Punkt 1500 rpm, U_Normal 1,0 rpm (k=2), Auflösung 1 rpm",
  "scenario.ponto_1500rpm_repeti_domina.label":
    "Punkt 1500 rpm mit U_Normal 0,02 rpm – Wiederholpräzision dominiert",
  "governance.summary":
    "Kalibrierung von Drehzahlmessern über die Messabweichung der Anzeige (rpm) durch direkten Vergleich mit einer Referenzdrehzahl. ENTWURF, metrologische Prüfung ausstehend: modelliert Wiederholpräzision, Auflösung, Bezugsnormal, Drift/Alterung des Normals und Ableseauflösung des Normals; fachspezifische Beiträge (Vergleichspräzision, Zeitbasis, Quantisierung des Stroboskops) sind situationsabhängig (siehe Nicht berücksichtigte Komponenten). Es gibt keinen eigenen Fachleitfaden – nur die allgemeine EA-4/02.",
  "governance.measurand": "E = mittlere Ablesung − Referenzwert (rpm)",
  "governance.source.0.section": "Anhang E (Gl. E.1 + Tabelle E.1)",
  "governance.source.0.title": "EA-4/02",
  "governance.source.0.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 (quadratische Addition)",
  "governance.conformance.0.note":
    "Die Beiträge werden quadratisch addiert (RSS), und die erweiterte Messunsicherheit ist U = k·u_c. Diese Vorlage addiert Wiederholpräzision, Auflösung, Bezugsnormal, Drift/Alterung des Normals und Ableseauflösung des Normals in dieser Form; k wird berechnet, nicht auf 2 festgelegt.",
  "governance.conformance.1.ref": "EA-4/02 M:2022 (Unsicherheit des Normals)",
  "governance.conformance.1.note":
    "Der Beitrag des Bezugsnormals übernimmt die Standardunsicherheit WIE IM KALIBRIERSCHEIN ANGEGEBEN: die erweiterte Messunsicherheit aus dem Kalibrierschein geteilt durch den Erweiterungsfaktor k DIESES Kalibrierscheins. Daher u_referencia = incerteza_referencia / k_referencia (k wird angegeben, nicht angenommen).",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (Auflösung)",
  "governance.conformance.2.note":
    "Die Auflösung des Messgeräts wird als Rechteckverteilung mit der Halbweite Auflösung/2 behandelt, geteilt durch √3. Daher u_resolucao = (resolucao/2)/√3.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Anhang E",
  "governance.conformance.3.note":
    "Ein fester Wert k = 2 setzt voraus, dass kein Term nach Typ A auf weniger als zehn Beobachtungen beruht. Da die Messung 3 Ablesungen umfasst (ν = n−1 = 2), wird k über ν_eff nach Welch–Satterthwaite (Gl. E.1) und die Student-t-Verteilung bei 95,45 % (Tabelle E.1) bestimmt; Terme nach Typ B haben ν=∞.",
  "governance.conformance.4.ref": "EA-4/02 M:2022 (Rückführung)",
  "governance.conformance.4.note":
    "Die Referenzdrehzahl ist über die Kalibrierkette des Normals, die in dessen Kalibrierschein angegeben ist, auf das SI (Sekunde / Hertz) rückgeführt; diese Methode fügt kein eigenes Zeit-/Frequenznormal hinzu. Für Drehzahl/Frequenz gibt es keinen eigenen Fachleitfaden: Es gilt die allgemeine EA-4/02, die eine fachspezifische Ergänzung erfordern kann.",
  "governance.conformance.5.ref":
    "EA-4/02 und NIT-DICLA-021 (Freiheitsgrade von k)",
  "governance.conformance.5.note":
    "Erklärte Regel für die Freiheitsgrade des Erweiterungsfaktors: abgeschnitten. Der Faktor k der t-Verteilung wird bei den effektiven Freiheitsgraden genommen, abgeschnitten auf die nächstkleinere ganze Zahl, wie EA-4/02 und NIT-DICLA-021 es für das Ablesen ihrer Tabelle der Erweiterungsfaktoren vorschreiben und der GUM es zulässt; das Zertifikat druckt diese ganze Zahl. Diese Methode ist für Laboratorien geschrieben, die nach den Regeln der EA oder der Cgcre akkreditiert sind; außerhalb davon lässt der GUM auch die gebrochene Regel zu, die das Laboratorium in der Methode erklären kann.",
  "governance.conformance.6.ref":
    "EA-4/02 und EURAMET cg-18 (dominierender Beitrag)",
  "governance.conformance.6.note":
    "Erklärte Wahl, wenn ein rechteckiger, dreieckiger oder U-förmiger Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon): der Faktor dieser Verteilung. Die Ausgangsgröße ist dann im Wesentlichen wie dieser Beitrag verteilt, und das Verfahren der effektiven Freiheitsgrade ist nicht anwendbar; k ist der Faktor der Verteilung für die erklärte Wahrscheinlichkeit (1,65 für die Rechteckverteilung bei 95 %), und das Zertifikat nennt die Verteilung, aus der er stammt. Der Rechenkern erkennt den dominierenden Beitrag; die Prüfansicht zeigt ihn. Die Methode nimmt den Faktor der Verteilung nur, wenn das Intervall, das er ergibt, die angegebene Wahrscheinlichkeit auf höchstens 0,5 Prozentpunkte genau überdeckt (bei einem rechteckigen Beitrag und 95,45 %, wenn die übrigen zusammen höchstens das 0,114-Fache davon ergeben); sonst behält sie den Student-Faktor, und der Kalibrierschein sagt, dass das Intervall mehr als die angegebene Wahrscheinlichkeit überdeckt.",
  "governance.verificar.0.ref": "EA-4/02 M:2022 (Bezugsnormal)",
  "governance.verificar.0.item":
    "Der konventionelle Wert, die erweiterte Messunsicherheit U und der Erweiterungsfaktor k des Bezugsnormals werden automatisch aus dem gewählten Bezugsnormal übernommen (bearbeitbar); gleichen Sie sie vor dem Ausstellen mit dem Kalibrierschein des Normals ab.",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (Drift des Normals)",
  "governance.verificar.1.item":
    "Die Drift-/Alterungsgrenze des Bezugsnormals (deriva_padrao), die größte zwischen Kalibrierungen erwartete Änderung ±, geht rechteckverteilt ein, u = Grenze/√3; sie wird automatisch aus dem gewählten Bezugsnormal übernommen, wenn das Normal eine Driftgrenze angibt (bearbeitbar); 0, wenn keine Historie vorliegt – gleichen Sie sie mit dem Kalibrierschein ab.",
  "governance.verificar.2.ref": "EA-4/02 M:2022 (Ableseauflösung des Normals)",
  "governance.verificar.2.item":
    "Einzugebender WERT: Standardunsicherheit der ABLESEAUFLÖSUNG des Normals (u_resolucao_referencia), wenn die Referenz ABGELESEN wird (Stroboskop/Zähler) statt als kalibrierter konventioneller Wert vorzuliegen. Setzen Sie 0, wenn die Referenz ein kalibrierter Sollwert ist; andernfalls geben Sie die letzte Stelle Ihres Normals an.",
  "governance.verificar.3.ref": "EA-4/02 M:2022 (Wiederholpräzision)",
  "governance.verificar.3.item":
    "Die Wiederholpräzision (Typ A) verwendet die Standardunsicherheit des MITTELWERTS = s/√n (n=3). Gilt das Ergebnis für eine Einzelablesung statt für den Mittelwert, wird s direkt verwendet – Entscheidungspunkt für die Prüfung.",
  "governance.verificar.4.ref": "EA-4/02 M:2022 (kein Fachleitfaden)",
  "governance.verificar.4.item":
    "Es gibt keinen eigenen EURAMET cg für Drehzahl/Frequenz – nur die allgemeine EA-4/02. Das Kalibrierverfahren, die Abtastmethode (optisch vs. berührend) und die Rückführung auf das SI (Sekunde/Hertz) muss der Metrologe bestätigen; geben Sie die tatsächliche Verfahrenskennung des Labors an.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (fachspezifische Beiträge)",
  "governance.verificar.5.item":
    "Die fachspezifischen Beiträge (Vergleichspräzision bei Montage/Winkel, Zeitbasis/Torzeit, Quantisierung des Stroboskops) sind NICHT im Modell enthalten; addieren Sie sie, wenn die Verwendung dem unter Nicht berücksichtigte Komponenten genannten Fall entspricht.",
  "governance.omitted.0.appliesWhen":
    "Verwendung mit anderer Montage/anderem Ablesewinkel als bei der Kalibrierung; addieren Sie die Komponente, indem Sie Messreihen in verschiedenen Positionen wiederholen",
  "governance.omitted.0.ref":
    "EA-4/02 M:2022 (Vergleichspräzision der Montage)",
  "governance.omitted.0.component":
    "Vergleichspräzision bei Montage/Abtastwinkel – Streuung beim Neupositionieren des Sensors an der Welle zwischen den Messreihen",
  "governance.omitted.1.appliesWhen":
    "Ablesung durch Impulszählung mit kurzer Torzeit, bei der die Quantisierung der Zeitbasis gegenüber der Auflösung relevant ist",
  "governance.omitted.1.ref": "EA-4/02 M:2022 (Zeitbasis)",
  "governance.omitted.1.component":
    "Zeitbasis / Torzeit – Zählfenster des Frequenzzählers des Normals oder des Messgeräts",
  "governance.omitted.2.appliesWhen":
    "optische Abtastung mit Stroboskop (statt Kontaktaufnehmer); addieren Sie die Schrittweite der Abstimmung als rechteckverteilt",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (Stroboskop)",
  "governance.omitted.2.component":
    "Quantisierung des Stroboskops – Schrittweite der Frequenzabstimmung bei optischer Abtastung mit Stroboskop",
  "governance.workedExample.source":
    "Unabhängig nachgerechnet: packages/method-templates/reference/independent-reference.py (exakte Brüche und mpmath, ohne Produktcode) aus den Formeln und Eingaben des Beispiels; der Test prüft jede angegebene Zahl daran",
};
