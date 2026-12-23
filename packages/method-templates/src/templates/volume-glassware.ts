import type { MethodPreviewScenario } from "@calibra-facil/method-definition";

import { defineTemplate } from "../define-template";
import { volumeGlasswareTranslations } from "../translations/volume-glassware";
import type { MetrologyGovernance } from "../types";

const METHOD_NAME = "Calibração Gravimétrica de Volume (vidraria)";
const VOLUME_ASSET_TYPE_SLUG = "pipeta";
const methodDescription =
  "Calibração gravimétrica de vidraria volumétrica de um traço (balões, pipetas) a 20 °C: em cada enchimento pesa-se o recipiente vazio e cheio de água, e a massa de água é convertida em volume pela equação ISO 4787 / EURAMET cg-19 Eq. (1), com a densidade da água pela fórmula de Tanaka (Eq. 2). O resultado é a média dos enchimentos, com a repetibilidade s(V₀)/√n dos próprios enchimentos; as incertezas da balança, do termômetro, do menisco, das densidades do ar e dos pesos e do coeficiente de expansão são dados da calibração. A incerteza é propagada pelo motor GUM (EA-4/02 / cg-19). Rascunho pendente de revisão metrológica.";

const FILLS = "determinacoes";

const fillColumns = [
  {
    key: "I_L",
    label: "Pesagem do recipiente cheio (I_L)",
    type: "number",
    unit: "g",
    quantityKind: "indication",
    required: true,
  },
  {
    key: "I_E",
    label: "Pesagem do recipiente vazio (I_E)",
    type: "number",
    unit: "g",
    quantityKind: "indication",
    required: true,
  },
  {
    key: "t_w",
    label: "Temperatura da água (t_w)",
    type: "number",
    unit: "°C",
    quantityKind: "environment",
    required: true,
  },
];

const scalar = (
  key: string,
  label: string,
  unit: string | undefined,
  quantityKind: string,
) => ({
  key,
  label,
  type: "number",
  ...(unit === undefined ? {} : { unit }),
  quantityKind,
  required: true,
});

const POINT = "ponto";

const dataFields = [
  {
    key: POINT,
    tableRole: "calibration_points",
    pointColumn: "volume_nominal",
    label: "Volume calibrado",
    type: "table",
    required: true,
    minRows: 1,
    maxRows: 1,
    columns: [
      {
        key: "volume_nominal",
        label: "Volume nominal da vidraria",
        type: "number",
        unit: "mL",
        quantityKind: "other",
        required: true,
      },
    ],
  },
  {
    key: FILLS,
    label: "Enchimentos (pelo menos dois)",
    type: "table",
    required: true,
    minRows: 2,
    columns: fillColumns,
  },
  scalar("t_a", "Temperatura do ar (t_A0)", "°C", "environment"),
  scalar(
    "amplitude_t_w",
    "Maior diferença de temperatura dentro da água (t_max − t_min)",
    "°C",
    "environment",
  ),
  scalar(
    "pureza_agua",
    "Limite da diferença de densidade por pureza da água (ppm)",
    undefined,
    "other",
  ),
  scalar(
    "u_evaporacao",
    "Incerteza-padrão da evaporação (u(δV_evap))",
    "mL",
    "uncertainty",
  ),
  scalar("rho_a", "Densidade do ar (ρ_A)", "g/mL", "environment"),
  scalar("rho_b", "Densidade dos pesos de referência (ρ_B)", "g/mL", "other"),
  scalar("gamma", "Coef. de expansão cúbica do material (γ)", "1/°C", "other"),
  scalar(
    "u_balanca",
    "Incerteza-padrão de uma pesagem (calibração e resolução da balança)",
    "g",
    "uncertainty",
  ),
  scalar(
    "u_termometro",
    "Incerteza-padrão da temperatura da água (calibração e resolução do termômetro)",
    "°C",
    "uncertainty",
  ),
  scalar(
    "u_rho_a",
    "Incerteza-padrão da densidade do ar (u(ρ_A))",
    "g/mL",
    "uncertainty",
  ),
  scalar(
    "u_rho_b",
    "Incerteza-padrão da densidade dos pesos (u(ρ_B))",
    "g/mL",
    "uncertainty",
  ),
  scalar(
    "gamma_semiamplitude",
    "Semiamplitude do coeficiente de expansão (retangular)",
    "1/°C",
    "uncertainty",
  ),
  scalar(
    "menisco_semiamplitude",
    "Semiamplitude do ajuste do menisco deste instrumento (retangular)",
    "mL",
    "uncertainty",
  ),
];

