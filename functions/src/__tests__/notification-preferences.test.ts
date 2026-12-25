import {
  NOTIFICATION_TOPIC_FIELDS,
  readNotificationPreferences,
  receivesTerritoryReminders,
  wantsNotification,
  type NotificationTopic,
} from '../shared/notification-preferences';

const topics = Object.keys(NOTIFICATION_TOPIC_FIELDS) as NotificationTopic[];

describe('notification preferences', () => {
  it.each(topics)('sends %s unless the person turned it off', (topic) => {
    expect(wantsNotification({}, topic)).toBe(true);
    expect(wantsNotification({ [NOTIFICATION_TOPIC_FIELDS[topic]]: false }, topic)).toBe(false);
    expect(wantsNotification({ notificationsEnabled: false }, topic)).toBe(false);
  });

  it('keeps the other topics on when one is off', () => {
    const profile = { billingNotifications: false };
    expect(topics.filter((topic) => !wantsNotification(profile, topic))).toEqual(['billing']);
  });

  it('reads every topic field', () => {
    const stored = Object.fromEntries(Object.values(NOTIFICATION_TOPIC_FIELDS).map((field) => [field, false]));
    expect(readNotificationPreferences(stored)).toEqual({ notificationsEnabled: true, ...stored });
  });
});

describe('receivesTerritoryReminders', () => {
  it.each([
    [{ servicePosition: 'encargado', serviceDepartment: 'territorios' }, true],
    [{ serviceAssignments: [null, { position: 'auxiliar', department: 'predicacion' }] }, true],
    [{ servicePosition: 'encargado', serviceDepartment: 'limpieza' }, false],
    [{ serviceAssignments: [{ position: 'apoyo', department: 'territorios' }] }, false],
    [{ role: 'admin' }, false],
  ])('%j -> %s', (profile, expected) => {
    expect(receivesTerritoryReminders(profile)).toBe(expected);
  });
});
