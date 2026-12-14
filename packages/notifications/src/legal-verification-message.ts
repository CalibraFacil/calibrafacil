export function buildLegalVerificationMessage(params: {
  assetIdentifier: string;
  dueDate: string;
  daysRemaining: number;
  operationalizedByDelegate: boolean;
  regulationReference: string | null;
}): string {
  const { assetIdentifier, dueDate, daysRemaining, regulationReference } =
    params;
  const reference = regulationReference
    ? ` Regulamento: ${regulationReference}.`
    : "";

  if (params.operationalizedByDelegate) {
    return (
      `O instrumento ${assetIdentifier} está sob regime de metrologia legal e ` +
      `tem verificação metrológica prevista para cerca de ${dueDate} ` +
      `(aproximadamente ${daysRemaining} dias). A cadência é operacionalizada ` +
      `pelo Ipem — a data é indicativa, não é um prazo nacional fixo. ` +
      `Acompanhe o cronograma do órgão delegado.${reference}`
    );
  }

  return (
    `O instrumento ${assetIdentifier} está sob regime de metrologia legal e ` +
    `tem verificação metrológica vencendo em ${daysRemaining} dias (${dueDate}). ` +
    `A periodicidade é fixada por regulamento (Inmetro/RBMLQ-I), não é definida ` +
    `pelo laboratório nem pelo cliente.${reference}`
  );
}
