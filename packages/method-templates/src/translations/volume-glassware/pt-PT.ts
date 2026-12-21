import type { TemplateTranslation } from "../../types";

export const ptPT: TemplateTranslation = {
  name: "Calibração Gravimétrica de Volume (material volumétrico)",
  description:
    "Calibração gravimétrica de material volumétrico de vidro (balões, pipetas, buretas) a 20 °C: pesa-se o recipiente vazio e cheio de água; a massa de água é convertida em volume pela equação da ISO 4787 / EURAMET cg-19 Eq. (1), com a massa volúmica da água dada pela fórmula de Tanaka (Eq. 2). A incerteza é propagada pelo motor GUM a partir das incertezas de entrada (EA-4/02 / cg-19). Rascunho pendente de revisão metrológica.",
  "field.determinacoes.label": "Determinações gravimétricas",
  "field.determinacoes.column.volume_nominal.label":
    "Volume nominal do material volumétrico",
  "field.determinacoes.column.I_L.label": "Pesagem do recipiente cheio (I_L)",
  "field.determinacoes.column.I_E.label": "Pesagem do recipiente vazio (I_E)",
  "field.determinacoes.column.t_w.label": "Temperatura da água (t_w)",
  "field.determinacoes.column.rho_a.label": "Massa volúmica do ar (ρ_A)",
  "field.determinacoes.column.rho_b.label":
    "Massa volúmica dos pesos de referência (ρ_B)",
  "field.determinacoes.column.gamma.label":
    "Coef. de expansão cúbica do material (γ)",
  "model.volume_v0.label": "Volume a 20 °C (V₀)",
  "certificate.section.0.title": "MÉTODO",
  "certificate.section.0.paragraph.0":
    "Método gravimétrico (EURAMET cg-19 §6.1 Eq. 5 / §6.4 Eq. 16 / ISO 4787): a massa de água contida/escoada é convertida em volume a 20 °C, com a massa volúmica da água dada pela fórmula de Tanaka (Eq. 2) e a massa volúmica dos pesos de referência (ρ_B) como grandeza de entrada. O modelo soma parcelas auxiliares de valor esperado nulo para a leitura do menisco (ΔV_men) e para a repetibilidade (ΔV_rep).",
  "certificate.section.1.title": "CONVENÇÕES",
  "certificate.section.1.item.0.term": "V₀",
  "certificate.section.1.item.0.definition":
    "Volume à temperatura de referência de 20 °C.",
  "certificate.section.1.item.1.term": "ρ_W",
  "certificate.section.1.item.1.definition":
    "Massa volúmica da água (Tanaka, cg-19 Eq. 2).",
  "certificate.section.1.item.2.term": "ρ_B",
  "certificate.section.1.item.2.definition":
    "Massa volúmica dos pesos de referência (cg-19 §6.3.5).",
  "certificate.section.1.item.3.term": "U",
  "certificate.section.1.item.3.definition":
    "Incerteza expandida U = k·u_c, com k derivado dos graus de liberdade efetivos por Welch–Satterthwaite (t de Student, 95 %).",
  "certificate.section.2.title": "INCERTEZA DE MEDIÇÃO",
  "certificate.section.2.paragraph.0":
    "A incerteza-padrão combinada é propagada segundo a EA-4/02 a partir das incertezas das grandezas de entrada (massa, temperatura, massa volúmica do ar, massa volúmica dos pesos de referência, coeficiente de expansão), além das parcelas auxiliares da leitura do menisco (cg-19 §6.3.7.1) e da repetibilidade (cg-19 §6.3.9).",
  "certificate.section.2.paragraph.1":
    "O fator de expansão k não é fixado em 2: os graus de liberdade efetivos são estimados pela fórmula de Welch–Satterthwaite (cg-19 §6.7 Eq. 28 / EA-4/02 Anexo E) e o k da distribuição t de Student para 95 % é derivado a partir deles; a parcela de repetibilidade, com graus de liberdade finitos (ν = n − 1), torna ν_eff finito (cf. cg-19 §7.1.5).",
  "certificate.section.3.item.0":
    "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração.",
  "certificate.section.3.item.1":
    "Este certificado não tem validade para efeitos de metrologia legal.",
  "scenario.balao_100mL_20C.label": "Balão de ~100 mL a 20 °C",
  "scenario.envelope_agua_fria_5C.label":
    "Caso-limite: água a 5 °C (confirma a ausência de erro DOMAIN/EXPONENT)",
  "governance.summary":
    "Calibração gravimétrica de material volumétrico (balão volumétrico / pipeta) à temperatura de referência t0 = 20 °C. A equação de medição foi lida no guia citado e está conforme; a incerteza é propagada pelo motor GUM (sem coeficientes de sensibilidade derivados manualmente). RASCUNHO pendente de revisão metrológica.",
  "governance.measurand":
    "V0 = (I_L − I_E)·[1/(ρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t − t0)] + ΔV_men + ΔV_rep (ISO 4787 / cg-19 Eq. 5 e Eq. 16)",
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
  "governance.conformance.0.ref": "cg-19 Eq. (5) e Eq. (16)",
  "governance.conformance.0.note":
    "V0 = Δm·A·B·C + ΔV_men + ΔV_rep, sendo Δm = I_L − I_E, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). As parcelas ΔV têm valor esperado nulo: transportam apenas incerteza-padrão e graus de liberdade próprios.",
  "governance.conformance.1.ref": "cg-19 Eq. (2)",
  "governance.conformance.1.note":
    "Massa volúmica da água ρ_W pela fórmula de Tanaka com os coeficientes a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL (transcrição literal da p. 6). Incorporada na expressão de V0 para que a incerteza da temperatura se propague através de ρ_W e do termo γ (corretamente correlacionados).",
  "governance.conformance.2.ref": "cg-19 (massa volúmica dos pesos)",
  "governance.conformance.2.note":
    "ρ_B (massa volúmica dos pesos de referência) promovida a grandeza de entrada, proveniente do certificado do conjunto de pesos ou da classe OIML R 111-1 (valor por omissão da cg-19 = 8,0 g/mL); t0 = 20 °C.",
  "governance.conformance.3.ref": "cg-19 (repetibilidade e menisco)",
  "governance.conformance.3.note":
    "ΔV_rep (repetibilidade, Tipo A, u = s(V0)/√n, ν = n − 1) e ΔV_men (leitura do menisco, Tipo B, ν = ∞). O exemplo da cg-19 e a ISO 4787 usam n = 10 enchimentos → ν = 9.",
  "governance.conformance.4.ref": "cg-19 Eq. (28) / EA-4/02 Anexo E",
  "governance.conformance.4.note":
    "Fator de expansão k NÃO fixado em 2: ν_eff estimado por Welch–Satterthwaite e k de Student para 95 % derivado pelo motor. A parcela ΔV_rep, de ν finito, torna ν_eff finito → k > 1,96 (cf. o exemplo da cg-19: ν_eff = 19 → k ≈ 2,15).",
  "governance.conformance.5.ref":
    "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
  "governance.conformance.5.note":
    "Regra declarada para os graus de liberdade do fator de expansão: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de expansão e como o GUM admite; o certificado imprime esse inteiro. Este método foi escrito para laboratórios acreditados segundo as regras da EA ou da Cgcre; fora delas, o GUM também admite a regra fracionária, que o laboratório pode declarar no método.",
  "governance.conformance.6.ref":
    "EA-4/02 e EURAMET cg-18 (contribuição dominante)",
  "governance.conformance.6.note":
    "Escolha declarada quando uma contribuição retangular, triangular ou em U domina (as restantes somam no máximo 0,3 dela): o fator dessa distribuição. A saída tem então essencialmente a distribuição dessa contribuição e o método dos graus de liberdade efetivos não se aplica; k é o fator da distribuição para a probabilidade declarada (1,65 para a retangular a 95 %), e o certificado indica de que distribuição ele provém. O motor identifica a contribuição dominante; o ecrã de revisão mostra-a.",
  "governance.verificar.0.ref": "cg-19 / CIPM (incertezas de entrada)",
  "governance.verificar.0.item":
    "As INCERTEZAS-PADRÃO de entrada são valores REPRESENTATIVOS, retirados do exemplo resolvido da cg-19 v4.1 (Tabela 2). O metrologista deve substituí-las pelas dos seus próprios certificados (balança, termómetro, conjunto de pesos, massa volúmica do ar) e pela série de repetibilidade do laboratório.",
  "governance.verificar.1.ref": "cg-19 (massa volúmica do ar)",
  "governance.verificar.1.item":
    "ρ_A é tomada como entrada; a cg-19 deriva-a da T/P/HR ambiente (CIPM). Introduzida diretamente nesta versão.",
  "governance.verificar.2.ref": "cg-19 (massa volúmica dos pesos)",
  "governance.verificar.2.item":
    "ρ_B (massa volúmica dos pesos de referência) provém do certificado do conjunto de pesos ou da classe OIML R 111-1; o valor por omissão de 8,0 g/mL é apenas representativo.",
  "governance.verificar.3.ref": "cg-19 / ISO 4787 (repetibilidade)",
  "governance.verificar.3.item":
    "ΔV_rep (repetibilidade): magnitude provisória; o laboratório define u = s(V0)/√n a partir da sua própria série. São os graus de liberdade ν = n − 1 (n = 10 enchimentos → ν = 9) que tornam ν_eff finito e fazem o motor derivar k > 1,96.",
  "governance.verificar.4.ref": "cg-19 (menisco)",
  "governance.verificar.4.item":
    "ΔV_men (leitura do menisco): magnitude provisória, distribuição retangular (divisor √3) ou triangular (divisor √6) consoante o arranjo ótico; o laboratório indica a incerteza-padrão já reduzida.",
  "governance.verificar.5.item":
    "O slug do tipo de equipamento é 'pipeta' — aplica-se também a balão volumétrico / bureta.",
  "governance.verificar.6.ref": "cg-19 (expansão cúbica)",
  "governance.verificar.6.item":
    "Coeficiente de expansão cúbica = 3 × linear (cg-19, nota).",
  "governance.verificar.7.ref": "cg-19 (correlações)",
  "governance.verificar.7.item":
    "Sem correlações modeladas entre as grandezas de entrada (p. ex. massa volúmica da água/temperatura, tratadas pela ρ_W(t_w) incorporada).",
  "governance.omitted.0.appliesWhen":
    "instrumentos de êmbolo ou variabilidade de manuseamento relevante",
  "governance.omitted.0.ref": "cg-19 (manuseamento)",
  "governance.omitted.0.component":
    "manuseamento do instrumento (pipetas de êmbolo)",
  "governance.omitted.1.appliesWhen":
    "exposição prolongada ou balança sem proteção",
  "governance.omitted.1.ref": "cg-19 (evaporação)",
  "governance.omitted.1.component": "evaporação",
  "governance.workedExample.source":
    "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele; k da distribuição t de Student a 95 % com o ν_eff de Welch–Satterthwaite truncado para o inteiro imediatamente inferior",
};
