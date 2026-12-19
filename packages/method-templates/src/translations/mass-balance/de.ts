import type { TemplateTranslation } from "../../types";

export const de: TemplateTranslation = {
  name: "Rückgeführte Kalibrierung von Waagen",
  description:
    "Beispielmethode, abgeleitet aus dem Arbeitsblatt eines Pilotlabors für die rückgeführte Kalibrierung von Waagen, mit der Anzeige vor und nach der Justierung, Wiederholpräzision, Exzentrizität, der Zusammenstellung der Gewichtstücke und einem Messunsicherheitsbudget nach EURAMET cg-18 v4.0 und DOQ-CGCRE-097: Auflösung bei Nulllast und bei Last, Wiederholpräzision, Messunsicherheit der Gewichtstücke (arithmetische Summe von U/k jedes Gewichtstücks, die Gewichtstücke gelten als korreliert), Drift (arithmetische Summe), Luftauftrieb und eine zur Last proportionale Exzentrizität. Die Umgebungsbedingungen werden im Ablauf der Durchführung erfasst und in der Kalibrierung festgeschrieben.",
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
  "field.pontos_indicacao.column.deriva_pesos.label": "Drift der Gewichte",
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
  "field.excentricidade.label": "Außermittige Belastung",
  "field.excentricidade.phaseBlockLabel": "Außermittige Belastung",
  "field.excentricidade.column.posicao.label": "Position",
  "field.excentricidade.column.antes.label": "Vor der Justierung",
  "field.excentricidade.column.apos.label": "Nach der Justierung",
  "field.divisao_zero.label": "Teilungswert bei Nulllast (d₀)",
  "field.carga_excentricidade.label": "Prüflast der Exzentrizitätsprüfung",
  "field.observacao.label": "Bemerkung",
  "formula.media_indicacao_antes.label":
    "Mittelwert je Punkt vor der Justierung",
  "formula.erro_indicacao_antes.label":
    "Messabweichung der Anzeige vor der Justierung",
  "formula.u_resolucao_zero.label":
    "Messunsicherheit der Auflösung bei Nulllast",
  "formula.u_resolucao.label": "Messunsicherheit der Auflösung bei Last",
  "formula.var_repetibilidade_indicacao_antes.label":
    "Varianz der Wiederholpräzision der Anzeige vor der Justierung",
  "formula.u_repetibilidade_indicacao_antes.label":
    "Unsicherheit durch Wiederholpräzision vor der Justierung",
  "formula.u_incerteza_pesos.label": "Unsicherheit der Normalgewichte",
  "formula.u_empuxo.label": "Unsicherheit durch Luftauftrieb",
  "formula.u_deriva.label": "Unsicherheit durch Drift der Gewichte",
  "formula.u_excentricidade_antes.label":
    "Unsicherheit durch außermittige Belastung vor der Justierung",
  "formula.var_combinada_antes.label": "Kombinierte Varianz vor der Justierung",
  "formula.u_combinada_antes.label":
    "Kombinierte Standardunsicherheit vor der Justierung",
  "formula.veff_antes.label": "Effektive Freiheitsgrade vor der Justierung",
  "formula.fator_k_antes.label": "Erweiterungsfaktor vor der Justierung",
  "formula.incerteza_expandida_antes.label":
    "Erweiterte Messunsicherheit vor der Justierung",
  "formula.media_indicacao_apos.label":
    "Mittelwert je Punkt nach der Justierung",
  "formula.erro_indicacao_apos.label":
    "Messabweichung der Anzeige nach der Justierung",
  "formula.var_repetibilidade_indicacao_apos.label":
    "Varianz der Wiederholpräzision der Anzeige nach der Justierung",
  "formula.u_repetibilidade_indicacao_apos.label":
    "Unsicherheit durch Wiederholpräzision nach der Justierung",
  "formula.u_excentricidade_apos.label":
    "Unsicherheit durch außermittige Belastung nach der Justierung",
  "formula.var_combinada_apos.label": "Kombinierte Varianz nach der Justierung",
  "formula.u_combinada_apos.label":
    "Kombinierte Standardunsicherheit nach der Justierung",
  "formula.veff_apos.label": "Effektive Freiheitsgrade nach der Justierung",
  "formula.fator_k_apos.label": "Erweiterungsfaktor nach der Justierung",
  "formula.incerteza_expandida_apos.label":
    "Erweiterte Messunsicherheit nach der Justierung",
  "formula.repetibilidade_desvio.label": "Wiederholpräzision je Bedingung",
  "formula.maior_repetibilidade.label": "Größte Wiederholpräzision",
  "formula.repetibilidade_desvio_apos.label":
    "Wiederholpräzision nach der Justierung je Bedingung",
  "formula.desvio_excentricidade_antes.label":
    "Abweichung bei außermittiger Belastung vor der Justierung",
  "formula.desvio_excentricidade_antes_abs.label":
    "Betrag der Abweichung bei außermittiger Belastung vor der Justierung",
  "formula.desvio_excentricidade_apos_abs.label":
    "Betrag der Abweichung bei außermittiger Belastung nach der Justierung",
  "formula.maior_desvio_excentricidade_antes.label":
    "Größte Abweichung bei außermittiger Belastung vor der Justierung",
  "formula.desvio_excentricidade_apos.label":
    "Abweichung bei außermittiger Belastung nach der Justierung",
  "formula.maior_desvio_excentricidade_apos.label":
    "Größte Abweichung bei außermittiger Belastung nach der Justierung",
};
