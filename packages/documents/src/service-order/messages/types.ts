export type RequestedService =
  | "calibration"
  | "corrective_maintenance"
  | "preventive_maintenance"
  | "adjustment"
  | "quote"
  | "warranty"
  | "other";

export type IntakeType =
  | "counter"
  | "carrier"
  | "third_party"
  | "internal"
  | "warranty_return";

export type ServiceOrderDocumentMessages = {
  colon: string;
  formatQuantity: (quantity: number) => string;
  fallback: {
    customer: string;
    instrument: string;
    laboratory: string;
  };
  common: {
    labCopy: string;
    clientCopy: string;
    serviceOrderNumber: string;
    customer: string;
    customerDocument: string;
    phone: string;
    email: string;
    equipment: string;
    manufacturer: string;
    model: string;
    serialNumber: string;
    requestedService: string;
    servicePerformed: string;
    partsUsed: string;
    description: string;
    quantity: string;
    unit: string;
    unitValue: string;
    totalValue: string;
    services: string;
    parts: string;
    result: string;
    repairMarkNumber: string;
    removedSealNumber: string;
    affixedSealNumber: string;
    requestedServices: Record<RequestedService, string>;
  };
  intake: {
    htmlTitle: (serviceOrderNumber: string) => string;
    title: string;
    openedAtPrefix: string;
    receivedAtPrefix: string;
    estimatePrefix: string;
    mainDetails: string;
    evaluationStartedAt: string;
    intakeMethod: string;
    intakeTypes: Record<IntakeType, string>;
    serviceAddress: string;
    assetTag: string;
    assetType: string;
    intakeSection: string;
    visualCondition: string;
    accessories: string;
    remittanceDocument: string;
    history: string;
    previousServiceOrder: string;
    previousTechnician: string;
    otherPrefix: string;
    reportedProblem: string;
    diagnosis: string;
    observations: string;
    quoteAndApproval: string;
    servicesValue: string;
    partsValue: string;
    customerApproval: string;
    approvedBy: string;
    approvalDate: string;
    technicianSignature: string;
    releaseCheck: string;
    intakeReceipt: string;
    receivedAt: string;
    estimate: string;
    receivedEquipment: string;
    reportedProblemAndNotes: string;
    instructions: string;
    keepReceipt: (serviceOrderNumber: string) => readonly string[];
    instructionIdentifies: string;
    instructionApproval: string;
    instructionReturn: string;
    instructionEstimate: string;
    receivedByLab: string;
    deliveredBy: string;
    signedDigitally: string;
  };
  receipt: {
    htmlTitle: (serviceOrderNumber: string) => string;
    title: string;
    legalMetrologyNotice: string;
    authorization: (number: string) => string;
    documentPrefix: string;
    versionPrefix: string;
    issuedAtPrefix: string;
    deliveredAtPrefix: string;
    qrCaption: string;
    atCustomer: string;
    atLaboratory: string;
    customerName: string;
    customerTaxId: string;
    address: string;
    assetNumber: string;
    tag: string;
    observedIdentification: string;
    deliveryMethod: string;
    serviceLocation: string;
    finishedAt: string;
    deliveredAt: string;
    receivedBy: string;
    technicalNotes: string;
    chargedItems: string;
    noItems: string;
    repairTotal: string;
    marksSection: string;
    issuedAt: string;
    pasteRepairMark: string;
    repairMarkVerification: string;
    deliveryNotes: string;
    conclusion: string;
    acknowledgement: string;
    technicianCaption: string;
    technicianRole: string;
    technicianIdFields: readonly string[];
    customerCaption: string;
    customerRole: string;
    customerIdFields: readonly string[];
    date: string;
  };
  quote: {
    htmlTitle: (quoteNumber: string, version: number) => string;
    title: string;
    serviceOrder: string;
    quote: string;
    validUntil: string;
    customerSection: string;
    name: string;
    instrumentSection: string;
    instrument: string;
    serial: string;
    diagnosis: string;
    unitPrice: string;
    total: string;
    optional: string;
    codePrefix: string;
    accepted: string;
    leftOut: string;
    paymentTerms: string;
    deliveryEstimate: string;
    warranty: string;
    freight: string;
    discounts: string;
    totalPrefix: string;
    totalWithoutOptionalsPrefix: string;
    optionalsOutsideTotal: string;
    approvedWithOptionalsPrefix: string;
    optionalsNote: string;
  };
  tag: {
    htmlTitle: (serviceOrderNumber: string) => string;
    customer: string;
    instrument: string;
    serialOrAssetNumber: string;
    receivedAt: string;
  };
  label: {
    htmlTitle: (jobId: string) => string;
    calibrated: string;
    tag: string;
    date: string;
  };
};
