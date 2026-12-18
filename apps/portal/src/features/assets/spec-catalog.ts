type SpecFieldType = "text" | "number" | "select" | "weighing_ranges";

export type SpecField = {
  type: SpecFieldType;
  unit?: string;
  unitFrom?: string;
};

export const SPEC_CATALOG: Record<string, Record<string, SpecField>> = {
  "balanca-digital": {
    capacity: { type: "number", unit: "g" },
    resolution: { type: "number", unit: "g" },
    accuracyClass: { type: "select" },
    verificationScaleInterval: {
      type: "number",
      unit: "g",
    },
    minimumCapacity: {
      type: "number",
      unit: "g",
    },
    verificationScaleIntervals: {
      type: "number",
    },
    weighingRanges: { type: "weighing_ranges" },
    portaria: {
      type: "text",
    },
    inmetroRegistration: {
      type: "text",
    },
    linearity: { type: "number", unit: "g" },
    repeatability: { type: "number", unit: "g" },
  },
  termohigrometro: {
    tempRangeMin: {
      type: "number",
      unit: "°C",
    },
    tempRangeMax: {
      type: "number",
      unit: "°C",
    },
    tempResolution: {
      type: "number",
      unit: "°C",
    },
    humidityRangeMin: {
      type: "number",
      unit: "%RH",
    },
    humidityRangeMax: {
      type: "number",
      unit: "%RH",
    },
    humidityResolution: {
      type: "number",
      unit: "%RH",
    },
  },
  paquimetro: {
    capacity: { type: "number", unit: "mm" },
    resolution: { type: "number", unit: "mm" },
    instrumentType: { type: "select" },
    jawType: { type: "select" },
  },
  micrometro: {
    rangeMin: { type: "number", unit: "mm" },
    rangeMax: { type: "number", unit: "mm" },
    resolution: { type: "number", unit: "mm" },
    instrumentType: { type: "select" },
  },
  "termometro-liquido-vidro": {
    rangeMin: { type: "number", unit: "°C" },
    rangeMax: { type: "number", unit: "°C" },
    scaleDivision: {
      type: "number",
      unit: "°C",
    },
    immersionDepth: {
      type: "number",
      unit: "mm",
    },
    immersionType: { type: "select" },
  },
  manometro: {
    rangeMin: {
      type: "number",
      unitFrom: "pressureUnit",
    },
    rangeMax: {
      type: "number",
      unitFrom: "pressureUnit",
    },
    pressureUnit: { type: "select" },
    accuracyClass: { type: "select" },
    dialDiameter: {
      type: "number",
      unit: "mm",
    },
  },
  "bloco-padrao": {
    nominalSize: { type: "number", unit: "mm" },
    material: { type: "select" },
    grade: { type: "select" },
    thermalCoefficient: {
      type: "number",
      unit: "µm/(m·K)",
    },
  },
  "relogio-comparador": {
    capacity: { type: "number", unit: "mm" },
    resolution: { type: "number", unit: "mm" },
    dialReading: { type: "number", unit: "mm" },
    instrumentType: { type: "select" },
  },
  "termometro-digital": {
    rangeMin: { type: "number", unit: "°C" },
    rangeMax: { type: "number", unit: "°C" },
    resolution: { type: "number", unit: "°C" },
    sensorType: { type: "select" },
    channelCount: { type: "number" },
  },
  pipeta: {
    volumeMin: { type: "number", unit: "µL" },
    volumeMax: { type: "number", unit: "µL" },
    channelCount: { type: "select" },
    volumeType: { type: "select" },
  },
  cronometro: {
    resolution: { type: "number", unit: "s" },
    rangeMax: { type: "text" },
    memoryCount: { type: "number" },
  },
  torquimetro: {
    rangeMin: { type: "number", unit: "N·m" },
    rangeMax: { type: "number", unit: "N·m" },
    resolution: { type: "number", unit: "N·m" },
    instrumentType: { type: "select" },
    driveSize: { type: "select" },
  },
  dinamometro: {
    capacity: {
      type: "number",
      unitFrom: "forceUnit",
    },
    resolution: {
      type: "number",
      unitFrom: "forceUnit",
    },
    forceUnit: { type: "select" },
    loadMode: { type: "select" },
    accuracyClass: { type: "text" },
  },
  "multimetro-digital": {
    displayDigits: { type: "select" },
    voltageRangeMax: {
      type: "number",
      unit: "V",
    },
    currentRangeMax: {
      type: "number",
      unit: "A",
    },
    resistanceRangeMax: {
      type: "number",
      unit: "MΩ",
    },
    accuracyClass: { type: "text" },
  },
  tacometro: {
    rangeMin: { type: "number", unit: "rpm" },
    rangeMax: { type: "number", unit: "rpm" },
    resolution: { type: "number", unit: "rpm" },
    instrumentType: { type: "select" },
  },
  hidrometro: {
    measurementPrinciple: { type: "select" },
    indicatorType: { type: "select" },
    nominalDiameter: {
      type: "number",
      unit: "mm",
    },
    connectionThread: { type: "select" },
    permanentFlowRate: {
      type: "number",
      unit: "m³/h",
    },
    metrologicalClass: {
      type: "text",
    },
    totalizerCapacity: {
      type: "number",
      unit: "m³",
    },
    resolution: {
      type: "number",
      unit: "L",
    },
    inmetroRegistration: {
      type: "text",
    },
  },
  esfigmomanometro: {
    rangeMin: { type: "number", unit: "mmHg" },
    rangeMax: { type: "number", unit: "mmHg" },
    scaleDivision: {
      type: "number",
      unit: "mmHg",
    },
    instrumentType: { type: "select" },
    inmetroRegistration: {
      type: "text",
    },
  },
  "medidor-gas": {
    technology: { type: "select" },
    cyclicVolume: { type: "number", unit: "L" },
    minFlowRate: {
      type: "number",
      unit: "m³/h",
    },
    maxFlowRate: {
      type: "number",
      unit: "m³/h",
    },
    totalizerCapacity: {
      type: "number",
      unit: "m³",
    },
    inmetroRegistration: {
      type: "text",
    },
  },
  "peso-padrao": {
    nominalValue: { type: "number", unit: "g" },
    oimlClass: { type: "select" },
    material: { type: "select" },
    shape: { type: "select" },
  },
  "termometro-infravermelho": {
    rangeMin: { type: "number", unit: "°C" },
    rangeMax: { type: "number", unit: "°C" },
    resolution: { type: "number", unit: "°C" },
    emissivity: { type: "text" },
    distanceToSpotRatio: {
      type: "text",
    },
  },
  "estufa-banho-termico": {
    instrumentType: { type: "select" },
    rangeMin: { type: "number", unit: "°C" },
    rangeMax: { type: "number", unit: "°C" },
    resolution: {
      type: "number",
      unit: "°C",
    },
    chamberVolume: { type: "number", unit: "L" },
  },
  "camara-climatica": {
    tempRangeMin: {
      type: "number",
      unit: "°C",
    },
    tempRangeMax: {
      type: "number",
      unit: "°C",
    },
    tempResolution: {
      type: "number",
      unit: "°C",
    },
    humidityRangeMin: {
      type: "number",
      unit: "%RH",
    },
    humidityRangeMax: {
      type: "number",
      unit: "%RH",
    },
    humidityResolution: {
      type: "number",
      unit: "%RH",
    },
  },
  "vidraria-volumetrica": {
    nominalVolume: { type: "number", unit: "mL" },
    instrumentType: { type: "select" },
    accuracyClass: { type: "select" },
    calibrationMode: { type: "select" },
    scaleDivision: { type: "number", unit: "mL" },
  },
  "trena-escala": {
    capacity: { type: "number", unit: "m" },
    resolution: {
      type: "number",
      unit: "mm",
    },
    instrumentType: { type: "select" },
    accuracyClass: { type: "select" },
  },
  "analisador-umidade": {
    capacity: { type: "number", unit: "g" },
    resolution: {
      type: "number",
      unit: "g",
    },
    moistureResolution: {
      type: "number",
      unit: "%",
    },
    dryingTempMax: {
      type: "number",
      unit: "°C",
    },
    heatingTechnology: {
      type: "select",
    },
  },
  "prensa-hidraulica": {
    capacity: { type: "number", unit: "kN" },
    resolution: { type: "number", unit: "kN" },
    loadMode: { type: "select" },
    accuracyClass: { type: "text" },
  },
};
