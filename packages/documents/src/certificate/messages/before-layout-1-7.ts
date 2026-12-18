import type { CertificateTextLanguage } from "@calibra-facil/shared/certificate-language";

import type { CertificateMessages } from "./pt-BR.js";

const es: Partial<CertificateMessages> = {
  fieldCapacity: "Capacidad",
  coveragePerPointStudent:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k, indicado para cada punto en la tabla de resultados, que para una distribución t con los grados de libertad efectivos ν(eff) indicados en la tabla de resultados corresponde a {probability}.",
  coveragePerPointNormal:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k, indicado para cada punto en la tabla de resultados, que corresponde a {probability}.",
  coverageInfiniteDof:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k = {k}, con ν(eff) = ∞ grados de libertad efectivos, que para una distribución normal corresponde a {probability}.",
  coverageStudentDof:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k = {k}, que para una distribución t con ν(eff) = {dof} grados de libertad efectivos corresponde a {probability}.",
  coverageStudentPerPointDof:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k = {k}, que para una distribución t con los grados de libertad efectivos ν(eff) indicados para cada punto en la tabla de resultados corresponde a {probability}.",
  coverageStudentDofAbove:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k = {k}, que para una distribución t con más de {cap} grados de libertad efectivos (ν(eff) > {cap}) corresponde a {probability}.",
  coverageFactorStated:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k = {k}.",
  coverageFactorPerPoint:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k, indicado para cada punto en la tabla de resultados.",
};

export const TEXT_BEFORE_LAYOUT_1_7: Partial<
  Record<CertificateTextLanguage, Partial<CertificateMessages>>
> = {
  es,
  "es-MX": es,
  pl: {
    coveragePerPointStudent:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k podany dla każdego punktu w tabeli wyników, który dla rozkładu t z efektywną liczbą stopni swobody ν(eff) podaną w tabeli wyników odpowiada {probability}.",
    coveragePerPointNormal:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k podany dla każdego punktu w tabeli wyników, który odpowiada {probability}.",
    coverageInfiniteDof:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k = {k} przy efektywnej liczbie stopni swobody ν(eff) = ∞, który dla rozkładu normalnego odpowiada {probability}.",
    coverageStudentDof:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k = {k}, który dla rozkładu t z efektywną liczbą stopni swobody ν(eff) = {dof} odpowiada {probability}.",
    coverageStudentPerPointDof:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k = {k}, który dla rozkładu t z efektywną liczbą stopni swobody ν(eff) podaną dla każdego punktu w tabeli wyników odpowiada {probability}.",
    coverageStudentDofAbove:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k = {k}, który dla rozkładu t z efektywną liczbą stopni swobody większą niż {cap} (ν(eff) > {cap}) odpowiada {probability}.",
    coverageFactorStated:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k = {k}.",
    coverageFactorPerPoint:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k podany dla każdego punktu w tabeli wyników.",
  },
  "fr-CA": {
    fieldCapacity: "Capacité",
  },
  nl: {
    fieldCapacity: "Capaciteit",
    fieldDivision: "Schaalwaarde",
  },
  "pt-PT": {
    fieldCapacity: "Alcance máximo",
  },
};
