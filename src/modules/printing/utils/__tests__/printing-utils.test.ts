import { parseStartTime } from '../midweek-rows';
import { getPrintableLists } from '../print-lists';
import { toPrintedGroups } from '../print-mappers';
import { formatPrintPeriod, getPrintPeriod } from '../print-period';
import type { PreachingGroup } from '@/src/types/territory';
import type { AppUser } from '@/src/types/user';

const user = (values: object) => values as AppUser;
const keys = (values: object) => getPrintableLists(user(values)).map(({ key }) => key);

describe('print period', () => {
  it('covers whole months, also across the year', () => {
    const period = getPrintPeriod(new Date(2026, 11, 31), 3);

    expect([period.startKey, period.endKey]).toEqual(['2026-12-01', '2027-02-28']);
    expect(formatPrintPeriod(period, 'es-MX')).toBe('Diciembre de 2026 – Febrero de 2027');
  });
});

describe('start time', () => {
  it('reads a valid time and rejects the rest', () => {
    expect(['19:30', ' 7:00 ', '0:05'].map(parseStartTime)).toEqual([1170, 420, 5]);
    expect(['', '24:00', '7', '19:60', '7:00 pm'].map(parseStartTime)).toEqual(Array(5).fill(undefined));
  });
});

describe('who can print each list', () => {
  it('gives every list to an admin and none to a member', () => {
    expect(keys({ role: 'admin' })).toEqual(['attendants', 'midweek', 'cleaning', 'preachingGroups', 'orgChart']);
    expect(keys({ role: 'user' })).toEqual([]);
    expect(getPrintableLists(null)).toEqual([]);
  });

  it('gives a supervisor only the lists of their areas', () => {
    expect(keys({ role: 'supervisor', permissions: { limpieza: { manage: true } } })).toEqual(['cleaning']);
  });
});

describe('printed groups', () => {
  const group = {
    name: 'Grupo 1', isActive: true, captainName: 'Joel Estero', assistantName: 'Ciro Fuentes',
    memberNames: ['Joel Estero', 'Joel Estero', 'Ciro Fuentes', 'Bruno Glaciar'],
  } as PreachingGroup;

  it('removes the overseer and assistant once and keeps a namesake', () => {
    expect(toPrintedGroups([group, { ...group, isActive: false }])).toEqual([{
      name: 'Grupo 1', superintendent: 'Joel Estero', assistant: 'Ciro Fuentes',
      members: ['Bruno Glaciar', 'Joel Estero'],
    }]);
  });
});
