import type { CertificateTextLanguage } from "@calibra-facil/shared/certificate-language";

import type { CertificateMessages } from "./pt-BR.js";

const es: Partial<CertificateMessages> = {
  fieldCapacity: "Capacidad",
  coverageNoFactor:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k, indicado para cada punto en la tabla de resultados, correspondiente a {probability}.",
  coveragePerPointStudent:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k, indicado para cada punto en la tabla de resultados, que para una distribución t con los grados de libertad efectivos ν(eff) indicados en la tabla de resultados corresponde a {probability}.",
  coveragePerPointNormal:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k, indicado para cada punto en la tabla de resultados, que corresponde a {probability}.",
  coverageNormal:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k = {k}, que para una distribución normal corresponde a {probability}.",
  coverageStudent:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k = {k}, que para una distribución t corresponde a {probability}.",
  coverageInfiniteDof:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k = {k}, con ν(eff) = ∞ grados de libertad efectivos, que para una distribución normal corresponde a {probability}.",
  coverageStudentDof:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k = {k}, que para una distribución t con ν(eff) = {dof} grados de libertad efectivos corresponde a {probability}.",
  coverageStudentPerPointDof:
    "La incertidumbre de medida declarada es la incertidumbre expandida, obtenida multiplicando la incertidumbre típica combinada por el factor de cobertura k = {k}, que para una distribución t con los grados de libertad efectivos ν(eff) indicados para cada punto en la tabla de resultados corresponde a {probability}.",
};

export const TEXT_BEFORE_LAYOUT_1_7: Partial<
  Record<CertificateTextLanguage, Partial<CertificateMessages>>
> = {
  es,
  "es-MX": es,
  pl: {
    coverageNoFactor:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k podany dla każdego punktu w tabeli wyników, co odpowiada {probability}.",
    coveragePerPointStudent:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k podany dla każdego punktu w tabeli wyników, który dla rozkładu t z efektywną liczbą stopni swobody ν(eff) podaną w tabeli wyników odpowiada {probability}.",
    coveragePerPointNormal:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k podany dla każdego punktu w tabeli wyników, który odpowiada {probability}.",
    coverageNormal:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k = {k}, który dla rozkładu normalnego odpowiada {probability}.",
    coverageStudent:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k = {k}, który dla rozkładu t odpowiada {probability}.",
    coverageInfiniteDof:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k = {k} przy efektywnej liczbie stopni swobody ν(eff) = ∞, który dla rozkładu normalnego odpowiada {probability}.",
    coverageStudentDof:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k = {k}, który dla rozkładu t z efektywną liczbą stopni swobody ν(eff) = {dof} odpowiada {probability}.",
    coverageStudentPerPointDof:
      "Podana niepewność pomiaru jest niepewnością rozszerzoną, otrzymaną przez pomnożenie złożonej niepewności standardowej przez współczynnik rozszerzenia k = {k}, który dla rozkładu t z efektywną liczbą stopni swobody ν(eff) podaną dla każdego punktu w tabeli wyników odpowiada {probability}.",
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
