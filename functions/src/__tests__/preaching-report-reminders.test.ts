import { isLastDayOfReportMonth, remindableReportMonths, shiftReportMonth } from '../preaching-report-months.js';
import { isPreachingManager } from '../shared/preaching-manager.js';

const elder = { isElder: true };

describe('isPreachingManager', () => {
  it.each([
    [{ privileges: elder, servicePosition: 'encargado', serviceDepartment: 'predicacion' }, true],
    [{ privileges: elder, serviceAssignments: [{ position: 'encargado', department: 'territorios' }] }, true],
    [{ servicePosition: 'encargado', serviceDepartment: 'predicacion' }, false],
    [{ privileges: elder, servicePosition: 'auxiliar', serviceDepartment: 'predicacion' }, false],
    [{ privileges: elder, serviceAssignments: [{ position: 'encargado', department: 'limpieza' }] }, false],
    [{ privileges: elder, role: 'admin' }, false],
    [null, false],
  ])('%j -> %s', (profile, expected) => {
    expect(isPreachingManager(profile)).toBe(expected);
  });
});

describe('report months', () => {
  it('crosses the year in both directions', () => {
    expect(shiftReportMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftReportMonth('2026-12', 1)).toBe('2027-01');
  });

  it.each([
    ['2027-01-01T02:00:00Z', true], // 31 de diciembre, 20:00 en Ciudad de México
    ['2026-12-31T02:00:00Z', false],
    ['2027-03-01T02:00:00Z', true],
    ['2028-02-29T02:00:00Z', false],
    ['2028-03-01T02:00:00Z', true],
  ])('%s is the last day of the month: %s', (now, expected) => {
    expect(isLastDayOfReportMonth(new Date(now))).toBe(expected);
  });

  it('uses the Mexico City month, not the UTC one', () => {
    expect(remindableReportMonths(new Date('2027-01-01T05:59:00Z'))).toEqual({ current: '2026-12', previous: '2026-11' });
    expect(remindableReportMonths(new Date('2027-01-01T06:00:00Z'))).toEqual({ current: '2027-01', previous: '2026-12' });
  });
});
