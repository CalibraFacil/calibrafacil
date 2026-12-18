import { translateUiText, uiText } from "./ui-text.js";

export const SYSTEM_ASSET_TYPES = {
  "balanca-digital": {
    context: "asset type balanca-digital",
    name: uiText("Balança Digital", "asset type balanca-digital"),
    description: uiText(
      "Balanças analíticas, de precisão e semi-analíticas para medição de massa",
      "asset type balanca-digital",
    ),
    fields: {
      capacity: uiText("Capacidade Máxima", "asset type balanca-digital"),
      resolution: uiText("Resolução (d)", "asset type balanca-digital"),
      accuracyClass: uiText("Classe de exatidão", "asset type balanca-digital"),
      verificationScaleInterval: uiText(
        "Divisão de verificação (e)",
        "asset type balanca-digital",
      ),
      minimumCapacity: uiText(
        "Carga mínima (Min)",
        "asset type balanca-digital",
      ),
      verificationScaleIntervals: uiText(
        "Número de divisões (n)",
        "asset type balanca-digital",
      ),
      weighingRanges: uiText("Faixas de pesagem", "asset type balanca-digital"),
      portaria: uiText(
        "Portaria de aprovação do modelo (PAM)",
        "asset type balanca-digital",
      ),
      inmetroRegistration: uiText(
        "Registro/Aprovação Inmetro",
        "asset type balanca-digital",
      ),
      linearity: uiText("Linearidade", "asset type balanca-digital"),
      repeatability: uiText("Repetitividade", "asset type balanca-digital"),
    },
  },
  termohigrometro: {
    context: "asset type termohigrometro",
    name: uiText("Termohigrômetro", "asset type termohigrometro"),
    description: uiText(
      "Instrumentos para medição de temperatura e umidade relativa",
      "asset type termohigrometro",
    ),
    fields: {
      tempRangeMin: uiText(
        "Faixa de Temperatura Mín.",
        "asset type termohigrometro",
      ),
      tempRangeMax: uiText(
        "Faixa de Temperatura Máx.",
        "asset type termohigrometro",
      ),
      tempResolution: uiText(
        "Resolução de Temperatura",
        "asset type termohigrometro",
      ),
      humidityRangeMin: uiText(
        "Faixa de Umidade Mín.",
        "asset type termohigrometro",
      ),
      humidityRangeMax: uiText(
        "Faixa de Umidade Máx.",
        "asset type termohigrometro",
      ),
      humidityResolution: uiText(
        "Resolução de Umidade",
        "asset type termohigrometro",
      ),
    },
  },
  paquimetro: {
    context: "asset type paquimetro",
    name: uiText("Paquímetro", "asset type paquimetro"),
    description: uiText(
      "Paquímetros analógicos e digitais para medição dimensional linear",
      "asset type paquimetro",
    ),
    fields: {
      capacity: uiText("Capacidade", "asset type paquimetro"),
      resolution: uiText("Resolução", "asset type paquimetro"),
      instrumentType: uiText("Tipo", "asset type paquimetro"),
      jawType: uiText("Tipo de Bico", "asset type paquimetro"),
    },
    options: {
      instrumentType: [
        uiText("Analógico", "asset type paquimetro"),
        uiText("Digital", "asset type paquimetro"),
      ],
      jawType: [
        uiText("Universal", "asset type paquimetro"),
        uiText("Bico Fino", "asset type paquimetro"),
        uiText("Bico Longo", "asset type paquimetro"),
      ],
    },
  },
  micrometro: {
    context: "asset type micrometro",
    name: uiText("Micrômetro", "asset type micrometro"),
    description: uiText(
      "Micrômetros externos e internos para medição dimensional",
      "asset type micrometro",
    ),
    fields: {
      rangeMin: uiText("Faixa Mín.", "asset type micrometro"),
      rangeMax: uiText("Faixa Máx.", "asset type micrometro"),
      resolution: uiText("Resolução", "asset type micrometro"),
      instrumentType: uiText("Tipo", "asset type micrometro"),
    },
    options: {
      instrumentType: [
        uiText("Externo", "asset type micrometro"),
        uiText("Interno", "asset type micrometro"),
        uiText("De Profundidade", "asset type micrometro"),
      ],
    },
  },
  "termometro-liquido-vidro": {
    context: "asset type termometro-liquido-vidro",
    name: uiText(
      "Termômetro de Líquido em Vidro",
      "asset type termometro-liquido-vidro",
    ),
    description: uiText(
      "Termômetros de mercúrio ou líquido orgânico em bulbo de vidro",
      "asset type termometro-liquido-vidro",
    ),
    fields: {
      rangeMin: uiText("Faixa Mín.", "asset type termometro-liquido-vidro"),
      rangeMax: uiText("Faixa Máx.", "asset type termometro-liquido-vidro"),
      scaleDivision: uiText(
        "Divisão de Escala",
        "asset type termometro-liquido-vidro",
      ),
      immersionDepth: uiText(
        "Profundidade de Imersão",
        "asset type termometro-liquido-vidro",
      ),
      immersionType: uiText(
        "Tipo de Imersão",
        "asset type termometro-liquido-vidro",
      ),
    },
    options: {
      immersionType: [
        uiText("Total", "asset type termometro-liquido-vidro"),
        uiText("Parcial", "asset type termometro-liquido-vidro"),
        uiText("Completa", "asset type termometro-liquido-vidro"),
      ],
    },
  },
  manometro: {
    context: "asset type manometro",
    name: uiText("Manômetro", "asset type manometro"),
    description: uiText(
      "Manômetros analógicos e digitais para medição de pressão positiva",
      "asset type manometro",
    ),
    fields: {
      rangeMin: uiText("Faixa Mín.", "asset type manometro"),
      rangeMax: uiText("Faixa Máx.", "asset type manometro"),
      pressureUnit: uiText("Unidade de Pressão", "asset type manometro"),
      accuracyClass: uiText("Classe de Exatidão", "asset type manometro"),
      dialDiameter: uiText("Diâmetro do Mostrador", "asset type manometro"),
    },
  },
  "bloco-padrao": {
    context: "asset type bloco-padrao",
    name: uiText("Bloco Padrão", "asset type bloco-padrao"),
    description: uiText(
      "Blocos padrão de aço ou cerâmica para calibração dimensional",
      "asset type bloco-padrao",
    ),
    fields: {
      nominalSize: uiText("Dimensão Nominal", "asset type bloco-padrao"),
      material: uiText("Material", "asset type bloco-padrao"),
      grade: uiText("Grau", "asset type bloco-padrao"),
      thermalCoefficient: uiText(
        "Coeficiente de Expansão Térmica",
        "asset type bloco-padrao",
      ),
    },
    options: {
      material: [
        uiText("Aço", "asset type bloco-padrao"),
        uiText("Cerâmica", "asset type bloco-padrao"),
        uiText("Carboneto de Tungstênio", "asset type bloco-padrao"),
      ],
    },
  },
  "relogio-comparador": {
    context: "asset type relogio-comparador",
    name: uiText("Relógio Comparador", "asset type relogio-comparador"),
    description: uiText(
      "Relógios comparadores analógicos e digitais",
      "asset type relogio-comparador",
    ),
    fields: {
      capacity: uiText("Capacidade", "asset type relogio-comparador"),
      resolution: uiText("Resolução", "asset type relogio-comparador"),
      dialReading: uiText("Leitura por Volta", "asset type relogio-comparador"),
      instrumentType: uiText("Tipo", "asset type relogio-comparador"),
    },
    options: {
      instrumentType: [
        uiText("Analógico", "asset type relogio-comparador"),
        uiText("Digital", "asset type relogio-comparador"),
      ],
    },
  },
  "termometro-digital": {
    context: "asset type termometro-digital",
    name: uiText("Termômetro Digital", "asset type termometro-digital"),
    description: uiText(
      "Termômetros digitais com sensores PT100, termopar ou termistor",
      "asset type termometro-digital",
    ),
    fields: {
      rangeMin: uiText("Faixa Mín.", "asset type termometro-digital"),
      rangeMax: uiText("Faixa Máx.", "asset type termometro-digital"),
      resolution: uiText("Resolução", "asset type termometro-digital"),
      sensorType: uiText("Tipo de Sensor", "asset type termometro-digital"),
      channelCount: uiText("Número de Canais", "asset type termometro-digital"),
    },
    options: {
      sensorType: [
        uiText("Termopar K", "asset type termometro-digital"),
        uiText("Termopar J", "asset type termometro-digital"),
        uiText("Termistor", "asset type termometro-digital"),
      ],
    },
  },
  pipeta: {
    context: "asset type pipeta",
    name: uiText("Pipeta", "asset type pipeta"),
    description: uiText(
      "Pipetas de volume fixo e variável para medição de volume líquido",
      "asset type pipeta",
    ),
    fields: {
      volumeMin: uiText("Volume Mín.", "asset type pipeta"),
      volumeMax: uiText("Volume Máx.", "asset type pipeta"),
      channelCount: uiText("Número de Canais", "asset type pipeta"),
      volumeType: uiText("Tipo de Volume", "asset type pipeta"),
    },
    options: {
      volumeType: [
        uiText("Fixo", "asset type pipeta"),
        uiText("Variável", "asset type pipeta"),
      ],
    },
  },
  cronometro: {
    context: "asset type cronometro",
    name: uiText("Cronômetro", "asset type cronometro"),
    description: uiText(
      "Cronômetros digitais para medição de tempo",
      "asset type cronometro",
    ),
    fields: {
      resolution: uiText("Resolução", "asset type cronometro"),
      rangeMax: uiText("Capacidade Máxima", "asset type cronometro"),
      memoryCount: uiText("Número de Memórias", "asset type cronometro"),
    },
  },
  torquimetro: {
    context: "asset type torquimetro",
    name: uiText("Torquímetro", "asset type torquimetro"),
    description: uiText(
      "Torquímetros para medição de torque",
      "asset type torquimetro",
    ),
    fields: {
      rangeMin: uiText("Faixa Mín.", "asset type torquimetro"),
      rangeMax: uiText("Faixa Máx.", "asset type torquimetro"),
      resolution: uiText("Resolução", "asset type torquimetro"),
      instrumentType: uiText("Tipo", "asset type torquimetro"),
      driveSize: uiText("Encaixe", "asset type torquimetro"),
    },
    options: {
      instrumentType: [
        uiText("Estalo", "asset type torquimetro"),
        uiText("Relógio", "asset type torquimetro"),
        uiText("Digital", "asset type torquimetro"),
      ],
    },
  },
  dinamometro: {
    context: "asset type dinamometro",
    name: uiText("Dinamômetro", "asset type dinamometro"),
    description: uiText(
      "Dinamômetros e células de carga para medição de força (tração/compressão)",
      "asset type dinamometro",
    ),
    fields: {
      capacity: uiText("Capacidade Máxima", "asset type dinamometro"),
      resolution: uiText("Resolução", "asset type dinamometro"),
      forceUnit: uiText("Unidade de Força", "asset type dinamometro"),
      loadMode: uiText("Modo de Carga", "asset type dinamometro"),
      accuracyClass: uiText("Classe de Exatidão", "asset type dinamometro"),
    },
    options: {
      loadMode: [
        uiText("Tração", "asset type dinamometro"),
        uiText("Compressão", "asset type dinamometro"),
        uiText("Tração/Compressão", "asset type dinamometro"),
      ],
    },
  },
  "multimetro-digital": {
    context: "asset type multimetro-digital",
    name: uiText("Multímetro Digital", "asset type multimetro-digital"),
    description: uiText(
      "Multímetros digitais para medição de tensão, corrente e resistência (DC)",
      "asset type multimetro-digital",
    ),
    fields: {
      displayDigits: uiText("Dígitos", "asset type multimetro-digital"),
      voltageRangeMax: uiText(
        "Faixa de Tensão Máx.",
        "asset type multimetro-digital",
      ),
      currentRangeMax: uiText(
        "Faixa de Corrente Máx.",
        "asset type multimetro-digital",
      ),
      resistanceRangeMax: uiText(
        "Faixa de Resistência Máx.",
        "asset type multimetro-digital",
      ),
      accuracyClass: uiText(
        "Exatidão (% leitura + dígitos)",
        "asset type multimetro-digital",
      ),
    },
  },
  tacometro: {
    context: "asset type tacometro",
    name: uiText("Tacômetro", "asset type tacometro"),
    description: uiText(
      "Tacômetros de contato e ópticos para medição de rotação/frequência",
      "asset type tacometro",
    ),
    fields: {
      rangeMin: uiText("Faixa Mín.", "asset type tacometro"),
      rangeMax: uiText("Faixa Máx.", "asset type tacometro"),
      resolution: uiText("Resolução", "asset type tacometro"),
      instrumentType: uiText("Tipo", "asset type tacometro"),
    },
    options: {
      instrumentType: [
        uiText("Contato", "asset type tacometro"),
        uiText("Óptico", "asset type tacometro"),
        uiText("Contato/Óptico", "asset type tacometro"),
      ],
    },
  },
  hidrometro: {
    context: "asset type hidrometro",
    name: uiText("Hidrômetro", "asset type hidrometro"),
    description: uiText(
      "Hidrômetros para medição de volume de água (metrologia legal — verificação periódica)",
      "asset type hidrometro",
    ),
    fields: {
      measurementPrinciple: uiText(
        "Princípio de Medição",
        "asset type hidrometro",
      ),
      indicatorType: uiText("Tipo de Indicação", "asset type hidrometro"),
      nominalDiameter: uiText("Diâmetro Nominal (DN)", "asset type hidrometro"),
      connectionThread: uiText("Rosca de Conexão", "asset type hidrometro"),
      permanentFlowRate: uiText(
        "Vazão Permanente (Q3)",
        "asset type hidrometro",
      ),
      metrologicalClass: uiText(
        "Classe Metrológica (razão R)",
        "asset type hidrometro",
      ),
      totalizerCapacity: uiText(
        "Capacidade do Totalizador",
        "asset type hidrometro",
      ),
      resolution: uiText(
        "Menor Divisão do Totalizador",
        "asset type hidrometro",
      ),
      inmetroRegistration: uiText(
        "Registro/Aprovação Inmetro",
        "asset type hidrometro",
      ),
    },
    options: {
      measurementPrinciple: [
        uiText("Velocimétrico unijato", "asset type hidrometro"),
        uiText("Velocimétrico multijato", "asset type hidrometro"),
        uiText("Woltmann", "asset type hidrometro"),
        uiText("Volumétrico", "asset type hidrometro"),
        uiText("Ultrassônico (estático)", "asset type hidrometro"),
        uiText("Eletromagnético (estático)", "asset type hidrometro"),
      ],
      indicatorType: [
        uiText("Analógico (relojoaria)", "asset type hidrometro"),
        uiText("Digital (eletrônico)", "asset type hidrometro"),
      ],
      connectionThread: [uiText("Flangeado", "asset type hidrometro")],
    },
  },
  esfigmomanometro: {
    context: "asset type esfigmomanometro",
    name: uiText("Esfigmomanômetro", "asset type esfigmomanometro"),
    description: uiText(
      "Esfigmomanômetros mecânicos e digitais para medição de pressão arterial",
      "asset type esfigmomanometro",
    ),
    fields: {
      rangeMin: uiText("Faixa Mín.", "asset type esfigmomanometro"),
      rangeMax: uiText("Faixa Máx.", "asset type esfigmomanometro"),
      scaleDivision: uiText("Divisão de Escala", "asset type esfigmomanometro"),
      instrumentType: uiText("Tipo", "asset type esfigmomanometro"),
      inmetroRegistration: uiText(
        "Registro/Aprovação Inmetro",
        "asset type esfigmomanometro",
      ),
    },
    options: {
      instrumentType: [
        uiText("Aneroide", "asset type esfigmomanometro"),
        uiText("Digital", "asset type esfigmomanometro"),
        uiText("Coluna de mercúrio", "asset type esfigmomanometro"),
      ],
    },
  },
  "medidor-gas": {
    context: "asset type medidor-gas",
    name: uiText("Medidor de Gás", "asset type medidor-gas"),
    description: uiText(
      "Medidores de gás para medição de volume (diafragma, ultrassônico, turbina, rotativo)",
      "asset type medidor-gas",
    ),
    fields: {
      technology: uiText("Tecnologia de Medição", "asset type medidor-gas"),
      cyclicVolume: uiText("Volume Cíclico", "asset type medidor-gas"),
      minFlowRate: uiText("Vazão Mín. (Qmin)", "asset type medidor-gas"),
      maxFlowRate: uiText("Vazão Máx. (Qmax)", "asset type medidor-gas"),
      totalizerCapacity: uiText(
        "Capacidade do Totalizador",
        "asset type medidor-gas",
      ),
      inmetroRegistration: uiText(
        "Registro/Aprovação Inmetro",
        "asset type medidor-gas",
      ),
    },
    options: {
      technology: [
        uiText("diafragma", "asset type medidor-gas"),
        uiText("ultrassonico", "asset type medidor-gas"),
        uiText("turbina", "asset type medidor-gas"),
        uiText("rotativo", "asset type medidor-gas"),
      ],
    },
  },
  "peso-padrao": {
    context: "asset type peso-padrao",
    name: uiText("Peso Padrão", "asset type peso-padrao"),
    description: uiText(
      "Pesos padrão e massas de referência para calibração de instrumentos de pesagem",
      "asset type peso-padrao",
    ),
    fields: {
      nominalValue: uiText("Valor Nominal", "asset type peso-padrao"),
      oimlClass: uiText(
        "Classe de Exatidão (OIML R 111)",
        "asset type peso-padrao",
      ),
      material: uiText("Material", "asset type peso-padrao"),
      shape: uiText("Forma", "asset type peso-padrao"),
    },
    options: {
      material: [
        uiText("Aço inoxidável", "asset type peso-padrao"),
        uiText("Latão", "asset type peso-padrao"),
        uiText("Ferro fundido", "asset type peso-padrao"),
        uiText("Outro", "asset type peso-padrao"),
      ],
      shape: [
        uiText("Cilíndrico", "asset type peso-padrao"),
        uiText("Paralelepípedo", "asset type peso-padrao"),
        uiText("Disco", "asset type peso-padrao"),
        uiText("Outro", "asset type peso-padrao"),
      ],
    },
  },
  "termometro-infravermelho": {
    context: "asset type termometro-infravermelho",
    name: uiText(
      "Termômetro Infravermelho",
      "asset type termometro-infravermelho",
    ),
    description: uiText(
      "Termômetros de radiação infravermelha (pirômetros) para medição de temperatura sem contato",
      "asset type termometro-infravermelho",
    ),
    fields: {
      rangeMin: uiText("Faixa Mín.", "asset type termometro-infravermelho"),
      rangeMax: uiText("Faixa Máx.", "asset type termometro-infravermelho"),
      resolution: uiText("Resolução", "asset type termometro-infravermelho"),
      emissivity: uiText(
        "Emissividade (ajuste)",
        "asset type termometro-infravermelho",
      ),
      distanceToSpotRatio: uiText(
        "Relação Distância:Alvo (D:S)",
        "asset type termometro-infravermelho",
      ),
    },
  },
  "estufa-banho-termico": {
    context: "asset type estufa-banho-termico",
    name: uiText("Estufa / Banho Térmico", "asset type estufa-banho-termico"),
    description: uiText(
      "Estufas, muflas, banhos termostáticos e incubadoras (caracterização térmica de câmara)",
      "asset type estufa-banho-termico",
    ),
    fields: {
      instrumentType: uiText("Tipo", "asset type estufa-banho-termico"),
      rangeMin: uiText("Faixa Mín.", "asset type estufa-banho-termico"),
      rangeMax: uiText("Faixa Máx.", "asset type estufa-banho-termico"),
      resolution: uiText(
        "Resolução do Indicador",
        "asset type estufa-banho-termico",
      ),
      chamberVolume: uiText(
        "Volume da Câmara",
        "asset type estufa-banho-termico",
      ),
    },
    options: {
      instrumentType: [
        uiText("Estufa", "asset type estufa-banho-termico"),
        uiText("Mufla", "asset type estufa-banho-termico"),
        uiText("Banho termostático", "asset type estufa-banho-termico"),
        uiText("Incubadora", "asset type estufa-banho-termico"),
        uiText("Freezer/Refrigerador", "asset type estufa-banho-termico"),
      ],
    },
  },
  "camara-climatica": {
    context: "asset type camara-climatica",
    name: uiText("Câmara Climática", "asset type camara-climatica"),
    description: uiText(
      "Câmaras climáticas e de estabilidade para temperatura e umidade relativa",
      "asset type camara-climatica",
    ),
    fields: {
      tempRangeMin: uiText(
        "Faixa de Temperatura Mín.",
        "asset type camara-climatica",
      ),
      tempRangeMax: uiText(
        "Faixa de Temperatura Máx.",
        "asset type camara-climatica",
      ),
      tempResolution: uiText(
        "Resolução de Temperatura",
        "asset type camara-climatica",
      ),
      humidityRangeMin: uiText(
        "Faixa de Umidade Mín.",
        "asset type camara-climatica",
      ),
      humidityRangeMax: uiText(
        "Faixa de Umidade Máx.",
        "asset type camara-climatica",
      ),
      humidityResolution: uiText(
        "Resolução de Umidade",
        "asset type camara-climatica",
      ),
    },
  },
  "vidraria-volumetrica": {
    context: "asset type vidraria-volumetrica",
    name: uiText("Vidraria Volumétrica", "asset type vidraria-volumetrica"),
    description: uiText(
      "Balões volumétricos, buretas, provetas e pipetas de vidro (calibração gravimétrica de volume)",
      "asset type vidraria-volumetrica",
    ),
    fields: {
      nominalVolume: uiText(
        "Volume Nominal",
        "asset type vidraria-volumetrica",
      ),
      instrumentType: uiText("Tipo", "asset type vidraria-volumetrica"),
      accuracyClass: uiText("Classe", "asset type vidraria-volumetrica"),
      calibrationMode: uiText(
        "Modo de Calibração",
        "asset type vidraria-volumetrica",
      ),
      scaleDivision: uiText("Menor Divisão", "asset type vidraria-volumetrica"),
    },
    options: {
      instrumentType: [
        uiText("Balão volumétrico", "asset type vidraria-volumetrica"),
        uiText("Bureta", "asset type vidraria-volumetrica"),
        uiText("Proveta", "asset type vidraria-volumetrica"),
        uiText("Pipeta volumétrica", "asset type vidraria-volumetrica"),
        uiText("Pipeta graduada", "asset type vidraria-volumetrica"),
        uiText("Dispensador", "asset type vidraria-volumetrica"),
      ],
      calibrationMode: [
        uiText("Para conter (TC/In)", "asset type vidraria-volumetrica"),
        uiText("Para dispensar (TD/Ex)", "asset type vidraria-volumetrica"),
      ],
    },
  },
  "trena-escala": {
    context: "asset type trena-escala",
    name: uiText("Trena / Escala Métrica", "asset type trena-escala"),
    description: uiText(
      "Trenas, escalas e réguas metálicas para medição dimensional linear",
      "asset type trena-escala",
    ),
    fields: {
      capacity: uiText("Capacidade", "asset type trena-escala"),
      resolution: uiText(
        "Resolução (menor divisão)",
        "asset type trena-escala",
      ),
      instrumentType: uiText("Tipo", "asset type trena-escala"),
      accuracyClass: uiText("Classe de Exatidão", "asset type trena-escala"),
    },
    options: {
      instrumentType: [
        uiText("Trena", "asset type trena-escala"),
        uiText("Escala/Régua", "asset type trena-escala"),
        uiText("Fita métrica", "asset type trena-escala"),
      ],
    },
  },
  "analisador-umidade": {
    context: "asset type analisador-umidade",
    name: uiText("Analisador de Umidade", "asset type analisador-umidade"),
    description: uiText(
      "Analisadores de umidade por termogravimetria (balança de secagem por aquecimento)",
      "asset type analisador-umidade",
    ),
    fields: {
      capacity: uiText("Capacidade Máxima", "asset type analisador-umidade"),
      resolution: uiText(
        "Resolução de Massa (d)",
        "asset type analisador-umidade",
      ),
      moistureResolution: uiText(
        "Resolução de Umidade",
        "asset type analisador-umidade",
      ),
      dryingTempMax: uiText(
        "Temperatura Máx. de Secagem",
        "asset type analisador-umidade",
      ),
      heatingTechnology: uiText(
        "Tecnologia de Aquecimento",
        "asset type analisador-umidade",
      ),
    },
    options: {
      heatingTechnology: [
        uiText("Halógeno", "asset type analisador-umidade"),
        uiText("Infravermelho", "asset type analisador-umidade"),
        uiText("Micro-ondas", "asset type analisador-umidade"),
      ],
    },
  },
  "prensa-hidraulica": {
    context: "asset type prensa-hidraulica",
    name: uiText("Prensa Hidráulica", "asset type prensa-hidraulica"),
    description: uiText(
      "Prensas hidráulicas e máquinas de ensaio para medição de força de compressão",
      "asset type prensa-hidraulica",
    ),
    fields: {
      capacity: uiText("Capacidade Máxima", "asset type prensa-hidraulica"),
      resolution: uiText("Resolução", "asset type prensa-hidraulica"),
      loadMode: uiText("Modo de Carga", "asset type prensa-hidraulica"),
      accuracyClass: uiText(
        "Classe de Exatidão",
        "asset type prensa-hidraulica",
      ),
    },
    options: {
      loadMode: [
        uiText("Compressão", "asset type prensa-hidraulica"),
        uiText("Tração", "asset type prensa-hidraulica"),
        uiText("Tração/Compressão", "asset type prensa-hidraulica"),
      ],
    },
  },
} as const satisfies Readonly<Record<string, SystemAssetTypeText>>;

