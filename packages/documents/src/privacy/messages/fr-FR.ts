import type { PrivacyDocumentMessages } from "./types.js";

export const frFR: PrivacyDocumentMessages = {
  templateBanner:
    "Modèle. Ceci n’est pas un avis juridique : faites-le réviser par un avocat avant de le signer ou de le publier.",
  generatedOn: (date) => `Généré le ${date}`,
  notProvided: "[à remplir]",
  dpa: {
    title: "Accord de traitement des données personnelles (modèle)",
    intro:
      "Cet accord décrit comment le sous-traitant traite des données personnelles pour le compte du responsable lorsqu’il fournit le système de gestion du laboratoire.",
    selfHostedNote:
      "Si le laboratoire exploite le système sur sa propre infrastructure, il est à la fois responsable et sous-traitant : utilisez ce modèle avec son hébergeur et avec chaque sous-traitant ultérieur indiqué ci-dessous.",
    partiesTitle: "Parties",
    controller: "Responsable",
    processor: "Sous-traitant",
    processorPlaceholder: "[nom, adresse et identifiant du sous-traitant]",
    lawTitle: "Loi applicable",
    law: (lawName) => `${lawName}.`,
    subjectTitle: "Objet et durée",
    subjectText:
      "Traitement des données personnelles nécessaire à l’exploitation du système de gestion du laboratoire, pendant la durée du contrat de service et jusqu’à la remise ou la destruction des données.",
    natureTitle: "Nature et finalité",
    natureText:
      "Conserver, organiser, consulter, transmettre par e-mail et générer des documents (dossiers d’étalonnage, certificats, devis, ordres de travail, documents de facturation et portail client).",
    dataTitle: "Types de données",
    dataItems: [
      "Coordonnées des personnes des clients : nom, e-mail, téléphone et poste.",
      "Comptes du portail client : e-mail, nom et événements de connexion.",
      "Comptes du personnel du laboratoire : nom, e-mail, signature et compétences.",
      "Noms figurant dans les dossiers techniques, les certificats et la piste d’audit.",
    ],
    subjectsTitle: "Personnes concernées",
    subjectsItems: [
      "Contacts des clients du laboratoire.",
      "Utilisateurs du portail client.",
      "Personnel du laboratoire.",
    ],
    obligationsTitle: "Obligations du sous-traitant",
    obligationsItems: [
      "Traiter les données uniquement selon les instructions documentées du responsable.",
      "Veiller à ce que les personnes autorisées à traiter les données soient tenues à la confidentialité.",
      "Maintenir des mesures de sécurité techniques et organisationnelles adaptées au risque.",
      "Faire appel à des sous-traitants ultérieurs seulement avec l’autorisation du responsable et aux mêmes obligations que le présent accord.",
      "Aider le responsable à répondre aux demandes des personnes concernées.",
      "Aider le responsable en matière de sécurité, de notification des violations et d’analyses d’impact relatives à la protection des données.",
      "Aviser le responsable sans délai indu de toute violation de données personnelles.",
      "À la fin du service, remettre ou détruire les données, sauf si la loi exige de les conserver.",
      "Fournir l’information nécessaire pour démontrer la conformité et permettre les audits.",
    ],
    subprocessorsTitle: "Annexe 1 : sous-traitants ultérieurs",
    retentionTitle: "Annexe 2 : durées de conservation",
    retentionIntro:
      "Durées configurées par le laboratoire à la date de ce document. Les dossiers réglementés ne sont jamais détruits avant leur durée minimale.",
    transfersTitle: "Transferts hors de l’Union européenne",
    transfersText:
      "[Décrivez le mécanisme de transfert si un sous-traitant ultérieur se trouve hors de l’Union européenne ou du pays du laboratoire.]",
    contactTitle:
      "Délégué à la protection des données ou contact « données personnelles »",
    signaturesTitle: "Signatures",
    signatureName: "Nom et titre",
    signatureDate: "Date",
  },
  subprocessors: {
    title: "Sous-traitants ultérieurs",
    intro:
      "Services qui traitent des données personnelles dans cette installation, selon la configuration actuelle du serveur et les intégrations actives du laboratoire.",
    empty: "Aucun service tiers n’est configuré.",
    service: "Service",
    purpose: "Finalité",
    provider: "Fournisseur",
    location: "Adresse",
    hosting: "Hébergement",
    selfHosted: "Hébergé en interne (aucun tiers)",
    thirdParty: "Tiers",
    purposes: {
      object_storage: "Stockage des fichiers et des PDF",
      email: "Envoi des e-mails",
      pdf_rendering: "Génération des PDF",
      erp: "Intégration au ERP",
    },
    notListed:
      "L’hébergeur du serveur et de la base de données n’apparaît pas dans la configuration : ajoutez-le.",
  },
  retention: {
    recordClass: "Type de dossier",
    period: "Durée",
    minimum: "Minimum",
    basis: "Fondement",
    years: (count) => (count <= 1 ? `${count} an` : `${count} ans`),
    none: "—",
    classes: {
      calibration_records: "Dossiers d’étalonnage et certificats",
      raw_data: "Données brutes",
      billing_documents: "Documents de facturation et fiscaux",
      quotes: "Devis",
      service_orders: "Ordres de travail",
      customer_contacts: "Contacts des clients",
      audit_trail: "Piste d’audit",
      portal_accounts: "Comptes du portail",
      communications: "E-mails et notifications",
    },
    bases: {
      legal_minimum: "Durée légale",
      accreditation: "Accréditation",
      lab_policy: "Politique du laboratoire",
      storage_limitation: "Limitation de la conservation",
    },
  },
  officer: {
    name: "Nom",
    title: "Titre",
    email: "E-mail",
    phone: "Téléphone",
  },
  noticeTemplate: (input) =>
    [
      `Politique de confidentialité de ${input.labName}`,
      "",
      `Qui traite vos données : ${input.labName}, ${input.address}.`,
      "",
      "Données que nous traitons : nom, e-mail, téléphone et poste des contacts de nos clients, ainsi que les données de connexion au portail client.",
      "",
      "Pourquoi nous les utilisons : réaliser les étalonnages demandés, émettre les certificats, devis, ordres de travail et documents de facturation, exploiter le portail client et respecter nos obligations légales et d’accréditation.",
      "",
      input.marketingOptIn
        ? "Messages commerciaux : nous les envoyons seulement avec votre consentement, que vous pouvez retirer à tout moment."
        : "Messages commerciaux : vous pouvez vous y opposer à tout moment, par le lien inclus dans chaque message ou par le contact ci-dessous.",
      "",
      "Durée de conservation : selon les durées de conservation du laboratoire. Les certificats, les documents fiscaux et la piste d’audit sont conservés aussi longtemps que la loi et l’accréditation l’exigent.",
      "",
      "Avec qui nous les communiquons : les fournisseurs qui hébergent le système et envoient les e-mails, et le ERP que nous utilisons, toujours sous contrat.",
      "",
      `Vos droits : accès, rectification, effacement, portabilité et opposition. Contact : ${input.contact}.`,
      "",
      `Loi applicable : ${input.lawName}. Vous pouvez aussi introduire une réclamation auprès de ${input.authority}.`,
    ].join("\n"),
  dataExport: {
    title: "Données personnelles",
    intro:
      "Copie des données personnelles que le laboratoire détient sur la personne concernée ci-dessous, à la date indiquée.",
    laboratory: "Laboratoire",
    subject: "Personne concernée",
    generatedAt: "Généré le",
    sections: {
      contact: "Contact",
      consent: "Consentement aux messages commerciaux",
      portalAccess: "Accès au portail",
      invitations: "Invitations au portail",
      serviceOrders: "Ordres de travail",
      requests: "Demandes de la personne concernée",
    },
    none: "Aucun dossier.",
    keptTitle: "Dossiers conservés",
    keptIntro:
      "Ces dossiers ne sont pas supprimés par une demande d’effacement, pour le motif indiqué :",
    keptReasons: {
      legal_hold: "Gel juridique actif",
      issued_certificates: "Les certificats émis sont des dossiers réglementés",
      issued_billing_documents:
        "Les documents de facturation émis ont une durée légale",
      audit_trail: "La piste d’audit n’est jamais modifiée",
      service_order_record:
        "L’ordre de travail fait partie du dossier technique",
      other_laboratories:
        "Le compte du portail est aussi utilisé par un autre laboratoire",
    },
  },
};
