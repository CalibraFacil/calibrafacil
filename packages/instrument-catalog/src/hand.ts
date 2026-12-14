import { CATALOG_ASSET_TYPES, type ModelPart, type ModelPlate } from "./types";

export type HandBrand = {
  name: string;
  aliases?: readonly string[];
  manufacturer: string;
  manufacturerAliases?: readonly string[];
  country: string | null;
  verified: boolean;
  source: string;
  assetTypes: readonly string[];
};

export type HandModel = {
  brand: string;
  name: string;
  family?: boolean;
  aliases?: readonly string[];
  assetTypes: readonly string[];
  part?: ModelPart;
  plate?: ModelPlate;
  verified: boolean;
  source: string;
};

const {
  scale,
  weight,
  moistureAnalyzer,
  press,
  digitalThermometer,
  glassThermometer,
  thermoHygrometer,
  forceGauge,
} = CATALOG_ASSET_TYPES;

const THERMOMETERS = [digitalThermometer, glassThermometer] as const;
const MARTE_MOISTURE =
  "marte.com.br, determinadores de umidade (lido em 2026-11-05)";
const MEMORY = "lembrança de bancada, não conferida numa fonte";

export const HAND_BRANDS: readonly HandBrand[] = [
  {
    name: "Marte",
    aliases: ["Marte Científica"],
    manufacturer: "Marte Científica & Instrumentação Industrial Ltda",
    country: "Brasil",
    verified: true,
    source: MARTE_MOISTURE,
    assetTypes: [scale, moistureAnalyzer, weight],
  },
  {
    name: "Shimadzu",
    manufacturer: "Shimadzu do Brasil Comércio Ltda",
    country: "Japão",
    verified: true,
    source: MARTE_MOISTURE,
    assetTypes: [scale, moistureAnalyzer],
  },
  {
    name: "BEL Engineering",
    aliases: ["BEL"],
    manufacturer: "BEL Equipamentos Analíticos Ltda",
    country: "Itália",
    verified: false,
    source: "anúncio de revenda (i-Thermo)",
    assetTypes: [scale, moistureAnalyzer],
  },
  {
    name: "Ohaus",
    manufacturer: "Ohaus Instruments",
    country: null,
    verified: false,
    source: "trecho de busca (linha MB)",
    assetTypes: [scale, moistureAnalyzer],
  },
  {
    name: "Mettler Toledo",
    aliases: ["Mettler-Toledo"],
    manufacturer: "Mettler-Toledo Indústria e Comércio Ltda",
    country: "Suíça",
    verified: false,
    source: "folhas do fabricante (HE53, HE73), não lidas",
    assetTypes: [scale, moistureAnalyzer],
  },
  {
    name: "Sartorius",
    manufacturer: "Sartorius do Brasil Ltda",
    country: "Alemanha",
    verified: false,
    source: MEMORY,
    assetTypes: [scale, moistureAnalyzer],
  },
  {
    name: "Gehaka",
    manufacturer: "Gehaka",
    country: "Brasil",
    verified: true,
    source: "atos do Inmetro",
    assetTypes: [moistureAnalyzer, scale],
  },
  {
    name: "Contenco",
    manufacturer: "Contenco Indústria e Comércio Ltda",
    country: "Brasil",
    verified: true,
    source: "contenco.com.br (lido)",
    assetTypes: [press],
  },
  {
    name: "Solotest",
    manufacturer: "Solotest",
    country: "Brasil",
    verified: true,
    source: "solotest.com.br (lido; modelos não lidos)",
    assetTypes: [press],
  },
  {
    name: "EMIC",
    aliases: ["Instron", "Instron Brasil"],
    manufacturer: "Instron Brasil",
    country: "Brasil",
    verified: false,
    source: MEMORY,
    assetTypes: [press],
  },
  {
    name: "Pavitest",
    manufacturer: "Pavitest",
    country: "Brasil",
    verified: false,
    source: MEMORY,
    assetTypes: [press],
  },
  {
    name: "Incoterm",
    manufacturer: "Incoterm",
    country: "Brasil",
    verified: true,
    source: "incoterm.com.br (lido; linhas, sem modelos)",
    assetTypes: [...THERMOMETERS, thermoHygrometer],
  },
  {
    name: "Instrutherm",
    manufacturer: "Instrutherm Instrumentos de Medição Ltda",
    country: "Brasil",
    verified: true,
    source: "instrutherm.com.br (lido)",
    assetTypes: [...THERMOMETERS, thermoHygrometer],
  },
  {
    name: "Minipa",
    manufacturer: "Minipa do Brasil Ltda",
    country: "Brasil",
    verified: true,
    source: "minipa.com.br (lido)",
    assetTypes: [...THERMOMETERS, thermoHygrometer],
  },
  {
    name: "Testo",
    manufacturer: "Testo",
    country: "Alemanha",
    verified: false,
    source: MEMORY,
    assetTypes: [...THERMOMETERS, thermoHygrometer],
  },
  {
    name: "HBM",
    aliases: ["HBK"],
    manufacturer: "HBM",
    country: "Alemanha",
    verified: false,
    source: MEMORY,
    assetTypes: [forceGauge, scale],
  },
  {
    name: "Zemic",
    manufacturer: "Zemic",
    country: "China",
    verified: false,
    source: MEMORY,
    assetTypes: [forceGauge, scale],
  },
  {
    name: "Flintec",
    manufacturer: "Flintec",
    country: "Suécia",
    verified: false,
    source: MEMORY,
    assetTypes: [forceGauge, scale],
  },
  {
    name: "Alfa Instrumentos",
    aliases: ["Alfa"],
    manufacturer: "Alfa Instrumentos Eletrônicos Ltda",
    country: "Brasil",
    verified: true,
    source: "Portaria Inmetro/Dimel 257/2002 (dispositivo medidor de carga)",
    assetTypes: [scale, weight, forceGauge],
  },
  {
    name: "KN Waagen",
    manufacturer: "KN Waagen",
    country: "Brasil",
    verified: true,
    source: "Portaria Inmetro 504/2023",
    assetTypes: [weight, scale],
  },
];

