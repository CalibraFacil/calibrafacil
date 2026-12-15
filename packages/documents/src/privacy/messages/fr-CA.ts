import type { PrivacyDocumentMessages } from "./types.js";

export const frCA: PrivacyDocumentMessages = {
  templateBanner:
    "Modèle. Ceci n’est pas un avis juridique : faites-le réviser par un avocat avant de le signer ou de le publier.",
  generatedOn: (date) => `Généré le ${date}`,
  notProvided: "[à remplir]",
  dpa: {
    title: "Entente de traitement des renseignements personnels (modèle)",
    intro:
      "Cette entente décrit comment le sous-traitant traite des renseignements personnels pour le compte du responsable lorsqu’il fournit le système de gestion du laboratoire.",
    selfHostedNote:
      "Si le laboratoire exploite le système sur sa propre infrastructure, il est à la fois responsable et sous-traitant : utilisez ce modèle avec son hébergeur et avec chaque sous-traitant ultérieur indiqué ci-dessous.",
    partiesTitle: "Parties",
    controller: "Responsable",
    processor: "Sous-traitant",
    processorPlaceholder: "[nom, adresse et identifiant du sous-traitant]",
    lawTitle: "Loi applicable",
    law: (lawName) => `${lawName}.`,
    subjectTitle: "Objet et durée",
    subjectText:
      "Traitement des renseignements personnels nécessaire à l’exploitation du système de gestion du laboratoire, pendant la durée de l’entente de service et jusqu’à la remise ou la destruction des renseignements.",
    natureTitle: "Nature et finalité",
    natureText:
      "Conserver, organiser, consulter, transmettre par courriel et générer des documents (dossiers d’étalonnage, certificats, soumissions, bons de travail, documents de facturation et portail client).",
    dataTitle: "Types de renseignements",
    dataItems: [
      "Coordonnées des personnes des clients : nom, courriel, téléphone et poste.",
      "Comptes du portail client : courriel, nom et événements de connexion.",
      "Comptes du personnel du laboratoire : nom, courriel, signature et compétences.",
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
      "Traiter les renseignements uniquement selon les instructions documentées du responsable.",
      "Veiller à ce que les personnes autorisées à traiter les renseignements soient tenues à la confidentialité.",
      "Maintenir des mesures de sécurité techniques et organisationnelles adaptées au risque.",
      "Faire appel à des sous-traitants ultérieurs seulement avec l’autorisation du responsable et aux mêmes obligations que la présente entente.",
      "Aider le responsable à répondre aux demandes des personnes concernées.",
      "Aider le responsable en matière de sécurité, de déclaration d’incidents et d’évaluations des facteurs relatifs à la vie privée.",
      "Aviser le responsable sans délai indu de tout incident de confidentialité.",
      "À la fin du service, remettre ou détruire les renseignements, sauf si la loi exige de les conserver.",
      "Fournir l’information nécessaire pour démontrer la conformité et permettre les audits.",
    ],
    subprocessorsTitle: "Annexe 1 : sous-traitants ultérieurs",
    retentionTitle: "Annexe 2 : durées de conservation",
    retentionIntro:
      "Durées configurées par le laboratoire à la date de ce document. Les dossiers réglementés ne sont jamais détruits avant leur durée minimale.",
    transfersTitle: "Communication à l’extérieur",
    transfersText:
      "[Décrivez le mécanisme de communication si un sous-traitant ultérieur se trouve hors du pays ou de la province du laboratoire.]",
    contactTitle: "Responsable de la protection des renseignements personnels",
    signaturesTitle: "Signatures",
    signatureName: "Nom et titre",
    signatureDate: "Date",
  },
  subprocessors: {
    title: "Sous-traitants ultérieurs",
    intro:
      "Services qui traitent des renseignements personnels dans cette installation, selon la configuration actuelle du serveur et les intégrations actives du laboratoire.",
    empty: "Aucun service tiers n’est configuré.",
    service: "Service",
    purpose: "Finalité",
    provider: "Fournisseur",
    location: "Adresse",
    hosting: "Hébergement",
    selfHosted: "Interne (aucun tiers)",
    thirdParty: "Tiers",
    purposes: {
      object_storage: "Stockage des fichiers et des PDF",
      email: "Envoi des courriels",
      pdf_rendering: "Génération des PDF",
      erp: "Intégration au PGI",
    },
    notListed:
      "L’hébergeur du serveur et de la base de données n’apparaît pas dans la configuration : ajoutez-le.",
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
      quotes: "Soumissions",
      service_orders: "Bons de travail",
      customer_contacts: "Contacts des clients",
      audit_trail: "Piste d’audit",
      portal_accounts: "Comptes du portail",
      communications: "Courriels et notifications",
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
    email: "Courriel",
    phone: "Téléphone",
  },
  noticeTemplate: (input) =>
    [
      `Politique de confidentialité de ${input.labName}`,
      "",
      `Qui traite vos renseignements : ${input.labName}, ${input.address}.`,
      "",
      "Renseignements que nous traitons : nom, courriel, téléphone et poste des personnes-ressources de nos clients, ainsi que les données de connexion au portail client.",
      "",
      "Pourquoi nous les utilisons : réaliser les étalonnages demandés, émettre les certificats, soumissions, bons de travail et documents de facturation, exploiter le portail client et respecter nos obligations légales et d’accréditation.",
      "",
      input.marketingOptIn
        ? "Messages commerciaux : nous les envoyons seulement avec votre consentement, que vous pouvez retirer en tout temps."
        : "Messages commerciaux : vous pouvez vous y opposer en tout temps, par le lien inclus dans chaque message ou par la personne-ressource ci-dessous.",
      "",
      "Durée de conservation : selon les durées de conservation du laboratoire. Les certificats, les documents fiscaux et la piste d’audit sont conservés aussi longtemps que la loi et l’accréditation l’exigent.",
      "",
      "Avec qui nous les communiquons : les fournisseurs qui hébergent le système et envoient les courriels, et le PGI que nous utilisons, toujours sous contrat.",
      "",
      `Vos droits : accès, rectification, retrait, portabilité et opposition. Personne responsable : ${input.contact}.`,
      "",
      `Loi applicable : ${input.lawName}. Vous pouvez aussi vous adresser à ${input.authority}.`,
    ].join("\n"),
  dataExport: {
    title: "Renseignements personnels",
    intro:
      "Copie des renseignements personnels que le laboratoire détient sur la personne concernée ci-dessous, à la date indiquée.",
    laboratory: "Laboratoire",
    subject: "Personne concernée",
    generatedAt: "Généré le",
    sections: {
      contact: "Contact",
      consent: "Consentement aux messages commerciaux",
      portalAccess: "Accès au portail",
      invitations: "Invitations au portail",
      serviceOrders: "Bons de travail",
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
        "Le bon de travail fait partie du dossier technique",
      other_laboratories:
        "Le compte du portail est aussi utilisé par un autre laboratoire",
    },
  },
};