const RHO_W =
  "0.999974950 * (1 - ((t_w - 3.983035) ^ 2 * (t_w + 301.797)) / (522528.9 * (t_w + 69.34881)))";
const RHO_W_AT = RHO_W.replaceAll("t_w", "(t_w + dt_w)");
const V0_EXPRESSION = `(I_L - I_E) / (${RHO_W_AT} + drho_w_form + drho_w_pur - rho_a) * (1 - rho_a / rho_b) * (1 - gamma * (t_w + dt_w + dt_s - 20)) + dv_men + dv_evap + dv_rep`;
const FILL_VOLUME = `(I_L - I_E) / (${RHO_W} - rho_a) * (1 - rho_a / rho_b) * (1 - gamma * (t_w - 20))`;

const ROW_SCOPE = { kind: "table_row", tableKey: FILLS } as const;

const formulas = [
  {
    outputKey: "volume_enchimento",
    label: "Volume a 20 °C de cada enchimento",
    expression: FILL_VOLUME,
    scope: ROW_SCOPE,
    unit: "mL",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "media_I_L",
    label: "Média das pesagens do recipiente cheio",
    expression: `mean(${FILLS}_I_L)`,
    unit: "g",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "media_I_E",
    label: "Média das pesagens do recipiente vazio",
    expression: `mean(${FILLS}_I_E)`,
    unit: "g",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "media_t_w",
    label: "Média da temperatura da água",
    expression: `mean(${FILLS}_t_w)`,
    unit: "°C",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "desvio_v0",
    label: "Desvio-padrão dos volumes dos enchimentos (s(V₀))",
    expression: "std(volume_enchimento)",
    unit: "mL",
    reporting: {
      includeInCertificate: true,
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "n_enchimentos",
    label: "Número de enchimentos (n)",
    expression: "count(volume_enchimento)",
    reporting: {
      includeInCertificate: true,
      role: "primary_result",
      group: "calibration_result",
    },
  },
];

const fromFormula = (key: string) => ({ kind: "formula", key });
const fromInput = (key: string) => ({ kind: "input", key });
const atZero = () => ({ kind: "constant", value: 0 });

const measurementModels = [
  {
    key: "volume_v0",
    label: "Volume a 20 °C (V₀), média dos enchimentos",
    scope: { kind: "table_row", tableKey: POINT },
    measurand: "V0",
    expression: V0_EXPRESSION,
    outputUnit: "mL",
    coverageProbability: 0.9545,
    degreesOfFreedomRule: "truncated",
    dominantContributionCoverage: "distribution_factor",
    reporting: { includeInCertificate: true, role: "measured_value" },
    quantities: [
      {
        symbol: "I_L",
        label: "Média das pesagens do recipiente cheio",
        source: fromFormula("media_I_L"),
        unit: "g",
        uncertainty: { kind: "standard", standardUncertainty: "u_balanca" },
      },
      {
        symbol: "I_E",
        label: "Média das pesagens do recipiente vazio",
        source: fromFormula("media_I_E"),
        unit: "g",
        uncertainty: { kind: "standard", standardUncertainty: "u_balanca" },
      },
      {
        symbol: "t_w",
        label: "Média da temperatura da água",
        source: fromFormula("media_t_w"),
        unit: "°C",
        uncertainty: { kind: "standard", standardUncertainty: "u_termometro" },
      },
      {
        symbol: "dt_w",
        label: "Não homogeneidade da temperatura da água",
        source: atZero(),
        unit: "°C",
        uncertainty: { kind: "rectangular", halfWidth: "amplitude_t_w / 2" },
      },
      {
        symbol: "dt_s",
        label: "Diferença de temperatura entre a água e o instrumento",
        source: atZero(),
        unit: "°C",
        uncertainty: {
          kind: "rectangular",
          halfWidth: "abs(t_a - media_t_w) / 8",
        },
      },
      {
        symbol: "drho_w_form",
        label: "Fórmula da densidade da água (Tanaka)",
        source: atZero(),
        unit: "g/mL",
        uncertainty: { kind: "standard", standardUncertainty: 0.00000045 },
      },
      {
        symbol: "drho_w_pur",
        label: "Pureza da água",
        source: atZero(),
        unit: "g/mL",
        uncertainty: {
          kind: "rectangular",
          halfWidth: "pureza_agua * 0.000001",
        },
      },
      {
        symbol: "rho_a",
        label: "Densidade do ar",
        source: fromInput("rho_a"),
        unit: "g/mL",
        uncertainty: { kind: "standard", standardUncertainty: "u_rho_a" },
      },
      {
        symbol: "rho_b",
        label: "Densidade dos pesos de referência",
        source: fromInput("rho_b"),
        unit: "g/mL",
        uncertainty: { kind: "standard", standardUncertainty: "u_rho_b" },
      },
      {
        symbol: "gamma",
        label: "Coeficiente de expansão cúbica",
        source: fromInput("gamma"),
        unit: "1/°C",
        uncertainty: {
          kind: "rectangular",
          halfWidth: "gamma_semiamplitude",
        },
      },
      {
        symbol: "dv_men",
        label: "Ajuste do menisco",
        source: atZero(),
        unit: "mL",
        uncertainty: {
          kind: "rectangular",
          halfWidth: "menisco_semiamplitude",
        },
      },
      {
        symbol: "dv_evap",
        label: "Evaporação",
        source: atZero(),
        unit: "mL",
        uncertainty: { kind: "standard", standardUncertainty: "u_evaporacao" },
      },
      {
        symbol: "dv_rep",
        label: "Repetibilidade da média dos enchimentos",
        source: atZero(),
        unit: "mL",
        uncertainty: {
          kind: "typeA",
          standardDeviation: "desvio_v0",
          averagedReadings: "n_enchimentos",
        },
        degreesOfFreedom: "n_enchimentos - 1",
      },
    ],
  },
];

const certificateContent = {
  procedureCode: "EURAMET cg-19 v4.1 / ISO 4787",
  referenceStandards: ["EURAMET cg-19 v4.1", "ISO 4787:2010", "EA-4/02 M:2022"],
  certifiedValuesDisplay: "hidden",
  uncertaintyBudgetDisplay: "full",
  sections: [
    {
      kind: "paragraphs",
      title: "MÉTODO",
      paragraphs: [
        "Método gravimétrico (EURAMET cg-19 §6.1 Eq. 5 / §6.4 Eq. 16 / ISO 4787): em cada enchimento, a massa de água contida ou escoada é convertida em volume a 20 °C, com a densidade da água pela fórmula de Tanaka (Eq. 2). O volume declarado é a média dos n enchimentos; o desvio-padrão s(V₀) dos volumes dos enchimentos e n são declarados com ele (cg-19 §6.3.9, Nota 1).",
      ],
    },
    {
      kind: "definition_list",
      title: "CONVENÇÕES",
      items: [
        {
          term: "V₀",
          definition:
            "Volume à temperatura de referência de 20 °C, média dos enchimentos.",
        },
        { term: "ρ_W", definition: "Densidade da água (Tanaka, cg-19 Eq. 2)." },
        {
          term: "ρ_B",
          definition: "Densidade dos pesos de referência (cg-19 §6.3.5).",
        },
        {
          term: "U",
          definition:
            "Incerteza expandida U = k·u_c, com k derivado dos graus de liberdade efetivos por Welch–Satterthwaite (Student-t, 95,45 %).",
        },
      ],
    },
    {
      kind: "paragraphs",
      title: "INCERTEZA DE MEDIÇÃO",
      paragraphs: [
        "A incerteza-padrão combinada é propagada conforme a EA-4/02 a partir das incertezas das grandezas de entrada da equação (5) da EURAMET cg-19, cada uma a da própria calibração: as pesagens (balança), a temperatura da água (termômetro), a não homogeneidade dessa temperatura e a diferença entre ela e a do instrumento (cg-19 §6.3.2), a densidade da água com a incerteza da fórmula de Tanaka e a da pureza da água (§6.3.3), a densidade do ar (§6.3.4), a densidade dos pesos de referência, o coeficiente de expansão, o ajuste do menisco deste instrumento (§6.3.7.1), a evaporação (§6.3.8) e a repetibilidade da média dos enchimentos, u(δV_rep) = s(V₀)/√n (§6.3.9, Eq. 15).",
        "O fator de abrangência k não é fixado em 2: os graus de liberdade efetivos são estimados pela fórmula de Welch–Satterthwaite (cg-19 §6.7 Eq. 28 / EA-4/02 Apêndice E), com ν = n − 1 para a repetibilidade, e o k de Student-t para 95,45 % é derivado a partir deles; com poucos enchimentos, k é bem maior que 2.",
      ],
    },
    {
      kind: "bullets",
      items: [
        "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração.",
        "Este certificado não tem valor para fins de metrologia legal.",
      ],
    },
  ],
};

const PIPETTE_FILLS = [
  { I_L: "19.9712", I_E: "10.0003", t_w: "20.0" },
  { I_L: "19.9790", I_E: "10.0004", t_w: "20.1" },
  { I_L: "19.9650", I_E: "10.0002", t_w: "20.1" },
];

const previewScenarios: readonly MethodPreviewScenario[] = [
  {
    key: "pipeta_10mL_tres_enchimentos",
    label:
      "Pipeta volumétrica de 10 mL, classe A, três enchimentos, balança de 0,1 mg",
    inputs: {
      ponto: [{ volume_nominal: "10" }],
      determinacoes: PIPETTE_FILLS,
      t_a: "20.6",
      amplitude_t_w: "0.1",
      pureza_agua: "5",
      u_evaporacao: "0.0002",
      rho_a: "0.0012",
      rho_b: "8.0",
      gamma: "0.0000099",
      u_balanca: "0.0001",
      u_termometro: "0.05",
      u_rho_a: "0.00000176",
      u_rho_b: "0.03",
      gamma_semiamplitude: "0.000000495",
      menisco_semiamplitude: "0.0008",
    },
    expected: {
      measurementModels: {
        volume_v0: {
          estimate: ["10.00000148526"],
          standardUncertainty: ["0.00404475514152"],
          effectiveDegreesOfFreedom: ["2.07222912193"],
          coverageFactor: ["4.526550760081991"],
          expandedUncertainty: ["0.0183087894602"],
        },
      },
    },
  },
  {
    key: "envelope_agua_fria_5C",
    label: "Envelope: água a 5 °C (confirma ausência de DOMAIN/EXPONENT error)",
    inputs: {
      ponto: [{ volume_nominal: "100" }],
      determinacoes: [
        { I_L: "150.0", I_E: "50.0", t_w: "5" },
        { I_L: "150.01", I_E: "50.0", t_w: "5.1" },
      ],
      t_a: "5.5",
      amplitude_t_w: "0.02",
      pureza_agua: "10",
      u_evaporacao: "0.001",
      rho_a: "0.0013",
      rho_b: "8.0",
      gamma: "0.00001",
      u_balanca: "0.0009",
      u_termometro: "0.0045",
      u_rho_a: "0.00000176",
      u_rho_b: "0.03",
      gamma_semiamplitude: "0.0000005",
      menisco_semiamplitude: "0.01",
    },
  },
];

const governance: MetrologyGovernance = {
  summary:
    "Calibração gravimétrica de vidraria volumétrica de um traço (balão volumétrico / pipeta) à temperatura de referência t0 = 20 °C. O resultado é a média dos enchimentos, como na cg-19, com a repetibilidade dos próprios enchimentos; a incerteza é propagada pelo motor GUM (sem coeficientes de sensibilidade derivados à mão). RASCUNHO pendente de revisão metrológica.",
  measurand:
    "V0 = (Ī_L − Ī_E)·[1/(ρ_W(t̄_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t̄_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep, com as médias dos n enchimentos (ISO 4787 / cg-19 Eq. 5 e Eq. 16)",
  model: "gum_measurement_model",
  sources: [
    {
      title: "EURAMET cg-19",
      edition: "v4.1 (12/2025)",
      url: "https://www.euramet.org/Media/docs/Publications/calguides/I-CAL-GUI-019_Calibration_Guide_No._19_web.pdf",
    },
    {
      title: "ISO 4787",
      edition: "2010",
      section: "fonte da equação de volume, referenciada pela cg-19",
    },
    {
      title: "EA-4/02",
      edition: "M:2022",
      section: "Apêndice E (E.1 Welch–Satterthwaite + Tabela E.1)",
      url: "https://www.enac.es/documents/7020/635abf3f-262a-4b3b-952f-10336cdfae9e",
    },
  ],
  conformanceNotes: [
    {
      ref: "cg-19 (equação do volume)",
      note: "V0 = Δm·A·B·C + ΔV_men + ΔV_evap + ΔV_rep, sendo Δm a média de I_L − I_E dos enchimentos, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). As parcelas ΔV têm valor esperado nulo: carregam apenas incerteza-padrão e graus de liberdade próprios.",
    },
    {
      ref: "cg-19 (densidade da água)",
      note: "Densidade da água ρ_W pela fórmula de Tanaka com coeficientes a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL. Embutida na expressão de V0 para que a incerteza da temperatura se propague por ρ_W e pelo termo γ; a incerteza da própria fórmula, 4,5 × 10⁻⁷ g/mL, é a do guia e não depende do laboratório.",
    },
    {
      ref: "cg-19 (repetibilidade)",
      note: "O volume declarado é a média dos n enchimentos da tabela, e u(δV_rep) = s(V₀)/√n vem dos volumes dos próprios enchimentos, com ν = n − 1; a tabela pede pelo menos dois. O certificado declara s(V₀) e n, para que quem faz uma só medição tome s(V₀) e não s(V₀)/√n. Um laboratório com uma repetibilidade combinada do histórico pode declará-la no método e usá-la no lugar de s(V₀).",
    },
    {
      ref: "cg-19 (menisco)",
      note: "O ajuste do menisco depende do instrumento: com escala, a semiamplitude é a metade da resolução da escala; com um traço, u = u_p·E, a incerteza de posicionamento do ponto mais baixo do menisco vezes a área da seção onde ele fica, que se informa como semiamplitude retangular √3·u. O exemplo do guia (balão de 1000 mL) usa 0,015 mL; uma pipeta de 10 mL com haste de 3,5 mm e u_p = 0,05 mm dá cerca de 0,0008 mL.",
    },
    {
      ref: "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
      note: "Regra declarada para os graus de liberdade do fator de abrangência: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de abrangência e como o GUM admite; o certificado imprime esse inteiro. Com três enchimentos, ν_eff fica perto de 2 e k perto de 4,5.",
    },
    {
      ref: "EA-4/02 e EURAMET cg-18 (contribuição dominante)",
      note: "Escolha declarada quando uma contribuição retangular, triangular ou em U domina (as demais somam no máximo 0,3 dela): o fator dessa distribuição. A saída tem então essencialmente a distribuição dessa contribuição e o método dos graus de liberdade efetivos não se aplica; k é o fator da distribuição para a probabilidade declarada (1,65 para a retangular a 95 %), e o certificado diz de qual distribuição ele vem. O motor identifica a contribuição dominante; a tela de revisão a mostra. O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as demais contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as demais em 0,3 dela); uma contribuição de poucos graus de liberdade entra ampliada pelo próprio fator de Student.",
    },
    {
      ref: "cg-19 (termos da equação 5)",
      note: "A equação 5 da cg-19 traz termos que o modelo inclui: δt_W, a não homogeneidade da temperatura da água, retangular de meia largura (t_max − t_min)/2; δt_s, a diferença entre a temperatura da água e a do instrumento, retangular de meia largura |t_A0 − t_W|/8 (a abordagem conservadora do guia); δρ_W,form, a incerteza da fórmula de Tanaka; δρ_W, a pureza da água, retangular com o limite em ppm que o laboratório declara; ΔV_evap, a evaporação. A incerteza da fórmula CIPM da densidade do ar já está dentro de u(ρ_A), como na equação 12 do guia.",
    },
    {
      ref: "cg-19 (Exemplo 1)",
      note: "O exemplo do balão de 1000 mL é conferido em teste com os dados do guia, as médias da Tabela 1 e o s(V₀) = 0,044 mL de n = 10 enchimentos, declarado como repetibilidade combinada (o guia não imprime os enchimentos): u, ν_eff e U nos algarismos impressos. Duas diferenças têm causa no próprio guia: o volume sai 999,622 mL e não 999,628 mL, porque a densidade da água pela fórmula de Tanaka a 19,11 °C é 0,998386 g/mL e o volume impresso supõe 0,998381 g/mL; e k sai 2,14, não 2,15, porque o motor toma k em ν = 19, o inteiro imediatamente inferior a ν_eff, enquanto o guia lê a linha ν = 18 da tabela.",
    },
  ],
  verificarItems: [
    {
      ref: "cg-19 (densidade do ar)",
      item: "ρ_A e a sua incerteza vêm da medição de temperatura, pressão e umidade do ar na calibração (fórmula CIPM, cg-19); informe os valores da sua própria medição.",
      severity: "info",
      fieldKeys: ["rho_a", "u_rho_a"],
    },
    {
      ref: "cg-19 (densidade dos pesos)",
      item: "ρ_B e a sua incerteza vêm do certificado do jogo de pesos ou da classe OIML R 111-1.",
      severity: "info",
      fieldKeys: ["rho_b", "u_rho_b"],
    },
    {
      ref: "cg-19 (balança e termômetro)",
      item: "u_balanca combina a calibração e a resolução da balança para uma pesagem; u_termometro, a calibração e a resolução do termômetro: vêm dos certificados dos seus equipamentos.",
      severity: "info",
      fieldKeys: ["u_balanca", "u_termometro"],
    },
    {
      item: "O slug do tipo de equipamento é 'pipeta' — vale também para balão volumétrico.",
      severity: "info",
    },
    {
      ref: "cg-19 (expansão cúbica)",
      item: "Coeficiente de expansão cúbica = 3 × linear (cg-19, nota); a semiamplitude é a do fabricante ou, sem informação, ±5 % dele.",
      severity: "info",
      fieldKeys: ["gamma", "gamma_semiamplitude"],
    },
    {
      ref: "cg-19 (correlações)",
      item: "Sem correlações modeladas entre as grandezas de entrada (p.ex. densidade-da-água/temperatura tratadas pela ρ_W(t_w) embutida).",
      severity: "info",
    },
    {
      ref: "cg-19 (temperatura, pureza e evaporação)",
      item: "Informe a temperatura do ar (para a diferença entre a água e o instrumento), a maior diferença de temperatura medida dentro da água, o limite de pureza da água em ppm e a incerteza-padrão da evaporação (zero quando a pesagem segue o ajuste do menisco ou o instrumento é tampado).",
      severity: "info",
      fieldKeys: ["t_a", "amplitude_t_w", "pureza_agua", "u_evaporacao"],
    },
  ],
  omittedComponents: [
    {
      ref: "cg-19 (manuseio)",
      component: "manuseio do instrumento (pipetas de pistão)",
      appliesWhen:
        "instrumentos de pistão ou variabilidade de manuseio relevante",
    },
    {
      ref: "cg-19 (correlação entre as pesagens)",
      component:
        "a correlação r(I_L, I_E) entre as pesagens do recipiente cheio e vazio, que o guia chama de fraca e possivelmente desprezível, sem lhe dar valor",
      appliesWhen:
        "quando o laboratório a estimou: declare-a como correlação entre I_L e I_E no modelo",
    },
    {
      ref: "cg-19 (massa)",
      component:
        "δm, influências sobre a massa que u(I_L) e u(I_E) não cobrem, para as quais o guia não dá valor",
      appliesWhen: "quando o laboratório as identificar",
    },
    {
      ref: "cg-19 (vidraria graduada)",
      component:
        "vários pontos de uma bureta ou proveta graduada, cada um com os seus enchimentos",
      appliesWhen:
        "instrumentos graduados: um método com uma tabela de enchimentos por ponto",
    },
  ],
  workedExample: {
    scenarioKey: "pipeta_10mL_tres_enchimentos",
    provenance: "independent_reference",
    source:
      "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele; k da distribuição t de Student a 95,45 % com o ν_eff de Welch–Satterthwaite truncado para o inteiro imediatamente inferior",
    expected: {
      "volume_v0.estimate": "10.00000148526",
      "volume_v0.standardUncertainty": "0.00404475514152",
      "volume_v0.effectiveDegreesOfFreedom": "2.07222912193",
      "volume_v0.coverageFactor": "4.526550760081991",
      "volume_v0.expandedUncertainty": "0.0183087894602",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const volumeGlasswareTemplate = defineTemplate({
  key: "volume-glassware",
  templateVersion: 8,
  discipline: "volume",
  citations: ["EURAMET cg-19 v4.1", "ISO 4787:2010", "EA-4/02 M:2022"],
  assetTypeSlug: VOLUME_ASSET_TYPE_SLUG,
  source: {
    name: METHOD_NAME,
    description: methodDescription,
    dataFields,
    formulas,
    measurementModels,
    certificateContent,
    previewScenarios,
    governance,
  },
  translations: volumeGlasswareTranslations,
});
