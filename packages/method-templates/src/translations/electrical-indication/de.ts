import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Kalibrierung von Digitalmultimetern (Gleichspannung) über die Messabweichung der Anzeige",
  description:
    "Kalibrierung von Digitalmultimetern bei Gleichspannung (DC) durch direkten Vergleich der Anzeige mit einer Referenzquelle bzw. einem Kalibrator. Messabweichung der Anzeige E = mittlere Ablesung − angelegter Wert (EA-4/02, Gl. S9.1); Messunsicherheit durch quadratische Addition von Wiederholpräzision/Kurzzeitinstabilität (Typ A), Auflösung (rechteckverteilt, ½·Auflösung/√3, EA-4/02) und Normal (erweiterte Messunsicherheit U aus dem Kalibrierschein geteilt durch das k dieses Kalibrierscheins, EA-4/02). Bei einem DMM mit geringer Auflösung wird das Budget von der Auflösung dominiert (im Wesentlichen rechteckförmig): Die Methode der effektiven Freiheitsgrade aus Anhang E ist NICHT anwendbar (EA-4/02), und es wird der von der cg-15 empfohlene Erweiterungsfaktor k=2 verwendet. Nur DC; AC zurückgestellt. Entwurf, metrologische Prüfung ausstehend.",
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
  "formula.media.label": "Mittlere Anzeige",
  "formula.erro.label": "Messabweichung der Anzeige (E)",
  "formula.desvio_padrao.label": "Empirische Standardabweichung",
  "formula.u_repetibilidade.label":
    "Unsicherheit der Wiederholpräzision (Typ A)",
  "formula.u_resolucao.label": "Unsicherheit der Auflösung",
  "formula.u_referencia.label": "Unsicherheit des Bezugsnormals",
  "formula.u_combinada.label": "Kombinierte Standardunsicherheit",
  "formula.u_expandida.label": "Erweiterte Messunsicherheit (U)",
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
    "Erweiterte Messunsicherheit (U = k·u_c), mit k = 2.",
  "certificate.section.2.title": "MESSUNSICHERHEIT",
  "certificate.section.2.paragraph.0":
    "Die kombinierte Standardunsicherheit wurde nach EA-4/02 durch quadratische Addition der Beiträge aus Wiederholpräzision/Kurzzeitinstabilität, Auflösung (rechteckverteilter Beitrag mit der Halbweite ½·Auflösung, EA-4/02 §S9.7) und Bezugsnormal (EA-4/02 §S9.6) ermittelt; die drei angegebenen Beiträge folgen der cg-15 §5.1.5.1.",
  "certificate.section.2.paragraph.1":
    "Bei einem Multimeter mit geringer Auflösung wird das Budget von der Auflösung dominiert, und die resultierende Verteilung ist im Wesentlichen rechteckförmig. In diesem Fall ist die Methode der effektiven Freiheitsgrade aus Anhang E der EA-4/02 nicht anwendbar (EA-4/02 §S9.11). Angegeben ist die erweiterte Messunsicherheit, die sich aus der Standardunsicherheit durch Multiplikation mit dem Erweiterungsfaktor k = 2 ergibt und einer Überdeckungswahrscheinlichkeit von mindestens 95 % entspricht – der Faktor, den die cg-15 §5.1.5.4 allgemein empfiehlt; sie verortet k zwischen 1,65 (wenn der rechteckverteilte Anteil dominiert) und 2 (wenn der normalverteilte Anteil dominiert) und stellt fest, dass es für k keine geschlossene Formel gibt.",
  "certificate.section.2.paragraph.2":
    "Anmerkung: Für das konkrete, von der Auflösung dominierte 100-V-Beispiel der EA-4/02 §S9.12 gibt der Leitfaden k = 1,65 an (Rechteckverteilung). Diese Methode verwendet k = 2 gemäß der allgemeinen Empfehlung der cg-15 §5.1.5.4 – vom Metrologen für jeden Einsatzbereich zu bestätigen.",
  "certificate.section.2.paragraph.3":
    "Gilt nur für Gleichspannung; AC zurückgestellt. Situationsabhängige Beiträge (Drift, Offset/Nichtlinearität/Verstärkung, Umgebungstemperatur und Netzspannung des Kalibrators – EA-4/02 §S9.8; Thermospannung – cg-15 §3.4.6.1) berücksichtigt das Labor, wenn sie zutreffen (siehe die Liste „Nicht berücksichtigte Komponenten“ der Methode).",
  "certificate.section.3.item.0":
    "Die Ergebnisse beziehen sich ausschließlich auf das kalibrierte Messgerät zum Zeitpunkt der Kalibrierung (cg-15 §5.1.6.1).",
  "certificate.section.3.item.1":
    "Dieser Kalibrierschein gilt nicht für Zwecke des gesetzlichen Messwesens.",
  "scenario.ponto_10V.label":
    "Punkt 10 V DC, U_Normal 5 mV (k=2), Auflösung 1 mV",
  "governance.summary":
    "Kalibrierung von Digitalmultimetern bei Gleichspannung über die Messabweichung der Anzeige. ENTWURF, metrologische Prüfung ausstehend: quadratische Addition (RSS) von Wiederholpräzision/Instabilität (Typ A), Auflösung (rechteckverteilt ½·Auflösung/√3, EA-4/02) und Normal (U aus dem Kalibrierschein ÷ das k dieses Kalibrierscheins, EA-4/02). Da die Auflösung dominiert (im Wesentlichen rechteckförmig), ist Anhang E der EA-4/02 nicht anwendbar, und es wird der von der cg-15 empfohlene Erweiterungsfaktor k=2 verwendet.",
  "governance.measurand":
    "E = mittlere Ablesung − angelegter Wert (EA-4/02, Gl. S9.1)",
  "governance.source.0.section":
    "ANMERKUNG zum Erweiterungsfaktor k für DMM mit geringer Auflösung",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v2.0 (03/2011)",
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
    "Bei einem DMM mit geringer Auflösung wird das Budget von der Auflösung dominiert: Die resultierende Verteilung ist im Wesentlichen rechteckförmig, daher ist die Methode der effektiven Freiheitsgrade aus Anhang E NICHT anwendbar (EA-4/02). Die cg-15 verortet den Faktor für 95 % zwischen 1,65 (rechteckverteilter Anteil dominiert) und 2 (normalverteilter Anteil dominiert), stellt fest, dass es für k keine geschlossene Formel gibt, und EMPFIEHLT allgemein k=2. Daher U = 2·u_c – eine belegte Entscheidung, nicht der Weg über Anhang E, der bei Kraft/Frequenz/Wägung verwendet wird.",
  "governance.conformance.5.ref": "cg-15 (Angabe der Messunsicherheit)",
  "governance.conformance.5.note":
    "Standardsatz zur Angabe der erweiterten Messunsicherheit: U ist die Standardunsicherheit multipliziert mit k = 2 (≈95 %).",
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
    "Belegte ENTSCHEIDUNG (kein offener Punkt): Bei einem DMM mit geringer Auflösung wird das Budget von der Auflösung dominiert (im Wesentlichen rechteckförmig) – Anhang E der EA-4/02 ist nicht anwendbar, und die cg-15 empfiehlt allgemein k=2. Für das 100-V-Beispiel gibt die EA-4/02 k=1,65 an (reine Rechteckverteilung); prüfen Sie je Einsatzbereich, ob der Auflösungsbeitrag tatsächlich dominiert, bevor Sie k=2 festlegen.",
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
