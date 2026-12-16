import { invalid, notFound } from "../../lib/domain-errors";

export function serviceOrderNotFound() {
  return notFound("service_order_not_found", "OS não encontrada");
}

export function serviceOrderInvalidTransition() {
  return invalid(
    "service_order_invalid_transition",
    "Transição de status invalida",
  );
}

export function serviceOrderTechnicianRefused() {
  return invalid(
    "technician_not_found",
    "Técnico não encontrado ou sem permissão",
  );
}

export function serviceOrderSourceRefused() {
  return invalid(
    "service_order_source_not_found",
    "OS de origem não encontrada",
  );
}

export function serviceOrderPdfUnavailable() {
  return notFound("service_order_pdf_unavailable", "PDF indisponível");
}

export function serviceOrderQuoteNotFound() {
  return notFound("service_order_quote_not_found", "Orçamento não encontrado");
}
