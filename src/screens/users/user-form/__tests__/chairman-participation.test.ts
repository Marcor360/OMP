import { presidesAt, type Participation } from '@/functions/src/shared/participation';

import { toggleChairman } from '../chairman-participation';

const base = { roles: ['chairman', 'microphone'], monthlyLimit: 4 } as Participation;
const chairs = (profile: Participation) => [presidesAt(profile, 'midweek'), presidesAt(profile, 'weekend')];

describe('toggleChairman', () => {
  it('unmarks one meeting without touching the other or the other roles', () => {
    const midweekOnly = toggleChairman(base, 'weekend');
    expect(chairs(midweekOnly)).toEqual([true, false]);
    expect(midweekOnly.roles).toContain('microphone');
    const none = toggleChairman(midweekOnly, 'midweek');
    expect(none).toEqual({ ...base, roles: ['microphone'] });
  });

  it('marks each meeting separately and drops the limit when both are marked', () => {
    const weekendOnly = toggleChairman({ ...base, roles: [] }, 'weekend');
    expect(chairs(weekendOnly)).toEqual([false, true]);
    const both = toggleChairman(weekendOnly, 'midweek');
    expect(chairs(both)).toEqual([true, true]);
    expect(both).not.toHaveProperty('chairmanOnly');
  });
});