type SystemAssetTypeText = {
  readonly context: string;
  readonly name: string;
  readonly description: string;
  readonly fields: Readonly<Record<string, string>>;
  readonly options?: Readonly<Record<string, readonly string[]>>;
};

export type SystemAssetTypeSlug = keyof typeof SYSTEM_ASSET_TYPES;

export type SystemAssetTypeFieldKey<S extends SystemAssetTypeSlug> =
  keyof (typeof SYSTEM_ASSET_TYPES)[S]["fields"];

export const SYSTEM_ASSET_TYPE_SLUGS = Object.keys(SYSTEM_ASSET_TYPES).filter(
  isSystemAssetTypeSlug,
);

export function isSystemAssetTypeSlug(
  slug: string | null | undefined,
): slug is SystemAssetTypeSlug {
  return typeof slug === "string" && Object.hasOwn(SYSTEM_ASSET_TYPES, slug);
}

function systemAssetType(
  slug: string | null | undefined,
): SystemAssetTypeText | null {
  return isSystemAssetTypeSlug(slug) ? SYSTEM_ASSET_TYPES[slug] : null;
}

export function systemAssetTypeFieldLabel(
  slug: string | null | undefined,
  key: string,
): string | null {
  const type = systemAssetType(slug);
  const label = type?.fields[key];
  return type && label !== undefined ? label : null;
}

