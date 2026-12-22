import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Kalibrierung nichtselbsttätiger Waagen (NSW) über die Messabweichung der Anzeige",
  description:
    "Kalibrierung nichtselbsttätiger Waagen (elektronische Waagen) über die Messabweichung der Anzeige E = Anzeige − m_ref (konventioneller Wägewert der Normalgewichte) nach EURAMET cg-18. Messunsicherheit aus Wiederholpräzision (Typ A), Rundung bei Nulllast und bei Belastung, außermittige Belastung, Unsicherheit der Normalgewichte, Luftauftrieb und Drift, quadratisch addiert; Erweiterungsfaktor k über Welch–Satterthwaite + Student-t-Verteilung bei 95,45 % (Anhang B3). Konvektion zurückgestellt ({{verify}}). Entwurf, metrologische Prüfung ausstehend.",
  "field.pontos_pesagem.label": "Kalibrierpunkte der Wägung",
  "field.pontos_pesagem.column.carga_nominal.label": "Nennlast des Messpunkts",
  "field.pontos_pesagem.column.m_ref.label":
    "Konventioneller Wägewert der Normalgewichte (m_ref)",
  "field.pontos_pesagem.column.indicacao.label":
    "Anzeige bei der Messung der Anzeigeabweichung (I)",
  "field.pontos_pesagem.column.incerteza_padrao.label":
    "Erweiterte Messunsicherheit der Normalgewichte (U)",
  "field.pontos_pesagem.column.k_referencia.label":
    "Erweiterungsfaktor k aus dem Kalibrierschein des Normals",
  "field.pontos_pesagem.column.resolucao.label": "Auflösung / Teilungswert (d)",
  "field.pontos_pesagem.column.u_empuxo.label":
    "Unsicherheit des Luftauftriebs (u(δm_B))",
  "field.pontos_pesagem.column.deriva.label":
    "Driftgrenze der Normalgewichte (D)",
  "model.erro_indicacao.label": "Messabweichung der Anzeige (E)",
  "curveFit.aproximacao_erro.label":
    "Messabweichung der Anzeige, angenähert durch eine Gerade durch den Nullpunkt (E_appr)",
  "model.erro_indicacao.quantity.I.label": "Anzeige bei der Fehlerprüfung",
  "model.erro_indicacao.quantity.m_ref.label":
    "Konventionelle Masse der Normale",
  "model.erro_indicacao.quantity.dI_dig0.label": "Rundung bei Null",
  "model.erro_indicacao.quantity.dI_digL.label": "Rundung unter Last",
  "model.erro_indicacao.quantity.dI_rep.label":
    "Wiederholbarkeit einer Anzeige",
  "model.erro_indicacao.quantity.dI_ecc.label": "Außermittigkeit",
  "model.erro_indicacao.quantity.dm_B.label": "Luftauftrieb",
  "model.erro_indicacao.quantity.dm_D.label": "Drift der Normale",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Die Kalibrierung erfolgt durch Vergleich des konventionellen Wägewerts der Normalgewichte mit der Anzeige der Waage. Die Messabweichung der Anzeige ist E = Anzeige − m_ref (EURAMET cg-18 §7.1-1).",
  "certificate.section.1.title": "BEZEICHNUNGEN",
  "certificate.section.1.item.0.term": "m_ref",
  "certificate.section.1.item.0.definition":
    "Konventioneller Wägewert der Bezugsnormale.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Messabweichung der Anzeige (Anzeige − m_ref).",
  "certificate.section.1.item.2.term": "d",
  "certificate.section.1.item.2.definition": "Auflösung / Teilungswert.",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Erweiterte Messunsicherheit (U = k·u_c).",
  "certificate.section.2.title": "MESSUNSICHERHEIT",
  "certificate.section.2.paragraph.0":
    "Die kombinierte Standardunsicherheit wurde nach EA-4/02 / cg-18 §7.1.3 ermittelt, indem Wiederholpräzision (Typ A), Rundung bei Nulllast und bei Belastung, außermittige Belastung, Unsicherheit der Normalgewichte, Luftauftrieb und Drift quadratisch addiert wurden.",
  "certificate.section.2.paragraph.1":
    "Die erweiterte Messunsicherheit ist U = k·u_c; der Erweiterungsfaktor k wird aus den effektiven Freiheitsgraden (Welch–Satterthwaite) und der Student-t-Verteilung für eine Überdeckungswahrscheinlichkeit von etwa 95,45 % bestimmt (cg-18 Anhang B3). k geht gegen 2, wenn die Beiträge nach Typ B überwiegen, und steigt (z. B. ~2,87 bei Nulllast), wenn die Wiederholpräzision überwiegt. Wenn ein rechteckiger Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon), ist k der Faktor der Rechteckverteilung, 1,65 für 95 % (EA-4/02 §S9.14). Die Methode nimmt den Faktor der Verteilung nur, wenn das Intervall, das er ergibt, die angegebene Wahrscheinlichkeit auf höchstens 0,5 Prozentpunkte genau überdeckt (bei einem rechteckigen Beitrag und 95,45 %, wenn die übrigen zusammen höchstens das 0,114-Fache davon ergeben); sonst behält sie den Student-Faktor, und der Kalibrierschein sagt, dass das Intervall mehr als die angegebene Wahrscheinlichkeit überdeckt.",
  "certificate.section.2.paragraph.2":
    "{{verify}} Der Beitrag der Konvektion (§7.1.2.4) ist nicht enthalten (relevant ab Klasse F1 oder genauer).",
  "certificate.section.3.item.0":
    "Die Ergebnisse beziehen sich ausschließlich auf die kalibrierte Waage zum Zeitpunkt der Kalibrierung.",
  "certificate.section.3.item.1":
    "Dieser Kalibrierschein gilt nicht für Zwecke des gesetzlichen Messwesens.",
  "scenario.ponto_100g_h1.label":
    "Punkt 100 g (cg-18 Anhang H1, Klasse E2, Option 1)",
  "scenario.aproximacao_h1.label":
    "Vier Lasten und die Annäherung der Messabweichung durch eine Gerade durch den Nullpunkt (cg-18 Anhang H1, Luftauftrieb aus der Temperaturänderung, H1.4/A)",
  "governance.summary":
    "Allgemeine Massevorlage auf Grundlage eines Leitfadens (EURAMET cg-18): Kalibrierung von Waagen/NSW über die Messabweichung der Anzeige, mit einem Messunsicherheitsbudget, das am Beispiel H1 des Leitfadens validiert ist. Entwurf, metrologische Prüfung ausstehend.",
  "governance.measurand": "E = Anzeige − m_ref (cg-18)",
  "governance.source.0.title": "EURAMET cg-18",
  "governance.source.0.edition": "v4.0",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.source.2.section": "Tabelle 2",
  "governance.source.2.title": "UKAS LAB 14",
  "governance.source.2.edition": "Ausgabe 8 (Dez. 2025)",
  "governance.conformance.0.ref": "cg-18 (Messabweichung der Anzeige)",
  "governance.conformance.0.note":
    "E = I − m_ref, wobei I die Anzeige der MESSUNG DER ANZEIGEABWEICHUNG ist (Nettoablesung Last − Nulllast) und m_ref der konventionelle Wägewert der Normalgewichte. Die Standardabweichung der Wiederholpräzision s stammt aus einer GETRENNTEN Messung mit ≥5 Belastungen – beide werden hier getrennt geführt.",
  "governance.conformance.1.ref": "cg-18 (Unsicherheit der Anzeige)",
  "governance.conformance.1.note":
    "u²(I) = d₀²/12 + d_L²/12 + u²(δI_rep) + u²(δI_ecc): Rundung der Ablesungen bei Nulllast UND bei Belastung (jeweils rechteckverteilt d/(2√3)), Wiederholpräzision (Typ A, s) und außermittige Belastung. An einem Punkt ohne Gewicht (Referenzmasse null) ist die Anzeige die Null selbst: nur die Rundung bei Nulllast und die Wiederholpräzision tragen bei, wie im Beispiel des Leitfadens, die Rundung bei Belastung entfällt.",
  "governance.conformance.2.ref": "cg-18 (Unsicherheit des Referenzgewichts)",
  "governance.conformance.2.note":
    "u²(m_ref) = u²(δm_c) + u²(δm_B) + u²(δm_D) [+ u²(δm_conv)]: kalibrierter Wert U/k, Luftauftrieb und Drift.",
  "governance.conformance.3.ref": "cg-18 (kombinierte Standardunsicherheit)",
  "governance.conformance.3.note":
    "Quadratische Addition (RSS), unkorrelierte Eingangsgrößen.",
  "governance.conformance.4.ref":
    "EA-4/02 und NIT-DICLA-021 (Freiheitsgrade von k)",
  "governance.conformance.4.note":
    "Erklärte Regel für die Freiheitsgrade des Erweiterungsfaktors: abgeschnitten. Der Faktor k der t-Verteilung wird bei den effektiven Freiheitsgraden genommen, abgeschnitten auf die nächstkleinere ganze Zahl, wie EA-4/02 und NIT-DICLA-021 es für das Ablesen ihrer Tabelle der Erweiterungsfaktoren vorschreiben und der GUM es zulässt; das Zertifikat druckt diese ganze Zahl. Diese Methode ist für Laboratorien geschrieben, die nach den Regeln der EA oder der Cgcre akkreditiert sind; außerhalb davon lässt der GUM auch die gebrochene Regel zu, die das Laboratorium in der Methode erklären kann.",
  "governance.conformance.5.ref":
    "EA-4/02 und EURAMET cg-18 (dominierender Beitrag)",
  "governance.conformance.5.note":
    "Erklärte Wahl, wenn ein rechteckiger, dreieckiger oder U-förmiger Beitrag dominiert (die übrigen ergeben zusammen höchstens das 0,3-Fache davon): der Faktor dieser Verteilung. Die Ausgangsgröße ist dann im Wesentlichen wie dieser Beitrag verteilt, und das Verfahren der effektiven Freiheitsgrade ist nicht anwendbar; k ist der Faktor der Verteilung für die erklärte Wahrscheinlichkeit (1,65 für die Rechteckverteilung bei 95 %), und das Zertifikat nennt die Verteilung, aus der er stammt. Der Rechenkern erkennt den dominierenden Beitrag; die Prüfansicht zeigt ihn. Die Methode nimmt den Faktor der Verteilung nur, wenn das Intervall, das er ergibt, die angegebene Wahrscheinlichkeit auf höchstens 0,5 Prozentpunkte genau überdeckt (bei einem rechteckigen Beitrag und 95,45 %, wenn die übrigen zusammen höchstens das 0,114-Fache davon ergeben); sonst behält sie den Student-Faktor, und der Kalibrierschein sagt, dass das Intervall mehr als die angegebene Wahrscheinlichkeit überdeckt.",
  "governance.verificar.0.item":
    "Der Luftauftrieb u(δm_B) geht als Standardunsicherheit ein (u_empuxo); berechnen Sie ihn mit den Auftriebsgleichungen der cg-18, aus der Luftdichte oder aus der Fehlergrenze der Gewichtsklasse. Bei Gewichten der Klassen E2/E1 DOMINIERT der Luftauftrieb in der Regel das Budget – setzen Sie nicht 0 ein. Die Driftgrenze D der Gewichte (deriva: D = k_D·U mit k_D zwischen 1 und 3, oder ohne Historie die Fehlergrenze der Klasse, nach cg-18) geht rechteckverteilt ein, u(δm_D) = D/√3; sie wird automatisch aus dem gewählten Bezugsnormal übernommen, wenn das Normal eine Driftgrenze angibt (bearbeitbar); gleichen Sie sie mit dem Kalibrierschein ab. Diese Vorlage nimmt den Luftauftrieb als normalverteilte Standardunsicherheit; die Waagenmethode mit Massengleichgewicht nimmt ihn als rechteckverteilt mit gegebener Halbbreite. Bei dominierendem Luftauftrieb folgt k hier Student (etwa 2,00) und kann dort der Rechteckfaktor 1,65 sein, was für dasselbe Budget ein um etwa 17 % kleineres U ergibt (im 150-g-Beispiel des Leitfadens: 0,00221 g gegenüber 0,00267 g).",
  "governance.verificar.1.item":
    "Konvektion ist situationsabhängig – relevant ab Klasse F1 oder genauer und abhängig von der Akklimatisierung; addieren Sie u(δm_conv)=Δm_conv/√3, wenn zutreffend.",
  "governance.verificar.2.item":
    "Der Divisor der Wiederholpräzision ist s (einzelne Anzeige bei der Messung der Anzeigeabweichung); verwenden Sie s/√N nur, wenn die angegebene Anzeige der Mittelwert aus N Ablesungen ist. Hier ist indicacao eine Einzelablesung, daher wird s verwendet.",
  "governance.verificar.3.item":
    "Der konventionelle Wägewert m_ref, die erweiterte Messunsicherheit U und der Erweiterungsfaktor k des Normalgewichts werden automatisch aus dem gewählten Bezugsnormal übernommen (bearbeitbar); gleichen Sie sie vor dem Ausstellen mit dem Kalibrierschein des Normals ab (cg-18: u(δm_c) = U/k; in den meisten Kalibrierscheinen k=2). Bei einer Last aus mehreren Gewichten werden die δm_c der einzelnen Gewichte ARITHMETISCH addiert (korreliert), nicht quadratisch (cg-18; UKAS LAB 14) – die arithmetische Summe ≥ quadratische Summe, also ist dies die KONSERVATIVE Behandlung.",
  "governance.verificar.4.item":
    "BESTÄTIGT (Prüfung gegen cg-18 Anhang B3 + EA-4/02 Tabelle E.1): Der Erweiterungsfaktor k wird BERECHNET (ν_eff nach Welch–Satterthwaite + zweiseitige Student-t-Verteilung bei 95,45 %) und reproduziert die Tabelle H1 des Leitfadens (ν_eff≈15538, k=2,00 am Punkt 100 g). Die Formeln für die Überdeckung wurden unverändert beibehalten. ν_rep = n−1 = 4 gilt für genau 5 Ablesungen der Messung der Wiederholpräzision; Terme nach Typ B mit ν=∞.",
  "governance.omitted.0.appliesWhen":
    "Klasse F1 oder genauer; abhängig von der Akklimatisierung",
  "governance.omitted.0.ref": "cg-18 (Konvektion)",
  "governance.omitted.0.component": "Konvektion u(δm_conv) = Δm_conv/√3",
  "governance.omitted.1.appliesWhen":
    "Mehrteilungs- / Mehrbereichswaage (d ändert sich mit der Last)",
  "governance.omitted.1.ref": "cg-18 (Teilungswert)",
  "governance.omitted.1.component":
    "Einheitlicher Teilungswert: Die Vorlage verwendet ein einziges d (Spalte resolucao) sowohl bei Nulllast (d₀) als auch bei Belastung (d_L), setzt also d₀ = d_L voraus. Bei einer Mehrteilungswaage ändert sich d_I mit der Last (Anmerkung der cg-18 zu Mehrteilungswaagen) – geben Sie für jeden Punkt das d seines Teilwägebereichs an.",
  "governance.workedExample.source":
    "EURAMET cg-18 v4.0, Anhang H1/A, Option 1, Last 99,9999 g; die vom Leitfaden gedruckten Stellen (Messabweichung, Beiträge, u(E), ν(eff), k und U(E)) und die übrigen angegebenen Zahlen werden mit der unabhängigen Referenz packages/method-templates/reference/independent-reference.py geprüft",
  "field.repetibilidade.label": "Prüfung der Wiederholbarkeit",
  "field.repetibilidade.column.carga.label": "Prüflast",
  "field.repetibilidade.column.leitura_1.label": "Ablesung 1",
  "field.repetibilidade.column.leitura_2.label": "Ablesung 2",
  "field.repetibilidade.column.leitura_3.label": "Ablesung 3",
  "field.repetibilidade.column.leitura_4.label": "Ablesung 4",
  "field.repetibilidade.column.leitura_5.label": "Ablesung 5",
  "field.excentricidade.label": "Prüfung der Ecklast",
  "field.excentricidade.column.posicao.label": "Position der Last",
  "field.excentricidade.column.indicacao.label":
    "Anzeige in der Position (I_Li)",
  "field.indicacao_centro.label": "Anzeige mit der Last in der Mitte (I_L1)",
  "field.carga_excentricidade.label": "Last der Ecklastprüfung (L_ecc)",
  "formula.media_repetibilidade.label":
    "Mittelwert der Wiederholbarkeitsprüfung",
  "formula.variancia.label": "Varianz einer Anzeige (s²)",
  "formula.desvio_padrao.label": "Standardabweichung einer Anzeige (s)",
  "formula.maior_variancia.label":
    "Größte Varianz der Wiederholbarkeitsprüfung (s²)",
  "formula.diferenca_excentricidade.label":
    "Differenz zur Anzeige in der Mitte (ΔI_ecc)",
  "formula.diferenca_excentricidade_abs.label":
    "Betrag der Differenz zur Anzeige in der Mitte",
  "formula.maior_diferenca_excentricidade.label":
    "Größte Ecklastdifferenz (|ΔI_ecc|max)",
  "certificate.section.2.paragraph.3":
    "Die angegebene Standardabweichung der Wiederholbarkeit bezieht sich auf eine einzelne Anzeige, und die größte von ihnen geht in die Unsicherheit jedes Punktes ein (EURAMET cg-18 §7.1.1.3, §8.3). Die Ecklast wird durch die Differenz ΔI_ecc der Anzeige in jeder Position zur Anzeige mit der Last in der Mitte und durch die größte dieser Differenzen angegeben, die proportional zur Last in die Unsicherheit eingeht (cg-18 §6.3, §7.1.1.4; DOQ-CGCRE-097 10.4.1).",
  "governance.omitted.2.ref": "cg-18 (Unsicherheit im Gebrauch)",
  "governance.omitted.2.component":
    "Unsicherheit eines Wägeergebnisses im Gebrauch: Sie ist kein Kalibrierergebnis. cg-18 lässt sie als dem Kalibrierschein beigefügte Information zu, „ohne Teil davon zu werden“, und sie hängt von Gebrauchsbedingungen ab, die die Kalibrierung nicht misst (Temperaturänderung am Aufstellort, Luftauftrieb der gewogenen Gegenstände, Abstand zwischen Justierungen, Betriebsart).",
  "governance.omitted.2.appliesWhen":
    "wenn der Kunde die Unsicherheit im Gebrauch verlangt; berechnen Sie sie mit den von ihm angegebenen Gebrauchsbedingungen",
};
