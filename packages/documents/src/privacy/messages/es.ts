import type { PrivacyDocumentMessages } from "./types.js";

export const es: PrivacyDocumentMessages = {
  templateBanner:
    "Modelo. No es asesoría legal: hágalo revisar por un abogado antes de firmarlo o publicarlo.",
  generatedOn: (date) => `Generado el ${date}`,
  notProvided: "[completar]",
  dpa: {
    title: "Acuerdo de tratamiento de datos personales (modelo)",
    intro:
      "Este acuerdo describe cómo el encargado trata datos personales por cuenta del responsable al prestar el sistema de gestión del laboratorio.",
    selfHostedNote:
      "Si el laboratorio opera el sistema en su propia infraestructura, es responsable y encargado a la vez: use este modelo con su proveedor de alojamiento y con cada subencargado indicado abajo.",
    partiesTitle: "Partes",
    controller: "Responsable",
    processor: "Encargado",
    processorPlaceholder: "[nombre, domicilio e identificación del encargado]",
    lawTitle: "Ley aplicable",
    law: (lawName) => `${lawName}.`,
    subjectTitle: "Objeto y duración",
    subjectText:
      "Tratamiento de datos personales necesario para operar el sistema de gestión del laboratorio, mientras dure el contrato de servicio y hasta la devolución o supresión de los datos.",
    natureTitle: "Naturaleza y finalidad",
    natureText:
      "Almacenar, organizar, consultar, enviar por correo y generar documentos (registros de calibración, certificados, cotizaciones, órdenes de servicio, documentos de cobro y el portal del cliente).",
    dataTitle: "Tipos de datos",
    dataItems: [
      "Datos de contacto de personas de los clientes: nombre, correo, teléfono y cargo.",
      "Cuentas del portal del cliente: correo, nombre y eventos de acceso.",
      "Cuentas del personal del laboratorio: nombre, correo, firma y competencias.",
      "Nombres en registros técnicos, certificados y en la pista de auditoría.",
    ],
    subjectsTitle: "Titulares",
    subjectsItems: [
      "Contactos de los clientes del laboratorio.",
      "Usuarios del portal del cliente.",
      "Personal del laboratorio.",
    ],
    obligationsTitle: "Obligaciones del encargado",
    obligationsItems: [
      "Tratar los datos solo según las instrucciones documentadas del responsable.",
      "Garantizar que las personas autorizadas a tratar los datos tengan deber de confidencialidad.",
      "Mantener medidas de seguridad técnicas y organizativas adecuadas al riesgo.",
      "Contratar subencargados solo con autorización del responsable y con las mismas obligaciones de este acuerdo.",
      "Ayudar al responsable a atender las solicitudes de los titulares.",
      "Ayudar al responsable con la seguridad, la notificación de vulneraciones y las evaluaciones de impacto.",
      "Comunicar al responsable, sin demora indebida, cualquier vulneración de los datos.",
      "Al terminar el servicio, devolver o suprimir los datos, salvo que la ley exija conservarlos.",
      "Poner a disposición la información necesaria para demostrar el cumplimiento y permitir auditorías.",
    ],
    subprocessorsTitle: "Anexo 1: subencargados",
    retentionTitle: "Anexo 2: plazos de conservación",
    retentionIntro:
      "Plazos configurados por el laboratorio en la fecha de este documento. Los registros regulados nunca se suprimen antes de su plazo mínimo.",
    transfersTitle: "Transferencias internacionales",
    transfersText:
      "[Describa el mecanismo de transferencia si algún subencargado está fuera del país o de la región del laboratorio.]",
    contactTitle: "Contacto de privacidad",
    signaturesTitle: "Firmas",
    signatureName: "Nombre y cargo",
    signatureDate: "Fecha",
  },
  subprocessors: {
    title: "Subencargados",
    intro:
      "Servicios que tratan datos personales en esta instalación, según la configuración actual del servidor y las integraciones activas del laboratorio.",
    empty: "No hay servicios de terceros configurados.",
    service: "Servicio",
    purpose: "Finalidad",
    provider: "Proveedor",
    location: "Dirección",
    hosting: "Alojamiento",
    selfHosted: "Propio (sin tercero)",
    thirdParty: "Tercero",
    purposes: {
      object_storage: "Almacenamiento de archivos y PDF",
      email: "Envío de correos",
      pdf_rendering: "Generación de PDF",
      erp: "Integración con el ERP",
    },
    notListed:
      "El proveedor que aloja el servidor y la base de datos no aparece en la configuración: agréguelo.",
  },
  retention: {
    recordClass: "Tipo de registro",
    period: "Plazo",
    minimum: "Mínimo",
    basis: "Base",
    years: (count) => (count === 1 ? "1 año" : `${count} años`),
    none: "—",
    classes: {
      calibration_records: "Registros de calibración y certificados",
      raw_data: "Datos brutos",
      billing_documents: "Documentos de cobro y fiscales",
      quotes: "Cotizaciones",
      service_orders: "Órdenes de servicio",
      customer_contacts: "Contactos de los clientes",
      audit_trail: "Pista de auditoría",
      portal_accounts: "Cuentas del portal",
      communications: "Correos y notificaciones",
    },
    bases: {
      legal_minimum: "Plazo legal",
      accreditation: "Acreditación",
      lab_policy: "Política del laboratorio",
      storage_limitation: "Limitación de la conservación",
    },
  },
  officer: {
    name: "Nombre",
    title: "Cargo",
    email: "Correo",
    phone: "Teléfono",
  },
  noticeTemplate: (input) =>
    [
      `Aviso de privacidad de ${input.labName}`,
      "",
      `Responsable del tratamiento de sus datos: ${input.labName}, con domicilio en ${input.address}.`,
      "",
      "Datos que tratamos: nombre, correo electrónico, teléfono y cargo de las personas de contacto de nuestros clientes, y los datos de acceso al portal del cliente.",
      "",
      "Finalidades necesarias: prestar los servicios de calibración contratados, emitir certificados, cotizaciones, órdenes de servicio y documentos de cobro, operar el portal del cliente y cumplir obligaciones legales y de acreditación.",
      "",
      input.marketingOptIn
        ? "Finalidad voluntaria: enviarle comunicaciones comerciales, solo con su consentimiento, que puede revocar en cualquier momento."
        : "Finalidad voluntaria: enviarle comunicaciones comerciales; puede oponerse en cualquier momento con el enlace de cada mensaje o con el contacto indicado abajo.",
      "",
      "Conservación: durante los plazos de conservación del laboratorio. Los certificados, los documentos fiscales y la pista de auditoría se conservan el tiempo que exigen la ley y la acreditación.",
      "",
      "Transferencias: a los proveedores que alojan el sistema y envían correos, y al ERP que utilizamos, siempre bajo contrato.",
      "",
      `Sus derechos de acceso, rectificación, cancelación y oposición, y la revocación del consentimiento: escriba a ${input.contact}.`,
      "",
      `Ley aplicable: ${input.lawName}. También puede acudir a ${input.authority}.`,
    ].join("\n"),
  dataExport: {
    title: "Datos personales",
    intro:
      "Copia de los datos personales que el laboratorio conserva sobre el titular indicado, en la fecha señalada.",
    laboratory: "Laboratorio",
    subject: "Titular",
    generatedAt: "Generado el",
    sections: {
      contact: "Contacto",
      consent: "Consentimiento para comunicaciones comerciales",
      portalAccess: "Accesos al portal",
      invitations: "Invitaciones al portal",
      serviceOrders: "Órdenes de servicio",
      requests: "Solicitudes del titular",
    },
    none: "Sin registros.",
    keptTitle: "Registros conservados",
    keptIntro:
      "Estos registros no se suprimen con una solicitud de supresión, por el motivo indicado:",
    keptReasons: {
      legal_hold: "Bloqueo legal activo",
      issued_certificates: "Los certificados emitidos son registros regulados",
      issued_billing_documents:
        "Los documentos de cobro emitidos tienen plazo legal",
      audit_trail: "La pista de auditoría nunca se modifica",
      service_order_record:
        "La orden de servicio forma parte del registro técnico",
      other_laboratories:
        "La cuenta del portal también la usa otro laboratorio",
    },
  },
};
