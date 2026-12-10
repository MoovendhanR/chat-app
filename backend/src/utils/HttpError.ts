/** An error that maps directly to an ApiError response. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }

  static badRequest(message: string, code = 'BAD_REQUEST', details?: unknown) {
    return new HttpError(400, code, message, details);
  }
  static unauthorized(message = 'Authentication required', code = 'UNAUTHENTICATED') {
    return new HttpError(401, code, message);
  }
  static forbidden(message = 'You do not have access to this resource', code = 'FORBIDDEN') {
    return new HttpError(403, code, message);
  }
  static notFound(message = 'Not found', code = 'NOT_FOUND') {
    return new HttpError(404, code, message);
  }
  static conflict(message: string, code = 'CONFLICT') {
    return new HttpError(409, code, message);
  }
}
