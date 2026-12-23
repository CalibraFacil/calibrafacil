import type { TemplateTranslation } from "../../types";

export const ptPT: TemplateTranslation = {
  name: "Calibração de Multímetro (Tensão Contínua) por Erro de Indicação",
  description:
    "Calibração de multímetros digitais em tensão contínua (DC) por comparação direta da indicação com uma fonte/calibrador de referência. Erro de indicação E = leitura média − valor aplicado (EA-4/02, eq. S9.1); incerteza por soma quadrática da repetibilidade/instabilidade a curto prazo (Tipo A), da resolução (retangular, ½·resolução/√3, EA-4/02) e do padrão (U expandida do certificado dividida pelo k do próprio certificado, EA-4/02). O fator de expansão k vem da distribuição t de Student com os graus de liberdade efetivos (Welch–Satterthwaite) para aproximadamente 95,45 %, como recomenda a cg-15 v3.0: com 3 leituras a repetibilidade é uma avaliação do Tipo A com menos de dez observações, e um k = 2 fixo pode dar uma probabilidade de expansão inferior a 95 % (EA-4/02). Apenas DC; AC adiado. Rascunho pendente de revisão metrológica.",
  "field.pontos_tensao.label": "Pontos de calibração de tensão contínua",
  "field.pontos_tensao.column.valor_referencia.label":
    "Tensão de referência aplicada (valor convencional)",
  "field.pontos_tensao.column.incerteza_referencia.label":
    "Incerteza expandida do padrão (U)",
  "field.pontos_tensao.column.k_referencia.label":
    "Fator k do certificado do padrão",
  "field.pontos_tensao.column.resolucao.label": "Resolução do instrumento",
  "field.pontos_tensao.column.leitura_1.label": "Leitura 1",
  "field.pontos_tensao.column.leitura_2.label": "Leitura 2",
  "field.pontos_tensao.column.leitura_3.label": "Leitura 3",
  "model.erro_tensao.label": "Erro de indicação (E)",
  "model.erro_tensao.quantity.V_i.label": "Indicação média do multímetro",
  "model.erro_tensao.quantity.V_S.label": "Tensão aplicada pelo padrão",
  "model.erro_tensao.quantity.dV_res.label": "Resolução do multímetro",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "A calibração é realizada por comparação direta entre a tensão contínua de referência aplicada (fonte/calibrador) e a indicação do multímetro. O erro de indicação é E = leitura média − valor aplicado (EA-4/02 §S9.3, eq. S9.1).",
  "certificate.section.1.title": "CONVENÇÕES",
  "certificate.section.1.item.0.term": "VC",
  "certificate.section.1.item.0.definition":
    "Valor convencional da tensão de referência aplicada.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Erro de indicação (indicação − VC).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incerteza expandida (U = k·u_c), com k indicado junto do resultado.",
  "certificate.section.2.title": "INCERTEZA DE MEDIÇÃO",
  "certificate.section.2.paragraph.0":
    "A incerteza-padrão combinada foi determinada segundo a EA-4/02, por soma quadrática das contribuições da repetibilidade/instabilidade a curto prazo, da resolução (componente retangular de semiamplitude ½·resolução, EA-4/02 §S9.7) e do padrão de referência (EA-4/02 §S9.6); as três contribuições declaradas seguem a cg-15 v3.0 §5.2.3.1.",
  "certificate.section.2.paragraph.1":
    "O fator de expansão k é o da distribuição t de Student com os graus de liberdade efetivos ν(eff) da incerteza-padrão combinada (fórmula de Welch–Satterthwaite, EA-4/02 Anexo E), para uma probabilidade de expansão de aproximadamente 95 %, como recomenda a cg-15 v3.0 §5.2.3.4 (Nota). Com 3 leituras, a repetibilidade é uma avaliação do Tipo A baseada em menos de dez observações, e o critério de fiabilidade da EA-4/02 §5.3 para k = 2 não é satisfeito: quando a repetibilidade pesa no balanço, k = 2 daria uma probabilidade de expansão inferior a 95 % (EA-4/02 §5.4).",
  "certificate.section.2.paragraph.2":
    "Quando a resolução domina (as restantes contribuições somam no máximo 0,3 dela), a distribuição resultante é essencialmente retangular e o método dos graus de liberdade efetivos não se aplica (EA-4/02 §S9.11 e §S9.14): k é então o da distribuição retangular, 1,65 para 95 % (EA-4/02 §S9.12), e a declaração de incerteza indica que ele provém dessa distribuição. O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as restantes contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as restantes em 0,3 dela); uma contribuição com poucos graus de liberdade entra ampliada pelo seu próprio fator de Student.",
  "certificate.section.2.paragraph.3":
    "Aplica-se apenas à tensão contínua; AC adiado. As contribuições situacionais (deriva, offset/não linearidade/ganho, temperatura ambiente e tensão de alimentação do calibrador — EA-4/02 §S9.8; f.e.m. térmica — cg-15 v3.0 §3.4.2.1) são incluídas pelo laboratório quando aplicáveis (ver a lista “Componentes omitidos” do método).",
  "certificate.section.3.item.0":
    "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração (cg-15 v3.0 §5.2.4.1).",
  "certificate.section.3.item.1":
    "Este certificado não tem validade para efeitos de metrologia legal.",
  "scenario.ponto_10V.label":
    "Ponto de 10 V DC, U_padrão 5 mV (k=2), resolução 1 mV",
  "scenario.ponto_10V_repeti_domina.label":
    "Ponto de 10 V DC com a repetibilidade dominante: U_padrão 0,2 mV (k=2), resolução 0,01 mV",
  "governance.summary":
    "Calibração de multímetro digital em tensão DC por erro de indicação. RASCUNHO pendente de revisão metrológica: soma quadrática (RSS) de repetibilidade/instabilidade (Tipo A), resolução (retangular ½·resolução/√3, EA-4/02) e do padrão (U do certificado ÷ o k do próprio certificado, EA-4/02). O fator k vem da distribuição t com os graus de liberdade efetivos (Welch–Satterthwaite), como recomenda a cg-15 v3.0: com 3 leituras, um k = 2 fixo pode subestimar U quando a repetibilidade pesa.",
  "governance.measurand":
    "E = leitura média − valor aplicado (EA-4/02, eq. S9.1)",
  "governance.source.0.section":
    "NOTA sobre a resolução do DMM e o fator de expansão",
  "governance.source.0.title": "EURAMET cg-15",
  "governance.source.0.edition": "v3.0 (02/2015)",
  "governance.source.1.section": "Suplemento 2",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "EA-4/02 M:2022 eq. (S9.1)",
  "governance.conformance.0.note":
    "O modelo de erro de indicação E = leitura − valor aplicado segue a eq. (S9.1): E_X = Vi_X − V_S (+ correções). A cg-15 apresenta apenas os títulos das colunas do certificado, não o modelo.",
  "governance.conformance.1.ref": "cg-15 (parcelas da incerteza)",
  "governance.conformance.1.note":
    "A incerteza declarada tem em conta a resolução e a instabilidade a curto prazo do instrumento, somadas quadraticamente à parcela do padrão (calibração). São as três parcelas aqui modeladas.",
  "governance.conformance.2.ref": "EA-4/02 M:2022 (resolução)",
  "governance.conformance.2.note":
    "A correção de resolução tem limites de ½ do dígito menos significativo (½·resolução) ⇒ parcela RETANGULAR u = (resolução/2)/√3. (A NOTA da cg-15 trata do fator de expansão, não do divisor de resolução.)",
  "governance.conformance.3.ref": "EA-4/02 M:2022 (incerteza do calibrador)",
  "governance.conformance.3.note":
    "O certificado do calibrador declara o seu PRÓPRIO fator de expansão (k=2 no exemplo da EA-4/02). Por isso u_referencia = incerteza_referencia / k_referencia — o k é indicado, não fixado em 2.",
  "governance.conformance.4.ref": "cg-15 + EA-4/02 (fator k)",
  "governance.conformance.4.note":
    "A cg-15 v3.0 situa o fator de 95 % entre 1,65 (domina a componente retangular) e 2 (domina a componente normal), afirma não haver fórmula fechada para k e RECOMENDA escolher k da distribuição t com os graus de liberdade efetivos ν_eff. A EA-4/02 só admite k = 2 fixo quando nenhuma contribuição provém de uma avaliação do Tipo A com menos de dez observações; aqui são 3 leituras. Daí k = t(ν_eff) por Welch–Satterthwaite, o mesmo caminho de força/frequência/pesagem.",
  "governance.conformance.5.ref": "cg-15 (declaração da incerteza)",
  "governance.conformance.5.note":
    "Frase padrão de declaração da incerteza expandida: U é a incerteza-padrão multiplicada pelo fator de expansão k, de tal forma que a probabilidade de expansão corresponda a aproximadamente 95 %.",
  "governance.conformance.6.ref":
    "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
  "governance.conformance.6.note":
    "Regra declarada para os graus de liberdade do fator de expansão: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de expansão e como o GUM admite; o certificado imprime esse inteiro. Este método foi escrito para laboratórios acreditados segundo as regras da EA ou da Cgcre; fora delas, o GUM também admite a regra fracionária, que o laboratório pode declarar no método.",
  "governance.conformance.7.ref":
    "EA-4/02 e EURAMET cg-18 (contribuição dominante)",
  "governance.conformance.7.note":
    "Escolha declarada quando uma contribuição retangular, triangular ou em U domina (as restantes somam no máximo 0,3 dela): o fator dessa distribuição. A saída tem então essencialmente a distribuição dessa contribuição e o método dos graus de liberdade efetivos não se aplica; k é o fator da distribuição para a probabilidade declarada (1,65 para a retangular a 95 %), e o certificado indica de que distribuição ele provém. O motor identifica a contribuição dominante; o ecrã de revisão mostra-a. O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as restantes contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as restantes em 0,3 dela); uma contribuição com poucos graus de liberdade entra ampliada pelo seu próprio fator de Student.",
  "governance.verificar.0.ref": "cg-15 Tabelas 1–2",
  "governance.verificar.0.item":
    "ÂMBITO: apenas tensão contínua (a cg-15 cobre também corrente contínua, resistência e tensão/corrente alternada — Tabelas 1–2). AC ADIADO para a v1. A corrente contínua e a resistência usam o mesmo modelo de erro de indicação + RSS com as suas próprias unidades (modelos separados, a adicionar após revisão).",
  "governance.verificar.1.ref": "EA-4/02 M:2022 (incerteza do calibrador)",
  "governance.verificar.1.item":
    "A incerteza EXPANDIDA U do certificado do calibrador (incerteza_referencia) é preenchida automaticamente a partir do padrão de referência selecionado (editável) e reduzida, mais abaixo, à incerteza-padrão pelo k do próprio certificado; verifique-a face ao certificado.",
  "governance.verificar.2.ref": "cg-15 (instabilidade a curto prazo)",
  "governance.verificar.2.item":
    "3 leituras repetidas; média aritmética. A cg-15 trata a instabilidade a curto prazo da leitura como parcela do balanço.",
  "governance.verificar.3.item":
    "n=3 fixo, para corresponder às 3 colunas de leitura.",
  "governance.verificar.4.item":
    "Incerteza-padrão da MÉDIA = s/√n (n=3). Se o resultado declarado se referir a uma leitura única, a EA-4/02 usaria s diretamente.",
  "governance.verificar.5.ref": "EA-4/02 M:2022 (padrão de referência)",
  "governance.verificar.5.item":
    "O valor convencional, a incerteza expandida U e o fator k do calibrador/padrão de referência são preenchidos automaticamente a partir do padrão de referência selecionado (editáveis); verifique-os face ao certificado do calibrador antes de emitir.",
  "governance.verificar.6.ref":
    "EA-4/02 M:2022 + cg-15 (contribuições situacionais)",
  "governance.verificar.6.item":
    "Adicione parcelas situacionais quando a montagem o exigir: as correções do calibrador da EA-4/02 (deriva desde a última calibração, offset/não linearidade/ganho, temperatura ambiente, tensão de alimentação, efeito de carga na entrada) e a f.e.m. térmica (zero não anulado, cg-15). Não modeladas — ver Componentes omitidos.",
  "governance.verificar.7.ref": "cg-15 + EA-4/02 (fator k)",
  "governance.verificar.7.item":
    "DECISÃO citada (não pendência): k vem da distribuição t com ν_eff, como recomenda a cg-15 v3.0, exceto quando a resolução domina (as restantes contribuições somam no máximo 0,3 dela): a saída é então essencialmente retangular, o método dos graus de liberdade efetivos não se aplica e k é o da distribuição retangular, 1,65 a 95 %, como faz a EA-4/02 no exemplo de 100 V. O motor identifica esse caso e o ecrã de revisão mostra-o. O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as restantes contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as restantes em 0,3 dela); uma contribuição com poucos graus de liberdade entra ampliada pelo seu próprio fator de Student.",
  "governance.omitted.0.appliesWhen":
    "calibrador fora do prazo de calibração ou com histórico de deriva relevante",
  "governance.omitted.0.ref": "EA-4/02 M:2022 (deriva do calibrador)",
  "governance.omitted.0.component":
    "Deriva do calibrador desde a última calibração — parcela retangular da correção δV_S (não modelada; a magnitude é introduzida pelo laboratório).",
  "governance.omitted.1.appliesWhen":
    "utilização fora das condições da especificação de exatidão do calibrador, ou ponto afastado dos pontos de ajuste",
  "governance.omitted.1.ref":
    "EA-4/02 M:2022 (offset, não linearidade e ganho)",
  "governance.omitted.1.component":
    "Efeito de offset, não linearidade e diferenças de ganho do calibrador — parcela retangular da correção δV_S.",
  "governance.omitted.2.appliesWhen":
    "temperatura ambiente fora da gama da especificação do calibrador (p. ex. 18 °C a 23 °C)",
  "governance.omitted.2.ref": "EA-4/02 M:2022 (temperatura ambiente)",
  "governance.omitted.2.component":
    "Desvio da temperatura ambiente fora da gama especificada do calibrador — parcela retangular da correção δV_S.",
  "governance.omitted.3.appliesWhen":
    "tensão de alimentação fora da gama da especificação do calibrador (p. ex. 210 V a 250 V)",
  "governance.omitted.3.ref": "EA-4/02 M:2022 (tensão de alimentação)",
  "governance.omitted.3.component":
    "Desvio da tensão da rede que alimenta o calibrador fora da gama especificada — parcela retangular da correção δV_S.",
  "governance.omitted.4.appliesWhen":
    "resistência de carga nos terminais do calibrador abaixo do mínimo especificado (p. ex. < 100 kΩ)",
  "governance.omitted.4.ref": "EA-4/02 M:2022 (efeito de carga na entrada)",
  "governance.omitted.4.component":
    "Efeito de carga na entrada devido à resistência de entrada finita do DMM — parcela da correção δV_S.",
  "governance.omitted.5.appliesWhen": "zero não anulado segundo a cg-15",
  "governance.omitted.5.ref": "cg-15 (f.e.m. térmica)",
  "governance.omitted.5.component":
    "Força eletromotriz (f.e.m.) térmica — zero não anulado.",
  "governance.omitted.6.appliesWhen":
    "calibração em corrente/tensão alternada (AC)",
  "governance.omitted.6.ref": "cg-15 Tabelas 1–2",
  "governance.omitted.6.component":
    "Tensão/corrente alternada, reatância e fase — método apenas para tensão contínua; AC adiado para a v1.",
  "governance.workedExample.source":
    "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele",
};
