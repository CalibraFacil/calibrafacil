import type { TemplateTranslation } from "../../types";

export const ptPT: TemplateTranslation = {
  name: "Calibração de Força por Erro de Indicação",
  description:
    "Calibração de instrumentos de medição de força (dinamómetros/células de carga) por comparação direta com uma força de referência. Erro de indicação E = leitura média − valor de referência; incerteza expandida que combina, por soma quadrática, a repetibilidade (Tipo A), a resolução (contada duas vezes → triangular r/√6), a contribuição do padrão (W_cal/2 com o k do certificado), a deriva de sensibilidade e a temperatura (EURAMET cg-04 eq. 26). Fator de expansão k por Welch–Satterthwaite + t de Student a 95,45 % (EA-4/02 Anexo E). Rascunho pendente de revisão metrológica.",
  "field.pontos_forca.label": "Pontos de calibração de força",
  "field.pontos_forca.column.valor_referencia.label":
    "Força de referência (valor convencional)",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Incerteza expandida do padrão (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Fator k do certificado do padrão",
  "field.pontos_forca.column.resolucao.label": "Resolução do instrumento",
  "field.pontos_forca.column.u_deriva.label":
    "Incerteza da deriva de sensibilidade (u_drift)",
  "field.pontos_forca.column.u_temperatura.label":
    "Incerteza devida ao efeito da temperatura (u_TCS)",
  "field.pontos_forca.column.leitura_1.label": "Leitura 1",
  "field.pontos_forca.column.leitura_2.label": "Leitura 2",
  "field.pontos_forca.column.leitura_3.label": "Leitura 3",
  "model.erro_forca.label": "Erro de indicação (E)",
  "model.erro_forca.quantity.F_i.label": "Indicação média do instrumento",
  "model.erro_forca.quantity.F_ref.label": "Força de referência",
  "model.erro_forca.quantity.dF_res_zero.label": "Resolução da leitura do zero",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Resolução da leitura sob carga",
  "model.erro_forca.quantity.dF_deriva.label": "Deriva da sensibilidade",
  "model.erro_forca.quantity.dF_temperatura.label": "Efeito da temperatura",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "A calibração é realizada por comparação direta entre a força de referência aplicada e a indicação do instrumento. O erro de indicação é E = indicação média − valor de referência (EURAMET cg-04 §6 / ISO 376).",
  "certificate.section.1.title": "CONVENÇÕES",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valor convencional da força de referência.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Erro de indicação (indicação − VC).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incerteza expandida (U = k·u_c), com k indicado junto do resultado.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Fator de expansão por t de Student a ≈95,45 % (Welch–Satterthwaite); varia com os graus de liberdade efetivos.",
  "certificate.section.2.title": "INCERTEZA DE MEDIÇÃO",
  "certificate.section.2.paragraph.0":
    "A incerteza-padrão combinada foi determinada segundo a EURAMET cg-04 §7.1 (eq. 26) e a EA-4/02, combinando por soma quadrática as contribuições da repetibilidade (Tipo A), da resolução (contada no zero e na carga), do padrão de referência, da deriva de sensibilidade e do efeito da temperatura.",
  "certificate.section.2.paragraph.1":
    "A incerteza expandida é U = k·u_c, sendo o fator de expansão k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t de Student para uma probabilidade de expansão de aproximadamente 95,45 % (EA-4/02 Anexo E). Como o ensaio usa 3 leituras (menos de 10 observações), um k = 2 fixo não é aplicável (EA-4/02 §5.3): k tende para 2 quando os termos de Tipo B predominam e aumenta quando a repetibilidade predomina. Quando uma contribuição retangular domina (as restantes somam no máximo 0,3 dela), k é o fator da distribuição retangular, 1,65 para 95 % (EA-4/02 §S9.14).",
  "certificate.section.2.paragraph.2":
    "As contribuições situacionais da EURAMET cg-04 §7.1 (reversibilidade/histerese, carregamento nas extremidades, componentes parasitas/reprodutibilidade, perfil tempo-carga, aproximações à equação de interpolação, indicador substituto, força dinâmica e efeitos eletromagnéticos) são incluídas pelo laboratório quando aplicáveis — ver a lista “Componentes omitidos” do método, que indica onde e quando cada uma se aplica.",
  "certificate.section.3.item.0":
    "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração.",
  "certificate.section.3.item.1":
    "Este certificado não tem validade para efeitos de metrologia legal.",
  "scenario.ponto_1kN.label":
    "Ponto de 1 kN, U_padrão 0,5 N (k=2), resolução 0,1 N",
  "scenario.ponto_1kN_repeti_domina.label":
    "Ponto de 1 kN com U_padrão 0,01 N — a repetibilidade domina",
  "governance.summary":
    "Calibração de força por erro de indicação (dinamómetro / célula de carga) por comparação direta com uma força de referência. RASCUNHO pendente de revisão metrológica: modela a repetibilidade, a resolução (no zero e na carga), o padrão de referência, a deriva e a temperatura; as restantes contribuições da cg-04 são situacionais (ver Componentes omitidos).",
  "governance.measurand": "E = leitura média − força de referência",
  "governance.source.0.section": "eq. (26) + Anexo A eq. (19) + Anexo B",
  "governance.source.0.title": "EURAMET cg-04",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Anexo E (eq. E.1 + Tabela E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "cg-04 v3.0 eq. (26)",
  "governance.conformance.0.note":
    "As contribuições são somadas em quadratura (RSS) e a incerteza expandida é W = k·w_c. Este modelo soma desta forma a repetibilidade, a resolução, o padrão de referência, a deriva de sensibilidade e a temperatura; o k é calculado, não fixado em 2.",
  "governance.conformance.1.ref": 'cg-04 v3.0 ("Calibration uncertainty")',
  "governance.conformance.1.note":
    "A contribuição do padrão de referência é W_cal/2 — metade da incerteza expandida da Secção 6, ou seja, a incerteza expandida do certificado dividida pelo fator k DESSE certificado. Por isso u_referencia = incerteza_referencia / k_referencia (o k é indicado, não presumido).",
  "governance.conformance.2.ref":
    "cg-04 v3.0 Anexo A eq. (19) + Anexo B (w_res)",
  "governance.conformance.2.note":
    "A resolução do indicador é contada DUAS vezes (leitura no zero E na carga), cada parcela retangular r/(2√3), em quadratura — o que equivale a uma distribuição triangular r/√6. Por isso u_resolucao = resolucao/√6 (e não resolucao/√12).",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Anexo E",
  "governance.conformance.3.note":
    "Um k = 2 fixo exige que nenhum termo de Tipo A provenha de menos de dez observações. Como o ensaio usa 3 leituras (ν = n−1 = 2), o k é obtido pelo ν_eff de Welch–Satterthwaite (eq. E.1) e pelo t de Student a 95,45 % (Tabela E.1); os termos de Tipo B têm ν=∞.",
  "governance.conformance.4.ref": "cg-04 v3.0 / ISO 376",
  "governance.conformance.4.note":
    "O modelo de erro de indicação E = indicação média − valor de referência segue a calibração de instrumentos de medição de força (ISO 376) descrita na Secção 6.",
  "governance.conformance.5.ref":
    "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
  "governance.conformance.5.note":
    "Regra declarada para os graus de liberdade do fator de expansão: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de expansão e como o GUM admite; o certificado imprime esse inteiro. Este método foi escrito para laboratórios acreditados segundo as regras da EA ou da Cgcre; fora delas, o GUM também admite a regra fracionária, que o laboratório pode declarar no método.",
  "governance.conformance.6.ref":
    "EA-4/02 e EURAMET cg-18 (contribuição dominante)",
  "governance.conformance.6.note":
    "Escolha declarada quando uma contribuição retangular, triangular ou em U domina (as restantes somam no máximo 0,3 dela): o fator dessa distribuição. A saída tem então essencialmente a distribuição dessa contribuição e o método dos graus de liberdade efetivos não se aplica; k é o fator da distribuição para a probabilidade declarada (1,65 para a retangular a 95 %), e o certificado indica de que distribuição ele provém. O motor identifica a contribuição dominante; o ecrã de revisão mostra-a.",
  "governance.verificar.0.ref": "cg-04 v3.0 (w_drift)",
  "governance.verificar.0.item":
    "VALOR a indicar: incerteza-padrão da deriva de sensibilidade (u_deriva). Retangular, ± a maior variação entre calibrações consecutivas dividida por √3. Use 0 apenas se não existir histórico de deriva; caso contrário, indique o valor do seu instrumento.",
  "governance.verificar.1.ref": "cg-04 v3.0 eq. (29) (w_TCS)",
  "governance.verificar.1.item":
    "VALOR a indicar: incerteza-padrão devida ao efeito da temperatura na sensibilidade (u_temperatura), eq. 29, retangular. Use 0 quando o instrumento for utilizado à temperatura de calibração; fora dela, indique o valor a partir do coeficiente TCS do seu sensor.",
  "governance.verificar.2.ref":
    'cg-04 v3.0 ("Calibration uncertainty" = W_cal/2)',
  "governance.verificar.2.item":
    "O valor convencional, a incerteza expandida U e o fator k do padrão de referência são preenchidos automaticamente a partir do padrão de referência selecionado (editáveis); verifique-os face ao certificado do padrão antes de emitir.",
  "governance.verificar.3.ref": "cg-04 v3.0 / ISO 376",
  "governance.verificar.3.item":
    "A repetibilidade (Tipo A) usa a incerteza-padrão da MÉDIA = s/√n (n=3). Se o resultado se aplicar a uma leitura única em vez da média, usa-se s diretamente — ponto de decisão para a revisão.",
  "governance.verificar.4.ref": "cg-04 v3.0 (contribuições situacionais)",
  "governance.verificar.4.item":
    "As contribuições situacionais da cg-04 (reversibilidade, carregamento nas extremidades, parasitas/reprodutibilidade, perfil tempo-carga, aproximações à interpolação, indicador substituto, força dinâmica, eletromagnéticas) NÃO estão no modelo; adicione-as quando a utilização corresponder ao caso indicado em Componentes omitidos.",
  "governance.omitted.0.appliesWhen":
    "utilização em medições de força decrescente, sem correção pelos dados de calibração",
  "governance.omitted.0.ref": "cg-04 v3.0 eq. (27)",
  "governance.omitted.0.component":
    "Reversibilidade / histerese — w_rev = v/(100%·√3) (retangular), v = erro de reversibilidade relativo (ISO 376)",
  "governance.omitted.1.appliesWhen":
    "utilização em compressão fora das condições do ensaio de carregamento da ISO 376, ou utilização em tração",
  "governance.omitted.1.ref": "cg-04 v3.0 (carregamento nas extremidades)",
  "governance.omitted.1.component":
    "Condições de carregamento nas extremidades (end-loading) — ensaio com placa de apoio (bearing pad) da ISO 376",
  "governance.omitted.2.appliesWhen":
    "utilização sujeita a forças parasitas superiores às da calibração; adicione a componente rodando o instrumento sobre o seu eixo entre séries",
  "governance.omitted.2.ref": "cg-04 v3.0 (parasitas / reprodutibilidade)",
  "governance.omitted.2.component":
    "Componentes parasitas / reprodutibilidade (rotação/reposicionamento) — a reprodutibilidade só é válida para a média de 3 séries na máquina de calibração",
  "governance.omitted.3.appliesWhen":
    "instrumento sensível ao tempo de carga; adicione quando a fluência/deriva não cobrir o efeito",
  "governance.omitted.3.ref": "cg-04 v3.0 (perfil tempo-carga)",
  "governance.omitted.3.component":
    "Perfil tempo-carga — diferença entre a espera de 30 s da ISO 376 e a utilização subsequente (p. ex. ISO 7500-1)",
  "governance.omitted.4.appliesWhen":
    "utilização de interpolação linear entre pontos no indicador em vez da equação de calibração do certificado",
  "governance.omitted.4.ref": "cg-04 v3.0 (aproximações à equação)",
  "governance.omitted.4.component":
    "Aproximações lineares à equação de interpolação / equação de calibração",
  "governance.omitted.5.appliesWhen":
    "transdutor utilizado com um indicador diferente do da calibração",
  "governance.omitted.5.ref": "cg-04 v3.0 (indicador substituto)",
  "governance.omitted.5.component":
    "Efeito do indicador substituto — desvio entre o indicador da calibração e o de utilização",
  "governance.omitted.6.appliesWhen":
    "utilização em condições dinâmicas (resposta em frequência)",
  "governance.omitted.6.ref": "cg-04 v3.0 (força dinâmica)",
  "governance.omitted.6.component":
    "Natureza dinâmica da força medida — exige uma análise de medição dinâmica (não detalhada na cg-04)",
  "governance.omitted.7.appliesWhen":
    "utilização em ambiente sujeito a interferência eletromagnética relevante",
  "governance.omitted.7.ref": "cg-04 v3.0 (efeitos eletromagnéticos)",
  "governance.omitted.7.component":
    "Efeitos eletromagnéticos (CEM) — podem afetar significativamente a medição",
  "governance.workedExample.source":
    "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele",
};
