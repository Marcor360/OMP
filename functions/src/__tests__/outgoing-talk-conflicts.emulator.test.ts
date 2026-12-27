import { randomUUID } from 'node:crypto';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

import { createMeetingByManager } from '../meetings-management.js';
import { createOutgoingTalkByManager } from '../outgoing-talks.js';

jest.setTimeout(30_000);

const describeEmulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

const nextSaturday = (): Date => {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + ((6 - date.getDay() + 7) % 7 || 7));
  return date;
};

const toDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const toWeekStartKey = (date: Date): string => {
  const start = new Date(date);
  const day = start.getDay();
  start.setDate(start.getDate() + (day === 0 ? -6 : 1 - day));
  return toDateKey(start);
};

describeEmulator('outgoing talks against weekend meeting chairman', () => {
  const db = getFirestore();
  const congregationId = `outgoing-conflicts-${randomUUID()}`;
  const adminUid = `${congregationId}-admin`;
  const speakerUid = `${congregationId}-speaker`;
  const congregation = db.collection('congregations').doc(congregationId);
  const auth = { uid: adminUid, token: { uid: adminUid } };
  const saturday = nextSaturday();
  const saturdayTimestamp = Timestamp.fromDate(saturday);

  beforeAll(async () => {
    await Promise.all([
      congregation.set({ isActive: true, status: 'active' }),
      db.collection('users').doc(adminUid).set({ congregationId, isActive: true, role: 'admin' }),
      db.collection('users').doc(speakerUid).set({
        congregationId,
        isActive: true,
        role: 'user',
        displayName: 'Hermano Discursante',
        isElder: true,
      }),
    ]);
  });

  afterEach(() => Promise.all([
    db.recursiveDelete(congregation.collection('meetings')),
    db.recursiveDelete(congregation.collection('outgoingTalks')),
  ]));

  afterAll(() => Promise.all([
    db.recursiveDelete(congregation),
    db.collection('users').doc(adminUid).delete(),
    db.collection('users').doc(speakerUid).delete(),
  ]));

  it.each([[true, 1], [false, 0]])('with the outgoing talks notice set to %s, creates %i notices', async (enabled, expected) => {
    const speaker = db.collection('users').doc(speakerUid);
    await speaker.update({ outgoingTalksNotifications: enabled });
    await createOutgoingTalkByManager.run({
      auth,
      data: {
        congregationId, speakerUserId: speakerUid, destinationCongregationName: 'Norte',
        talkDate: toDateKey(saturday), talkTime: '18:00',
      },
    } as never);

    const notices = await congregation.collection('notifications').where('userId', '==', speakerUid).get();
    expect(notices.size).toBe(expected);
    await db.recursiveDelete(congregation.collection('notifications'));
  });

  it('rejects an outgoing talk when the speaker presides that weekend meeting', async () => {
    await congregation.collection('meetings').doc('weekend').set({
      type: 'weekend',
      meetingCategory: 'weekend',
      status: 'scheduled',
      meetingDate: saturdayTimestamp,
      chairmanUserId: speakerUid,
      assignedUserIds: [],
    });

    await expect(createOutgoingTalkByManager.run({
      auth,
      data: {
        congregationId,
        speakerUserId: speakerUid,
        destinationCongregationName: 'Congregación vecina',
        talkDate: toDateKey(saturday),
        talkTime: '10:00',
      },
    } as Parameters<typeof createOutgoingTalkByManager.run>[0])).rejects.toMatchObject({
      code: 'failed-precondition',
    });
  });

  it('rejects a weekend meeting whose chairman has an outgoing talk that week', async () => {
    await congregation.collection('outgoingTalks').doc('talk').set({
      congregationId,
      speakerUserId: speakerUid,
      speakerName: 'Hermano Discursante',
      status: 'scheduled',
      weekStartDate: toWeekStartKey(saturday),
    });

    await expect(createMeetingByManager.run({
      auth,
      data: {
        congregationId,
        meetingData: {
          type: 'weekend',
          startDate: saturdayTimestamp,
          endDate: saturdayTimestamp,
          meetingDate: saturdayTimestamp,
          chairmanUserId: speakerUid,
        },
      },
    } as Parameters<typeof createMeetingByManager.run>[0])).rejects.toMatchObject({
      code: 'failed-precondition',
      message: expect.stringContaining('salida a discursar'),
    });
  });
});
