import type { AssetTypeDocumentText } from "./types.js";

export const pl: AssetTypeDocumentText = {
  "balanca-digital": {
    name: "Waga elektroniczna",
    fields: {
      capacity: "Obciążenie maksymalne (Max)",
      resolution: "Działka elementarna (d)",
      accuracyClass: "Klasa dokładności",
      verificationScaleInterval: "Działka legalizacyjna (e)",
      minimumCapacity: "Obciążenie minimalne (Min)",
      verificationScaleIntervals: "Liczba działek legalizacyjnych (n)",
      weighingRanges: "Zakresy ważenia",
      portaria: "Rozporządzenie Inmetro o zatwierdzeniu typu (PAM)",
      inmetroRegistration: "Rejestracja/zatwierdzenie Inmetro",
      linearity: "Liniowość",
      repeatability: "Powtarzalność",
    },
  },
  termohigrometro: {
    name: "Termohigrometr",
    fields: {
      tempRangeMin: "Zakres temperatury min.",
      tempRangeMax: "Zakres temperatury maks.",
      tempResolution: "Rozdzielczość temperatury",
      humidityRangeMin: "Zakres wilgotności min.",
      humidityRangeMax: "Zakres wilgotności maks.",
      humidityResolution: "Rozdzielczość wilgotności",
    },
  },
  paquimetro: {
    name: "Suwmiarka",
    fields: {
      capacity: "Zakres pomiarowy",
      resolution: "Rozdzielczość",
      instrumentType: "Typ",
      jawType: "Typ szczęk",
    },
    options: {
      instrumentType: {
        Analógico: "Analogowy",
        Digital: "Cyfrowy",
      },
      jawType: {
        Universal: "Standardowe",
        "Bico Fino": "Szczęki ostrzowe",
        "Bico Longo": "Szczęki długie",
      },
    },
  },
  micrometro: {
    name: "Mikrometr",
    fields: {
      rangeMin: "Zakres pomiarowy min.",
      rangeMax: "Zakres pomiarowy maks.",
      resolution: "Rozdzielczość",
      instrumentType: "Typ",
    },
    options: {
      instrumentType: {
        Externo: "Zewnętrzny",
        Interno: "Wewnętrzny",
        "De Profundidade": "Głębokościowy",
      },
    },
  },
  "termometro-liquido-vidro": {
    name: "Termometr cieczowy szklany",
    fields: {
      rangeMin: "Zakres pomiarowy min.",
      rangeMax: "Zakres pomiarowy maks.",
      scaleDivision: "Działka elementarna",
      immersionDepth: "Głębokość zanurzenia",
      immersionType: "Rodzaj zanurzenia",
    },
    options: {
      immersionType: {
        Total: "Zanurzenie całkowite",
        Parcial: "Zanurzenie częściowe",
        Completa: "Zanurzenie zupełne",
      },
    },
  },
  manometro: {
    name: "Manometr",
    fields: {
      rangeMin: "Zakres pomiarowy min.",
      rangeMax: "Zakres pomiarowy maks.",
      pressureUnit: "Jednostka ciśnienia",
      accuracyClass: "Klasa dokładności",
      dialDiameter: "Średnica tarczy",
    },
  },
  "bloco-padrao": {
    name: "Płytka wzorcowa",
    fields: {
      nominalSize: "Wymiar nominalny",
      material: "Materiał",
      grade: "Klasa tolerancji",
      thermalCoefficient: "Współczynnik rozszerzalności cieplnej",
    },
    options: {
      material: {
        Aço: "Stal",
        Cerâmica: "Ceramika",
        "Carboneto de Tungstênio": "Węglik wolframu",
      },
    },
  },
  "relogio-comparador": {
    name: "Czujnik zegarowy",
    fields: {
      capacity: "Zakres pomiarowy",
      resolution: "Rozdzielczość",
      dialReading: "Zakres na jeden obrót",
      instrumentType: "Typ",
    },
    options: {
      instrumentType: {
        Analógico: "Analogowy",
        Digital: "Cyfrowy",
      },
    },
  },
  "termometro-digital": {
    name: "Termometr cyfrowy",
    fields: {
      rangeMin: "Zakres pomiarowy min.",
      rangeMax: "Zakres pomiarowy maks.",
      resolution: "Rozdzielczość",
      sensorType: "Typ czujnika",
      channelCount: "Liczba kanałów",
    },
    options: {
      sensorType: {
        "Termopar K": "Termopara typu K",
        "Termopar J": "Termopara typu J",
        Termistor: "Termistor",
      },
    },
  },
  pipeta: {
    name: "Pipeta tłokowa",
    fields: {
      volumeMin: "Objętość min.",
      volumeMax: "Objętość maks.",
      channelCount: "Liczba kanałów",
      volumeType: "Rodzaj objętości",
    },
    options: {
      volumeType: {
        Fixo: "Stała",
        Variável: "Zmienna",
      },
    },
  },
  cronometro: {
    name: "Stoper",
    fields: {
      resolution: "Rozdzielczość",
      rangeMax: "Maksymalny czas pomiaru",
      memoryCount: "Liczba pamięci",
    },
  },
  torquimetro: {
    name: "Klucz dynamometryczny",
    fields: {
      rangeMin: "Zakres pomiarowy min.",
      rangeMax: "Zakres pomiarowy maks.",
      resolution: "Rozdzielczość",
      instrumentType: "Typ",
      driveSize: "Zabierak kwadratowy",
    },
    options: {
      instrumentType: {
        Estalo: "Zatrzaskowy",
        Relógio: "Ze wskaźnikiem",
        Digital: "Cyfrowy",
      },
    },
  },
  dinamometro: {
    name: "Siłomierz",
    fields: {
      capacity: "Zakres maksymalny",
      resolution: "Rozdzielczość",
      forceUnit: "Jednostka siły",
      loadMode: "Rodzaj obciążenia",
      accuracyClass: "Klasa dokładności",
    },
    options: {
      loadMode: {
        Tração: "Rozciąganie",
        Compressão: "Ściskanie",
        "Tração/Compressão": "Rozciąganie/ściskanie",
      },
    },
  },
  "multimetro-digital": {
    name: "Multimetr cyfrowy",
    fields: {
      displayDigits: "Cyfry",
      voltageRangeMax: "Zakres napięcia maks.",
      currentRangeMax: "Zakres prądu maks.",
      resistanceRangeMax: "Zakres rezystancji maks.",
      accuracyClass: "Dokładność (% wskazania + cyfry)",
    },
  },
  tacometro: {
    name: "Obrotomierz",
    fields: {
      rangeMin: "Zakres pomiarowy min.",
      rangeMax: "Zakres pomiarowy maks.",
      resolution: "Rozdzielczość",
      instrumentType: "Typ",
    },
    options: {
      instrumentType: {
        Contato: "Stykowy",
        Óptico: "Optyczny",
        "Contato/Óptico": "Stykowy/optyczny",
      },
    },
  },
  hidrometro: {
    name: "Wodomierz",
    fields: {
      measurementPrinciple: "Zasada pomiaru",
      indicatorType: "Urządzenie wskazujące",
      nominalDiameter: "Średnica nominalna (DN)",
      connectionThread: "Gwint przyłączeniowy",
      permanentFlowRate: "Strumień objętości ustalony (Q3)",
      metrologicalClass: "Klasa metrologiczna (stosunek R)",
      totalizerCapacity: "Zakres wskazań liczydła",
      resolution: "Działka elementarna liczydła",
      inmetroRegistration: "Rejestracja/zatwierdzenie Inmetro",
    },
    options: {
      measurementPrinciple: {
        "Velocimétrico unijato": "Jednostrumieniowy",
        "Velocimétrico multijato": "Wielostrumieniowy",
        Woltmann: "Woltmana",
        Volumétrico: "Objętościowy",
        "Ultrassônico (estático)": "Ultradźwiękowy (statyczny)",
        "Eletromagnético (estático)": "Elektromagnetyczny (statyczny)",
      },
      indicatorType: {
        "Analógico (relojoaria)": "Mechaniczne (liczydło bębnowe)",
        "Digital (eletrônico)": "Elektroniczne (cyfrowe)",
      },
      connectionThread: {
        Flangeado: "Kołnierzowe",
      },
    },
  },
  esfigmomanometro: {
    name: "Ciśnieniomierz",
    fields: {
      rangeMin: "Zakres pomiarowy min.",
      rangeMax: "Zakres pomiarowy maks.",
      scaleDivision: "Działka elementarna",
      instrumentType: "Typ",
      inmetroRegistration: "Rejestracja/zatwierdzenie Inmetro",
    },
    options: {
      instrumentType: {
        Aneroide: "Aneroidowy",
        Digital: "Cyfrowy",
        "Coluna de mercúrio": "Rtęciowy",
      },
    },
  },
  "medidor-gas": {
    name: "Gazomierz",
    fields: {
      technology: "Technologia pomiaru",
      cyclicVolume: "Objętość cykliczna",
      minFlowRate: "Strumień objętości minimalny (Qmin)",
      maxFlowRate: "Strumień objętości maksymalny (Qmax)",
      totalizerCapacity: "Zakres wskazań liczydła",
      inmetroRegistration: "Rejestracja/zatwierdzenie Inmetro",
    },
    options: {
      technology: {
        diafragma: "Miechowy",
        ultrassonico: "Ultradźwiękowy",
        turbina: "Turbinowy",
        rotativo: "Rotorowy",
      },
    },
  },
  "peso-padrao": {
    name: "Odważnik wzorcowy",
    fields: {
      nominalValue: "Wartość nominalna",
      oimlClass: "Klasa dokładności (OIML R 111)",
      material: "Materiał",
      shape: "Kształt",
    },
    options: {
      material: {
        "Aço inoxidável": "Stal nierdzewna",
        Latão: "Mosiądz",
        "Ferro fundido": "Żeliwo",
        Outro: "Inny",
      },
      shape: {
        Cilíndrico: "Walcowy",
        Paralelepípedo: "Prostopadłościenny",
        Disco: "Krążkowy",
        Outro: "Inny",
      },
    },
  },
  "termometro-infravermelho": {
    name: "Termometr na podczerwień",
    fields: {
      rangeMin: "Zakres pomiarowy min.",
      rangeMax: "Zakres pomiarowy maks.",
      resolution: "Rozdzielczość",
      emissivity: "Emisyjność (nastawa)",
      distanceToSpotRatio: "Stosunek odległości do plamki (D:S)",
    },
  },
  "estufa-banho-termico": {
    name: "Cieplarka / łaźnia termostatyczna",
    fields: {
      instrumentType: "Typ",
      rangeMin: "Zakres pomiarowy min.",
      rangeMax: "Zakres pomiarowy maks.",
      resolution: "Rozdzielczość wskaźnika",
      chamberVolume: "Objętość komory",
    },
    options: {
      instrumentType: {
        Estufa: "Cieplarka",
        Mufla: "Piec muflowy",
        "Banho termostático": "Łaźnia termostatyczna",
        Incubadora: "Inkubator",
        "Freezer/Refrigerador": "Zamrażarka/chłodziarka",
      },
    },
  },
  "camara-climatica": {
    name: "Komora klimatyczna",
    fields: {
      tempRangeMin: "Zakres temperatury min.",
      tempRangeMax: "Zakres temperatury maks.",
      tempResolution: "Rozdzielczość temperatury",
      humidityRangeMin: "Zakres wilgotności min.",
      humidityRangeMax: "Zakres wilgotności maks.",
      humidityResolution: "Rozdzielczość wilgotności",
    },
  },
  "vidraria-volumetrica": {
    name: "Szkło miarowe",
    fields: {
      nominalVolume: "Pojemność nominalna",
      instrumentType: "Typ",
      accuracyClass: "Klasa",
      calibrationMode: "Justowanie",
      scaleDivision: "Najmniejsza działka",
    },
    options: {
      instrumentType: {
        "Balão volumétrico": "Kolba miarowa",
        Bureta: "Biureta",
        Proveta: "Cylinder miarowy",
        "Pipeta volumétrica": "Pipeta jednomiarowa",
        "Pipeta graduada": "Pipeta wielomiarowa",
        Dispensador: "Dozownik",
      },
      calibrationMode: {
        "Para conter (TC/In)": "Na wlew (TC/In)",
        "Para dispensar (TD/Ex)": "Na wylew (TD/Ex)",
      },
    },
  },
  "trena-escala": {
    name: "Taśma miernicza / przymiar",
    fields: {
      capacity: "Zakres pomiarowy",
      resolution: "Rozdzielczość (najmniejsza działka)",
      instrumentType: "Typ",
      accuracyClass: "Klasa dokładności",
    },
    options: {
      instrumentType: {
        Trena: "Taśma miernicza",
        "Escala/Régua": "Przymiar/liniał",
        "Fita métrica": "Miara krawiecka",
      },
    },
  },
  "analisador-umidade": {
    name: "Wagosuszarka",
    fields: {
      capacity: "Obciążenie maksymalne (Max)",
      resolution: "Działka elementarna masy (d)",
      moistureResolution: "Rozdzielczość wilgotności",
      dryingTempMax: "Maksymalna temperatura suszenia",
      heatingTechnology: "Technologia grzania",
    },
    options: {
      heatingTechnology: {
        Halógeno: "Halogenowe",
        Infravermelho: "Podczerwień",
        "Micro-ondas": "Mikrofale",
      },
    },
  },
  "prensa-hidraulica": {
    name: "Prasa hydrauliczna",
    fields: {
      capacity: "Zakres maksymalny",
      resolution: "Rozdzielczość",
      loadMode: "Rodzaj obciążenia",
      accuracyClass: "Klasa dokładności",
    },
    options: {
      loadMode: {
        Compressão: "Ściskanie",
        Tração: "Rozciąganie",
        "Tração/Compressão": "Rozciąganie/ściskanie",
      },
    },
  },
};
