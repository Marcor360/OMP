import { Timestamp, type DocumentReference } from 'firebase-admin/firestore';

import { adminDb } from '../config/firebaseAdmin.js';
import { buildEventReminderMessage, sendEventReminders } from '../event-reminders.js';
import { hasSameDayReminder, sendMeetingReminders } from '../meetings-notifications.js';

const mexicoMidnight = (day: string) => Timestamp.fromDate(new Date(`${day}T00:00:00-06:00`));

describe('recordatorio del mismo día', () => {
  it('solo lo lleva la reunión de entre semana, y nunca en sábado o domingo', () => {
    expect(hasSameDayReminder({ type: 'midweek' }, '2027-01-07')).toBe(true);
    expect(hasSameDayReminder({ type: 'midweek' }, '2027-01-09')).toBe(false);
    expect(hasSameDayReminder({ type: 'weekend' }, '2027-01-10')).toBe(false);
    expect(hasSameDayReminder({ type: 'weekend' }, '2027-01-07')).toBe(false);
  });
});

describe('texto del recordatorio de un evento', () => {
  it('dice cuándo y dónde es', () => {
    const startDate = mexicoMidnight('2027-01-09');
    expect(buildEventReminderMessage('asamblea_circuito', { title: 'Asamblea', startDate, endDate: startDate, location: 'Puebla' }))
      .toEqual({ title: 'Recordatorio: Asamblea', body: 'Es el 9 de enero. Lugar: Puebla' });
    expect(buildEventReminderMessage('visita_superintendente', { startDate, endDate: mexicoMidnight('2027-01-14') }))
      .toEqual({ title: 'Recordatorio: Visita del Superintendente de Circuito', body: 'Es del 9 de enero al 14 de enero.' });
  });
});

const emulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;
emulator('recordatorios programados con Firestore', () => {
  // 20:00 y 13:00 en Ciudad de México. A las 20:00 el servidor (UTC) ya está en el día siguiente.
  const mondayNight = new Date('2027-01-05T02:00:00.000Z');
  const thursdayNoon = new Date('2027-01-07T19:00:00.000Z');
  let congregation: DocumentReference;
  const cleanup: DocumentReference[] = [];

  const addUser = async (id: string, data: Record<string, unknown> = {}) => {
    const ref = adminDb.collection('users').doc(`${congregation.id}-${id}`);
    cleanup.push(ref);
    await ref.set({ congregationId: congregation.id, isActive: true, ...data });
    return ref.id;
  };
  const addMeeting = (id: string, type: string, day: string, userId: string, data: Record<string, unknown> = {}) =>
    congregation.collection('meetings').doc(id).set({
      type, meetingCategory: type, publicationStatus: 'published', meetingDate: mexicoMidnight(day),
      sections: [{
        sectionKey: 'part', title: 'Parte', order: 0, isEnabled: true,
        assignments: [{
          assignmentKey: 'reading', title: 'Lectura', assignmentScope: 'internal',
          assignees: [{ id: userId, assigneeType: 'registeredUser', assigneeUserId: userId, assigneeNameSnapshot: 'Ana' }],
        }],
      }],
      ...data,
    });
  const addEvent = async (id: string, type: string, day: string, data: Record<string, unknown> = {}) => {
    const ref = adminDb.collection('events').doc(`${congregation.id}-${id}`);
    cleanup.push(ref);
    await ref.set({ congregationId: congregation.id, type, title: id, startDate: mexicoMidnight(day), endDate: mexicoMidnight(day), ...data });
  };
  const notices = async () => (await congregation.collection('notifications').get()).docs.map((doc) => doc.data());

  beforeEach(async () => {
    congregation = adminDb.collection('congregations').doc();
    await congregation.set({ isActive: true });
  });
  afterEach(async () => {
    await adminDb.recursiveDelete(congregation);
    await Promise.all(cleanup.splice(0).map((ref) => ref.delete()));
  });

  it('avisa tres días antes, contando los días en Ciudad de México y una sola vez', async () => {
    const ana = await addUser('ana');
    await addMeeting('thursday', 'midweek', '2027-01-07', ana);
    await addMeeting('friday', 'midweek', '2027-01-08', ana);
    await addMeeting('draft', 'midweek', '2027-01-07', ana, { publicationStatus: 'awaiting_assignments' });
    await addMeeting('cancelled', 'midweek', '2027-01-07', ana, { status: 'cancelled' });

    await sendMeetingReminders('reminder', mondayNight);
    await sendMeetingReminders('reminder', mondayNight);

    expect((await notices()).map(({ assignmentId, title }) => [assignmentId, title]))
      .toEqual([['thursday:reading', 'Recordatorio de asignación']]);
  }, 30000);

  it('avisa el mismo día solo de la reunión de entre semana, aunque ya se avisara antes', async () => {
    const ana = await addUser('ana');
    const optedOut = await addUser('luis', { platformNotifications: false });
    await addMeeting('thursday', 'midweek', '2027-01-07', ana);
    await addMeeting('muted', 'midweek', '2027-01-07', optedOut);
    await addMeeting('weekend', 'weekend', '2027-01-07', ana);
    await sendMeetingReminders('reminder', mondayNight);

    await sendMeetingReminders('today', thursdayNoon);

    expect((await notices()).filter(({ title }) => title === 'Hoy tienes una asignación').map(({ assignmentId }) => assignmentId))
      .toEqual(['thursday:reading']);
  }, 30000);

  it('recuerda los eventos dos días antes, solo a su congregación, y omite los anuncios', async () => {
    const ana = await addUser('ana');
    await addUser('luis', { eventsNotifications: false });
    await addUser('other', { congregationId: 'other-congregation' });
    await addEvent('Asamblea', 'asamblea_circuito', '2027-01-06');
    await addEvent('Aviso', 'anuncio', '2027-01-06');
    await addEvent('Mañana', 'reunion_especial', '2027-01-05');
    await addEvent('Hoy', 'reunion_especial', '2027-01-04');

    await sendEventReminders(mondayNight);
    await sendEventReminders(mondayNight);

    expect((await notices()).map(({ userId, title, eventId }) => ({ userId, title, eventId }))).toEqual([
      { userId: ana, title: 'Recordatorio: Asamblea', eventId: `${congregation.id}-Asamblea` },
    ]);
  }, 30000);

  it('no avisa a una congregación sin acceso', async () => {
    const ana = await addUser('ana');
    await congregation.set({ isActive: false });
    await addMeeting('thursday', 'midweek', '2027-01-07', ana);
    await addEvent('Asamblea', 'asamblea_circuito', '2027-01-06');

    await Promise.all([sendMeetingReminders('reminder', mondayNight), sendEventReminders(mondayNight)]);

    expect(await notices()).toEqual([]);
  }, 30000);
});
