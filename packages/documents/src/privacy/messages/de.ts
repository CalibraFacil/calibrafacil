import type { PrivacyDocumentMessages } from "./types.js";

export const de: PrivacyDocumentMessages = {
  templateBanner:
    "Vorlage. Keine Rechtsberatung: Lassen Sie sie vor Unterzeichnung oder Veröffentlichung anwaltlich prüfen.",
  generatedOn: (date) => `Erstellt am ${date}`,
  notProvided: "[ausfüllen]",
  dpa: {
    title: "Vertrag zur Auftragsverarbeitung (Vorlage)",
    intro:
      "Dieser Vertrag beschreibt, wie der Auftragsverarbeiter personenbezogene Daten im Auftrag des Verantwortlichen verarbeitet, während er das Laborverwaltungssystem bereitstellt.",
    selfHostedNote:
      "Betreibt das Labor das System auf eigener Infrastruktur, ist es zugleich Verantwortlicher und Verarbeiter: Verwenden Sie diese Vorlage mit seinem Hosting-Anbieter und mit jedem unten genannten Unterauftragsverarbeiter.",
    partiesTitle: "Parteien",
    controller: "Verantwortlicher",
    processor: "Auftragsverarbeiter",
    processorPlaceholder:
      "[Name, Anschrift und Kennung des Auftragsverarbeiters]",
    lawTitle: "Anwendbares Recht",
    law: (lawName) => `${lawName}.`,
    subjectTitle: "Gegenstand und Dauer",
    subjectText:
      "Verarbeitung personenbezogener Daten, die für den Betrieb des Laborverwaltungssystems nötig ist, für die Laufzeit des Dienstleistungsvertrags und bis zur Rückgabe oder Löschung der Daten.",
    natureTitle: "Art und Zweck",
    natureText:
      "Speichern, Ordnen, Abfragen, Versenden per E-Mail und Erstellen von Dokumenten (Kalibrieraufzeichnungen, Kalibrierscheine, Angebote, Serviceaufträge, Abrechnungsbelege und das Kundenportal).",
    dataTitle: "Datenarten",
    dataItems: [
      "Kontaktdaten von Ansprechpersonen der Kunden: Name, E-Mail, Telefon und Funktion.",
      "Konten des Kundenportals: E-Mail, Name und Anmeldeereignisse.",
      "Konten der Labormitarbeitenden: Name, E-Mail, Unterschrift und Kompetenzen.",
      "Namen in technischen Aufzeichnungen, Kalibrierscheinen und im Audit-Trail.",
    ],
    subjectsTitle: "Betroffene Personen",
    subjectsItems: [
      "Ansprechpersonen der Kunden des Labors.",
      "Nutzende des Kundenportals.",
      "Mitarbeitende des Labors.",
    ],
    obligationsTitle: "Pflichten des Auftragsverarbeiters",
    obligationsItems: [
      "Die Daten nur auf dokumentierte Weisung des Verantwortlichen verarbeiten.",
      "Sicherstellen, dass die zur Verarbeitung befugten Personen zur Vertraulichkeit verpflichtet sind.",
      "Dem Risiko angemessene technische und organisatorische Maßnahmen aufrechterhalten.",
      "Unterauftragsverarbeiter nur mit Genehmigung des Verantwortlichen und unter denselben Pflichten wie in diesem Vertrag einsetzen.",
      "Den Verantwortlichen bei Anfragen betroffener Personen unterstützen.",
      "Den Verantwortlichen bei Sicherheit, Meldung von Verletzungen und Datenschutz-Folgenabschätzungen unterstützen.",
      "Den Verantwortlichen unverzüglich über jede Verletzung des Schutzes personenbezogener Daten informieren.",
      "Nach Ende der Leistung die Daten zurückgeben oder löschen, sofern keine gesetzliche Aufbewahrungspflicht besteht.",
      "Alle Informationen zum Nachweis der Einhaltung bereitstellen und Überprüfungen ermöglichen.",
    ],
    subprocessorsTitle: "Anlage 1: Unterauftragsverarbeiter",
    retentionTitle: "Anlage 2: Aufbewahrungsfristen",
    retentionIntro:
      "Vom Labor zum Datum dieses Dokuments eingestellte Fristen. Regulierte Aufzeichnungen werden nie vor ihrer Mindestfrist gelöscht.",
    transfersTitle: "Übermittlung in Drittländer",
    transfersText:
      "[Beschreiben Sie den Übermittlungsmechanismus, falls ein Unterauftragsverarbeiter außerhalb der EU oder des Landes des Labors sitzt.]",
    contactTitle: "Datenschutzkontakt",
    signaturesTitle: "Unterschriften",
    signatureName: "Name und Funktion",
    signatureDate: "Datum",
  },
  subprocessors: {
    title: "Unterauftragsverarbeiter",
    intro:
      "Dienste, die in dieser Installation personenbezogene Daten verarbeiten, nach der aktuellen Serverkonfiguration und den aktiven Anbindungen des Labors.",
    empty: "Kein Dienst Dritter ist konfiguriert.",
    service: "Dienst",
    purpose: "Zweck",
    provider: "Anbieter",
    location: "Adresse",
    hosting: "Betrieb",
    selfHosted: "Selbst betrieben (kein Dritter)",
    thirdParty: "Dritter",
    purposes: {
      object_storage: "Speicherung von Dateien und PDFs",
      email: "E-Mail-Versand",
      pdf_rendering: "PDF-Erstellung",
      erp: "ERP-Anbindung",
    },
    notListed:
      "Der Anbieter, der Server und Datenbank betreibt, ist in der Konfiguration nicht sichtbar: Ergänzen Sie ihn.",
  },
  retention: {
    recordClass: "Art der Aufzeichnung",
    period: "Frist",
    minimum: "Mindestens",
    basis: "Grundlage",
    years: (count) => (count === 1 ? "1 Jahr" : `${count} Jahre`),
    none: "—",
    classes: {
      calibration_records: "Kalibrieraufzeichnungen und Kalibrierscheine",
      raw_data: "Rohdaten",
      billing_documents: "Abrechnungs- und Steuerbelege",
      quotes: "Angebote",
      service_orders: "Serviceaufträge",
      customer_contacts: "Ansprechpersonen der Kunden",
      audit_trail: "Audit-Trail",
      portal_accounts: "Portalkonten",
      communications: "E-Mails und Benachrichtigungen",
    },
    bases: {
      legal_minimum: "Gesetzliche Frist",
      accreditation: "Akkreditierung",
      lab_policy: "Laborrichtlinie",
      storage_limitation: "Speicherbegrenzung",
    },
  },
  officer: {
    name: "Name",
    title: "Funktion",
    email: "E-Mail",
    phone: "Telefon",
  },
  noticeTemplate: (input) =>
    [
      `Datenschutzerklärung von ${input.labName}`,
      "",
      `Verantwortlich für Ihre Daten: ${input.labName}, ${input.address}.`,
      "",
      "Welche Daten wir verarbeiten: Name, E-Mail, Telefon und Funktion der Ansprechpersonen unserer Kunden sowie Anmeldedaten des Kundenportals.",
      "",
      "Wofür wir sie verwenden: die beauftragten Kalibrierungen durchführen, Kalibrierscheine, Angebote, Serviceaufträge und Abrechnungsbelege ausstellen, das Kundenportal betreiben und gesetzliche sowie Akkreditierungspflichten erfüllen.",
      "",
      input.marketingOptIn
        ? "Werbenachrichten: nur mit Ihrer Einwilligung, die Sie jederzeit widerrufen können."
        : "Werbenachrichten: Sie können jederzeit widersprechen, über den Link in jeder Nachricht oder über den Kontakt unten.",
      "",
      "Speicherdauer: nach den Aufbewahrungsfristen des Labors. Kalibrierscheine, Steuerbelege und der Audit-Trail werden so lange aufbewahrt, wie Gesetz und Akkreditierung es verlangen.",
      "",
      "Empfänger: die Anbieter, die das System betreiben und E-Mails versenden, und das von uns genutzte ERP, stets auf vertraglicher Grundlage.",
      "",
      `Ihre Rechte: Auskunft, Berichtigung, Löschung, Datenübertragbarkeit und Widerspruch. Kontakt: ${input.contact}.`,
      "",
      `Anwendbares Recht: ${input.lawName}. Sie können sich auch bei ${input.authority} beschweren.`,
    ].join("\n"),
  dataExport: {
    title: "Personenbezogene Daten",
    intro:
      "Kopie der personenbezogenen Daten, die das Labor zum angegebenen Datum über die unten genannte Person speichert.",
    laboratory: "Labor",
    subject: "Betroffene Person",
    generatedAt: "Erstellt am",
    sections: {
      contact: "Kontakt",
      consent: "Einwilligung in Werbenachrichten",
      portalAccess: "Portalzugänge",
      invitations: "Portaleinladungen",
      serviceOrders: "Serviceaufträge",
      requests: "Anfragen der betroffenen Person",
    },
    none: "Keine Einträge.",
    keptTitle: "Aufbewahrte Aufzeichnungen",
    keptIntro:
      "Diese Aufzeichnungen werden durch eine Löschanfrage nicht gelöscht, aus dem angegebenen Grund:",
    keptReasons: {
      legal_hold: "Aktive rechtliche Sperre",
      issued_certificates:
        "Ausgestellte Kalibrierscheine sind regulierte Aufzeichnungen",
      issued_billing_documents:
        "Ausgestellte Abrechnungsbelege haben eine gesetzliche Frist",
      audit_trail: "Der Audit-Trail wird nie geändert",
      service_order_record:
        "Der Serviceauftrag ist Teil der technischen Aufzeichnung",
      other_laboratories:
        "Das Portalkonto wird auch von einem anderen Labor genutzt",
    },
  },
};
