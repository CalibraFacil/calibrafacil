export class LocalDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LocalDomainError";
  }
}

export class LocalNotFoundError extends LocalDomainError {
  constructor(message: string) {
    super(message);
    this.name = "LocalNotFoundError";
  }
}

export class LocalUnprocessableError extends LocalDomainError {
  constructor(
    message: string,
    readonly diagnostics?: unknown,
  ) {
    super(message);
    this.name = "LocalUnprocessableError";
  }
}
