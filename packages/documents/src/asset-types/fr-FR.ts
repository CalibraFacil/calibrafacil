import type { AssetTypeDocumentText } from "./types.js";

export const frFR: AssetTypeDocumentText = {
  "balanca-digital": {
    name: "Balance électronique",
    fields: {
      capacity: "Portée maximale (Max)",
      resolution: "Échelon réel (d)",
      accuracyClass: "Classe d’exactitude",
      verificationScaleInterval: "Échelon de vérification (e)",
      minimumCapacity: "Portée minimale (Min)",
      verificationScaleIntervals: "Nombre d’échelons de vérification (n)",
      weighingRanges: "Étendues de pesage",
      portaria: "Arrêté d’approbation de modèle Inmetro (PAM)",
      inmetroRegistration: "Enregistrement/approbation Inmetro",
      linearity: "Linéarité",
      repeatability: "Répétabilité",
    },
  },
  termohigrometro: {
    name: "Thermohygromètre",
    fields: {
      tempRangeMin: "Étendue de température min.",
      tempRangeMax: "Étendue de température max.",
      tempResolution: "Résolution en température",
      humidityRangeMin: "Étendue d’humidité min.",
      humidityRangeMax: "Étendue d’humidité max.",
      humidityResolution: "Résolution en humidité",
    },
  },
  paquimetro: {
    name: "Pied à coulisse",
    fields: {
      capacity: "Étendue de mesure",
      resolution: "Résolution",
      instrumentType: "Type",
      jawType: "Type de becs",
    },
    options: {
      instrumentType: {
        Analógico: "Analogique",
        Digital: "Numérique",
      },
      jawType: {
        Universal: "Standard",
        "Bico Fino": "Becs fins",
        "Bico Longo": "Becs longs",
      },
    },
  },
  micrometro: {
    name: "Micromètre",
    fields: {
      rangeMin: "Étendue de mesure min.",
      rangeMax: "Étendue de mesure max.",
      resolution: "Résolution",
      instrumentType: "Type",
    },
    options: {
      instrumentType: {
        Externo: "D’extérieur",
        Interno: "D’intérieur",
        "De Profundidade": "De profondeur",
      },
    },
  },
  "termometro-liquido-vidro": {
    name: "Thermomètre à liquide dans le verre",
    fields: {
      rangeMin: "Étendue de mesure min.",
      rangeMax: "Étendue de mesure max.",
      scaleDivision: "Échelon",
      immersionDepth: "Profondeur d’immersion",
      immersionType: "Type d’immersion",
    },
    options: {
      immersionType: {
        Total: "Immersion totale",
        Parcial: "Immersion partielle",
        Completa: "Immersion complète",
      },
    },
  },
  manometro: {
    name: "Manomètre",
    fields: {
      rangeMin: "Étendue de mesure min.",
      rangeMax: "Étendue de mesure max.",
      pressureUnit: "Unité de pression",
      accuracyClass: "Classe d’exactitude",
      dialDiameter: "Diamètre du cadran",
    },
  },
  "bloco-padrao": {
    name: "Cale étalon",
    fields: {
      nominalSize: "Longueur nominale",
      material: "Matériau",
      grade: "Classe de tolérance",
      thermalCoefficient: "Coefficient de dilatation thermique",
    },
    options: {
      material: {
        Aço: "Acier",
        Cerâmica: "Céramique",
        "Carboneto de Tungstênio": "Carbure de tungstène",
      },
    },
  },
  "relogio-comparador": {
    name: "Comparateur à cadran",
    fields: {
      capacity: "Étendue de mesure",
      resolution: "Résolution",
      dialReading: "Course par tour",
      instrumentType: "Type",
    },
    options: {
      instrumentType: {
        Analógico: "Analogique",
        Digital: "Numérique",
      },
    },
  },
  "termometro-digital": {
    name: "Thermomètre numérique",
    fields: {
      rangeMin: "Étendue de mesure min.",
      rangeMax: "Étendue de mesure max.",
      resolution: "Résolution",
      sensorType: "Type de capteur",
      channelCount: "Nombre de canaux",
    },
    options: {
      sensorType: {
        "Termopar K": "Thermocouple type K",
        "Termopar J": "Thermocouple type J",
        Termistor: "Thermistance",
      },
    },
  },
  pipeta: {
    name: "Pipette à piston",
    fields: {
      volumeMin: "Volume min.",
      volumeMax: "Volume max.",
      channelCount: "Nombre de canaux",
      volumeType: "Type de volume",
    },
    options: {
      volumeType: {
        Fixo: "Fixe",
        Variável: "Variable",
      },
    },
  },
  cronometro: {
    name: "Chronomètre",
    fields: {
      resolution: "Résolution",
      rangeMax: "Durée de mesure max.",
      memoryCount: "Nombre de mémoires",
    },
  },
  torquimetro: {
    name: "Clé dynamométrique",
    fields: {
      rangeMin: "Étendue de mesure min.",
      rangeMax: "Étendue de mesure max.",
      resolution: "Résolution",
      instrumentType: "Type",
      driveSize: "Carré d’entraînement",
    },
    options: {
      instrumentType: {
        Estalo: "À déclenchement",
        Relógio: "À cadran",
        Digital: "Numérique",
      },
    },
  },
  dinamometro: {
    name: "Dynamomètre",
    fields: {
      capacity: "Capacité maximale",
      resolution: "Résolution",
      forceUnit: "Unité de force",
      loadMode: "Mode de chargement",
      accuracyClass: "Classe d’exactitude",
    },
    options: {
      loadMode: {
        Tração: "Traction",
        Compressão: "Compression",
        "Tração/Compressão": "Traction/compression",
      },
    },
  },
  "multimetro-digital": {
    name: "Multimètre numérique",
    fields: {
      displayDigits: "Digits",
      voltageRangeMax: "Calibre de tension max.",
      currentRangeMax: "Calibre de courant max.",
      resistanceRangeMax: "Calibre de résistance max.",
      accuracyClass: "Exactitude (% de la lecture + digits)",
    },
  },
  tacometro: {
    name: "Tachymètre",
    fields: {
      rangeMin: "Étendue de mesure min.",
      rangeMax: "Étendue de mesure max.",
      resolution: "Résolution",
      instrumentType: "Type",
    },
    options: {
      instrumentType: {
        Contato: "À contact",
        Óptico: "Optique",
        "Contato/Óptico": "À contact/optique",
      },
    },
  },
  hidrometro: {
    name: "Compteur d’eau",
    fields: {
      measurementPrinciple: "Principe de mesure",
      indicatorType: "Dispositif indicateur",
      nominalDiameter: "Diamètre nominal (DN)",
      connectionThread: "Filetage de raccordement",
      permanentFlowRate: "Débit permanent (Q3)",
      metrologicalClass: "Classe métrologique (rapport R)",
      totalizerCapacity: "Étendue d’indication du totalisateur",
      resolution: "Échelon de vérification du totalisateur",
      inmetroRegistration: "Enregistrement/approbation Inmetro",
    },
    options: {
      measurementPrinciple: {
        "Velocimétrico unijato": "Jet unique",
        "Velocimétrico multijato": "Jets multiples",
        Woltmann: "Woltmann",
        Volumétrico: "Volumétrique",
        "Ultrassônico (estático)": "À ultrasons (statique)",
        "Eletromagnético (estático)": "Électromagnétique (statique)",
      },
      indicatorType: {
        "Analógico (relojoaria)": "Mécanique (à rouleaux)",
        "Digital (eletrônico)": "Électronique (numérique)",
      },
      connectionThread: {
        Flangeado: "À brides",
      },
    },
  },
  esfigmomanometro: {
    name: "Sphygmomanomètre",
    fields: {
      rangeMin: "Étendue de mesure min.",
      rangeMax: "Étendue de mesure max.",
      scaleDivision: "Échelon",
      instrumentType: "Type",
      inmetroRegistration: "Enregistrement/approbation Inmetro",
    },
    options: {
      instrumentType: {
        Aneroide: "Anéroïde",
        Digital: "Numérique",
        "Coluna de mercúrio": "À colonne de mercure",
      },
    },
  },
  "medidor-gas": {
    name: "Compteur de gaz",
    fields: {
      technology: "Technologie de mesure",
      cyclicVolume: "Volume cyclique",
      minFlowRate: "Débit minimal (Qmin)",
      maxFlowRate: "Débit maximal (Qmax)",
      totalizerCapacity: "Étendue d’indication du totalisateur",
      inmetroRegistration: "Enregistrement/approbation Inmetro",
    },
    options: {
      technology: {
        diafragma: "À parois déformables",
        ultrassonico: "À ultrasons",
        turbina: "À turbine",
        rotativo: "À pistons rotatifs",
      },
    },
  },
  "peso-padrao": {
    name: "Poids étalon",
    fields: {
      nominalValue: "Valeur nominale",
      oimlClass: "Classe d’exactitude (OIML R 111)",
      material: "Matériau",
      shape: "Forme",
    },
    options: {
      material: {
        "Aço inoxidável": "Acier inoxydable",
        Latão: "Laiton",
        "Ferro fundido": "Fonte",
        Outro: "Autre",
      },
      shape: {
        Cilíndrico: "Cylindrique",
        Paralelepípedo: "Parallélépipédique",
        Disco: "Disque",
        Outro: "Autre",
      },
    },
  },
  "termometro-infravermelho": {
    name: "Thermomètre infrarouge",
    fields: {
      rangeMin: "Étendue de mesure min.",
      rangeMax: "Étendue de mesure max.",
      resolution: "Résolution",
      emissivity: "Émissivité (réglage)",
      distanceToSpotRatio: "Rapport distance/cible (D:S)",
    },
  },
  "estufa-banho-termico": {
    name: "Étuve / bain thermostaté",
    fields: {
      instrumentType: "Type",
      rangeMin: "Étendue de mesure min.",
      rangeMax: "Étendue de mesure max.",
      resolution: "Résolution de l’indicateur",
      chamberVolume: "Volume de l’enceinte",
    },
    options: {
      instrumentType: {
        Estufa: "Étuve",
        Mufla: "Four à moufle",
        "Banho termostático": "Bain thermostaté",
        Incubadora: "Incubateur",
        "Freezer/Refrigerador": "Congélateur/réfrigérateur",
      },
    },
  },
  "camara-climatica": {
    name: "Enceinte climatique",
    fields: {
      tempRangeMin: "Étendue de température min.",
      tempRangeMax: "Étendue de température max.",
      tempResolution: "Résolution en température",
      humidityRangeMin: "Étendue d’humidité min.",
      humidityRangeMax: "Étendue d’humidité max.",
      humidityResolution: "Résolution en humidité",
    },
  },
  "vidraria-volumetrica": {
    name: "Verrerie volumétrique",
    fields: {
      nominalVolume: "Volume nominal",
      instrumentType: "Type",
      accuracyClass: "Classe",
      calibrationMode: "Ajustage",
      scaleDivision: "Plus petite graduation",
    },
    options: {
      instrumentType: {
        "Balão volumétrico": "Fiole jaugée",
        Bureta: "Burette",
        Proveta: "Éprouvette graduée",
        "Pipeta volumétrica": "Pipette jaugée",
        "Pipeta graduada": "Pipette graduée",
        Dispensador: "Distributeur",
      },
      calibrationMode: {
        "Para conter (TC/In)": "Pour contenir (TC/In)",
        "Para dispensar (TD/Ex)": "Pour délivrer (TD/Ex)",
      },
    },
  },
  "trena-escala": {
    name: "Ruban / règle de mesure",
    fields: {
      capacity: "Étendue de mesure",
      resolution: "Résolution (plus petite graduation)",
      instrumentType: "Type",
      accuracyClass: "Classe d’exactitude",
    },
    options: {
      instrumentType: {
        Trena: "Ruban de mesure",
        "Escala/Régua": "Réglet/règle",
        "Fita métrica": "Mètre ruban",
      },
    },
  },
  "analisador-umidade": {
    name: "Analyseur d’humidité",
    fields: {
      capacity: "Portée maximale (Max)",
      resolution: "Échelon réel en masse (d)",
      moistureResolution: "Résolution en humidité",
      dryingTempMax: "Température de séchage max.",
      heatingTechnology: "Technologie de chauffage",
    },
    options: {
      heatingTechnology: {
        Halógeno: "Halogène",
        Infravermelho: "Infrarouge",
        "Micro-ondas": "Micro-ondes",
      },
    },
  },
  "prensa-hidraulica": {
    name: "Presse hydraulique",
    fields: {
      capacity: "Capacité maximale",
      resolution: "Résolution",
      loadMode: "Mode de chargement",
      accuracyClass: "Classe d’exactitude",
    },
    options: {
      loadMode: {
        Compressão: "Compression",
        Tração: "Traction",
        "Tração/Compressão": "Traction/compression",
      },
    },
  },
};
