import type { TemplateTranslation } from "../../types";

export const pl: TemplateTranslation = {
  name: "Wzorcowanie wag ze spójnością pomiarową",
  description:
    "Przykładowa metoda oparta na arkuszu laboratorium pilotażowego do spójnego pomiarowo wzorcowania wag, obejmująca wskazanie przed adiustacją i po niej, powtarzalność, mimośrodowość, zestaw odważników i budżet niepewności według EURAMET cg-18 v4.0 i DOQ-CGCRE-097: rozdzielczość przy zerze i przy obciążeniu, powtarzalność, niepewność odważników (suma arytmetyczna U/k każdego odważnika, ponieważ odważniki są skorelowane), dryft (suma arytmetyczna), wypór powietrza oraz mimośrodowość proporcjonalna do obciążenia. Warunki środowiskowe są rejestrowane w przebiegu wykonania i utrwalane we wzorcowaniu.",
  "field.pontos_indicacao.label": "Wyniki wskazań",
  "field.pontos_indicacao.phaseBlockLabel": "Wskazanie",
  "field.pontos_indicacao.column.carga_nominal.label": "Obciążenie nominalne",
  "field.pontos_indicacao.column.valor_padrao.label": "Wartość umowna",
  "field.pontos_indicacao.column.composicao.label": "Zestaw odważników",
  "field.pontos_indicacao.column.divisao.label": "Zastosowana działka",
  "field.pontos_indicacao.column.incerteza_padrao_pesos.label":
    "Suma niepewności standardowych odważników (U/k każdego odważnika)",
  "field.pontos_indicacao.column.efeito_empuxo.label": "Wpływ wyporu",
  "field.pontos_indicacao.column.deriva_pesos.label": "Dryf odważników",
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
  "field.excentricidade.label": "Mimośrodowość",
  "field.excentricidade.phaseBlockLabel": "Mimośrodowość",
  "field.excentricidade.column.posicao.label": "Położenie",
  "field.excentricidade.column.antes.label": "Przed adiustacją",
  "field.excentricidade.column.apos.label": "Po adiustacji",
  "field.divisao_zero.label": "Działka przy zerze (d₀)",
  "field.carga_excentricidade.label": "Obciążenie próby mimośrodowości",
  "field.observacao.label": "Uwagi",
  "formula.media_indicacao_antes.label": "Średnia w punkcie przed adiustacją",
  "formula.erro_indicacao_antes.label": "Błąd wskazania przed adiustacją",
  "formula.u_resolucao_zero.label": "Niepewność rozdzielczości przy zerze",
  "formula.u_resolucao.label": "Niepewność rozdzielczości przy obciążeniu",
  "formula.var_repetibilidade_indicacao_antes.label":
    "Wariancja powtarzalności wskazania przed adiustacją",
  "formula.u_repetibilidade_indicacao_antes.label":
    "Niepewność powtarzalności przed adiustacją",
  "formula.u_incerteza_pesos.label": "Niepewność odważników wzorcowych",
  "formula.u_empuxo.label": "Niepewność od wpływu wyporu",
  "formula.u_deriva.label": "Niepewność od dryfu odważników",
  "formula.u_excentricidade_antes.label":
    "Niepewność mimośrodowości przed adiustacją",
  "formula.var_combinada_antes.label": "Wariancja złożona przed adiustacją",
  "formula.u_combinada_antes.label":
    "Niepewność standardowa złożona przed adiustacją",
  "formula.veff_antes.label":
    "Efektywna liczba stopni swobody przed adiustacją",
  "formula.fator_k_antes.label": "Współczynnik rozszerzenia przed adiustacją",
  "formula.incerteza_expandida_antes.label":
    "Niepewność rozszerzona przed adiustacją",
  "formula.media_indicacao_apos.label": "Średnia w punkcie po adiustacji",
  "formula.erro_indicacao_apos.label": "Błąd wskazania po adiustacji",
  "formula.var_repetibilidade_indicacao_apos.label":
    "Wariancja powtarzalności wskazania po adiustacji",
  "formula.u_repetibilidade_indicacao_apos.label":
    "Niepewność powtarzalności po adiustacji",
  "formula.u_excentricidade_apos.label":
    "Niepewność mimośrodowości po adiustacji",
  "formula.var_combinada_apos.label": "Wariancja złożona po adiustacji",
  "formula.u_combinada_apos.label":
    "Niepewność standardowa złożona po adiustacji",
  "formula.veff_apos.label": "Efektywna liczba stopni swobody po adiustacji",
  "formula.fator_k_apos.label": "Współczynnik rozszerzenia po adiustacji",
  "formula.incerteza_expandida_apos.label":
    "Niepewność rozszerzona po adiustacji",
  "formula.repetibilidade_desvio.label": "Powtarzalność dla warunku",
  "formula.maior_repetibilidade.label": "Największa wartość powtarzalności",
  "formula.repetibilidade_desvio_apos.label":
    "Powtarzalność po adiustacji dla warunku",
  "formula.desvio_excentricidade_antes.label":
    "Odchyłka mimośrodowości przed adiustacją",
  "formula.desvio_excentricidade_antes_abs.label":
    "Bezwzględna odchyłka mimośrodowości przed adiustacją",
  "formula.desvio_excentricidade_apos_abs.label":
    "Bezwzględna odchyłka mimośrodowości po adiustacji",
  "formula.maior_desvio_excentricidade_antes.label":
    "Największa odchyłka mimośrodowości przed adiustacją",
  "formula.desvio_excentricidade_apos.label":
    "Odchyłka mimośrodowości po adiustacji",
  "formula.maior_desvio_excentricidade_apos.label":
    "Największa odchyłka mimośrodowości po adiustacji",
};