export function systemAssetTypeOptions(
  slug: string | null | undefined,
  key: string,
): readonly string[] {
  return systemAssetType(slug)?.options?.[key] ?? [];
}

export function assetTypeLabel(
  slug: string | null | undefined,
  name: string,
): string;
export function assetTypeLabel(
  slug: string | null | undefined,
  name: string | null | undefined,
): string | null;
export function assetTypeLabel(
  slug: string | null | undefined,
  name: string | null | undefined,
): string | null {
  const type = systemAssetType(slug);
  if (type) return translateUiText(type.name, type.context);
  return name ?? null;
}

export function assetTypeDescription(
  slug: string | null | undefined,
  description: string | null | undefined,
): string | null {
  const type = systemAssetType(slug);
  if (type) return translateUiText(type.description, type.context);
  return description ?? null;
}

export function assetTypeFieldLabel(
  slug: string | null | undefined,
  field: { readonly key: string; readonly label: string },
): string {
  const type = systemAssetType(slug);
  const label = type?.fields[field.key];
  return type && label !== undefined
    ? translateUiText(label, type.context)
    : field.label;
}

export function assetTypeOptionLabel(
  slug: string | null | undefined,
  key: string,
  option: string,
): string {
  const type = systemAssetType(slug);
  return type && (type.options?.[key] ?? []).includes(option)
    ? translateUiText(option, type.context)
    : option;
}

export type LocalizedAssetTypeField<F> = F & {
  readonly sourceLabel: string;
  readonly optionLabels?: Readonly<Record<string, string>>;
};

export function localizeAssetTypeDefinition<
  F extends { readonly key: string; readonly label: string },
>(
  slug: string | null | undefined,
  definition: readonly F[],
): Array<LocalizedAssetTypeField<F>> {
  return definition.map((field) => {
    const options = systemAssetTypeOptions(slug, field.key);
    return {
      ...field,
      sourceLabel: systemAssetTypeFieldLabel(slug, field.key) ?? field.label,
      label: assetTypeFieldLabel(slug, field),
      ...(options.length > 0
        ? {
            optionLabels: Object.fromEntries(
              options.map((option) => [
                option,
                assetTypeOptionLabel(slug, field.key, option),
              ]),
            ),
          }
        : {}),
    };
  });
}

export function byAssetTypeLabel(
  locale: string,
): (
  a: { readonly slug: string | null; readonly name: string },
  b: { readonly slug: string | null; readonly name: string },
) => number {
  return (a, b) =>
    assetTypeLabel(a.slug, a.name).localeCompare(
      assetTypeLabel(b.slug, b.name),
      locale,
    );
}
