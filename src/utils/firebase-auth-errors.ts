import { isFirebaseErrorCode } from '@/src/lib/firebase/errors';
import { getErrorText, describeError } from '@/src/utils/errors/error-text';

export type LoginAuthError =
  | { target: 'email'; messageKey: 'auth.validation.emailInvalid' }
  | { target: 'banner'; message: string };

const isAuthError = (error: unknown): boolean =>
  String((error as { code?: unknown } | null)?.code ?? '').startsWith('auth/');

/**
 * Maps Firebase Auth login failures to safe, localized messages.
 * Credential failures deliberately share one message to avoid account enumeration.
 */
export function mapAuthError(error: unknown): LoginAuthError {
  if (isFirebaseErrorCode(error, 'invalid-email')) {
    return { target: 'email', messageKey: 'auth.validation.emailInvalid' };
  }

  return { target: 'banner', message: isAuthError(error) ? describeError(error) : getErrorText('AUT-005') };
}
