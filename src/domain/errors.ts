export interface ErrorDetail {
  field: string;
  message: string;
}

/** Error de negocio con estado HTTP y código estable para el cliente. */
export class DomainError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends DomainError {
  constructor(message: string, details?: ErrorDetail[]) {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

export class NotFoundError extends DomainError {
  constructor(message: string) {
    super(404, 'NOT_FOUND', message);
  }
}

export type ConflictCode =
  | 'STANDALONE_BOOK'
  | 'BOOK_IN_SAGA'
  | 'ALREADY_IN_POSITION'
  | 'ORDER_TAKEN'
  | 'NOT_IN_SAGA'
  | 'READING_IN_PROGRESS';

export class ConflictError extends DomainError {
  constructor(code: ConflictCode, message: string) {
    super(409, code, message);
  }
}
