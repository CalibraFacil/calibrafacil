import type { TemplateTranslation } from "../../types";

export const ptPT: TemplateTranslation = {
  name: "Calibração de Termo-higrómetro (HR) por Erro de Indicação",
  description:
    "Calibração de termo-higrómetros em humidade relativa por comparação com uma referência de ponto de orvalho. A HR de referência é calculada por UR = 100·e_w(t_d)/e_w(t) com a fórmula de Magnus (WMO CIMO Anexo 4.B, sobre água, válida de −45 a 60 °C); o erro de indicação é E = HR indicada − HR de referência. A incerteza-padrão combinada é propagada pelo motor GUM através dos termos exp() (EA-4/02) e inclui um termo de aproximação da própria fórmula de Magnus (limite de desvio retangular). O fator de expansão é k = 2: como todas as entradas são de Tipo B, ν_eff = ∞ (EA-4/02 Anexo E) e a Tabela E.1 dá k = 2,00. Rascunho pendente de revisão metrológica.",
  "field.pontos_umidade.label": "Pontos de calibração de humidade",
  "field.pontos_umidade.column.temperatura.label": "Temperatura do ar (t)",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Ponto de orvalho de referência (t_d)",
  "field.pontos_umidade.column.leitura_ur.label": "Humidade relativa indicada",
  "formula.es_t.label": "Pressão de saturação à temperatura do ar (e_w(t))",
  "formula.es_td.label": "Pressão de vapor no ponto de orvalho (e_w(t_d))",
  "formula.ur_referencia.label": "HR de referência",
  "model.erro_ur.label": "Erro de indicação de HR (E)",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "A HR de referência é calculada a partir do ponto de orvalho e da temperatura do ar pela fórmula de Magnus (WMO CIMO Anexo 4.B): UR = 100·e_w(t_d)/e_w(t), com e_w(T) = 6,112·exp(17,62·T/(243,12+T)) hPa. O erro de indicação é E = HR indicada − HR de referência. A fórmula sobre água é válida de −45 a 60 °C (WMO Anexo 4.B); abaixo de 0 °C aplica-se o conjunto sobre gelo, fora do âmbito deste método.",
  "certificate.section.1.title": "CONVENÇÕES",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Pressão de vapor de saturação sobre água (Magnus, WMO Anexo 4.B, válida de −45 a 60 °C).",
  "certificate.section.1.item.1.term": "t_d",
  "certificate.section.1.item.1.definition": "Ponto de orvalho de referência.",
  "certificate.section.1.item.2.term": "E",
  "certificate.section.1.item.2.definition":
    "Erro de indicação de HR (indicada − referência).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incerteza expandida (U = k·u_c, k = 2).",
  "certificate.section.1.item.4.term": "k",
  "certificate.section.1.item.4.definition":
    "Fator de expansão igual a 2 (todas as entradas são de Tipo B, ν_eff = ∞; EA-4/02 §5.1, Anexo E, Tabela E.1).",
  "certificate.section.2.title": "INCERTEZA DE MEDIÇÃO",
  "certificate.section.2.paragraph.0":
    "A incerteza-padrão combinada é propagada segundo a EA-4/02 a partir das incertezas de entrada (HR indicada, temperatura, ponto de orvalho) através dos termos exp() da fórmula de Magnus, somada à incerteza de aproximação da própria fórmula (limite de desvio modelado como distribuição retangular).",
  "certificate.section.2.paragraph.1":
    "A incerteza expandida é U = k·u_c com k = 2. Como todas as grandezas de entrada são de Tipo B, os graus de liberdade efetivos são infinitos (EA-4/02 Anexo E) e a Tabela E.1 fornece k = 2,00, condição compatível com a §5.1 (distribuição normal e incerteza fiável).",
  "certificate.section.3.item.0":
    "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração.",
  "certificate.section.3.item.1":
    "Este certificado não tem validade para efeitos de metrologia legal.",
  "scenario.ponto_23C_orvalho12C.label":
    "Ponto: ar 23 °C, orvalho 12 °C, indicado 50,5 %RH (no domínio, −45…60 °C)",
  "scenario.envelope_90C.label":
    "Caso-limite (FORA DO DOMÍNIO −45…60 °C): ar 90 °C, orvalho 85 °C — apenas teste numérico do motor",
  "governance.summary":
    "Calibração de termo-higrómetro (humidade relativa) por erro de indicação face a uma referência de ponto de orvalho, pela fórmula de Magnus da pressão de vapor de saturação (válida de −45 a 60 °C sobre água). A incerteza-padrão é propagada através dos termos exp() do motor GUM (sem coeficientes de sensibilidade derivados manualmente) e inclui um termo de aproximação da própria fórmula. O fator k = 2 é DECIDIDO: todas as entradas são de Tipo B, logo ν_eff = ∞ e a Tabela E.1 da EA-4/02 dá k = 2,00. RASCUNHO pendente de revisão metrológica.",
  "governance.measurand":
    "E = HR indicada − HR de referência; UR_ref = 100·e_w(t_d)/e_w(t) por Magnus (WMO CIMO Anexo 4.B, sobre água, −45 a 60 °C)",
  "governance.source.0.section":
    "Anexo 4.B — pressão de saturação sobre água e_w(t) = 6.112·exp(17.62·t/(243.12 + t)) hPa, válida de −45 a 60 °C; RH = 100·e'_w(p,t_d)/e'_w(p,t)",
  "governance.source.0.title": "WMO No. 8 (Guia CIMO)",
  "governance.source.0.edition": "ed. 2018 (Vol. I)",
  "governance.source.1.section":
    "página oficial do guia (acesso aos volumes/capítulos)",
  "governance.source.1.title": "WMO No. 8 (Guia CIMO) — página do programa",
  "governance.source.1.edition": "OMM/CIMO",
  "governance.source.2.section":
    "erro relativo máximo de 0,597 % do conjunto 6,112/17,62/243,12 sobre água (−40 a 50 °C) — fonte do termo de aproximação, NÃO da WMO",
  "governance.source.2.title":
    "Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601",
  "governance.source.2.edition": "Tabela III (conjunto SA90)",
  "governance.source.3.section":
    "k=2 para distribuição normal e fiável + Anexo E (Tipo B ⇒ ν=∞) + Tabela E.1 (ν=∞ ⇒ k=2,00)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "WMO No. 8 Anexo 4.B",
  "governance.conformance.0.note":
    "Modelo: UR_ref = 100·e_w(t_d)/e_w(t) (pressão de vapor real no ponto de orvalho de referência t_d sobre a pressão de saturação à temperatura do ar t); E = UR_ind − UR_ref. O multiplicador 6,112 hPa e o fator de intensificação f(p) cancelam-se na razão.",
  "governance.conformance.1.ref": "WMO No. 8 Anexo 4.B",
  "governance.conformance.1.note":
    "Domínio de validade: a fórmula sobre água é válida de −45 a 60 °C (fase pura). Abaixo de 0 °C existe um conjunto distinto sobre gelo (6,112·exp(22,46·t/(272,62 + t)), de −65 a 0 °C), aqui não modelado.",
  "governance.conformance.2.ref": "Alduchov & Eskridge (1996) Tabela III",
  "governance.conformance.2.note":
    "O conjunto 6,112/17,62/243,12 é o de Sonntag-1990 (SA90); o seu erro relativo máximo é 0,597 % entre −40 e 50 °C (pior caso perto de −35 °C). É um LIMITE de desvio, modelado como semiamplitude retangular a = 0,597 % ⇒ u = a/√3 (ν = ∞) sobre a HR de referência. Este número NÃO consta do anexo da WMO.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Anexo E + Tabela E.1",
  "governance.conformance.3.note":
    "Fator de expansão DECIDIDO: como nenhuma entrada é de Tipo A com poucas observações, a EA-4/02 considera a estimativa suficientemente fiável; sendo todas de Tipo B, ν_eff = ∞ (Anexo E) e a Tabela E.1 dá k = 2,00, compatível com o k = 2 que a EA-4/02 admite para uma distribuição normal e fiável. Por isso k é fixado em 2 no modelo.",
  "governance.conformance.4.ref": "EA-4/02 M:2022",
  "governance.conformance.4.note":
    "A incerteza-padrão é propagada a partir das entradas (HR indicada, temperatura, ponto de orvalho) através dos termos exp() da fórmula de Magnus, somada ao termo de aproximação; a expandida é U = k·u_c (sensibilidades simbólicas, sem coeficientes derivados manualmente).",
  "governance.verificar.0.ref": "Alduchov & Eskridge (1996) Tabela III",
  "governance.verificar.0.item":
    "VALOR a confirmar: a semiamplitude do termo de aproximação de Magnus (c_aprox). Por omissão 0,597 % (limite máximo de −40 a 50 °C, conjunto SA90), retangular ⇒ u = a/√3, ν = ∞. Nos pontos de utilização típicos o desvio é inferior a este pior caso — o metrologista pode justificar um valor menor. Atribuído a Alduchov & Eskridge, NÃO à WMO.",
  "governance.verificar.1.ref": "WMO No. 8 Anexo 4.B",
  "governance.verificar.1.item":
    "Os coeficientes de Magnus (6,112 hPa, 17,62, 243,12 °C) coincidem EXATAMENTE com o conjunto sobre água do Anexo 4.B — não devem ser alterados.",
  "governance.verificar.2.ref": "WMO No. 8 Anexo 4.B",
  "governance.verificar.2.item":
    "Domínio de validade: este método cobre apenas a fase sobre água, de −45 a 60 °C. Abaixo de 0 °C usa-se o conjunto sobre gelo (fora do âmbito). Mantenha os pontos de calibração entre −45 e 60 °C.",
  "governance.verificar.3.item":
    "As incertezas-padrão de entrada são valores representativos provisórios (defina-as a partir dos certificados do higrómetro de espelho de ponto de orvalho / termómetro / resolução do equipamento).",
  "governance.verificar.4.ref": "EA-4/02 M:2022 Anexo E",
  "governance.verificar.4.item":
    "k = 2 é decidido (todas as entradas de Tipo B ⇒ ν_eff = ∞ ⇒ a Tabela E.1 dá 2,00), não presumido. Se um dia entrar um termo de Tipo A com poucas observações (p. ex. uma coluna de leituras repetidas), remova o coverageFactor fixo para que o motor derive k por t de Student (ν_eff).",
  "governance.verificar.5.item":
    "Pressuposto t_d ≈ t_água; sem termo de gradiente de temperatura entre o sensor e a referência.",
  "governance.verificar.6.item":
    "Resolução e instabilidade a curto prazo da leitura do equipamento.",
  "governance.verificar.7.item":
    "Incerteza-padrão do termómetro de referência.",
  "governance.verificar.8.item":
    "Incerteza-padrão do higrómetro de espelho de ponto de orvalho de referência.",
  "governance.verificar.9.item":
    "O campo procedureCode usa um traço (—) como marcador de posição; defina o código do procedimento do laboratório no conteúdo do certificado.",
  "governance.omitted.0.appliesWhen": "temperatura abaixo de 0 °C",
  "governance.omitted.0.ref": "WMO No. 8 Anexo 4.B",
  "governance.omitted.0.component":
    "Coeficientes de Magnus sobre gelo (conjunto de coeficientes diferente)",
  "governance.omitted.1.appliesWhen":
    "gradiente térmico relevante entre o sensor e a referência",
  "governance.omitted.1.ref": "WMO No. 8 Anexo 4.B",
  "governance.omitted.1.component":
    "Termo de gradiente de temperatura (pressuposto t_d ≈ t_água)",
  "governance.workedExample.source":
    "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele",
};
