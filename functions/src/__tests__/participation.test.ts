import { isElderOrServant } from '../shared/privileges.js';
import { participationAllows, presidesAt, readParticipation } from '../shared/participation.js';

const profile = (extra = {}) => readParticipation({
  roles: ['chairman'], monthlyLimit: 4, availableWeekdays: [], preferredGroupIds: [], ...extra,
});

describe('presiding per meeting type', () => {
  it('keeps both meetings for profiles saved before the split', () => {
    const saved = profile()!;
    expect(saved).toBeDefined();
    expect([presidesAt(saved, 'midweek'), presidesAt(saved, 'weekend')]).toEqual([true, true]);
  });

  it('limits the chairman to the marked meeting and nothing else', () => {
    const saved = profile({ roles: ['chairman', 'microphone'], chairmanOnly: 'midweek' })!;
    expect(participationAllows(saved, 'chairman', 'midweek')).toBe(true);
    expect(participationAllows(saved, 'chairman', 'weekend')).toBe(false);
    expect(participationAllows(saved, 'microphoneOne', 'weekend')).toBe(true);
  });

  it('rejects unknown meeting types', () => {
    expect(profile({ chairmanOnly: 'sunday' })).toBeUndefined();
  });
});

describe('isElderOrServant', () => {
  it('reads the privilege, never the system role', () => {
    expect(isElderOrServant({ isElder: true })).toBe(true);
    expect(isElderOrServant({ privileges: { isMinisterialServant: true } })).toBe(true);
    const admin: Record<string, unknown> = { role: 'admin' };
    expect(isElderOrServant(admin)).toBe(false);
  });
});
