import type { TemplateTranslation } from "../../types";

export const ptPT: TemplateTranslation = {
  name: "Calibração Rastreável de Balanças",
  description:
    "Método de exemplo derivado da folha de calibração rastreável de balanças de um laboratório piloto, abrangendo a indicação antes e depois do ajuste, a repetibilidade, a excentricidade, a composição de massas e um balanço de incerteza segundo a EURAMET cg-18 v4.0 e o DOQ-CGCRE-097: resolução no zero e na carga, repetibilidade, incerteza das massas (soma aritmética de U/k de cada massa, estando as massas correlacionadas), deriva (soma aritmética), impulsão do ar e uma excentricidade proporcional à carga. As condições ambientais são registadas pelo fluxo de execução e fixadas na calibração. O fator de expansão é tomado nos graus de liberdade efetivos truncados para o inteiro inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem (o método foi escrito para laboratórios acreditados segundo as regras da EA ou da Cgcre); quando uma contribuição retangular domina e o fator dessa distribuição cobre a probabilidade declarada a menos de 0,5 ponto percentual, é esse fator. A repetibilidade de cada ponto provém do ensaio de repetibilidade. A impulsão entra como retangular de semiamplitude dada (a forma das equações de impulsão da cg-18), e não como incerteza-padrão normal como no modelo de instrumento de pesagem: quando domina e as restantes contribuições somam no máximo 0,114 dela, k é 1,65 em vez de cerca de 2,00, e U fica cerca de 17 % menor (no exemplo de 150 g da cg-18: 0,00221 g contra 0,00267 g).",
  "field.pontos_indicacao.label": "Resultados de indicação",
  "field.pontos_indicacao.phaseBlockLabel": "Indicação",
  "field.pontos_indicacao.column.carga_nominal.label": "Carga nominal",
  "field.pontos_indicacao.column.valor_padrao.label": "Valor convencional",
  "field.pontos_indicacao.column.composicao.label": "Composição dos pesos",
  "field.pontos_indicacao.column.divisao.label": "Divisão usada",
  "field.pontos_indicacao.column.incerteza_padrao_pesos.label":
    "Soma das incertezas-padrão das massas (U/k de cada massa)",
  "field.pontos_indicacao.column.efeito_empuxo.label": "Efeito da impulsão",
  "field.pontos_indicacao.column.deriva_pesos.label":
    "Limite de deriva dos pesos (D)",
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
  "field.excentricidade.label":
    "Excentricidade (primeira linha: a carga no centro)",
  "field.excentricidade.phaseBlockLabel": "Excentricidade",
  "field.excentricidade.column.posicao.label": "Posição",
  "field.excentricidade.column.antes.label": "Antes do ajuste",
  "field.excentricidade.column.apos.label": "Após o ajuste",
  "field.divisao_zero.label": "Divisão no zero (d₀)",
  "field.carga_excentricidade.label": "Carga do ensaio de excentricidade",
  "field.observacao.label": "Observação",
  "formula.media_indicacao_antes.label": "Média por ponto antes do ajuste",
  "formula.media_indicacao_apos.label": "Média por ponto após o ajuste",
  "formula.repetibilidade_desvio.label": "Repetibilidade por condição",
  "formula.maior_repetibilidade.label": "Maior repetibilidade",
  "formula.repetibilidade_desvio_apos.label":
    "Repetibilidade após o ajuste por condição",
  "formula.desvio_excentricidade_antes.label":
    "Diferença à indicação no centro antes do ajuste (ΔI_ecc)",
  "formula.desvio_excentricidade_antes_abs.label":
    "Desvio absoluto de excentricidade antes do ajuste",
  "formula.desvio_excentricidade_apos_abs.label":
    "Desvio absoluto de excentricidade após o ajuste",
  "formula.maior_desvio_excentricidade_antes.label":
    "Maior desvio de excentricidade antes do ajuste",
  "formula.desvio_excentricidade_apos.label":
    "Diferença à indicação no centro após o ajuste (ΔI_ecc)",
  "formula.maior_desvio_excentricidade_apos.label":
    "Maior desvio de excentricidade após o ajuste",
  "formula.repetibilidade_media.label":
    "Média do ensaio de repetibilidade por condição",
  "formula.repetibilidade_variancia.label":
    "Variância de uma leitura por condição (s²)",
  "formula.maior_variancia_repetibilidade.label":
    "Maior variância de uma leitura (s²)",
  "formula.repetibilidade_media_apos.label":
    "Média do ensaio de repetibilidade após o ajuste por condição",
  "formula.repetibilidade_variancia_apos.label":
    "Variância de uma leitura após o ajuste por condição (s²)",
  "formula.maior_variancia_repetibilidade_apos.label":
    "Maior variância de uma leitura após o ajuste (s²)",
  "formula.maior_repetibilidade_apos.label":
    "Maior repetibilidade após o ajuste",
  "formula.limite_excentricidade_antes.label":
    "Semiamplitude da excentricidade antes do ajuste",
  "formula.limite_excentricidade_apos.label":
    "Semiamplitude da excentricidade após o ajuste",
  "model.erro_indicacao_antes.label": "Erro de indicação antes do ajuste",
  "model.erro_indicacao_apos.label": "Erro de indicação após o ajuste",
  "model.erro_indicacao_antes.quantity.I.label":
    "Média das três leituras do ponto",
  "model.erro_indicacao_antes.quantity.m_c.label":
    "Valor convencional dos pesos",
  "model.erro_indicacao_antes.quantity.dI_dig0.label": "Arredondamento no zero",
  "model.erro_indicacao_antes.quantity.dI_digL.label":
    "Arredondamento sob carga",
  "model.erro_indicacao_antes.quantity.dI_rep.label":
    "Repetibilidade da média de três leituras",
  "model.erro_indicacao_antes.quantity.dI_ecc.label": "Excentricidade",
  "model.erro_indicacao_antes.quantity.dm_B.label": "Impulsão do ar",
  "model.erro_indicacao_antes.quantity.dm_D.label": "Deriva dos pesos",
  "model.erro_indicacao_apos.quantity.I.label":
    "Média das três leituras do ponto",
  "model.erro_indicacao_apos.quantity.m_c.label":
    "Valor convencional dos pesos",
  "model.erro_indicacao_apos.quantity.dI_dig0.label": "Arredondamento no zero",
  "model.erro_indicacao_apos.quantity.dI_digL.label":
    "Arredondamento sob carga",
  "model.erro_indicacao_apos.quantity.dI_rep.label":
    "Repetibilidade da média de três leituras",
  "model.erro_indicacao_apos.quantity.dI_ecc.label": "Excentricidade",
  "model.erro_indicacao_apos.quantity.dm_B.label": "Impulsão do ar",
  "model.erro_indicacao_apos.quantity.dm_D.label": "Deriva dos pesos",
};
