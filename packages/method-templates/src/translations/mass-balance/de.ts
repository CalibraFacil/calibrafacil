import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Rückgeführte Kalibrierung von Waagen",
  description:
    "Beispielmethode, abgeleitet aus dem Arbeitsblatt eines Pilotlabors für die rückgeführte Kalibrierung von Waagen, mit der Anzeige vor und nach der Justierung, Wiederholpräzision, Exzentrizität, der Zusammenstellung der Gewichtstücke und einem Messunsicherheitsbudget nach EURAMET cg-18 v4.0 und DOQ-CGCRE-097: Auflösung bei Nulllast und bei Last, Wiederholpräzision, Messunsicherheit der Gewichtstücke (arithmetische Summe von U/k jedes Gewichtstücks, die Gewichtstücke gelten als korreliert), Drift (arithmetische Summe), Luftauftrieb und eine zur Last proportionale Exzentrizität. Die Umgebungsbedingungen werden im Ablauf der Durchführung erfasst und in der Kalibrierung festgeschrieben. Der Erweiterungsfaktor wird bei den effektiven Freiheitsgraden genommen, abgeschnitten auf die ganze Zahl darunter, wie EA-4/02 und NIT-DICLA-021 es vorschreiben (die Methode ist für Laboratorien geschrieben, die nach den Regeln der EA oder der Cgcre akkreditiert sind); wenn ein rechteckiger Beitrag dominiert und der Faktor dieser Verteilung die angegebene Wahrscheinlichkeit auf 0,5 Prozentpunkte genau überdeckt, ist es dieser Faktor. Die Wiederholbarkeit jedes Punktes stammt aus der Wiederholbarkeitsprüfung. Der Luftauftrieb geht rechteckverteilt mit gegebener Halbbreite ein (die Form der Auftriebsgleichungen der cg-18), nicht als normalverteilte Standardunsicherheit wie in der Vorlage für Wägeinstrumente: wenn er dominiert und die übrigen Beiträge zusammen höchstens das 0,114-Fache davon ergeben, ist k 1,65 statt etwa 2,00, und U ist um etwa 17 % kleiner (im 150-g-Beispiel der cg-18: 0,00221 g gegenüber 0,00267 g).",
  "field.pontos_indicacao.label": "Ergebnisse der Anzeige",
  "field.pontos_indicacao.phaseBlockLabel": "Anzeige",
  "field.pontos_indicacao.column.carga_nominal.label": "Nennlast",
  "field.pontos_indicacao.column.valor_padrao.label":
    "Konventioneller Wägewert",
  "field.pontos_indicacao.column.composicao.label":
    "Zusammensetzung der Gewichte",
  "field.pontos_indicacao.column.divisao.label": "Verwendeter Teilungswert",
  "field.pontos_indicacao.column.incerteza_padrao_pesos.label":
    "Summe der Standardunsicherheiten der Gewichtstücke (U/k jedes Gewichtstücks)",
  "field.pontos_indicacao.column.efeito_empuxo.label": "Luftauftriebseffekt",
  "field.pontos_indicacao.column.deriva_pesos.label":
    "Driftgrenze der Gewichte (D)",
  "field.pontos_indicacao.column.antes_leitura_1.label": "Ablesung 1",
  "field.pontos_indicacao.column.antes_leitura_2.label": "Ablesung 2",
  "field.pontos_indicacao.column.antes_leitura_3.label": "Ablesung 3",
  "field.pontos_indicacao.column.apos_leitura_1.label": "Ablesung 1",
  "field.pontos_indicacao.column.apos_leitura_2.label": "Ablesung 2",
  "field.pontos_indicacao.column.apos_leitura_3.label": "Ablesung 3",
  "field.repetibilidade.label": "Wiederholpräzision",
  "field.repetibilidade.phaseBlockLabel": "Wiederholpräzision",
  "field.repetibilidade.column.condicao.label": "Bedingung",
  "field.repetibilidade.column.leitura_1.label": "Ablesung 1",
  "field.repetibilidade.column.leitura_2.label": "Ablesung 2",
  "field.repetibilidade.column.leitura_3.label": "Ablesung 3",
  "field.repetibilidade.column.leitura_4.label": "Ablesung 4",
  "field.repetibilidade.column.leitura_5.label": "Ablesung 5",
  "field.repetibilidade.column.apos_leitura_1.label": "Ablesung 1",
  "field.repetibilidade.column.apos_leitura_2.label": "Ablesung 2",
  "field.repetibilidade.column.apos_leitura_3.label": "Ablesung 3",
  "field.repetibilidade.column.apos_leitura_4.label": "Ablesung 4",
  "field.repetibilidade.column.apos_leitura_5.label": "Ablesung 5",
  "field.excentricidade.label":
    "Außermittige Belastung (erste Zeile: die Last in der Mitte)",
  "field.excentricidade.phaseBlockLabel": "Außermittige Belastung",
  "field.excentricidade.column.posicao.label": "Position",
  "field.excentricidade.column.antes.label": "Vor der Justierung",
  "field.excentricidade.column.apos.label": "Nach der Justierung",
  "field.divisao_zero.label": "Teilungswert bei Nulllast (d₀)",
  "field.carga_excentricidade.label": "Prüflast der Exzentrizitätsprüfung",
  "field.observacao.label": "Bemerkung",
  "formula.media_indicacao_antes.label":
    "Mittelwert je Punkt vor der Justierung",
  "formula.media_indicacao_apos.label":
    "Mittelwert je Punkt nach der Justierung",
  "formula.repetibilidade_desvio.label": "Wiederholpräzision je Bedingung",
  "formula.maior_repetibilidade.label": "Größte Wiederholpräzision",
  "formula.repetibilidade_desvio_apos.label":
    "Wiederholpräzision nach der Justierung je Bedingung",
  "formula.desvio_excentricidade_antes.label":
    "Differenz zur Anzeige in der Mitte vor der Justierung (ΔI_ecc)",
  "formula.desvio_excentricidade_antes_abs.label":
    "Betrag der Abweichung bei außermittiger Belastung vor der Justierung",
  "formula.desvio_excentricidade_apos_abs.label":
    "Betrag der Abweichung bei außermittiger Belastung nach der Justierung",
  "formula.maior_desvio_excentricidade_antes.label":
    "Größte Abweichung bei außermittiger Belastung vor der Justierung",
  "formula.desvio_excentricidade_apos.label":
    "Differenz zur Anzeige in der Mitte nach der Justierung (ΔI_ecc)",
  "formula.maior_desvio_excentricidade_apos.label":
    "Größte Abweichung bei außermittiger Belastung nach der Justierung",
  "formula.repetibilidade_media.label":
    "Mittelwert der Wiederholbarkeitsprüfung je Bedingung",
  "formula.repetibilidade_variancia.label":
    "Varianz einer Ablesung je Bedingung (s²)",
  "formula.maior_variancia_repetibilidade.label":
    "Größte Varianz einer Ablesung (s²)",
  "formula.repetibilidade_media_apos.label":
    "Mittelwert der Wiederholbarkeitsprüfung nach der Justierung je Bedingung",
  "formula.repetibilidade_variancia_apos.label":
    "Varianz einer Ablesung nach der Justierung je Bedingung (s²)",
  "formula.maior_variancia_repetibilidade_apos.label":
    "Größte Varianz einer Ablesung nach der Justierung (s²)",
  "formula.maior_repetibilidade_apos.label":
    "Größte Wiederholbarkeit nach der Justierung",
  "formula.limite_excentricidade_antes.label":
    "Halbbreite der Außermittigkeit vor der Justierung",
  "formula.limite_excentricidade_apos.label":
    "Halbbreite der Außermittigkeit nach der Justierung",
  "model.erro_indicacao_antes.label":
    "Messabweichung der Anzeige vor der Justierung",
  "model.erro_indicacao_apos.label":
    "Messabweichung der Anzeige nach der Justierung",
  "model.erro_indicacao_antes.quantity.I.label":
    "Mittelwert der drei Ablesungen des Punktes",
  "model.erro_indicacao_antes.quantity.m_c.label":
    "Konventioneller Wert der Gewichtstücke",
  "model.erro_indicacao_antes.quantity.dI_dig0.label": "Rundung bei Null",
  "model.erro_indicacao_antes.quantity.dI_digL.label": "Rundung unter Last",
  "model.erro_indicacao_antes.quantity.dI_rep.label":
    "Wiederholbarkeit des Mittelwerts aus drei Ablesungen",
  "model.erro_indicacao_antes.quantity.dI_ecc.label": "Außermittigkeit",
  "model.erro_indicacao_antes.quantity.dm_B.label": "Luftauftrieb",
  "model.erro_indicacao_antes.quantity.dm_D.label": "Drift der Gewichtstücke",
  "model.erro_indicacao_apos.quantity.I.label":
    "Mittelwert der drei Ablesungen des Punktes",
  "model.erro_indicacao_apos.quantity.m_c.label":
    "Konventioneller Wert der Gewichtstücke",
  "model.erro_indicacao_apos.quantity.dI_dig0.label": "Rundung bei Null",
  "model.erro_indicacao_apos.quantity.dI_digL.label": "Rundung unter Last",
  "model.erro_indicacao_apos.quantity.dI_rep.label":
    "Wiederholbarkeit des Mittelwerts aus drei Ablesungen",
  "model.erro_indicacao_apos.quantity.dI_ecc.label": "Außermittigkeit",
  "model.erro_indicacao_apos.quantity.dm_B.label": "Luftauftrieb",
  "model.erro_indicacao_apos.quantity.dm_D.label": "Drift der Gewichtstücke",
};
