import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Kalibrierung von Thermohygrometern (relative Feuchte) über die Messabweichung der Anzeige",
  description:
    "Kalibrierung von Thermohygrometern bei relativer Feuchte durch Vergleich mit einer Taupunktreferenz. Die relative Feuchte als Referenz wird mit UR = 100·e_w(t_d)/e_w(t) nach der Magnus-Formel berechnet (WMO CIMO Anhang 4.B, über Wasser, gültig von −45 bis 60 °C); die Messabweichung der Anzeige ist E = angezeigte relative Feuchte − relative Feuchte der Referenz. Die kombinierte Standardunsicherheit wird vom GUM-Rechenkern über die exp()-Terme fortgepflanzt (EA-4/02) und enthält einen Näherungsterm der Magnus-Formel selbst (rechteckverteilte Abweichungsgrenze). Der Erweiterungsfaktor ist k = 2: Da alle Eingangsgrößen nach Typ B ermittelt sind, ist ν_eff = ∞ (EA-4/02 Anhang E), und Tabelle E.1 ergibt k = 2,00. Entwurf, metrologische Prüfung ausstehend.",
  "field.pontos_umidade.label": "Kalibrierpunkte der Feuchte",
  "field.pontos_umidade.column.temperatura.label": "Lufttemperatur (t)",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Taupunkttemperatur der Referenz (t_d)",
  "field.pontos_umidade.column.leitura_ur.label": "Angezeigte relative Feuchte",
  "formula.es_t.label": "Sättigungsdampfdruck bei Lufttemperatur (e_w(t))",
  "formula.es_td.label": "Dampfdruck bei Taupunkttemperatur (e_w(t_d))",
  "formula.ur_referencia.label": "Relative Feuchte der Referenz",
  "model.erro_ur.label": "Messabweichung der Anzeige der relativen Feuchte (E)",
  "certificate.section.0.title": "METHODE",
  "certificate.section.0.paragraph.0":
    "Die relative Feuchte der Referenz (UR) wird aus Taupunkt- und Lufttemperatur mit der Magnus-Formel berechnet (WMO CIMO Anhang 4.B): UR = 100·e_w(t_d)/e_w(t), mit e_w(T) = 6,112·exp(17,62·T/(243,12+T)) hPa. Die Messabweichung der Anzeige ist E = angezeigte UR − UR der Referenz. Die Formel über Wasser gilt von −45 bis 60 °C (WMO Anhang 4.B); unter 0 °C gilt der Koeffizientensatz über Eis, der außerhalb des Anwendungsbereichs dieser Methode liegt.",
  "certificate.section.1.title": "BEZEICHNUNGEN",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Sättigungsdampfdruck über Wasser (Magnus, WMO Anhang 4.B, gültig von −45 bis 60 °C).",
  "certificate.section.1.item.1.term": "t_d",
  "certificate.section.1.item.1.definition": "Taupunkttemperatur der Referenz.",
  "certificate.section.1.item.2.term": "E",
  "certificate.section.1.item.2.definition":
    "Messabweichung der Anzeige der relativen Feuchte (angezeigt − Referenz).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Erweiterte Messunsicherheit (U = k·u_c, k = 2).",
  "certificate.section.1.item.4.term": "k",
  "certificate.section.1.item.4.definition":
    "Erweiterungsfaktor gleich 2 (alle Eingangsgrößen nach Typ B, ν_eff = ∞; EA-4/02 §5.1, Anhang E, Tabelle E.1).",
  "certificate.section.2.title": "MESSUNSICHERHEIT",
  "certificate.section.2.paragraph.0":
    "Die kombinierte Standardunsicherheit wird nach EA-4/02 aus den Unsicherheiten der Eingangsgrößen (angezeigte relative Feuchte, Temperatur, Taupunkt) über die exp()-Terme der Magnus-Formel fortgepflanzt und um die Näherungsunsicherheit der Formel selbst ergänzt (Abweichungsgrenze, als Rechteckverteilung modelliert).",
  "certificate.section.2.paragraph.1":
    "Die erweiterte Messunsicherheit ist U = k·u_c mit k = 2. Da alle Eingangsgrößen nach Typ B ermittelt sind, sind die effektiven Freiheitsgrade unendlich (EA-4/02 Anhang E), und Tabelle E.1 ergibt k = 2,00 – eine Bedingung, die mit §5.1 vereinbar ist (Normalverteilung und zuverlässige Unsicherheit).",
  "certificate.section.3.item.0":
    "Die Ergebnisse beziehen sich ausschließlich auf das kalibrierte Messgerät zum Zeitpunkt der Kalibrierung.",
  "certificate.section.3.item.1":
    "Dieser Kalibrierschein gilt nicht für Zwecke des gesetzlichen Messwesens.",
  "scenario.ponto_23C_orvalho12C.label":
    "Punkt: Luft 23 °C, Taupunkt 12 °C, angezeigt 50,5 %RH (im Gültigkeitsbereich, −45…60 °C)",
  "scenario.envelope_90C.label":
    "Grenzfall (AUSSERHALB DES GÜLTIGKEITSBEREICHS −45…60 °C): Luft 90 °C, Taupunkt 85 °C – nur numerischer Test des Rechenkerns",
  "governance.summary":
    "Kalibrierung von Thermohygrometern (relative Feuchte) über die Messabweichung der Anzeige gegen eine Taupunktreferenz, mit der Magnus-Formel für den Sättigungsdampfdruck (gültig von −45 bis 60 °C über Wasser). Die Standardunsicherheit wird über die exp()-Terme des GUM-Rechenkerns fortgepflanzt (ohne von Hand abgeleitete Sensitivitätskoeffizienten) und enthält einen Näherungsterm der Formel selbst. Der Faktor k = 2 ist FESTGELEGT: Alle Eingangsgrößen sind nach Typ B ermittelt, daher ν_eff = ∞, und Tabelle E.1 der EA-4/02 ergibt k = 2,00. ENTWURF, metrologische Prüfung ausstehend.",
  "governance.measurand":
    "E = UR_ind − UR_ref; UR_ref = 100·e_w(t_d)/e_w(t) nach Magnus (WMO CIMO Anhang 4.B, über Wasser, −45 bis 60 °C)",
  "governance.source.0.section":
    "Anhang 4.B – Sättigungsdampfdruck über Wasser e_w(t) = 6.112·exp(17.62·t/(243.12 + t)) hPa, gültig von −45 bis 60 °C; RH = 100·e'_w(p,t_d)/e'_w(p,t)",
  "governance.source.0.title": "WMO No. 8 (CIMO-Leitfaden)",
  "governance.source.0.edition": "Ausgabe 2018 (Bd. I)",
  "governance.source.1.section":
    "offizielle Seite des Leitfadens (Zugang zu Bänden/Kapiteln)",
  "governance.source.1.title": "WMO No. 8 (CIMO-Leitfaden) – Programmseite",
  "governance.source.1.edition": "WMO/CIMO",
  "governance.source.2.section":
    "größte relative Abweichung von 0,597 % des Satzes 6.112/17.62/243.12 über Wasser (−40 bis 50 °C) – Quelle des Näherungsterms, NICHT die WMO",
  "governance.source.2.title":
    "Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601",
  "governance.source.2.edition": "Tabelle III (Satz SA90)",
  "governance.source.3.section":
    "k=2 für normalverteilte und zuverlässige Unsicherheit + Anhang E (Typ B ⇒ ν=∞) + Tabelle E.1 (ν=∞ ⇒ k=2,00)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "WMO No. 8 Anhang 4.B",
  "governance.conformance.0.note":
    "Modell: UR_ref = 100·e_w(t_d)/e_w(t) (tatsächlicher Dampfdruck bei der Taupunkttemperatur der Referenz t_d im Verhältnis zur Sättigung bei der Lufttemperatur t); E = UR_ind − UR_ref. Der Vorfaktor 6,112 hPa und der Enhancement-Faktor f(p) kürzen sich im Verhältnis heraus.",
  "governance.conformance.1.ref": "WMO No. 8 Anhang 4.B",
  "governance.conformance.1.note":
    "Gültigkeitsbereich: Die Formel über Wasser gilt von −45 bis 60 °C (reine Phase). Unter 0 °C gibt es einen eigenen Satz über Eis (6,112·exp(22,46·t/(272,62 + t)), von −65 bis 0 °C), der hier nicht modelliert ist.",
  "governance.conformance.2.ref": "Alduchov & Eskridge (1996) Tabelle III",
  "governance.conformance.2.note":
    "Der Satz 6,112/17,62/243,12 ist der von Sonntag-1990 (SA90); seine größte relative Abweichung beträgt 0,597 % über −40 bis 50 °C (ungünstigster Fall bei etwa −35 °C). Es ist eine GRENZE der Abweichung, modelliert als rechteckförmige Halbweite a = 0,597 % ⇒ u = a/√3 (ν = ∞) bezogen auf die relative Feuchte der Referenz. Dieser Wert steht NICHT im Anhang der WMO.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Anhang E + Tabelle E.1",
  "governance.conformance.3.note":
    "Erweiterungsfaktor FESTGELEGT: Da keine Eingangsgröße nach Typ A aus wenigen Beobachtungen ermittelt ist, hält die EA-4/02 den Schätzwert für ausreichend zuverlässig; da alle nach Typ B ermittelt sind, ist ν_eff = ∞ (Anhang E), und Tabelle E.1 ergibt k = 2,00, vereinbar mit dem k = 2, das die EA-4/02 für normalverteilte und zuverlässige Unsicherheit zulässt. Daher ist k im Modell auf 2 festgelegt.",
  "governance.conformance.4.ref": "EA-4/02 M:2022",
  "governance.conformance.4.note":
    "Die Standardunsicherheit wird von den Eingangsgrößen (angezeigte relative Feuchte, Temperatur, Taupunkt) über die exp()-Terme der Magnus-Formel fortgepflanzt und um den Näherungsterm ergänzt; die erweiterte Messunsicherheit ist U = k·u_c (symbolische Sensitivitäten, ohne von Hand abgeleitete Koeffizienten).",
  "governance.verificar.0.ref": "Alduchov & Eskridge (1996) Tabelle III",
  "governance.verificar.0.item":
    "Zu bestätigender WERT: die Halbweite des Näherungsterms der Magnus-Formel (c_aprox). Standardwert 0,597 % (größte Grenze von −40 bis 50 °C, Satz SA90), rechteckverteilt ⇒ u = a/√3, ν = ∞. An typischen Einsatzpunkten ist die Abweichung kleiner als dieser ungünstigste Fall – der Metrologe kann einen kleineren Wert begründen. Zugeschrieben Alduchov & Eskridge, NICHT der WMO.",
  "governance.verificar.1.ref": "WMO No. 8 Anhang 4.B",
  "governance.verificar.1.item":
    "Die Magnus-Koeffizienten (6,112 hPa, 17,62, 243,12 °C) stimmen EXAKT mit dem Satz über Wasser aus Anhang 4.B überein – sie dürfen nicht geändert werden.",
  "governance.verificar.2.ref": "WMO No. 8 Anhang 4.B",
  "governance.verificar.2.item":
    "Gültigkeitsbereich: Diese Methode deckt nur die Phase über Wasser von −45 bis 60 °C ab. Unter 0 °C gilt der Satz über Eis (außerhalb des Anwendungsbereichs). Halten Sie die Kalibrierpunkte innerhalb von −45 bis 60 °C.",
  "governance.verificar.3.item":
    "Die Standardunsicherheiten der Eingangsgrößen sind vorläufige repräsentative Werte (legen Sie sie anhand der Kalibrierscheine des Taupunktspiegel-Hygrometers / Thermometers / der Auflösung des Geräts fest).",
  "governance.verificar.4.ref": "EA-4/02 M:2022 Anhang E",
  "governance.verificar.4.item":
    "k = 2 ist festgelegt (alle Eingangsgrößen nach Typ B ⇒ ν_eff = ∞ ⇒ Tabelle E.1 ergibt 2,00), nicht angenommen. Kommt künftig ein Term nach Typ A aus wenigen Beobachtungen hinzu (z. B. eine Spalte mit wiederholten Ablesungen), entfernen Sie den festen coverageFactor, damit der Rechenkern k über die Student-t-Verteilung (ν_eff) ableitet.",
  "governance.verificar.5.item":
    "Annahme t_d ≈ t_água; kein Term für einen Temperaturgradienten zwischen Sensor und Referenz.",
  "governance.verificar.6.item":
    "Auflösung und Kurzzeitinstabilität der Ablesung des Geräts.",
  "governance.verificar.7.item":
    "Standardunsicherheit des Referenzthermometers.",
  "governance.verificar.8.item":
    "Standardunsicherheit des Taupunktspiegel-Hygrometers der Referenz.",
  "governance.verificar.9.item":
    "Das Feld procedureCode verwendet einen Gedankenstrich (—) als Platzhalter; legen Sie die Verfahrenskennung des Labors im Inhalt des Kalibrierscheins fest.",
  "governance.omitted.0.appliesWhen": "Temperatur unter 0 °C",
  "governance.omitted.0.ref": "WMO No. 8 Anhang 4.B",
  "governance.omitted.0.component":
    "Magnus-Koeffizienten über Eis (anderer Koeffizientensatz)",
  "governance.omitted.1.appliesWhen":
    "relevanter Temperaturgradient zwischen Sensor und Referenz",
  "governance.omitted.1.ref": "WMO No. 8 Anhang 4.B",
  "governance.omitted.1.component":
    "Term für den Temperaturgradienten (Annahme t_d ≈ t_água)",
  "governance.workedExample.source":
    "Unabhängig nachgerechnet: packages/method-templates/reference/independent-reference.py (exakte Brüche und mpmath, ohne Produktcode) aus den Formeln und Eingaben des Beispiels; der Test prüft jede angegebene Zahl daran",
};
