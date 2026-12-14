export const migration0018CalibrationJobMethodDeviations = {
  id: 18,
  name: "calibration_job_method_deviations",
  sql: `
ALTER TABLE calibration_jobs ADD COLUMN method_deviations TEXT;
`,
};
