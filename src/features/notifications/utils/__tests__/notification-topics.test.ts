import { getNotificationTopics } from '@/src/features/notifications/utils/notification-topics';
import { normalizeUser } from '@/src/services/users/user.mapper';

const topicsFor = (profile: Record<string, unknown>): string[] =>
  getNotificationTopics(normalizeUser('u1', { role: 'user', isActive: true, congregationId: 'c1', ...profile }))
    .map(({ topic }) => topic);

const everyone = ['platform', 'cleaning', 'events', 'announcements'];
const servant = { privileges: { isMinisterialServant: true } };

describe('getNotificationTopics', () => {
  it('shows nothing without a profile', () => {
    expect(getNotificationTopics(null)).toEqual([]);
  });

  it('hides from a member the notices that never reach them', () => {
    expect(topicsFor({})).toEqual(everyone);
  });

  it('hides cleaning from whoever does not take part and has no group', () => {
    expect(topicsFor({ cleaningEligible: false })).toEqual(['platform', 'events', 'announcements']);
    expect(topicsFor({ cleaningEligible: false, cleaningGroupId: 'g1' })).toEqual(everyone);
  });

  it('follows the duties authorized in the profile', () => {
    expect(topicsFor(servant)).toEqual(['platform', 'hospitality', 'outgoingTalks', 'cleaning', 'events', 'announcements']);
    expect(topicsFor({ ...servant, participation: { roles: ['microphone'], monthlyLimit: 2 } }))
      .toEqual(['platform', 'hospitality', 'events', 'announcements']);
    expect(topicsFor({ ...servant, participation: { roles: ['speaker'], monthlyLimit: 1, once: true, exhausted: true } }))
      .toEqual(['platform', 'outgoingTalks', 'events', 'announcements']);
  });

  it('does not treat the technical role as a privilege', () => {
    expect(topicsFor({ role: 'admin' })).toEqual(['platform', 'cleaning', 'billing', 'events', 'announcements']);
    expect(topicsFor({ role: 'supervisor' })).toEqual(everyone);
  });

  it('shows territories and payments to whoever looks after them', () => {
    expect(topicsFor({ servicePosition: 'auxiliar', serviceDepartment: 'territorios' })).toContain('territories');
    expect(topicsFor({ servicePosition: 'encargado', serviceDepartment: 'tesoreria' })).toContain('billing');
  });
});
