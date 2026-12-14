export class PortalServiceAccountError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = "PORTAL_SERVICE_ERROR") {
    super(message);
    this.name = "PortalServiceAccountError";
    this.status = status;
    this.code = code;
  }
}
