import type { TemplateTranslation } from "../../types";

export const it: TemplateTranslation = {
  name: "Taratura riferibile di bilance",
  description:
    "Metodo di esempio derivato dal foglio di calcolo per la taratura riferibile di bilance di un laboratorio pilota, che comprende indicazione prima e dopo la regolazione, ripetibilità, eccentricità, composizione dei pesi e bilancio di incertezza con risoluzione per campo di misura, ripetibilità, errore dei pesi, incertezza dei pesi, spinta aerostatica, deriva ed eccentricità. Le condizioni ambientali sono registrate dal flusso di esecuzione e congelate nella taratura.",
  "field.pontos_indicacao.label": "Risultati di indicazione",
  "field.pontos_indicacao.phaseBlockLabel": "Indicazione",
  "field.pontos_indicacao.column.carga_nominal.label": "Carico nominale",
  "field.pontos_indicacao.column.valor_padrao.label": "Valore convenzionale",
  "field.pontos_indicacao.column.composicao.label": "Composizione dei pesi",
  "field.pontos_indicacao.column.divisao.label": "Divisione utilizzata",
  "field.pontos_indicacao.column.erro_maximo_pesos.label":
    "Errore massimo dei pesi",
  "field.pontos_indicacao.column.incerteza_pesos_quadrados.label":
    "Somma dei quadrati delle incertezze dei pesi",
  "field.pontos_indicacao.column.efeito_empuxo.label":
    "Effetto della spinta aerostatica",
  "field.pontos_indicacao.column.deriva_pesos.label": "Deriva dei pesi",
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
  "field.excentricidade.label": "Eccentricità",
  "field.excentricidade.phaseBlockLabel": "Eccentricità",
  "field.excentricidade.column.posicao.label": "Posizione",
  "field.excentricidade.column.antes.label": "Prima della regolazione",
  "field.excentricidade.column.apos.label": "Dopo la regolazione",
  "field.observacao.label": "Osservazioni",
  "formula.media_indicacao_antes.label":
    "Media per punto prima della regolazione",
  "formula.erro_indicacao_antes.label":
    "Errore di indicazione prima della regolazione",
  "formula.u_resolucao.label": "Incertezza della risoluzione",
  "formula.var_repetibilidade_indicacao_antes.label":
    "Varianza di ripetibilità dell’indicazione prima della regolazione",
  "formula.u_repetibilidade_indicacao_antes.label":
    "Incertezza di ripetibilità prima della regolazione",
  "formula.u_erro_pesos.label": "Incertezza dovuta all’errore massimo dei pesi",
  "formula.u_incerteza_pesos.label": "Incertezza dei pesi campione",
  "formula.u_empuxo.label": "Incertezza dovuta alla spinta aerostatica",
  "formula.u_deriva.label": "Incertezza dovuta alla deriva dei pesi",
  "formula.u_excentricidade_antes.label":
    "Incertezza di eccentricità prima della regolazione",
  "formula.var_combinada_antes.label":
    "Varianza composta prima della regolazione",
  "formula.u_combinada_antes.label":
    "Incertezza tipo composta prima della regolazione",
  "formula.veff_antes.label":
    "Gradi di libertà effettivi prima della regolazione",
  "formula.fator_k_antes.label": "Fattore di copertura prima della regolazione",
  "formula.incerteza_expandida_antes.label":
    "Incertezza estesa prima della regolazione",
  "formula.media_indicacao_apos.label": "Media per punto dopo la regolazione",
  "formula.erro_indicacao_apos.label":
    "Errore di indicazione dopo la regolazione",
  "formula.var_repetibilidade_indicacao_apos.label":
    "Varianza di ripetibilità dell’indicazione dopo la regolazione",
  "formula.u_repetibilidade_indicacao_apos.label":
    "Incertezza di ripetibilità dopo la regolazione",
  "formula.u_excentricidade_apos.label":
    "Incertezza di eccentricità dopo la regolazione",
  "formula.var_combinada_apos.label": "Varianza composta dopo la regolazione",
  "formula.u_combinada_apos.label":
    "Incertezza tipo composta dopo la regolazione",
  "formula.veff_apos.label": "Gradi di libertà effettivi dopo la regolazione",
  "formula.fator_k_apos.label": "Fattore di copertura dopo la regolazione",
  "formula.incerteza_expandida_apos.label":
    "Incertezza estesa dopo la regolazione",
  "formula.repetibilidade_desvio.label": "Ripetibilità per condizione",
  "formula.maior_repetibilidade.label": "Ripetibilità massima",
  "formula.repetibilidade_desvio_apos.label":
    "Ripetibilità per condizione dopo la regolazione",
  "formula.desvio_excentricidade_antes.label":
    "Scostamento di eccentricità prima della regolazione",
  "formula.desvio_excentricidade_antes_abs.label":
    "Scostamento assoluto di eccentricità prima della regolazione",
  "formula.desvio_excentricidade_apos_abs.label":
    "Scostamento assoluto di eccentricità dopo la regolazione",
  "formula.maior_desvio_excentricidade_antes.label":
    "Massimo scostamento di eccentricità prima della regolazione",
  "formula.desvio_excentricidade_apos.label":
    "Scostamento di eccentricità dopo la regolazione",
  "formula.maior_desvio_excentricidade_apos.label":
    "Massimo scostamento di eccentricità dopo la regolazione",
};
