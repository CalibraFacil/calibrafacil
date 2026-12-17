import type { AssetTypeDocumentText } from "./types.js";

export const ptPT: AssetTypeDocumentText = {
  "balanca-digital": {
    name: "Balança eletrónica",
    fields: {
      capacity: "Capacidade máxima (Max)",
      resolution: "Divisão real (d)",
      accuracyClass: "Classe de exatidão",
      verificationScaleInterval: "Divisão de verificação (e)",
      minimumCapacity: "Capacidade mínima (Min)",
      verificationScaleIntervals: "Número de divisões de verificação (n)",
      weighingRanges: "Gamas de pesagem",
      portaria: "Portaria de aprovação de modelo do Inmetro (PAM)",
      inmetroRegistration: "Registo/aprovação Inmetro",
      linearity: "Linearidade",
      repeatability: "Repetibilidade",
    },
  },
  termohigrometro: {
    name: "Termo-higrómetro",
    fields: {
      tempRangeMin: "Gama de temperatura mín.",
      tempRangeMax: "Gama de temperatura máx.",
      tempResolution: "Resolução de temperatura",
      humidityRangeMin: "Gama de humidade mín.",
      humidityRangeMax: "Gama de humidade máx.",
      humidityResolution: "Resolução de humidade",
    },
  },
  paquimetro: {
    name: "Paquímetro",
    fields: {
      capacity: "Intervalo de medição",
      resolution: "Resolução",
      instrumentType: "Tipo",
      jawType: "Tipo de bicos",
    },
    options: {
      instrumentType: {
        Analógico: "Analógico",
        Digital: "Digital",
      },
      jawType: {
        Universal: "Normal",
        "Bico Fino": "Bicos finos",
        "Bico Longo": "Bicos longos",
      },
    },
  },
  micrometro: {
    name: "Micrómetro",
    fields: {
      rangeMin: "Intervalo de medição mín.",
      rangeMax: "Intervalo de medição máx.",
      resolution: "Resolução",
      instrumentType: "Tipo",
    },
    options: {
      instrumentType: {
        Externo: "De exteriores",
        Interno: "De interiores",
        "De Profundidade": "De profundidade",
      },
    },
  },
  "termometro-liquido-vidro": {
    name: "Termómetro de líquido em vidro",
    fields: {
      rangeMin: "Intervalo de medição mín.",
      rangeMax: "Intervalo de medição máx.",
      scaleDivision: "Divisão de escala",
      immersionDepth: "Profundidade de imersão",
      immersionType: "Tipo de imersão",
    },
    options: {
      immersionType: {
        Total: "Imersão total",
        Parcial: "Imersão parcial",
        Completa: "Imersão completa",
      },
    },
  },
  manometro: {
    name: "Manómetro",
    fields: {
      rangeMin: "Intervalo de medição mín.",
      rangeMax: "Intervalo de medição máx.",
      pressureUnit: "Unidade de pressão",
      accuracyClass: "Classe de exatidão",
      dialDiameter: "Diâmetro do mostrador",
    },
  },
  "bloco-padrao": {
    name: "Bloco-padrão",
    fields: {
      nominalSize: "Comprimento nominal",
      material: "Material",
      grade: "Classe de tolerância",
      thermalCoefficient: "Coeficiente de dilatação térmica",
    },
    options: {
      material: {
        Aço: "Aço",
        Cerâmica: "Cerâmica",
        "Carboneto de Tungstênio": "Carboneto de tungsténio",
      },
    },
  },
  "relogio-comparador": {
    name: "Comparador",
    fields: {
      capacity: "Intervalo de medição",
      resolution: "Resolução",
      dialReading: "Curso por volta",
      instrumentType: "Tipo",
    },
    options: {
      instrumentType: {
        Analógico: "Analógico",
        Digital: "Digital",
      },
    },
  },
  "termometro-digital": {
    name: "Termómetro digital",
    fields: {
      rangeMin: "Intervalo de medição mín.",
      rangeMax: "Intervalo de medição máx.",
      resolution: "Resolução",
      sensorType: "Tipo de sensor",
      channelCount: "Número de canais",
    },
    options: {
      sensorType: {
        "Termopar K": "Termopar tipo K",
        "Termopar J": "Termopar tipo J",
        Termistor: "Termístor",
      },
    },
  },
  pipeta: {
    name: "Pipeta de êmbolo",
    fields: {
      volumeMin: "Volume mín.",
      volumeMax: "Volume máx.",
      channelCount: "Número de canais",
      volumeType: "Tipo de volume",
    },
    options: {
      volumeType: {
        Fixo: "Fixo",
        Variável: "Variável",
      },
    },
  },
  cronometro: {
    name: "Cronómetro",
    fields: {
      resolution: "Resolução",
      rangeMax: "Tempo máximo de medição",
      memoryCount: "Número de memórias",
    },
  },
  torquimetro: {
    name: "Chave dinamométrica",
    fields: {
      rangeMin: "Intervalo de medição mín.",
      rangeMax: "Intervalo de medição máx.",
      resolution: "Resolução",
      instrumentType: "Tipo",
      driveSize: "Encabadouro quadrado",
    },
    options: {
      instrumentType: {
        Estalo: "De disparo",
        Relógio: "De mostrador",
        Digital: "Digital",
      },
    },
  },
  dinamometro: {
    name: "Dinamómetro",
    fields: {
      capacity: "Capacidade máxima",
      resolution: "Resolução",
      forceUnit: "Unidade de força",
      loadMode: "Modo de carga",
      accuracyClass: "Classe de exatidão",
    },
    options: {
      loadMode: {
        Tração: "Tração",
        Compressão: "Compressão",
        "Tração/Compressão": "Tração/compressão",
      },
    },
  },
  "multimetro-digital": {
    name: "Multímetro digital",
    fields: {
      displayDigits: "Dígitos",
      voltageRangeMax: "Gama de tensão máx.",
      currentRangeMax: "Gama de corrente máx.",
      resistanceRangeMax: "Gama de resistência máx.",
      accuracyClass: "Exatidão (% da leitura + dígitos)",
    },
  },
  tacometro: {
    name: "Taquímetro",
    fields: {
      rangeMin: "Intervalo de medição mín.",
      rangeMax: "Intervalo de medição máx.",
      resolution: "Resolução",
      instrumentType: "Tipo",
    },
    options: {
      instrumentType: {
        Contato: "De contacto",
        Óptico: "Ótico",
        "Contato/Óptico": "De contacto/ótico",
      },
    },
  },
  hidrometro: {
    name: "Contador de água",
    fields: {
      measurementPrinciple: "Princípio de medição",
      indicatorType: "Dispositivo indicador",
      nominalDiameter: "Diâmetro nominal (DN)",
      connectionThread: "Rosca de ligação",
      permanentFlowRate: "Caudal permanente (Q3)",
      metrologicalClass: "Classe metrológica (razão R)",
      totalizerCapacity: "Gama de indicação do totalizador",
      resolution: "Divisão de verificação do totalizador",
      inmetroRegistration: "Registo/aprovação Inmetro",
    },
    options: {
      measurementPrinciple: {
        "Velocimétrico unijato": "Jato único",
        "Velocimétrico multijato": "Jato múltiplo",
        Woltmann: "Woltmann",
        Volumétrico: "Volumétrico",
        "Ultrassônico (estático)": "Ultrassónico (estático)",
        "Eletromagnético (estático)": "Eletromagnético (estático)",
      },
      indicatorType: {
        "Analógico (relojoaria)": "Mecânico (relojoaria)",
        "Digital (eletrônico)": "Eletrónico (digital)",
      },
      connectionThread: {
        Flangeado: "Flangeado",
      },
    },
  },
  esfigmomanometro: {
    name: "Esfigmomanómetro",
    fields: {
      rangeMin: "Intervalo de medição mín.",
      rangeMax: "Intervalo de medição máx.",
      scaleDivision: "Divisão de escala",
      instrumentType: "Tipo",
      inmetroRegistration: "Registo/aprovação Inmetro",
    },
    options: {
      instrumentType: {
        Aneroide: "Aneroide",
        Digital: "Digital",
        "Coluna de mercúrio": "Coluna de mercúrio",
      },
    },
  },
  "medidor-gas": {
    name: "Contador de gás",
    fields: {
      technology: "Tecnologia de medição",
      cyclicVolume: "Volume cíclico",
      minFlowRate: "Caudal mínimo (Qmin)",
      maxFlowRate: "Caudal máximo (Qmax)",
      totalizerCapacity: "Gama de indicação do totalizador",
      inmetroRegistration: "Registo/aprovação Inmetro",
    },
    options: {
      technology: {
        diafragma: "De membrana",
        ultrassonico: "Ultrassónico",
        turbina: "De turbina",
        rotativo: "Rotativo",
      },
    },
  },
  "peso-padrao": {
    name: "Massa-padrão",
    fields: {
      nominalValue: "Valor nominal",
      oimlClass: "Classe de exatidão (OIML R 111)",
      material: "Material",
      shape: "Forma",
    },
    options: {
      material: {
        "Aço inoxidável": "Aço inoxidável",
        Latão: "Latão",
        "Ferro fundido": "Ferro fundido",
        Outro: "Outro",
      },
      shape: {
        Cilíndrico: "Cilíndrico",
        Paralelepípedo: "Paralelepipédico",
        Disco: "Disco",
        Outro: "Outro",
      },
    },
  },
  "termometro-infravermelho": {
    name: "Termómetro de infravermelhos",
    fields: {
      rangeMin: "Intervalo de medição mín.",
      rangeMax: "Intervalo de medição máx.",
      resolution: "Resolução",
      emissivity: "Emissividade (ajuste)",
      distanceToSpotRatio: "Relação distância/alvo (D:S)",
    },
  },
  "estufa-banho-termico": {
    name: "Estufa / banho termostático",
    fields: {
      instrumentType: "Tipo",
      rangeMin: "Intervalo de medição mín.",
      rangeMax: "Intervalo de medição máx.",
      resolution: "Resolução do indicador",
      chamberVolume: "Volume da câmara",
    },
    options: {
      instrumentType: {
        Estufa: "Estufa",
        Mufla: "Mufla",
        "Banho termostático": "Banho termostático",
        Incubadora: "Incubadora",
        "Freezer/Refrigerador": "Congelador/frigorífico",
      },
    },
  },
  "camara-climatica": {
    name: "Câmara climática",
    fields: {
      tempRangeMin: "Gama de temperatura mín.",
      tempRangeMax: "Gama de temperatura máx.",
      tempResolution: "Resolução de temperatura",
      humidityRangeMin: "Gama de humidade mín.",
      humidityRangeMax: "Gama de humidade máx.",
      humidityResolution: "Resolução de humidade",
    },
  },
  "vidraria-volumetrica": {
    name: "Material volumétrico de vidro",
    fields: {
      nominalVolume: "Volume nominal",
      instrumentType: "Tipo",
      accuracyClass: "Classe",
      calibrationMode: "Ajuste",
      scaleDivision: "Menor divisão",
    },
    options: {
      instrumentType: {
        "Balão volumétrico": "Balão volumétrico",
        Bureta: "Bureta",
        Proveta: "Proveta",
        "Pipeta volumétrica": "Pipeta volumétrica",
        "Pipeta graduada": "Pipeta graduada",
        Dispensador: "Dispensador",
      },
      calibrationMode: {
        "Para conter (TC/In)": "Para conter (TC/In)",
        "Para dispensar (TD/Ex)": "Para escoar (TD/Ex)",
      },
    },
  },
  "trena-escala": {
    name: "Fita métrica / régua",
    fields: {
      capacity: "Intervalo de medição",
      resolution: "Resolução (menor divisão)",
      instrumentType: "Tipo",
      accuracyClass: "Classe de exatidão",
    },
    options: {
      instrumentType: {
        Trena: "Fita métrica",
        "Escala/Régua": "Escala/régua",
        "Fita métrica": "Fita de costura",
      },
    },
  },
  "analisador-umidade": {
    name: "Analisador de humidade",
    fields: {
      capacity: "Capacidade máxima (Max)",
      resolution: "Divisão real da massa (d)",
      moistureResolution: "Resolução de humidade",
      dryingTempMax: "Temperatura máx. de secagem",
      heatingTechnology: "Tecnologia de aquecimento",
    },
    options: {
      heatingTechnology: {
        Halógeno: "Halogéneo",
        Infravermelho: "Infravermelhos",
        "Micro-ondas": "Micro-ondas",
      },
    },
  },
  "prensa-hidraulica": {
    name: "Prensa hidráulica",
    fields: {
      capacity: "Capacidade máxima",
      resolution: "Resolução",
      loadMode: "Modo de carga",
      accuracyClass: "Classe de exatidão",
    },
    options: {
      loadMode: {
        Compressão: "Compressão",
        Tração: "Tração",
        "Tração/Compressão": "Tração/compressão",
      },
    },
  },
};
