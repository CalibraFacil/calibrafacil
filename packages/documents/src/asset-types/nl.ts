import type { AssetTypeDocumentText } from "./types.js";

export const nl: AssetTypeDocumentText = {
  "balanca-digital": {
    name: "Elektronische weegschaal",
    fields: {
      capacity: "Maximaal weegvermogen (Max)",
      resolution: "Werkelijke afleeseenheid (d)",
      accuracyClass: "Nauwkeurigheidsklasse",
      verificationScaleInterval: "IJkeenheid (e)",
      minimumCapacity: "Minimaal weegvermogen (Min)",
      verificationScaleIntervals: "Aantal ijkeenheden (n)",
      weighingRanges: "Weegbereiken",
      portaria: "Inmetro-modelgoedkeuringsbesluit (PAM)",
      inmetroRegistration: "Inmetro-registratie/-goedkeuring",
      linearity: "Lineariteit",
      repeatability: "Herhaalbaarheid",
    },
  },
  termohigrometro: {
    name: "Thermohygrometer",
    fields: {
      tempRangeMin: "Temperatuurbereik min.",
      tempRangeMax: "Temperatuurbereik max.",
      tempResolution: "Temperatuurresolutie",
      humidityRangeMin: "Vochtigheidsbereik min.",
      humidityRangeMax: "Vochtigheidsbereik max.",
      humidityResolution: "Vochtigheidsresolutie",
    },
  },
  paquimetro: {
    name: "Schuifmaat",
    fields: {
      capacity: "Meetbereik",
      resolution: "Resolutie",
      instrumentType: "Type",
      jawType: "Type meetbekken",
    },
    options: {
      instrumentType: {
        Analógico: "Analoog",
        Digital: "Digitaal",
      },
      jawType: {
        Universal: "Standaard",
        "Bico Fino": "Spitse meetbekken",
        "Bico Longo": "Lange meetbekken",
      },
    },
  },
  micrometro: {
    name: "Micrometer",
    fields: {
      rangeMin: "Meetbereik min.",
      rangeMax: "Meetbereik max.",
      resolution: "Resolutie",
      instrumentType: "Type",
    },
    options: {
      instrumentType: {
        Externo: "Buiten",
        Interno: "Binnen",
        "De Profundidade": "Diepte",
      },
    },
  },
  "termometro-liquido-vidro": {
    name: "Vloeistof-in-glasthermometer",
    fields: {
      rangeMin: "Meetbereik min.",
      rangeMax: "Meetbereik max.",
      scaleDivision: "Schaalverdeling",
      immersionDepth: "Dompeldiepte",
      immersionType: "Type dompeling",
    },
    options: {
      immersionType: {
        Total: "Totale dompeling",
        Parcial: "Gedeeltelijke dompeling",
        Completa: "Volledige dompeling",
      },
    },
  },
  manometro: {
    name: "Manometer",
    fields: {
      rangeMin: "Meetbereik min.",
      rangeMax: "Meetbereik max.",
      pressureUnit: "Drukeenheid",
      accuracyClass: "Nauwkeurigheidsklasse",
      dialDiameter: "Wijzerplaatdiameter",
    },
  },
  "bloco-padrao": {
    name: "Eindmaat",
    fields: {
      nominalSize: "Nominale lengte",
      material: "Materiaal",
      grade: "Tolerantieklasse",
      thermalCoefficient: "Lineaire uitzettingscoëfficiënt",
    },
    options: {
      material: {
        Aço: "Staal",
        Cerâmica: "Keramiek",
        "Carboneto de Tungstênio": "Wolfraamcarbide",
      },
    },
  },
  "relogio-comparador": {
    name: "Meetklok",
    fields: {
      capacity: "Meetbereik",
      resolution: "Resolutie",
      dialReading: "Meetbereik per omwenteling",
      instrumentType: "Type",
    },
    options: {
      instrumentType: {
        Analógico: "Analoog",
        Digital: "Digitaal",
      },
    },
  },
  "termometro-digital": {
    name: "Digitale thermometer",
    fields: {
      rangeMin: "Meetbereik min.",
      rangeMax: "Meetbereik max.",
      resolution: "Resolutie",
      sensorType: "Type sensor",
      channelCount: "Aantal kanalen",
    },
    options: {
      sensorType: {
        "Termopar K": "Thermokoppel type K",
        "Termopar J": "Thermokoppel type J",
        Termistor: "Thermistor",
      },
    },
  },
  pipeta: {
    name: "Zuigerpipet",
    fields: {
      volumeMin: "Volume min.",
      volumeMax: "Volume max.",
      channelCount: "Aantal kanalen",
      volumeType: "Type volume",
    },
    options: {
      volumeType: {
        Fixo: "Vast",
        Variável: "Variabel",
      },
    },
  },
  cronometro: {
    name: "Stopwatch",
    fields: {
      resolution: "Resolutie",
      rangeMax: "Maximale meettijd",
      memoryCount: "Aantal geheugens",
    },
  },
  torquimetro: {
    name: "Momentsleutel",
    fields: {
      rangeMin: "Meetbereik min.",
      rangeMax: "Meetbereik max.",
      resolution: "Resolutie",
      instrumentType: "Type",
      driveSize: "Vierkantaandrijving",
    },
    options: {
      instrumentType: {
        Estalo: "Klikmodel",
        Relógio: "Met wijzer",
        Digital: "Digitaal",
      },
    },
  },
  dinamometro: {
    name: "Krachtmeter",
    fields: {
      capacity: "Maximale capaciteit",
      resolution: "Resolutie",
      forceUnit: "Krachteenheid",
      loadMode: "Belastingswijze",
      accuracyClass: "Nauwkeurigheidsklasse",
    },
    options: {
      loadMode: {
        Tração: "Trek",
        Compressão: "Druk",
        "Tração/Compressão": "Trek/druk",
      },
    },
  },
  "multimetro-digital": {
    name: "Digitale multimeter",
    fields: {
      displayDigits: "Digits",
      voltageRangeMax: "Spanningsbereik max.",
      currentRangeMax: "Strombereik max.",
      resistanceRangeMax: "Weerstandsbereik max.",
      accuracyClass: "Nauwkeurigheid (% van de aflezing + digits)",
    },
  },
  tacometro: {
    name: "Toerenteller",
    fields: {
      rangeMin: "Meetbereik min.",
      rangeMax: "Meetbereik max.",
      resolution: "Resolutie",
      instrumentType: "Type",
    },
    options: {
      instrumentType: {
        Contato: "Contact",
        Óptico: "Optisch",
        "Contato/Óptico": "Contact/optisch",
      },
    },
  },
  hidrometro: {
    name: "Watermeter",
    fields: {
      measurementPrinciple: "Meetprincipe",
      indicatorType: "Aanwijsinrichting",
      nominalDiameter: "Nominale diameter (DN)",
      connectionThread: "Aansluitschroefdraad",
      permanentFlowRate: "Permanent debiet (Q3)",
      metrologicalClass: "Metrologische klasse (verhouding R)",
      totalizerCapacity: "Aanwijsbereik van het telwerk",
      resolution: "Kleinste schaalverdeling van het telwerk",
      inmetroRegistration: "Inmetro-registratie/-goedkeuring",
    },
    options: {
      measurementPrinciple: {
        "Velocimétrico unijato": "Enkelstraal",
        "Velocimétrico multijato": "Meerstraal",
        Woltmann: "Woltmann",
        Volumétrico: "Volumetrisch",
        "Ultrassônico (estático)": "Ultrasoon (statisch)",
        "Eletromagnético (estático)": "Elektromagnetisch (statisch)",
      },
      indicatorType: {
        "Analógico (relojoaria)": "Mechanisch (rollentelwerk)",
        "Digital (eletrônico)": "Elektronisch (digitaal)",
      },
      connectionThread: {
        Flangeado: "Flens",
      },
    },
  },
  esfigmomanometro: {
    name: "Bloeddrukmeter",
    fields: {
      rangeMin: "Meetbereik min.",
      rangeMax: "Meetbereik max.",
      scaleDivision: "Schaalverdeling",
      instrumentType: "Type",
      inmetroRegistration: "Inmetro-registratie/-goedkeuring",
    },
    options: {
      instrumentType: {
        Aneroide: "Aneroïde",
        Digital: "Digitaal",
        "Coluna de mercúrio": "Kwikkolom",
      },
    },
  },
  "medidor-gas": {
    name: "Gasmeter",
    fields: {
      technology: "Meettechniek",
      cyclicVolume: "Cyclisch volume",
      minFlowRate: "Minimaal debiet (Qmin)",
      maxFlowRate: "Maximaal debiet (Qmax)",
      totalizerCapacity: "Aanwijsbereik van het telwerk",
      inmetroRegistration: "Inmetro-registratie/-goedkeuring",
    },
    options: {
      technology: {
        diafragma: "Balg",
        ultrassonico: "Ultrasoon",
        turbina: "Turbine",
        rotativo: "Rotor",
      },
    },
  },
  "peso-padrao": {
    name: "Gewicht",
    fields: {
      nominalValue: "Nominale waarde",
      oimlClass: "Nauwkeurigheidsklasse (OIML R 111)",
      material: "Materiaal",
      shape: "Vorm",
    },
    options: {
      material: {
        "Aço inoxidável": "Roestvast staal",
        Latão: "Messing",
        "Ferro fundido": "Gietijzer",
        Outro: "Overig",
      },
      shape: {
        Cilíndrico: "Cilindrisch",
        Paralelepípedo: "Rechthoekig",
        Disco: "Schijf",
        Outro: "Overig",
      },
    },
  },
  "termometro-infravermelho": {
    name: "Infraroodthermometer",
    fields: {
      rangeMin: "Meetbereik min.",
      rangeMax: "Meetbereik max.",
      resolution: "Resolutie",
      emissivity: "Emissiviteit (instelling)",
      distanceToSpotRatio: "Afstand-meetvlekverhouding (D:S)",
    },
  },
  "estufa-banho-termico": {
    name: "Stoof / thermostaatbad",
    fields: {
      instrumentType: "Type",
      rangeMin: "Meetbereik min.",
      rangeMax: "Meetbereik max.",
      resolution: "Resolutie van de aanwijzing",
      chamberVolume: "Volume van de kamer",
    },
    options: {
      instrumentType: {
        Estufa: "Stoof",
        Mufla: "Moffeloven",
        "Banho termostático": "Thermostaatbad",
        Incubadora: "Incubator",
        "Freezer/Refrigerador": "Vriezer/koelkast",
      },
    },
  },
  "camara-climatica": {
    name: "Klimaatkast",
    fields: {
      tempRangeMin: "Temperatuurbereik min.",
      tempRangeMax: "Temperatuurbereik max.",
      tempResolution: "Temperatuurresolutie",
      humidityRangeMin: "Vochtigheidsbereik min.",
      humidityRangeMax: "Vochtigheidsbereik max.",
      humidityResolution: "Vochtigheidsresolutie",
    },
  },
  "vidraria-volumetrica": {
    name: "Volumetrisch glaswerk",
    fields: {
      nominalVolume: "Nominaal volume",
      instrumentType: "Type",
      accuracyClass: "Klasse",
      calibrationMode: "Justering",
      scaleDivision: "Kleinste schaalverdeling",
    },
    options: {
      instrumentType: {
        "Balão volumétrico": "Maatkolf",
        Bureta: "Buret",
        Proveta: "Maatcilinder",
        "Pipeta volumétrica": "Volumepipet",
        "Pipeta graduada": "Maatpipet",
        Dispensador: "Dispenser",
      },
      calibrationMode: {
        "Para conter (TC/In)": "Op inhoud (TC/In)",
        "Para dispensar (TD/Ex)": "Op uitloop (TD/Ex)",
      },
    },
  },
  "trena-escala": {
    name: "Meetlint / liniaal",
    fields: {
      capacity: "Meetbereik",
      resolution: "Resolutie (kleinste schaalverdeling)",
      instrumentType: "Type",
      accuracyClass: "Nauwkeurigheidsklasse",
    },
    options: {
      instrumentType: {
        Trena: "Rolmaat",
        "Escala/Régua": "Maatstok/liniaal",
        "Fita métrica": "Meetlint",
      },
    },
  },
  "analisador-umidade": {
    name: "Vochtanalyser",
    fields: {
      capacity: "Maximaal weegvermogen (Max)",
      resolution: "Afleeseenheid massa (d)",
      moistureResolution: "Vochtigheidsresolutie",
      dryingTempMax: "Maximale droogtemperatuur",
      heatingTechnology: "Verwarmingstechniek",
    },
    options: {
      heatingTechnology: {
        Halógeno: "Halogeen",
        Infravermelho: "Infrarood",
        "Micro-ondas": "Microgolf",
      },
    },
  },
  "prensa-hidraulica": {
    name: "Hydraulische pers",
    fields: {
      capacity: "Maximale capaciteit",
      resolution: "Resolutie",
      loadMode: "Belastingswijze",
      accuracyClass: "Nauwkeurigheidsklasse",
    },
    options: {
      loadMode: {
        Compressão: "Druk",
        Tração: "Trek",
        "Tração/Compressão": "Trek/druk",
      },
    },
  },
};
