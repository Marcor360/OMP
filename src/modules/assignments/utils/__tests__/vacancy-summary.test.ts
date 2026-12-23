import type { VacancyDiagnostic } from '../vacancy-diagnostics';
import { summarizeVacancies } from '../vacancy-summary';

const vacancy = (meetingDate: string, roleKey: VacancyDiagnostic['roleKey'], reason: VacancyDiagnostic['reason']): VacancyDiagnostic =>
  ({ meetingId: meetingDate, meetingDate, roleKey, reason });

it('junta por motivo y puesto, con el motivo más frecuente primero', () => {
  expect(summarizeVacancies([
    vacancy('2026-12-23', 'audioVideo', 'unavailable'),
    vacancy('2026-12-23', 'chairman', 'noAuthorized'),
    vacancy('2026-12-26', 'chairman', 'noAuthorized'),
    vacancy('2026-12-26', 'microphoneOne', 'noAuthorized'),
  ])).toEqual([
    {
      reason: 'noAuthorized',
      count: 3,
      roles: [
        { roleKey: 'chairman', dates: ['2026-12-23', '2026-12-26'] },
        { roleKey: 'microphoneOne', dates: ['2026-12-26'] },
      ],
    },
    { reason: 'unavailable', count: 1, roles: [{ roleKey: 'audioVideo', dates: ['2026-12-23'] }] },
  ]);
});

it('sin vacantes no devuelve grupos', () => {
  expect(summarizeVacancies([])).toEqual([]);
});
