import type { AssetTypeDocumentText } from "./types.js";

export const de: AssetTypeDocumentText = {
  "balanca-digital": {
    name: "Elektronische Waage",
    fields: {
      capacity: "Höchstlast (Max)",
      resolution: "Teilungswert (d)",
      accuracyClass: "Genauigkeitsklasse",
      verificationScaleInterval: "Eichwert (e)",
      minimumCapacity: "Mindestlast (Min)",
      verificationScaleIntervals: "Anzahl der Eichwerte (n)",
      weighingRanges: "Wägebereiche",
      portaria: "Inmetro-Bauartzulassung (PAM)",
      inmetroRegistration: "Inmetro-Registrierung/-Zulassung",
      linearity: "Linearität",
      repeatability: "Wiederholpräzision",
    },
  },
  termohigrometro: {
    name: "Thermohygrometer",
    fields: {
      tempRangeMin: "Temperaturbereich min.",
      tempRangeMax: "Temperaturbereich max.",
      tempResolution: "Auflösung Temperatur",
      humidityRangeMin: "Feuchtebereich min.",
      humidityRangeMax: "Feuchtebereich max.",
      humidityResolution: "Auflösung Feuchte",
    },
  },
  paquimetro: {
    name: "Messschieber",
    fields: {
      capacity: "Messbereich",
      resolution: "Auflösung",
      instrumentType: "Bauart",
      jawType: "Messschnabelform",
    },
    options: {
      instrumentType: {
        Analógico: "Analog",
        Digital: "Digital",
      },
      jawType: {
        Universal: "Standard",
        "Bico Fino": "Spitze Messschnäbel",
        "Bico Longo": "Lange Messschnäbel",
      },
    },
  },
  micrometro: {
    name: "Bügelmessschraube",
    fields: {
      rangeMin: "Messbereich min.",
      rangeMax: "Messbereich max.",
      resolution: "Auflösung",
      instrumentType: "Bauart",
    },
    options: {
      instrumentType: {
        Externo: "Außen",
        Interno: "Innen",
        "De Profundidade": "Tiefe",
      },
    },
  },
  "termometro-liquido-vidro": {
    name: "Flüssigkeits-Glasthermometer",
    fields: {
      rangeMin: "Messbereich min.",
      rangeMax: "Messbereich max.",
      scaleDivision: "Skalenteilungswert",
      immersionDepth: "Eintauchtiefe",
      immersionType: "Eintauchart",
    },
    options: {
      immersionType: {
        Total: "Ganz eintauchend",
        Parcial: "Teilweise eintauchend",
        Completa: "Vollständig eintauchend",
      },
    },
  },
  manometro: {
    name: "Manometer",
    fields: {
      rangeMin: "Messbereich min.",
      rangeMax: "Messbereich max.",
      pressureUnit: "Druckeinheit",
      accuracyClass: "Genauigkeitsklasse",
      dialDiameter: "Nenngröße (Gehäusedurchmesser)",
    },
  },
  "bloco-padrao": {
    name: "Parallelendmaß",
    fields: {
      nominalSize: "Nennmaß",
      material: "Werkstoff",
      grade: "Toleranzklasse",
      thermalCoefficient: "Längenausdehnungskoeffizient",
    },
    options: {
      material: {
        Aço: "Stahl",
        Cerâmica: "Keramik",
        "Carboneto de Tungstênio": "Hartmetall",
      },
    },
  },
  "relogio-comparador": {
    name: "Messuhr",
    fields: {
      capacity: "Messbereich",
      resolution: "Auflösung",
      dialReading: "Messbereich pro Zeigerumdrehung",
      instrumentType: "Bauart",
    },
    options: {
      instrumentType: {
        Analógico: "Analog",
        Digital: "Digital",
      },
    },
  },
  "termometro-digital": {
    name: "Digitalthermometer",
    fields: {
      rangeMin: "Messbereich min.",
      rangeMax: "Messbereich max.",
      resolution: "Auflösung",
      sensorType: "Sensortyp",
      channelCount: "Anzahl der Kanäle",
    },
    options: {
      sensorType: {
        "Termopar K": "Thermoelement Typ K",
        "Termopar J": "Thermoelement Typ J",
        Termistor: "Thermistor",
      },
    },
  },
  pipeta: {
    name: "Kolbenhubpipette",
    fields: {
      volumeMin: "Volumen min.",
      volumeMax: "Volumen max.",
      channelCount: "Anzahl der Kanäle",
      volumeType: "Volumenart",
    },
    options: {
      volumeType: {
        Fixo: "Fest",
        Variável: "Variabel",
      },
    },
  },
  cronometro: {
    name: "Stoppuhr",
    fields: {
      resolution: "Auflösung",
      rangeMax: "Maximale Messzeit",
      memoryCount: "Anzahl der Speicher",
    },
  },
  torquimetro: {
    name: "Drehmomentschlüssel",
    fields: {
      rangeMin: "Messbereich min.",
      rangeMax: "Messbereich max.",
      resolution: "Auflösung",
      instrumentType: "Bauart",
      driveSize: "Vierkantantrieb",
    },
    options: {
      instrumentType: {
        Estalo: "Auslösend",
        Relógio: "Anzeigend (Skala)",
        Digital: "Digital",
      },
    },
  },
  dinamometro: {
    name: "Kraftmessgerät",
    fields: {
      capacity: "Nennkraft",
      resolution: "Auflösung",
      forceUnit: "Krafteinheit",
      loadMode: "Belastungsart",
      accuracyClass: "Genauigkeitsklasse",
    },
    options: {
      loadMode: {
        Tração: "Zug",
        Compressão: "Druck",
        "Tração/Compressão": "Zug/Druck",
      },
    },
  },
  "multimetro-digital": {
    name: "Digitalmultimeter",
    fields: {
      displayDigits: "Stellen",
      voltageRangeMax: "Spannungsmessbereich max.",
      currentRangeMax: "Strommessbereich max.",
      resistanceRangeMax: "Widerstandsmessbereich max.",
      accuracyClass: "Genauigkeit (% vom Messwert + Digits)",
    },
  },
  tacometro: {
    name: "Drehzahlmesser",
    fields: {
      rangeMin: "Messbereich min.",
      rangeMax: "Messbereich max.",
      resolution: "Auflösung",
      instrumentType: "Bauart",
    },
    options: {
      instrumentType: {
        Contato: "Berührend",
        Óptico: "Optisch",
        "Contato/Óptico": "Berührend/optisch",
      },
    },
  },
  hidrometro: {
    name: "Wasserzähler",
    fields: {
      measurementPrinciple: "Messprinzip",
      indicatorType: "Anzeigeeinrichtung",
      nominalDiameter: "Nennweite (DN)",
      connectionThread: "Anschlussgewinde",
      permanentFlowRate: "Dauerdurchfluss (Q3)",
      metrologicalClass: "Messbereichsverhältnis (R)",
      totalizerCapacity: "Anzeigebereich des Zählwerks",
      resolution: "Kleinster Teilungswert des Zählwerks",
      inmetroRegistration: "Inmetro-Registrierung/-Zulassung",
    },
    options: {
      measurementPrinciple: {
        "Velocimétrico unijato": "Einstrahlzähler",
        "Velocimétrico multijato": "Mehrstrahlzähler",
        Woltmann: "Woltmann",
        Volumétrico: "Volumetrisch (Ringkolben)",
        "Ultrassônico (estático)": "Ultraschall (statisch)",
        "Eletromagnético (estático)": "Magnetisch-induktiv (statisch)",
      },
      indicatorType: {
        "Analógico (relojoaria)": "Mechanisch (Rollenzählwerk)",
        "Digital (eletrônico)": "Elektronisch (digital)",
      },
      connectionThread: {
        Flangeado: "Flansch",
      },
    },
  },
  esfigmomanometro: {
    name: "Blutdruckmessgerät",
    fields: {
      rangeMin: "Messbereich min.",
      rangeMax: "Messbereich max.",
      scaleDivision: "Skalenteilungswert",
      instrumentType: "Bauart",
      inmetroRegistration: "Inmetro-Registrierung/-Zulassung",
    },
    options: {
      instrumentType: {
        Aneroide: "Aneroid",
        Digital: "Digital",
        "Coluna de mercúrio": "Quecksilbersäule",
      },
    },
  },
  "medidor-gas": {
    name: "Gaszähler",
    fields: {
      technology: "Bauart",
      cyclicVolume: "Zyklisches Volumen",
      minFlowRate: "Kleinster Durchfluss (Qmin)",
      maxFlowRate: "Größter Durchfluss (Qmax)",
      totalizerCapacity: "Anzeigebereich des Zählwerks",
      inmetroRegistration: "Inmetro-Registrierung/-Zulassung",
    },
    options: {
      technology: {
        diafragma: "Balgengaszähler",
        ultrassonico: "Ultraschall",
        turbina: "Turbinenradgaszähler",
        rotativo: "Drehkolbengaszähler",
      },
    },
  },
  "peso-padrao": {
    name: "Gewichtstück",
    fields: {
      nominalValue: "Nennwert",
      oimlClass: "Genauigkeitsklasse (OIML R 111)",
      material: "Werkstoff",
      shape: "Form",
    },
    options: {
      material: {
        "Aço inoxidável": "Edelstahl",
        Latão: "Messing",
        "Ferro fundido": "Gusseisen",
        Outro: "Sonstige",
      },
      shape: {
        Cilíndrico: "Zylindrisch",
        Paralelepípedo: "Quaderförmig",
        Disco: "Scheibe",
        Outro: "Sonstige",
      },
    },
  },
  "termometro-infravermelho": {
    name: "Infrarotthermometer",
    fields: {
      rangeMin: "Messbereich min.",
      rangeMax: "Messbereich max.",
      resolution: "Auflösung",
      emissivity: "Emissionsgrad (Einstellung)",
      distanceToSpotRatio: "Distanzverhältnis (D:S)",
    },
  },
  "estufa-banho-termico": {
    name: "Wärmeschrank / Temperierbad",
    fields: {
      instrumentType: "Bauart",
      rangeMin: "Messbereich min.",
      rangeMax: "Messbereich max.",
      resolution: "Auflösung der Anzeige",
      chamberVolume: "Innenraumvolumen",
    },
    options: {
      instrumentType: {
        Estufa: "Wärmeschrank",
        Mufla: "Muffelofen",
        "Banho termostático": "Temperierbad",
        Incubadora: "Inkubator",
        "Freezer/Refrigerador": "Gefrier-/Kühlschrank",
      },
    },
  },
  "camara-climatica": {
    name: "Klimaschrank",
    fields: {
      tempRangeMin: "Temperaturbereich min.",
      tempRangeMax: "Temperaturbereich max.",
      tempResolution: "Auflösung Temperatur",
      humidityRangeMin: "Feuchtebereich min.",
      humidityRangeMax: "Feuchtebereich max.",
      humidityResolution: "Auflösung Feuchte",
    },
  },
  "vidraria-volumetrica": {
    name: "Volumenmessgeräte aus Glas",
    fields: {
      nominalVolume: "Nennvolumen",
      instrumentType: "Bauart",
      accuracyClass: "Klasse",
      calibrationMode: "Justierung",
      scaleDivision: "Skalenteilungswert",
    },
    options: {
      instrumentType: {
        "Balão volumétrico": "Messkolben",
        Bureta: "Bürette",
        Proveta: "Messzylinder",
        "Pipeta volumétrica": "Vollpipette",
        "Pipeta graduada": "Messpipette",
        Dispensador: "Dispenser",
      },
      calibrationMode: {
        "Para conter (TC/In)": "Auf Einguss (TC/In)",
        "Para dispensar (TD/Ex)": "Auf Ausguss (TD/Ex)",
      },
    },
  },
  "trena-escala": {
    name: "Bandmaß / Maßstab",
    fields: {
      capacity: "Messbereich",
      resolution: "Auflösung (Skalenteilungswert)",
      instrumentType: "Bauart",
      accuracyClass: "Genauigkeitsklasse",
    },
    options: {
      instrumentType: {
        Trena: "Bandmaß",
        "Escala/Régua": "Maßstab/Lineal",
        "Fita métrica": "Maßband",
      },
    },
  },
  "analisador-umidade": {
    name: "Feuchtebestimmer",
    fields: {
      capacity: "Höchstlast (Max)",
      resolution: "Teilungswert der Masse (d)",
      moistureResolution: "Auflösung Feuchte",
      dryingTempMax: "Maximale Trocknungstemperatur",
      heatingTechnology: "Heiztechnik",
    },
    options: {
      heatingTechnology: {
        Halógeno: "Halogen",
        Infravermelho: "Infrarot",
        "Micro-ondas": "Mikrowelle",
      },
    },
  },
  "prensa-hidraulica": {
    name: "Hydraulische Presse",
    fields: {
      capacity: "Höchstkraft",
      resolution: "Auflösung",
      loadMode: "Belastungsart",
      accuracyClass: "Genauigkeitsklasse",
    },
    options: {
      loadMode: {
        Compressão: "Druck",
        Tração: "Zug",
        "Tração/Compressão": "Zug/Druck",
      },
    },
  },
};
