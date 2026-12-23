export class DemoAcquisitionError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
  ) {
    super(code);
    this.name = "DemoAcquisitionError";
  }
}

/** The demo cannot be fetched right now; the attempt is not counted. */
export class DemoDeferredError extends DemoAcquisitionError {
  constructor(code: string, readonly delaySeconds: number) {
    super(code, true);
    this.name = "DemoDeferredError";
  }
}
