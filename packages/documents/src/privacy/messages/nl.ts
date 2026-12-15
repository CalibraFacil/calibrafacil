import type { PrivacyDocumentMessages } from "./types.js";

export const nl: PrivacyDocumentMessages = {
  templateBanner:
    "Model. Geen juridisch advies: laat het door een advocaat nakijken voordat u het ondertekent of publiceert.",
  generatedOn: (date) => `Gemaakt op ${date}`,
  notProvided: "[invullen]",
  dpa: {
    title: "Verwerkersovereenkomst (model)",
    intro:
      "Deze overeenkomst beschrijft hoe de verwerker persoonsgegevens verwerkt namens de verwerkingsverantwoordelijke bij het leveren van het laboratoriumbeheersysteem.",
    selfHostedNote:
      "Draait het laboratorium het systeem op eigen infrastructuur, dan is het zowel verwerkingsverantwoordelijke als verwerker: gebruik dit model met de hostingpartij en met elke hieronder genoemde subverwerker.",
    partiesTitle: "Partijen",
    controller: "Verwerkingsverantwoordelijke",
    processor: "Verwerker",
    processorPlaceholder: "[naam, adres en identificatie van de verwerker]",
    lawTitle: "Toepasselijk recht",
    law: (lawName) => `${lawName}.`,
    subjectTitle: "Onderwerp en duur",
    subjectText:
      "Verwerking van persoonsgegevens die nodig is om het laboratoriumbeheersysteem te laten werken, zolang de dienstverleningsovereenkomst loopt en tot de gegevens zijn teruggegeven of verwijderd.",
    natureTitle: "Aard en doel",
    natureText:
      "Opslaan, ordenen, raadplegen, per e-mail versturen en documenten maken (kalibratieregistraties, certificaten, offertes, werkorders, factureringsdocumenten en het klantportaal).",
    dataTitle: "Soorten gegevens",
    dataItems: [
      "Contactgegevens van personen bij klanten: naam, e-mail, telefoon en functie.",
      "Accounts van het klantportaal: e-mail, naam en inloggebeurtenissen.",
      "Accounts van laboratoriummedewerkers: naam, e-mail, handtekening en competenties.",
      "Namen in technische registraties, certificaten en het auditspoor.",
    ],
    subjectsTitle: "Betrokkenen",
    subjectsItems: [
      "Contacten van klanten van het laboratorium.",
      "Gebruikers van het klantportaal.",
      "Medewerkers van het laboratorium.",
    ],
    obligationsTitle: "Verplichtingen van de verwerker",
    obligationsItems: [
      "De gegevens alleen verwerken op gedocumenteerde instructie van de verwerkingsverantwoordelijke.",
      "Zorgen dat de personen die de gegevens mogen verwerken tot geheimhouding verplicht zijn.",
      "Technische en organisatorische beveiligingsmaatregelen treffen die passen bij het risico.",
      "Alleen subverwerkers inschakelen met toestemming van de verwerkingsverantwoordelijke en onder dezelfde verplichtingen als deze overeenkomst.",
      "De verwerkingsverantwoordelijke helpen verzoeken van betrokkenen te beantwoorden.",
      "De verwerkingsverantwoordelijke helpen met beveiliging, melding van datalekken en gegevensbeschermingseffectbeoordelingen.",
      "De verwerkingsverantwoordelijke zonder onredelijke vertraging informeren over elk datalek.",
      "Na afloop van de dienst de gegevens teruggeven of verwijderen, tenzij de wet bewaring vereist.",
      "De informatie beschikbaar stellen die nodig is om naleving aan te tonen en audits mogelijk maken.",
    ],
    subprocessorsTitle: "Bijlage 1: subverwerkers",
    retentionTitle: "Bijlage 2: bewaartermijnen",
    retentionIntro:
      "Termijnen die het laboratorium op de datum van dit document heeft ingesteld. Gereguleerde registraties worden nooit vóór hun minimale termijn verwijderd.",
    transfersTitle: "Doorgifte buiten de EU",
    transfersText:
      "[Beschrijf het doorgiftemechanisme als een subverwerker buiten de EU of het land van het laboratorium is gevestigd.]",
    contactTitle: "Privacycontact",
    signaturesTitle: "Handtekeningen",
    signatureName: "Naam en functie",
    signatureDate: "Datum",
  },
  subprocessors: {
    title: "Subverwerkers",
    intro:
      "Diensten die in deze installatie persoonsgegevens verwerken, volgens de huidige serverconfiguratie en de actieve koppelingen van het laboratorium.",
    empty: "Er is geen dienst van derden ingesteld.",
    service: "Dienst",
    purpose: "Doel",
    provider: "Leverancier",
    location: "Adres",
    hosting: "Hosting",
    selfHosted: "Eigen beheer (geen derde)",
    thirdParty: "Derde",
    purposes: {
      object_storage: "Opslag van bestanden en pdf’s",
      email: "E-mail versturen",
      pdf_rendering: "Pdf’s maken",
      erp: "ERP-koppeling",
    },
    notListed:
      "De partij die de server en de database host, staat niet in de configuratie: voeg die toe.",
  },
  retention: {
    recordClass: "Soort registratie",
    period: "Termijn",
    minimum: "Minimum",
    basis: "Grondslag",
    years: (count) => `${count} jaar`,
    none: "—",
    classes: {
      calibration_records: "Kalibratieregistraties en certificaten",
      raw_data: "Ruwe gegevens",
      billing_documents: "Facturerings- en fiscale documenten",
      quotes: "Offertes",
      service_orders: "Werkorders",
      customer_contacts: "Contacten van klanten",
      audit_trail: "Auditspoor",
      portal_accounts: "Portaalaccounts",
      communications: "E-mails en meldingen",
    },
    bases: {
      legal_minimum: "Wettelijke termijn",
      accreditation: "Accreditatie",
      lab_policy: "Laboratoriumbeleid",
      storage_limitation: "Opslagbeperking",
    },
  },
  officer: {
    name: "Naam",
    title: "Functie",
    email: "E-mail",
    phone: "Telefoon",
  },
  noticeTemplate: (input) =>
    [
      `Privacyverklaring van ${input.labName}`,
      "",
      `Wie uw gegevens verwerkt: ${input.labName}, ${input.address}.`,
      "",
      "Welke gegevens wij verwerken: naam, e-mail, telefoon en functie van de contactpersonen van onze klanten, en inloggegevens van het klantportaal.",
      "",
      "Waarvoor: de bestelde kalibraties uitvoeren, certificaten, offertes, werkorders en factureringsdocumenten uitgeven, het klantportaal beheren en wettelijke en accreditatieverplichtingen nakomen.",
      "",
      input.marketingOptIn
        ? "Commerciële berichten: alleen met uw toestemming, die u altijd kunt intrekken."
        : "Commerciële berichten: u kunt altijd bezwaar maken, via de link in elk bericht of via het contact hieronder.",
      "",
      "Bewaartermijn: volgens de bewaartermijnen van het laboratorium. Certificaten, fiscale documenten en het auditspoor bewaren wij zo lang als de wet en de accreditatie vereisen.",
      "",
      "Met wie wij gegevens delen: de partijen die het systeem hosten en e-mail versturen, en het ERP dat wij gebruiken, altijd onder een overeenkomst.",
      "",
      `Uw rechten: inzage, correctie, verwijdering, overdraagbaarheid en bezwaar. Contact: ${input.contact}.`,
      "",
      `Toepasselijk recht: ${input.lawName}. U kunt ook een klacht indienen bij ${input.authority}.`,
    ].join("\n"),
  dataExport: {
    title: "Persoonsgegevens",
    intro:
      "Kopie van de persoonsgegevens die het laboratorium op de vermelde datum over de onderstaande betrokkene bewaart.",
    laboratory: "Laboratorium",
    subject: "Betrokkene",
    generatedAt: "Gemaakt op",
    sections: {
      contact: "Contact",
      consent: "Toestemming voor commerciële berichten",
      portalAccess: "Portaaltoegang",
      invitations: "Portaaluitnodigingen",
      serviceOrders: "Werkorders",
      requests: "Verzoeken van de betrokkene",
    },
    none: "Geen registraties.",
    keptTitle: "Bewaarde registraties",
    keptIntro:
      "Deze registraties worden bij een verwijderingsverzoek niet verwijderd, om de vermelde reden:",
    keptReasons: {
      legal_hold: "Actieve juridische bewaarplicht",
      issued_certificates:
        "Uitgegeven certificaten zijn gereguleerde registraties",
      issued_billing_documents:
        "Uitgegeven factureringsdocumenten hebben een wettelijke termijn",
      audit_trail: "Het auditspoor wordt nooit gewijzigd",
      service_order_record:
        "De werkorder maakt deel uit van de technische registratie",
      other_laboratories:
        "Het portaalaccount wordt ook door een ander laboratorium gebruikt",
    },
  },
};
