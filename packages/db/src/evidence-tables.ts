export const APPEND_ONLY_EVIDENCE_TABLES: readonly string[] = [
  "accredited_scope_line_audit_log",
  "asset_audit_log",
  "asset_oot_audit_log",
  "authorized_signatory_audit_log",
  "automatic_send_audit_log",
  "calibration_request_audit_log",
  "certificate_numbering_audit_log",
  "certificate_release_audit_log",
  "control_chart_audit_log",
  "corrective_action_audit_log",
  "customer_audit_log",
  "financial_audit_log",
  "integration_event_log",
  "issued_certificate_snapshot",
  "issued_certificate_status_event",
  "job_audit_log",
  "mark_event",
  "method_audit_log",
  "non_conformance_audit_log",
  "organization_api_key_audit_log",
  "organization_compliance_audit_log",
  "organization_event_log",
  "personnel_competence_audit_log",
  "platform_event_log",
  "proficiency_test_audit_log",
  "reference_standard_audit_log",
  "reference_standard_calibration",
  "record_comment",
  "service_audit_log",
  "service_order_event_log",
  "training_record_audit_log",
  "visit_audit_log",
];

export const NO_UPDATE_EVIDENCE_TABLES: readonly string[] = [
  "certificate_input",
];

export const TRIGGER_ONLY_EVIDENCE_TABLES: Readonly<Record<string, string>> = {
  calibration_job:
    "the application UPDATEs a job all through its life (draft, execution, review, approval); only an APPROVED or SUPERSEDED job is frozen, and that is the trigger's decision (calibra_calibration_job_guard)",
  organization:
    "a LAB organization cannot be hard-deleted (calibra_organization_delete_guard) except by the owner path; the application still UPDATEs organizations and deletes CLIENT organizations",
};
