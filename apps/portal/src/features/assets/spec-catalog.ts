/**
 * FALLBACK for the specification fields of each instrument type. The portal's
 * asset response carries the live blueprint (`assetTypeDefinition`: label,
 * field type, fixed unit, read through `lib.ts`), and that wins. This copy of
 * the lab's seed (`packages/db/src/seed-asset-types.ts`, the only writer of
 * `asset_type`) answers when the response has no definition (an older cached
 * payload, a type the API sent without one), and it alone knows the
 * `unitFrom` rule below, which the blueprint cannot express.
 */

type SpecFieldType = "text" | "number" | "select" | "weighing_ranges";

/**
 * `type` decides how a value reads: only a `number` field gets pt-BR number
 * formatting (a `text` registration "00123" stays "00123"). `unit` is fixed by
 * the type. `unitFrom` names a sibling field that stores the unit the lab
 * chose for this instrument (a manometer's `pressureUnit`, a dynamometer's
 * `forceUnit`): the value is shown in that unit, and without one stored it
 * shows no unit rather than a wrong one (the blueprint's own `unit` for those
 * fields is only a default and is ignored).
 */
export type SpecField = {
  type: SpecFieldType;
  label: string;
  unit?: string;
  unitFrom?: string;
};

export const SPEC_CATALOG: Record<string, Record<string, SpecField>> = {
  "balanca-digital": {
    capacity: { type: "number", label: "Capacidade Máxima", unit: "g" },
    resolution: { type: "number", label: "Resolução (d)", unit: "g" },
    weighingRanges: { type: "weighing_ranges", label: "Faixas de pesagem" },
    portaria: { type: "text", label: "Portaria" },
    inmetroRegistration: { type: "text", label: "Registro/Aprovação Inmetro" },
    linearity: { type: "number", label: "Linearidade", unit: "g" },
    repeatability: { type: "number", label: "Repetitividade", unit: "g" },
  },
  termohigrometro: {
    tempRangeMin: {
      type: "number",
      label: "Faixa de Temperatura Mín.",
      unit: "°C",
    },
    tempRangeMax: {
      type: "number",
      label: "Faixa de Temperatura Máx.",
      unit: "°C",
    },
    tempResolution: {
      type: "number",
      label: "Resolução de Temperatura",
      unit: "°C",
    },
    humidityRangeMin: {
      type: "number",
      label: "Faixa de Umidade Mín.",
      unit: "%RH",
    },
    humidityRangeMax: {
      type: "number",
      label: "Faixa de Umidade Máx.",
      unit: "%RH",
    },
    humidityResolution: {
      type: "number",
      label: "Resolução de Umidade",
      unit: "%RH",
    },
  },
  paquimetro: {
    capacity: { type: "number", label: "Capacidade", unit: "mm" },
    resolution: { type: "number", label: "Resolução", unit: "mm" },
    instrumentType: { type: "select", label: "Tipo" },
    jawType: { type: "select", label: "Tipo de Bico" },
  },
  micrometro: {
    rangeMin: { type: "number", label: "Faixa Mín.", unit: "mm" },
    rangeMax: { type: "number", label: "Faixa Máx.", unit: "mm" },
    resolution: { type: "number", label: "Resolução", unit: "mm" },
    instrumentType: { type: "select", label: "Tipo" },
  },
  "termometro-liquido-vidro": {
    rangeMin: { type: "number", label: "Faixa Mín.", unit: "°C" },
    rangeMax: { type: "number", label: "Faixa Máx.", unit: "°C" },
    scaleDivision: { type: "number", label: "Divisão de Escala", unit: "°C" },
    immersionDepth: {
      type: "number",
      label: "Profundidade de Imersão",
      unit: "mm",
    },
    immersionType: { type: "select", label: "Tipo de Imersão" },
  },
  manometro: {
    rangeMin: { type: "number", label: "Faixa Mín.", unitFrom: "pressureUnit" },
    rangeMax: { type: "number", label: "Faixa Máx.", unitFrom: "pressureUnit" },
    pressureUnit: { type: "select", label: "Unidade de Pressão" },
    accuracyClass: { type: "select", label: "Classe de Exatidão" },
    dialDiameter: {
      type: "number",
      label: "Diâmetro do Mostrador",
      unit: "mm",
    },
  },
  "bloco-padrao": {
    nominalSize: { type: "number", label: "Dimensão Nominal", unit: "mm" },
    material: { type: "select", label: "Material" },
    grade: { type: "select", label: "Grau" },
    thermalCoefficient: {
      type: "number",
      label: "Coeficiente de Expansão Térmica",
      unit: "µm/(m·K)",
    },
  },
  "relogio-comparador": {
    capacity: { type: "number", label: "Capacidade", unit: "mm" },
    resolution: { type: "number", label: "Resolução", unit: "mm" },
    dialReading: { type: "number", label: "Leitura por Volta", unit: "mm" },
    instrumentType: { type: "select", label: "Tipo" },
  },
  "termometro-digital": {
    rangeMin: { type: "number", label: "Faixa Mín.", unit: "°C" },
    rangeMax: { type: "number", label: "Faixa Máx.", unit: "°C" },
    resolution: { type: "number", label: "Resolução", unit: "°C" },
    sensorType: { type: "select", label: "Tipo de Sensor" },
    channelCount: { type: "number", label: "Número de Canais" },
  },
  pipeta: {
    volumeMin: { type: "number", label: "Volume Mín.", unit: "µL" },
    volumeMax: { type: "number", label: "Volume Máx.", unit: "µL" },
    channelCount: { type: "select", label: "Número de Canais" },
    volumeType: { type: "select", label: "Tipo de Volume" },
  },
  cronometro: {
    resolution: { type: "number", label: "Resolução", unit: "s" },
    rangeMax: { type: "text", label: "Capacidade Máxima" },
    memoryCount: { type: "number", label: "Número de Memórias" },
  },
  torquimetro: {
    rangeMin: { type: "number", label: "Faixa Mín.", unit: "N·m" },
    rangeMax: { type: "number", label: "Faixa Máx.", unit: "N·m" },
    resolution: { type: "number", label: "Resolução", unit: "N·m" },
    instrumentType: { type: "select", label: "Tipo" },
    driveSize: { type: "select", label: "Encaixe" },
  },
  dinamometro: {
    capacity: {
      type: "number",
      label: "Capacidade Máxima",
      unitFrom: "forceUnit",
    },
    resolution: { type: "number", label: "Resolução", unitFrom: "forceUnit" },
    forceUnit: { type: "select", label: "Unidade de Força" },
    loadMode: { type: "select", label: "Modo de Carga" },
    accuracyClass: { type: "text", label: "Classe de Exatidão" },
  },
  "multimetro-digital": {
    displayDigits: { type: "select", label: "Dígitos" },
    voltageRangeMax: {
      type: "number",
      label: "Faixa de Tensão Máx.",
      unit: "V",
    },
    currentRangeMax: {
      type: "number",
      label: "Faixa de Corrente Máx.",
      unit: "A",
    },
    resistanceRangeMax: {
      type: "number",
      label: "Faixa de Resistência Máx.",
      unit: "MΩ",
    },
    accuracyClass: { type: "text", label: "Exatidão (% leitura + dígitos)" },
  },
  tacometro: {
    rangeMin: { type: "number", label: "Faixa Mín.", unit: "rpm" },
    rangeMax: { type: "number", label: "Faixa Máx.", unit: "rpm" },
    resolution: { type: "number", label: "Resolução", unit: "rpm" },
    instrumentType: { type: "select", label: "Tipo" },
  },
  hidrometro: {
    measurementPrinciple: { type: "select", label: "Princípio de Medição" },
    indicatorType: { type: "select", label: "Tipo de Indicação" },
    nominalDiameter: {
      type: "number",
      label: "Diâmetro Nominal (DN)",
      unit: "mm",
    },
    connectionThread: { type: "select", label: "Rosca de Conexão" },
    permanentFlowRate: {
      type: "number",
      label: "Vazão Permanente (Q3)",
      unit: "m³/h",
    },
    metrologicalClass: { type: "text", label: "Classe Metrológica (razão R)" },
    totalizerCapacity: {
      type: "number",
      label: "Capacidade do Totalizador",
      unit: "m³",
    },
    resolution: {
      type: "number",
      label: "Menor Divisão do Totalizador",
      unit: "L",
    },
    inmetroRegistration: { type: "text", label: "Registro/Aprovação Inmetro" },
  },
  esfigmomanometro: {
    rangeMin: { type: "number", label: "Faixa Mín.", unit: "mmHg" },
    rangeMax: { type: "number", label: "Faixa Máx.", unit: "mmHg" },
    scaleDivision: { type: "number", label: "Divisão de Escala", unit: "mmHg" },
    instrumentType: { type: "select", label: "Tipo" },
    inmetroRegistration: { type: "text", label: "Registro/Aprovação Inmetro" },
  },
  "medidor-gas": {
    technology: { type: "select", label: "Tecnologia de Medição" },
    cyclicVolume: { type: "number", label: "Volume Cíclico", unit: "L" },
    minFlowRate: { type: "number", label: "Vazão Mín. (Qmin)", unit: "m³/h" },
    maxFlowRate: { type: "number", label: "Vazão Máx. (Qmax)", unit: "m³/h" },
    totalizerCapacity: {
      type: "number",
      label: "Capacidade do Totalizador",
      unit: "m³",
    },
    inmetroRegistration: { type: "text", label: "Registro/Aprovação Inmetro" },
  },
  "peso-padrao": {
    nominalValue: { type: "number", label: "Valor Nominal", unit: "g" },
    oimlClass: { type: "select", label: "Classe de Exatidão (OIML R 111)" },
    material: { type: "select", label: "Material" },
    shape: { type: "select", label: "Forma" },
  },
  "termometro-infravermelho": {
    rangeMin: { type: "number", label: "Faixa Mín.", unit: "°C" },
    rangeMax: { type: "number", label: "Faixa Máx.", unit: "°C" },
    resolution: { type: "number", label: "Resolução", unit: "°C" },
    emissivity: { type: "text", label: "Emissividade (ajuste)" },
    distanceToSpotRatio: {
      type: "text",
      label: "Relação Distância:Alvo (D:S)",
    },
  },
  "estufa-banho-termico": {
    instrumentType: { type: "select", label: "Tipo" },
    rangeMin: { type: "number", label: "Faixa Mín.", unit: "°C" },
    rangeMax: { type: "number", label: "Faixa Máx.", unit: "°C" },
    resolution: { type: "number", label: "Resolução do Indicador", unit: "°C" },
    chamberVolume: { type: "number", label: "Volume da Câmara", unit: "L" },
  },
  "camara-climatica": {
    tempRangeMin: {
      type: "number",
      label: "Faixa de Temperatura Mín.",
      unit: "°C",
    },
    tempRangeMax: {
      type: "number",
      label: "Faixa de Temperatura Máx.",
      unit: "°C",
    },
    tempResolution: {
      type: "number",
      label: "Resolução de Temperatura",
      unit: "°C",
    },
    humidityRangeMin: {
      type: "number",
      label: "Faixa de Umidade Mín.",
      unit: "%RH",
    },
    humidityRangeMax: {
      type: "number",
      label: "Faixa de Umidade Máx.",
      unit: "%RH",
    },
    humidityResolution: {
      type: "number",
      label: "Resolução de Umidade",
      unit: "%RH",
    },
  },
  "vidraria-volumetrica": {
    nominalVolume: { type: "number", label: "Volume Nominal", unit: "mL" },
    instrumentType: { type: "select", label: "Tipo" },
    accuracyClass: { type: "select", label: "Classe" },
    calibrationMode: { type: "select", label: "Modo de Calibração" },
    scaleDivision: { type: "number", label: "Menor Divisão", unit: "mL" },
  },
  "trena-escala": {
    capacity: { type: "number", label: "Capacidade", unit: "m" },
    resolution: {
      type: "number",
      label: "Resolução (menor divisão)",
      unit: "mm",
    },
    instrumentType: { type: "select", label: "Tipo" },
    accuracyClass: { type: "select", label: "Classe de Exatidão" },
  },
  "analisador-umidade": {
    capacity: { type: "number", label: "Capacidade Máxima", unit: "g" },
    resolution: { type: "number", label: "Resolução de Massa (d)", unit: "g" },
    moistureResolution: {
      type: "number",
      label: "Resolução de Umidade",
      unit: "%",
    },
    dryingTempMax: {
      type: "number",
      label: "Temperatura Máx. de Secagem",
      unit: "°C",
    },
    heatingTechnology: { type: "select", label: "Tecnologia de Aquecimento" },
  },
  "prensa-hidraulica": {
    capacity: { type: "number", label: "Capacidade Máxima", unit: "kN" },
    resolution: { type: "number", label: "Resolução", unit: "kN" },
    loadMode: { type: "select", label: "Modo de Carga" },
    accuracyClass: { type: "text", label: "Classe de Exatidão" },
  },
};
