import type { AssetTypeDocumentText } from "./types.js";

export const it: AssetTypeDocumentText = {
  "balanca-digital": {
    name: "Bilancia elettronica",
    fields: {
      capacity: "Portata massima (Max)",
      resolution: "Divisione reale (d)",
      accuracyClass: "Classe di precisione",
      verificationScaleInterval: "Divisione di verifica (e)",
      minimumCapacity: "Portata minima (Min)",
      verificationScaleIntervals: "Numero di divisioni di verifica (n)",
      weighingRanges: "Campi di pesatura",
      portaria: "Decreto di approvazione del modello Inmetro (PAM)",
      inmetroRegistration: "Registrazione/approvazione Inmetro",
      linearity: "Linearità",
      repeatability: "Ripetibilità",
    },
  },
  termohigrometro: {
    name: "Termoigrometro",
    fields: {
      tempRangeMin: "Campo di temperatura min.",
      tempRangeMax: "Campo di temperatura max.",
      tempResolution: "Risoluzione di temperatura",
      humidityRangeMin: "Campo di umidità min.",
      humidityRangeMax: "Campo di umidità max.",
      humidityResolution: "Risoluzione di umidità",
    },
  },
  paquimetro: {
    name: "Calibro a corsoio",
    fields: {
      capacity: "Campo di misura",
      resolution: "Risoluzione",
      instrumentType: "Tipo",
      jawType: "Tipo di becchi",
    },
    options: {
      instrumentType: {
        Analógico: "Analogico",
        Digital: "Digitale",
      },
      jawType: {
        Universal: "Standard",
        "Bico Fino": "Becchi sottili",
        "Bico Longo": "Becchi lunghi",
      },
    },
  },
  micrometro: {
    name: "Micrometro",
    fields: {
      rangeMin: "Campo di misura min.",
      rangeMax: "Campo di misura max.",
      resolution: "Risoluzione",
      instrumentType: "Tipo",
    },
    options: {
      instrumentType: {
        Externo: "Per esterni",
        Interno: "Per interni",
        "De Profundidade": "Di profondità",
      },
    },
  },
  "termometro-liquido-vidro": {
    name: "Termometro a liquido in vetro",
    fields: {
      rangeMin: "Campo di misura min.",
      rangeMax: "Campo di misura max.",
      scaleDivision: "Divisione della scala",
      immersionDepth: "Profondità di immersione",
      immersionType: "Tipo di immersione",
    },
    options: {
      immersionType: {
        Total: "Immersione totale",
        Parcial: "Immersione parziale",
        Completa: "Immersione completa",
      },
    },
  },
  manometro: {
    name: "Manometro",
    fields: {
      rangeMin: "Campo di misura min.",
      rangeMax: "Campo di misura max.",
      pressureUnit: "Unità di pressione",
      accuracyClass: "Classe di precisione",
      dialDiameter: "Diametro del quadrante",
    },
  },
  "bloco-padrao": {
    name: "Blocchetto pianparallelo",
    fields: {
      nominalSize: "Lunghezza nominale",
      material: "Materiale",
      grade: "Classe di tolleranza",
      thermalCoefficient: "Coefficiente di dilatazione termica",
    },
    options: {
      material: {
        Aço: "Acciaio",
        Cerâmica: "Ceramica",
        "Carboneto de Tungstênio": "Carburo di tungsteno",
      },
    },
  },
  "relogio-comparador": {
    name: "Comparatore",
    fields: {
      capacity: "Campo di misura",
      resolution: "Risoluzione",
      dialReading: "Corsa per giro",
      instrumentType: "Tipo",
    },
    options: {
      instrumentType: {
        Analógico: "Analogico",
        Digital: "Digitale",
      },
    },
  },
  "termometro-digital": {
    name: "Termometro digitale",
    fields: {
      rangeMin: "Campo di misura min.",
      rangeMax: "Campo di misura max.",
      resolution: "Risoluzione",
      sensorType: "Tipo di sensore",
      channelCount: "Numero di canali",
    },
    options: {
      sensorType: {
        "Termopar K": "Termocoppia tipo K",
        "Termopar J": "Termocoppia tipo J",
        Termistor: "Termistore",
      },
    },
  },
  pipeta: {
    name: "Pipetta a pistone",
    fields: {
      volumeMin: "Volume min.",
      volumeMax: "Volume max.",
      channelCount: "Numero di canali",
      volumeType: "Tipo di volume",
    },
    options: {
      volumeType: {
        Fixo: "Fisso",
        Variável: "Variabile",
      },
    },
  },
  cronometro: {
    name: "Cronometro",
    fields: {
      resolution: "Risoluzione",
      rangeMax: "Tempo di misura max.",
      memoryCount: "Numero di memorie",
    },
  },
  torquimetro: {
    name: "Chiave dinamometrica",
    fields: {
      rangeMin: "Campo di misura min.",
      rangeMax: "Campo di misura max.",
      resolution: "Risoluzione",
      instrumentType: "Tipo",
      driveSize: "Attacco quadro",
    },
    options: {
      instrumentType: {
        Estalo: "A scatto",
        Relógio: "A quadrante",
        Digital: "Digitale",
      },
    },
  },
  dinamometro: {
    name: "Dinamometro",
    fields: {
      capacity: "Capacità massima",
      resolution: "Risoluzione",
      forceUnit: "Unità di forza",
      loadMode: "Modalità di carico",
      accuracyClass: "Classe di precisione",
    },
    options: {
      loadMode: {
        Tração: "Trazione",
        Compressão: "Compressione",
        "Tração/Compressão": "Trazione/compressione",
      },
    },
  },
  "multimetro-digital": {
    name: "Multimetro digitale",
    fields: {
      displayDigits: "Cifre",
      voltageRangeMax: "Portata di tensione max.",
      currentRangeMax: "Portata di corrente max.",
      resistanceRangeMax: "Portata di resistenza max.",
      accuracyClass: "Accuratezza (% della lettura + digit)",
    },
  },
  tacometro: {
    name: "Tachimetro",
    fields: {
      rangeMin: "Campo di misura min.",
      rangeMax: "Campo di misura max.",
      resolution: "Risoluzione",
      instrumentType: "Tipo",
    },
    options: {
      instrumentType: {
        Contato: "A contatto",
        Óptico: "Ottico",
        "Contato/Óptico": "A contatto/ottico",
      },
    },
  },
  hidrometro: {
    name: "Contatore dell’acqua",
    fields: {
      measurementPrinciple: "Principio di misura",
      indicatorType: "Dispositivo indicatore",
      nominalDiameter: "Diametro nominale (DN)",
      connectionThread: "Filettatura di attacco",
      permanentFlowRate: "Portata permanente (Q3)",
      metrologicalClass: "Classe metrologica (rapporto R)",
      totalizerCapacity: "Campo di indicazione del totalizzatore",
      resolution: "Divisione di verifica del totalizzatore",
      inmetroRegistration: "Registrazione/approvazione Inmetro",
    },
    options: {
      measurementPrinciple: {
        "Velocimétrico unijato": "A getto singolo",
        "Velocimétrico multijato": "A getto multiplo",
        Woltmann: "Woltmann",
        Volumétrico: "Volumetrico",
        "Ultrassônico (estático)": "A ultrasuoni (statico)",
        "Eletromagnético (estático)": "Elettromagnetico (statico)",
      },
      indicatorType: {
        "Analógico (relojoaria)": "Meccanico (a rulli)",
        "Digital (eletrônico)": "Elettronico (digitale)",
      },
      connectionThread: {
        Flangeado: "Flangiato",
      },
    },
  },
  esfigmomanometro: {
    name: "Sfigmomanometro",
    fields: {
      rangeMin: "Campo di misura min.",
      rangeMax: "Campo di misura max.",
      scaleDivision: "Divisione della scala",
      instrumentType: "Tipo",
      inmetroRegistration: "Registrazione/approvazione Inmetro",
    },
    options: {
      instrumentType: {
        Aneroide: "Aneroide",
        Digital: "Digitale",
        "Coluna de mercúrio": "A colonna di mercurio",
      },
    },
  },
  "medidor-gas": {
    name: "Contatore del gas",
    fields: {
      technology: "Tecnologia di misura",
      cyclicVolume: "Volume ciclico",
      minFlowRate: "Portata minima (Qmin)",
      maxFlowRate: "Portata massima (Qmax)",
      totalizerCapacity: "Campo di indicazione del totalizzatore",
      inmetroRegistration: "Registrazione/approvazione Inmetro",
    },
    options: {
      technology: {
        diafragma: "A membrana",
        ultrassonico: "A ultrasuoni",
        turbina: "A turbina",
        rotativo: "A rotoidi",
      },
    },
  },
  "peso-padrao": {
    name: "Peso campione",
    fields: {
      nominalValue: "Valore nominale",
      oimlClass: "Classe di precisione (OIML R 111)",
      material: "Materiale",
      shape: "Forma",
    },
    options: {
      material: {
        "Aço inoxidável": "Acciaio inossidabile",
        Latão: "Ottone",
        "Ferro fundido": "Ghisa",
        Outro: "Altro",
      },
      shape: {
        Cilíndrico: "Cilindrico",
        Paralelepípedo: "Parallelepipedo",
        Disco: "Disco",
        Outro: "Altro",
      },
    },
  },
  "termometro-infravermelho": {
    name: "Termometro a infrarossi",
    fields: {
      rangeMin: "Campo di misura min.",
      rangeMax: "Campo di misura max.",
      resolution: "Risoluzione",
      emissivity: "Emissività (impostazione)",
      distanceToSpotRatio: "Rapporto distanza/punto (D:S)",
    },
  },
  "estufa-banho-termico": {
    name: "Stufa / bagno termostatico",
    fields: {
      instrumentType: "Tipo",
      rangeMin: "Campo di misura min.",
      rangeMax: "Campo di misura max.",
      resolution: "Risoluzione dell’indicatore",
      chamberVolume: "Volume della camera",
    },
    options: {
      instrumentType: {
        Estufa: "Stufa",
        Mufla: "Muffola",
        "Banho termostático": "Bagno termostatico",
        Incubadora: "Incubatore",
        "Freezer/Refrigerador": "Congelatore/frigorifero",
      },
    },
  },
  "camara-climatica": {
    name: "Camera climatica",
    fields: {
      tempRangeMin: "Campo di temperatura min.",
      tempRangeMax: "Campo di temperatura max.",
      tempResolution: "Risoluzione di temperatura",
      humidityRangeMin: "Campo di umidità min.",
      humidityRangeMax: "Campo di umidità max.",
      humidityResolution: "Risoluzione di umidità",
    },
  },
  "vidraria-volumetrica": {
    name: "Vetreria volumetrica",
    fields: {
      nominalVolume: "Volume nominale",
      instrumentType: "Tipo",
      accuracyClass: "Classe",
      calibrationMode: "Taratura",
      scaleDivision: "Divisione minima",
    },
    options: {
      instrumentType: {
        "Balão volumétrico": "Matraccio tarato",
        Bureta: "Buretta",
        Proveta: "Cilindro graduato",
        "Pipeta volumétrica": "Pipetta tarata",
        "Pipeta graduada": "Pipetta graduata",
        Dispensador: "Dispensatore",
      },
      calibrationMode: {
        "Para conter (TC/In)": "A contenimento (TC/In)",
        "Para dispensar (TD/Ex)": "A versamento (TD/Ex)",
      },
    },
  },
  "trena-escala": {
    name: "Rotella metrica / riga",
    fields: {
      capacity: "Campo di misura",
      resolution: "Risoluzione (divisione minima)",
      instrumentType: "Tipo",
      accuracyClass: "Classe di precisione",
    },
    options: {
      instrumentType: {
        Trena: "Rotella metrica",
        "Escala/Régua": "Scala/riga",
        "Fita métrica": "Metro a nastro",
      },
    },
  },
  "analisador-umidade": {
    name: "Analizzatore di umidità",
    fields: {
      capacity: "Portata massima (Max)",
      resolution: "Divisione reale della massa (d)",
      moistureResolution: "Risoluzione di umidità",
      dryingTempMax: "Temperatura di essiccazione max.",
      heatingTechnology: "Tecnologia di riscaldamento",
    },
    options: {
      heatingTechnology: {
        Halógeno: "Alogeno",
        Infravermelho: "Infrarossi",
        "Micro-ondas": "Microonde",
      },
    },
  },
  "prensa-hidraulica": {
    name: "Pressa idraulica",
    fields: {
      capacity: "Capacità massima",
      resolution: "Risoluzione",
      loadMode: "Modalità di carico",
      accuracyClass: "Classe di precisione",
    },
    options: {
      loadMode: {
        Compressão: "Compressione",
        Tração: "Trazione",
        "Tração/Compressão": "Trazione/compressione",
      },
    },
  },
};
