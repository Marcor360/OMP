import type { ActiveCongregationUser } from '@/src/services/users/active-users-service';
import type { HospitalityRoleKey } from '@/src/types/hospitality-microphones';

import { explainHospitalityVacancies, unavailableForRole, type VacancyRow } from '../vacancy-diagnostics';

const user = (uid: string, overrides: Partial<ActiveCongregationUser> = {}): ActiveCongregationUser => ({
  uid,
  isActive: true,
  isElder: false,
  isMinisterialServant: true,
  participation: { roles: ['attendant', 'microphone'], monthlyLimit: 2 },
  ...overrides,
} as ActiveCongregationUser);

const row = (overrides: Partial<VacancyRow> = {}): VacancyRow => ({
  meetingId: 'm1',
  meetingDate: '2027-01-09',
  meetingType: 'weekend',
  assignments: {},
  ...overrides,
});

const explain = (rows: VacancyRow[], users: ActiveCongregationUser[], roles: HospitalityRoleKey[] = ['attendantDoor'],
  outgoing: Record<string, Set<string>> = {}, history: { uid: string; date: string; talk?: boolean }[] = []) =>
  explainHospitalityVacancies({ rows, users, outgoing, history, roleKeysFor: () => roles }).map(entry => entry.reason);

describe('explainHospitalityVacancies', () => {
  it('ignores covered positions', () => {
    expect(explain([row({ assignments: { attendantDoor: 'a' } })], [user('a')])).toEqual([]);
  });

  it('reports missing authorization before any other constraint', () => {
    expect(explain([row()], [user('inactive', { isActive: false }), user('publisher', { isMinisterialServant: false })]))
      .toEqual(['noAuthorized']);
  });

  it('reports monthly limits, one-time use and exhausted profiles', () => {
    const capped = user('capped', { participation: { roles: ['attendant'], monthlyLimit: 1 } });
    expect(explain([row()], [capped], undefined, {}, [{ uid: 'capped', date: '2027-01-02' }])).toEqual(['participationLimit']);
    // Una salida a discursar tiene su propio maximo.
    expect(explain([row()], [capped], undefined, {}, [{ uid: 'capped', date: '2027-01-02', talk: true }])).toEqual(['available']);
    const once = user('once', { participation: { roles: ['attendant'], monthlyLimit: 4, once: true } });
    expect(explain([row({ meetingId: 'a', meetingDate: '2027-01-02', assignments: { attendantDoor: 'once' } }), row()], [once]))
      .toEqual(['participationLimit']);
  });

  it('reports same-meeting conflicts and outgoing talks', () => {
    expect(explain([row({ assignments: { microphoneOne: 'a' } })], [user('a')], ['microphoneOne', 'attendantDoor']))
      .toEqual(['meetingConflict']);
    expect(explain([row()], [user('a')], undefined, { '2027-01-09': new Set(['a']) })).toEqual(['outgoingTalk']);
  });

  it('reports registered absences and never offers an absent person', () => {
    const absent = row({ unavailable: new Set(['a']) });
    expect(explain([absent], [user('a')])).toEqual(['unavailable']);
    expect(unavailableForRole(absent, 'attendantDoor', 'a')).toBe(true);
  });

  it('says somebody is available when a valid candidate can still take the position', () => {
    expect(explain([row()], [user('a')])).toEqual(['available']);
  });

  it('never exposes participant data in the result', () => {
    const [entry] = explainHospitalityVacancies({
      rows: [row()], users: [user('secret-uid')], outgoing: {}, roleKeysFor: () => ['attendantDoor'],
    });
    expect(JSON.stringify(entry)).not.toContain('secret-uid');
  });
});
