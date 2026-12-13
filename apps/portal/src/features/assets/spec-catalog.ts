import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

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
  label: MessageDescriptor;
  unit?: string;
  unitFrom?: string;
};

export const SPEC_CATALOG: Record<string, Record<string, SpecField>> = {
  "balanca-digital": {
    capacity: { type: "number", label: msg`Capacidade Máxima`, unit: "g" },
    resolution: { type: "number", label: msg`Resolução (d)`, unit: "g" },
    weighingRanges: { type: "weighing_ranges", label: msg`Faixas de pesagem` },
    portaria: { type: "text", label: msg`Portaria` },
    inmetroRegistration: {
      type: "text",
      label: msg`Registro/Aprovação Inmetro`,
    },
    linearity: { type: "number", label: msg`Linearidade`, unit: "g" },
    repeatability: { type: "number", label: msg`Repetitividade`, unit: "g" },
  },
  termohigrometro: {
    tempRangeMin: {
      type: "number",
      label: msg`Faixa de Temperatura Mín.`,
      unit: "°C",
    },
    tempRangeMax: {
      type: "number",
      label: msg`Faixa de Temperatura Máx.`,
      unit: "°C",
    },
    tempResolution: {
      type: "number",
      label: msg`Resolução de Temperatura`,
      unit: "°C",
    },
    humidityRangeMin: {
      type: "number",
      label: msg`Faixa de Umidade Mín.`,
      unit: "%RH",
    },
    humidityRangeMax: {
      type: "number",
      label: msg`Faixa de Umidade Máx.`,
      unit: "%RH",
    },
    humidityResolution: {
      type: "number",
      label: msg`Resolução de Umidade`,
      unit: "%RH",
    },
  },
  paquimetro: {
    capacity: { type: "number", label: msg`Capacidade`, unit: "mm" },
    resolution: { type: "number", label: msg`Resolução`, unit: "mm" },
    instrumentType: { type: "select", label: msg`Tipo` },
    jawType: { type: "select", label: msg`Tipo de Bico` },
  },
  micrometro: {
    rangeMin: { type: "number", label: msg`Faixa Mín.`, unit: "mm" },
    rangeMax: { type: "number", label: msg`Faixa Máx.`, unit: "mm" },
    resolution: { type: "number", label: msg`Resolução`, unit: "mm" },
    instrumentType: { type: "select", label: msg`Tipo` },
  },
  "termometro-liquido-vidro": {
    rangeMin: { type: "number", label: msg`Faixa Mín.`, unit: "°C" },
    rangeMax: { type: "number", label: msg`Faixa Máx.`, unit: "°C" },
    scaleDivision: {
      type: "number",
      label: msg`Divisão de Escala`,
      unit: "°C",
    },
    immersionDepth: {
      type: "number",
      label: msg`Profundidade de Imersão`,
      unit: "mm",
    },
    immersionType: { type: "select", label: msg`Tipo de Imersão` },
  },
  manometro: {
    rangeMin: {
      type: "number",
      label: msg`Faixa Mín.`,
      unitFrom: "pressureUnit",
    },
    rangeMax: {
      type: "number",
      label: msg`Faixa Máx.`,
      unitFrom: "pressureUnit",
    },
    pressureUnit: { type: "select", label: msg`Unidade de Pressão` },
    accuracyClass: { type: "select", label: msg`Classe de Exatidão` },
    dialDiameter: {
      type: "number",
      label: msg`Diâmetro do Mostrador`,
      unit: "mm",
    },
  },
  "bloco-padrao": {
    nominalSize: { type: "number", label: msg`Dimensão Nominal`, unit: "mm" },
    material: { type: "select", label: msg`Material` },
    grade: { type: "select", label: msg`Grau` },
    thermalCoefficient: {
      type: "number",
      label: msg`Coeficiente de Expansão Térmica`,
      unit: "µm/(m·K)",
    },
  },
  "relogio-comparador": {
    capacity: { type: "number", label: msg`Capacidade`, unit: "mm" },
    resolution: { type: "number", label: msg`Resolução`, unit: "mm" },
    dialReading: { type: "number", label: msg`Leitura por Volta`, unit: "mm" },
    instrumentType: { type: "select", label: msg`Tipo` },
  },
  "termometro-digital": {
    rangeMin: { type: "number", label: msg`Faixa Mín.`, unit: "°C" },
    rangeMax: { type: "number", label: msg`Faixa Máx.`, unit: "°C" },
    resolution: { type: "number", label: msg`Resolução`, unit: "°C" },
    sensorType: { type: "select", label: msg`Tipo de Sensor` },
    channelCount: { type: "number", label: msg`Número de Canais` },
  },
  pipeta: {
    volumeMin: { type: "number", label: msg`Volume Mín.`, unit: "µL" },
    volumeMax: { type: "number", label: msg`Volume Máx.`, unit: "µL" },
    channelCount: { type: "select", label: msg`Número de Canais` },
    volumeType: { type: "select", label: msg`Tipo de Volume` },
  },
  cronometro: {
    resolution: { type: "number", label: msg`Resolução`, unit: "s" },
    rangeMax: { type: "text", label: msg`Capacidade Máxima` },
    memoryCount: { type: "number", label: msg`Número de Memórias` },
  },
  torquimetro: {
    rangeMin: { type: "number", label: msg`Faixa Mín.`, unit: "N·m" },
    rangeMax: { type: "number", label: msg`Faixa Máx.`, unit: "N·m" },
    resolution: { type: "number", label: msg`Resolução`, unit: "N·m" },
    instrumentType: { type: "select", label: msg`Tipo` },
    driveSize: { type: "select", label: msg`Encaixe` },
  },
  dinamometro: {
    capacity: {
      type: "number",
      label: msg`Capacidade Máxima`,
      unitFrom: "forceUnit",
    },
    resolution: {
      type: "number",
      label: msg`Resolução`,
      unitFrom: "forceUnit",
    },
    forceUnit: { type: "select", label: msg`Unidade de Força` },
    loadMode: { type: "select", label: msg`Modo de Carga` },
    accuracyClass: { type: "text", label: msg`Classe de Exatidão` },
  },
  "multimetro-digital": {
    displayDigits: { type: "select", label: msg`Dígitos` },
    voltageRangeMax: {
      type: "number",
      label: msg`Faixa de Tensão Máx.`,
      unit: "V",
    },
    currentRangeMax: {
      type: "number",
      label: msg`Faixa de Corrente Máx.`,
      unit: "A",
    },
    resistanceRangeMax: {
      type: "number",
      label: msg`Faixa de Resistência Máx.`,
      unit: "MΩ",
    },
    accuracyClass: { type: "text", label: msg`Exatidão (% leitura + dígitos)` },
  },
  tacometro: {
    rangeMin: { type: "number", label: msg`Faixa Mín.`, unit: "rpm" },
    rangeMax: { type: "number", label: msg`Faixa Máx.`, unit: "rpm" },
    resolution: { type: "number", label: msg`Resolução`, unit: "rpm" },
    instrumentType: { type: "select", label: msg`Tipo` },
  },
  hidrometro: {
    measurementPrinciple: { type: "select", label: msg`Princípio de Medição` },
    indicatorType: { type: "select", label: msg`Tipo de Indicação` },
    nominalDiameter: {
      type: "number",
      label: msg`Diâmetro Nominal (DN)`,
      unit: "mm",
    },
    connectionThread: { type: "select", label: msg`Rosca de Conexão` },
    permanentFlowRate: {
      type: "number",
      label: msg`Vazão Permanente (Q3)`,
      unit: "m³/h",
    },
    metrologicalClass: {
      type: "text",
      label: msg`Classe Metrológica (razão R)`,
    },
    totalizerCapacity: {
      type: "number",
      label: msg`Capacidade do Totalizador`,
      unit: "m³",
    },
    resolution: {
      type: "number",
      label: msg`Menor Divisão do Totalizador`,
      unit: "L",
    },
    inmetroRegistration: {
      type: "text",
      label: msg`Registro/Aprovação Inmetro`,
    },
  },
  esfigmomanometro: {
    rangeMin: { type: "number", label: msg`Faixa Mín.`, unit: "mmHg" },
    rangeMax: { type: "number", label: msg`Faixa Máx.`, unit: "mmHg" },
    scaleDivision: {
      type: "number",
      label: msg`Divisão de Escala`,
      unit: "mmHg",
    },
    instrumentType: { type: "select", label: msg`Tipo` },
    inmetroRegistration: {
      type: "text",
      label: msg`Registro/Aprovação Inmetro`,
    },
  },
  "medidor-gas": {
    technology: { type: "select", label: msg`Tecnologia de Medição` },
    cyclicVolume: { type: "number", label: msg`Volume Cíclico`, unit: "L" },
    minFlowRate: {
      type: "number",
      label: msg`Vazão Mín. (Qmin)`,
      unit: "m³/h",
    },
    maxFlowRate: {
      type: "number",
      label: msg`Vazão Máx. (Qmax)`,
      unit: "m³/h",
    },
    totalizerCapacity: {
      type: "number",
      label: msg`Capacidade do Totalizador`,
      unit: "m³",
    },
    inmetroRegistration: {
      type: "text",
      label: msg`Registro/Aprovação Inmetro`,
    },
  },
  "peso-padrao": {
    nominalValue: { type: "number", label: msg`Valor Nominal`, unit: "g" },
    oimlClass: { type: "select", label: msg`Classe de Exatidão (OIML R 111)` },
    material: { type: "select", label: msg`Material` },
    shape: { type: "select", label: msg`Forma` },
  },
  "termometro-infravermelho": {
    rangeMin: { type: "number", label: msg`Faixa Mín.`, unit: "°C" },
    rangeMax: { type: "number", label: msg`Faixa Máx.`, unit: "°C" },
    resolution: { type: "number", label: msg`Resolução`, unit: "°C" },
    emissivity: { type: "text", label: msg`Emissividade (ajuste)` },
    distanceToSpotRatio: {
      type: "text",
      label: msg`Relação Distância:Alvo (D:S)`,
    },
  },
  "estufa-banho-termico": {
    instrumentType: { type: "select", label: msg`Tipo` },
    rangeMin: { type: "number", label: msg`Faixa Mín.`, unit: "°C" },
    rangeMax: { type: "number", label: msg`Faixa Máx.`, unit: "°C" },
    resolution: {
      type: "number",
      label: msg`Resolução do Indicador`,
      unit: "°C",
    },
    chamberVolume: { type: "number", label: msg`Volume da Câmara`, unit: "L" },
  },
  "camara-climatica": {
    tempRangeMin: {
      type: "number",
      label: msg`Faixa de Temperatura Mín.`,
      unit: "°C",
    },
    tempRangeMax: {
      type: "number",
      label: msg`Faixa de Temperatura Máx.`,
      unit: "°C",
    },
    tempResolution: {
      type: "number",
      label: msg`Resolução de Temperatura`,
      unit: "°C",
    },
    humidityRangeMin: {
      type: "number",
      label: msg`Faixa de Umidade Mín.`,
      unit: "%RH",
    },
    humidityRangeMax: {
      type: "number",
      label: msg`Faixa de Umidade Máx.`,
      unit: "%RH",
    },
    humidityResolution: {
      type: "number",
      label: msg`Resolução de Umidade`,
      unit: "%RH",
    },
  },
  "vidraria-volumetrica": {
    nominalVolume: { type: "number", label: msg`Volume Nominal`, unit: "mL" },
    instrumentType: { type: "select", label: msg`Tipo` },
    accuracyClass: { type: "select", label: msg`Classe` },
    calibrationMode: { type: "select", label: msg`Modo de Calibração` },
    scaleDivision: { type: "number", label: msg`Menor Divisão`, unit: "mL" },
  },
  "trena-escala": {
    capacity: { type: "number", label: msg`Capacidade`, unit: "m" },
    resolution: {
      type: "number",
      label: msg`Resolução (menor divisão)`,
      unit: "mm",
    },
    instrumentType: { type: "select", label: msg`Tipo` },
    accuracyClass: { type: "select", label: msg`Classe de Exatidão` },
  },
  "analisador-umidade": {
    capacity: { type: "number", label: msg`Capacidade Máxima`, unit: "g" },
    resolution: {
      type: "number",
      label: msg`Resolução de Massa (d)`,
      unit: "g",
    },
    moistureResolution: {
      type: "number",
      label: msg`Resolução de Umidade`,
      unit: "%",
    },
    dryingTempMax: {
      type: "number",
      label: msg`Temperatura Máx. de Secagem`,
      unit: "°C",
    },
    heatingTechnology: {
      type: "select",
      label: msg`Tecnologia de Aquecimento`,
    },
  },
  "prensa-hidraulica": {
    capacity: { type: "number", label: msg`Capacidade Máxima`, unit: "kN" },
    resolution: { type: "number", label: msg`Resolução`, unit: "kN" },
    loadMode: { type: "select", label: msg`Modo de Carga` },
    accuracyClass: { type: "text", label: msg`Classe de Exatidão` },
  },
};
