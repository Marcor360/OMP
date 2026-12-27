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

  it('covers as many slots as an exhaustive search in small shortages', () => {
    let seed = 7;
    const next = (limit: number) => { seed = (seed * 48271) % 2147483647; return seed % limit; };
    const people = ['a', 'b', 'c'];
    for (let round = 0; round < 300; round += 1) {
      const slots: PlanningSlot[] = Array.from({ length: 6 }, (_, index) => {
        const meeting = Math.floor(index / 2);
        return { id: `s${index}`, meeting: `m${meeting}`, month: meeting < 2 ? 'x' : 'y', candidates: people.filter(() => next(3) > 0) };
      });
      const capacities: PlanningCapacity[] = people.map(uid => ({ uid, monthly: { x: next(3), y: next(3) }, total: 1 + next(3) }));
      const best = (index: number, taken: { slot: PlanningSlot; uid: string }[]): number => {
        if (index === slots.length) return taken.length;
        const slot = slots[index];
        const allowed = slot.candidates.filter((uid) => {
          const limits = capacities.find(capacity => capacity.uid === uid)!;
          const mine = taken.filter(entry => entry.uid === uid);
          return mine.length < limits.total && !mine.some(entry => entry.slot.meeting === slot.meeting)
            && mine.filter(entry => entry.slot.month === slot.month).length < limits.monthly[slot.month];
        });
        return Math.max(best(index + 1, taken), ...allowed.map(uid => best(index + 1, [...taken, { slot, uid }])));
      };
      expect(completePlanningMatch(slots, capacities, new Map()).size).toBe(best(0, []));
    }
  });
});
