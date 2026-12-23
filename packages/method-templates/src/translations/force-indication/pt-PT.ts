import type { TemplateTranslation } from "../../types";

export const ptPT: TemplateTranslation = {
  name: "Calibração de Instrumento de Medição de Força em Utilização Industrial por Comparação Direta",
  description:
    "Calibração de um instrumento de medição de força em utilização industrial (dinamómetro, célula de carga com indicador, indicador de força de uma máquina de ensaio) por comparação direta, com forças crescentes, com uma força de referência (máquina de força ou instrumento de transferência calibrado), em três séries, tal como a EURAMET cg-4 v3.0 trata a calibração de máquinas de ensaio segundo a ISO 7500-1 (Anexo B). Erro de indicação E = média das três séries − força de referência. Incerteza pela equação (30) da cg-4: repetibilidade (desvio-padrão da média das séries), resolução no zero e na força aplicada, e as contribuições do padrão (calibração, temperatura, deriva e aproximação à equação de interpolação, equação (32)). Não é a classificação de um instrumento de transferência segundo a ISO 376, que este método não faz. Fator de expansão k por Welch–Satterthwaite e t de Student a 95,45 %. Rascunho pendente de revisão metrológica.",
  "field.pontos_forca.label": "Pontos de calibração de força",
  "field.pontos_forca.column.valor_referencia.label": "Força de referência",
  "field.pontos_forca.column.incerteza_referencia.label":
    "Incerteza expandida da força de referência (U)",
  "field.pontos_forca.column.k_referencia.label":
    "Fator k do certificado do padrão",
  "field.pontos_forca.column.resolucao_zero.label":
    "Resolução do indicador no zero",
  "field.pontos_forca.column.resolucao.label":
    "Resolução do indicador na força aplicada",
  "field.pontos_forca.column.u_aproximacao.label":
    "Incerteza-padrão da aproximação à equação de interpolação do padrão",
  "field.pontos_forca.column.leitura_1.label": "Indicação na série 1",
  "field.pontos_forca.column.leitura_2.label": "Indicação na série 2",
  "field.pontos_forca.column.leitura_3.label": "Indicação na série 3",
  "field.deriva_padrao.label":
    "Maior variação relativa da sensibilidade do padrão entre duas calibrações consecutivas",
  "field.coef_temperatura_padrao.label":
    "Coeficiente de temperatura da sensibilidade do padrão",
  "field.diferenca_temperatura.label":
    "Diferença entre a temperatura desta calibração e a da calibração do padrão",
  "model.erro_forca.label": "Erro de indicação (E)",
  "model.erro_forca.quantity.F_i.label": "Média das indicações nas três séries",
  "model.erro_forca.quantity.F_ref.label": "Força de referência",
  "model.erro_forca.quantity.dF_res_zero.label":
    "Resolução do indicador no zero",
  "model.erro_forca.quantity.dF_res_carga.label":
    "Resolução do indicador na força aplicada",
  "model.erro_forca.quantity.dF_temperatura.label": "Temperatura do padrão",
  "model.erro_forca.quantity.dF_deriva.label":
    "Deriva da sensibilidade do padrão",
  "model.erro_forca.quantity.dF_aproximacao.label":
    "Aproximação à equação de interpolação do padrão",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "A calibração é realizada por comparação direta entre a força de referência e a indicação do instrumento, com forças crescentes, em três séries. O erro de indicação é E = média das indicações nas três séries − força de referência, tal como a EURAMET cg-4 v3.0 trata a calibração de instrumentos de força em utilização industrial (secção 7.2 e Anexo B). Esta calibração não classifica o instrumento segundo a ISO 376.",
  "certificate.section.1.title": "CONVENÇÕES",
  "certificate.section.1.item.0.term": "F_ref",
  "certificate.section.1.item.0.definition": "Força de referência.",
  "certificate.section.1.item.1.term": "E",
  "certificate.section.1.item.1.definition":
    "Erro de indicação (média das indicações − F_ref).",
  "certificate.section.1.item.2.term": "U",
  "certificate.section.1.item.2.definition":
    "Incerteza expandida (U = k·u_c), com k indicado junto do resultado.",
  "certificate.section.1.item.3.term": "k",
  "certificate.section.1.item.3.definition":
    "Fator de expansão por t de Student a ≈95,45 % (Welch–Satterthwaite); varia com os graus de liberdade efetivos.",
  "certificate.section.2.title": "INCERTEZA DE MEDIÇÃO",
  "certificate.section.2.paragraph.0":
    "A incerteza-padrão combinada foi determinada segundo a EURAMET cg-4 v3.0, equações (30) a (32), e a EA-4/02, combinando por soma quadrática a repetibilidade (desvio-padrão da média das três séries), a resolução do indicador no zero e na força aplicada, a incerteza da força de referência (U/k do certificado do padrão), o efeito da temperatura e a deriva da sensibilidade do padrão e a aproximação à sua equação de interpolação.",
  "certificate.section.2.paragraph.1":
    "A incerteza expandida é U = k·u_c, sendo o fator de expansão k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t de Student para uma probabilidade de expansão de aproximadamente 95,45 % (EA-4/02 Anexo E). Como a repetibilidade provém de três séries (menos de dez observações), um k = 2 fixo não é aplicável (EA-4/02 §5.3): k tende para 2 quando os termos de Tipo B predominam e aumenta quando a repetibilidade predomina. Quando uma contribuição retangular domina (as restantes somam no máximo 0,3 dela), k é o fator da distribuição retangular, 1,65 para 95 % (EA-4/02 §S9.14). O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as restantes contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as restantes em 0,3 dela); uma contribuição com poucos graus de liberdade entra ampliada pelo seu próprio fator de Student.",
  "certificate.section.2.paragraph.2":
    "Os resultados são válidos para forças crescentes e para o modo de carregamento (tração ou compressão) da calibração. As contribuições da utilização posterior do instrumento (reversibilidade em forças decrescentes, condições de introdução da força, componentes parasitas, perfil tempo-carga, indicador substituto, força dinâmica, efeitos eletromagnéticos; EURAMET cg-4 secção 7.1) não fazem parte desta incerteza de calibração.",
  "certificate.section.3.item.0":
    "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração.",
  "certificate.section.3.item.1":
    "Este certificado não tem validade para efeitos de metrologia legal.",
  "scenario.ponto_2kN_cg4_anexo_b.label":
    "Ponto de 2 kN do Anexo B da EURAMET cg-4: os erros das três séries do guia (0,43 %, 0,41 % e 0,49 %), erro médio de 0,443 % (o guia imprime 0,44 %) e repetibilidade de 0,024 %",
  "scenario.ponto_1kN_repeti_domina.label":
    "Ponto de 1 kN com U do padrão de 0,01 N e padrão sem deriva nem efeito de temperatura: a repetibilidade domina",
  "governance.summary":
    "Calibração de instrumento de medição de força em utilização industrial por comparação direta, com forças crescentes e três séries, tal como a EURAMET cg-4 v3.0 trata a calibração segundo a ISO 7500-1 (equações 30 a 32, Anexo B). O balanço reproduz o do Anexo B do guia. Não cobre a classificação de instrumentos de transferência segundo a ISO 376. RASCUNHO pendente de revisão metrológica.",
  "governance.measurand":
    "E = média das indicações nas três séries − força de referência (EURAMET cg-4 v3.0)",
  "governance.source.0.section": "equações (30) a (32); Anexo B",
  "governance.source.0.title": "EURAMET cg-4",
  "governance.source.0.edition": "v3.0 (02/2022)",
  "governance.source.1.section": "Anexo E (eq. E.1 + Tabela E.1)",
  "governance.source.1.title": "EA-4/02",
  "governance.source.1.edition": "M:2022",
  "governance.conformance.0.ref": "cg-4 v3.0, secções 6 e 7 (que calibração)",
  "governance.conformance.0.note":
    "A cg-4 trata dois casos de calibração de instrumentos. A calibração de um instrumento de transferência segundo a ISO 376 tem seis séries com rotações de 120°, séries decrescentes, ensaio de fluência, erro de zero e a equação de interpolação ajustada, e a sua incerteza soma oito componentes (equação 15), com k = 2 apoiado em pelo menos 32 deflexões. A calibração de um instrumento em utilização industrial contra uma força de referência (ISO 7500-1, Anexo B) tem três séries crescentes e a incerteza da equação (30). Este método é o segundo caso.",
  "governance.conformance.1.ref": "cg-4 v3.0 eq. (30) e (31)",
  "governance.conformance.1.note":
    "W = k·√(w_rep² + w_res² + w_std²). w_rep é o desvio-padrão da média do erro nas três séries (Tipo A, ν = 2). w_res soma a resolução no zero e na força aplicada, cada uma dividida por √12 (retangular de meia-largura r/2).",
  "governance.conformance.2.ref": "cg-4 v3.0 eq. (32)",
  "governance.conformance.2.note":
    "w_std = √(w_cal² + w_temp² + w_drift² + w_approx²): a incerteza da força de referência (U/k do certificado do padrão), o efeito da temperatura (coeficiente de temperatura do padrão vezes a diferença à temperatura da sua calibração, retangular), a deriva (a maior variação da sensibilidade do padrão entre duas calibrações consecutivas, retangular) e a aproximação à equação de interpolação do padrão (zero quando o indicador usa a equação de calibração do certificado).",
  "governance.conformance.3.ref": "cg-4 v3.0, Anexo B",
  "governance.conformance.3.note":
    "O exemplo do método é o ponto de 2 kN do Anexo B do guia, com as indicações que dão os erros das três séries que o guia imprime (0,43 %, 0,41 % e 0,49 % de 2000 N: 2008,6 N, 2008,2 N e 2009,8 N): o erro médio é 0,443 % (o guia imprime 0,44 %) e a repetibilidade 0,024 %, e o balanço reproduz w_res 0,204 %, w_cal 0,160 %, w_temp 0,003 %, w_drift 0,058 %, w_c 0,267 %, e W 0,534 % (11 N) com k = 2. As forças de referência de cada série do Anexo B provêm dos coeficientes de calibração do instrumento de transferência, que o guia não imprime; por isso cada série toma a força nominal como referência. Os nove pontos do anexo são verificados em teste.",
  "governance.conformance.4.ref": "cg-4 v3.0 eq. (30) e EA-4/02",
  "governance.conformance.4.note":
    "O Anexo B duplica w_c (k = 2). A equação (30) deixa k em aberto, e a EA-4/02 só admite k = 2 quando nenhum termo de Tipo A provém de menos de dez observações; com três séries ν = 2, pelo que este método toma k da distribuição t nos graus de liberdade efetivos (Welch–Satterthwaite). No exemplo do Anexo B a repetibilidade é pequena e k = 2,00; quando domina, k chega a 4,5.",
  "governance.conformance.5.ref": "cg-4 v3.0 (repetibilidade agrupada)",
  "governance.conformance.5.note":
    "A repetibilidade provém das três séries de cada ponto, como no Anexo B; o guia não a toma do histórico do instrumento, e o método não declara repetibilidade agrupada.",
  "governance.conformance.6.ref":
    "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
  "governance.conformance.6.note":
    "Regra declarada para os graus de liberdade do fator de expansão: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de expansão e como o GUM admite; o certificado imprime esse inteiro. Este método foi escrito para laboratórios acreditados segundo as regras da EA ou da Cgcre; fora delas, o GUM também admite a regra fracionária, que o laboratório pode declarar no método.",
  "governance.conformance.7.ref":
    "EA-4/02 e EURAMET cg-18 (contribuição dominante)",
  "governance.conformance.7.note":
    "Escolha declarada quando uma contribuição retangular, triangular ou em U domina (as restantes somam no máximo 0,3 dela): o fator dessa distribuição. A saída tem então essencialmente a distribuição dessa contribuição e o método dos graus de liberdade efetivos não se aplica; k é o fator da distribuição para a probabilidade declarada (1,65 para a retangular a 95 %), e o certificado indica de que distribuição ele provém. O motor identifica a contribuição dominante; o ecrã de revisão mostra-a. O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as restantes contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as restantes em 0,3 dela); uma contribuição com poucos graus de liberdade entra ampliada pelo seu próprio fator de Student.",
  "governance.verificar.0.ref": "cg-4 v3.0 eq. (32) (w_cal)",
  "governance.verificar.0.item":
    "A força de referência, a incerteza expandida U e o fator k do padrão são preenchidos a partir do padrão selecionado (editáveis). Para um instrumento de transferência, U é a incerteza da força calculada pela sua equação de interpolação na força do ponto (a do seu certificado); confira-a com o certificado antes de emitir.",
  "governance.verificar.1.ref": "cg-4 v3.0 (w_drift)",
  "governance.verificar.1.item":
    "VALOR a indicar: a maior variação relativa da sensibilidade do padrão entre duas calibrações consecutivas, em %, tomada como meia-largura retangular. Sem histórico, a cg-4 sugere estimá-la pelo desempenho de padrões semelhantes; use 0 apenas para uma máquina de peso morto.",
  "governance.verificar.2.ref": "cg-4 v3.0 eq. (29) (w_temp)",
  "governance.verificar.2.item":
    "VALOR a indicar: o coeficiente de temperatura da sensibilidade do padrão (%/K, da especificação do fabricante; a eq. 29 dá-o por 10 K) e a diferença entre a temperatura desta calibração e a da calibração do padrão.",
  "governance.verificar.3.ref": "cg-4 v3.0 (resolução)",
  "governance.verificar.3.item":
    "A resolução no zero e na força aplicada é a do indicador; se a leitura flutua mais do que a resolução, use metade da amplitude da flutuação.",
  "governance.verificar.4.ref": "cg-4 v3.0 (aproximação à equação)",
  "governance.verificar.4.item":
    "u_aproximacao é zero quando o indicador do padrão usa a equação de calibração do seu certificado; quando interpola linearmente entre pontos, indique a incerteza-padrão dessa aproximação.",
  "governance.omitted.0.appliesWhen":
    "calibração de instrumento de transferência para classificação segundo a ISO 376",
  "governance.omitted.0.ref": "cg-4 v3.0 (ISO 376)",
  "governance.omitted.0.component":
    "Classificação de instrumento de transferência segundo a ISO 376: reprodutibilidade em séries rodadas de 120° (w₂), repetibilidade numa orientação (w₃), fluência (w₅), deriva de zero (w₆) e interpolação (w₈), com a equação de interpolação ajustada e a curva de w_c ajustada sobre a gama. O método avalia cada ponto por si e não ajusta uma equação de interpolação nem uma curva de incerteza: o motor dá um resultado escalar por ponto.",
  "governance.omitted.1.appliesWhen":
    "quando o cliente pede forças decrescentes; o método calibra apenas forças crescentes",
  "governance.omitted.1.ref": "cg-4 v3.0 eq. (27)",
  "governance.omitted.1.component":
    "Reversibilidade — w_rev = v/(100 %·√3), de uma série decrescente",
  "governance.omitted.2.appliesWhen":
    "padrão lido com resolução não desprezável face à sua incerteza; some-a em u_aproximacao ou na incerteza do padrão",
  "governance.omitted.2.ref": "cg-4 v3.0 (resolução do padrão)",
  "governance.omitted.2.component":
    "Resolução do indicador do instrumento de transferência, que o Anexo B não conta (desprezável com leitura a 10⁻⁵ mV/V)",
  "governance.omitted.3.appliesWhen":
    "incerteza de utilização, que o cliente calcula com as condições de utilização; não é resultado desta calibração",
  "governance.omitted.3.ref": "cg-4 v3.0 (utilização posterior)",
  "governance.omitted.3.component":
    "Condições de introdução da força, componentes parasitas, perfil tempo-carga, indicador substituto, força dinâmica e efeitos eletromagnéticos na utilização posterior do instrumento",
  "governance.workedExample.source":
    "EURAMET cg-4 v3.0, Anexo B, força nominal de 2 kN, com os erros das três séries que o guia imprime; as contribuições, w_c e W impressos (com o fator 2 do guia) e os restantes números declarados são verificados com a referência independente packages/method-templates/reference/independent-reference.py",
};
