import type { TemplateTranslation } from "../../types";

export const ptPT: TemplateTranslation = {
  name: "Calibração de Higrómetro (HR) por Comparação em Câmara Climática",
  description:
    "Calibração de higrómetros e termo-higrómetros em humidade relativa por comparação em câmara climática, contra um termómetro padrão e um higrómetro de ponto de orvalho padrão, tal como o guia DKD-R 5-8 (PTB/DKD, 2019) a descreve e calcula no exemplo de câmara climática do seu Apêndice A. Quatro modelos ligados: a temperatura do gás na câmara, o ponto de orvalho na câmara, a HR de referência calculada pela equação da pressão de vapor de saturação sobre água na escala ITS-90 (Hardy, 1998) e o erro de indicação E = HR indicada − HR de referência. Cada um conta o certificado, a resolução, a interpolação e a deriva do seu padrão, a homogeneidade e a estabilidade da câmara e, no instrumento, a resolução, a histerese, a dissipação de calor e o autoaquecimento. Fator de expansão k por Welch–Satterthwaite e t de Student a 95,45 %. Rascunho pendente de revisão metrológica.",
  "field.pontos_umidade.label": "Pontos de calibração de humidade",
  "field.pontos_umidade.column.ur_nominal.label": "Ponto de humidade relativa",
  "field.pontos_umidade.column.temperatura.label":
    "Temperatura média do termómetro padrão",
  "field.pontos_umidade.column.s_temperatura.label":
    "Desvio-padrão das leituras do termómetro padrão",
  "field.pontos_umidade.column.n_temperatura.label":
    "Número de leituras do termómetro padrão",
  "field.pontos_umidade.column.correcao_termometro.label":
    "Correção do certificado do termómetro padrão",
  "field.pontos_umidade.column.incerteza_termometro.label":
    "Incerteza expandida do certificado do termómetro padrão (U)",
  "field.pontos_umidade.column.k_termometro.label":
    "Fator k do certificado do termómetro padrão",
  "field.pontos_umidade.column.ponto_orvalho.label":
    "Ponto de orvalho (ou de geada) médio do higrómetro de ponto de orvalho padrão",
  "field.pontos_umidade.column.s_orvalho.label":
    "Desvio-padrão das leituras do higrómetro de ponto de orvalho",
  "field.pontos_umidade.column.n_orvalho.label":
    "Número de leituras do higrómetro de ponto de orvalho",
  "field.pontos_umidade.column.correcao_espelho.label":
    "Correção do certificado do higrómetro de ponto de orvalho",
  "field.pontos_umidade.column.incerteza_espelho.label":
    "Incerteza expandida do certificado do higrómetro de ponto de orvalho (U)",
  "field.pontos_umidade.column.k_espelho.label":
    "Fator k do certificado do higrómetro de ponto de orvalho",
  "field.pontos_umidade.column.inomogeneidade_t.label":
    "Não homogeneidade espacial da temperatura na câmara (meia-largura)",
  "field.pontos_umidade.column.instabilidade_t.label":
    "Instabilidade temporal da temperatura na câmara (meia-largura)",
  "field.pontos_umidade.column.radiacao.label":
    "Influência da radiação na temperatura (meia-largura)",
  "field.pontos_umidade.column.inomogeneidade_td.label":
    "Não homogeneidade espacial do ponto de orvalho na câmara (meia-largura)",
  "field.pontos_umidade.column.instabilidade_td.label":
    "Instabilidade temporal do ponto de orvalho na câmara (meia-largura)",
  "field.pontos_umidade.column.leitura_ur.label":
    "Humidade relativa média indicada",
  "field.pontos_umidade.column.s_ur.label":
    "Desvio-padrão das leituras do instrumento",
  "field.pontos_umidade.column.n_ur.label": "Número de leituras do instrumento",
  "field.pontos_umidade.column.histerese_ur.label":
    "Diferença entre as indicações descendente e ascendente (0 sem sequência de histerese)",
  "field.resolucao_termometro.label": "Resolução do termómetro padrão",
  "field.interpolacao_termometro.label":
    "Interpolação entre os pontos de calibração do termómetro padrão (meia-largura)",
  "field.deriva_termometro.label":
    "Deriva do termómetro padrão desde a calibração (meia-largura)",
  "field.conexao_termometro.label":
    "Técnica de ligação do termómetro padrão (meia-largura)",
  "field.termoeletrica_termometro.label":
    "Tensões termoelétricas parasitas do termómetro padrão (meia-largura)",
  "field.dissipacao_termometro.label":
    "Dissipação de calor do termómetro padrão (meia-largura)",
  "field.autoaquecimento_termometro.label":
    "Autoaquecimento do termómetro padrão (meia-largura)",
  "field.histerese_termometro.label":
    "Histerese do termómetro padrão (meia-largura)",
  "field.resolucao_espelho.label":
    "Resolução do higrómetro de ponto de orvalho",
  "field.interpolacao_espelho.label":
    "Interpolação entre os pontos de calibração do higrómetro de ponto de orvalho (meia-largura)",
  "field.deriva_espelho.label":
    "Deriva do higrómetro de ponto de orvalho desde a calibração (meia-largura)",
  "field.repetibilidade_espelho.label":
    "Repetibilidade do higrómetro de ponto de orvalho (meia-largura)",
  "field.coef_ambiente_espelho.label":
    "Dependência do ponto de orvalho medido da temperatura ambiente da cabeça de medição",
  "field.faixa_ambiente_espelho.label":
    "Gama de temperatura ambiente coberta pela calibração da cabeça (meia-largura)",
  "field.perda_pressao.label":
    "Perda de pressão na linha de amostragem do higrómetro de ponto de orvalho",
  "field.incerteza_perda_pressao.label":
    "Incerteza da perda de pressão (meia-largura)",
  "field.sensibilidade_pressao.label":
    "Sensibilidade do ponto de orvalho à pressão no espelho",
  "field.resolucao_ur.label":
    "Resolução da indicação de humidade do instrumento",
  "field.dissipacao_item.label":
    "Dissipação de calor do sensor do instrumento (meia-largura)",
  "field.autoaquecimento_item.label":
    "Autoaquecimento do sensor do instrumento (meia-largura)",
  "field.aproximacao_formula.label":
    "Erro da equação de pressão de vapor e arredondamento da HR calculada (meia-largura)",
  "formula.ur_referencia.label": "HR de referência",
  "model.temperatura_gas.label": "Temperatura do gás na câmara (T_S)",
  "model.temperatura_gas.quantity.T_i.label":
    "Média das leituras do termómetro padrão",
  "model.temperatura_gas.quantity.dT_cal.label":
    "Calibração do termómetro padrão",
  "model.temperatura_gas.quantity.dT_res.label":
    "Resolução do termómetro padrão",
  "model.temperatura_gas.quantity.dT_int.label":
    "Interpolação entre os pontos de calibração",
  "model.temperatura_gas.quantity.dT_dri.label": "Deriva do termómetro padrão",
  "model.temperatura_gas.quantity.dT_con.label": "Técnica de ligação",
  "model.temperatura_gas.quantity.dT_thv.label":
    "Tensões termoelétricas parasitas",
  "model.temperatura_gas.quantity.dT_htd.label":
    "Dissipação de calor do termómetro padrão",
  "model.temperatura_gas.quantity.dT_sht.label":
    "Autoaquecimento do termómetro padrão",
  "model.temperatura_gas.quantity.dT_hys.label":
    "Histerese do termómetro padrão",
  "model.temperatura_gas.quantity.dT_inho.label":
    "Não homogeneidade espacial da temperatura na câmara",
  "model.temperatura_gas.quantity.dT_rad.label": "Influência da radiação",
  "model.temperatura_gas.quantity.dT_insta.label":
    "Instabilidade temporal da temperatura na câmara",
  "model.ponto_orvalho_camara.label": "Ponto de orvalho na câmara (T_d,S)",
  "model.ponto_orvalho_camara.quantity.Td_i.label":
    "Média das leituras do higrómetro de ponto de orvalho",
  "model.ponto_orvalho_camara.quantity.dTd_cal.label":
    "Calibração do higrómetro de ponto de orvalho",
  "model.ponto_orvalho_camara.quantity.dTd_res.label":
    "Resolução do higrómetro de ponto de orvalho",
  "model.ponto_orvalho_camara.quantity.dTd_int.label":
    "Interpolação entre os pontos de calibração",
  "model.ponto_orvalho_camara.quantity.dTd_dri.label":
    "Deriva do higrómetro de ponto de orvalho",
  "model.ponto_orvalho_camara.quantity.dTd_rep.label":
    "Repetibilidade do higrómetro de ponto de orvalho",
  "model.ponto_orvalho_camara.quantity.c_amb.label":
    "Dependência da temperatura ambiente da cabeça de medição",
  "model.ponto_orvalho_camara.quantity.dT_amb.label":
    "Temperatura ambiente da cabeça de medição",
  "model.ponto_orvalho_camara.quantity.c_p.label":
    "Sensibilidade do ponto de orvalho à pressão",
  "model.ponto_orvalho_camara.quantity.dp_linha.label":
    "Perda de pressão na linha de amostragem",
  "model.ponto_orvalho_camara.quantity.dTd_inho.label":
    "Não homogeneidade espacial do ponto de orvalho na câmara",
  "model.ponto_orvalho_camara.quantity.dTd_inst.label":
    "Instabilidade temporal do ponto de orvalho na câmara",
  "model.ur_camara.label": "HR de referência na câmara (U_w,S)",
  "model.ur_camara.quantity.T_S.label": "Temperatura do gás na câmara",
  "model.ur_camara.quantity.Td_S.label": "Ponto de orvalho na câmara",
  "model.ur_camara.quantity.dU_formula.label":
    "Equação de pressão de vapor e arredondamento",
  "model.erro_ur.label": "Erro de indicação de HR (E)",
  "model.erro_ur.quantity.U_i.label": "Média das indicações do instrumento",
  "model.erro_ur.quantity.dU_res.label":
    "Resolução da indicação do instrumento",
  "model.erro_ur.quantity.dU_hys.label": "Histerese do instrumento",
  "model.erro_ur.quantity.dT_htd_x.label":
    "Dissipação de calor do sensor do instrumento",
  "model.erro_ur.quantity.dT_sht_x.label":
    "Autoaquecimento do sensor do instrumento",
  "model.erro_ur.quantity.T_S.label": "Temperatura do gás na câmara",
  "model.erro_ur.quantity.Td_S.label": "Ponto de orvalho na câmara",
  "model.erro_ur.quantity.dU_formula.label":
    "Equação de pressão de vapor e arredondamento",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "O instrumento é calibrado por comparação em câmara climática, juntamente com um termómetro padrão e um higrómetro de ponto de orvalho padrão, segundo o guia DKD-R 5-8. A HR de referência é calculada a partir da temperatura do gás e do ponto de orvalho na câmara, corrigidos pelos certificados dos padrões e, no ponto de orvalho, pela perda de pressão na linha de amostragem, com a equação da pressão de vapor de saturação sobre água na escala ITS-90 (Hardy, 1998): HR = 100 · e_w(T_d) / e_w(T). O erro de indicação é E = HR indicada − HR de referência. Abaixo de um ponto de orvalho de 0 °C o espelho pode ter orvalho ou geada; o operador indica qual, e a pressão de vapor do numerador é a de Hardy sobre água ou sobre gelo, e_i(T_f), conforme a camada (DKD-R 5-8, 5.3.3); a humidade relativa é relativa à saturação sobre água.",
  "certificate.section.1.title": "CONVENÇÕES",
  "certificate.section.1.item.0.term": "e_w",
  "certificate.section.1.item.0.definition":
    "Pressão de vapor de saturação sobre água (Hardy, 1998, escala ITS-90).",
  "certificate.section.1.item.1.term": "T",
  "certificate.section.1.item.1.definition": "Temperatura do gás na câmara.",
  "certificate.section.1.item.2.term": "T_d",
  "certificate.section.1.item.2.definition": "Ponto de orvalho na câmara.",
  "certificate.section.1.item.3.term": "E",
  "certificate.section.1.item.3.definition":
    "Erro de indicação de HR (indicada − referência).",
  "certificate.section.1.item.4.term": "U",
  "certificate.section.1.item.4.definition":
    "Incerteza expandida (U = k·u_c), com k indicado junto do resultado.",
  "certificate.section.2.title": "INCERTEZA DE MEDIÇÃO",
  "certificate.section.2.paragraph.0":
    "A incerteza-padrão combinada foi determinada segundo o guia DKD-R 5-8 e a EA-4/02, propagando pela equação da HR as incertezas da temperatura do gás e do ponto de orvalho na câmara (média das leituras dos padrões, certificados, resolução, interpolação, deriva e restantes influências dos padrões, homogeneidade espacial e estabilidade temporal da câmara, radiação, dependência ambiente e perda de pressão do higrómetro de ponto de orvalho) e somando a incerteza da equação de pressão de vapor e as contribuições do instrumento (média das leituras, resolução, histerese, dissipação de calor e autoaquecimento).",
  "certificate.section.2.paragraph.1":
    "A incerteza expandida é U = k·u_c, sendo o fator de expansão k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t de Student para uma probabilidade de expansão de aproximadamente 95,45 % (EA-4/02 Anexo E). Com muitas leituras k é 2,00, o fator que o DKD-R 5-8 usa; com poucas leituras k aumenta, como o guia pede para dez leituras ou menos.",
  "certificate.section.2.paragraph.2":
    "A histerese do instrumento só entra quando a sequência de calibração a examina (pontos ascendentes e descendentes); a sequência usada é a indicada no certificado.",
  "certificate.section.3.item.0":
    "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração.",
  "certificate.section.3.item.1":
    "Este certificado não tem validade para efeitos de metrologia legal.",
  "scenario.camara_80ur_dkd_r_5_8.label":
    "DKD-R 5-8, Apêndice A, câmara climática: 80 %rh a 20 °C, 60 leituras de cada instrumento",
  "scenario.camara_80ur_tres_leituras.label":
    "O mesmo ponto com três leituras do instrumento e desvio-padrão de 1,2 %rh: k resulta da distribuição t",
  "governance.summary":
    "Calibração de higrómetro em humidade relativa por comparação em câmara climática contra termómetro padrão e higrómetro de ponto de orvalho padrão, tal como o guia DKD-R 5-8 a descreve; o balanço reproduz o exemplo de câmara climática do seu Apêndice A. A orientação da Cgcre para temperatura e humidade (DOQ-CGCRE-009) pede câmara climática ou gerador de humidade e não traz exemplo de humidade. RASCUNHO pendente de revisão metrológica.",
  "governance.measurand":
    "E = HR indicada − HR de referência; HR de referência = 100·e_w(T_d,S)/e_w(T_S), com T_S e T_d,S a temperatura do gás e o ponto de orvalho na câmara (DKD-R 5-8)",
  "governance.source.0.section":
    "Apêndice A, calibração em câmara climática (Tabelas 4 a 7); dispositivo de calibração; instrumentos eletrónicos; sequências de calibração",
  "governance.source.0.title": "DKD-R 5-8",
  "governance.source.0.edition":
    "10/2019, revisão 0 (PTB, DOI 10.7795/550.20190214EN)",
  "governance.source.1.section":
    "higrómetros calibrados em câmara climática ou gerador de humidade; higrómetro de condensação como referência; avaliação da distribuição e estabilidade da câmara",
  "governance.source.1.title": "DOQ-CGCRE-009",
  "governance.source.1.edition": "revisão 07 (abr. 2020)",
  "governance.source.2.section":
    "pressão de vapor de saturação sobre água, coeficientes ITS-90 g0 a g7",
  "governance.source.2.title":
    "Hardy, ITS-90 formulations for vapor pressure, frostpoint temperature, dewpoint temperature, and enhancement factors in the range −100 to +100 °C",
  "governance.source.2.edition":
    "Third International Symposium on Humidity & Moisture, 1998",
  "governance.source.3.section": "Anexo E (eq. E.1 + Tabela E.1)",
  "governance.source.3.title": "EA-4/02",
  "governance.source.3.edition": "M:2022",
  "governance.conformance.0.ref": "DKD-R 5-8, Apêndice A (modelo)",
  "governance.conformance.0.note":
    "O guia calcula em quatro passos, cada um com o seu balanço: a temperatura do gás na câmara (Tabela 4), o ponto de orvalho na câmara (Tabela 5), a HR de referência calculada a partir dos dois (Tabela 6) e o erro de indicação do instrumento (Tabela 7). O método tem um modelo de medição por passo, e os dois últimos leem os anteriores: o motor avalia-os em conjunto, com as covariâncias, de modo que a incerteza do erro é a propagação de todas as contribuições de base.",
  "governance.conformance.1.ref": "DKD-R 5-8 (câmara climática)",
  "governance.conformance.1.note":
    "A homogeneidade espacial e a estabilidade temporal da câmara entram em separado para a temperatura e para o ponto de orvalho, cada uma retangular com a maior diferença ao ponto de referência no volume de calibração e a maior variação em 30 min após o regime estacionário; a radiação entra pela diferença entre termómetros de emissividades diferentes. São valores da caracterização da câmara, por ponto.",
  "governance.conformance.2.ref": "DKD-R 5-8 (padrões)",
  "governance.conformance.2.note":
    "Termómetro padrão: média das leituras (Tipo A), certificado (correção e U/k), resolução, interpolação entre pontos de calibração, deriva, técnica de ligação, tensões termoelétricas, dissipação de calor, autoaquecimento e histerese. Higrómetro de ponto de orvalho: média, certificado, resolução, interpolação, deriva, repetibilidade, dependência da temperatura ambiente da cabeça de medição e perda de pressão na linha de amostragem, corrigida e com a sua incerteza.",
  "governance.conformance.3.ref": "DKD-R 5-8 e Hardy (1998) (equação da HR)",
  "governance.conformance.3.note":
    "A HR de referência é 100·e_w(T_d)/e_w(T), com a equação de Wexler para a pressão de vapor de saturação sobre água e os coeficientes ITS-90 de Hardy (1998). Com ela o exemplo do guia dá 79,28 %rh, como a Tabela 6 imprime; a fórmula de Magnus que o método usava dava 79,31 %rh. O fator de intensificação anula-se na razão quando a pressão é a mesma (o guia despreza-o pela mesma razão). A incerteza da equação e o arredondamento da HR calculada entram como um termo retangular, 0,1 %rh no exemplo do guia. As sensibilidades são as derivadas da equação no ponto: 4,91 e 5,06 %rh/K a 19,94 °C, onde o guia imprime 4,92 %rh/K para a temperatura, tomada a 20 °C; as contribuições (0,66 e 0,42 %rh) são as do guia.",
  "governance.conformance.4.ref": "DKD-R 5-8 (temperaturas correlacionadas)",
  "governance.conformance.4.note":
    "No método a temperatura do gás e o ponto de orvalho provêm de dois instrumentos independentes, como no guia. Quando um mesmo termómetro, ou uma mesma calibração, entra nas duas medições, o termo comum é uma grandeza que os dois modelos partilham (o editor de modelos permite declará-la partilhada), e a covariância das duas temperaturas entra na HR de referência.",
  "governance.conformance.5.ref": "DKD-R 5-8 (instrumento)",
  "governance.conformance.5.note":
    "Do instrumento entram a média das leituras (Tipo A, com o número de leituras), a resolução, a histerese (meia-largura igual a metade da diferença entre as indicações descendente e ascendente, quando a sequência a examina; zero nas sequências que não a examinam), a dissipação de calor e o autoaquecimento do sensor, estes dois propagados pela sensibilidade da HR à temperatura.",
  "governance.conformance.6.ref": "DKD-R 5-8 e EA-4/02 (fator de expansão)",
  "governance.conformance.6.note":
    "O guia toma k = 2 com 60 leituras de cada instrumento e diz que, com dez leituras ou menos, pode ser necessário um fator da distribuição t. Com as leituras como dados, um k = 2 fixo deixa de valer para poucas leituras (EA-4/02); o método declara a probabilidade de 95,45 % e a regra truncada, e k resulta da distribuição t nos graus de liberdade efetivos: 2,00 no exemplo do guia, maior com três leituras.",
  "governance.conformance.7.ref":
    "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
  "governance.conformance.7.note":
    "Regra declarada para os graus de liberdade do fator de expansão: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de expansão e como o GUM admite; o certificado imprime esse inteiro. Este método foi escrito para laboratórios acreditados segundo as regras da EA ou da Cgcre; fora delas, o GUM também admite a regra fracionária, que o laboratório pode declarar no método.",
  "governance.verificar.0.ref": "DKD-R 5-8 (câmara climática)",
  "governance.verificar.0.item":
    "VALORES a indicar por ponto: a não homogeneidade espacial e a instabilidade temporal da temperatura e do ponto de orvalho e a influência da radiação, da caracterização da câmara no volume de calibração. Não use os valores do exemplo.",
  "governance.verificar.1.ref": "DKD-R 5-8 (padrões)",
  "governance.verificar.1.item":
    "As correções e as incertezas expandidas dos padrões vêm dos seus certificados no ponto; os termos de resolução, interpolação, deriva e restantes influências dos padrões vêm do histórico e da investigação do laboratório.",
  "governance.verificar.2.ref": "DKD-R 5-8 (instrumento)",
  "governance.verificar.2.item":
    "Autoaquecimento e dissipação de calor do sensor: determine-os como o guia descreve (leituras logo após ligar e após 30 min, ou com caudais diferentes; retirada gradual do sensor). Com o sensor e 1 m de cabo dentro da câmara, a dissipação pode ser zero.",
  "governance.verificar.3.ref": "DKD-R 5-8 (sequências)",
  "governance.verificar.3.item":
    "Histerese: indique a diferença entre as indicações descendente e ascendente quando a sequência a examina; com a média das duas direções como indicação, metade dessa diferença entra como meia-largura retangular. Nas sequências sem retorno, indique 0 e declare a sequência no certificado.",
  "governance.verificar.4.ref": "Hardy (1998)",
  "governance.verificar.4.item":
    "Com o espelho entre −36 °C e 0 °C pode haver nele orvalho (água sobrearrefecida) ou geada (gelo): indique a camada (1 ou 2), e a humidade relativa de referência usa a equação de Hardy sobre água ou sobre gelo conforme ela, sempre relativa à saturação sobre água. Garanta a fase no espelho (por exemplo, arrefecendo-o abaixo de −36 °C e sem passar de 0 °C depois) ou some ao balanço o erro possível.",
  "governance.verificar.5.item":
    "O campo procedureCode usa um traço (—) como marcador de posição; defina o código do procedimento do laboratório no conteúdo do certificado.",
  "governance.omitted.0.appliesWhen":
    "ponto de orvalho entre −36 °C e 0 °C sem procedimento que garanta a fase",
  "governance.omitted.0.ref": "DKD-R 5-8 (orvalho ou geada)",
  "governance.omitted.0.component":
    "Erro possível da equação quando a fase no espelho não pode ser garantida",
  "governance.omitted.1.appliesWhen":
    "calibração fora de câmara climática com termómetro e higrómetro de ponto de orvalho",
  "governance.omitted.1.ref": "DKD-R 5-8 (gerador de humidade)",
  "governance.omitted.1.component":
    "Referência por gerador de duas pressões ou de fluxos misturados, ou por padrões de trabalho de HR, com os termos próprios de cada um (Apêndice A, segundo e terceiro exemplos)",
  "governance.omitted.2.appliesWhen":
    "pressões diferentes no espelho e na câmara além da perda de pressão corrigida",
  "governance.omitted.2.ref": "DKD-R 5-8 (pressão absoluta)",
  "governance.omitted.2.component":
    "Pressão absoluta nos fatores de intensificação, que o guia despreza pelas suas sensibilidades muito pequenas",
  "governance.omitted.3.appliesWhen": "instrumento lido pela saída analógica",
  "governance.omitted.3.ref": "DKD-R 5-8 (sinais analógicos)",
  "governance.omitted.3.component":
    "Multímetro e escala de um instrumento com saída analógica (4 mA a 20 mA, 0 V a 10 V)",
  "governance.workedExample.source":
    "DKD-R 5-8 (10/2019), Apêndice A, calibração em câmara climática a 80 %rh e 20 °C, Tabelas 4 a 7; os dígitos que o guia imprime (temperatura, ponto de orvalho, HR de referência, as suas incertezas, o erro, u e U) são verificados com a referência independente packages/method-templates/reference/independent-reference.py",
  "field.camada_espelho.label":
    "Camada no espelho nos pontos abaixo de 0 °C (0 = não indicada; 1 = orvalho, água; 2 = geada, gelo)",
  "formula.geada_ponto.label":
    "Geada no espelho neste ponto (1 = geada, 0 = orvalho)",
  "formula.orvalho_corrigido.label":
    "Ponto de orvalho corrigido do espelho e da perda de pressão",
  "formula.temperatura_corrigida.label":
    "Temperatura do gás corrigida do certificado",
  "model.ur_camara.quantity.G.label": "Geada no espelho (1) ou orvalho (0)",
  "model.erro_ur.quantity.G.label": "Geada no espelho (1) ou orvalho (0)",
  "validation.camada_informada.message":
    "Há um ponto de orvalho abaixo de 0 °C: indique se o espelho tinha orvalho, água (1), ou geada, gelo (2). A pressão de vapor de cada fase tem a sua equação, e a errada desloca a humidade relativa de referência em alguns por cento.",
  "validation.camada_valida.message":
    "A camada no espelho é 1 (orvalho, água) ou 2 (geada, gelo).",
};
