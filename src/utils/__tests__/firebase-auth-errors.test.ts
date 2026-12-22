import { mapAuthError } from '@/src/utils/firebase-auth-errors';
import { getErrorText } from '@/src/utils/errors/error-text';

describe('mapAuthError', () => {
  it.each([
    ['auth/invalid-credential', 'AUT-001'],
    ['auth/wrong-password', 'AUT-001'],
    ['auth/user-not-found', 'AUT-001'],
    ['auth/user-disabled', 'AUT-001'],
    ['auth/too-many-requests', 'AUT-002'],
    ['auth/network-request-failed', 'AUT-003'],
    ['auth/internal-error', 'AUT-005'],
  ] as const)('maps %s to %s', (code, errorCode) => {
    expect(mapAuthError({ code })).toEqual({ target: 'banner', message: getErrorText(errorCode) });
  });

  it('maps invalid email to the email field', () => {
    expect(mapAuthError({ code: 'auth/invalid-email' })).toEqual({
      target: 'email',
      messageKey: 'auth.validation.emailInvalid',
    });
  });

  it('uses the default message for malformed errors', () => {
    expect(mapAuthError(new Error('unexpected'))).toEqual({ target: 'banner', message: getErrorText('AUT-005') });
  });
});
