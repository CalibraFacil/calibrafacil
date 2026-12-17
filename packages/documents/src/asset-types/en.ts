import type { AssetTypeDocumentText } from "./types.js";

export const en: AssetTypeDocumentText = {
  "balanca-digital": {
    name: "Digital balance",
    fields: {
      capacity: "Maximum capacity (Max)",
      resolution: "Actual scale interval (d)",
      accuracyClass: "Accuracy class",
      verificationScaleInterval: "Verification scale interval (e)",
      minimumCapacity: "Minimum capacity (Min)",
      verificationScaleIntervals: "Number of verification scale intervals (n)",
      weighingRanges: "Weighing ranges",
      portaria: "Inmetro model approval ordinance (PAM)",
      inmetroRegistration: "Inmetro registration/approval",
      linearity: "Linearity",
      repeatability: "Repeatability",
    },
  },
  termohigrometro: {
    name: "Thermohygrometer",
    fields: {
      tempRangeMin: "Temperature range min.",
      tempRangeMax: "Temperature range max.",
      tempResolution: "Temperature resolution",
      humidityRangeMin: "Humidity range min.",
      humidityRangeMax: "Humidity range max.",
      humidityResolution: "Humidity resolution",
    },
  },
  paquimetro: {
    name: "Caliper",
    fields: {
      capacity: "Measuring range",
      resolution: "Resolution",
      instrumentType: "Type",
      jawType: "Jaw type",
    },
    options: {
      instrumentType: {
        Analógico: "Analog",
        Digital: "Digital",
      },
      jawType: {
        Universal: "Standard",
        "Bico Fino": "Knife-edge jaws",
        "Bico Longo": "Long jaws",
      },
    },
  },
  micrometro: {
    name: "Micrometer",
    fields: {
      rangeMin: "Range min.",
      rangeMax: "Range max.",
      resolution: "Resolution",
      instrumentType: "Type",
    },
    options: {
      instrumentType: {
        Externo: "Outside",
        Interno: "Inside",
        "De Profundidade": "Depth",
      },
    },
  },
  "termometro-liquido-vidro": {
    name: "Liquid-in-glass thermometer",
    fields: {
      rangeMin: "Range min.",
      rangeMax: "Range max.",
      scaleDivision: "Scale interval",
      immersionDepth: "Immersion depth",
      immersionType: "Immersion type",
    },
    options: {
      immersionType: {
        Total: "Total immersion",
        Parcial: "Partial immersion",
        Completa: "Complete immersion",
      },
    },
  },
  manometro: {
    name: "Pressure gauge",
    fields: {
      rangeMin: "Range min.",
      rangeMax: "Range max.",
      pressureUnit: "Pressure unit",
      accuracyClass: "Accuracy class",
      dialDiameter: "Dial diameter",
    },
  },
  "bloco-padrao": {
    name: "Gauge block",
    fields: {
      nominalSize: "Nominal length",
      material: "Material",
      grade: "Grade",
      thermalCoefficient: "Coefficient of thermal expansion",
    },
    options: {
      material: {
        Aço: "Steel",
        Cerâmica: "Ceramic",
        "Carboneto de Tungstênio": "Tungsten carbide",
      },
    },
  },
  "relogio-comparador": {
    name: "Dial indicator",
    fields: {
      capacity: "Measuring range",
      resolution: "Resolution",
      dialReading: "Range per revolution",
      instrumentType: "Type",
    },
    options: {
      instrumentType: {
        Analógico: "Analog",
        Digital: "Digital",
      },
    },
  },
  "termometro-digital": {
    name: "Digital thermometer",
    fields: {
      rangeMin: "Range min.",
      rangeMax: "Range max.",
      resolution: "Resolution",
      sensorType: "Sensor type",
      channelCount: "Number of channels",
    },
    options: {
      sensorType: {
        "Termopar K": "Type K thermocouple",
        "Termopar J": "Type J thermocouple",
        Termistor: "Thermistor",
      },
    },
  },
  pipeta: {
    name: "Piston pipette",
    fields: {
      volumeMin: "Volume min.",
      volumeMax: "Volume max.",
      channelCount: "Number of channels",
      volumeType: "Volume type",
    },
    options: {
      volumeType: {
        Fixo: "Fixed",
        Variável: "Variable",
      },
    },
  },
  cronometro: {
    name: "Stopwatch",
    fields: {
      resolution: "Resolution",
      rangeMax: "Maximum measuring time",
      memoryCount: "Number of memories",
    },
  },
  torquimetro: {
    name: "Torque wrench",
    fields: {
      rangeMin: "Range min.",
      rangeMax: "Range max.",
      resolution: "Resolution",
      instrumentType: "Type",
      driveSize: "Square drive",
    },
    options: {
      instrumentType: {
        Estalo: "Click type",
        Relógio: "Dial type",
        Digital: "Digital",
      },
    },
  },
  dinamometro: {
    name: "Force gauge",
    fields: {
      capacity: "Maximum capacity",
      resolution: "Resolution",
      forceUnit: "Force unit",
      loadMode: "Loading mode",
      accuracyClass: "Accuracy class",
    },
    options: {
      loadMode: {
        Tração: "Tension",
        Compressão: "Compression",
        "Tração/Compressão": "Tension/compression",
      },
    },
  },
  "multimetro-digital": {
    name: "Digital multimeter",
    fields: {
      displayDigits: "Digits",
      voltageRangeMax: "Voltage range max.",
      currentRangeMax: "Current range max.",
      resistanceRangeMax: "Resistance range max.",
      accuracyClass: "Accuracy (% of reading + digits)",
    },
  },
  tacometro: {
    name: "Tachometer",
    fields: {
      rangeMin: "Range min.",
      rangeMax: "Range max.",
      resolution: "Resolution",
      instrumentType: "Type",
    },
    options: {
      instrumentType: {
        Contato: "Contact",
        Óptico: "Optical",
        "Contato/Óptico": "Contact/optical",
      },
    },
  },
  hidrometro: {
    name: "Water meter",
    fields: {
      measurementPrinciple: "Measuring principle",
      indicatorType: "Indicating device",
      nominalDiameter: "Nominal diameter (DN)",
      connectionThread: "Connection thread",
      permanentFlowRate: "Permanent flowrate (Q3)",
      metrologicalClass: "Metrological class (ratio R)",
      totalizerCapacity: "Indicating range of the totalizer",
      resolution: "Verification scale interval of the totalizer",
      inmetroRegistration: "Inmetro registration/approval",
    },
    options: {
      measurementPrinciple: {
        "Velocimétrico unijato": "Single-jet",
        "Velocimétrico multijato": "Multi-jet",
        Woltmann: "Woltmann",
        Volumétrico: "Volumetric",
        "Ultrassônico (estático)": "Ultrasonic (static)",
        "Eletromagnético (estático)": "Electromagnetic (static)",
      },
      indicatorType: {
        "Analógico (relojoaria)": "Mechanical (dial)",
        "Digital (eletrônico)": "Electronic (digital)",
      },
      connectionThread: {
        Flangeado: "Flanged",
      },
    },
  },
  esfigmomanometro: {
    name: "Sphygmomanometer",
    fields: {
      rangeMin: "Range min.",
      rangeMax: "Range max.",
      scaleDivision: "Scale interval",
      instrumentType: "Type",
      inmetroRegistration: "Inmetro registration/approval",
    },
    options: {
      instrumentType: {
        Aneroide: "Aneroid",
        Digital: "Digital",
        "Coluna de mercúrio": "Mercury column",
      },
    },
  },
  "medidor-gas": {
    name: "Gas meter",
    fields: {
      technology: "Measuring technology",
      cyclicVolume: "Cyclic volume",
      minFlowRate: "Minimum flowrate (Qmin)",
      maxFlowRate: "Maximum flowrate (Qmax)",
      totalizerCapacity: "Indicating range of the totalizer",
      inmetroRegistration: "Inmetro registration/approval",
    },
    options: {
      technology: {
        diafragma: "Diaphragm",
        ultrassonico: "Ultrasonic",
        turbina: "Turbine",
        rotativo: "Rotary",
      },
    },
  },
  "peso-padrao": {
    name: "Standard weight",
    fields: {
      nominalValue: "Nominal value",
      oimlClass: "Accuracy class (OIML R 111)",
      material: "Material",
      shape: "Shape",
    },
    options: {
      material: {
        "Aço inoxidável": "Stainless steel",
        Latão: "Brass",
        "Ferro fundido": "Cast iron",
        Outro: "Other",
      },
      shape: {
        Cilíndrico: "Cylindrical",
        Paralelepípedo: "Rectangular bar",
        Disco: "Disc",
        Outro: "Other",
      },
    },
  },
  "termometro-infravermelho": {
    name: "Infrared thermometer",
    fields: {
      rangeMin: "Range min.",
      rangeMax: "Range max.",
      resolution: "Resolution",
      emissivity: "Emissivity (setting)",
      distanceToSpotRatio: "Distance-to-spot ratio (D:S)",
    },
  },
  "estufa-banho-termico": {
    name: "Oven / thermostatic bath",
    fields: {
      instrumentType: "Type",
      rangeMin: "Range min.",
      rangeMax: "Range max.",
      resolution: "Indicator resolution",
      chamberVolume: "Chamber volume",
    },
    options: {
      instrumentType: {
        Estufa: "Oven",
        Mufla: "Muffle furnace",
        "Banho termostático": "Thermostatic bath",
        Incubadora: "Incubator",
        "Freezer/Refrigerador": "Freezer/refrigerator",
      },
    },
  },
  "camara-climatica": {
    name: "Climatic chamber",
    fields: {
      tempRangeMin: "Temperature range min.",
      tempRangeMax: "Temperature range max.",
      tempResolution: "Temperature resolution",
      humidityRangeMin: "Humidity range min.",
      humidityRangeMax: "Humidity range max.",
      humidityResolution: "Humidity resolution",
    },
  },
  "vidraria-volumetrica": {
    name: "Volumetric glassware",
    fields: {
      nominalVolume: "Nominal volume",
      instrumentType: "Type",
      accuracyClass: "Class",
      calibrationMode: "Adjustment",
      scaleDivision: "Smallest scale division",
    },
    options: {
      instrumentType: {
        "Balão volumétrico": "Volumetric flask",
        Bureta: "Burette",
        Proveta: "Graduated cylinder",
        "Pipeta volumétrica": "One-mark pipette",
        "Pipeta graduada": "Graduated pipette",
        Dispensador: "Dispenser",
      },
      calibrationMode: {
        "Para conter (TC/In)": "To contain (TC/In)",
        "Para dispensar (TD/Ex)": "To deliver (TD/Ex)",
      },
    },
  },
  "trena-escala": {
    name: "Measuring tape / rule",
    fields: {
      capacity: "Measuring range",
      resolution: "Resolution (smallest scale division)",
      instrumentType: "Type",
      accuracyClass: "Accuracy class",
    },
    options: {
      instrumentType: {
        Trena: "Measuring tape",
        "Escala/Régua": "Scale/rule",
        "Fita métrica": "Tape measure",
      },
    },
  },
  "analisador-umidade": {
    name: "Moisture analyzer",
    fields: {
      capacity: "Maximum capacity (Max)",
      resolution: "Mass resolution (d)",
      moistureResolution: "Humidity resolution",
      dryingTempMax: "Maximum drying temperature",
      heatingTechnology: "Heating technology",
    },
    options: {
      heatingTechnology: {
        Halógeno: "Halogen",
        Infravermelho: "Infrared",
        "Micro-ondas": "Microwave",
      },
    },
  },
  "prensa-hidraulica": {
    name: "Hydraulic press",
    fields: {
      capacity: "Maximum capacity",
      resolution: "Resolution",
      loadMode: "Loading mode",
      accuracyClass: "Accuracy class",
    },
    options: {
      loadMode: {
        Compressão: "Compression",
        Tração: "Tension",
        "Tração/Compressão": "Tension/compression",
      },
    },
  },
};
