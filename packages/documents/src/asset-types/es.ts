import type { AssetTypeDocumentText } from "./types.js";

export const es: AssetTypeDocumentText = {
  "balanca-digital": {
    name: "Balanza electrónica",
    fields: {
      capacity: "Alcance máximo (Máx)",
      resolution: "División de escala (d)",
      accuracyClass: "Clase de exactitud",
      verificationScaleInterval: "División de verificación (e)",
      minimumCapacity: "Alcance mínimo (Mín)",
      verificationScaleIntervals: "Número de divisiones de verificación (n)",
      weighingRanges: "Intervalos de pesaje",
      portaria: "Ordenanza de aprobación de modelo del Inmetro (PAM)",
      inmetroRegistration: "Registro/aprobación del Inmetro",
      linearity: "Linealidad",
      repeatability: "Repetibilidad",
    },
  },
  termohigrometro: {
    name: "Termohigrómetro",
    fields: {
      tempRangeMin: "Intervalo de temperatura mín.",
      tempRangeMax: "Intervalo de temperatura máx.",
      tempResolution: "Resolución de temperatura",
      humidityRangeMin: "Intervalo de humedad mín.",
      humidityRangeMax: "Intervalo de humedad máx.",
      humidityResolution: "Resolución de humedad",
    },
  },
  paquimetro: {
    name: "Calibrador vernier",
    fields: {
      capacity: "Intervalo de medición",
      resolution: "Resolución",
      instrumentType: "Tipo",
      jawType: "Tipo de puntas",
    },
    options: {
      instrumentType: {
        Analógico: "Analógico",
        Digital: "Digital",
      },
      jawType: {
        Universal: "Estándar",
        "Bico Fino": "Puntas finas",
        "Bico Longo": "Puntas largas",
      },
    },
  },
  micrometro: {
    name: "Micrómetro",
    fields: {
      rangeMin: "Intervalo de medición mín.",
      rangeMax: "Intervalo de medición máx.",
      resolution: "Resolución",
      instrumentType: "Tipo",
    },
    options: {
      instrumentType: {
        Externo: "De exteriores",
        Interno: "De interiores",
        "De Profundidade": "De profundidad",
      },
    },
  },
  "termometro-liquido-vidro": {
    name: "Termómetro de líquido en vidrio",
    fields: {
      rangeMin: "Intervalo de medición mín.",
      rangeMax: "Intervalo de medición máx.",
      scaleDivision: "División de escala",
      immersionDepth: "Profundidad de inmersión",
      immersionType: "Tipo de inmersión",
    },
    options: {
      immersionType: {
        Total: "Inmersión total",
        Parcial: "Inmersión parcial",
        Completa: "Inmersión completa",
      },
    },
  },
  manometro: {
    name: "Manómetro",
    fields: {
      rangeMin: "Intervalo de medición mín.",
      rangeMax: "Intervalo de medición máx.",
      pressureUnit: "Unidad de presión",
      accuracyClass: "Clase de exactitud",
      dialDiameter: "Diámetro de la carátula",
    },
  },
  "bloco-padrao": {
    name: "Bloque patrón",
    fields: {
      nominalSize: "Longitud nominal",
      material: "Material",
      grade: "Grado",
      thermalCoefficient: "Coeficiente de dilatación térmica",
    },
    options: {
      material: {
        Aço: "Acero",
        Cerâmica: "Cerámica",
        "Carboneto de Tungstênio": "Carburo de tungsteno",
      },
    },
  },
  "relogio-comparador": {
    name: "Indicador de carátula",
    fields: {
      capacity: "Intervalo de medición",
      resolution: "Resolución",
      dialReading: "Recorrido por vuelta",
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
      rangeMin: "Intervalo de medición mín.",
      rangeMax: "Intervalo de medición máx.",
      resolution: "Resolución",
      sensorType: "Tipo de sensor",
      channelCount: "Número de canales",
    },
    options: {
      sensorType: {
        "Termopar K": "Termopar tipo K",
        "Termopar J": "Termopar tipo J",
        Termistor: "Termistor",
      },
    },
  },
  pipeta: {
    name: "Pipeta de émbolo",
    fields: {
      volumeMin: "Volumen mín.",
      volumeMax: "Volumen máx.",
      channelCount: "Número de canales",
      volumeType: "Tipo de volumen",
    },
    options: {
      volumeType: {
        Fixo: "Fijo",
        Variável: "Variable",
      },
    },
  },
  cronometro: {
    name: "Cronómetro",
    fields: {
      resolution: "Resolución",
      rangeMax: "Tiempo máximo de medición",
      memoryCount: "Número de memorias",
    },
  },
  torquimetro: {
    name: "Torquímetro",
    fields: {
      rangeMin: "Intervalo de medición mín.",
      rangeMax: "Intervalo de medición máx.",
      resolution: "Resolución",
      instrumentType: "Tipo",
      driveSize: "Cuadro de mando",
    },
    options: {
      instrumentType: {
        Estalo: "De trinquete (clic)",
        Relógio: "De carátula",
        Digital: "Digital",
      },
    },
  },
  dinamometro: {
    name: "Dinamómetro",
    fields: {
      capacity: "Capacidad máxima",
      resolution: "Resolución",
      forceUnit: "Unidad de fuerza",
      loadMode: "Modo de carga",
      accuracyClass: "Clase de exactitud",
    },
    options: {
      loadMode: {
        Tração: "Tensión",
        Compressão: "Compresión",
        "Tração/Compressão": "Tensión/compresión",
      },
    },
  },
  "multimetro-digital": {
    name: "Multímetro digital",
    fields: {
      displayDigits: "Dígitos",
      voltageRangeMax: "Intervalo de tensión máx.",
      currentRangeMax: "Intervalo de corriente máx.",
      resistanceRangeMax: "Intervalo de resistencia máx.",
      accuracyClass: "Exactitud (% de la lectura + dígitos)",
    },
  },
  tacometro: {
    name: "Tacómetro",
    fields: {
      rangeMin: "Intervalo de medición mín.",
      rangeMax: "Intervalo de medición máx.",
      resolution: "Resolución",
      instrumentType: "Tipo",
    },
    options: {
      instrumentType: {
        Contato: "De contacto",
        Óptico: "Óptico",
        "Contato/Óptico": "De contacto/óptico",
      },
    },
  },
  hidrometro: {
    name: "Medidor de agua",
    fields: {
      measurementPrinciple: "Principio de medición",
      indicatorType: "Dispositivo indicador",
      nominalDiameter: "Diámetro nominal (DN)",
      connectionThread: "Rosca de conexión",
      permanentFlowRate: "Caudal permanente (Q3)",
      metrologicalClass: "Clase metrológica (relación R)",
      totalizerCapacity: "Intervalo de indicación del totalizador",
      resolution: "División de verificación del totalizador",
      inmetroRegistration: "Registro/aprobación del Inmetro",
    },
    options: {
      measurementPrinciple: {
        "Velocimétrico unijato": "Chorro único",
        "Velocimétrico multijato": "Chorro múltiple",
        Woltmann: "Woltmann",
        Volumétrico: "Volumétrico",
        "Ultrassônico (estático)": "Ultrasónico (estático)",
        "Eletromagnético (estático)": "Electromagnético (estático)",
      },
      indicatorType: {
        "Analógico (relojoaria)": "Mecánico (relojería)",
        "Digital (eletrônico)": "Electrónico (digital)",
      },
      connectionThread: {
        Flangeado: "Bridado",
      },
    },
  },
  esfigmomanometro: {
    name: "Esfigmomanómetro",
    fields: {
      rangeMin: "Intervalo de medición mín.",
      rangeMax: "Intervalo de medición máx.",
      scaleDivision: "División de escala",
      instrumentType: "Tipo",
      inmetroRegistration: "Registro/aprobación del Inmetro",
    },
    options: {
      instrumentType: {
        Aneroide: "Aneroide",
        Digital: "Digital",
        "Coluna de mercúrio": "Columna de mercurio",
      },
    },
  },
  "medidor-gas": {
    name: "Medidor de gas",
    fields: {
      technology: "Tecnología de medición",
      cyclicVolume: "Volumen cíclico",
      minFlowRate: "Caudal mínimo (Qmin)",
      maxFlowRate: "Caudal máximo (Qmax)",
      totalizerCapacity: "Intervalo de indicación del totalizador",
      inmetroRegistration: "Registro/aprobación del Inmetro",
    },
    options: {
      technology: {
        diafragma: "Diafragma",
        ultrassonico: "Ultrasónico",
        turbina: "Turbina",
        rotativo: "Rotativo",
      },
    },
  },
  "peso-padrao": {
    name: "Pesa patrón",
    fields: {
      nominalValue: "Valor nominal",
      oimlClass: "Clase de exactitud (OIML R 111)",
      material: "Material",
      shape: "Forma",
    },
    options: {
      material: {
        "Aço inoxidável": "Acero inoxidable",
        Latão: "Latón",
        "Ferro fundido": "Hierro fundido",
        Outro: "Otro",
      },
      shape: {
        Cilíndrico: "Cilíndrico",
        Paralelepípedo: "Paralelepípedo",
        Disco: "Disco",
        Outro: "Otro",
      },
    },
  },
  "termometro-infravermelho": {
    name: "Termómetro infrarrojo",
    fields: {
      rangeMin: "Intervalo de medición mín.",
      rangeMax: "Intervalo de medición máx.",
      resolution: "Resolución",
      emissivity: "Emisividad (ajuste)",
      distanceToSpotRatio: "Relación distancia/objetivo (D:S)",
    },
  },
  "estufa-banho-termico": {
    name: "Estufa / baño termostático",
    fields: {
      instrumentType: "Tipo",
      rangeMin: "Intervalo de medición mín.",
      rangeMax: "Intervalo de medición máx.",
      resolution: "Resolución del indicador",
      chamberVolume: "Volumen de la cámara",
    },
    options: {
      instrumentType: {
        Estufa: "Estufa",
        Mufla: "Mufla",
        "Banho termostático": "Baño termostático",
        Incubadora: "Incubadora",
        "Freezer/Refrigerador": "Congelador/refrigerador",
      },
    },
  },
  "camara-climatica": {
    name: "Cámara climática",
    fields: {
      tempRangeMin: "Intervalo de temperatura mín.",
      tempRangeMax: "Intervalo de temperatura máx.",
      tempResolution: "Resolución de temperatura",
      humidityRangeMin: "Intervalo de humedad mín.",
      humidityRangeMax: "Intervalo de humedad máx.",
      humidityResolution: "Resolución de humedad",
    },
  },
  "vidraria-volumetrica": {
    name: "Material volumétrico de vidrio",
    fields: {
      nominalVolume: "Volumen nominal",
      instrumentType: "Tipo",
      accuracyClass: "Clase",
      calibrationMode: "Ajuste",
      scaleDivision: "División mínima",
    },
    options: {
      instrumentType: {
        "Balão volumétrico": "Matraz aforado",
        Bureta: "Bureta",
        Proveta: "Probeta",
        "Pipeta volumétrica": "Pipeta volumétrica",
        "Pipeta graduada": "Pipeta graduada",
        Dispensador: "Dispensador",
      },
      calibrationMode: {
        "Para conter (TC/In)": "Para contener (TC/In)",
        "Para dispensar (TD/Ex)": "Para verter (TD/Ex)",
      },
    },
  },
  "trena-escala": {
    name: "Cinta métrica / regla",
    fields: {
      capacity: "Intervalo de medición",
      resolution: "Resolución (división mínima)",
      instrumentType: "Tipo",
      accuracyClass: "Clase de exactitud",
    },
    options: {
      instrumentType: {
        Trena: "Cinta métrica",
        "Escala/Régua": "Escala/regla",
        "Fita métrica": "Cinta de costura",
      },
    },
  },
  "analisador-umidade": {
    name: "Analizador de humedad",
    fields: {
      capacity: "Alcance máximo (Máx)",
      resolution: "División de escala de masa (d)",
      moistureResolution: "Resolución de humedad",
      dryingTempMax: "Temperatura máx. de secado",
      heatingTechnology: "Tecnología de calentamiento",
    },
    options: {
      heatingTechnology: {
        Halógeno: "Halógeno",
        Infravermelho: "Infrarrojo",
        "Micro-ondas": "Microondas",
      },
    },
  },
  "prensa-hidraulica": {
    name: "Prensa hidráulica",
    fields: {
      capacity: "Capacidad máxima",
      resolution: "Resolución",
      loadMode: "Modo de carga",
      accuracyClass: "Clase de exactitud",
    },
    options: {
      loadMode: {
        Compressão: "Compresión",
        Tração: "Tensión",
        "Tração/Compressão": "Tensión/compresión",
      },
    },
  },
};
