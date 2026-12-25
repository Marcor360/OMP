import { setActiveLocale } from '@/src/i18n/active-locale';
import { describeError, getErrorText } from '@/src/utils/errors/error-text';

const functionsError = (code: string, message: string) => Object.assign(new Error(message), { code: `functions/${code}` });

afterEach(() => setActiveLocale('es'));

it('shows the cause, the solution and the code in the active language', () => {
  const error = functionsError('aborted', 'La reunión cambió. Vuelve a abrirla antes de guardar o publicar.');

  expect(describeError(error)).toMatch(/^Otra persona cambió esta reunión.*\(Código REU-002\)$/);
  setActiveLocale('en');
  expect(describeError(error)).toMatch(/^Someone else changed this meeting.*\(Code REU-002\)$/);
});

it('falls back to English for languages without their own catalog', () => {
  setActiveLocale('fr');
  expect(getErrorText('SES-001')).toContain('Sign in again. (Code SES-001)');
});

it('keeps the real values of a message, with or without accents', () => {
  setActiveLocale('en');
  expect(describeError(functionsError('failed-precondition', 'El usuario "José Núñez" ya pertenece a "Grupo Ágil".')))
    .toContain('José Núñez already belongs to the group Grupo Ágil.');
  expect(describeError(functionsError('resource-exhausted', 'La congregacion tiene 101 usuarios activos y su plan permite 100. No quedan lugares disponibles.')))
    .toContain('101 active users and its plan allows 100');
});

it('prefers an exact message over a generic pattern', () => {
  expect(describeError(functionsError('invalid-argument', 'El nombre del grupo es requerido.'))).toContain('LIM-002');
  expect(describeError(functionsError('invalid-argument', 'startDate es requerido.'))).toContain('DAT-006');
});

it('unwraps SDK messages and maps SDK codes', () => {
  expect(describeError(functionsError('not-found', 'Firebase: Reunion no encontrada. (functions/not-found).'))).toContain('REU-001');
  expect(describeError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' })).toContain('PER-001');
  expect(describeError({ code: 'unavailable', message: 'Failed to get document because the client is offline.' })).toContain('SIS-002');
  expect(describeError({ code: 'failed-precondition', message: 'The query requires an index.' })).toContain('SIS-013');
  expect(describeError(functionsError('internal', 'INTERNAL'))).toContain('SIS-004');
  expect(describeError({ code: 'auth/something-new', message: 'x' })).toContain('AUT-005');
});

it('ignores the HTTP status that the Functions SDK adds to each message', () => {
  const inactive = functionsError('permission-denied', 'Tu usuario esta inactivo. [403]');

  expect(describeError(inactive)).toMatch(/^Tu cuenta está inactiva\./);
  setActiveLocale('en');
  expect(describeError(inactive)).toMatch(/^Your account is inactive\./);
  setActiveLocale('es');
  expect(describeError(functionsError('internal', 'internal [500]'))).toContain('SIS-004');
  expect(describeError(functionsError('internal', 'internal [0]'))).toBe(getErrorText('SIS-004'));
  expect(describeError(functionsError('failed-precondition', 'Mensaje nuevo. [400]'))).toBe('Mensaje nuevo. (Código SIS-010)');
});

it('describes each validation line and removes repeated ones', () => {
  const text = describeError(new Error('La fecha inicial no es valida.\nLa fecha final no es valida.\nEl usuario Ana esta inactivo.'));

  expect(text.split('\n')).toHaveLength(2);
  expect(text).toContain('PLA-004');
  expect(text).toContain('Ana tiene la cuenta inactiva.');
});

it('keeps an unknown server detail in Spanish and localizes it in English', () => {
  const error = functionsError('failed-precondition', 'Mensaje de un servidor más nuevo.');

  expect(describeError(error)).toBe('Mensaje de un servidor más nuevo. (Código SIS-010)');
  setActiveLocale('en');
  expect(describeError(error)).toBe(getErrorText('SIS-010'));
});

it('keeps text already translated by a screen and hides runtime failures', () => {
  expect(describeError(new Error('Selecciona al menos un grupo.'))).toBe('Selecciona al menos un grupo.');
  expect(describeError(new TypeError("Cannot read properties of undefined (reading 'uid')"))).toContain('SIS-001');
  expect(describeError(undefined)).toContain('SIS-001');
});

it('keeps one line per duplicated assignment, with its date and roles', () => {
  const text = describeError(new Error(
    'El usuario uid-1 esta duplicado en la reunion 2026-12-27:weekend: Lector, Audio.\nEl usuario uid-2 esta duplicado en la reunion 2027-01-03:weekend: Entrada, Audio.'
  ));

  expect(text.split('\n')).toHaveLength(2);
  expect(text).toContain('reunión del 2026-12-27: Lector, Audio.');
  expect(text).toContain('reunión del 2027-01-03: Entrada, Audio.');
  expect(text).not.toContain('uid-');
});
