export type GmControllerErrorCode = 'INVALID_PERSONALITY' | 'INVALID_CONTEXT';

export class GmControllerError extends Error {
  readonly code: GmControllerErrorCode;

  constructor(code: GmControllerErrorCode, message: string) {
    super(`[${code}] ${message}`);
    this.name = 'GmControllerError';
    this.code = code;
  }
}
