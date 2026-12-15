import { completePlanningMatch, type PlanningSlot, type PlanningCapacity } from '../planning-match';

describe('capacitated planning match', () => {
  it('moves an automatic choice to cover a constrained slot while preserving the number filled', () => {
    const slots: PlanningSlot[] = [
      { id: 'first', meeting: 'a', month: '2027-01', candidates: ['flex', 'specialist'] },
      { id: 'second', meeting: 'b', month: '2027-01', candidates: ['flex'] },
    ];
    const capacities: PlanningCapacity[] = ['flex', 'specialist'].map(uid => ({ uid, monthly: { '2027-01': 1 }, total: 1 }));
    const result = completePlanningMatch(slots, capacities, new Map([['first', 'flex']]));
    expect([...result]).toEqual([['first', 'specialist'], ['second', 'flex']]);
  });

  it('enforces same-meeting uniqueness, monthly caps and one-time capacity across months', () => {
    const slots: PlanningSlot[] = [
      { id: 'a', meeting: 'm1', month: '2027-01', candidates: ['once', 'regular'] },
      { id: 'b', meeting: 'm1', month: '2027-01', candidates: ['regular'] },
      { id: 'c', meeting: 'm2', month: '2027-01', candidates: ['once', 'regular'] },
      { id: 'd', meeting: 'm3', month: '2027-02', candidates: ['once'] },
      { id: 'e', meeting: 'm3', month: '2027-02', candidates: ['regular'] },
    ];
    const capacities = [{ uid: 'once', monthly: { '2027-01': 2, '2027-02': 2 }, total: 1 },
      { uid: 'regular', monthly: { '2027-01': 1, '2027-02': 1 }, total: 2 }];
    const result = completePlanningMatch(slots, capacities, new Map());
    expect(result.size).toBe(3);
    expect([...result.values()].filter(uid => uid === 'once')).toHaveLength(1);
    expect(result.get('a') === result.get('b') && result.has('a') && result.has('b')).toBe(false);
    expect(completePlanningMatch(slots, capacities, result)).toEqual(result);
  });

  it('leaves impossible vacancies and never introduces candidates outside the supplied constraints', () => {
    const slots = [{ id: 'a', meeting: 'm', month: '2027-01', candidates: ['unavailable'] }];
    expect(completePlanningMatch(slots, [{ uid: 'unavailable', monthly: { '2027-01': 0 }, total: 0 }], new Map())).toEqual(new Map());
  });
});
