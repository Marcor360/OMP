import { buildPlanningMonths, hasEmptyMonth, planningMonthLabel, rangeAfterCreating } from '../planning-months';

const base = { startDate: '2026-12-23', endDate: '2027-01-31', midweekDay: 3, weekendDay: 0, today: '2026-12-23' };

describe('buildPlanningMonths', () => {
  it('separa el periodo por mes y cuenta lo que falta', () => {
    const months = buildPlanningMonths({ ...base, meetings: [] });
    expect(months).toEqual([
      { id: '2026-12', startDate: '2026-12-23', endDate: '2026-12-31', existing: 0, missing: 3 },
      { id: '2027-01', startDate: '2027-01-01', endDate: '2027-01-31', existing: 0, missing: 9 },
    ]);
    expect(hasEmptyMonth(months)).toBe(true);
  });

  it('no propone una segunda reunión en una semana que ya la tiene otro día', () => {
    const [december] = buildPlanningMonths({
      ...base,
      meetings: [
        { dateKey: '2026-12-22', meetingType: 'midweek' }, // martes, antes del periodo pero en la misma semana
        { dateKey: '2026-12-26', meetingType: 'weekend' }, // sábado
      ],
    });
    expect(december).toMatchObject({ existing: 1, missing: 1 });
  });

  it('un mes completo solo se informa como existente', () => {
    const months = buildPlanningMonths({
      ...base,
      endDate: '2026-12-27',
      meetings: [
        { dateKey: '2026-12-23', meetingType: 'midweek' },
        { dateKey: '2026-12-27', meetingType: 'weekend' },
      ],
    });
    expect(months).toEqual([expect.objectContaining({ existing: 2, missing: 0 })]);
    expect(hasEmptyMonth(months)).toBe(false);
  });
});

it('el periodo queda en los meses con reuniones', () => {
  const months = buildPlanningMonths({ ...base, meetings: [] });
  expect(rangeAfterCreating(months, ['2027-01'])).toEqual({ startDate: '2027-01-01', endDate: '2027-01-31' });
  const [december, january] = months;
  expect(rangeAfterCreating([{ ...december, existing: 1 }, january], ['2027-01']))
    .toEqual({ startDate: '2026-12-23', endDate: '2027-01-31' });
});

it('nombra el mes en el idioma de la persona', () => {
  expect(planningMonthLabel('2026-12', 'es-MX')).toBe('diciembre de 2026');
  expect(planningMonthLabel('2027-01', 'en-US')).toBe('January 2027');
});
