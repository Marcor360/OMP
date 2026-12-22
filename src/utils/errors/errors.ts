import { describeError } from '@/src/utils/errors/error-text';

/** Convierte un error de Firebase, Functions o la app en un mensaje localizado con código. */
export const formatFirestoreError = describeError;

export const isPermissionDeniedError = (error: unknown): boolean =>
  String((error as { code?: unknown })?.code ?? '') === 'permission-denied';

/** Error generico para mostrar al usuario */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly original?: unknown
  ) {
    super(message);
    this.name = 'AppError';
  }
}
