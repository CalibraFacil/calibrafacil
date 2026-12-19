import type { TemplateTranslation } from "../../types";

export const ptPT: TemplateTranslation = {
  name: "Calibração Rastreável de Balanças",
  description:
    "Método de exemplo derivado da folha de calibração rastreável de balanças de um laboratório piloto, abrangendo a indicação antes e depois do ajuste, a repetibilidade, a excentricidade, a composição de massas e um balanço de incerteza segundo a EURAMET cg-18 v4.0 e o DOQ-CGCRE-097: resolução no zero e na carga, repetibilidade, incerteza das massas (soma aritmética de U/k de cada massa, estando as massas correlacionadas), deriva (soma aritmética), impulsão do ar e uma excentricidade proporcional à carga. As condições ambientais são registadas pelo fluxo de execução e fixadas na calibração.",
  "field.pontos_indicacao.label": "Resultados de indicação",
  "field.pontos_indicacao.phaseBlockLabel": "Indicação",
  "field.pontos_indicacao.column.carga_nominal.label": "Carga nominal",
  "field.pontos_indicacao.column.valor_padrao.label": "Valor convencional",
  "field.pontos_indicacao.column.composicao.label": "Composição dos pesos",
  "field.pontos_indicacao.column.divisao.label": "Divisão usada",
  "field.pontos_indicacao.column.incerteza_padrao_pesos.label":
    "Soma das incertezas-padrão das massas (U/k de cada massa)",
  "field.pontos_indicacao.column.efeito_empuxo.label": "Efeito da impulsão",
  "field.pontos_indicacao.column.deriva_pesos.label": "Deriva dos pesos",
  "field.pontos_indicacao.column.antes_leitura_1.label": "Leitura 1",
  "field.pontos_indicacao.column.antes_leitura_2.label": "Leitura 2",
  "field.pontos_indicacao.column.antes_leitura_3.label": "Leitura 3",
  "field.pontos_indicacao.column.apos_leitura_1.label": "Leitura 1",
  "field.pontos_indicacao.column.apos_leitura_2.label": "Leitura 2",
  "field.pontos_indicacao.column.apos_leitura_3.label": "Leitura 3",
  "field.repetibilidade.label": "Repetibilidade",
  "field.repetibilidade.phaseBlockLabel": "Repetibilidade",
  "field.repetibilidade.column.condicao.label": "Condição",
  "field.repetibilidade.column.leitura_1.label": "Leitura 1",
  "field.repetibilidade.column.leitura_2.label": "Leitura 2",
  "field.repetibilidade.column.leitura_3.label": "Leitura 3",
  "field.repetibilidade.column.leitura_4.label": "Leitura 4",
  "field.repetibilidade.column.leitura_5.label": "Leitura 5",
  "field.repetibilidade.column.apos_leitura_1.label": "Leitura 1",
  "field.repetibilidade.column.apos_leitura_2.label": "Leitura 2",
  "field.repetibilidade.column.apos_leitura_3.label": "Leitura 3",
  "field.repetibilidade.column.apos_leitura_4.label": "Leitura 4",
  "field.repetibilidade.column.apos_leitura_5.label": "Leitura 5",
  "field.excentricidade.label": "Excentricidade",
  "field.excentricidade.phaseBlockLabel": "Excentricidade",
  "field.excentricidade.column.posicao.label": "Posição",
  "field.excentricidade.column.antes.label": "Antes do ajuste",
  "field.excentricidade.column.apos.label": "Após o ajuste",
  "field.divisao_zero.label": "Divisão no zero (d₀)",
  "field.carga_excentricidade.label": "Carga do ensaio de excentricidade",
  "field.observacao.label": "Observação",
  "formula.media_indicacao_antes.label": "Média por ponto antes do ajuste",
  "formula.erro_indicacao_antes.label": "Erro de indicação antes do ajuste",
  "formula.u_resolucao_zero.label": "Incerteza da resolução no zero",
  "formula.u_resolucao.label": "Incerteza da resolução na carga",
  "formula.var_repetibilidade_indicacao_antes.label":
    "Variância de repetibilidade da indicação antes do ajuste",
  "formula.u_repetibilidade_indicacao_antes.label":
    "Incerteza devida à repetibilidade antes do ajuste",
  "formula.u_incerteza_pesos.label": "Incerteza dos pesos-padrão",
  "formula.u_empuxo.label": "Incerteza devida ao efeito da impulsão",
  "formula.u_deriva.label": "Incerteza devida à deriva dos pesos",
  "formula.u_excentricidade_antes.label":
    "Incerteza devida à excentricidade antes do ajuste",
  "formula.var_combinada_antes.label": "Variância combinada antes do ajuste",
  "formula.u_combinada_antes.label":
    "Incerteza-padrão combinada antes do ajuste",
  "formula.veff_antes.label": "Graus de liberdade efetivos antes do ajuste",
  "formula.fator_k_antes.label": "Fator de expansão antes do ajuste",
  "formula.incerteza_expandida_antes.label":
    "Incerteza expandida antes do ajuste",
  "formula.media_indicacao_apos.label": "Média por ponto após o ajuste",
  "formula.erro_indicacao_apos.label": "Erro de indicação após o ajuste",
  "formula.var_repetibilidade_indicacao_apos.label":
    "Variância de repetibilidade da indicação após o ajuste",
  "formula.u_repetibilidade_indicacao_apos.label":
    "Incerteza devida à repetibilidade após o ajuste",
  "formula.u_excentricidade_apos.label":
    "Incerteza devida à excentricidade após o ajuste",
  "formula.var_combinada_apos.label": "Variância combinada após o ajuste",
  "formula.u_combinada_apos.label": "Incerteza-padrão combinada após o ajuste",
  "formula.veff_apos.label": "Graus de liberdade efetivos após o ajuste",
  "formula.fator_k_apos.label": "Fator de expansão após o ajuste",
  "formula.incerteza_expandida_apos.label": "Incerteza expandida após o ajuste",
  "formula.repetibilidade_desvio.label": "Repetibilidade por condição",
  "formula.maior_repetibilidade.label": "Maior repetibilidade",
  "formula.repetibilidade_desvio_apos.label":
    "Repetibilidade após o ajuste por condição",
  "formula.desvio_excentricidade_antes.label":
    "Desvio de excentricidade antes do ajuste",
  "formula.desvio_excentricidade_antes_abs.label":
    "Desvio absoluto de excentricidade antes do ajuste",
  "formula.desvio_excentricidade_apos_abs.label":
    "Desvio absoluto de excentricidade após o ajuste",
  "formula.maior_desvio_excentricidade_antes.label":
    "Maior desvio de excentricidade antes do ajuste",
  "formula.desvio_excentricidade_apos.label":
    "Desvio de excentricidade após o ajuste",
  "formula.maior_desvio_excentricidade_apos.label":
    "Maior desvio de excentricidade após o ajuste",
};
