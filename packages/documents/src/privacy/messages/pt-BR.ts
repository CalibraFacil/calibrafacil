import type { PrivacyDocumentMessages } from "./types.js";

export const ptBR: PrivacyDocumentMessages = {
  templateBanner:
    "Modelo. Não é aconselhamento jurídico: revise com um advogado antes de assinar ou publicar.",
  generatedOn: (date) => `Gerado em ${date}`,
  notProvided: "[preencher]",
  dpa: {
    title: "Acordo de tratamento de dados pessoais (modelo)",
    intro:
      "Este acordo descreve como o operador trata dados pessoais em nome do controlador ao prestar o serviço do sistema de gestão do laboratório.",
    selfHostedNote:
      "Se o laboratório roda o sistema na própria infraestrutura, ele é o controlador e o operador ao mesmo tempo: use este modelo com o provedor de hospedagem e com cada suboperador listado abaixo.",
    partiesTitle: "Partes",
    controller: "Controlador",
    processor: "Operador",
    processorPlaceholder: "[nome, endereço e identificação do operador]",
    lawTitle: "Lei aplicável",
    law: (lawName) => `Este acordo segue ${lawName}.`,
    subjectTitle: "Objeto e duração",
    subjectText:
      "Tratamento de dados pessoais necessário para operar o sistema de gestão do laboratório, enquanto durar o contrato de serviço e até a devolução ou eliminação dos dados.",
    natureTitle: "Natureza e finalidade",
    natureText:
      "Armazenar, organizar, consultar, transmitir por e-mail e gerar documentos (registros de calibração, certificados, orçamentos, ordens de serviço, documentos de cobrança e o portal do cliente).",
    dataTitle: "Tipos de dados",
    dataItems: [
      "Dados de contato de pessoas dos clientes: nome, e-mail, telefone e cargo.",
      "Contas do portal do cliente: e-mail, nome e eventos de acesso.",
      "Contas da equipe do laboratório: nome, e-mail, assinatura e competências.",
      "Nomes em registros técnicos, certificados e na trilha de auditoria.",
    ],
    subjectsTitle: "Titulares",
    subjectsItems: [
      "Contatos dos clientes do laboratório.",
      "Usuários do portal do cliente.",
      "Equipe do laboratório.",
    ],
    obligationsTitle: "Obrigações do operador",
    obligationsItems: [
      "Tratar os dados apenas segundo as instruções documentadas do controlador.",
      "Garantir que as pessoas autorizadas a tratar os dados têm dever de confidencialidade.",
      "Manter medidas de segurança técnicas e organizacionais adequadas ao risco.",
      "Contratar suboperadores apenas com autorização do controlador e com as mesmas obrigações deste acordo.",
      "Ajudar o controlador a atender os pedidos dos titulares.",
      "Ajudar o controlador com a segurança, a comunicação de incidentes e os relatórios de impacto.",
      "Comunicar ao controlador, sem demora injustificada, qualquer incidente com os dados.",
      "Ao fim do serviço, devolver ou eliminar os dados, salvo quando a lei exigir guardá-los.",
      "Disponibilizar as informações necessárias para demonstrar o cumprimento e permitir auditorias.",
    ],
    subprocessorsTitle: "Anexo 1: suboperadores",
    retentionTitle: "Anexo 2: prazos de guarda",
    retentionIntro:
      "Prazos configurados no laboratório na data deste documento. Registros regulados não são apagados antes do prazo mínimo.",
    transfersTitle: "Transferência internacional",
    transfersText:
      "[Descreva o mecanismo de transferência se algum suboperador estiver fora do país ou da região do laboratório.]",
    contactTitle: "Contato de privacidade",
    signaturesTitle: "Assinaturas",
    signatureName: "Nome e cargo",
    signatureDate: "Data",
  },
  subprocessors: {
    title: "Suboperadores",
    intro:
      "Serviços que tratam dados pessoais nesta instalação, conforme a configuração atual do servidor e as integrações ativas do laboratório.",
    empty: "Nenhum serviço de terceiros configurado.",
    service: "Serviço",
    purpose: "Finalidade",
    provider: "Fornecedor",
    location: "Endereço",
    hosting: "Hospedagem",
    selfHosted: "Própria (sem terceiro)",
    thirdParty: "Terceiro",
    purposes: {
      object_storage: "Armazenamento de arquivos e PDFs",
      email: "Envio de e-mails",
      pdf_rendering: "Geração de PDFs",
      erp: "Integração com o ERP",
    },
    notListed:
      "O provedor de hospedagem do servidor e do banco de dados não aparece na configuração: acrescente-o.",
  },
  retention: {
    recordClass: "Tipo de registro",
    period: "Prazo",
    minimum: "Mínimo",
    basis: "Base",
    years: (count) => (count === 1 ? "1 ano" : `${count} anos`),
    none: "—",
    classes: {
      calibration_records: "Registros de calibração e certificados",
      raw_data: "Dados brutos",
      billing_documents: "Documentos de cobrança e fiscais",
      quotes: "Orçamentos",
      service_orders: "Ordens de serviço",
      customer_contacts: "Contatos dos clientes",
      audit_trail: "Trilha de auditoria",
      portal_accounts: "Contas do portal",
      communications: "E-mails e notificações",
    },
    bases: {
      legal_minimum: "Prazo legal",
      accreditation: "Acreditação",
      lab_policy: "Política do laboratório",
      storage_limitation: "Limitação da guarda",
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
      `Quem trata seus dados: ${input.labName}, ${input.address}.`,
      "",
      "Dados que tratamos: nome, e-mail, telefone e cargo das pessoas de contato dos nossos clientes, e os dados de acesso ao portal do cliente.",
      "",
      "Para que usamos: executar os serviços de calibração contratados, emitir certificados, orçamentos, ordens de serviço e documentos de cobrança, manter o portal do cliente e cumprir obrigações legais e de acreditação.",
      "",
      input.marketingOptIn
        ? "Comunicações comerciais: só enviamos com o seu consentimento, que você pode retirar a qualquer momento."
        : "Comunicações comerciais: você pode se opor a qualquer momento, pelo link em cada mensagem ou pelo contato abaixo.",
      "",
      "Por quanto tempo: pelos prazos de guarda do laboratório. Certificados, documentos fiscais e a trilha de auditoria são mantidos pelo prazo que a lei e a acreditação exigem.",
      "",
      "Com quem compartilhamos: com os fornecedores que hospedam o sistema e enviam e-mails, e com o ERP que usamos, sempre sob contrato.",
      "",
      `Seus direitos: acesso, correção, eliminação, portabilidade e oposição. Fale com: ${input.contact}.`,
      "",
      `Lei aplicável: ${input.lawName}. Você também pode recorrer a ${input.authority}.`,
    ].join("\n"),
  dataExport: {
    title: "Dados pessoais",
    intro:
      "Cópia dos dados pessoais que o laboratório guarda sobre o titular abaixo, na data indicada.",
    laboratory: "Laboratório",
    subject: "Titular",
    generatedAt: "Gerado em",
    sections: {
      contact: "Contato",
      consent: "Consentimento para comunicações comerciais",
      portalAccess: "Acessos ao portal",
      invitations: "Convites do portal",
      serviceOrders: "Ordens de serviço",
      requests: "Pedidos do titular",
    },
    none: "Nenhum registro.",
    keptTitle: "Registros mantidos",
    keptIntro:
      "Estes registros não são apagados num pedido de eliminação, pelo motivo indicado:",
    keptReasons: {
      legal_hold: "Retenção legal ativa",
      issued_certificates: "Certificados emitidos são registros regulados",
      issued_billing_documents:
        "Documentos de cobrança emitidos têm prazo legal",
      audit_trail: "A trilha de auditoria não é alterada",
      service_order_record: "A ordem de serviço é parte do registro técnico",
      other_laboratories:
        "A conta do portal também é usada por outro laboratório",
    },
  },
};
