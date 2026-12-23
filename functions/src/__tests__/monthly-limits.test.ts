import { reachesMonthlyLimit, readMonthlyLimits } from '../shared/monthly-limits.js';
import { assertDelegatedCreateIsSafe, assertDelegatedUpdateIsSafe } from '../users/authorization.js';
import { parseCreateUserPayload, parseUpdateUserPayload } from '../users/parsers.js';
import type { RequesterProfile } from '../users/types.js';

const requester = (role: RequesterProfile['role']): RequesterProfile => ({ role, isActive: true, congregationId: 'c1' });
const update = (monthlyLimits?: unknown) => parseUpdateUserPayload({ uid: 'u1', data: { monthlyLimits } });
const create = (monthlyLimits?: unknown) => parseCreateUserPayload({
  firstName: 'Ana', lastName: 'Ruiz', congregationId: 'c1', password: 'secret1', role: 'user', monthlyLimits,
});

describe('máximos mensuales de salidas y partes', () => {
  it('acepta de 1 a 31 en los máximos conocidos y rechaza lo demás', () => {
    expect(update({ outgoingTalks: 1, meetingParts: 31 }).monthlyLimits).toEqual({ outgoingTalks: 1, meetingParts: 31 });
    expect(create({ meetingParts: 5 }).monthlyLimits).toEqual({ meetingParts: 5 });
    expect(update()).not.toHaveProperty('monthlyLimits');
    for (const invalid of [null, [], 3, { meetingParts: 0 }, { meetingParts: 32 }, { meetingParts: 1.5 }, { otro: 2 }]) {
      expect(readMonthlyLimits(invalid)).toBeUndefined();
      expect(() => update(invalid)).toThrow();
    }
  });

  it('sin valor o con "Siempre" no hay tope', () => {
    expect(reachesMonthlyLimit(undefined, 'outgoingTalks', 50)).toBe(false);
    expect(reachesMonthlyLimit({ outgoingTalks: 31 }, 'outgoingTalks', 50)).toBe(false);
    expect(reachesMonthlyLimit({ outgoingTalks: 2 }, 'meetingParts', 50)).toBe(false);
    expect(reachesMonthlyLimit({ outgoingTalks: 2 }, 'outgoingTalks', 1)).toBe(false);
    expect(reachesMonthlyLimit({ outgoingTalks: 2 }, 'outgoingTalks', 2)).toBe(true);
  });

  it('solo un administrador puede cambiarlos', () => {
    const limits = { meetingParts: 2 };
    expect(() => assertDelegatedUpdateIsSafe(requester('supervisor'), update(limits))).toThrow();
    expect(() => assertDelegatedCreateIsSafe(requester('supervisor'), create(limits))).toThrow();
    expect(() => assertDelegatedUpdateIsSafe(requester('admin'), update(limits))).not.toThrow();
  });
});
