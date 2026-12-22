import { assertDelegatedCreateIsSafe, assertDelegatedUpdateIsSafe } from '../users/authorization.js';
import { parseCreateUserPayload, parseUpdateUserPayload } from '../users/parsers.js';
import type { RequesterProfile } from '../users/types.js';

const requester = (role: RequesterProfile['role']): RequesterProfile => ({ role, isActive: true, congregationId: 'c1' });
const update = (meetingParts?: unknown) => parseUpdateUserPayload({ uid: 'u1', data: { meetingParts } });
const create = (meetingParts?: unknown) => parseCreateUserPayload({
  firstName: 'Ana', lastName: 'Ruiz', congregationId: 'c1', password: 'secret1', role: 'user', meetingParts,
});

describe('meeting part authorizations', () => {
  it('normalizes known parts, allows clearing them and rejects anything else', () => {
    expect(update(['living', 'living']).meetingParts).toEqual(['living']);
    expect(update([]).meetingParts).toEqual([]);
    expect(update()).not.toHaveProperty('meetingParts');
    for (const invalid of [['admin'], 'living', null]) expect(() => update(invalid)).toThrow();
  });

  it('only lets an admin set or clear them', () => {
    for (const parts of [['living'], []]) {
      expect(() => assertDelegatedUpdateIsSafe(requester('supervisor'), update(parts))).toThrow();
      expect(() => assertDelegatedCreateIsSafe(requester('supervisor'), create(parts))).toThrow();
      expect(() => assertDelegatedUpdateIsSafe(requester('admin'), update(parts))).not.toThrow();
    }
  });
});
