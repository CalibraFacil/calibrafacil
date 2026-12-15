import type { PrivacyDocumentMessages } from "./types.js";

export const ptPT: PrivacyDocumentMessages = {
  templateBanner:
    "Modelo. Não constitui aconselhamento jurídico: peça a um advogado que o reveja antes de o assinar ou publicar.",
  generatedOn: (date) => `Gerado em ${date}`,
  notProvided: "[preencher]",
  dpa: {
    title: "Acordo de tratamento de dados pessoais (modelo)",
    intro:
      "Este acordo descreve a forma como o subcontratante trata dados pessoais por conta do responsável pelo tratamento ao prestar o sistema de gestão do laboratório.",
    selfHostedNote:
      "Se o laboratório executa o sistema na sua própria infraestrutura, é simultaneamente responsável e subcontratante: use este modelo com o fornecedor de alojamento e com cada subcontratante ulterior indicado abaixo.",
    partiesTitle: "Partes",
    controller: "Responsável pelo tratamento",
    processor: "Subcontratante",
    processorPlaceholder: "[nome, morada e identificação do subcontratante]",
    lawTitle: "Lei aplicável",
    law: (lawName) => `${lawName}.`,
    subjectTitle: "Objeto e duração",
    subjectText:
      "Tratamento de dados pessoais necessário para operar o sistema de gestão do laboratório, durante a vigência do contrato de serviço e até à devolução ou apagamento dos dados.",
    natureTitle: "Natureza e finalidade",
    natureText:
      "Conservar, organizar, consultar, enviar por e-mail e gerar documentos (registos de calibração, certificados, orçamentos, ordens de serviço, documentos de cobrança e o portal do cliente).",
    dataTitle: "Tipos de dados",
    dataItems: [
      "Dados de contacto de pessoas dos clientes: nome, e-mail, telefone e cargo.",
      "Contas do portal do cliente: e-mail, nome e eventos de acesso.",
      "Contas da equipa do laboratório: nome, e-mail, assinatura e competências.",
      "Nomes em registos técnicos, certificados e na pista de auditoria.",
    ],
    subjectsTitle: "Titulares dos dados",
    subjectsItems: [
      "Contactos dos clientes do laboratório.",
      "Utilizadores do portal do cliente.",
      "Equipa do laboratório.",
    ],
    obligationsTitle: "Obrigações do subcontratante",
    obligationsItems: [
      "Tratar os dados apenas mediante instruções documentadas do responsável pelo tratamento.",
      "Garantir que as pessoas autorizadas a tratar os dados assumiram um compromisso de confidencialidade.",
      "Manter medidas de segurança técnicas e organizativas adequadas ao risco.",
      "Recorrer a subcontratantes ulteriores apenas com autorização do responsável e com as mesmas obrigações deste acordo.",
      "Ajudar o responsável a responder aos pedidos dos titulares.",
      "Ajudar o responsável na segurança, na notificação de violações e nas avaliações de impacto.",
      "Notificar o responsável, sem demora injustificada, de qualquer violação de dados pessoais.",
      "No fim do serviço, devolver ou apagar os dados, salvo se a lei exigir a sua conservação.",
      "Disponibilizar as informações necessárias para demonstrar o cumprimento e permitir auditorias.",
    ],
    subprocessorsTitle: "Anexo 1: subcontratantes ulteriores",
    retentionTitle: "Anexo 2: prazos de conservação",
    retentionIntro:
      "Prazos configurados pelo laboratório na data deste documento. Os registos regulamentados nunca são apagados antes do prazo mínimo.",
    transfersTitle: "Transferências internacionais",
    transfersText:
      "[Descreva o mecanismo de transferência se algum subcontratante ulterior estiver fora da União Europeia ou do país do laboratório.]",
    contactTitle: "Contacto de privacidade",
    signaturesTitle: "Assinaturas",
    signatureName: "Nome e cargo",
    signatureDate: "Data",
  },
  subprocessors: {
    title: "Subcontratantes ulteriores",
    intro:
      "Serviços que tratam dados pessoais nesta instalação, de acordo com a configuração atual do servidor e as integrações ativas do laboratório.",
    empty: "Nenhum serviço de terceiros configurado.",
    service: "Serviço",
    purpose: "Finalidade",
    provider: "Fornecedor",
    location: "Endereço",
    hosting: "Alojamento",
    selfHosted: "Próprio (sem terceiros)",
    thirdParty: "Terceiro",
    purposes: {
      object_storage: "Armazenamento de ficheiros e PDF",
      email: "Envio de e-mails",
      pdf_rendering: "Geração de PDF",
      erp: "Integração com o ERP",
    },
    notListed:
      "O fornecedor que aloja o servidor e a base de dados não aparece na configuração: acrescente-o.",
  },
  retention: {
    recordClass: "Tipo de registo",
    period: "Prazo",
    minimum: "Mínimo",
    basis: "Fundamento",
    years: (count) => (count === 1 ? "1 ano" : `${count} anos`),
    none: "—",
    classes: {
      calibration_records: "Registos de calibração e certificados",
      raw_data: "Dados brutos",
      billing_documents: "Documentos de cobrança e fiscais",
      quotes: "Orçamentos",
      service_orders: "Ordens de serviço",
      customer_contacts: "Contactos dos clientes",
      audit_trail: "Pista de auditoria",
      portal_accounts: "Contas do portal",
      communications: "E-mails e notificações",
    },
    bases: {
      legal_minimum: "Prazo legal",
      accreditation: "Acreditação",
      lab_policy: "Política do laboratório",
      storage_limitation: "Limitação da conservação",
    },
  },
  officer: {
    name: "Nome",
    title: "Cargo",
    email: "E-mail",
    phone: "Telefone",
  },
  noticeTemplate: (input) =>
    [
      `Aviso de privacidade de ${input.labName}`,
      "",
      `Responsável pelo tratamento dos seus dados: ${input.labName}, ${input.address}.`,
      "",
      "Dados que tratamos: nome, e-mail, telefone e cargo das pessoas de contacto dos nossos clientes, e os dados de acesso ao portal do cliente.",
      "",
      "Para que os usamos: executar os serviços de calibração contratados, emitir certificados, orçamentos, ordens de serviço e documentos de cobrança, manter o portal do cliente e cumprir obrigações legais e de acreditação.",
      "",
      input.marketingOptIn
        ? "Comunicações comerciais: só as enviamos com o seu consentimento, que pode retirar a qualquer momento."
        : "Comunicações comerciais: pode opor-se a qualquer momento, através da ligação em cada mensagem ou do contacto abaixo.",
      "",
      "Durante quanto tempo: pelos prazos de conservação do laboratório. Os certificados, os documentos fiscais e a pista de auditoria são conservados pelo prazo que a lei e a acreditação exigem.",
      "",
      "Com quem partilhamos: com os fornecedores que alojam o sistema e enviam e-mails, e com o ERP que utilizamos, sempre ao abrigo de contrato.",
      "",
      `Os seus direitos: acesso, retificação, apagamento, portabilidade e oposição. Contacto: ${input.contact}.`,
      "",
      `Lei aplicável: ${input.lawName}. Pode também apresentar reclamação junto de ${input.authority}.`,
    ].join("\n"),
  dataExport: {
    title: "Dados pessoais",
    intro:
      "Cópia dos dados pessoais que o laboratório conserva sobre o titular indicado abaixo, na data indicada.",
    laboratory: "Laboratório",
    subject: "Titular",
    generatedAt: "Gerado em",
    sections: {
      contact: "Contacto",
      consent: "Consentimento para comunicações comerciais",
      portalAccess: "Acessos ao portal",
      invitations: "Convites do portal",
      serviceOrders: "Ordens de serviço",
      requests: "Pedidos do titular",
    },
    none: "Nenhum registo.",
    keptTitle: "Registos mantidos",
    keptIntro:
      "Estes registos não são apagados por um pedido de apagamento, pelo motivo indicado:",
    keptReasons: {
      legal_hold: "Retenção legal ativa",
      issued_certificates:
        "Os certificados emitidos são registos regulamentados",
      issued_billing_documents:
        "Os documentos de cobrança emitidos têm prazo legal",
      audit_trail: "A pista de auditoria nunca é alterada",
      service_order_record: "A ordem de serviço faz parte do registo técnico",
      other_laboratories:
        "A conta do portal também é usada por outro laboratório",
    },
  },
};
