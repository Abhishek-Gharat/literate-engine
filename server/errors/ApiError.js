export class ApiError extends Error {
  constructor({ code, message, status = 500, details = undefined }) {
    super(message)
    this.name = this.constructor.name
    this.code = code
    this.status = status
    this.details = details
  }
}

export class BadRequestError extends ApiError {
  constructor(message, details) {
    super({
      code: 'BAD_REQUEST',
      message,
      status: 400,
      details,
    })
  }
}

export class AnalysisEngineError extends ApiError {
  constructor(message = 'The analysis engine could not complete the request.') {
    super({
      code: 'ANALYSIS_ENGINE_ERROR',
      message,
      status: 500,
    })
  }
}

export class NotFoundError extends ApiError {
  constructor(code = 'NOT_FOUND', message = 'The requested resource was not found.') {
    super({ code, message, status: 404 })
  }
}

export class UnauthorizedError extends ApiError {
  constructor(code = 'UNAUTHORIZED', message = 'Authentication is required.') {
    super({ code, message, status: 401 })
  }
}

export class ForbiddenError extends ApiError {
  constructor(code = 'FORBIDDEN', message = 'This action is not allowed.') {
    super({ code, message, status: 403 })
  }
}

export class ServiceUnavailableError extends ApiError {
  constructor(code = 'SERVICE_UNAVAILABLE', message = 'The service is not available.') {
    super({ code, message, status: 503 })
  }
}

export class ConflictError extends ApiError {
  constructor(code = 'CONFLICT', message = 'Resource conflict.') {
    super({ code, message, status: 409 })
  }
}