export const HAND_MODELS: readonly HandModel[] = [
  {
    brand: "Marte",
    name: "ID50M",
    aliases: ["ID50", "ID 50"],
    assetTypes: [moistureAnalyzer],
    plate: {
      fields: { capacity: 51, resolution: 0.001 },
      fieldUnits: { capacity: "g", resolution: "g" },
      temperature: { from: 60, to: 180 },
    },
    verified: true,
    source: MARTE_MOISTURE,
  },
  {
    brand: "Marte",
    name: "ID200M",
    aliases: ["ID200", "ID 200"],
    assetTypes: [moistureAnalyzer],
    plate: {
      fields: { capacity: 210, resolution: 0.01 },
      fieldUnits: { capacity: "g", resolution: "g" },
    },
    verified: true,
    source: MARTE_MOISTURE,
  },
  {
    brand: "Shimadzu",
    name: "MOC 63U",
    aliases: ["MOC63U", "MOC"],
    assetTypes: [moistureAnalyzer],
    plate: {
      fields: { capacity: 60, resolution: 0.02 },
      fieldUnits: { capacity: "g", resolution: "g" },
      temperature: { from: 50, to: 200 },
    },
    verified: true,
    source: MARTE_MOISTURE,
  },
  {
    brand: "BEL Engineering",
    name: "i-Thermo",
    family: true,
    aliases: ["iThermo", "i-Thermo 163M"],
    assetTypes: [moistureAnalyzer],
    verified: false,
    source: "anúncio de revenda",
  },
  {
    brand: "Ohaus",
    name: "MB",
    family: true,
    aliases: ["MB27", "MB90", "MB120"],
    assetTypes: [moistureAnalyzer],
    verified: false,
    source: "trecho de busca",
  },
  {
    brand: "Mettler Toledo",
    name: "HE53",
    assetTypes: [moistureAnalyzer],
    verified: false,
    source: "folha do fabricante, não lida",
  },
  {
    brand: "Mettler Toledo",
    name: "HE73",
    assetTypes: [moistureAnalyzer],
    verified: false,
    source: "folha do fabricante, não lida",
  },
  {
    brand: "Sartorius",
    name: "MA",
    family: true,
    assetTypes: [moistureAnalyzer],
    verified: false,
    source: MEMORY,
  },
  {
    brand: "Contenco",
    name: "I-3025-B",
    aliases: ["3025"],
    assetTypes: [press],
    verified: true,
    source: "contenco.com.br (lido)",
  },
  {
    brand: "Contenco",
    name: "I-3058-C",
    aliases: ["3058"],
    assetTypes: [press],
    verified: true,
    source: "contenco.com.br (lido)",
  },
  {
    brand: "Minipa",
    name: "MT-330A",
    aliases: ["MT330A"],
    assetTypes: [...THERMOMETERS],
    verified: true,
    source: "minipa.com.br (lido)",
  },
  {
    brand: "Minipa",
    name: "MT-325",
    aliases: ["MT325"],
    assetTypes: [...THERMOMETERS],
    verified: true,
    source: "minipa.com.br (lido)",
  },
  {
    brand: "Minipa",
    name: "MTH-1301",
    aliases: ["MTH1301"],
    assetTypes: [thermoHygrometer],
    verified: true,
    source: "minipa.com.br (lido)",
  },
  {
    brand: "Minipa",
    name: "MTH-1390A",
    aliases: ["MTH1390A"],
    assetTypes: [thermoHygrometer],
    verified: true,
    source: "minipa.com.br (lido)",
  },
  {
    brand: "Instrutherm",
    name: "THAR-300",
    aliases: ["THAR300"],
    assetTypes: [thermoHygrometer],
    verified: true,
    source: "instrutherm.com.br (lido)",
  },
];
