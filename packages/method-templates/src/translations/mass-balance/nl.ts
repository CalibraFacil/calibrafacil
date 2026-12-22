import type { TemplateTranslation } from "../../types";

export const nl: TemplateTranslation = {
  name: "Herleidbare kalibratie van balansen",
  description:
    "Voorbeeldmethode, afgeleid van het werkblad van een pilotlaboratorium voor de herleidbare kalibratie van weegschalen, met de aanwijzing vóór en na de afregeling, herhaalbaarheid, excentriciteit, de samenstelling van gewichten en een onzekerheidsbudget volgens EURAMET cg-18 v4.0 en DOQ-CGCRE-097: resolutie bij nul en onder belasting, herhaalbaarheid, onzekerheid van de gewichten (rekenkundige som van U/k van elk gewicht, omdat de gewichten gecorreleerd zijn), drift (rekenkundige som), luchtopwaartse kracht en een excentriciteit evenredig met de belasting. De omgevingsomstandigheden worden in het uitvoeringsverloop vastgelegd en in de kalibratie bevroren. De dekkingsfactor wordt genomen bij de effectieve vrijheidsgraden, afgekapt tot het gehele getal eronder, zoals EA-4/02 en NIT-DICLA-021 voorschrijven (de methode is geschreven voor laboratoria die volgens de regels van EA of Cgcre geaccrediteerd zijn); wanneer een rechthoekige bijdrage domineert en de factor van die verdeling de opgegeven waarschijnlijkheid tot op 0,5 procentpunt dekt, is het die factor. De herhaalbaarheid van elk punt komt uit de herhaalbaarheidsproef. De luchtopwaartse kracht wordt rechthoekig ingevoerd met gegeven halve breedte (de vorm van de opwaartsekrachtvergelijkingen van de cg-18), niet als normale standaardonzekerheid zoals in het sjabloon voor weeginstrumenten: wanneer hij domineert en de overige bijdragen samen hoogstens 0,114 ervan bedragen, is k 1,65 in plaats van ongeveer 2,00, en is U ongeveer 17 % kleiner (in het voorbeeld van 150 g uit de cg-18: 0,00221 g tegen 0,00267 g).",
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
  "field.pontos_indicacao.column.deriva_pesos.label":
    "Driftgrens van de gewichten (D)",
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
  "field.excentricidade.label":
    "Excentriciteit (eerste rij: de last in het midden)",
  "field.excentricidade.phaseBlockLabel": "Excentriciteit",
  "field.excentricidade.column.posicao.label": "Positie",
  "field.excentricidade.column.antes.label": "Vóór de justering",
  "field.excentricidade.column.apos.label": "Na de justering",
  "field.divisao_zero.label": "Schaalwaarde bij nul (d₀)",
  "field.carga_excentricidade.label": "Belasting van de excentriciteitsproef",
  "field.observacao.label": "Opmerking",
  "formula.media_indicacao_antes.label":
    "Gemiddelde per punt vóór de justering",
  "formula.media_indicacao_apos.label": "Gemiddelde per punt na de justering",
  "formula.repetibilidade_desvio.label": "Herhaalbaarheid per conditie",
  "formula.maior_repetibilidade.label": "Grootste herhaalbaarheid",
  "formula.repetibilidade_desvio_apos.label":
    "Herhaalbaarheid na de justering per conditie",
  "formula.desvio_excentricidade_antes.label":
    "Verschil met de aanwijzing in het midden vóór de justering (ΔI_ecc)",
  "formula.desvio_excentricidade_antes_abs.label":
    "Absolute excentriciteitsafwijking vóór de justering",
  "formula.desvio_excentricidade_apos_abs.label":
    "Absolute excentriciteitsafwijking na de justering",
  "formula.maior_desvio_excentricidade_antes.label":
    "Grootste excentriciteitsafwijking vóór de justering",
  "formula.desvio_excentricidade_apos.label":
    "Verschil met de aanwijzing in het midden na de justering (ΔI_ecc)",
  "formula.maior_desvio_excentricidade_apos.label":
    "Grootste excentriciteitsafwijking na de justering",
  "formula.repetibilidade_media.label":
    "Gemiddelde van de herhaalbaarheidsproef per conditie",
  "formula.repetibilidade_variancia.label":
    "Variantie van één aflezing per conditie (s²)",
  "formula.maior_variancia_repetibilidade.label":
    "Grootste variantie van één aflezing (s²)",
  "formula.repetibilidade_media_apos.label":
    "Gemiddelde van de herhaalbaarheidsproef na de justering per conditie",
  "formula.repetibilidade_variancia_apos.label":
    "Variantie van één aflezing na de justering per conditie (s²)",
  "formula.maior_variancia_repetibilidade_apos.label":
    "Grootste variantie van één aflezing na de justering (s²)",
  "formula.maior_repetibilidade_apos.label":
    "Grootste herhaalbaarheid na de justering",
  "formula.limite_excentricidade_antes.label":
    "Halve breedte van de excentriciteit vóór de justering",
  "formula.limite_excentricidade_apos.label":
    "Halve breedte van de excentriciteit na de justering",
  "model.erro_indicacao_antes.label": "Aanwijsfout vóór de justering",
  "model.erro_indicacao_apos.label": "Aanwijsfout na de justering",
  "model.erro_indicacao_antes.quantity.I.label":
    "Gemiddelde van de drie aflezingen van het punt",
  "model.erro_indicacao_antes.quantity.m_c.label":
    "Conventionele waarde van de gewichten",
  "model.erro_indicacao_antes.quantity.dI_dig0.label": "Afronding bij nul",
  "model.erro_indicacao_antes.quantity.dI_digL.label":
    "Afronding onder belasting",
  "model.erro_indicacao_antes.quantity.dI_rep.label":
    "Herhaalbaarheid van het gemiddelde van drie aflezingen",
  "model.erro_indicacao_antes.quantity.dI_ecc.label": "Excentriciteit",
  "model.erro_indicacao_antes.quantity.dm_B.label":
    "Opwaartse kracht van de lucht",
  "model.erro_indicacao_antes.quantity.dm_D.label": "Drift van de gewichten",
  "model.erro_indicacao_apos.quantity.I.label":
    "Gemiddelde van de drie aflezingen van het punt",
  "model.erro_indicacao_apos.quantity.m_c.label":
    "Conventionele waarde van de gewichten",
  "model.erro_indicacao_apos.quantity.dI_dig0.label": "Afronding bij nul",
  "model.erro_indicacao_apos.quantity.dI_digL.label":
    "Afronding onder belasting",
  "model.erro_indicacao_apos.quantity.dI_rep.label":
    "Herhaalbaarheid van het gemiddelde van drie aflezingen",
  "model.erro_indicacao_apos.quantity.dI_ecc.label": "Excentriciteit",
  "model.erro_indicacao_apos.quantity.dm_B.label":
    "Opwaartse kracht van de lucht",
  "model.erro_indicacao_apos.quantity.dm_D.label": "Drift van de gewichten",
};
