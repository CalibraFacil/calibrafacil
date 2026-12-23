import type { TemplateTranslation } from "../../types";

export const ptPT: TemplateTranslation = {
  name: "Calibração Gravimétrica de Volume (material volumétrico)",
  description:
    "Calibração gravimétrica de material volumétrico de vidro de um traço (balões, pipetas) a 20 °C: em cada enchimento pesa-se o recipiente vazio e cheio de água, e a massa de água é convertida em volume pela equação ISO 4787 / EURAMET cg-19 Eq. (1), com a massa volúmica da água pela fórmula de Tanaka (Eq. 2). O resultado é a média dos enchimentos, com a repetibilidade s(V₀)/√n dos próprios enchimentos; as incertezas da balança, do termómetro, do menisco, das massas volúmicas do ar e dos pesos e do coeficiente de expansão são dados da calibração. A incerteza é propagada pelo motor GUM (EA-4/02 / cg-19). Rascunho pendente de revisão metrológica.",
  "field.ponto.label": "Volume calibrado",
  "field.ponto.column.volume_nominal.label":
    "Volume nominal do material volumétrico",
  "field.determinacoes.label": "Enchimentos (pelo menos dois)",
  "field.determinacoes.column.I_L.label": "Pesagem do recipiente cheio (I_L)",
  "field.determinacoes.column.I_E.label": "Pesagem do recipiente vazio (I_E)",
  "field.determinacoes.column.t_w.label": "Temperatura da água (t_w)",
  "field.t_a.label": "Temperatura do ar (t_A0)",
  "field.amplitude_t_w.label":
    "Maior diferença de temperatura dentro da água (t_max − t_min)",
  "field.pureza_agua.label":
    "Limite da diferença de massa volúmica por pureza da água (ppm)",
  "field.u_evaporacao.label": "Incerteza-padrão da evaporação (u(δV_evap))",
  "field.rho_a.label": "Massa volúmica do ar (ρ_A)",
  "field.rho_b.label": "Massa volúmica dos pesos de referência (ρ_B)",
  "field.gamma.label": "Coef. de expansão cúbica do material (γ)",
  "field.u_balanca.label":
    "Incerteza-padrão de uma pesagem (calibração e resolução da balança)",
  "field.u_termometro.label":
    "Incerteza-padrão da temperatura da água (calibração e resolução do termómetro)",
  "field.u_rho_a.label": "Incerteza-padrão da massa volúmica do ar (u(ρ_A))",
  "field.u_rho_b.label":
    "Incerteza-padrão da massa volúmica dos pesos (u(ρ_B))",
  "field.gamma_semiamplitude.label":
    "Semiamplitude do coeficiente de expansão (retangular)",
  "field.menisco_semiamplitude.label":
    "Semiamplitude do acerto do menisco deste instrumento (retangular)",
  "formula.volume_enchimento.label": "Volume a 20 °C de cada enchimento",
  "formula.media_I_L.label": "Média das pesagens do recipiente cheio",
  "formula.media_I_E.label": "Média das pesagens do recipiente vazio",
  "formula.media_t_w.label": "Média da temperatura da água",
  "formula.desvio_v0.label":
    "Desvio-padrão dos volumes dos enchimentos (s(V₀))",
  "formula.n_enchimentos.label": "Número de enchimentos (n)",
  "model.volume_v0.label": "Volume a 20 °C (V₀), média dos enchimentos",
  "model.volume_v0.quantity.I_L.label":
    "Média das pesagens do recipiente cheio",
  "model.volume_v0.quantity.I_E.label":
    "Média das pesagens do recipiente vazio",
  "model.volume_v0.quantity.t_w.label": "Média da temperatura da água",
  "model.volume_v0.quantity.dt_w.label":
    "Não homogeneidade da temperatura da água",
  "model.volume_v0.quantity.dt_s.label":
    "Diferença de temperatura entre a água e o instrumento",
  "model.volume_v0.quantity.drho_w_form.label":
    "Fórmula da massa volúmica da água (Tanaka)",
  "model.volume_v0.quantity.drho_w_pur.label": "Pureza da água",
  "model.volume_v0.quantity.rho_a.label": "Massa volúmica do ar",
  "model.volume_v0.quantity.rho_b.label":
    "Massa volúmica dos pesos de referência",
  "model.volume_v0.quantity.gamma.label": "Coeficiente de expansão cúbica",
  "model.volume_v0.quantity.dv_men.label": "Acerto do menisco",
  "model.volume_v0.quantity.dv_evap.label": "Evaporação",
  "model.volume_v0.quantity.dv_rep.label":
    "Repetibilidade da média dos enchimentos",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "Método gravimétrico (EURAMET cg-19 §6.1 Eq. 5 / §6.4 Eq. 16 / ISO 4787): em cada enchimento, a massa de água contida ou escoada é convertida em volume a 20 °C, com a massa volúmica da água pela fórmula de Tanaka (Eq. 2). O volume declarado é a média dos n enchimentos; o desvio-padrão s(V₀) dos volumes dos enchimentos e n são declarados com ele (cg-19 §6.3.9, Nota 1).",
  "certificate.section.1.title": "CONVENÇÕES",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volume à temperatura de referência de 20 °C, média dos enchimentos.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Massa volúmica da água (Tanaka, cg-19 Eq. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Massa volúmica dos pesos de referência (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incerteza expandida U = k·u_c, com k derivado dos graus de liberdade efetivos por Welch–Satterthwaite (t de Student, 95,45 %).",
  "certificate.section.2.title": "INCERTEZA DE MEDIÇÃO",
  "certificate.section.2.paragraph.0":
    "A incerteza-padrão combinada é propagada segundo a EA-4/02 a partir das incertezas das grandezas de entrada da equação (5) da EURAMET cg-19, cada uma a da própria calibração: as pesagens (balança), a temperatura da água (termómetro), a não homogeneidade dessa temperatura e a diferença entre ela e a do instrumento (cg-19 §6.3.2), a massa volúmica da água com a incerteza da fórmula de Tanaka e a da pureza da água (§6.3.3), a massa volúmica do ar (§6.3.4), a massa volúmica dos pesos de referência, o coeficiente de expansão, o acerto do menisco deste instrumento (§6.3.7.1), a evaporação (§6.3.8) e a repetibilidade da média dos enchimentos, u(δV_rep) = s(V₀)/√n (§6.3.9, Eq. 15).",
  "certificate.section.2.paragraph.1":
    "O fator de expansão k não é fixado em 2: os graus de liberdade efetivos são estimados pela fórmula de Welch–Satterthwaite (cg-19 §6.7 Eq. 28 / EA-4/02 Anexo E), com ν = n − 1 para a repetibilidade, e o k de Student-t para 95,45 % é obtido a partir deles; com poucos enchimentos, k é bem maior do que 2.",
  "certificate.section.3.item.0":
    "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração.",
  "certificate.section.3.item.1":
    "Este certificado não tem validade para efeitos de metrologia legal.",
  "scenario.pipeta_10mL_tres_enchimentos.label":
    "Pipeta volumétrica de 10 mL, classe A, três enchimentos, balança de 0,1 mg",
  "scenario.envelope_agua_fria_5C.label":
    "Caso-limite: água a 5 °C (confirma a ausência de erro DOMAIN/EXPONENT)",
  "governance.summary":
    "Calibração gravimétrica de material volumétrico de vidro de um traço (balão volumétrico / pipeta) à temperatura de referência t0 = 20 °C. O resultado é a média dos enchimentos, como na cg-19, com a repetibilidade dos próprios enchimentos; a incerteza é propagada pelo motor GUM (sem coeficientes de sensibilidade obtidos à mão). RASCUNHO pendente de revisão metrológica.",
  "governance.measurand":
    "V0 = (Ī_L − Ī_E)·[1/(ρ_W(t̄_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t̄_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep, com as médias dos n enchimentos (ISO 4787 / cg-19 Eq. 5 e Eq. 16)",
  "governance.source.0.title": "EURAMET cg-19",
  "governance.source.0.edition": "v4.1 (12/2025)",
  "governance.source.1.section":
    "fonte da equação de volume, referenciada pela cg-19",
  "governance.source.1.title": "ISO 4787",
  "governance.source.1.edition": "2010",
  "governance.source.2.section":
    "Anexo E (E.1 Welch–Satterthwaite + Tabela E.1)",
  "governance.source.2.title": "EA-4/02",
  "governance.source.2.edition": "M:2022",
  "governance.conformance.0.ref": "cg-19 (equação do volume)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_evap + ΔV_rep, sendo Δm a média de I_L − I_E dos enchimentos, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). As parcelas ΔV têm valor esperado nulo: transportam apenas incerteza-padrão e graus de liberdade próprios.",
  "governance.conformance.1.ref": "cg-19 (massa volúmica da água)",
  "governance.conformance.1.note":
    "Massa volúmica da água ρ_W pela fórmula de Tanaka com coeficientes a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL. Incluída na expressão de V0 para que a incerteza da temperatura se propague por ρ_W e pelo termo γ; a incerteza da própria fórmula, 4,5 × 10⁻⁷ g/mL, é a do guia e não depende do laboratório.",
  "governance.conformance.2.ref": "cg-19 (repetibilidade)",
  "governance.conformance.2.note":
    "O volume declarado é a média dos n enchimentos da tabela, e u(δV_rep) = s(V₀)/√n vem dos volumes dos próprios enchimentos, com ν = n − 1; a tabela pede pelo menos dois. O certificado declara s(V₀) e n, para que quem faz uma só medição tome s(V₀) e não s(V₀)/√n. Um laboratório com uma repetibilidade combinada do histórico pode declará-la no método e usá-la no lugar de s(V₀).",
  "governance.conformance.3.ref": "cg-19 (menisco)",
  "governance.conformance.3.note":
    "O acerto do menisco depende do instrumento: com escala, a semiamplitude é metade da resolução da escala; com um traço, u = u_p·E, a incerteza de posicionamento do ponto mais baixo do menisco vezes a área da secção onde ele fica, que se indica como semiamplitude retangular √3·u. O exemplo do guia (balão de 1000 mL) usa 0,015 mL; uma pipeta de 10 mL com haste de 3,5 mm e u_p = 0,05 mm dá cerca de 0,0008 mL.",
  "governance.conformance.4.ref":
    "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
  "governance.conformance.4.note":
    "Regra declarada para os graus de liberdade do fator de expansão: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de expansão e como o GUM admite; o certificado imprime esse inteiro. Com três enchimentos, ν_eff fica perto de 2 e k perto de 4,5.",
  "governance.conformance.5.ref":
    "EA-4/02 e EURAMET cg-18 (contribuição dominante)",
  "governance.conformance.5.note":
    "Escolha declarada quando uma contribuição retangular, triangular ou em U domina (as restantes somam no máximo 0,3 dela): o fator dessa distribuição. A saída tem então essencialmente a distribuição dessa contribuição e o método dos graus de liberdade efetivos não se aplica; k é o fator da distribuição para a probabilidade declarada (1,65 para a retangular a 95 %), e o certificado indica de que distribuição ele provém. O motor identifica a contribuição dominante; o ecrã de revisão mostra-a. O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as restantes contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as restantes em 0,3 dela); uma contribuição com poucos graus de liberdade entra ampliada pelo seu próprio fator de Student.",
  "governance.conformance.6.ref": "cg-19 (termos da equação 5)",
  "governance.conformance.6.note":
    "A equação 5 da cg-19 traz termos que o modelo inclui: δt_W, a não homogeneidade da temperatura da água, retangular de meia largura (t_max − t_min)/2; δt_s, a diferença entre a temperatura da água e a do instrumento, retangular de meia largura |t_A0 − t_W|/8 (a abordagem conservadora do guia); δρ_W,form, a incerteza da fórmula de Tanaka; δρ_W, a pureza da água, retangular com o limite em ppm que o laboratório declara; ΔV_evap, a evaporação. A incerteza da fórmula CIPM da massa volúmica do ar já está dentro de u(ρ_A), como na equação 12 do guia.",
  "governance.conformance.7.ref": "cg-19 (Exemplo 1)",
  "governance.conformance.7.note":
    "O exemplo do balão de 1000 mL é verificado em teste com os dados do guia, as médias do Quadro 1 e o s(V₀) = 0,044 mL de n = 10 enchimentos, declarado como repetibilidade combinada (o guia não imprime os enchimentos): u, ν_eff e U nos algarismos impressos. Duas diferenças têm causa no próprio guia: o volume sai 999,622 mL e não 999,628 mL, porque a massa volúmica da água pela fórmula de Tanaka a 19,11 °C é 0,998386 g/mL e o volume impresso supõe 0,998381 g/mL; e k sai 2,14, não 2,15, porque o motor toma k em ν = 19, o inteiro imediatamente inferior a ν_eff, enquanto o guia lê a linha ν = 18 do quadro.",
  "governance.verificar.0.ref": "cg-19 (massa volúmica do ar)",
  "governance.verificar.0.item":
    "ρ_A e a sua incerteza vêm da medição da temperatura, da pressão e da humidade do ar durante a calibração (fórmula CIPM, cg-19); indique os valores da sua própria medição.",
  "governance.verificar.1.ref": "cg-19 (massa volúmica dos pesos)",
  "governance.verificar.1.item":
    "ρ_B e a sua incerteza vêm do certificado do conjunto de pesos ou da classe OIML R 111-1.",
  "governance.verificar.2.ref": "cg-19 (balança e termómetro)",
  "governance.verificar.2.item":
    "u_balanca combina a calibração e a resolução da balança para uma pesagem; u_termometro, a calibração e a resolução do termómetro: vêm dos certificados dos seus equipamentos.",
  "governance.verificar.3.item":
    "O identificador do tipo de equipamento é 'pipeta' — vale também para balão volumétrico.",
  "governance.verificar.4.ref": "cg-19 (expansão cúbica)",
  "governance.verificar.4.item":
    "Coeficiente de expansão cúbica = 3 × linear (cg-19, nota); a semiamplitude é a do fabricante ou, sem informação, ±5 % dele.",
  "governance.verificar.5.ref": "cg-19 (correlações)",
  "governance.verificar.5.item":
    "Sem correlações modeladas entre as grandezas de entrada (p. ex. massa volúmica da água/temperatura, tratadas pela ρ_W(t_w) incorporada).",
  "governance.verificar.6.ref": "cg-19 (temperatura, pureza e evaporação)",
  "governance.verificar.6.item":
    "Indique a temperatura do ar (para a diferença entre a água e o instrumento), a maior diferença de temperatura medida dentro da água, o limite de pureza da água em ppm e a incerteza-padrão da evaporação (zero quando a pesagem se segue ao acerto do menisco ou o instrumento é tapado).",
  "governance.omitted.0.appliesWhen":
    "instrumentos de êmbolo ou variabilidade de manuseamento relevante",
  "governance.omitted.0.ref": "cg-19 (manuseamento)",
  "governance.omitted.0.component":
    "manuseamento do instrumento (pipetas de êmbolo)",
  "governance.omitted.1.appliesWhen":
    "quando o laboratório a tiver estimado: declare-a como correlação entre I_L e I_E no modelo",
  "governance.omitted.1.ref": "cg-19 (correlação entre as pesagens)",
  "governance.omitted.1.component":
    "a correlação r(I_L, I_E) entre as pesagens do recipiente cheio e vazio, que o guia diz ser fraca e possivelmente desprezável, sem lhe dar valor",
  "governance.omitted.2.appliesWhen": "quando o laboratório as identificar",
  "governance.omitted.2.ref": "cg-19 (massa)",
  "governance.omitted.2.component":
    "δm, influências sobre a massa que u(I_L) e u(I_E) não cobrem, para as quais o guia não dá valor",
  "governance.omitted.3.appliesWhen":
    "instrumentos graduados: um método com uma tabela de enchimentos por ponto",
  "governance.omitted.3.ref": "cg-19 (material graduado)",
  "governance.omitted.3.component":
    "vários pontos de uma bureta ou proveta graduada, cada um com os seus enchimentos",
  "governance.workedExample.source":
    "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele; k da distribuição t de Student a 95,45 % com o ν_eff de Welch–Satterthwaite truncado para o inteiro imediatamente inferior",
};
