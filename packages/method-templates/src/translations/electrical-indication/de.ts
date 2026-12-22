import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Kalibrierung von Digitalmultimetern (Gleichspannung) über die Messabweichung der Anzeige",
  description:
    "Kalibrierung von Digitalmultimetern bei Gleichspannung (DC) durch direkten Vergleich der Anzeige mit einer Referenzquelle bzw. einem Kalibrator. Messabweichung der Anzeige E = mittlere Ablesung − angelegter Wert (EA-4/02, Gl. S9.1); Messunsicherheit durch quadratische Addition von Wiederholpräzision/Kurzzeitinstabilität (Typ A), Auflösung (rechteckverteilt, ½·Auflösung/√3, EA-4/02) und Normal (erweiterte Messunsicherheit U aus dem Kalibrierschein geteilt durch das k dieses Kalibrierscheins, EA-4/02). Der Erweiterungsfaktor k ergibt sich aus der Student-t-Verteilung mit den effektiven Freiheitsgraden (Welch–Satterthwaite) für etwa 95,45 %, wie die cg-15 v3.0 empfiehlt: Bei 3 Ablesungen ist die Wiederholpräzision eine Ermittlung nach Typ A mit weniger als zehn Beobachtungen, und ein fester Faktor k = 2 kann eine Überdeckungswahrscheinlichkeit unter 95 % ergeben (EA-4/02). Nur DC; AC zurückgestellt. Entwurf, metrologische Prüfung ausstehend.",
  "field.pontos_tensao.label": "Kalibrierpunkte der Gleichspannung",
  "field.pontos_tensao.column.valor_referencia.label":
    "Angelegte Referenzspannung (konventioneller Wert)",
  "field.pontos_tensao.column.incerteza_referencia.label":
    "Erweiterte Messunsicherheit des Normals (U)",
  "field.pontos_tensao.column.k_referencia.label":
    "Erweiterungsfaktor k aus dem Kalibrierschein des Normals",
  "field.pontos_tensao.column.resolucao.label": "Auflösung des Messgeräts",
  "field.pontos_tensao.column.leitura_1.label": "Ablesung 1",
  "field.pontos_tensao.column.leitura_2.label": "Ablesung 2",
  "field.pontos_tensao.column.leitura_3.label": "Ablesung 3",
  "model.erro_tensao.label": "Messabweichung der Anzeige (E)",
  "model.erro_tensao.quantity.V_i.label": "Mittlere Anzeige des Multimeters",
  "model.erro_tensao.quantity.V_S.label": "Vom Normal angelegte Spannung",
  "model.erro_tensao.quantity.dV_res.label": "Auflösung des Multimeters",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Die Kalibrierung erfolgt durch direkten Vergleich der angelegten Referenz-Gleichspannung (Quelle/Kalibrator) mit der Anzeige des Multimeters. Die Messabweichung der Anzeige ist E = mittlere Ablesung − angelegter Wert (EA-4/02 §S9.3, Gl. S9.1).",
  "certificate.section.1.title": "BEZEICHNUNGEN",
  "certificate.section.1.item.0.term": "KW",
  "certificate.section.1.item.0.definition":
    "Konventioneller Wert der angelegten Referenzspannung.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Messabweichung der Anzeige (Anzeige − KW).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Erweiterte Messunsicherheit (U = k·u_c), mit dem zusammen mit dem Ergebnis angegebenen k.",
  "certificate.section.2.title": "MESSUNSICHERHEIT",
  "certificate.section.2.paragraph.0":
    "Die kombinierte Standardunsicherheit wurde nach EA-4/02 durch quadratische Addition der Beiträge aus Wiederholpräzision/Kurzzeitinstabilität, Auflösung (rechteckverteilter Beitrag mit der Halbweite ½·Auflösung, EA-4/02 §S9.7) und Bezugsnormal (EA-4/02 §S9.6) ermittelt; die drei angegebenen Beiträge folgen der cg-15 v3.0 §5.2.3.1.",
  "certificate.section.2.paragraph.1":
    "Der Erweiterungsfaktor k ist der der Student-t-Verteilung mit den effektiven Freiheitsgraden ν(eff) der kombinierten Standardunsicherheit (Welch-Satterthwaite-Formel, EA-4/02 Anhang E) für eine Überdeckungswahrscheinlichkeit von etwa 95 %, wie die cg-15 v3.0 §5.2.3.4 (Anmerkung) empfiehlt. Bei 3 Ablesungen ist die Wiederholpräzision eine Ermittlung nach Typ A auf Grundlage von weniger als zehn Beobachtungen, und das Zuverlässigkeitskriterium der EA-4/02 §5.3 für k = 2 ist nicht erfüllt: Wo die Wiederholpräzision im Budget ins Gewicht fällt, ergäbe k = 2 eine Überdeckungswahrscheinlichkeit unter 95 % (EA-4/02 §5.4).",
  "certificate.section.2.paragraph.2":
    "Wenn die Auflösung dominiert (die übrigen Beiträge ergeben zusammen höchstens das 0,3-Fache davon), ist die resultierende Verteilung im Wesentlichen rechteckig und das Verfahren der effektiven Freiheitsgrade ist nicht anwendbar (EA-4/02 §S9.11 und §S9.14): k ist dann der Faktor der Rechteckverteilung, 1,65 für 95 % (EA-4/02 §S9.12), und die Unsicherheitsangabe nennt diese Verteilung als seine Herkunft. Die Methode nimmt den Faktor der Verteilung nur, wenn das Intervall, das er ergibt, die angegebene Wahrscheinlichkeit auf höchstens 0,5 Prozentpunkte genau überdeckt (bei einem rechteckigen Beitrag und 95,45 %, wenn die übrigen zusammen höchstens das 0,114-Fache davon ergeben); sonst behält sie den Student-Faktor, und der Kalibrierschein sagt, dass das Intervall mehr als die angegebene Wahrscheinlichkeit überdeckt.",
  "certificate.section.2.paragraph.3":
    "Gilt nur für Gleichspannung; AC zurückgestellt. Situationsabhängige Beiträge (Drift, Offset/Nichtlinearität/Verstärkung, Umgebungstemperatur und Netzspannung des Kalibrators – EA-4/02 §S9.8; Thermospannung – cg-15 v3.0 §3.4.2.1) berücksichtigt das Labor, wenn sie zutreffen (siehe die Liste „Nicht berücksichtigte Komponenten“ der Methode).",
  "certificate.section.3.item.0":
    "Die Ergebnisse beziehen sich ausschließlich auf das kalibrierte Messgerät zum Zeitpunkt der Kalibrierung (cg-15 v3.0 §5.2.4.1).",
  "certificate.section.3.item.1":
    "Dieser Kalibrierschein gilt nicht für Zwecke des gesetzlichen Messwesens.",
  "scenario.ponto_10V.label":
    "Punkt 10 V DC, U_Normal 5 mV (k=2), Auflösung 1 mV",
  "scenario.ponto_10V_repeti_domina.label":
    "Punkt 10 V DC mit dominierender Wiederholpräzision: U_Normal 0,2 mV (k=2), Auflösung 0,01 mV",
  "governance.summary":
    "Kalibrierung eines Digitalmultimeters bei Gleichspannung über die Messabweichung der Anzeige. ENTWURF, metrologische Prüfung ausstehend: quadratische Summe (RSS) aus Wiederholpräzision/Instabilität (Typ A), Auflösung (rechteckverteilt ½·Auflösung/√3, EA-4/02) und Normal (U aus dem Kalibrierschein ÷ das k dieses Kalibrierscheins, EA-4/02). Der Faktor k ergibt sich aus der t-Verteilung mit den effektiven Freiheitsgraden (Welch–Satterthwaite), wie die cg-15 v3.0 empfiehlt: Bei 3 Ablesungen kann ein fester Faktor k = 2 U unterschätzen, wenn die Wiederholpräzision ins Gewicht fällt.",
  "governance.measurand":
    "E = mittlere Ablesung − angelegter Wert (EA-4/02, Gl. S9.1)",
  "governance.source.0.section":
    "ANMERKUNG zur Auflösung des DMM und zum Erweiterungsfaktor",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v3.0 (02/2015)",
  "governance.source.1.section": "Ergänzung 2",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 Gl. (S9.1)",
  "governance.conformance.0.note":
    "Das Modell der Messabweichung der Anzeige E = Ablesung − angelegter Wert folgt Gl. (S9.1): E_X = Vi_X − V_S (+ Korrektionen). Die cg-15 enthält nur die Spaltenüberschriften des Kalibrierscheins, nicht das Modell.",
  "governance.conformance.1.ref": "cg-15 (Unsicherheitsbeiträge)",
  "governance.conformance.1.note":
    "Die angegebene Messunsicherheit berücksichtigt die Auflösung und die Kurzzeitinstabilität des Messgeräts, quadratisch addiert zum Beitrag des Normals (Kalibrierung). Das sind die drei hier modellierten Beiträge.",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (Auflösung)",
  "governance.conformance.2.note":
    "Die Korrektion für die Auflösung hat die Grenzen ½ der niedrigstwertigen Ziffer (½·Auflösung) ⇒ RECHTECKVERTEILTER Beitrag u = (Auflösung/2)/√3. (Die ANMERKUNG der cg-15 betrifft den Erweiterungsfaktor, nicht den Divisor der Auflösung.)",
  "governance.conformance.3.ref":
    "EA-4/02 M:2022 (Unsicherheit des Kalibrators)",
  "governance.conformance.3.note":
    "Der Kalibrierschein des Kalibrators gibt seinen EIGENEN Erweiterungsfaktor an (k=2 im Beispiel der EA-4/02). Daher u_referencia = incerteza_referencia / k_referencia – k wird angegeben, nicht auf 2 festgelegt.",
  "governance.conformance.4.ref": "cg-15 + EA-4/02 (Erweiterungsfaktor k)",
  "governance.conformance.4.note":
    "Die cg-15 v3.0 verortet den Faktor für 95 % zwischen 1,65 (rechteckverteilter Anteil dominiert) und 2 (normalverteilter Anteil dominiert), stellt fest, dass es für k keine geschlossene Formel gibt, und EMPFIEHLT, k aus der t-Verteilung mit den effektiven Freiheitsgraden ν_eff zu wählen. Die EA-4/02 lässt einen festen Faktor k = 2 nur zu, wenn kein Beitrag aus einer Ermittlung nach Typ A mit weniger als zehn Beobachtungen stammt; hier sind es 3 Ablesungen. Daher k = t(ν_eff) nach Welch–Satterthwaite, derselbe Weg wie bei Kraft/Frequenz/Wägung.",
  "governance.conformance.5.ref": "cg-15 (Angabe der Messunsicherheit)",
  "governance.conformance.5.note":
    "Standardaussage zur erweiterten Messunsicherheit: U ist die Standardunsicherheit, multipliziert mit dem Erweiterungsfaktor k, sodass die Überdeckungswahrscheinlichkeit etwa 95 % entspricht.",
  "governance.conformance.6.ref":
    "EA-4/02 und NIT-DICLA-021 (Freiheitsgrade von k)",
  "governance.conformance.6.note":
    "Erklärte Regel für die Freiheitsgrade des Erweiterungsfaktors: abgeschnitten. Der Faktor k der t-Verteilung wird bei den effektiven Freiheitsgraden genommen, abgeschnitten auf die nächstkleinere ganze Zahl, wie EA-4/02 und NIT-DICLA-021 es für das Ablesen ihrer Tabelle der Erweiterungsfaktoren vorschreiben und der GUM es zulässt; das Zertifikat druckt diese ganze Zahl. Diese Methode ist für Laboratorien geschrieben, die nach den Regeln der EA oder der Cgcre akkreditiert sind; außerhalb davon lässt der GUM auch die gebrochene Regel zu, die das Laboratorium in der Methode erklären kann.",
  "governance.conformance.7.ref":
    "EA-4/02 und EURAMET cg-18 (dominierender Beitrag)",
  "governance.conformance.7.note":
    "Erklärte Wahl, wenn ein rechteckiger, dreieckiger oder U-förmiger Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon): der Faktor dieser Verteilung. Die Ausgangsgröße ist dann im Wesentlichen wie dieser Beitrag verteilt, und das Verfahren der effektiven Freiheitsgrade ist nicht anwendbar; k ist der Faktor der Verteilung für die erklärte Wahrscheinlichkeit (1,65 für die Rechteckverteilung bei 95 %), und das Zertifikat nennt die Verteilung, aus der er stammt. Der Rechenkern erkennt den dominierenden Beitrag; die Prüfansicht zeigt ihn. Die Methode nimmt den Faktor der Verteilung nur, wenn das Intervall, das er ergibt, die angegebene Wahrscheinlichkeit auf höchstens 0,5 Prozentpunkte genau überdeckt (bei einem rechteckigen Beitrag und 95,45 %, wenn die übrigen zusammen höchstens das 0,114-Fache davon ergeben); sonst behält sie den Student-Faktor, und der Kalibrierschein sagt, dass das Intervall mehr als die angegebene Wahrscheinlichkeit überdeckt.",
  "governance.verificar.0.ref": "cg-15 Tabellen 1–2",
  "governance.verificar.0.item":
    "UMFANG: nur Gleichspannung (die cg-15 deckt auch Gleichstrom, Widerstand und Wechselspannung/-strom ab – Tabellen 1–2). AC ZURÜCKGESTELLT auf v1. Gleichstrom und Widerstand verwenden dasselbe Modell aus Messabweichung der Anzeige + RSS mit eigenen Einheiten (eigene Vorlagen, nach Prüfung hinzuzufügen).",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (Unsicherheit des Kalibrators)",
  "governance.verificar.1.item":
    "Die ERWEITERTE Messunsicherheit U aus dem Kalibrierschein des Kalibrators (incerteza_referencia) wird automatisch aus dem gewählten Bezugsnormal übernommen (bearbeitbar) und unten mit dem k dieses Kalibrierscheins auf die Standardunsicherheit zurückgeführt; gleichen Sie sie mit dem Kalibrierschein ab.",
  "governance.verificar.2.ref": "cg-15 (Kurzzeitinstabilität)",
  "governance.verificar.2.item":
    "3 wiederholte Ablesungen; arithmetischer Mittelwert. Die cg-15 behandelt die Kurzzeitinstabilität der Ablesung als Beitrag zum Budget.",
  "governance.verificar.3.item":
    "n=3 fest, entsprechend den 3 Ablesungsspalten.",
  "governance.verificar.4.item":
    "Standardunsicherheit des MITTELWERTS = s/√n (n=3). Bezieht sich das angegebene Ergebnis auf eine Einzelablesung, würde die EA-4/02 s direkt verwenden.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (Bezugsnormal)",
  "governance.verificar.5.item":
    "Der konventionelle Wert, die erweiterte Messunsicherheit U und der Erweiterungsfaktor k des Kalibrators/Bezugsnormals werden automatisch aus dem gewählten Bezugsnormal übernommen (bearbeitbar); gleichen Sie sie vor dem Ausstellen mit dem Kalibrierschein des Kalibrators ab.",
  "governance.verificar.6.ref":
    "EA-4/02 M:2022 + cg-15 (situationsabhängige Beiträge)",
  "governance.verificar.6.item":
    "Addieren Sie situationsabhängige Beiträge, wenn der Aufbau es erfordert: die Korrektionen des Kalibrators nach EA-4/02 (Drift seit der letzten Kalibrierung, Offset/Nichtlinearität/Verstärkung, Umgebungstemperatur, Netzspannung, Belastung durch den Eingangswiderstand) und die Thermospannung (nicht abgeglichener Nullpunkt, cg-15). Nicht modelliert – siehe Nicht berücksichtigte Komponenten.",
  "governance.verificar.7.ref": "cg-15 + EA-4/02 (Erweiterungsfaktor k)",
  "governance.verificar.7.item":
    "Begründete ENTSCHEIDUNG (kein offener Punkt): k stammt aus der t-Verteilung mit ν_eff, wie die cg-15 v3.0 empfiehlt, außer wenn die Auflösung dominiert (die übrigen Beiträge ergeben zusammen höchstens das 0,3-Fache davon): Die Ausgangsgröße ist dann im Wesentlichen rechteckig verteilt, das Verfahren der effektiven Freiheitsgrade ist nicht anwendbar, und k ist der Faktor der Rechteckverteilung, 1,65 bei 95 %, wie die EA-4/02 im 100-V-Beispiel. Der Rechenkern erkennt diesen Fall, und die Prüfansicht zeigt ihn. Die Methode nimmt den Faktor der Verteilung nur, wenn das Intervall, das er ergibt, die angegebene Wahrscheinlichkeit auf höchstens 0,5 Prozentpunkte genau überdeckt (bei einem rechteckigen Beitrag und 95,45 %, wenn die übrigen zusammen höchstens das 0,114-Fache davon ergeben); sonst behält sie den Student-Faktor, und der Kalibrierschein sagt, dass das Intervall mehr als die angegebene Wahrscheinlichkeit überdeckt.",
  "governance.omitted.0.appliesWhen":
    "Kalibrator außerhalb des Kalibrierintervalls oder mit relevanter Drifthistorie",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (Drift des Kalibrators)",
  "governance.omitted.0.component":
    "Drift des Kalibrators seit der letzten Kalibrierung – rechteckverteilter Anteil der Korrektion δV_S (nicht modelliert; der Betrag ist eine Eingabe des Labors).",
  "governance.omitted.1.appliesWhen":
    "Verwendung außerhalb der Bedingungen der Genauigkeitsspezifikation des Kalibrators oder Punkt weit entfernt von den Justierpunkten",
  "governance.omitted.1.ref":
    "EA-4/02 M:2022 (Offset, Nichtlinearität und Verstärkung)",
  "governance.omitted.1.component":
    "Einfluss von Offset, Nichtlinearität und Verstärkungsdifferenzen des Kalibrators – rechteckverteilter Anteil der Korrektion δV_S.",
  "governance.omitted.2.appliesWhen":
    "Umgebungstemperatur außerhalb des spezifizierten Bereichs des Kalibrators (z. B. 18 °C bis 23 °C)",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (Umgebungstemperatur)",
  "governance.omitted.2.component":
    "Abweichung der Umgebungstemperatur außerhalb des spezifizierten Bereichs des Kalibrators – rechteckverteilter Anteil der Korrektion δV_S.",
  "governance.omitted.3.appliesWhen":
    "Netzspannung außerhalb des spezifizierten Bereichs des Kalibrators (z. B. 210 V bis 250 V)",
  "governance.omitted.3.ref": "EA-4/02 M:2022 (Netzspannung)",
  "governance.omitted.3.component":
    "Abweichung der Netzspannung, die den Kalibrator versorgt, außerhalb des spezifizierten Bereichs – rechteckverteilter Anteil der Korrektion δV_S.",
  "governance.omitted.4.appliesWhen":
    "Lastwiderstand an den Klemmen des Kalibrators unter dem spezifizierten Minimum (z. B. < 100 kΩ)",
  "governance.omitted.4.ref":
    "EA-4/02 M:2022 (Belastung durch den Eingangswiderstand)",
  "governance.omitted.4.component":
    "Fehlanpassung aufgrund des endlichen Eingangswiderstands des DMM – Anteil der Korrektion δV_S.",
  "governance.omitted.5.appliesWhen": "Nullpunkt nicht abgeglichen nach cg-15",
  "governance.omitted.5.ref": "cg-15 (Thermospannung)",
  "governance.omitted.5.component":
    "Thermospannung (thermische EMK) – Nullpunkt nicht abgeglichen.",
  "governance.omitted.6.appliesWhen":
    "Kalibrierung bei Wechselstrom/Wechselspannung (AC)",
  "governance.omitted.6.ref": "cg-15 Tabellen 1–2",
  "governance.omitted.6.component":
    "Wechselspannung/-strom, Blindwiderstand und Phase – Methode nur für DC; AC zurückgestellt auf v1.",
  "governance.workedExample.source":
    "Unabhängig nachgerechnet: packages/method-templates/reference/independent-reference.py (exakte Brüche und mpmath, ohne Produktcode) aus den Formeln und Eingaben des Beispiels; der Test prüft jede angegebene Zahl daran",
};
