import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Herleidbare kalibratie van balansen",
  description:
    "Voorbeeldmethode, afgeleid van het werkblad van een pilotlaboratorium voor de herleidbare kalibratie van weegschalen, met de aanwijzing vóór en na de afregeling, herhaalbaarheid, excentriciteit, de samenstelling van gewichten en een onzekerheidsbudget volgens EURAMET cg-18 v4.0 en DOQ-CGCRE-097: resolutie bij nul en onder belasting, herhaalbaarheid, onzekerheid van de gewichten (rekenkundige som van U/k van elk gewicht, omdat de gewichten gecorreleerd zijn), drift (rekenkundige som), luchtopwaartse kracht en een excentriciteit evenredig met de belasting. De omgevingsomstandigheden worden in het uitvoeringsverloop vastgelegd en in de kalibratie bevroren.",
  "field.pontos_indicacao.label": "Resultaten van de aanwijzing",
  "field.pontos_indicacao.phaseBlockLabel": "Aanwijzing",
  "field.pontos_indicacao.column.carga_nominal.label": "Nominale belasting",
  "field.pontos_indicacao.column.valor_padrao.label": "Conventionele waarde",
  "field.pontos_indicacao.column.composicao.label":
    "Samenstelling van de gewichten",
  "field.pontos_indicacao.column.divisao.label": "Gebruikte afleeseenheid",
  "field.pontos_indicacao.column.incerteza_padrao_pesos.label":
    "Som van de standaardonzekerheden van de gewichten (U/k van elk gewicht)",
  "field.pontos_indicacao.column.efeito_empuxo.label":
    "Effect van de luchtopwaartse kracht",
  "field.pontos_indicacao.column.deriva_pesos.label": "Drift van de gewichten",
  "field.pontos_indicacao.column.antes_leitura_1.label": "Aflezing 1",
  "field.pontos_indicacao.column.antes_leitura_2.label": "Aflezing 2",
  "field.pontos_indicacao.column.antes_leitura_3.label": "Aflezing 3",
  "field.pontos_indicacao.column.apos_leitura_1.label": "Aflezing 1",
  "field.pontos_indicacao.column.apos_leitura_2.label": "Aflezing 2",
  "field.pontos_indicacao.column.apos_leitura_3.label": "Aflezing 3",
  "field.repetibilidade.label": "Herhaalbaarheid",
  "field.repetibilidade.phaseBlockLabel": "Herhaalbaarheid",
  "field.repetibilidade.column.condicao.label": "Conditie",
  "field.repetibilidade.column.leitura_1.label": "Aflezing 1",
  "field.repetibilidade.column.leitura_2.label": "Aflezing 2",
  "field.repetibilidade.column.leitura_3.label": "Aflezing 3",
  "field.repetibilidade.column.leitura_4.label": "Aflezing 4",
  "field.repetibilidade.column.leitura_5.label": "Aflezing 5",
  "field.repetibilidade.column.apos_leitura_1.label": "Aflezing 1",
  "field.repetibilidade.column.apos_leitura_2.label": "Aflezing 2",
  "field.repetibilidade.column.apos_leitura_3.label": "Aflezing 3",
  "field.repetibilidade.column.apos_leitura_4.label": "Aflezing 4",
  "field.repetibilidade.column.apos_leitura_5.label": "Aflezing 5",
  "field.excentricidade.label": "Excentriciteit",
  "field.excentricidade.phaseBlockLabel": "Excentriciteit",
  "field.excentricidade.column.posicao.label": "Positie",
  "field.excentricidade.column.antes.label": "Vóór de justering",
  "field.excentricidade.column.apos.label": "Na de justering",
  "field.divisao_zero.label": "Schaalwaarde bij nul (d₀)",
  "field.carga_excentricidade.label": "Belasting van de excentriciteitsproef",
  "field.observacao.label": "Opmerking",
  "formula.media_indicacao_antes.label":
    "Gemiddelde per punt vóór de justering",
  "formula.erro_indicacao_antes.label": "Aanwijsfout vóór de justering",
  "formula.u_resolucao_zero.label": "Onzekerheid door resolutie bij nul",
  "formula.u_resolucao.label": "Onzekerheid door resolutie onder belasting",
  "formula.var_repetibilidade_indicacao_antes.label":
    "Variantie door herhaalbaarheid van de aanwijzing vóór de justering",
  "formula.u_repetibilidade_indicacao_antes.label":
    "Onzekerheid door herhaalbaarheid vóór de justering",
  "formula.u_incerteza_pesos.label": "Onzekerheid van de referentiegewichten",
  "formula.u_empuxo.label": "Onzekerheid door luchtopwaartse kracht",
  "formula.u_deriva.label": "Onzekerheid door drift van de gewichten",
  "formula.u_excentricidade_antes.label":
    "Onzekerheid door excentriciteit vóór de justering",
  "formula.var_combinada_antes.label":
    "Gecombineerde variantie vóór de justering",
  "formula.u_combinada_antes.label":
    "Gecombineerde standaardonzekerheid vóór de justering",
  "formula.veff_antes.label":
    "Effectief aantal vrijheidsgraden vóór de justering",
  "formula.fator_k_antes.label": "Dekkingsfactor vóór de justering",
  "formula.incerteza_expandida_antes.label":
    "Uitgebreide meetonzekerheid vóór de justering",
  "formula.media_indicacao_apos.label": "Gemiddelde per punt na de justering",
  "formula.erro_indicacao_apos.label": "Aanwijsfout na de justering",
  "formula.var_repetibilidade_indicacao_apos.label":
    "Variantie door herhaalbaarheid van de aanwijzing na de justering",
  "formula.u_repetibilidade_indicacao_apos.label":
    "Onzekerheid door herhaalbaarheid na de justering",
  "formula.u_excentricidade_apos.label":
    "Onzekerheid door excentriciteit na de justering",
  "formula.var_combinada_apos.label": "Gecombineerde variantie na de justering",
  "formula.u_combinada_apos.label":
    "Gecombineerde standaardonzekerheid na de justering",
  "formula.veff_apos.label": "Effectief aantal vrijheidsgraden na de justering",
  "formula.fator_k_apos.label": "Dekkingsfactor na de justering",
  "formula.incerteza_expandida_apos.label":
    "Uitgebreide meetonzekerheid na de justering",
  "formula.repetibilidade_desvio.label": "Herhaalbaarheid per conditie",
  "formula.maior_repetibilidade.label": "Grootste herhaalbaarheid",
  "formula.repetibilidade_desvio_apos.label":
    "Herhaalbaarheid na de justering per conditie",
  "formula.desvio_excentricidade_antes.label":
    "Excentriciteitsafwijking vóór de justering",
  "formula.desvio_excentricidade_antes_abs.label":
    "Absolute excentriciteitsafwijking vóór de justering",
  "formula.desvio_excentricidade_apos_abs.label":
    "Absolute excentriciteitsafwijking na de justering",
  "formula.maior_desvio_excentricidade_antes.label":
    "Grootste excentriciteitsafwijking vóór de justering",
  "formula.desvio_excentricidade_apos.label":
    "Excentriciteitsafwijking na de justering",
  "formula.maior_desvio_excentricidade_apos.label":
    "Grootste excentriciteitsafwijking na de justering",
};
