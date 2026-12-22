import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Wzorcowanie wag ze spójnością pomiarową",
  description:
    "Przykładowa metoda oparta na arkuszu laboratorium pilotażowego do spójnego pomiarowo wzorcowania wag, obejmująca wskazanie przed adiustacją i po niej, powtarzalność, mimośrodowość, zestaw odważników i budżet niepewności według EURAMET cg-18 v4.0 i DOQ-CGCRE-097: rozdzielczość przy zerze i przy obciążeniu, powtarzalność, niepewność odważników (suma arytmetyczna U/k każdego odważnika, ponieważ odważniki są skorelowane), dryft (suma arytmetyczna), wypór powietrza oraz mimośrodowość proporcjonalna do obciążenia. Warunki środowiskowe są rejestrowane w przebiegu wykonania i utrwalane we wzorcowaniu. Współczynnik rozszerzenia przyjmuje się przy efektywnych stopniach swobody obciętych do liczby całkowitej poniżej, jak przepisują EA-4/02 i NIT-DICLA-021 (metoda jest napisana dla laboratoriów akredytowanych według zasad EA lub Cgcre); gdy dominuje udział prostokątny, a współczynnik tego rozkładu pokrywa deklarowane prawdopodobieństwo z dokładnością do 0,5 punktu procentowego, jest to ten współczynnik. Powtarzalność każdego punktu pochodzi z badania powtarzalności. Wypór wchodzi jako prostokątny o danej połowie szerokości (postać równań wyporu z cg-18), a nie jako normalna niepewność standardowa jak w szablonie przyrządu ważącego: gdy dominuje, a pozostałe składowe razem wynoszą co najwyżej 0,114 jego wartości, k wynosi 1,65 zamiast około 2,00, a U jest mniejsze o około 17 % (w przykładzie 150 g z cg-18: 0,00221 g wobec 0,00267 g).",
  "field.pontos_indicacao.label": "Wyniki wskazań",
  "field.pontos_indicacao.phaseBlockLabel": "Wskazanie",
  "field.pontos_indicacao.column.carga_nominal.label": "Obciążenie nominalne",
  "field.pontos_indicacao.column.valor_padrao.label": "Wartość umowna",
  "field.pontos_indicacao.column.composicao.label": "Zestaw odważników",
  "field.pontos_indicacao.column.divisao.label": "Zastosowana działka",
  "field.pontos_indicacao.column.incerteza_padrao_pesos.label":
    "Suma niepewności standardowych odważników (U/k każdego odważnika)",
  "field.pontos_indicacao.column.efeito_empuxo.label": "Wpływ wyporu",
  "field.pontos_indicacao.column.deriva_pesos.label":
    "Granica dryfu odważników (D)",
  "field.pontos_indicacao.column.antes_leitura_1.label": "Odczyt 1",
  "field.pontos_indicacao.column.antes_leitura_2.label": "Odczyt 2",
  "field.pontos_indicacao.column.antes_leitura_3.label": "Odczyt 3",
  "field.pontos_indicacao.column.apos_leitura_1.label": "Odczyt 1",
  "field.pontos_indicacao.column.apos_leitura_2.label": "Odczyt 2",
  "field.pontos_indicacao.column.apos_leitura_3.label": "Odczyt 3",
  "field.repetibilidade.label": "Powtarzalność",
  "field.repetibilidade.phaseBlockLabel": "Powtarzalność",
  "field.repetibilidade.column.condicao.label": "Warunek",
  "field.repetibilidade.column.leitura_1.label": "Odczyt 1",
  "field.repetibilidade.column.leitura_2.label": "Odczyt 2",
  "field.repetibilidade.column.leitura_3.label": "Odczyt 3",
  "field.repetibilidade.column.leitura_4.label": "Odczyt 4",
  "field.repetibilidade.column.leitura_5.label": "Odczyt 5",
  "field.repetibilidade.column.apos_leitura_1.label": "Odczyt 1",
  "field.repetibilidade.column.apos_leitura_2.label": "Odczyt 2",
  "field.repetibilidade.column.apos_leitura_3.label": "Odczyt 3",
  "field.repetibilidade.column.apos_leitura_4.label": "Odczyt 4",
  "field.repetibilidade.column.apos_leitura_5.label": "Odczyt 5",
  "field.excentricidade.label":
    "Mimośrodowość (pierwszy wiersz: obciążenie w środku)",
  "field.excentricidade.phaseBlockLabel": "Mimośrodowość",
  "field.excentricidade.column.posicao.label": "Położenie",
  "field.excentricidade.column.antes.label": "Przed adiustacją",
  "field.excentricidade.column.apos.label": "Po adiustacji",
  "field.divisao_zero.label": "Działka przy zerze (d₀)",
  "field.carga_excentricidade.label": "Obciążenie próby mimośrodowości",
  "field.observacao.label": "Uwagi",
  "formula.media_indicacao_antes.label": "Średnia w punkcie przed adiustacją",
  "formula.media_indicacao_apos.label": "Średnia w punkcie po adiustacji",
  "formula.repetibilidade_desvio.label": "Powtarzalność dla warunku",
  "formula.maior_repetibilidade.label": "Największa wartość powtarzalności",
  "formula.repetibilidade_desvio_apos.label":
    "Powtarzalność po adiustacji dla warunku",
  "formula.desvio_excentricidade_antes.label":
    "Różnica względem wskazania w środku przed adiustacją (ΔI_ecc)",
  "formula.desvio_excentricidade_antes_abs.label":
    "Bezwzględna odchyłka mimośrodowości przed adiustacją",
  "formula.desvio_excentricidade_apos_abs.label":
    "Bezwzględna odchyłka mimośrodowości po adiustacji",
  "formula.maior_desvio_excentricidade_antes.label":
    "Największa odchyłka mimośrodowości przed adiustacją",
  "formula.desvio_excentricidade_apos.label":
    "Różnica względem wskazania w środku po adiustacji (ΔI_ecc)",
  "formula.maior_desvio_excentricidade_apos.label":
    "Największa odchyłka mimośrodowości po adiustacji",
  "formula.repetibilidade_media.label":
    "Średnia z badania powtarzalności dla warunku",
  "formula.repetibilidade_variancia.label":
    "Wariancja pojedynczego odczytu dla warunku (s²)",
  "formula.maior_variancia_repetibilidade.label":
    "Największa wariancja pojedynczego odczytu (s²)",
  "formula.repetibilidade_media_apos.label":
    "Średnia z badania powtarzalności po adiustacji dla warunku",
  "formula.repetibilidade_variancia_apos.label":
    "Wariancja pojedynczego odczytu po adiustacji dla warunku (s²)",
  "formula.maior_variancia_repetibilidade_apos.label":
    "Największa wariancja pojedynczego odczytu po adiustacji (s²)",
  "formula.maior_repetibilidade_apos.label":
    "Największa powtarzalność po adiustacji",
  "formula.limite_excentricidade_antes.label":
    "Połowa szerokości mimośrodowości przed adiustacją",
  "formula.limite_excentricidade_apos.label":
    "Połowa szerokości mimośrodowości po adiustacji",
  "model.erro_indicacao_antes.label": "Błąd wskazania przed adiustacją",
  "model.erro_indicacao_apos.label": "Błąd wskazania po adiustacji",
  "model.erro_indicacao_antes.quantity.I.label":
    "Średnia z trzech odczytów punktu",
  "model.erro_indicacao_antes.quantity.m_c.label": "Wartość umowna odważników",
  "model.erro_indicacao_antes.quantity.dI_dig0.label":
    "Zaokrąglenie przy zerze",
  "model.erro_indicacao_antes.quantity.dI_digL.label":
    "Zaokrąglenie pod obciążeniem",
  "model.erro_indicacao_antes.quantity.dI_rep.label":
    "Powtarzalność średniej z trzech odczytów",
  "model.erro_indicacao_antes.quantity.dI_ecc.label": "Mimośrodowość",
  "model.erro_indicacao_antes.quantity.dm_B.label": "Wypór powietrza",
  "model.erro_indicacao_antes.quantity.dm_D.label": "Dryft odważników",
  "model.erro_indicacao_apos.quantity.I.label":
    "Średnia z trzech odczytów punktu",
  "model.erro_indicacao_apos.quantity.m_c.label": "Wartość umowna odważników",
  "model.erro_indicacao_apos.quantity.dI_dig0.label": "Zaokrąglenie przy zerze",
  "model.erro_indicacao_apos.quantity.dI_digL.label":
    "Zaokrąglenie pod obciążeniem",
  "model.erro_indicacao_apos.quantity.dI_rep.label":
    "Powtarzalność średniej z trzech odczytów",
  "model.erro_indicacao_apos.quantity.dI_ecc.label": "Mimośrodowość",
  "model.erro_indicacao_apos.quantity.dm_B.label": "Wypór powietrza",
  "model.erro_indicacao_apos.quantity.dm_D.label": "Dryft odważników",
};
