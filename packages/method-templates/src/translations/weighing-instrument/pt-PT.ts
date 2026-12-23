import type { TemplateTranslation } from "../../types";

export const ptPT: TemplateTranslation = {
  name: "Calibração de Instrumento de Pesagem de Funcionamento Não Automático (IPFnA) por Erro de Indicação",
  description:
    "Calibração de instrumentos de pesagem de funcionamento não automático (balanças eletrónicas) por erro de indicação E = indicação − m_ref (massa convencional dos padrões), segundo a EURAMET cg-18. Incerteza que combina, por soma quadrática, a repetibilidade (Tipo A), o arredondamento no zero e na carga, a excentricidade, a incerteza dos padrões, a impulsão do ar e a deriva; fator de expansão k por Welch–Satterthwaite + t de Student a 95,45 % (Apêndice B3). Convecção adiada ({{verify}}). Rascunho pendente de revisão metrológica.",
  "field.pontos_pesagem.label": "Pontos de calibração de pesagem",
  "field.pontos_pesagem.column.carga_nominal.label": "Carga nominal do ponto",
  "field.pontos_pesagem.column.m_ref.label":
    "Massa convencional dos padrões (m_ref)",
  "field.pontos_pesagem.column.indicacao.label":
    "Indicação no ensaio de erro (I)",
  "field.pontos_pesagem.column.incerteza_padrao.label":
    "Incerteza expandida dos padrões (U)",
  "field.pontos_pesagem.column.k_referencia.label":
    "Fator k do certificado do padrão",
  "field.pontos_pesagem.column.resolucao.label": "Resolução / divisão real (d)",
  "field.pontos_pesagem.column.u_empuxo.label":
    "Incerteza da impulsão do ar (u(δm_B))",
  "field.pontos_pesagem.column.deriva.label":
    "Limite de deriva dos padrões (D)",
  "model.erro_indicacao.label": "Erro de indicação (E)",
  "curveFit.aproximacao_erro.label":
    "Erro de indicação aproximado por uma reta pela origem (E_appr)",
  "model.erro_indicacao.quantity.I.label": "Indicação no ensaio de erro",
  "model.erro_indicacao.quantity.m_ref.label": "Massa convencional dos padrões",
  "model.erro_indicacao.quantity.dI_dig0.label": "Arredondamento no zero",
  "model.erro_indicacao.quantity.dI_digL.label": "Arredondamento sob carga",
  "model.erro_indicacao.quantity.dI_rep.label":
    "Repetibilidade de uma indicação",
  "model.erro_indicacao.quantity.dI_ecc.label": "Excentricidade",
  "model.erro_indicacao.quantity.dm_B.label": "Impulsão do ar",
  "model.erro_indicacao.quantity.dm_D.label": "Deriva dos padrões",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "A calibração é realizada por comparação entre a massa convencional dos padrões e a indicação do instrumento. O erro de indicação é E = indicação − m_ref (EURAMET cg-18 §7.1-1).",
  "certificate.section.1.title": "CONVENÇÕES",
  "certificate.section.1.item.0.term": "m_ref",
  "certificate.section.1.item.0.definition":
    "Massa convencional dos padrões de referência.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Erro de indicação (indicação − m_ref).",
  "certificate.section.1.item.2.term": "d",
  "certificate.section.1.item.2.definition": "Resolução / divisão real.",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition": "Incerteza expandida (U = k·u_c).",
  "certificate.section.2.title": "INCERTEZA DE MEDIÇÃO",
  "certificate.section.2.paragraph.0":
    "A incerteza-padrão combinada foi determinada segundo a EA-4/02 / cg-18 §7.1.3, combinando por soma quadrática a repetibilidade (Tipo A), o arredondamento no zero e na carga, a excentricidade, a incerteza dos padrões, a impulsão do ar e a deriva.",
  "certificate.section.2.paragraph.1":
    "A incerteza expandida é U = k·u_c, sendo o fator de expansão k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t de Student para uma probabilidade de expansão de aproximadamente 95,45 % (cg-18 Apêndice B3). k tende para 2 quando as contribuições de Tipo B predominam e aumenta (p. ex. ~2,87 com carga nula) quando a repetibilidade predomina. Quando uma contribuição retangular domina (as restantes somam no máximo 0,3 dela), k é o fator da distribuição retangular, 1,65 para 95 % (EA-4/02 §S9.14). O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as restantes contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as restantes em 0,3 dela); uma contribuição com poucos graus de liberdade entra ampliada pelo seu próprio fator de Student.",
  "certificate.section.2.paragraph.2":
    "{{verify}} A contribuição da convecção (§7.1.2.4) não está incluída (relevante para a classe F1 ou superior).",
  "certificate.section.3.item.0":
    "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração.",
  "certificate.section.3.item.1":
    "Este certificado não tem validade para efeitos de metrologia legal.",
  "scenario.ponto_100g_h1.label":
    "Ponto 100 g (cg-18 Apêndice H1, classe E2, opção 1)",
  "scenario.aproximacao_h1.label":
    "Quatro cargas e a aproximação do erro por uma reta pela origem (cg-18 Apêndice H1, impulsão do ar pela variação de temperatura, H1.4/A)",
  "governance.summary":
    "Modelo de massa genérico, fundamentado num guia (EURAMET cg-18): calibração de balança/IPFnA por erro de indicação, com o balanço de incertezas validado face ao exemplo H1 do guia. Rascunho pendente de revisão metrológica.",
  "governance.measurand": "E = indicação − m_ref (cg-18)",
  "governance.source.0.title": "EURAMET cg-18",
  "governance.source.0.edition": "v4.0",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.source.2.section": "Tabela 2",
  "governance.source.2.title": "UKAS LAB 14",
  "governance.source.2.edition": "ed. 8 (dez. 2025)",
  "governance.conformance.0.ref": "cg-18 (erro de indicação)",
  "governance.conformance.0.note":
    "E = I − m_ref, em que I é a indicação do ENSAIO DE ERRO (leitura líquida carga−sem carga) e m_ref é a massa convencional dos padrões. O desvio-padrão de repetibilidade s provém de um ensaio SEPARADO com ≥5 carregamentos — aqui mantidos distintos.",
  "governance.conformance.1.ref": "cg-18 (incerteza da indicação)",
  "governance.conformance.1.note":
    "u²(I) = d₀²/12 + d_L²/12 + u²(δI_rep) + u²(δI_ecc): arredondamento nas leituras no zero E na carga (cada uma retangular d/(2√3)), repetibilidade (Tipo A, s) e excentricidade. Num ponto sem peso (massa de referência nula) a indicação é o próprio zero: só o arredondamento no zero e a repetibilidade contribuem, como no exemplo do guia, e o arredondamento na carga não entra.",
  "governance.conformance.2.ref": "cg-18 (incerteza da massa de referência)",
  "governance.conformance.2.note":
    "u²(m_ref) = u²(δm_c) + u²(δm_B) + u²(δm_D) [+ u²(δm_conv)]: valor certificado U/k, impulsão do ar e deriva.",
  "governance.conformance.3.ref": "cg-18 (incerteza-padrão combinada)",
  "governance.conformance.3.note":
    "Combinação por soma quadrática (RSS), entradas não correlacionadas.",
  "governance.conformance.4.ref":
    "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
  "governance.conformance.4.note":
    "Regra declarada para os graus de liberdade do fator de expansão: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de expansão e como o GUM admite; o certificado imprime esse inteiro. Este método foi escrito para laboratórios acreditados segundo as regras da EA ou da Cgcre; fora delas, o GUM também admite a regra fracionária, que o laboratório pode declarar no método.",
  "governance.conformance.5.ref":
    "EA-4/02 e EURAMET cg-18 (contribuição dominante)",
  "governance.conformance.5.note":
    "Escolha declarada quando uma contribuição retangular, triangular ou em U domina (as restantes somam no máximo 0,3 dela): o fator dessa distribuição. A saída tem então essencialmente a distribuição dessa contribuição e o método dos graus de liberdade efetivos não se aplica; k é o fator da distribuição para a probabilidade declarada (1,65 para a retangular a 95 %), e o certificado indica de que distribuição ele provém. O motor identifica a contribuição dominante; o ecrã de revisão mostra-a. O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as restantes contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as restantes em 0,3 dela); uma contribuição com poucos graus de liberdade entra ampliada pelo seu próprio fator de Student.",
  "governance.verificar.0.item":
    "A impulsão u(δm_B) entra como incerteza-padrão (u_empuxo); calcule-a pelas equações de impulsão da cg-18, pela massa volúmica do ar ou pelo erro máximo admissível da classe do peso. Para pesos E2/E1 a impulsão normalmente DOMINA o balanço — não use 0. O limite de deriva D dos pesos (deriva: D = k_D·U, com k_D entre 1 e 3, ou o erro máximo admissível da classe sem histórico, segundo a cg-18) entra como retangular, u(δm_D) = D/√3; é preenchido automaticamente a partir do padrão de referência selecionado quando o padrão declara um limite de deriva (editável); verifique-o face ao certificado. Este modelo toma a impulsão como incerteza-padrão de distribuição normal; o método de balança por equilíbrio de massa toma-a como retangular de semiamplitude dada. Com a impulsão dominante, aqui k segue Student (cerca de 2,00), e lá pode ser o fator retangular 1,65, o que dá um U cerca de 17 % menor para o mesmo balanço (no exemplo de 150 g do guia: 0,00221 g contra 0,00267 g).",
  "governance.verificar.1.item":
    "A convecção é situacional — relevante para a classe F1 ou melhor e dependente da aclimatização; adicione u(δm_conv)=Δm_conv/√3 quando aplicável.",
  "governance.verificar.2.item":
    "O divisor de repetibilidade é s (indicação única do ensaio de erro); use s/√N apenas se a indicação reportada for a média de N leituras. Aqui indicacao é uma leitura única, pelo que se usa s.",
  "governance.verificar.3.item":
    "A massa convencional m_ref, a incerteza expandida U e o fator k do peso-padrão são preenchidos automaticamente a partir do padrão de referência selecionado (editáveis); verifique-os face ao certificado do padrão antes de emitir (cg-18: u(δm_c) = U/k; na maioria dos certificados k=2). Para uma carga composta por vários pesos, some os δm_c de cada peso ARITMETICAMENTE (correlacionados), não em quadratura (cg-18; UKAS LAB 14) — a soma aritmética ≥ soma quadrática, logo é o tratamento CONSERVADOR.",
  "governance.verificar.4.item":
    "CONFIRMADO (auditoria face à cg-18 Apêndice B3 + EA-4/02 Tabela E.1): o fator de expansão k é CALCULADO (ν_eff por Welch–Satterthwaite + t de Student bilateral a 95,45 %) e reproduz a tabela H1 do guia (ν_eff≈15538, k=2,00 no ponto 100 g). As fórmulas de expansão foram mantidas inalteradas. ν_rep = n−1 = 4 é válido para exatamente 5 leituras de repetibilidade; termos de Tipo B com ν=∞.",
  "governance.omitted.0.appliesWhen":
    "classe F1 ou melhor; dependente da aclimatização",
  "governance.omitted.0.ref": "cg-18 (convecção)",
  "governance.omitted.0.component": "Convecção u(δm_conv) = Δm_conv/√3",
  "governance.omitted.1.appliesWhen":
    "instrumento de intervalos múltiplos / de gamas múltiplas (d varia com a carga)",
  "governance.omitted.1.ref": "cg-18 (divisão real)",
  "governance.omitted.1.component":
    "Divisão real única: o modelo usa um só d (coluna resolucao) tanto no zero (d₀) como na carga (d_L), ou seja, pressupõe d₀ = d_L. Num instrumento de intervalos múltiplos, d_I varia com a carga (nota da cg-18 sobre instrumentos de intervalos múltiplos) — indique o d do intervalo de cada ponto.",
  "governance.workedExample.source":
    "EURAMET cg-18 v4.0, Apêndice H1/A, opção 1, carga de 99,9999 g; os dígitos que o guia imprime (erro, contribuições, u(E), ν(eff), k e U(E)) e os restantes números declarados são verificados face à referência independente packages/method-templates/reference/independent-reference.py",
  "field.repetibilidade.label": "Ensaio de repetibilidade",
  "field.repetibilidade.column.carga.label": "Carga de ensaio",
  "field.repetibilidade.column.leitura_1.label": "Leitura 1",
  "field.repetibilidade.column.leitura_2.label": "Leitura 2",
  "field.repetibilidade.column.leitura_3.label": "Leitura 3",
  "field.repetibilidade.column.leitura_4.label": "Leitura 4",
  "field.repetibilidade.column.leitura_5.label": "Leitura 5",
  "field.excentricidade.label": "Ensaio de excentricidade",
  "field.excentricidade.column.posicao.label": "Posição da carga",
  "field.excentricidade.column.indicacao.label": "Indicação na posição (I_Li)",
  "field.indicacao_centro.label": "Indicação com a carga no centro (I_L1)",
  "field.carga_excentricidade.label":
    "Carga do ensaio de excentricidade (L_ecc)",
  "formula.media_repetibilidade.label": "Média do ensaio de repetibilidade",
  "formula.variancia.label": "Variância de uma indicação (s²)",
  "formula.desvio_padrao.label": "Desvio-padrão de uma indicação (s)",
  "formula.maior_variancia.label":
    "Maior variância do ensaio de repetibilidade (s²)",
  "formula.diferenca_excentricidade.label":
    "Diferença à indicação no centro (ΔI_ecc)",
  "formula.diferenca_excentricidade_abs.label":
    "Diferença absoluta à indicação no centro",
  "formula.maior_diferenca_excentricidade.label":
    "Maior diferença de excentricidade (|ΔI_ecc|max)",
  "certificate.section.2.paragraph.3":
    "O desvio-padrão de repetibilidade declarado refere-se a uma única indicação, e o maior deles entra na incerteza de cada ponto (EURAMET cg-18 §7.1.1.3, §8.3). A excentricidade é declarada pela diferença ΔI_ecc entre a indicação em cada posição e a indicação com a carga no centro, e pela maior delas, que entra na incerteza proporcionalmente à carga (cg-18 §6.3, §7.1.1.4; DOQ-CGCRE-097 10.4.1).",
  "governance.omitted.2.ref": "cg-18 (incerteza em utilização)",
  "governance.omitted.2.component":
    'Incerteza de um resultado de pesagem em utilização: não é um resultado da calibração. A cg-18 admite-a como informação anexa ao certificado "sem passar a fazer parte dele", e depende de condições de utilização que a calibração não mede (variação de temperatura no local, impulsão do ar sobre os objetos pesados, intervalo entre ajustes, modo de funcionamento).',
  "governance.omitted.2.appliesWhen":
    "quando o cliente pede a incerteza em utilização; calcule-a com as condições de utilização que ele declarar",
};
