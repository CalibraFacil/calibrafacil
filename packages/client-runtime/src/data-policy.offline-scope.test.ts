import { describe, expect, it } from "vitest";

import { listCalibraApiPolicyEntries } from "./data-policy";

const Q13_OFFLINE_METHODS = [
  "jobs.list",
  "jobs.get",
  "jobs.saveExecution",
  "jobs.submitExecution",
  "marks.listForJob",
  "marks.recordEntries",
  "attachments.list",
  "attachments.upload",
  "environmentalLimits.list",
  "environmentalLimits.effective",
  "standards.listCompositionProfiles",
  "serviceOrders.create",
  "assets.create",
  "assetTypes.list",
  "customers.list",
  "customers.get",
  "assets.list",
  "assets.intakeSearch",
  "assets.get",
  "standards.list",
  "standards.get",
  "methods.list",
  "methods.get",
  "serviceOrders.list",
  "serviceOrders.get",
  "serviceOrders.getByPublicId",
  "sync.getSession",
  "sync.reconcile",
  "sync.listConflicts",
  "sync.resolveConflict",
  "sync.listDeadEvents",
  "sync.listBlockedEvents",
  "sync.discardDeadEvent",
  "sync.requeueDeadEvent",
] as const;

const RECLASSIFIED_TO_CLOUD_ONLY = [
  "dashboard.getStats",
  "customers.create",
  "customers.update",
  "assets.update",
  "services.list",
  "services.get",
  "serviceOrders.createQuote",
  "serviceOrders.saveExecution",
  "serviceOrders.issueDeliveryDocument",
  "nonConformances.create",
] as const;

function qualified(entry: { namespace: string; method: string }) {
  return `${entry.namespace}.${entry.method}`;
}

describe("REQ-OFF-2: the policy registry matches the Q13 offline scope", () => {
  it("makes exactly the Q13 methods available offline", () => {
    const offline = listCalibraApiPolicyEntries()
      .filter((entry) => entry.policy !== "cloud-only")
      .map(qualified)
      .sort();

    expect(offline).toEqual([...Q13_OFFLINE_METHODS].sort());
  });

  it("keeps every reclassified method online-only", () => {
    const policies = new Map(
      listCalibraApiPolicyEntries().map((entry) => [
        qualified(entry),
        entry.policy,
      ]),
    );

    for (const method of RECLASSIFIED_TO_CLOUD_ONLY) {
      expect(policies.get(method), method).toBe("cloud-only");
    }
  });

  it.each([
    "jobs.approve",
    "jobs.reject",
    "jobs.getCertificateDownloadUrl",
    "jobs.amend",
    "jobs.withdrawCertificate",
    "signingCertificates.upload",
    "finance.getOverview",
    "organizationLifecycle.softDelete",
    "methods.create",
    "methods.publishDraft",
    "methods.technicalReview",
    "methods.qualityApprove",
    "methods.returnToDraft",
    "standards.uploadCertificateDocument",
    "standards.getCertificateDocumentDownloadUrl",
    "customers.updateCompliance",
    "capas.create",
    "nonConformances.get",
    "reports.getExecutiveOverview",
    "serviceOrders.deliver",
    "units.updateMemberRole",
    "marks.receiveLot",
    "marks.distributeMarks",
    "marks.closeMarks",
    "marks.markAccountabilityReported",
    "marks.communicateNotice",
    "marks.exportAccountability",
  ])(
    "%s is online-only (approval, certificates, signing, finance, settings, authoring, quality)",
    (method) => {
      const entry = listCalibraApiPolicyEntries().find(
        (candidate) => qualified(candidate) === method,
      );

      expect(entry?.policy, method).toBe("cloud-only");
    },
  );

  it("never lists a local write other than field capture and intake", () => {
    const localWrites = listCalibraApiPolicyEntries()
      .filter((entry) => entry.policy === "local-command-sync")
      .map(qualified)
      .sort();

    expect(localWrites).toEqual([
      "assets.create",
      "attachments.upload",
      "jobs.saveExecution",
      "jobs.submitExecution",
      "marks.recordEntries",
      "serviceOrders.create",
    ]);
  });
});
