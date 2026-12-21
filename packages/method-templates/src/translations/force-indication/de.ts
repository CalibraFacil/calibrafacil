import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Kalibrierung von Kraftmessgeräten über die Messabweichung der Anzeige",
  description:
    "Kalibrierung von Kraftmessgeräten (Dynamometer/Kraftaufnehmer) durch direkten Vergleich mit einer Referenzkraft. Messabweichung der Anzeige E = mittlere Ablesung − Referenzwert; erweiterte Messunsicherheit aus Wiederholpräzision (Typ A), Auflösung (zweifach berücksichtigt → Dreieckverteilung r/√6), dem Beitrag des Normals (W_cal/2 mit dem k aus dem Kalibrierschein), Empfindlichkeitsdrift und Temperatureinfluss, quadratisch addiert (EURAMET cg-04 Gl. 26). Erweiterungsfaktor k über Welch–Satterthwaite + Student-t-Verteilung bei 95,45 % (EA-4/02 Anhang E). Entwurf, metrologische Prüfung ausstehend.",
  "field.pontos_forca.label": "Kalibrierpunkte der Kraft",
  "field.pontos_forca.column.valor_referencia.label":
    "Referenzkraft (konventioneller Wert)",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Erweiterte Messunsicherheit des Normals (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Erweiterungsfaktor k aus dem Kalibrierschein des Normals",
  "field.pontos_forca.column.resolucao.label": "Auflösung des Messgeräts",
  "field.pontos_forca.column.u_deriva.label":
    "Unsicherheit der Empfindlichkeitsdrift (u_drift)",
  "field.pontos_forca.column.u_temperatura.label":
    "Unsicherheit durch Temperatureinfluss (u_TCS)",
  "field.pontos_forca.column.leitura_1.label": "Ablesung 1",
  "field.pontos_forca.column.leitura_2.label": "Ablesung 2",
  "field.pontos_forca.column.leitura_3.label": "Ablesung 3",
  "model.erro_forca.label": "Messabweichung der Anzeige (E)",
  "model.erro_forca.quantity.F_i.label": "Mittlere Anzeige des Messgeräts",
  "model.erro_forca.quantity.F_ref.label": "Referenzkraft",
  "model.erro_forca.quantity.dF_res_zero.label": "Auflösung der Nullablesung",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Auflösung der Ablesung unter Last",
  "model.erro_forca.quantity.dF_deriva.label": "Empfindlichkeitsdrift",
  "model.erro_forca.quantity.dF_temperatura.label": "Temperatureinfluss",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Die Kalibrierung erfolgt durch direkten Vergleich der aufgebrachten Referenzkraft mit der Anzeige des Messgeräts. Die Messabweichung der Anzeige ist E = mittlere Anzeige − Referenzwert (EURAMET cg-04 §6 / ISO 376).",
  "certificate.section.1.title": "BEZEICHNUNGEN",
  "certificate.section.1.item.0.term": "KW",
  "certificate.section.1.item.0.definition":
    "Konventioneller Wert der Referenzkraft.",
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
    "Die kombinierte Standardunsicherheit wurde nach EURAMET cg-04 §7.1 (Gl. 26) und EA-4/02 ermittelt, indem die Beiträge aus Wiederholpräzision (Typ A), Auflösung (bei Nulllast und bei Belastung berücksichtigt), Bezugsnormal, Empfindlichkeitsdrift und Temperatureinfluss quadratisch addiert wurden.",
  "certificate.section.2.paragraph.1":
    "Die erweiterte Messunsicherheit ist U = k·u_c; der Erweiterungsfaktor k wird aus den effektiven Freiheitsgraden (Welch–Satterthwaite) und der Student-t-Verteilung für eine Überdeckungswahrscheinlichkeit von etwa 95,45 % bestimmt (EA-4/02 Anhang E). Da die Messung 3 Ablesungen umfasst (weniger als 10 Beobachtungen), ist ein fester Wert k = 2 nicht anwendbar (EA-4/02 §5.3): k geht gegen 2, wenn die Terme nach Typ B überwiegen, und steigt, wenn die Wiederholpräzision überwiegt. Wenn ein rechteckiger Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon), ist k der Faktor der Rechteckverteilung, 1,65 für 95 % (EA-4/02 §S9.14).",
  "certificate.section.2.paragraph.2":
    "Situationsabhängige Beiträge nach EURAMET cg-04 §7.1 (Umkehrspanne/Hysterese, Krafteinleitungsbedingungen, parasitäre Komponenten/Vergleichspräzision, Zeit-Belastungs-Profil, Näherungen der Interpolationsgleichung, Ersatz-Anzeigegerät, dynamische Kraft und elektromagnetische Einflüsse) berücksichtigt das Labor, wenn sie zutreffen – siehe die Liste „Nicht berücksichtigte Komponenten“ der Methode, die angibt, wo und wann jeder Beitrag gilt.",
  "certificate.section.3.item.0":
    "Die Ergebnisse beziehen sich ausschließlich auf das kalibrierte Messgerät zum Zeitpunkt der Kalibrierung.",
  "certificate.section.3.item.1":
    "Dieser Kalibrierschein gilt nicht für Zwecke des gesetzlichen Messwesens.",
  "scenario.ponto_1kN.label":
    "Punkt 1 kN, U_Normal 0,5 N (k=2), Auflösung 0,1 N",
  "scenario.ponto_1kN_repeti_domina.label":
    "Punkt 1 kN mit U_Normal 0,01 N – Wiederholpräzision dominiert",
  "governance.summary":
    "Kalibrierung von Kraftmessgeräten über die Messabweichung der Anzeige (Dynamometer / Kraftaufnehmer) durch direkten Vergleich mit einer Referenzkraft. ENTWURF, metrologische Prüfung ausstehend: modelliert Wiederholpräzision, Auflösung (bei Nulllast und bei Belastung), Bezugsnormal, Drift und Temperatur; weitere Beiträge der cg-04 sind situationsabhängig (siehe Nicht berücksichtigte Komponenten).",
  "governance.measurand": "E = mittlere Ablesung − Referenzkraft",
  "governance.source.0.section": "Gl. (26) + Anhang A Gl. (19) + Anhang B",
  "governance.source.0.title": "EURAMET cg-04",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Anhang E (Gl. E.1 + Tabelle E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "cg-04 v3.0 Gl. (26)",
  "governance.conformance.0.note":
    "Die Beiträge werden quadratisch addiert (RSS), und die erweiterte Messunsicherheit ist W = k·w_c. Diese Vorlage addiert Wiederholpräzision, Auflösung, Bezugsnormal, Empfindlichkeitsdrift und Temperatur in dieser Form; k wird berechnet, nicht auf 2 festgelegt.",
  "governance.conformance.1.ref": "cg-04 v3.0 („Calibration uncertainty“)",
  "governance.conformance.1.note":
    "Der Beitrag des Bezugsnormals ist W_cal/2 – die Hälfte der erweiterten Messunsicherheit aus Abschnitt 6, also die erweiterte Messunsicherheit aus dem Kalibrierschein geteilt durch den Erweiterungsfaktor k DIESES Kalibrierscheins. Daher u_referencia = incerteza_referencia / k_referencia (k wird angegeben, nicht angenommen).",
  "governance.conformance.2.ref":
    "cg-04 v3.0 Anhang A Gl. (19) + Anhang B (w_res)",
  "governance.conformance.2.note":
    "Die Auflösung der Anzeige wird ZWEIMAL berücksichtigt (Ablesung bei Nulllast UND bei Belastung), jeder Anteil rechteckverteilt r/(2√3), quadratisch addiert – das entspricht einer Dreieckverteilung r/√6. Daher u_resolucao = resolucao/√6 (nicht resolucao/√12).",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Anhang E",
  "governance.conformance.3.note":
    "Ein fester Wert k = 2 setzt voraus, dass kein Term nach Typ A auf weniger als zehn Beobachtungen beruht. Da die Messung 3 Ablesungen umfasst (ν = n−1 = 2), wird k über ν_eff nach Welch–Satterthwaite (Gl. E.1) und die Student-t-Verteilung bei 95,45 % (Tabelle E.1) bestimmt; Terme nach Typ B haben ν=∞.",
  "governance.conformance.4.ref": "cg-04 v3.0 / ISO 376",
  "governance.conformance.4.note":
    "Das Modell der Messabweichung der Anzeige E = mittlere Anzeige − Referenzwert folgt der in Abschnitt 6 beschriebenen Kalibrierung von Kraftmessgeräten (ISO 376).",
  "governance.conformance.5.ref":
    "EA-4/02 und NIT-DICLA-021 (Freiheitsgrade von k)",
  "governance.conformance.5.note":
    "Erklärte Regel für die Freiheitsgrade des Erweiterungsfaktors: abgeschnitten. Der Faktor k der t-Verteilung wird bei den effektiven Freiheitsgraden genommen, abgeschnitten auf die nächstkleinere ganze Zahl, wie EA-4/02 und NIT-DICLA-021 es für das Ablesen ihrer Tabelle der Erweiterungsfaktoren vorschreiben und der GUM es zulässt; das Zertifikat druckt diese ganze Zahl. Diese Methode ist für Laboratorien geschrieben, die nach den Regeln der EA oder der Cgcre akkreditiert sind; außerhalb davon lässt der GUM auch die gebrochene Regel zu, die das Laboratorium in der Methode erklären kann.",
  "governance.conformance.6.ref":
    "EA-4/02 und EURAMET cg-18 (dominierender Beitrag)",
  "governance.conformance.6.note":
    "Erklärte Wahl, wenn ein rechteckiger, dreieckiger oder U-förmiger Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon): der Faktor dieser Verteilung. Die Ausgangsgröße ist dann im Wesentlichen wie dieser Beitrag verteilt, und das Verfahren der effektiven Freiheitsgrade ist nicht anwendbar; k ist der Faktor der Verteilung für die erklärte Wahrscheinlichkeit (1,65 für die Rechteckverteilung bei 95 %), und das Zertifikat nennt die Verteilung, aus der er stammt. Der Rechenkern erkennt den dominierenden Beitrag; die Prüfansicht zeigt ihn.",
  "governance.verificar.0.ref": "cg-04 v3.0 (w_drift)",
  "governance.verificar.0.item":
    "Einzugebender WERT: Standardunsicherheit der Empfindlichkeitsdrift (u_deriva). Rechteckverteilt, ± die größte Änderung zwischen aufeinanderfolgenden Kalibrierungen geteilt durch √3. Setzen Sie 0 nur, wenn keine Drifthistorie vorliegt; andernfalls geben Sie den Wert Ihres Messgeräts an.",
  "governance.verificar.1.ref": "cg-04 v3.0 Gl. (29) (w_TCS)",
  "governance.verificar.1.item":
    "Einzugebender WERT: Standardunsicherheit durch den Temperatureinfluss auf die Empfindlichkeit (u_temperatura), Gl. 29, rechteckverteilt. Setzen Sie 0, wenn das Gerät bei der Kalibriertemperatur verwendet wird; andernfalls geben Sie den Wert aus dem Temperaturkoeffizienten (TCS) Ihres Aufnehmers an.",
  "governance.verificar.2.ref":
    "cg-04 v3.0 („Calibration uncertainty“ = W_cal/2)",
  "governance.verificar.2.item":
    "Der konventionelle Wert, die erweiterte Messunsicherheit U und der Erweiterungsfaktor k des Bezugsnormals werden automatisch aus dem gewählten Bezugsnormal übernommen (bearbeitbar); gleichen Sie sie vor dem Ausstellen mit dem Kalibrierschein des Normals ab.",
  "governance.verificar.3.ref": "cg-04 v3.0 / ISO 376",
  "governance.verificar.3.item":
    "Die Wiederholpräzision (Typ A) verwendet die Standardunsicherheit des MITTELWERTS = s/√n (n=3). Gilt das Ergebnis für eine Einzelablesung statt für den Mittelwert, wird s direkt verwendet – Entscheidungspunkt für die Prüfung.",
  "governance.verificar.4.ref": "cg-04 v3.0 (situationsabhängige Beiträge)",
  "governance.verificar.4.item":
    "Die situationsabhängigen Beiträge der cg-04 (Umkehrspanne, Krafteinleitungsbedingungen, parasitäre Komponenten/Vergleichspräzision, Zeit-Belastungs-Profil, Näherungen der Interpolation, Ersatz-Anzeigegerät, dynamische Kraft, elektromagnetische Einflüsse) sind NICHT im Modell enthalten; addieren Sie sie, wenn die Verwendung dem unter Nicht berücksichtigte Komponenten genannten Fall entspricht.",
  "governance.omitted.0.appliesWhen":
    "Verwendung bei abnehmender Kraft, ohne Korrektion anhand der Kalibrierdaten",
  "governance.omitted.0.ref": "cg-04 v3.0 Gl. (27)",
  "governance.omitted.0.component":
    "Umkehrspanne / Hysterese – w_rev = v/(100%·√3) (rechteckverteilt), v = relative Umkehrspanne (ISO 376)",
  "governance.omitted.1.appliesWhen":
    "Verwendung unter Druck außerhalb der Bedingungen der Krafteinleitungsprüfung nach ISO 376, oder Verwendung unter Zug",
  "governance.omitted.1.ref": "cg-04 v3.0 (Krafteinleitungsbedingungen)",
  "governance.omitted.1.component":
    "Krafteinleitungsbedingungen (end-loading) – Prüfung mit Druckstück (bearing pad) nach ISO 376",
  "governance.omitted.2.appliesWhen":
    "Verwendung unter größeren parasitären Kräften als bei der Kalibrierung; addieren Sie die Komponente, indem Sie das Messgerät zwischen den Messreihen um seine Achse drehen",
  "governance.omitted.2.ref":
    "cg-04 v3.0 (parasitäre Komponenten / Vergleichspräzision)",
  "governance.omitted.2.component":
    "Parasitäre Komponenten / Vergleichspräzision (Drehung/Neupositionierung) – die Vergleichspräzision gilt nur für den Mittelwert aus 3 Messreihen in der Kalibriereinrichtung",
  "governance.omitted.3.appliesWhen":
    "Messgerät empfindlich gegenüber der Belastungsdauer; addieren, wenn Kriechen/Drift den Effekt nicht abdecken",
  "governance.omitted.3.ref": "cg-04 v3.0 (Zeit-Belastungs-Profil)",
  "governance.omitted.3.component":
    "Zeit-Belastungs-Profil – Unterschied zwischen der Wartezeit von 30 s nach ISO 376 und der anschließenden Verwendung (z. B. ISO 7500-1)",
  "governance.omitted.4.appliesWhen":
    "lineare Interpolation zwischen Punkten in der Anzeige statt der Kalibriergleichung aus dem Kalibrierschein",
  "governance.omitted.4.ref": "cg-04 v3.0 (Näherungen der Gleichung)",
  "governance.omitted.4.component":
    "Lineare Näherungen der Interpolationsgleichung / Kalibriergleichung",
  "governance.omitted.5.appliesWhen":
    "Aufnehmer wird mit einem anderen Anzeigegerät als bei der Kalibrierung verwendet",
  "governance.omitted.5.ref": "cg-04 v3.0 (Ersatz-Anzeigegerät)",
  "governance.omitted.5.component":
    "Einfluss eines Ersatz-Anzeigegeräts – Abweichung zwischen dem Anzeigegerät der Kalibrierung und dem im Einsatz",
  "governance.omitted.6.appliesWhen":
    "Verwendung unter dynamischen Bedingungen (Frequenzgang)",
  "governance.omitted.6.ref": "cg-04 v3.0 (dynamische Kraft)",
  "governance.omitted.6.component":
    "Dynamischer Charakter der gemessenen Kraft – erfordert eine Analyse der dynamischen Messung (in der cg-04 nicht näher beschrieben)",
  "governance.omitted.7.appliesWhen":
    "Verwendung in einer Umgebung mit relevanten elektromagnetischen Störungen",
  "governance.omitted.7.ref": "cg-04 v3.0 (elektromagnetische Einflüsse)",
  "governance.omitted.7.component":
    "Elektromagnetische Einflüsse (EMV) – können die Messung erheblich beeinflussen",
  "governance.workedExample.source":
    "Unabhängig nachgerechnet: packages/method-templates/reference/independent-reference.py (exakte Brüche und mpmath, ohne Produktcode) aus den Formeln und Eingaben des Beispiels; der Test prüft jede angegebene Zahl daran",
};
