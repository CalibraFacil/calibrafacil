import type { TemplateTranslation } from "../../types";

export const ptPT: TemplateTranslation = {
  name: "Calibração de Tacómetro por Erro de Indicação",
  description:
    "Calibração de tacómetros por comparação direta da velocidade de rotação indicada com uma referência (rpm). Erro de indicação E = leitura média − valor de referência; incerteza expandida que combina, por soma quadrática, a repetibilidade (Tipo A), a resolução do instrumento, a contribuição do padrão (U do certificado ÷ o k do próprio certificado), a deriva/envelhecimento do padrão e a resolução de leitura do padrão (EA-4/02). Fator de expansão k por Welch–Satterthwaite + t de Student a 95,45 % (EA-4/02 Anexo E). Não existe guia específico da área para frequência/rotação — apenas a EA-4/02 genérica. Rascunho pendente de revisão metrológica.",
  "field.pontos_rotacao.label": "Pontos de calibração de velocidade de rotação",
  "field.pontos_rotacao.column.valor_referencia.label":
    "Velocidade de rotação de referência (valor convencional)",
  "field.pontos_rotacao.column.incerteza_referencia.label":
    "Incerteza expandida do padrão (U)",
  "field.pontos_rotacao.column.k_referencia.label":
    "Fator k do certificado do padrão",
  "field.pontos_rotacao.column.resolucao.label": "Resolução do instrumento",
  "field.pontos_rotacao.column.deriva_padrao.label":
    "Limite de deriva/envelhecimento do padrão (± variação máxima)",
  "field.pontos_rotacao.column.u_resolucao_referencia.label":
    "Incerteza da resolução de leitura do padrão",
  "field.pontos_rotacao.column.leitura_1.label": "Leitura 1",
  "field.pontos_rotacao.column.leitura_2.label": "Leitura 2",
  "field.pontos_rotacao.column.leitura_3.label": "Leitura 3",
  "model.erro_rotacao.label": "Erro de indicação (E)",
  "model.erro_rotacao.quantity.n_i.label": "Indicação média do tacómetro",
  "model.erro_rotacao.quantity.n_ref.label": "Rotação de referência",
  "model.erro_rotacao.quantity.dn_res.label": "Resolução do tacómetro",
  "model.erro_rotacao.quantity.dn_deriva.label":
    "Deriva e envelhecimento do padrão de referência",
  "model.erro_rotacao.quantity.dn_res_ref.label":
    "Resolução de leitura do padrão de referência",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "A calibração é realizada por comparação direta entre a velocidade de rotação de referência e a indicação do tacómetro. O erro de indicação é E = indicação média − valor de referência.",
  "certificate.section.1.title": "CONVENÇÕES",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valor convencional da velocidade de rotação de referência.",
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
    "A incerteza-padrão combinada foi determinada segundo a EA-4/02 (§4.1), combinando por soma quadrática as contribuições da repetibilidade (Tipo A), da resolução do instrumento, do padrão de referência, da deriva/envelhecimento do padrão e da resolução de leitura do padrão.",
  "certificate.section.2.paragraph.1":
    "A incerteza expandida é U = k·u_c, sendo o fator de expansão k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t de Student para uma probabilidade de expansão de aproximadamente 95,45 % (EA-4/02 Anexo E). Como o ensaio usa 3 leituras (menos de 10 observações), um k = 2 fixo não é aplicável (EA-4/02 §5.3): k tende para 2 quando os termos de Tipo B predominam e aumenta quando a repetibilidade predomina. Quando uma contribuição retangular domina (as restantes somam no máximo 0,3 dela), k é o fator da distribuição retangular, 1,65 para 95 % (EA-4/02 §S9.14). O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as restantes contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as restantes em 0,3 dela); uma contribuição com poucos graus de liberdade entra ampliada pelo seu próprio fator de Student.",
  "certificate.section.2.paragraph.2":
    "Rastreabilidade: a velocidade de rotação de referência é rastreável ao SI (segundo / hertz) através da cadeia de calibração do padrão de referência declarada no respetivo certificado; este método não acrescenta um padrão de tempo/frequência próprio. Não existe guia específico da área para rotação/frequência — aplica-se a EA-4/02 genérica, que pode necessitar de complemento específico do domínio (§1.1).",
  "certificate.section.2.paragraph.3":
    "As contribuições específicas da área não modeladas (reprodutibilidade de montagem/ângulo, base de tempo/gate-time, quantização do estroboscópio na captação ótica vs. por contacto) são incluídas pelo laboratório quando aplicáveis — ver a lista “Componentes omitidos” do método, que indica onde e quando cada uma se aplica.",
  "certificate.section.3.item.0":
    "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração.",
  "certificate.section.3.item.1":
    "Este certificado não tem validade para efeitos de metrologia legal.",
  "scenario.ponto_1500rpm.label":
    "Ponto de 1500 rpm, U_padrão 1,0 rpm (k=2), resolução 1 rpm",
  "scenario.ponto_1500rpm_repeti_domina.label":
    "Ponto de 1500 rpm com U_padrão 0,02 rpm — a repetibilidade domina",
  "governance.summary":
    "Calibração de tacómetro por erro de indicação (rpm) por comparação direta com uma velocidade de rotação de referência. RASCUNHO pendente de revisão metrológica: modela a repetibilidade, a resolução, o padrão de referência, a deriva/envelhecimento do padrão e a resolução de leitura do padrão; as contribuições específicas da área (reprodutibilidade, base de tempo, quantização do estroboscópio) são situacionais (ver Componentes omitidos). Não existe guia específico da área — apenas a EA-4/02 genérica.",
  "governance.measurand": "E = leitura média − valor de referência (rpm)",
  "governance.source.0.section": "Anexo E (eq. E.1 + Tabela E.1)",
  "governance.source.0.title": "EA-4/02",
  "governance.source.0.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 (soma quadrática)",
  "governance.conformance.0.note":
    "As contribuições são somadas em quadratura (RSS) e a incerteza expandida é U = k·u_c. Este modelo soma desta forma a repetibilidade, a resolução, o padrão de referência, a deriva/envelhecimento do padrão e a resolução de leitura do padrão; o k é calculado, não fixado em 2.",
  "governance.conformance.1.ref": "EA-4/02 M:2022 (incerteza do padrão)",
  "governance.conformance.1.note":
    "A contribuição do padrão de referência adota a incerteza-padrão TAL COMO DADA pelo certificado: a incerteza expandida do certificado dividida pelo fator k DESSE certificado. Por isso u_referencia = incerteza_referencia / k_referencia (o k é indicado, não presumido).",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (resolução)",
  "governance.conformance.2.note":
    "A resolução do instrumento é tratada como uma distribuição retangular de semiamplitude resolução/2, dividida por √3. Por isso u_resolucao = (resolucao/2)/√3.",
  "governance.conformance.3.ref": "EA-4/02 M:2022 Anexo E",
  "governance.conformance.3.note":
    "Um k = 2 fixo exige que nenhum termo de Tipo A provenha de menos de dez observações. Como o ensaio usa 3 leituras (ν = n−1 = 2), o k é obtido pelo ν_eff de Welch–Satterthwaite (eq. E.1) e pelo t de Student a 95,45 % (Tabela E.1); os termos de Tipo B têm ν=∞.",
  "governance.conformance.4.ref": "EA-4/02 M:2022 (rastreabilidade)",
  "governance.conformance.4.note":
    "A velocidade de rotação de referência é rastreável ao SI (segundo / hertz) através da cadeia de calibração do padrão, declarada no certificado do padrão; este método não acrescenta um padrão de tempo/frequência próprio. Não existe guia específico da área para rotação/frequência: aplica-se a EA-4/02 genérica, que pode necessitar de complemento específico do domínio.",
  "governance.conformance.5.ref":
    "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
  "governance.conformance.5.note":
    "Regra declarada para os graus de liberdade do fator de expansão: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de expansão e como o GUM admite; o certificado imprime esse inteiro. Este método foi escrito para laboratórios acreditados segundo as regras da EA ou da Cgcre; fora delas, o GUM também admite a regra fracionária, que o laboratório pode declarar no método.",
  "governance.conformance.6.ref":
    "EA-4/02 e EURAMET cg-18 (contribuição dominante)",
  "governance.conformance.6.note":
    "Escolha declarada quando uma contribuição retangular, triangular ou em U domina (as restantes somam no máximo 0,3 dela): o fator dessa distribuição. A saída tem então essencialmente a distribuição dessa contribuição e o método dos graus de liberdade efetivos não se aplica; k é o fator da distribuição para a probabilidade declarada (1,65 para a retangular a 95 %), e o certificado indica de que distribuição ele provém. O motor identifica a contribuição dominante; o ecrã de revisão mostra-a. O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as restantes contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as restantes em 0,3 dela); uma contribuição com poucos graus de liberdade entra ampliada pelo seu próprio fator de Student.",
  "governance.verificar.0.ref": "EA-4/02 M:2022 (padrão de referência)",
  "governance.verificar.0.item":
    "O valor convencional, a incerteza expandida U e o fator k do padrão de referência são preenchidos automaticamente a partir do padrão de referência selecionado (editáveis); verifique-os face ao certificado do padrão antes de emitir.",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (deriva do padrão)",
  "governance.verificar.1.item":
    "O limite de deriva/envelhecimento do padrão de referência (deriva_padrao), a maior variação ± esperada entre calibrações, entra como retangular, u = limite/√3; é preenchido automaticamente a partir do padrão de referência selecionado quando o padrão declara um limite de deriva (editável); 0 na falta de histórico — verifique-o face ao certificado.",
  "governance.verificar.2.ref":
    "EA-4/02 M:2022 (resolução de leitura do padrão)",
  "governance.verificar.2.item":
    "VALOR a indicar: incerteza-padrão da resolução de LEITURA do padrão (u_resolucao_referencia), quando a referência é LIDA (estroboscópio/contador) em vez de um valor convencional certificado. Use 0 quando a referência for um valor de consigna certificado; caso contrário, indique a casa decimal do seu padrão.",
  "governance.verificar.3.ref": "EA-4/02 M:2022 (repetibilidade)",
  "governance.verificar.3.item":
    "A repetibilidade (Tipo A) usa a incerteza-padrão da MÉDIA = s/√n (n=3). Se o resultado se aplicar a uma leitura única em vez da média, usa-se s diretamente — ponto de decisão para a revisão.",
  "governance.verificar.4.ref": "EA-4/02 M:2022 (sem guia específico da área)",
  "governance.verificar.4.item":
    "Não existe um guia EURAMET cg específico para rotação/frequência — apenas a EA-4/02 genérica. O procedimento de calibração, o método de captação (ótica vs. por contacto) e a rastreabilidade ao SI (segundo/hertz) devem ser confirmados pelo metrologista; indique o código de procedimento real do laboratório.",
  "governance.verificar.5.ref":
    "EA-4/02 M:2022 (contribuições específicas da área)",
  "governance.verificar.5.item":
    "As contribuições específicas da área (reprodutibilidade de montagem/ângulo, base de tempo/gate-time, quantização do estroboscópio) NÃO estão no modelo; adicione-as quando a utilização corresponder ao caso indicado em Componentes omitidos.",
  "governance.omitted.0.appliesWhen":
    "utilização com montagem/ângulo de leitura diferentes dos da calibração; adicione a componente repetindo séries em posições distintas",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (reprodutibilidade de montagem)",
  "governance.omitted.0.component":
    "Reprodutibilidade de montagem/ângulo de captação — variação ao reposicionar o sensor no eixo entre séries",
  "governance.omitted.1.appliesWhen":
    "leitura por contagem de impulsos com janela de tempo curta, em que a quantização da base de tempo é relevante face à resolução",
  "governance.omitted.1.ref": "EA-4/02 M:2022 (base de tempo)",
  "governance.omitted.1.component":
    "Base de tempo / gate-time — janela de contagem do frequencímetro do padrão ou do instrumento",
  "governance.omitted.2.appliesWhen":
    "captação ótica por estroboscópio (em vez de sensor de contacto); adicione o passo de varrimento como retangular",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (estroboscópio)",
  "governance.omitted.2.component":
    "Quantização do estroboscópio — passo de varrimento de frequência na captação ótica por estroboscópio",
  "governance.workedExample.source":
    "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele",
};
