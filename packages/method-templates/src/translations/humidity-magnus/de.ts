import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Kalibrierung eines Hygrometers (rel. Feuchte) durch Vergleich in einer Klimakammer",
  description:
    "Kalibrierung von Hygrometern und Thermohygrometern in relativer Feuchte durch Vergleich in einer Klimakammer gegen ein Normalthermometer und ein Normal-Taupunkthygrometer, wie die Richtlinie DKD-R 5-8 (PTB/DKD, 2019) sie beschreibt und im Klimakammer-Beispiel ihres Anhangs A berechnet. Vier verknüpfte Modelle: die Gastemperatur in der Klimakammer, der Taupunkt in der Klimakammer, die Referenzfeuchte aus der Gleichung für den Sättigungsdampfdruck über Wasser in der ITS-90 (Hardy, 1998) und die Messabweichung der Anzeige E = angezeigte Feuchte − Referenzfeuchte. Jedes berücksichtigt Kalibrierschein, Auflösung, Interpolation und Drift seines Normals, Homogenität und Stabilität der Klimakammer und beim Kalibriergegenstand Auflösung, Hysterese, Wärmeableitung und Eigenerwärmung. Erweiterungsfaktor k nach Welch–Satterthwaite und Student-t bei 95,45 %. Entwurf, metrologische Prüfung ausstehend.",
  "field.pontos_umidade.label": "Feuchte-Kalibrierpunkte",
  "field.pontos_umidade.column.ur_nominal.label": "Punkt der relativen Feuchte",
  "field.pontos_umidade.column.temperatura.label":
    "Mittlere Temperatur des Normalthermometers",
  "field.pontos_umidade.column.s_temperatura.label":
    "Standardabweichung der Ablesungen des Normalthermometers",
  "field.pontos_umidade.column.n_temperatura.label":
    "Anzahl der Ablesungen des Normalthermometers",
  "field.pontos_umidade.column.correcao_termometro.label":
    "Korrektion aus dem Kalibrierschein des Normalthermometers",
  "field.pontos_umidade.column.incerteza_termometro.label":
    "Erweiterte Messunsicherheit aus dem Kalibrierschein des Normalthermometers (U)",
  "field.pontos_umidade.column.k_termometro.label":
    "Erweiterungsfaktor k aus dem Kalibrierschein des Normalthermometers",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Mittlerer Tau- (oder Reif-)punkt des Bezugs-Taupunkthygrometers",
  "field.pontos_umidade.column.s_orvalho.label":
    "Standardabweichung der Ablesungen des Taupunkthygrometers",
  "field.pontos_umidade.column.n_orvalho.label":
    "Anzahl der Ablesungen des Taupunkthygrometers",
  "field.pontos_umidade.column.correcao_espelho.label":
    "Korrektion aus dem Kalibrierschein des Taupunkthygrometers",
  "field.pontos_umidade.column.incerteza_espelho.label":
    "Erweiterte Messunsicherheit aus dem Kalibrierschein des Taupunkthygrometers (U)",
  "field.pontos_umidade.column.k_espelho.label":
    "Erweiterungsfaktor k aus dem Kalibrierschein des Taupunkthygrometers",
  "field.pontos_umidade.column.inomogeneidade_t.label":
    "Räumliche Inhomogenität der Temperatur in der Klimakammer (Halbbreite)",
  "field.pontos_umidade.column.instabilidade_t.label":
    "Zeitliche Instabilität der Temperatur in der Klimakammer (Halbbreite)",
  "field.pontos_umidade.column.radiacao.label":
    "Strahlungseinfluss auf die Temperatur (Halbbreite)",
  "field.pontos_umidade.column.inomogeneidade_td.label":
    "Räumliche Inhomogenität des Taupunkts in der Klimakammer (Halbbreite)",
  "field.pontos_umidade.column.instabilidade_td.label":
    "Zeitliche Instabilität des Taupunkts in der Klimakammer (Halbbreite)",
  "field.pontos_umidade.column.leitura_ur.label":
    "Mittlere angezeigte relative Feuchte",
  "field.pontos_umidade.column.s_ur.label":
    "Standardabweichung der Ablesungen des Messgeräts",
  "field.pontos_umidade.column.n_ur.label":
    "Anzahl der Ablesungen des Messgeräts",
  "field.pontos_umidade.column.histerese_ur.label":
    "Differenz zwischen absteigender und aufsteigender Anzeige (0 ohne Hysteresesequenz)",
  "field.resolucao_termometro.label": "Auflösung des Normalthermometers",
  "field.interpolacao_termometro.label":
    "Interpolation zwischen den Kalibrierpunkten des Normalthermometers (Halbbreite)",
  "field.deriva_termometro.label":
    "Drift des Normalthermometers seit der Kalibrierung (Halbbreite)",
  "field.conexao_termometro.label":
    "Anschlusstechnik des Normalthermometers (Halbbreite)",
  "field.termoeletrica_termometro.label":
    "Parasitäre Thermospannungen des Normalthermometers (Halbbreite)",
  "field.dissipacao_termometro.label":
    "Wärmeableitung des Normalthermometers (Halbbreite)",
  "field.autoaquecimento_termometro.label":
    "Eigenerwärmung des Normalthermometers (Halbbreite)",
  "field.histerese_termometro.label":
    "Hysterese des Normalthermometers (Halbbreite)",
  "field.resolucao_espelho.label": "Auflösung des Taupunkthygrometers",
  "field.interpolacao_espelho.label":
    "Interpolation zwischen den Kalibrierpunkten des Taupunkthygrometers (Halbbreite)",
  "field.deriva_espelho.label":
    "Drift des Taupunkthygrometers seit der Kalibrierung (Halbbreite)",
  "field.repetibilidade_espelho.label":
    "Wiederholbarkeit des Taupunkthygrometers (Halbbreite)",
  "field.coef_ambiente_espelho.label":
    "Abhängigkeit des gemessenen Taupunkts von der Umgebungstemperatur des Messkopfs",
  "field.faixa_ambiente_espelho.label":
    "Von der Kalibrierung des Messkopfs abgedeckter Umgebungstemperaturbereich (Halbbreite)",
  "field.perda_pressao.label":
    "Druckverlust in der Messgasleitung des Taupunkthygrometers",
  "field.incerteza_perda_pressao.label":
    "Unsicherheit des Druckverlusts (Halbbreite)",
  "field.sensibilidade_pressao.label":
    "Empfindlichkeit des Taupunkts gegenüber dem Druck am Spiegel",
  "field.resolucao_ur.label": "Auflösung der Feuchteanzeige des Messgeräts",
  "field.dissipacao_item.label":
    "Wärmeableitung des Sensors des Messgeräts (Halbbreite)",
  "field.autoaquecimento_item.label":
    "Eigenerwärmung des Sensors des Messgeräts (Halbbreite)",
  "field.aproximacao_formula.label":
    "Fehler der Dampfdruckgleichung und Rundung der berechneten rel. Feuchte (Halbbreite)",
  "formula.ur_referencia.label": "Referenzfeuchte",
  "model.temperatura_gas.label": "Gastemperatur in der Klimakammer (T_S)",
  "model.temperatura_gas.quantity.T_i.label":
    "Mittelwert der Ablesungen des Normalthermometers",
  "model.temperatura_gas.quantity.dT_cal.label":
    "Kalibrierung des Normalthermometers",
  "model.temperatura_gas.quantity.dT_res.label":
    "Auflösung des Normalthermometers",
  "model.temperatura_gas.quantity.dT_int.label":
    "Interpolation zwischen den Kalibrierpunkten",
  "model.temperatura_gas.quantity.dT_dri.label": "Drift des Normalthermometers",
  "model.temperatura_gas.quantity.dT_con.label": "Anschlusstechnik",
  "model.temperatura_gas.quantity.dT_thv.label": "Parasitäre Thermospannungen",
  "model.temperatura_gas.quantity.dT_htd.label":
    "Wärmeableitung des Normalthermometers",
  "model.temperatura_gas.quantity.dT_sht.label":
    "Eigenerwärmung des Normalthermometers",
  "model.temperatura_gas.quantity.dT_hys.label":
    "Hysterese des Normalthermometers",
  "model.temperatura_gas.quantity.dT_inho.label":
    "Räumliche Inhomogenität der Temperatur in der Klimakammer",
  "model.temperatura_gas.quantity.dT_rad.label": "Strahlungseinfluss",
  "model.temperatura_gas.quantity.dT_insta.label":
    "Zeitliche Instabilität der Temperatur in der Klimakammer",
  "model.ponto_orvalho_camara.label": "Taupunkt in der Klimakammer (T_d,S)",
  "model.ponto_orvalho_camara.quantity.Td_i.label":
    "Mittelwert der Ablesungen des Taupunkthygrometers",
  "model.ponto_orvalho_camara.quantity.dTd_cal.label":
    "Kalibrierung des Taupunkthygrometers",
  "model.ponto_orvalho_camara.quantity.dTd_res.label":
    "Auflösung des Taupunkthygrometers",
  "model.ponto_orvalho_camara.quantity.dTd_int.label":
    "Interpolation zwischen den Kalibrierpunkten",
  "model.ponto_orvalho_camara.quantity.dTd_dri.label":
    "Drift des Taupunkthygrometers",
  "model.ponto_orvalho_camara.quantity.dTd_rep.label":
    "Wiederholbarkeit des Taupunkthygrometers",
  "model.ponto_orvalho_camara.quantity.c_amb.label":
    "Abhängigkeit von der Umgebungstemperatur des Messkopfs",
  "model.ponto_orvalho_camara.quantity.dT_amb.label":
    "Umgebungstemperatur des Messkopfs",
  "model.ponto_orvalho_camara.quantity.c_p.label":
    "Empfindlichkeit des Taupunkts gegenüber dem Druck",
  "model.ponto_orvalho_camara.quantity.dp_linha.label":
    "Druckverlust in der Messgasleitung",
  "model.ponto_orvalho_camara.quantity.dTd_inho.label":
    "Räumliche Inhomogenität des Taupunkts in der Klimakammer",
  "model.ponto_orvalho_camara.quantity.dTd_inst.label":
    "Zeitliche Instabilität des Taupunkts in der Klimakammer",
  "model.ur_camara.label": "Referenzfeuchte in der Klimakammer (U_w,S)",
  "model.ur_camara.quantity.T_S.label": "Gastemperatur in der Klimakammer",
  "model.ur_camara.quantity.Td_S.label": "Taupunkt in der Klimakammer",
  "model.ur_camara.quantity.dU_formula.label":
    "Dampfdruckgleichung und Rundung",
  "model.erro_ur.label": "Messabweichung der Feuchteanzeige (E)",
  "model.erro_ur.quantity.U_i.label": "Mittelwert der Anzeigen des Messgeräts",
  "model.erro_ur.quantity.dU_res.label": "Auflösung der Anzeige des Messgeräts",
  "model.erro_ur.quantity.dU_hys.label": "Hysterese des Messgeräts",
  "model.erro_ur.quantity.dT_htd_x.label":
    "Wärmeableitung des Sensors des Messgeräts",
  "model.erro_ur.quantity.dT_sht_x.label":
    "Eigenerwärmung des Sensors des Messgeräts",
  "model.erro_ur.quantity.T_S.label": "Gastemperatur in der Klimakammer",
  "model.erro_ur.quantity.Td_S.label": "Taupunkt in der Klimakammer",
  "model.erro_ur.quantity.dU_formula.label": "Dampfdruckgleichung und Rundung",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Das Messgerät wird durch Vergleich in einer Klimakammer zusammen mit einem Normalthermometer und einem Normal-Taupunkthygrometer nach der Richtlinie DKD-R 5-8 kalibriert. Die Referenzfeuchte wird aus der Gastemperatur und dem Taupunkt in der Klimakammer berechnet, korrigiert nach den Kalibrierscheinen der Normale und beim Taupunkt um den Druckverlust in der Messgasleitung, mit der Gleichung für den Sättigungsdampfdruck über Wasser in der ITS-90 (Hardy, 1998): rF = 100 · e_w(T_d) / e_w(T). Die Messabweichung der Anzeige ist E = angezeigte Feuchte − Referenzfeuchte. Unter einem Taupunkt von 0 °C kann der Spiegel Tau oder Reif tragen; der Bediener gibt an, welches, und der Dampfdruck im Zähler ist der nach Hardy über Wasser oder über Eis, e_i(T_f), je nach dieser Schicht (DKD-R 5-8, 5.3.3); die relative Feuchte bezieht sich auf die Sättigung über Wasser.",
  "certificate.section.1.title": "BEZEICHNUNGEN",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Sättigungsdampfdruck über Wasser (Hardy, 1998, ITS-90).",
  "certificate.section.1.item.1.term": "T",
  "certificate.section.1.item.1.definition":
    "Gastemperatur in der Klimakammer.",
  "certificate.section.1.item.2.term": "T_d",
  "certificate.section.1.item.2.definition": "Taupunkt in der Klimakammer.",
  "certificate.section.1.item.3.term": "E",
  "certificate.section.1.item.3.definition":
    "Messabweichung der Feuchteanzeige (angezeigt − Referenz).",
  "certificate.section.1.item.4.term": "U",
  "certificate.section.1.item.4.definition":
    "Erweiterte Messunsicherheit (U = k·u_c), mit dem zusammen mit dem Ergebnis angegebenen k.",
  "certificate.section.2.title": "MESSUNSICHERHEIT",
  "certificate.section.2.paragraph.0":
    "Die kombinierte Standardunsicherheit wurde nach der Richtlinie DKD-R 5-8 und EA-4/02 bestimmt, indem die Unsicherheiten der Gastemperatur und des Taupunkts in der Klimakammer (Mittelwert der Ablesungen der Normale, Kalibrierscheine, Auflösung, Interpolation, Drift und weitere Einflüsse der Normale, räumliche Homogenität und zeitliche Stabilität der Klimakammer, Strahlung, Umgebungsabhängigkeit und Druckverlust des Taupunkthygrometers) über die Feuchtegleichung fortgepflanzt und die Unsicherheit der Dampfdruckgleichung sowie die Beiträge des Messgeräts (Mittelwert der Ablesungen, Auflösung, Hysterese, Wärmeableitung und Eigenerwärmung) addiert wurden.",
  "certificate.section.2.paragraph.1":
    "Die erweiterte Messunsicherheit ist U = k·u_c; der Erweiterungsfaktor k wird aus den effektiven Freiheitsgraden (Welch–Satterthwaite) und der Student-t-Verteilung für eine Überdeckungswahrscheinlichkeit von etwa 95,45 % bestimmt (EA-4/02 Anhang E). Bei vielen Ablesungen ist k gleich 2,00, der Faktor, den DKD-R 5-8 verwendet; bei wenigen Ablesungen steigt k, wie die Richtlinie es für zehn Ablesungen oder weniger verlangt.",
  "certificate.section.2.paragraph.2":
    "Die Hysterese des Messgeräts geht nur ein, wenn die Kalibriersequenz sie untersucht (auf- und absteigende Punkte); die verwendete Sequenz ist die im Kalibrierschein angegebene.",
  "certificate.section.3.item.0":
    "Die Ergebnisse beziehen sich ausschließlich auf das kalibrierte Messgerät zum Zeitpunkt der Kalibrierung.",
  "certificate.section.3.item.1":
    "Dieser Kalibrierschein gilt nicht für Zwecke des gesetzlichen Messwesens.",
  "scenario.camara_80ur_dkd_r_5_8.label":
    "DKD-R 5-8, Anhang A, Klimakammer: 80 %rh bei 20 °C, 60 Ablesungen jedes Geräts",
  "scenario.camara_80ur_tres_leituras.label":
    "Derselbe Punkt mit drei Ablesungen des Messgeräts und einer Standardabweichung von 1,2 %rh: k stammt aus der t-Verteilung",
  "governance.summary":
    "Kalibrierung eines Hygrometers in relativer Feuchte durch Vergleich in einer Klimakammer gegen Normalthermometer und Normal-Taupunkthygrometer, wie die Richtlinie DKD-R 5-8 sie beschreibt; das Budget reproduziert das Klimakammer-Beispiel ihres Anhangs A. Die Orientierung der Cgcre für Temperatur und Feuchte (DOQ-CGCRE-009) verlangt eine Klimakammer oder einen Feuchtegenerator und enthält kein Feuchtebeispiel. ENTWURF, metrologische Prüfung ausstehend.",
  "governance.measurand":
    "E = angezeigte Feuchte − Referenzfeuchte; Referenzfeuchte = 100·e_w(T_d,S)/e_w(T_S), mit T_S und T_d,S Gastemperatur und Taupunkt in der Klimakammer (DKD-R 5-8)",
  "governance.source.0.section":
    "Anhang A, Kalibrierung in einer Klimakammer (Tabellen 4 bis 7); Kalibriereinrichtung; elektronische Kalibriergegenstände; Kalibriersequenzen",
  "governance.source.0.title": "DKD-R 5-8",
  "governance.source.0.edition":
    "10/2019, Revision 0 (PTB, DOI 10.7795/550.20190214EN)",
  "governance.source.1.section":
    "Hygrometer in Klimakammer oder Feuchtegenerator kalibriert; Kondensationshygrometer als Referenz; Bewertung von Verteilung und Stabilität der Kammer",
  "governance.source.1.title": "DOQ-CGCRE-009",
  "governance.source.1.edition": "Revision 07 (Apr. 2020)",
  "governance.source.2.section":
    "Sättigungsdampfdruck über Wasser, ITS-90-Koeffizienten g0 bis g7",
  "governance.source.2.title":
    "Hardy, ITS-90 formulations for vapor pressure, frostpoint temperature, dewpoint temperature, and enhancement factors in the range −100 to +100 °C",
  "governance.source.2.edition":
    "Third International Symposium on Humidity & Moisture, 1998",
  "governance.source.3.section": "Anhang E (Gl. E.1 + Tabelle E.1)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "DKD-R 5-8, Anhang A (Modell)",
  "governance.conformance.0.note":
    "Die Richtlinie rechnet in vier Schritten, jeder mit eigenem Budget: die Gastemperatur in der Klimakammer (Tabelle 4), der Taupunkt in der Klimakammer (Tabelle 5), die daraus berechnete Referenzfeuchte (Tabelle 6) und die Messabweichung des Messgeräts (Tabelle 7). Die Methode hat ein Messmodell je Schritt, und die beiden letzten lesen die vorhergehenden: der Rechenkern wertet sie gemeinsam mit den Kovarianzen aus, sodass die Unsicherheit der Abweichung die Fortpflanzung aller Grundbeiträge ist.",
  "governance.conformance.1.ref": "DKD-R 5-8 (Klimakammer)",
  "governance.conformance.1.note":
    "Räumliche Homogenität und zeitliche Stabilität der Klimakammer gehen für Temperatur und Taupunkt getrennt ein, jeweils rechteckverteilt mit der größten Differenz zum Referenzmesspunkt im Kalibriervolumen und der größten Schwankung über 30 min im eingeschwungenen Zustand; die Strahlung geht über die Differenz zwischen Thermometern unterschiedlicher Emissivität ein. Es sind Werte aus der Charakterisierung der Kammer, je Punkt.",
  "governance.conformance.2.ref": "DKD-R 5-8 (Normale)",
  "governance.conformance.2.note":
    "Normalthermometer: Mittelwert der Ablesungen (Typ A), Kalibrierschein (Korrektion und U/k), Auflösung, Interpolation zwischen Kalibrierpunkten, Drift, Anschlusstechnik, Thermospannungen, Wärmeableitung, Eigenerwärmung und Hysterese. Taupunkthygrometer: Mittelwert, Kalibrierschein, Auflösung, Interpolation, Drift, Wiederholbarkeit, Abhängigkeit von der Umgebungstemperatur des Messkopfs und Druckverlust in der Messgasleitung, korrigiert und mit seiner Unsicherheit.",
  "governance.conformance.3.ref":
    "DKD-R 5-8 und Hardy (1998) (Feuchtegleichung)",
  "governance.conformance.3.note":
    "Die Referenzfeuchte ist 100·e_w(T_d)/e_w(T), mit der Gleichung von Wexler für den Sättigungsdampfdruck über Wasser und den ITS-90-Koeffizienten von Hardy (1998). Damit ergibt das Beispiel der Richtlinie 79,28 %rh, wie Tabelle 6 angibt; die Magnus-Formel, die die Methode verwendete, ergab 79,31 %rh. Der Enhancement-Faktor kürzt sich im Verhältnis bei gleichem Druck heraus (die Richtlinie vernachlässigt ihn aus demselben Grund). Die Unsicherheit der Gleichung und die Rundung der berechneten Feuchte gehen als ein rechteckverteilter Term ein, 0,1 %rh im Beispiel der Richtlinie. Die Empfindlichkeiten sind die Ableitungen der Gleichung am Punkt: 4,91 und 5,06 %rh/K bei 19,94 °C, wo die Richtlinie für die Temperatur 4,92 %rh/K angibt, bei 20 °C genommen; die Beiträge (0,66 und 0,42 %rh) sind die der Richtlinie.",
  "governance.conformance.4.ref": "DKD-R 5-8 (korrelierte Temperaturen)",
  "governance.conformance.4.note":
    "In der Methode stammen Gastemperatur und Taupunkt aus zwei unabhängigen Geräten, wie in der Richtlinie. Geht dasselbe Thermometer oder dieselbe Kalibrierung in beide Messungen ein, ist der gemeinsame Term eine Größe, die beide Modelle teilen (der Modelleditor erlaubt, sie als geteilt zu deklarieren), und die Kovarianz der beiden Temperaturen geht in die Referenzfeuchte ein.",
  "governance.conformance.5.ref": "DKD-R 5-8 (Messgerät)",
  "governance.conformance.5.note":
    "Vom Messgerät gehen ein: der Mittelwert der Ablesungen (Typ A, mit der Anzahl der Ablesungen), die Auflösung, die Hysterese (Halbbreite gleich der halben Differenz zwischen absteigender und aufsteigender Anzeige, wenn die Sequenz sie untersucht; null bei Sequenzen, die sie nicht untersuchen), die Wärmeableitung und die Eigenerwärmung des Sensors, beide über die Empfindlichkeit der Feuchte gegenüber der Temperatur fortgepflanzt.",
  "governance.conformance.6.ref": "DKD-R 5-8 und EA-4/02 (Erweiterungsfaktor)",
  "governance.conformance.6.note":
    "Die Richtlinie nimmt k = 2 bei 60 Ablesungen jedes Geräts und sagt, dass bei zehn Ablesungen oder weniger ein Faktor aus der t-Verteilung nötig sein kann. Mit den Ablesungen als Daten gilt ein festes k = 2 bei wenigen Ablesungen nicht mehr (EA-4/02); die Methode deklariert die Wahrscheinlichkeit von 95,45 % und die abgeschnittene Regel, und k stammt aus der t-Verteilung bei den effektiven Freiheitsgraden: 2,00 im Beispiel der Richtlinie, größer bei drei Ablesungen.",
  "governance.conformance.7.ref":
    "EA-4/02 und NIT-DICLA-021 (Freiheitsgrade von k)",
  "governance.conformance.7.note":
    "Erklärte Regel für die Freiheitsgrade des Erweiterungsfaktors: abgeschnitten. Der Faktor k der t-Verteilung wird bei den effektiven Freiheitsgraden genommen, abgeschnitten auf die nächstkleinere ganze Zahl, wie EA-4/02 und NIT-DICLA-021 es für das Ablesen ihrer Tabelle der Erweiterungsfaktoren vorschreiben und der GUM es zulässt; das Zertifikat druckt diese ganze Zahl. Diese Methode ist für Laboratorien geschrieben, die nach den Regeln der EA oder der Cgcre akkreditiert sind; außerhalb davon lässt der GUM auch die gebrochene Regel zu, die das Laboratorium in der Methode erklären kann.",
  "governance.verificar.0.ref": "DKD-R 5-8 (Klimakammer)",
  "governance.verificar.0.item":
    "Je Punkt einzugebende WERTE: räumliche Inhomogenität und zeitliche Instabilität von Temperatur und Taupunkt sowie Strahlungseinfluss aus der Charakterisierung der Kammer im Kalibriervolumen. Verwenden Sie nicht die Werte des Beispiels.",
  "governance.verificar.1.ref": "DKD-R 5-8 (Normale)",
  "governance.verificar.1.item":
    "Korrektionen und erweiterte Messunsicherheiten der Normale stammen aus ihren Kalibrierscheinen am Punkt; die Terme für Auflösung, Interpolation, Drift und weitere Einflüsse der Normale stammen aus Historie und Untersuchungen des Labors.",
  "governance.verificar.2.ref": "DKD-R 5-8 (Messgerät)",
  "governance.verificar.2.item":
    "Eigenerwärmung und Wärmeableitung des Sensors: bestimmen Sie sie wie in der Richtlinie beschrieben (Ablesungen direkt nach dem Einschalten und nach 30 min oder bei unterschiedlichen Strömungsgeschwindigkeiten; schrittweises Herausziehen des Sensors). Mit Sensor und 1 m Kabel in der Kammer kann die Wärmeableitung null sein.",
  "governance.verificar.3.ref": "DKD-R 5-8 (Sequenzen)",
  "governance.verificar.3.item":
    "Hysterese: geben Sie die Differenz zwischen absteigender und aufsteigender Anzeige ein, wenn die Sequenz sie untersucht; mit dem Mittelwert beider Richtungen als Anzeige geht die Hälfte dieser Differenz als rechteckige Halbbreite ein. Bei Sequenzen ohne Rückweg geben Sie 0 ein und nennen die Sequenz im Kalibrierschein.",
  "governance.verificar.4.ref": "Hardy (1998)",
  "governance.verificar.4.item":
    "Mit dem Spiegel zwischen −36 °C und 0 °C kann er Tau (unterkühltes Wasser) oder Reif (Eis) tragen: Geben Sie die Schicht an (1 oder 2), und die Referenzfeuchte verwendet entsprechend die Gleichung nach Hardy über Wasser oder über Eis, stets bezogen auf die Sättigung über Wasser. Stellen Sie die Phase auf dem Spiegel sicher (etwa indem Sie ihn unter −36 °C kühlen und danach nicht über 0 °C steigen lassen) oder nehmen Sie den möglichen Fehler ins Budget auf.",
  "governance.verificar.5.item":
    "Das Feld procedureCode verwendet einen Gedankenstrich (—) als Platzhalter; legen Sie die Verfahrenskennung des Labors im Inhalt des Kalibrierscheins fest.",
  "governance.omitted.0.appliesWhen":
    "Taupunkt zwischen −36 °C und 0 °C ohne Verfahren, das die Phase sicherstellt",
  "governance.omitted.0.ref": "DKD-R 5-8 (Tau oder Reif)",
  "governance.omitted.0.component":
    "Möglicher Fehler der Gleichung, wenn die Phase auf dem Spiegel nicht sichergestellt werden kann",
  "governance.omitted.1.appliesWhen":
    "Kalibrierung außerhalb einer Klimakammer mit Thermometer und Taupunkthygrometer",
  "governance.omitted.1.ref": "DKD-R 5-8 (Feuchtegenerator)",
  "governance.omitted.1.component":
    "Referenz durch einen Zweidruck- oder Mischgasgenerator oder durch Feuchte-Gebrauchsnormale, mit den jeweils eigenen Termen (Anhang A, zweites und drittes Beispiel)",
  "governance.omitted.2.appliesWhen":
    "unterschiedliche Drücke am Spiegel und in der Kammer über den korrigierten Druckverlust hinaus",
  "governance.omitted.2.ref": "DKD-R 5-8 (Absolutdruck)",
  "governance.omitted.2.component":
    "Absolutdruck in den Enhancement-Faktoren, den die Richtlinie wegen der sehr kleinen Empfindlichkeiten vernachlässigt",
  "governance.omitted.3.appliesWhen":
    "Messgerät über den Analogausgang abgelesen",
  "governance.omitted.3.ref": "DKD-R 5-8 (Analogsignale)",
  "governance.omitted.3.component":
    "Multimeter und Skalierung eines Messgeräts mit Analogausgang (4 mA bis 20 mA, 0 V bis 10 V)",
  "governance.workedExample.source":
    "DKD-R 5-8 (10/2019), Anhang A, Kalibrierung in einer Klimakammer bei 80 %rh und 20 °C, Tabellen 4 bis 7; die Ziffern, die die Richtlinie angibt (Temperatur, Taupunkt, Referenzfeuchte, ihre Unsicherheiten, die Abweichung, u und U), werden mit der unabhängigen Referenz packages/method-templates/reference/independent-reference.py geprüft",
  "field.camada_espelho.label":
    "Schicht auf dem Spiegel an Punkten unter 0 °C (0 = nicht angegeben; 1 = Tau, Wasser; 2 = Reif, Eis)",
  "formula.geada_ponto.label":
    "Reif auf dem Spiegel an diesem Punkt (1 = Reif, 0 = Tau)",
  "formula.orvalho_corrigido.label":
    "Taupunkt, korrigiert um Spiegel und Druckverlust",
  "formula.temperatura_corrigida.label":
    "Gastemperatur, korrigiert nach dem Kalibrierschein",
  "model.ur_camara.quantity.G.label": "Reif auf dem Spiegel (1) oder Tau (0)",
  "model.erro_ur.quantity.G.label": "Reif auf dem Spiegel (1) oder Tau (0)",
  "validation.camada_informada.message":
    "Es gibt einen Taupunkt unter 0 °C: Geben Sie an, ob der Spiegel Tau, Wasser (1), oder Reif, Eis (2), trug. Jede Phase hat ihre eigene Dampfdruckgleichung, und die falsche verschiebt die Referenzfeuchte um einige Prozent.",
  "validation.camada_valida.message":
    "Die Schicht auf dem Spiegel ist 1 (Tau, Wasser) oder 2 (Reif, Eis).",
};
