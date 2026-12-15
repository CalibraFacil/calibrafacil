import type { PrivacyDocumentMessages } from "./types.js";

export const it: PrivacyDocumentMessages = {
  templateBanner:
    "Modello. Non è consulenza legale: fallo rivedere da un avvocato prima di firmarlo o pubblicarlo.",
  generatedOn: (date) => `Generato il ${date}`,
  notProvided: "[da compilare]",
  dpa: {
    title: "Accordo sul trattamento dei dati personali (modello)",
    intro:
      "Questo accordo descrive come il responsabile del trattamento tratta i dati personali per conto del titolare mentre fornisce il sistema di gestione del laboratorio.",
    selfHostedNote:
      "Se il laboratorio gestisce il sistema sulla propria infrastruttura, è contemporaneamente titolare e responsabile: usa questo modello con il fornitore di hosting e con ogni sub-responsabile indicato sotto.",
    partiesTitle: "Parti",
    controller: "Titolare del trattamento",
    processor: "Responsabile del trattamento",
    processorPlaceholder: "[nome, indirizzo e identificativo del responsabile]",
    lawTitle: "Legge applicabile",
    law: (lawName) => `${lawName}.`,
    subjectTitle: "Oggetto e durata",
    subjectText:
      "Trattamento dei dati personali necessario per gestire il sistema di gestione del laboratorio, per la durata del contratto di servizio e fino alla restituzione o cancellazione dei dati.",
    natureTitle: "Natura e finalità",
    natureText:
      "Conservare, organizzare, consultare, inviare via e-mail e generare documenti (registrazioni di taratura, certificati, preventivi, ordini di lavoro, documenti di addebito e il portale clienti).",
    dataTitle: "Tipi di dati",
    dataItems: [
      "Dati di contatto delle persone dei clienti: nome, e-mail, telefono e ruolo.",
      "Account del portale clienti: e-mail, nome ed eventi di accesso.",
      "Account del personale del laboratorio: nome, e-mail, firma e competenze.",
      "Nomi nelle registrazioni tecniche, nei certificati e nel registro di audit.",
    ],
    subjectsTitle: "Interessati",
    subjectsItems: [
      "Contatti dei clienti del laboratorio.",
      "Utenti del portale clienti.",
      "Personale del laboratorio.",
    ],
    obligationsTitle: "Obblighi del responsabile",
    obligationsItems: [
      "Trattare i dati solo su istruzione documentata del titolare.",
      "Garantire che le persone autorizzate al trattamento siano vincolate alla riservatezza.",
      "Mantenere misure di sicurezza tecniche e organizzative adeguate al rischio.",
      "Ricorrere a sub-responsabili solo con l’autorizzazione del titolare e con gli stessi obblighi di questo accordo.",
      "Assistere il titolare nel rispondere alle richieste degli interessati.",
      "Assistere il titolare nella sicurezza, nella notifica delle violazioni e nelle valutazioni d’impatto.",
      "Informare il titolare senza ingiustificato ritardo di ogni violazione dei dati personali.",
      "Al termine del servizio, restituire o cancellare i dati, salvo che la legge ne imponga la conservazione.",
      "Mettere a disposizione le informazioni necessarie a dimostrare il rispetto degli obblighi e consentire le verifiche.",
    ],
    subprocessorsTitle: "Allegato 1: sub-responsabili",
    retentionTitle: "Allegato 2: periodi di conservazione",
    retentionIntro:
      "Periodi impostati dal laboratorio alla data di questo documento. Le registrazioni regolamentate non vengono mai cancellate prima del loro periodo minimo.",
    transfersTitle: "Trasferimenti internazionali",
    transfersText:
      "[Descrivi il meccanismo di trasferimento se un sub-responsabile si trova fuori dall’Unione europea o dal paese del laboratorio.]",
    contactTitle: "Contatto privacy",
    signaturesTitle: "Firme",
    signatureName: "Nome e ruolo",
    signatureDate: "Data",
  },
  subprocessors: {
    title: "Sub-responsabili",
    intro:
      "Servizi che trattano dati personali in questa installazione, secondo la configurazione attuale del server e le integrazioni attive del laboratorio.",
    empty: "Nessun servizio di terzi configurato.",
    service: "Servizio",
    purpose: "Finalità",
    provider: "Fornitore",
    location: "Indirizzo",
    hosting: "Hosting",
    selfHosted: "Interno (nessun terzo)",
    thirdParty: "Terzo",
    purposes: {
      object_storage: "Archiviazione di file e PDF",
      email: "Invio delle e-mail",
      pdf_rendering: "Generazione dei PDF",
      erp: "Integrazione con l’ERP",
    },
    notListed:
      "Il fornitore che ospita il server e il database non compare nella configurazione: aggiungilo.",
  },
  retention: {
    recordClass: "Tipo di registrazione",
    period: "Periodo",
    minimum: "Minimo",
    basis: "Base",
    years: (count) => (count === 1 ? "1 anno" : `${count} anni`),
    none: "—",
    classes: {
      calibration_records: "Registrazioni di taratura e certificati",
      raw_data: "Dati grezzi",
      billing_documents: "Documenti di addebito e fiscali",
      quotes: "Preventivi",
      service_orders: "Ordini di lavoro",
      customer_contacts: "Contatti dei clienti",
      audit_trail: "Registro di audit",
      portal_accounts: "Account del portale",
      communications: "E-mail e notifiche",
    },
    bases: {
      legal_minimum: "Periodo legale",
      accreditation: "Accreditamento",
      lab_policy: "Politica del laboratorio",
      storage_limitation: "Limitazione della conservazione",
    },
  },
  officer: {
    name: "Nome",
    title: "Ruolo",
    email: "E-mail",
    phone: "Telefono",
  },
  noticeTemplate: (input) =>
    [
      `Informativa sulla privacy di ${input.labName}`,
      "",
      `Titolare del trattamento: ${input.labName}, ${input.address}.`,
      "",
      "Dati trattati: nome, e-mail, telefono e ruolo delle persone di contatto dei nostri clienti e dati di accesso al portale clienti.",
      "",
      "Finalità: eseguire le tarature richieste, emettere certificati, preventivi, ordini di lavoro e documenti di addebito, gestire il portale clienti e rispettare gli obblighi di legge e di accreditamento.",
      "",
      input.marketingOptIn
        ? "Comunicazioni commerciali: solo con il tuo consenso, che puoi revocare in qualsiasi momento."
        : "Comunicazioni commerciali: puoi opporti in qualsiasi momento, con il link in ogni messaggio o tramite il contatto qui sotto.",
      "",
      "Conservazione: secondo i periodi di conservazione del laboratorio. Certificati, documenti fiscali e registro di audit sono conservati per il tempo richiesto dalla legge e dall’accreditamento.",
      "",
      "Destinatari: i fornitori che ospitano il sistema e inviano le e-mail, e l’ERP che usiamo, sempre sulla base di un contratto.",
      "",
      `I tuoi diritti: accesso, rettifica, cancellazione, portabilità e opposizione. Contatto: ${input.contact}.`,
      "",
      `Legge applicabile: ${input.lawName}. Puoi anche proporre reclamo a ${input.authority}.`,
    ].join("\n"),
  dataExport: {
    title: "Dati personali",
    intro:
      "Copia dei dati personali che il laboratorio conserva sull’interessato indicato sotto, alla data riportata.",
    laboratory: "Laboratorio",
    subject: "Interessato",
    generatedAt: "Generato il",
    sections: {
      contact: "Contatto",
      consent: "Consenso alle comunicazioni commerciali",
      portalAccess: "Accessi al portale",
      invitations: "Inviti al portale",
      serviceOrders: "Ordini di lavoro",
      requests: "Richieste dell’interessato",
    },
    none: "Nessuna registrazione.",
    keptTitle: "Registrazioni conservate",
    keptIntro:
      "Queste registrazioni non vengono cancellate da una richiesta di cancellazione, per il motivo indicato:",
    keptReasons: {
      legal_hold: "Blocco legale attivo",
      issued_certificates:
        "I certificati emessi sono registrazioni regolamentate",
      issued_billing_documents:
        "I documenti di addebito emessi hanno un periodo legale",
      audit_trail: "Il registro di audit non viene mai modificato",
      service_order_record:
        "L’ordine di lavoro fa parte della registrazione tecnica",
      other_laboratories:
        "L’account del portale è usato anche da un altro laboratorio",
    },
  },
};
