export const migration0016CalibrationJobScopeCompliance = {
  id: 16,
  name: "calibration_job_scope_compliance",
  sql: `
ALTER TABLE calibration_jobs ADD COLUMN scope_compliance_status TEXT;
ALTER TABLE calibration_jobs ADD COLUMN scope_compliance_findings_json TEXT;
ALTER TABLE calibration_jobs ADD COLUMN scope_override_justification TEXT;
`,
};
