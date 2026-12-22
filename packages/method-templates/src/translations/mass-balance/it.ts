import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura riferibile di bilance",
  description:
    "Metodo di esempio derivato dal foglio di taratura riferibile di bilance di un laboratorio pilota, che comprende l’indicazione prima e dopo la regolazione, la ripetibilità, l’eccentricità, la composizione dei pesi e un bilancio d’incertezza secondo EURAMET cg-18 v4.0 e DOQ-CGCRE-097: risoluzione a vuoto e sotto carico, ripetibilità, incertezza dei pesi (somma aritmetica di U/k di ciascun peso, essendo i pesi correlati), deriva (somma aritmetica), spinta dell’aria e un’eccentricità proporzionale al carico. Le condizioni ambientali sono registrate dal flusso di esecuzione e fissate nella taratura. Il fattore di copertura è preso ai gradi di libertà effettivi troncati all’intero inferiore, come prescrivono la EA-4/02 e la NIT-DICLA-021 (il metodo è scritto per laboratori accreditati secondo le regole dell’EA o della Cgcre); quando domina un contributo rettangolare e il fattore di quella distribuzione copre la probabilità dichiarata entro 0,5 punti percentuali, è quel fattore. La ripetibilità di ogni punto proviene dalla prova di ripetibilità. La spinta aerostatica entra come rettangolare di semiampiezza data (la forma delle equazioni della spinta della cg-18), e non come incertezza tipo normale come nel modello di strumento per pesare: quando domina e gli altri contributi sommano al massimo 0,114 di essa, k è 1,65 invece di circa 2,00, e U è di circa il 17 % più piccolo (nell’esempio di 150 g della cg-18: 0,00221 g contro 0,00267 g).",
  "field.pontos_indicacao.label": "Risultati di indicazione",
  "field.pontos_indicacao.phaseBlockLabel": "Indicazione",
  "field.pontos_indicacao.column.carga_nominal.label": "Carico nominale",
  "field.pontos_indicacao.column.valor_padrao.label": "Valore convenzionale",
  "field.pontos_indicacao.column.composicao.label": "Composizione dei pesi",
  "field.pontos_indicacao.column.divisao.label": "Divisione utilizzata",
  "field.pontos_indicacao.column.incerteza_padrao_pesos.label":
    "Somma delle incertezze tipo dei pesi (U/k di ciascun peso)",
  "field.pontos_indicacao.column.efeito_empuxo.label":
    "Effetto della spinta aerostatica",
  "field.pontos_indicacao.column.deriva_pesos.label":
    "Limite di deriva dei pesi (D)",
  "field.pontos_indicacao.column.antes_leitura_1.label": "Lettura 1",
  "field.pontos_indicacao.column.antes_leitura_2.label": "Lettura 2",
  "field.pontos_indicacao.column.antes_leitura_3.label": "Lettura 3",
  "field.pontos_indicacao.column.apos_leitura_1.label": "Lettura 1",
  "field.pontos_indicacao.column.apos_leitura_2.label": "Lettura 2",
  "field.pontos_indicacao.column.apos_leitura_3.label": "Lettura 3",
  "field.repetibilidade.label": "Ripetibilità",
  "field.repetibilidade.phaseBlockLabel": "Ripetibilità",
  "field.repetibilidade.column.condicao.label": "Condizione",
  "field.repetibilidade.column.leitura_1.label": "Lettura 1",
  "field.repetibilidade.column.leitura_2.label": "Lettura 2",
  "field.repetibilidade.column.leitura_3.label": "Lettura 3",
  "field.repetibilidade.column.leitura_4.label": "Lettura 4",
  "field.repetibilidade.column.leitura_5.label": "Lettura 5",
  "field.repetibilidade.column.apos_leitura_1.label": "Lettura 1",
  "field.repetibilidade.column.apos_leitura_2.label": "Lettura 2",
  "field.repetibilidade.column.apos_leitura_3.label": "Lettura 3",
  "field.repetibilidade.column.apos_leitura_4.label": "Lettura 4",
  "field.repetibilidade.column.apos_leitura_5.label": "Lettura 5",
  "field.excentricidade.label":
    "Eccentricità (prima riga: il carico al centro)",
  "field.excentricidade.phaseBlockLabel": "Eccentricità",
  "field.excentricidade.column.posicao.label": "Posizione",
  "field.excentricidade.column.antes.label": "Prima della regolazione",
  "field.excentricidade.column.apos.label": "Dopo la regolazione",
  "field.divisao_zero.label": "Divisione a vuoto (d₀)",
  "field.carga_excentricidade.label": "Carico della prova di eccentricità",
  "field.observacao.label": "Osservazioni",
  "formula.media_indicacao_antes.label":
    "Media per punto prima della regolazione",
  "formula.media_indicacao_apos.label": "Media per punto dopo la regolazione",
  "formula.repetibilidade_desvio.label": "Ripetibilità per condizione",
  "formula.maior_repetibilidade.label": "Ripetibilità massima",
  "formula.repetibilidade_desvio_apos.label":
    "Ripetibilità per condizione dopo la regolazione",
  "formula.desvio_excentricidade_antes.label":
    "Differenza rispetto all’indicazione al centro prima della regolazione (ΔI_ecc)",
  "formula.desvio_excentricidade_antes_abs.label":
    "Scostamento assoluto di eccentricità prima della regolazione",
  "formula.desvio_excentricidade_apos_abs.label":
    "Scostamento assoluto di eccentricità dopo la regolazione",
  "formula.maior_desvio_excentricidade_antes.label":
    "Massimo scostamento di eccentricità prima della regolazione",
  "formula.desvio_excentricidade_apos.label":
    "Differenza rispetto all’indicazione al centro dopo la regolazione (ΔI_ecc)",
  "formula.maior_desvio_excentricidade_apos.label":
    "Massimo scostamento di eccentricità dopo la regolazione",
  "formula.repetibilidade_media.label":
    "Media della prova di ripetibilità per condizione",
  "formula.repetibilidade_variancia.label":
    "Varianza di una lettura per condizione (s²)",
  "formula.maior_variancia_repetibilidade.label":
    "Varianza massima di una lettura (s²)",
  "formula.repetibilidade_media_apos.label":
    "Media della prova di ripetibilità dopo la regolazione per condizione",
  "formula.repetibilidade_variancia_apos.label":
    "Varianza di una lettura dopo la regolazione per condizione (s²)",
  "formula.maior_variancia_repetibilidade_apos.label":
    "Varianza massima di una lettura dopo la regolazione (s²)",
  "formula.maior_repetibilidade_apos.label":
    "Ripetibilità massima dopo la regolazione",
  "formula.limite_excentricidade_antes.label":
    "Semiampiezza dell’eccentricità prima della regolazione",
  "formula.limite_excentricidade_apos.label":
    "Semiampiezza dell’eccentricità dopo la regolazione",
  "model.erro_indicacao_antes.label":
    "Errore di indicazione prima della regolazione",
  "model.erro_indicacao_apos.label":
    "Errore di indicazione dopo la regolazione",
  "model.erro_indicacao_antes.quantity.I.label":
    "Media delle tre letture del punto",
  "model.erro_indicacao_antes.quantity.m_c.label":
    "Valore convenzionale dei pesi",
  "model.erro_indicacao_antes.quantity.dI_dig0.label": "Arrotondamento a zero",
  "model.erro_indicacao_antes.quantity.dI_digL.label":
    "Arrotondamento sotto carico",
  "model.erro_indicacao_antes.quantity.dI_rep.label":
    "Ripetibilità della media di tre letture",
  "model.erro_indicacao_antes.quantity.dI_ecc.label": "Eccentricità",
  "model.erro_indicacao_antes.quantity.dm_B.label": "Spinta dell’aria",
  "model.erro_indicacao_antes.quantity.dm_D.label": "Deriva dei pesi",
  "model.erro_indicacao_apos.quantity.I.label":
    "Media delle tre letture del punto",
  "model.erro_indicacao_apos.quantity.m_c.label":
    "Valore convenzionale dei pesi",
  "model.erro_indicacao_apos.quantity.dI_dig0.label": "Arrotondamento a zero",
  "model.erro_indicacao_apos.quantity.dI_digL.label":
    "Arrotondamento sotto carico",
  "model.erro_indicacao_apos.quantity.dI_rep.label":
    "Ripetibilità della media di tre letture",
  "model.erro_indicacao_apos.quantity.dI_ecc.label": "Eccentricità",
  "model.erro_indicacao_apos.quantity.dm_B.label": "Spinta dell’aria",
  "model.erro_indicacao_apos.quantity.dm_D.label": "Deriva dei pesi",
};
