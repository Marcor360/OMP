import { adminDb } from '../config/firebaseAdmin.js';
import { createHospitalityPublicationNotices, hospitalityPublicationNotificationId, isHospitalityPublicationTransition } from '../modules/notifications/hospitality-publication.js';

describe('publication transition', () => {
  it('notifies only on draft to published', () => {
    expect(isHospitalityPublicationTransition('draft', 'published')).toBe(true);
    expect(isHospitalityPublicationTransition('draft', 'draft')).toBe(false);
    expect(isHospitalityPublicationTransition('published', 'published')).toBe(false);
    expect(isHospitalityPublicationTransition('published', 'archived')).toBe(false);
  });
});

const emulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;
emulator('hospitality publication notices with Firestore', () => {
  it('notifies only assigned active users after approval and deduplicates retries without resetting reads', async () => {
    const congregation = adminDb.collection('congregations').doc();
    const congregationId = congregation.id;
    const schedule = congregation.collection('hospitalitySchedules').doc('list');
    const people = ['active', 'other', 'inactive', 'optout', 'cancelled', 'unassigned'].map(label => ({
      label, ref: adminDb.collection('users').doc(),
    }));
    const active = people[0].ref.id;
    const notices = congregation.collection('notifications');
    try {
      await congregation.set({ isActive: true });
      await schedule.set({ congregationId, status: 'draft', updatedBy: 'manager' });
      await Promise.all(people.map(({ label, ref }) => ref.set({
        congregationId: label === 'other' ? 'other-congregation' : congregationId,
        isActive: label !== 'inactive', hospitalityNotifications: label !== 'optout',
      })));
      await Promise.all(people.filter(({ label }) => label !== 'unassigned').map(({ label, ref }) =>
        schedule.collection('items').doc(label).set({ congregationId, scheduleId: schedule.id, userId: ref.id,
          status: label === 'cancelled' ? 'cancelled' : 'scheduled' })));
      await schedule.collection('items').doc('another-position').set({ congregationId, scheduleId: schedule.id, userId: active, status: 'scheduled' });

      expect(await createHospitalityPublicationNotices(congregationId, schedule.id)).toBe(0);
      expect((await notices.get()).empty).toBe(true);
      await schedule.update({ status: 'published' });
      await Promise.all([createHospitalityPublicationNotices(congregationId, schedule.id),
        createHospitalityPublicationNotices(congregationId, schedule.id)]);
      const all = await notices.get();
      expect(all.size).toBe(1);
      const notice = notices.doc(hospitalityPublicationNotificationId(schedule.id, active));
      expect((await notice.get()).data()).toMatchObject({ userId: active, userIds: [active], category: 'hospitality',
        data: { url: '/(protected)/assignments/readers?scheduleId=list' } });
      await notice.update({ isRead: true });
      expect(await createHospitalityPublicationNotices(congregationId, schedule.id)).toBe(0);
      expect((await notice.get()).get('isRead')).toBe(true);
      await schedule.update({ status: 'archived' });
      expect(await createHospitalityPublicationNotices(congregationId, schedule.id)).toBe(0);
    } finally {
      await adminDb.recursiveDelete(congregation);
      await Promise.all(people.map(({ref}) => ref.delete()));
    }
  }, 30000);
});
