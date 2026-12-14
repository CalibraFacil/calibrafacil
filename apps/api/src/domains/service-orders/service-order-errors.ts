import { invalid, notFound } from "../../lib/domain-errors";

export function serviceOrderNotFound() {
  return notFound("service_order_not_found", "OS nao encontrada");
}

export function serviceOrderInvalidTransition() {
  return invalid(
    "service_order_invalid_transition",
    "Transicao de status invalida",
  );
}

export function serviceOrderTechnicianRefused() {
  return invalid(
    "technician_not_found",
    "Tecnico nao encontrado ou sem permissao",
  );
}

export function serviceOrderSourceRefused() {
  return invalid(
    "service_order_source_not_found",
    "OS de origem nao encontrada",
  );
}

export function serviceOrderPdfUnavailable() {
  return notFound("service_order_pdf_unavailable", "PDF indisponivel");
}

export function serviceOrderQuoteNotFound() {
  return notFound("service_order_quote_not_found", "Orcamento nao encontrado");
}
