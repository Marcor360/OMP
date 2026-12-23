import { previousHour, wasActiveIn } from '../usage-metrics.js';

describe('previousHour', () => {
  it('devuelve la última hora completa en horario de México', () => {
    expect(previousHour(new Date('2026-12-23T02:00:07Z'))).toMatchObject({ date: '2026-12-22', hour: '19' });
  });

  it('usa 00 para la medianoche y el día que empieza', () => {
    expect(previousHour(new Date('2026-12-23T07:00:00Z'))).toMatchObject({ date: '2026-12-23', hour: '00' });
  });
});

describe('wasActiveIn', () => {
  const hour = previousHour(new Date('2026-12-23T02:00:00Z'));

  it.each([
    ['dentro de la hora', { lastRefreshTime: 'Wed, 23 Dec 2026 01:30:00 GMT' }, true],
    ['al inicio exacto', { lastRefreshTime: 'Wed, 23 Dec 2026 01:00:00 GMT' }, true],
    ['al final exacto', { lastRefreshTime: 'Wed, 23 Dec 2026 02:00:00 GMT' }, false],
    ['antes de la hora', { lastRefreshTime: 'Wed, 23 Dec 2026 00:59:59 GMT' }, false],
    ['sin renovación usa el inicio de sesión', { lastRefreshTime: null, lastSignInTime: 'Wed, 23 Dec 2026 01:10:00 GMT' }, true],
    ['cuenta sin uso', { lastRefreshTime: null, lastSignInTime: '' }, false],
  ])('%s', (_name, metadata, expected) => {
    expect(wasActiveIn(hour, metadata)).toBe(expected);
  });
});
